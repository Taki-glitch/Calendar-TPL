// script.js — version intégrale, robuste et avec consentement multilingue
console.log("✅ script.js chargé correctement !");

/**************************************************************
 * 🌍 CONFIGURATION
 **************************************************************/
const GAS_URL = "https://script.google.com/macros/s/AKfycbxe6BC6lG4yEg4wUbuVlyVMSwytU6YKLvO7RA6uSDSKE2O3ke5y6ooTy3hSRnAPMAXn/exec";
const PROXY_BASE = "https://fancy-band-a66d.tsqdevin.workers.dev/?url=";
const PROXY_URL = PROXY_BASE + encodeURIComponent(GAS_URL);
const POINTS_URL = PROXY_BASE + encodeURIComponent(GAS_URL + "?action=points");

/**************************************************************
 * 📍 POINTS TPL (lieux + couleurs) — gérés depuis la page Instructions
 **************************************************************/
const DEFAULT_POINTS = [
  { name: "Hôtel-Dieu", color: "#FFD43B" },
  { name: "Gréneraie/Resto du Cœur", color: "#2ECC71" },
  { name: "Préfecture", color: "#E74C3C" },
  { name: "Tour de Bretagne", color: "#3498DB" },
  { name: "France Terre d’Asile", color: "#9B59B6" },
  { name: "Pirmil", color: "#E67E22" }
];

function getPoints() {
  try {
    const saved = JSON.parse(localStorage.getItem("tplPoints") || "null");
    if (Array.isArray(saved) && saved.length) return saved;
  } catch (e) { /* ignore */ }
  return DEFAULT_POINTS;
}

function setPoints(points) {
  if (!Array.isArray(points)) return;
  const clean = points.filter(p => p && p.name).map(p => ({ name: String(p.name), color: String(p.color || "#6c757d") }));
  localStorage.setItem("tplPoints", JSON.stringify(clean));
  renderPointsUI();
}

async function chargerPoints() {
  if (isOffline) return;
  try {
    const res = await fetch(POINTS_URL, { method: "GET", mode: "cors" });
    const data = JSON.parse(await res.text());
    // Le script mis à jour renvoie [{name, color}] ; l'ancien renvoie des événements → ignorés
    if (Array.isArray(data) && data.length && data.every(p => p && p.name && p.color && !p.start)) {
      setPoints(data);
    }
  } catch (err) {
    console.warn("⚠️ Points TPL non chargés, liste locale utilisée :", err);
  }
}

/**************************************************************
 * 🖼️ IMAGE DE LA PAGE PLANNING — modifiable par l'administrateur
 **************************************************************/
const IMAGE_CACHE_KEY = "tplProgrammeImage";
const DEFAULT_IMAGE_SRC = "programme-tpl.png";

function getCachedImageState() {
  try {
    const saved = JSON.parse(localStorage.getItem(IMAGE_CACHE_KEY) || "null");
    if (saved && saved.status) return saved;
  } catch (e) { /* ignore */ }
  return { status: "default", version: "default" };
}

/** Affiche l'image selon son état : "default" (image du site), "custom" (image envoyée), "none" (masquée). */
function applyImageState(state) {
  const img = document.getElementById("programme-image");
  const section = document.getElementById("programme-section");
  if (!img) return;

  const status = state?.status === "custom" && !state.data ? "default" : (state?.status || "default");
  section?.classList.toggle("no-image", status === "none");
  img.hidden = status === "none";
  if (status === "custom") img.src = state.data;
  else if (status === "default") img.src = DEFAULT_IMAGE_SRC;
  else img.removeAttribute("src");

  document.dispatchEvent(new CustomEvent("imageChanged", { detail: { ...state, status } }));
}

/** Enregistre (si possible) l'état de l'image dans le navigateur, puis l'affiche. */
function storeImageState(state) {
  try {
    localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify(state));
  } catch (e) {
    // Image trop lourde pour le stockage local : on la redemandera à la prochaine visite
    localStorage.removeItem(IMAGE_CACHE_KEY);
  }
  applyImageState(state);
}

