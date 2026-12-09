// creneaux.js — version parallèle avec inscription sur créneaux fixes
console.log("✅ creneaux.js chargé correctement !");

/**************************************************************
 * 🌍 CONFIGURATION
 **************************************************************/
const GAS_URL = "https://script.google.com/macros/s/AKfycbxe6BC6lG4yEg4wUbuVlyVMSwytU6YKLvO7RA6uSDSKE2O3ke5y6ooTy3hSRnAPMAXn/exec";
const PROXY_URL = "https://fancy-band-a66d.tsqdevin.workers.dev/?url=" + encodeURIComponent(GAS_URL);
const SLOT_EVENT_PREFIX = "tpl-slot";

const FIXED_SLOTS = [
  { day: 1, start: "14:00", end: "15:30", category: "Hôtel-Dieu", location: "Hôtel-Dieu" },
  { day: 1, start: "15:30", end: "17:00", category: "Hôtel-Dieu", location: "Hôtel-Dieu" },
  { day: 2, start: "09:00", end: "10:30", category: "Gréneraie/Resto du Cœur", location: "Resto du Cœur" },
  { day: 2, start: "10:30", end: "12:00", category: "Gréneraie/Resto du Cœur", location: "Resto du Cœur" },
  { day: 2, start: "13:30", end: "15:00", category: "Gréneraie/Resto du Cœur", location: "Resto du Cœur" },
  { day: 3, start: "08:30", end: "10:00", category: "Préfecture", location: "Préfecture" },
  { day: 3, start: "10:00", end: "12:00", category: "Tour de Bretagne", location: "Tour de Bretagne" },
  { day: 3, start: "14:00", end: "15:30", category: "Tour de Bretagne", location: "Tour de Bretagne" },
  { day: 3, start: "15:30", end: "17:00", category: "Tour de Bretagne", location: "Tour de Bretagne" },
  { day: 3, start: "14:00", end: "15:30", category: "Hôtel-Dieu", location: "Hôtel-Dieu" },
  { day: 3, start: "15:30", end: "17:00", category: "Hôtel-Dieu", location: "Hôtel-Dieu" },
  { day: 4, start: "14:00", end: "15:30", category: "France Terre d’Asile", location: "France Terre d’Asile" },
  { day: 4, start: "15:30", end: "17:00", category: "France Terre d’Asile", location: "France Terre d’Asile" },
  { day: 5, start: "14:00", end: "15:30", category: "Hôtel-Dieu", location: "Hôtel-Dieu" },
  { day: 5, start: "15:30", end: "17:00", category: "Hôtel-Dieu", location: "Hôtel-Dieu" },
  { day: 6, start: "10:00", end: "11:30", category: "Pirmil", location: "Pirmil" },
  { day: 6, start: "11:30", end: "13:00", category: "Pirmil", location: "Pirmil" }
];

let OFFLINE_BANNER = null;
let THEME_TOGGLE = null;
let LANG_TOGGLE = null;
let MENU_BTN = null;
let SIDE_MENU = null;
let OVERLAY = null;
let SIDE_THEME_TOGGLE = null;
let SIDE_LANG_TOGGLE = null;
let MENU_CLOSE = null;
let CONSENT_TEXT = null;

let isOffline = !navigator.onLine;
let calendar = null;
let currentLang = localStorage.getItem("lang") || "fr";
let loadedRegistrations = [];

/**************************************************************
 * 🌐 Initialisation
 **************************************************************/
