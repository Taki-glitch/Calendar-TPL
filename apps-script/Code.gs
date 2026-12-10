/**
 * 📅 Google Apps Script pour le Planning TPL — Version 2026 (administration)
 * -------------------------------------------------------------------
 * À COPIER dans l'éditeur Apps Script de la Google Sheet du planning
 * (Extensions → Apps Script), à la place de l'ancien code.
 *
 * Fonctionnalités :
 * ✔ GET                 : renvoie tous les événements au format JSON
 * ✔ GET ?action=points  : renvoie la liste des points TPL (lieux + couleurs)
 * ✔ POST mode "patch"   : ajoute / modifie un événement (tout le monde)
 *                         supprime un événement (code administrateur requis)
 * ✔ POST mode "admin"   : actions réservées, protégées par un code :
 *     - checkCode    : vérifie le code
 *     - addPoint     : ajoute ou modifie un point TPL (nom + couleur)
 *     - deletePoint  : supprime un point TPL
 *     - addSlots     : crée des créneaux libres (éventuellement chaque semaine)
 *     - deleteEvents : supprime des événements / créneaux
 * ✔ Email de notification sur ajout / modification par les compagnons
 *
 * 🔐 RÉGLAGES À FAIRE UNE FOIS (Paramètres du projet ⚙️ → Propriétés du script) :
 *     ADMIN_CODE   = le code d'accès administrateur (obligatoire)
 *     NOTIFY_EMAIL = adresse qui reçoit les notifications (facultatif :
 *                    par défaut, l'adresse du propriétaire du script)
 */

const SHEET_NAME = "Planning";
const HEADERS = ["ID", "Title", "Start", "End", "AllDay", "Category"];

const POINTS_SHEET_NAME = "Points";
const POINTS_HEADERS = ["Name", "Color"];
const DEFAULT_POINTS = [
  ["Hôtel-Dieu", "#FFD43B"],
  ["Gréneraie/Resto du Cœur", "#2ECC71"],
  ["Préfecture", "#E74C3C"],
  ["Tour de Bretagne", "#3498DB"],
  ["France Terre d’Asile", "#9B59B6"],
  ["Pirmil", "#E67E22"]
];

const DEFAULT_SLOT_TITLE = "Créneau libre";
const MAX_SLOTS_PER_REQUEST = 200;
const MAX_FAILED_ATTEMPTS = 10; // par heure, avant blocage temporaire

/* ============================================================
   🔐 CODE ADMINISTRATEUR
   ============================================================ */

function isAdminCodeValid(code) {
  const expected = PropertiesService.getScriptProperties().getProperty("ADMIN_CODE");
  if (!expected) throw new Error("ADMIN_CODE n'est pas configuré dans les propriétés du script.");

  const cache = CacheService.getScriptCache();
  const failures = Number(cache.get("adminFailures") || 0);
  if (failures >= MAX_FAILED_ATTEMPTS) {
    throw new Error("Trop de tentatives. Réessayez dans une heure.");
  }

  if (String(code || "") === expected) return true;

  cache.put("adminFailures", String(failures + 1), 3600);
  return false;
}

function requireAdmin(code) {
  if (!isAdminCodeValid(code)) throw new Error("Code incorrect.");
}

/* ============================================================
   🔔 EMAIL — Notification ajout / modification
   ============================================================ */

function getNotifyEmail() {
  return PropertiesService.getScriptProperties().getProperty("NOTIFY_EMAIL")
    || Session.getEffectiveUser().getEmail();
}

function sendNotificationEmail(event, type) {
  if (!event) return;
  if (!event.id) event.id = Utilities.getUuid();

  const email = getNotifyEmail();
  if (!email) return;

  const subject = `Planning TPL — ${type}`;
  const body = `
📌 ${type}

ID : ${event.id}
Titre : ${event.title || "(vide)"}
Début : ${event.start || "(aucune date)"}
Fin : ${event.end || "(aucune date)"}
Catégorie : ${event.category || "(aucune)"}
Jour entier : ${(event.allday || event.allDay || false) ? "TRUE" : "FALSE"}

-------------------------
Lien du planning :
https://taki-glitch.github.io/Calendar-TPL/index.html
`;

  try {
    GmailApp.sendEmail(email, subject, body);
  } catch (err) {
    console.warn("Email non envoyé : " + err);
  }
}

/* ============================================================
   📄 UTILITAIRES
   ============================================================ */

function getPlanningSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange("1:1").protect().setDescription("Verrouillage des en-têtes");
  }
  return sheet;
}

function getPointsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(POINTS_SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(POINTS_SHEET_NAME);
    sheet.getRange(1, 1, 1, POINTS_HEADERS.length).setValues([POINTS_HEADERS]);
    sheet.getRange(2, 1, DEFAULT_POINTS.length, 2).setValues(DEFAULT_POINTS);
  }
  return sheet;
}

function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function readEvents() {
  const sheet = getPlanningSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  return values.map(row => {
    const event = {};
    HEADERS.forEach((header, i) => {
      let value = row[i];
      if (value instanceof Date) value = value.toISOString();
      if (header === "AllDay") value = (String(value).toLowerCase() === "true");
      event[header.toLowerCase()] = value || "";
    });
    return event;
  });
}

function readPoints() {
  const sheet = getPointsSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  return sheet.getRange(2, 1, lastRow - 1, 2).getValues()
    .filter(row => String(row[0]).trim() !== "")
    .map(row => ({ name: String(row[0]).trim(), color: String(row[1] || "#6c757d").trim() }));
}

function eventToRow(event) {
  return HEADERS.map(header => {
    let value = event[header.toLowerCase()];
    if (header === "AllDay") value = value ? "TRUE" : "FALSE";
    return value !== undefined ? value : "";
  });
}