async function chargerImage() {
  if (!document.getElementById("programme-image")) return;
  const cached = getCachedImageState();
  applyImageState(cached);
  if (isOffline) return;

  try {
    const have = cached.status === "custom" && cached.data ? cached.version : "";
    const url = PROXY_BASE + encodeURIComponent(GAS_URL + "?action=image&have=" + encodeURIComponent(have));
    const res = await fetch(url, { method: "GET", mode: "cors" });
    const data = JSON.parse(await res.text());
    // L'ancien script renvoie la liste des événements : on garde l'image d'origine
    if (!data || Array.isArray(data) || !data.status || data.status === "error") return;
    if (data.unchanged) return;
    storeImageState(data);
  } catch (err) {
    console.warn("⚠️ Image non actualisée :", err);
  }
}

/** Met à jour la liste « Catégorie » et la légende avec les points TPL. */
function renderPointsUI() {
  const points = getPoints();

  const select = document.getElementById("event-category");
  if (select) {
    const current = select.value;
    select.innerHTML = "";
    points.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = p.name;
      select.appendChild(opt);
    });
    if (points.some(p => p.name === current)) select.value = current;
  }

  const legend = document.getElementById("legend");
  if (legend) {
    legend.innerHTML = "";
    points.forEach(p => {
      const item = document.createElement("div");
      item.className = "legend-item";
      const dot = document.createElement("span");
      dot.className = "legend-color";
      dot.style.background = p.color;
      item.appendChild(dot);
      item.appendChild(document.createTextNode(" " + p.name));
      legend.appendChild(item);
    });
  }

  document.dispatchEvent(new CustomEvent("pointsChanged", { detail: points }));
}

/* --- Variables DOM générales (assignées après DOMContentLoaded) --- */
let OFFLINE_BANNER = null;
let ADD_EVENT_BTN = null;
let THEME_TOGGLE = null;
let LANG_TOGGLE = null;
let MENU_BTN = null;
let SIDE_MENU = null;
let OVERLAY = null;
let SIDE_THEME_TOGGLE = null;
let SIDE_LANG_TOGGLE = null;
let MENU_CLOSE = null;
let CONSENT_TEXT = null;

/* --- Calendrier / état --- */
let isOffline = !navigator.onLine;
let calendar = null;
let currentLang = localStorage.getItem("lang") || "fr";

/**************************************************************
 * 🗺️ CONFIG UMAP
 **************************************************************/
const UMAP_BASE = "//umap.openstreetmap.fr/fr/map/points-tpl-nantes-russe_1315005";
function getUmapUrl(theme = "light") {
  const layer = theme === "dark" ? "jawg-dark" : "OSM";
  const themeParam = theme === "dark" ? "dark" : "light";
  const params =
    "?scaleControl=false&miniMap=false&scrollWheelZoom=false&zoomControl=true&editMode=disabled&moreControl=true" +
    "&searchControl=null&tilelayersControl=null&embedControl=null&datalayersControl=true&onLoadPanel=none" +
    "&captionBar=false&captionMenus=true";
  return `${UMAP_BASE}${params}&theme=${themeParam}&layer=${layer}`;
}

/**************************************************************
 * 🌐 Éléments DOM & initialisations (après DOMContentLoaded)
 **************************************************************/