document.addEventListener("DOMContentLoaded", () => {
  OFFLINE_BANNER = document.getElementById("offline-banner");
  THEME_TOGGLE = document.getElementById("theme-toggle");
  LANG_TOGGLE = document.getElementById("lang-toggle");
  MENU_BTN = document.getElementById("menu-btn");
  SIDE_MENU = document.getElementById("side-menu");
  OVERLAY = document.getElementById("overlay");
  SIDE_THEME_TOGGLE = document.getElementById("side-theme-toggle");
  SIDE_LANG_TOGGLE = document.getElementById("side-lang-toggle");
  MENU_CLOSE = document.getElementById("menu-close");
  CONSENT_TEXT = document.getElementById("consent-text");

  appliquerTheme(localStorage.getItem("theme") || "light");
  syncLanguageButtons();
  updateStaticTexts();

  THEME_TOGGLE?.addEventListener("click", () => {
    appliquerTheme(document.body.classList.contains("dark") ? "light" : "dark");
  });
  SIDE_THEME_TOGGLE?.addEventListener("click", () => {
    appliquerTheme(document.body.classList.contains("dark") ? "light" : "dark");
  });

  LANG_TOGGLE?.addEventListener("click", toggleLanguage);
  SIDE_LANG_TOGGLE?.addEventListener("click", toggleLanguage);

  MENU_BTN?.addEventListener("click", openMenu);
  OVERLAY?.addEventListener("click", closeMenu);
  MENU_CLOSE?.addEventListener("click", closeMenu);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("menu-open")) closeMenu();
  });

  const consentModal = document.getElementById("consent-modal");
  const acceptConsentBtn = document.getElementById("accept-consent");
  if (!localStorage.getItem("tplConsentAccepted") && consentModal) {
    consentModal.classList.remove("hidden");
  }
  acceptConsentBtn?.addEventListener("click", () => {
    localStorage.setItem("tplConsentAccepted", "true");
    consentModal?.classList.add("hidden");
  });

  chargerCreneaux();
});

/**************************************************************
 * Menu + thème + langue
 **************************************************************/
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
  localStorage.setItem("theme", theme);
}

function traduireTexte(fr, ru) {
  return currentLang === "ru" ? ru : fr;
}

function toggleLanguage() {
  currentLang = currentLang === "fr" ? "ru" : "fr";
  localStorage.setItem("lang", currentLang);
  syncLanguageButtons();
  updateStaticTexts();
  chargerCreneaux();
}

function syncLanguageButtons() {
  const flag = currentLang === "fr" ? "🇫🇷" : "🇷🇺";
  if (LANG_TOGGLE) LANG_TOGGLE.textContent = flag;
  if (SIDE_LANG_TOGGLE) SIDE_LANG_TOGGLE.textContent = flag;
}

function updateStaticTexts() {
  const title = document.getElementById("slot-page-title");
  const description = document.getElementById("slot-page-description");
  const modalTitle = document.getElementById("slot-modal-title");
  const nameLabel = document.querySelector('label[for="slot-name"]');
  const nameInput = document.getElementById("slot-name");
  const saveBtn = document.getElementById("save-slot");
  const cancelBtn = document.getElementById("cancel-slot");
  const acceptConsentBtn = document.getElementById("accept-consent");

  if (title) title.textContent = traduireTexte("Inscription par créneaux proposés", "Запись на предложенные временные интервалы");
  if (description) {
    description.textContent = traduireTexte(
      "Choisissez un créneau disponible. Les créneaux déjà pris apparaissent comme réservés.",
      "Выберите свободный интервал. Уже занятые интервалы отображаются как забронированные."
    );
  }
  if (modalTitle) modalTitle.textContent = traduireTexte("Réserver un créneau", "Забронировать интервал");
  if (nameLabel) nameLabel.textContent = traduireTexte("Nom et prénom", "Имя и фамилия");
  if (nameInput) nameInput.placeholder = traduireTexte("Entrez votre nom et prénom", "Введите имя и фамилию");
  if (saveBtn) saveBtn.textContent = traduireTexte("✅ Réserver", "✅ Забронировать");
  if (cancelBtn) cancelBtn.textContent = traduireTexte("Annuler", "Отмена");
  if (acceptConsentBtn) acceptConsentBtn.textContent = traduireTexte("J'accepte", "Я принимаю");
  if (CONSENT_TEXT) {
    CONSENT_TEXT.textContent = traduireTexte(
      "En utilisant ce planning, vous acceptez d’écrire vos noms et prénoms. Aucune autre donnée personnelle n’est enregistrée.",
      "Используя это расписание, вы соглашаетесь указать свои имя и фамилию. Другие персональные данные не сохраняются."
    );
  }
}

