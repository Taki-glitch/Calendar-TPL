/**
 * 📅 Google Apps Script pour le Planning TPL — Version 2026 (administration)
 * -------------------------------------------------------------------
 * À COPIER dans l'éditeur Apps Script de la Google Sheet du planning
 * (Extensions → Apps Script), à la place de l'ancien code.
 *
 * Fonctionnalités :
 * ✔ GET                 : renvoie tous les événements au format JSON
 * ✔ GET ?action=points  : renvoie la liste des points TPL (lieux + couleurs)
 * ✔ GET ?action=image   : renvoie l'image de la page Planning (stockée dans Google Drive)
 * ✔ POST mode "patch"   : ajoute / modifie un événement (tout le monde)
 *                         supprime un événement (code administrateur requis)
 * ✔ POST mode "admin"   : actions réservées, protégées par un code :
 *     - checkCode    : vérifie le code
 *     - addPoint     : ajoute ou modifie un point TPL (nom + couleur)
 *     - deletePoint  : supprime un point TPL
 *     - setImage     : remplace l'image de la page Planning
 *     - deleteImage  : masque l'image de la page Planning
 *     - resetImage   : remet l'image d'origine du site
 *     - listPresentoirs  : liste des présentoirs (page Gestion)
 *     - addPresentoir    : ajoute un présentoir
 *     - deletePresentoir : supprime un présentoir
 *     - checkPresentoir  : enregistre la vérification mensuelle d'un présentoir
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

// Présentoirs (page Gestion) : liste + historique des vérifications mensuelles
const PRES_SHEET_NAME = "Présentoirs";
const PRES_HEADERS = ["Présentoir", "Dernière vérification", "Propre", "Assez de publications", "Remarque"];
const DEFAULT_PRESENTOIRS = ["Salle du Royaume", "Famille Staroselets", "Famille Goncharov"];
const CHECKS_SHEET_NAME = "Vérifications";
const CHECKS_HEADERS = ["Date", "Présentoir", "Propre", "Assez de publications", "Remarque"];

const MAX_FAILED_ATTEMPTS = 10; // par heure, avant blocage temporaire

const IMAGE_PROPERTY = "PROGRAMME_IMAGE";          // "" = image d'origine, "none" = masquée, sinon ID Drive
const IMAGE_FOLDER_NAME = "Planning TPL — images";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;          // 5 Mo

/* ============================================================
   🔐 CODE ADMINISTRATEUR
   ============================================================ */

function isAdminCodeValid(code) {
  // trim() : un espace ou un retour à la ligne copié avec le code ne doit pas le rendre faux
  const expected = String(PropertiesService.getScriptProperties().getProperty("ADMIN_CODE") || "").trim();
  if (!expected) throw new Error("ADMIN_CODE n'est pas configuré dans les propriétés du script.");

  const cache = CacheService.getScriptCache();
  const failures = Number(cache.get("adminFailures") || 0);
  if (failures >= MAX_FAILED_ATTEMPTS) {
    throw new Error("Trop de tentatives. Réessayez dans une heure.");
  }

  if (String(code || "").trim() === expected) return true;

  cache.put("adminFailures", String(failures + 1), 3600);
  return false;
}

/**
 * À lancer à la main depuis l'éditeur (menu ▶ Exécuter) si le site affiche
 * « Trop de tentatives » : remet le compteur d'échecs à zéro.
 */
function debloquerCodeAdmin() {
  CacheService.getScriptCache().remove("adminFailures");
  console.log("Compteur de tentatives remis à zéro.");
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

function getPresentoirsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(PRES_SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(PRES_SHEET_NAME);
    sheet.getRange(1, 1, 1, PRES_HEADERS.length).setValues([PRES_HEADERS]);
    sheet.getRange(2, 1, DEFAULT_PRESENTOIRS.length, 1).setValues(DEFAULT_PRESENTOIRS.map(n => [n]));
  }
  return sheet;
}

function getChecksSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CHECKS_SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CHECKS_SHEET_NAME);
    sheet.getRange(1, 1, 1, CHECKS_HEADERS.length).setValues([CHECKS_HEADERS]);
  }
  return sheet;
}

function readPresentoirs() {
  const sheet = getPresentoirsSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  return sheet.getRange(2, 1, lastRow - 1, PRES_HEADERS.length).getValues()
    .filter(row => String(row[0]).trim() !== "")
    .map(row => ({
      name: String(row[0]).trim(),
      lastCheck: row[1] instanceof Date ? row[1].toISOString() : String(row[1] || ""),
      propre: String(row[2] || ""),
      publications: String(row[3] || ""),
      remarque: String(row[4] || "")
    }));
}