document.addEventListener("DOMContentLoaded", () => {
  // Récupération des éléments
  OFFLINE_BANNER = document.getElementById("offline-banner");
  ADD_EVENT_BTN = document.getElementById("add-event-btn");
  THEME_TOGGLE = document.getElementById("theme-toggle");
  LANG_TOGGLE = document.getElementById("lang-toggle");
  MENU_BTN = document.getElementById("menu-btn");
  SIDE_MENU = document.getElementById("side-menu");
  OVERLAY = document.getElementById("overlay");
  SIDE_THEME_TOGGLE = document.getElementById("side-theme-toggle");
  SIDE_LANG_TOGGLE = document.getElementById("side-lang-toggle");
  MENU_CLOSE = document.getElementById("menu-close");
  CONSENT_TEXT = document.getElementById("consent-text");

  // Lecture thème + appli
  const savedTheme = localStorage.getItem("theme") || "light";
  appliquerTheme(savedTheme);

  // Toggle thème
  THEME_TOGGLE?.addEventListener("click", () => {
    appliquerTheme(document.body.classList.contains("dark") ? "light" : "dark");
  });
  SIDE_THEME_TOGGLE?.addEventListener("click", () => {
    appliquerTheme(document.body.classList.contains("dark") ? "light" : "dark");
  });

  // Langue
  currentLang = localStorage.getItem("lang") || "fr";
  if (LANG_TOGGLE) LANG_TOGGLE.textContent = currentLang === "fr" ? "🇫🇷" : "🇷🇺";
  if (CONSENT_TEXT) updateConsentText();

  LANG_TOGGLE?.addEventListener("click", () => {
    const newLang = currentLang === "fr" ? "ru" : "fr";
    changerLangue(newLang);
    if (LANG_TOGGLE) LANG_TOGGLE.textContent = newLang === "fr" ? "🇫🇷" : "🇷🇺";
    if (SIDE_LANG_TOGGLE) SIDE_LANG_TOGGLE.textContent = LANG_TOGGLE.textContent;
    updateConsentText();
    chargerPlanning();
  });

  SIDE_LANG_TOGGLE?.addEventListener("click", () => {
    const newLang = currentLang === "fr" ? "ru" : "fr";
    changerLangue(newLang);
    if (LANG_TOGGLE) LANG_TOGGLE.textContent = newLang === "fr" ? "🇫🇷" : "🇷🇺";
    if (SIDE_LANG_TOGGLE) SIDE_LANG_TOGGLE.textContent = LANG_TOGGLE.textContent;
    updateConsentText();
    chargerPlanning();
  });

  // Menu latéral
  MENU_BTN?.addEventListener("click", openMenu);
  OVERLAY?.addEventListener("click", closeMenu);
  MENU_CLOSE?.addEventListener("click", closeMenu);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("menu-open")) closeMenu();
  });

  // Bouton + pour ouvrir la modale
  ADD_EVENT_BTN?.addEventListener("click", () => openEventModal());

    /* ==============================
     Gestion du consentement RGPD
  ============================== */
  const consentModal = document.getElementById("consent-modal");
  const acceptConsentBtn = document.getElementById("accept-consent");

  const consentGiven = localStorage.getItem("tplConsentAccepted");

  if (!consentGiven && consentModal) {
    consentModal.classList.remove("hidden");
  }

  acceptConsentBtn?.addEventListener("click", () => {
    localStorage.setItem("tplConsentAccepted", "true");
    consentModal.classList.add("hidden");
  });

  // Image de la page Planning
  chargerImage();

  // Points TPL puis planning
  renderPointsUI();
  chargerPoints().then(() => {
    // Recolore le calendrier si les points ont changé
    if (calendar) renderCalendar(JSON.parse(localStorage.getItem("tplEvents") || "[]"));
  });
  chargerPlanning();
});

/***********************
 * Menu
 ***********************/
function openMenu() {
  document.body.classList.add("menu-open");
  OVERLAY?.setAttribute("aria-hidden", "false");
  SIDE_MENU?.setAttribute("aria-hidden", "false");
  document.documentElement.style.overflow = "hidden";
}

function closeMenu() {
  document.body.classList.remove("menu-open");
  OVERLAY?.setAttribute("aria-hidden", "true");
  SIDE_MENU?.setAttribute("aria-hidden", "true");
  document.documentElement.style.overflow = "";
}

/**************************************************************
 * Thème
 **************************************************************/
function appliquerTheme(theme) {
  if (theme === "dark") {
    document.body.classList.add("dark");
    THEME_TOGGLE && (THEME_TOGGLE.textContent = "☀️");
    SIDE_THEME_TOGGLE && (SIDE_THEME_TOGGLE.textContent = "☀️");
  } else {
    document.body.classList.remove("dark");
    THEME_TOGGLE && (THEME_TOGGLE.textContent = "🌙");
    SIDE_THEME_TOGGLE && (SIDE_THEME_TOGGLE.textContent = "🌙");
  }

  // Mise à jour carte uMap si présente
  const MAP_IFRAME = document.getElementById("umap-frame");
  const MAP_FULLSCREEN = document.getElementById("umap-fullscreen");
  if (MAP_IFRAME) {
    const newSrc = getUmapUrl(theme);
    MAP_IFRAME.src = newSrc;
    if (MAP_FULLSCREEN) MAP_FULLSCREEN.href = newSrc.replace("scrollWheelZoom=false", "scrollWheelZoom=true");
  }

  localStorage.setItem("theme", theme);
}