/**************************************************************
 * Connexion réseau
 **************************************************************/
window.addEventListener("online", () => {
  isOffline = false;
  OFFLINE_BANNER?.classList.add("hidden");
  chargerCreneaux();
});

window.addEventListener("offline", () => {
  isOffline = true;
  OFFLINE_BANNER?.classList.remove("hidden");
});

/**************************************************************
 * Chargement + rendu des créneaux
 **************************************************************/
async function chargerCreneaux() {
  const loader = document.getElementById("loader");
  if (loader) {
    loader.classList.remove("hidden");
    loader.textContent = isOffline
      ? traduireTexte("Mode hors ligne — données locales...", "Автономный режим — локальные данные...")
      : traduireTexte("Chargement des créneaux...", "Загрузка интервалов...");
  }

  if (isOffline) {
    loadedRegistrations = JSON.parse(localStorage.getItem("tplEvents") || "[]");
    loader?.classList.add("hidden");
    return renderSlotCalendar();
  }

  try {
    const res = await fetch(PROXY_URL, { method: "GET", mode: "cors" });
    const text = await res.text();
    loadedRegistrations = JSON.parse(text);
    localStorage.setItem("tplEvents", JSON.stringify(loadedRegistrations));
  } catch (err) {
    console.warn("⚠️ Erreur de chargement, mode local :", err);
    loadedRegistrations = JSON.parse(localStorage.getItem("tplEvents") || "[]");
  }

  loader?.classList.add("hidden");
  renderSlotCalendar();
}

function renderSlotCalendar() {
  const calendarEl = document.getElementById("slot-calendar");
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
    selectable: false,
    editable: false,
    height: "auto",
    events: buildVisibleSlotEvents,
    eventClick: handleSlotClick,
    eventDidMount: (info) => {
      const status = info.event.extendedProps.status;
      info.el.classList.add(status === "taken" ? "slot-event-taken" : "slot-event-available");
    }
  });

  calendar.render();
}