function findPresentoirRow(name) {
  const wanted = String(name || "").trim().toLowerCase();
  const index = readPresentoirs().findIndex(p => p.name.toLowerCase() === wanted);
  return index === -1 ? -1 : index + 2;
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

/* ============================================================
   🖼️ IMAGE DE LA PAGE PLANNING (Google Drive)
   ============================================================ */

function getImageFolder() {
  const folders = DriveApp.getFoldersByName(IMAGE_FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(IMAGE_FOLDER_NAME);
}

function trashCurrentImage() {
  const current = PropertiesService.getScriptProperties().getProperty(IMAGE_PROPERTY);
  if (!current || current === "none") return;
  try { DriveApp.getFileById(current).setTrashed(true); } catch (err) { /* déjà supprimé */ }
}

/**
 * Renvoie l'état de l'image. Pour ne pas renvoyer l'image à chaque visite,
 * le site indique la version qu'il a déjà (paramètre "have").
 */
function readImage(have) {
  const value = PropertiesService.getScriptProperties().getProperty(IMAGE_PROPERTY) || "";
  if (!value) return { status: "default", version: "default" };
  if (value === "none") return { status: "none", version: "none" };
  if (have === value) return { status: "custom", version: value, unchanged: true };

  try {
    const blob = DriveApp.getFileById(value).getBlob();
    const data = "data:" + blob.getContentType() + ";base64," + Utilities.base64Encode(blob.getBytes());
    return { status: "custom", version: value, data: data };
  } catch (err) {
    return { status: "default", version: "default" }; // fichier introuvable → image d'origine
  }
}

function saveImage(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!match) throw new Error("Format d'image non reconnu (JPEG, PNG, WebP ou GIF).");

  const bytes = Utilities.base64Decode(match[2]);
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Image trop lourde (5 Mo maximum).");

  const ext = match[1].split("/")[1].replace("jpeg", "jpg");
  const name = "programme-tpl-" + Utilities.formatDate(new Date(), "Europe/Paris", "yyyy-MM-dd_HH-mm") + "." + ext;
  const file = getImageFolder().createFile(Utilities.newBlob(bytes, match[1], name));

  trashCurrentImage();
  PropertiesService.getScriptProperties().setProperty(IMAGE_PROPERTY, file.getId());
  return readImage("");
}

function setImageState(state) {
  trashCurrentImage();
  if (state) PropertiesService.getScriptProperties().setProperty(IMAGE_PROPERTY, state);
  else PropertiesService.getScriptProperties().deleteProperty(IMAGE_PROPERTY);
  return readImage("");
}

/* ============================================================
   🌐 GET — Lecture des données
   ============================================================ */

function doGet(e) {
  try {
    const action = e && e.parameter && e.parameter.action;
    if (action === "points") return createJsonResponse(readPoints());
    if (action === "image") return createJsonResponse(readImage(e.parameter.have || ""));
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

    case "setImage":
      return { status: "success", image: saveImage(body.data) };

    case "deleteImage":
      return { status: "success", image: setImageState("none") };

    case "resetImage":
      return { status: "success", image: setImageState("") };

    case "listPresentoirs":
      return { status: "success", presentoirs: readPresentoirs() };

    case "addPresentoir": {
      const name = String(body.name || "").trim().slice(0, 80);
      if (!name) throw new Error("Le nom du présentoir est obligatoire.");
      if (findPresentoirRow(name) !== -1) throw new Error("Ce présentoir est déjà dans la liste.");
      getPresentoirsSheet().appendRow([name, "", "", "", ""]);
      return { status: "success", presentoirs: readPresentoirs() };
    }

    case "deletePresentoir": {
      const row = findPresentoirRow(body.name);
      if (row === -1) throw new Error("Présentoir introuvable.");
      getPresentoirsSheet().deleteRow(row);
      return { status: "success", presentoirs: readPresentoirs() };
    }

    case "checkPresentoir": {
      const row = findPresentoirRow(body.name);
      if (row === -1) throw new Error("Présentoir introuvable.");
      const now = new Date();
      const propre = body.propre ? "Oui" : "Non";
      const publications = body.publications ? "Oui" : "Non";
      const remarque = String(body.remarque || "").trim().slice(0, 500);
      const name = readPresentoirs()[row - 2].name;
      getPresentoirsSheet().getRange(row, 2, 1, 4).setValues([[now, propre, publications, remarque]]);
      getChecksSheet().appendRow([now, name, propre, publications, remarque]);
      return { status: "success", presentoirs: readPresentoirs() };
    }

    default:
      throw new Error("Action inconnue.");
  }
}