/**************************************************************
 * Multilingue + consentement
 **************************************************************/
function traduireTexte(fr, ru) {
  return currentLang === "ru" ? ru : fr;
}

function changerLangue(langue) {
  currentLang = langue;
  localStorage.setItem("lang", langue);

  // 🔔 Notifier les pages ouvertes
  document.dispatchEvent(
    new CustomEvent("langChanged", { detail: langue })
  );
}



function updateConsentText() {
  if (!CONSENT_TEXT) return;
  const texts = {
    fr: "En utilisant ce planning, vous acceptez d’écrire vos noms et prénoms. Aucune autre donnée personnelle n’est enregistrée.",
    ru: "Используя это расписание, вы соглашаетесь указать свои имя и фамилию. Другие персональные данные не сохраняются."
  };
  CONSENT_TEXT.textContent = texts[currentLang] || texts.fr;
}

/**************************************************************
 * Connexion réseau
 **************************************************************/
window.addEventListener("online", () => {
  isOffline = false;
  OFFLINE_BANNER?.classList.add("hidden");
  chargerPlanning();
});

window.addEventListener("offline", () => {
  isOffline = true;
  OFFLINE_BANNER?.classList.remove("hidden");
});

/**************************************************************
 * Charger planning
 **************************************************************/
async function chargerPlanning() {
  if (!document.getElementById("planning")) return; // page sans calendrier
  const loader = document.getElementById("loader");
  if (loader) {
    loader.classList.remove("hidden");
    loader.textContent = isOffline
      ? traduireTexte("Mode hors ligne — données locales...", "Автономный режим — локальные данные...")
      : traduireTexte("Chargement du calendrier...", "Загрузка календаря...");
  }

  let events = [];
  if (isOffline) {
    events = JSON.parse(localStorage.getItem("tplEvents") || "[]");
    loader && loader.classList.add("hidden");
    return renderCalendar(events);
  }

  try {
    const res = await fetch(PROXY_URL, { method: "GET", mode: "cors" });
    const text = await res.text();
    events = JSON.parse(text);
    localStorage.setItem("tplEvents", JSON.stringify(events));
  } catch (err) {
    console.warn("⚠️ Erreur de chargement, mode local :", err);
    events = JSON.parse(localStorage.getItem("tplEvents") || "[]");
  }

  loader && loader.classList.add("hidden");
  renderCalendar(events);
}

/**************************************************************
 * Calendrier
 **************************************************************/