function buildVisibleSlotEvents(fetchInfo, successCallback) {
  const events = [];
  const cursor = startOfDay(fetchInfo.start);

  while (cursor < fetchInfo.end) {
    const day = cursor.getDay();
    FIXED_SLOTS.filter((slot) => slot.day === day).forEach((slot) => {
      const start = combineDateAndTime(cursor, slot.start);
      const end = combineDateAndTime(cursor, slot.end);
      const registration = findRegistrationForSlot(start, end, slot.category);
      const isTaken = Boolean(registration);
      const title = isTaken
        ? traduireTexte(`Réservé — ${slot.location}`, `Занято — ${slot.location}`)
        : traduireTexte(`Disponible — ${slot.location}`, `Свободно — ${slot.location}`);

      events.push({
        id: buildSlotId(start, end, slot.category),
        title,
        start: toLocalDateTime(start),
        end: toLocalDateTime(end),
        backgroundColor: isTaken ? "#6c757d" : getCategoryColor(slot.category),
        borderColor: isTaken ? "#495057" : getCategoryColor(slot.category),
        textColor: "#ffffff",
        extendedProps: {
          status: isTaken ? "taken" : "available",
          slot,
          registrationId: registration?.id || null,
          registrationTitle: registration?.title || "",
          registrationStart: registration?.start || null,
          registrationEnd: registration?.end || null
        }
      });
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  successCallback(events);
}

function handleSlotClick(info) {
  if (info.event.extendedProps.status === "taken") {
    const person = info.event.extendedProps.registrationTitle;
    alert(traduireTexte(
      `Ce créneau est déjà réservé${person ? ` par ${person}` : ""}.`,
      `Этот интервал уже занят${person ? `: ${person}` : ""}.`
    ));
    return;
  }
  openSlotModal(info.event);
}

/**************************************************************
 * Réservation
 **************************************************************/
function openSlotModal(slotEvent) {
  const modal = document.getElementById("slot-modal");
  if (!modal) return;

  const modalContent = modal.querySelector(".modal-content");
  const summary = document.getElementById("slot-modal-summary");
  const nameInput = document.getElementById("slot-name");
  const saveBtn = document.getElementById("save-slot");
  const cancelBtn = document.getElementById("cancel-slot");
  const slot = slotEvent.extendedProps.slot;

  updateStaticTexts();
  if (summary) {
    summary.textContent = `${formatDate(slotEvent.start)} · ${slot.start}–${slot.end} · ${slot.location}`;
  }
  if (nameInput) nameInput.value = "";
  modal.classList.remove("hidden");
  setTimeout(() => nameInput?.focus(), 200);

  const closeModal = () => modal.classList.add("hidden");
  modal.onclick = (e) => { if (!modalContent.contains(e.target)) closeModal(); };
  cancelBtn.onclick = closeModal;
  saveBtn.onclick = async () => {
    const personName = nameInput.value.trim();
    if (!personName) {
      alert(traduireTexte("Merci d’indiquer votre nom et prénom.", "Пожалуйста, укажите имя и фамилию."));
      nameInput.focus();
      return;
    }

    const start = slotEvent.start;
    const end = slotEvent.end;
    if (findRegistrationForSlot(start, end, slot.category)) {
      alert(traduireTexte("Ce créneau vient d’être réservé. Merci d’en choisir un autre.", "Этот интервал только что заняли. Пожалуйста, выберите другой."));
      closeModal();
      chargerCreneaux();
      return;
    }

    const registration = {
      id: crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(),
      title: personName,
      start: toLocalDateTime(start),
      end: toLocalDateTime(end),
      category: slot.category,
      mode: "slot",
      location: slot.location
    };

    await saveRegistration(registration);
    closeModal();
    chargerCreneaux();
  };
}

async function saveRegistration(registration) {
  const saved = JSON.parse(localStorage.getItem("tplEvents") || "[]");
  const i = saved.findIndex((event) => event.id === registration.id);
  if (i >= 0) saved[i] = registration;
  else saved.push(registration);
  localStorage.setItem("tplEvents", JSON.stringify(saved));
  loadedRegistrations = saved;

  if (!isOffline) {
    try {
      await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "patch", data: [registration] })
      });
    } catch (err) {
      console.warn("⚠️ Erreur réseau, enregistrement local uniquement :", err);
    }
  }
}

/**************************************************************
 * Utilitaires
 **************************************************************/
function findRegistrationForSlot(start, end, category) {
  return loadedRegistrations.find((event) => {
    if (event.category !== category || !event.start || !event.end) return false;
    return intervalsOverlap(start, end, new Date(event.start), new Date(event.end));
  });
}

function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

function getCategoryColor(category) {
  const colors = {
    "Hôtel-Dieu": "#FFD43B",
    "Gréneraie/Resto du Cœur": "#2ECC71",
    "Préfecture": "#E74C3C",
    "Tour de Bretagne": "#3498DB",
    "France Terre d’Asile": "#9B59B6",
    "Pirmil": "#E67E22"
  };
  return colors[category] || "#6c757d";
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function combineDateAndTime(date, time) {
  const [hours, minutes] = time.split(":").map(Number);
  const d = new Date(date);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

function toLocalDateTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat(currentLang === "ru" ? "ru-RU" : "fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "long"
  }).format(date);
}

function buildSlotId(start, end, category) {
  return `${SLOT_EVENT_PREFIX}-${category}-${toLocalDateTime(start)}-${toLocalDateTime(end)}`.replace(/\s+/g, "-");
}