/** Supprime les lignes dont l'ID est dans la liste. Renvoie le nombre supprimé. */
function deleteEventsByIds(ids) {
  const wanted = new Set(ids.map(String));
  const sheet = getPlanningSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2 || wanted.size === 0) return 0;

  const existingIds = sheet.getRange(2, 1, lastRow - 1).getValues().flat().map(String);
  let deleted = 0;
  // Du bas vers le haut pour ne pas décaler les numéros de ligne
  for (let i = existingIds.length - 1; i >= 0; i--) {
    if (wanted.has(existingIds[i])) {
      sheet.deleteRow(i + 2);
      deleted++;
    }
  }
  return deleted;
}

/* ============================================================
   🌐 GET — Lecture des données
   ============================================================ */

function doGet(e) {
  try {
    const action = e && e.parameter && e.parameter.action;
    if (action === "points") return createJsonResponse(readPoints());
    return createJsonResponse(readEvents());
  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString() });
  }
}

/* ============================================================
   🌐 POST — Ajout / Modification / Suppression / Administration
   ============================================================ */

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e.postData || !e.postData.contents) {
      throw new Error("Le corps de la requête est vide.");
    }

    const body = JSON.parse(e.postData.contents);
    lock.waitLock(20000);

    if (body.mode === "admin") return createJsonResponse(handleAdmin(body));
    if (body.mode === "patch" && Array.isArray(body.data)) return createJsonResponse(handlePatch(body));

    throw new Error("Format attendu : { mode: 'patch', data: [...] } ou { mode: 'admin', ... }");

  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString() });
  } finally {
    try { lock.releaseLock(); } catch (ignored) { /* pas de verrou */ }
  }
}

/* ------------------------------------------------------------
   ✏️ PATCH — utilisé par le planning (compagnons)
   ------------------------------------------------------------ */
function handlePatch(body) {
  const sheet = getPlanningSheet();
  const lastRow = sheet.getLastRow();
  const existingIds = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1).getValues().flat() : [];

  // La suppression est réservée aux administrateurs (code requis)
  let adminChecked = null;
  const canDelete = () => {
    if (adminChecked === null) adminChecked = !!body.code && isAdminCodeValid(body.code);
    return adminChecked;
  };

  let processed = 0;
  body.data.forEach(event => {
    if (!event.id) event.id = Utilities.getUuid();

    const id = String(event.id);
    const rowIndex = existingIds.findIndex(v => String(v) === id);
    const isDeletion = !event.title || String(event.title).trim() === "";

    // 🗑️ SUPPRESSION (administrateur uniquement)
    if (isDeletion) {
      if (rowIndex !== -1 && canDelete()) {
        sheet.deleteRow(rowIndex + 2);
        existingIds.splice(rowIndex, 1);
        processed++;
      }
      return;
    }

    // ✏️ MODIFICATION
    if (rowIndex !== -1) {
      sheet.getRange(rowIndex + 2, 1, 1, HEADERS.length).setValues([eventToRow(event)]);
      sendNotificationEmail(event, "Événement modifié");
      processed++;
      return;
    }

    // ➕ AJOUT
    event.id = id;
    sheet.appendRow(eventToRow(event));
    existingIds.push(id);
    sendNotificationEmail(event, "Nouvel événement ajouté");
    processed++;
  });

  return { status: "success", message: `${processed} événement(s) traité(s).` };
}

/* ------------------------------------------------------------
   🔐 ADMIN — actions protégées par le code
   ------------------------------------------------------------ */
function handleAdmin(body) {
  requireAdmin(body.code);

  switch (body.action) {
    case "checkCode":
      return { status: "success", points: readPoints() };

    case "addPoint": {
      const name = String(body.name || "").trim();
      const color = String(body.color || "").trim();
      if (!name) throw new Error("Le nom du point est obligatoire.");
      if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error("Couleur invalide (format #RRGGBB).");

      const sheet = getPointsSheet();
      const points = readPoints();
      const index = points.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
      if (index !== -1) {
        sheet.getRange(index + 2, 1, 1, 2).setValues([[name, color]]);
      } else {
        sheet.appendRow([name, color]);
      }
      return { status: "success", points: readPoints() };
    }

    case "deletePoint": {
      const name = String(body.name || "").trim().toLowerCase();
      const sheet = getPointsSheet();
      const points = readPoints();
      const index = points.findIndex(p => p.name.toLowerCase() === name);
      if (index === -1) throw new Error("Point introuvable.");
      sheet.deleteRow(index + 2);
      return { status: "success", points: readPoints() };
    }

    case "addSlots": {
      const slots = Array.isArray(body.slots) ? body.slots : [];
      if (slots.length === 0) throw new Error("Aucun créneau à créer.");
      if (slots.length > MAX_SLOTS_PER_REQUEST) throw new Error(`Maximum ${MAX_SLOTS_PER_REQUEST} créneaux à la fois.`);

      const rows = slots.map(slot => {
        if (!slot.start || !slot.end || !slot.category) throw new Error("Créneau incomplet (début, fin et point requis).");
        return eventToRow({
          id: Utilities.getUuid(),
          title: String(slot.title || DEFAULT_SLOT_TITLE).trim() || DEFAULT_SLOT_TITLE,
          start: slot.start,
          end: slot.end,
          allday: false,
          category: slot.category
        });
      });

      const sheet = getPlanningSheet();
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
      return { status: "success", message: `${rows.length} créneau(x) créé(s).` };
    }

    case "deleteEvents": {
      const ids = Array.isArray(body.ids) ? body.ids : [];
      const deleted = deleteEventsByIds(ids);
      return { status: "success", message: `${deleted} événement(s) supprimé(s).` };
    }

    default:
      throw new Error("Action inconnue.");
  }
}