function renderCalendar(events) {
  const calendarEl = document.getElementById("planning");
  if (!calendarEl) return;

  if (calendar) calendar.destroy();

  const isMobile = window.innerWidth <= 900;

  calendar = new FullCalendar.Calendar(calendarEl, {
    locale: currentLang,
    firstDay: 1,
    nowIndicator: true,
    initialView: isMobile ? "timeGridWeek" : "dayGridMonth",
    headerToolbar: isMobile
      ? { left: "prev,next", center: "title", right: "" }
      : { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" },
    buttonText: {
      today: traduireTexte("Aujourd’hui", "Сегодня"),
      month: traduireTexte("Mois", "Месяц"),
      week: traduireTexte("Semaine", "Неделя"),
      day: traduireTexte("Jour", "День"),
      list: traduireTexte("Liste", "Список")
    },
    slotMinTime: "08:00:00",
    slotMaxTime: "18:00:00",
    allDaySlot: false,
    selectable: true,
    editable: true,
    height: "auto",
    events: events.map(e => ({
      id: e.id,
      title: e.title,
      start: e.start,
      end: e.end,
      // on ajoute la propriété category également au niveau racine (pour robustesse)
      category: e.category,
      backgroundColor: getCategoryColor(e.category),
      extendedProps: { category: e.category }
    })),
    select: (info) => openEventModal(null, info),
    eventClick: (info) => openEventModal(info.event),
    eventDrop: (info) => saveEvent(eventToData(info.event)),
    eventResize: (info) => saveEvent(eventToData(info.event))
  });

  calendar.render();
}

/**************************************************************
 * Couleurs catégories
 **************************************************************/
function getCategoryColor(category) {
  const point = getPoints().find(p => p.name === category)
    || DEFAULT_POINTS.find(p => p.name === category);
  return point ? point.color : "#6c757d";
}

/**************************************************************
 * Sauvegarde locale + serveur
 **************************************************************/
function eventToData(event) {
  // event peut être un objet FullCalendar EventApi
  return {
    id: event.id,
    title: event.title,
    start: event.startStr,
    end: event.endStr,
    // On vérifie extendedProps puis une propriété category possible
    category: event.extendedProps?.category || event.category || "Autre"
  };
}

async function saveEvent(event) {
  let saved = JSON.parse(localStorage.getItem("tplEvents") || "[]");
  const i = saved.findIndex((e) => e.id === event.id);
  if (i >= 0) saved[i] = event;
  else saved.push(event);
  localStorage.setItem("tplEvents", JSON.stringify(saved));

  if (!isOffline) {
    try {
      await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, // pas de requête préalable CORS
        body: JSON.stringify({ mode: "patch", data: [event] }),
      });
    } catch (err) {
      console.warn("⚠️ Erreur réseau, enregistrement local uniquement :", err);
    }
  }
}

/**************************************************************
 * Participants (nom + prénom, 3 maximum)
 **************************************************************/
const MAX_PARTICIPANTS = 3;

/** "jean-pierre" → "Jean-Pierre" */
function formatPrenom(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, letter) => sep + letter.toUpperCase());
}

function formatNom(value) {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

/** "DUPONT Jean, MARTIN Paul" → [{nom:"DUPONT", prenom:"Jean"}, …] */
function parseParticipants(title) {
  if (!title) return [];
  return String(title)
    .split(/\s*[,;\/]\s*|\s+et\s+|\s*\+\s*/i)
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const words = part.split(/\s+/);
      const isUpper = (w) => /\p{L}/u.test(w) && w === w.toUpperCase();
      let n = 0;
      while (n < words.length - 1 && isUpper(words[n])) n++;
      if (n === 0) n = 1; // pas de majuscules : premier mot = nom
      return { nom: words.slice(0, n).join(" "), prenom: words.slice(n).join(" ") };
    });
}

/** Lignes « Nom / Prénom » de la modale */
function renderParticipantRows(participants, t) {
  const container = document.getElementById("participants");
  const addBtn = document.getElementById("add-participant");
  if (!container) return;
  container.innerHTML = "";

  const rows = participants.length ? participants.slice(0, MAX_PARTICIPANTS) : [{ nom: "", prenom: "" }];
  rows.forEach((p, i) => addParticipantRow(p, i, t));
  updateAddParticipantButton(t);

  if (addBtn) {
    addBtn.onclick = () => {
      const count = container.querySelectorAll(".participant-row").length;
      if (count >= MAX_PARTICIPANTS) return;
      addParticipantRow({ nom: "", prenom: "" }, count, t);
      updateAddParticipantButton(t);
      container.querySelectorAll(".participant-nom")[count]?.focus();
    };
  }
}

function addParticipantRow(p, index, t) {
  const container = document.getElementById("participants");
  const row = document.createElement("div");
  row.className = "participant-row";

  const label = document.createElement("div");
  label.className = "participant-label";
  label.textContent = `${t.person} ${index + 1}`;

  const nom = document.createElement("input");
  nom.type = "text";
  nom.className = "participant-nom";
  nom.placeholder = t.nomPlaceholder;
  nom.autocomplete = "off";
  nom.setAttribute("aria-label", `${t.nomPlaceholder} (${t.person} ${index + 1})`);
  nom.value = formatNom(p.nom || "");
  nom.addEventListener("input", () => {
    // Nom écrit automatiquement en MAJUSCULES, sans faire sauter le curseur
    const { selectionStart, selectionEnd } = nom;
    nom.value = nom.value.toUpperCase();
    nom.setSelectionRange(selectionStart, selectionEnd);
    nom.classList.remove("input-error");
  });

  const prenom = document.createElement("input");
  prenom.type = "text";
  prenom.className = "participant-prenom";
  prenom.placeholder = t.prenomPlaceholder;
  prenom.autocomplete = "off";
  prenom.setAttribute("aria-label", `${t.prenomPlaceholder} (${t.person} ${index + 1})`);
  prenom.value = p.prenom || "";
  prenom.addEventListener("input", () => prenom.classList.remove("input-error"));
  prenom.addEventListener("blur", () => { prenom.value = formatPrenom(prenom.value); });

  const fields = document.createElement("div");
  fields.className = "participant-fields";
  fields.append(nom, prenom);

  if (index > 0) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "participant-remove";
    remove.title = t.remove;
    remove.setAttribute("aria-label", t.remove);
    remove.textContent = "✕";
    remove.onclick = () => {
      const current = readParticipantInputs().filter((_, i) => i !== index);
      renderParticipantRows(current, t);
    };
    fields.appendChild(remove);
  }

  row.append(label, fields);
  container.appendChild(row);
}

function updateAddParticipantButton(t) {
  const addBtn = document.getElementById("add-participant");
  const count = document.querySelectorAll("#participants .participant-row").length;
  if (!addBtn) return;
  addBtn.textContent = t.addPerson;
  addBtn.classList.toggle("hidden", count >= MAX_PARTICIPANTS);
}

function readParticipantInputs() {
  return [...document.querySelectorAll("#participants .participant-row")].map(row => ({
    nom: row.querySelector(".participant-nom").value,
    prenom: row.querySelector(".participant-prenom").value
  }));
}

/** Vérifie les participants ; renvoie le titre « NOM Prénom, NOM Prénom » ou null. */
function validateParticipants(t) {
  const rows = [...document.querySelectorAll("#participants .participant-row")];
  const people = [];
  let ok = true;

  rows.forEach((row, i) => {
    const nomInput = row.querySelector(".participant-nom");
    const prenomInput = row.querySelector(".participant-prenom");
    const nom = formatNom(nomInput.value);
    const prenom = formatPrenom(prenomInput.value);
    const empty = !nom && !prenom;

    if (empty && i > 0) return; // ligne facultative laissée vide
    nomInput.classList.toggle("input-error", !nom);
    prenomInput.classList.toggle("input-error", !prenom);
    if (!nom || !prenom) { ok = false; return; }

    nomInput.value = nom;
    prenomInput.value = prenom;
    people.push(`${nom} ${prenom}`);
  });

  return ok && people.length ? people.join(", ") : null;
}

/**************************************************************
 * Modale événement
 **************************************************************/
function openEventModal(event = null, info = null) {
  const modal = document.getElementById("event-modal");
  if (!modal) return;
  const modalContent = modal.querySelector(".modal-content");
  const startInput = document.getElementById("event-start");
  const endInput = document.getElementById("event-end");
  const categorySelect = document.getElementById("event-category");
  const saveBtn = document.getElementById("save-event");
  const cancelBtn = document.getElementById("cancel-event");
  const modalTitle = document.getElementById("modal-title");
  const errorBox = document.getElementById("event-error");

  const labels = {
    participantsLabel: document.getElementById("participants-label"),
    startLabel: document.querySelector('label[for="event-start"]'),
    endLabel: document.querySelector('label[for="event-end"]'),
    categoryLabel: document.querySelector('label[for="event-category"]')
  };

  const texts = {
    fr: {
      newEvent: "Nouvel événement",
      editEvent: "Modifier l’événement",
      save: "💾 Enregistrer",
      cancel: "Annuler",
      participantsLabel: "Participants (3 maximum)",
      person: "Personne",
      nomPlaceholder: "NOM",
      prenomPlaceholder: "Prénom",
      addPerson: "➕ Ajouter une personne",
      remove: "Retirer cette personne",
      startLabel: "Début",
      endLabel: "Fin",
      categoryLabel: "Point TPL",
      errorNames: "Indiquez le nom et le prénom de chaque personne.",
      errorStart: "Indiquez la date et l’heure de début.",
      errorEnd: "La fin doit être après le début."
    },
    ru: {
      newEvent: "Новое событие",
      editEvent: "Редактировать событие",
      save: "💾 Сохранить",
      cancel: "Отмена",
      participantsLabel: "Участники (не более 3)",
      person: "Участник",
      nomPlaceholder: "ФАМИЛИЯ",
      prenomPlaceholder: "Имя",
      addPerson: "➕ Добавить участника",
      remove: "Удалить участника",
      startLabel: "Начало",
      endLabel: "Конец",
      categoryLabel: "Точка стенда",
      errorNames: "Укажите фамилию и имя каждого участника.",
      errorStart: "Укажите дату и время начала.",
      errorEnd: "Конец должен быть позже начала."
    }
  };

  const t = texts[currentLang] || texts.fr;

  if (labels.participantsLabel) labels.participantsLabel.textContent = t.participantsLabel;
  if (labels.startLabel) labels.startLabel.textContent = t.startLabel;
  if (labels.endLabel) labels.endLabel.textContent = t.endLabel;
  if (labels.categoryLabel) labels.categoryLabel.textContent = t.categoryLabel;
  if (saveBtn) saveBtn.textContent = t.save;
  if (cancelBtn) cancelBtn.textContent = t.cancel;
  modalTitle && (modalTitle.textContent = event ? t.editEvent : t.newEvent);

  const showError = (text) => {
    if (!errorBox) return;
    errorBox.textContent = text || "";
    errorBox.classList.toggle("hidden", !text);
  };
  showError("");

  if (!event) {
    // Création : valeurs par défaut
    renderParticipantRows([], t);
    startInput.value = info?.startStr?.slice(0, 16) || "";
    endInput.value = info?.endStr?.slice(0, 16) || "";
    categorySelect.value = getPoints()[0]?.name || "";
    cancelBtn?.classList.remove("hidden");
  } else {
    // Édition : on retrouve les personnes à partir du titre
    renderParticipantRows(parseParticipants(event.title), t);
    startInput.value = event.startStr ? event.startStr.slice(0, 16) : "";
    endInput.value = event.endStr ? event.endStr.slice(0, 16) : startInput.value;
    const category = event.extendedProps?.category || event.category || "Autre";
    if (![...categorySelect.options].some(o => o.value === category)) {
      // Point supprimé depuis : on le garde visible pour cet événement
      const opt = document.createElement("option");
      opt.value = category;
      opt.textContent = category;
      categorySelect.appendChild(opt);
    }
    categorySelect.value = category;
    cancelBtn?.classList.add("hidden");
  }

  modal.classList.remove("hidden");
  setTimeout(() => document.querySelector("#participants .participant-nom")?.focus(), 300);

  const closeModal = () => modal.classList.add("hidden");
  modal.onclick = (e) => { if (!modalContent.contains(e.target)) closeModal(); };
  if (cancelBtn) cancelBtn.onclick = closeModal;

  if (saveBtn) {
    saveBtn.onclick = () => {
      const title = validateParticipants(t);
      if (!title) return showError(t.errorNames);
      if (!startInput.value) return showError(t.errorStart);
      if (endInput.value && endInput.value < startInput.value) return showError(t.errorEnd);
      showError("");

      const newEvent = {
        id: event ? event.id : (crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString()),
        title,
        start: startInput.value,
        end: endInput.value || startInput.value,
        category: categorySelect.value || "Autre"
      };

      // Si on est en édition, retirer l'ancienne instance du calendrier
      if (event?.remove) {
        try { event.remove(); } catch (e) { /* ignore */ }
      }

      // Ajouter dans FullCalendar avec extendedProps et couleur
      calendar?.addEvent({
        id: newEvent.id,
        title: newEvent.title,
        start: newEvent.start,
        end: newEvent.end,
        category: newEvent.category,
        backgroundColor: getCategoryColor(newEvent.category),
        extendedProps: { category: newEvent.category }
      });

      // Sauvegarde (local + serveur si disponible)
      saveEvent(newEvent);
      closeModal();
    };
  }
}
