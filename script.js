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

/**************************************************************
 * 🌍 LANGUES — français, russe, ukrainien, arménien, géorgien, ouzbek, kurde
 **************************************************************/

/** Soleil du drapeau kurde (21 rayons). */
function soleilKurde(cx, cy, r1, r2, n) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="#FEBD11"/><circle cx="${cx}" cy="${cy}" r="${(r2 * 0.95).toFixed(2)}" fill="#FEBD11"/>`;
}

/** Petite croix pleine (drapeau géorgien). */
function petiteCroix(cx, cy) {
  return `<rect x="${cx - 0.6}" y="${cy - 1.6}" width="1.2" height="3.2" fill="#FF0000"/>` +
         `<rect x="${cx - 1.6}" y="${cy - 0.6}" width="3.2" height="1.2" fill="#FF0000"/>`;
}

/*
 * Pour FullCalendar, ouzbek et kurde sont décrits ici (pas de fichier à charger) :
 * le fichier « ku » de FullCalendar est en sorani (alphabet arabe, de droite à gauche),
 * alors qu'on utilise ici le kurmandji (alphabet latin).
 */
const LANGS = {
  fr: { label: "Français",   fc: "fr",    stripes: ["#0055A4", "#FFFFFF", "#EF4135"], vertical: true },
  ru: { label: "Русский",    fc: "ru",    stripes: ["#FFFFFF", "#0039A6", "#D52B1E"] },
  uk: { label: "Українська", fc: "uk",    stripes: ["#0057B7", "#FFD700"] },
  hy: { label: "Հայերեն",    fc: "hy-am", stripes: ["#D90012", "#0033A0", "#F2A800"] },
  ka: {
    label: "ქართული",
    months: ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"],
    days: ["კვირა", "ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი"],
    shortDays: ["კვი", "ორშ", "სამ", "ოთხ", "ხუთ", "პარ", "შაბ"],
    fc: { code: "ka", week: { dow: 1, doy: 7 }, allDayText: "მთელი დღე",
          moreLinkText: (n) => "+ კიდევ " + n, noEventsText: "ჩანაწერები არ არის" },
    draw: `<rect width="30" height="20" fill="#FFFFFF"/>` +
          `<rect x="13" y="0" width="4" height="20" fill="#FF0000"/><rect x="0" y="8" width="30" height="4" fill="#FF0000"/>` +
          petiteCroix(6.5, 4) + petiteCroix(23.5, 4) + petiteCroix(6.5, 16) + petiteCroix(23.5, 16)
  },
  uz: {
    hidden: true, // masquée pour l'instant (traductions gardées pour plus tard)
    label: "Oʻzbekcha",
    months: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
    days: ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"],
    shortDays: ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"],
    fc: { code: "uz", week: { dow: 1, doy: 4 }, allDayText: "Kun boʻyi",
          moreLinkText: (n) => "+ yana " + n, noEventsText: "Yozuvlar yoʻq" },
    draw: `<rect width="30" height="20" fill="#FFFFFF"/>` +
          `<rect x="0" y="0" width="30" height="6.4" fill="#0099B5"/>` +
          `<rect x="0" y="6.4" width="30" height="0.6" fill="#CE1126"/>` +
          `<rect x="0" y="13" width="30" height="0.6" fill="#CE1126"/>` +
          `<rect x="0" y="13.6" width="30" height="6.4" fill="#1EB53A"/>` +
          `<circle cx="4.6" cy="3.2" r="2.2" fill="#FFFFFF"/><circle cx="5.4" cy="3.2" r="1.85" fill="#0099B5"/>` +
          `<circle cx="8.6" cy="2.2" r="0.45" fill="#FFFFFF"/><circle cx="10.2" cy="2.2" r="0.45" fill="#FFFFFF"/><circle cx="11.8" cy="2.2" r="0.45" fill="#FFFFFF"/>` +
          `<circle cx="8.6" cy="4.2" r="0.45" fill="#FFFFFF"/><circle cx="10.2" cy="4.2" r="0.45" fill="#FFFFFF"/><circle cx="11.8" cy="4.2" r="0.45" fill="#FFFFFF"/>`
  },
  ku: {
    hidden: true, // masquée pour l'instant (traductions gardées pour plus tard)
    label: "Kurdî (Kurmancî)",
    months: ["Rêbendan", "Reşemî", "Adar", "Avrêl", "Gulan", "Hezîran", "Tîrmeh", "Tebax", "Îlon", "Cotmeh", "Mijdar", "Berfanbar"],
    days: ["Yekşem", "Duşem", "Sêşem", "Çarşem", "Pêncşem", "În", "Şemî"],
    shortDays: ["Yş", "Dş", "Sş", "Çş", "Pş", "În", "Ş"],
    fc: { code: "ku", week: { dow: 1, doy: 4 }, allDayText: "Hemû roj",
          moreLinkText: (n) => "+ " + n + " zêdetir", noEventsText: "Tu tomar tune ne" },
    draw: `<rect x="0" y="0" width="30" height="6.7" fill="#ED2024"/>` +
          `<rect x="0" y="6.6" width="30" height="6.8" fill="#FFFFFF"/>` +
          `<rect x="0" y="13.3" width="30" height="6.7" fill="#278E43"/>` +
          soleilKurde(15, 10, 3.4, 2, 21)
  }
};

/**
 * Beaucoup de navigateurs (surtout Chrome sur Android) ne connaissent pas, ou mal, les noms
 * de mois et de jours en géorgien, ouzbek ou kurde : ils s'afficheraient en anglais
 * (« December », « Fri ») ou bizarrement (« 2026 M12 »).
 * Pour ces langues, on écrit donc nous-mêmes les dates avec les noms ci-dessus.
 */
function formatsDeSecours(code) {
  const info = LANGS[code];
  if (!info || !info.months) return {};

  const M = info.months, D = info.days, S = info.shortDays;
  const jour = (x) => new Date(x.marker).getUTCDay();
  const date = (x) => `${x.day} ${M[x.month]} ${x.year}`;
  const periode = (arg) => {
    const a = arg.start, b = arg.end || arg.start;
    if (a.year !== b.year) return `${date(a)} – ${date(b)}`;
    if (a.month !== b.month) return `${a.day} ${M[a.month]} – ${b.day} ${M[b.month]} ${b.year}`;
    if (a.day !== b.day) return `${a.day}–${b.day} ${M[a.month]} ${a.year}`;
    return date(a);
  };
  const heure = { hour: "2-digit", minute: "2-digit", hour12: false };
  return {
    slotLabelFormat: heure,
    eventTimeFormat: heure,
    views: {
      dayGridMonth: {
        titleFormat: (arg) => `${M[arg.date.month]} ${arg.date.year}`,
        dayHeaderFormat: (arg) => S[jour(arg.date)]
      },
      timeGridWeek: {
        titleFormat: periode,
        dayHeaderFormat: (arg) => `${S[jour(arg.date)]} ${arg.date.day}`
      },
      timeGridDay: {
        titleFormat: (arg) => `${D[jour(arg.date)]}, ${date(arg.date)}`,
        dayHeaderFormat: (arg) => D[jour(arg.date)]
      },
      listWeek: {
        titleFormat: periode,
        listDayFormat: (arg) => `${arg.date.day} ${M[arg.date.month]}`,
        listDaySideFormat: (arg) => D[jour(arg.date)]
      }
    }
  };
}

/**
 * Petit drapeau dessiné en SVG (les drapeaux emoji ne s'affichent pas sous Windows :
 * on y voyait « FR », « RU »…).
 */
function flagSvg(code) {
  const info = LANGS[code] || LANGS.fr;
  const w = 30, h = 20;
  let inner = info.draw;
  if (!inner) {
    const n = info.stripes.length;
    inner = info.stripes.map((color, i) => info.vertical
      ? `<rect x="${(w / n) * i}" y="0" width="${w / n + 0.5}" height="${h}" fill="${color}"/>`
      : `<rect x="0" y="${(h / n) * i}" width="${w}" height="${h / n + 0.5}" fill="${color}"/>`).join("");
  }
  return `<svg class="flag" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${inner}</svg>`;
}

const I18N = {
  fr: {
    navPlanning: "Planning",
    navInstructions: "Instructions",
    navGestion: "Gestion",
    openMenu: "Ouvrir le menu",
    closeMenu: "Fermer le menu",
    changeTheme: "Changer de thème",
    changeLang: "Changer de langue",
    offlineBanner: "🚫 Vous êtes hors ligne — mode local activé",
    loading: "Chargement du calendrier...",
    loadingOffline: "Mode hors ligne — données locales...",
    addEvent: "Ajouter un événement",
    consent: "En utilisant ce planning, vous acceptez d’écrire vos noms et prénoms. Aucune autre donnée personnelle n’est enregistrée.",
    consentAccept: "J'accepte",
    today: "Aujourd’hui", month: "Mois", week: "Semaine", day: "Jour", list: "Liste",
    noEvents: "Aucun créneau sur cette période",
    newEvent: "Nouvel événement",
    editEvent: "Modifier l’événement",
    save: "💾 Enregistrer",
    cancel: "Annuler",
    close: "Fermer",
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
    errorEnd: "La fin doit être après le début.",
    deleteSlot: "🔒 Supprimer ce créneau (administrateur)"
  },
  ru: {
    navPlanning: "Расписание",
    navInstructions: "Инструкции",
    navGestion: "Управление",
    openMenu: "Открыть меню",
    closeMenu: "Закрыть меню",
    changeTheme: "Сменить тему",
    changeLang: "Сменить язык",
    offlineBanner: "🚫 Нет подключения к интернету — автономный режим",
    loading: "Загрузка календаря...",
    loadingOffline: "Автономный режим — локальные данные...",
    addEvent: "Добавить запись",
    consent: "Пользуясь этим расписанием, вы соглашаетесь указывать свои фамилию и имя. Другие персональные данные не сохраняются.",
    consentAccept: "Принимаю",
    today: "Сегодня", month: "Месяц", week: "Неделя", day: "День", list: "Список",
    noEvents: "В этот период записей нет",
    newEvent: "Новая запись",
    editEvent: "Изменить запись",
    save: "💾 Сохранить",
    cancel: "Отмена",
    close: "Закрыть",
    participantsLabel: "Участники (не более 3)",
    person: "Участник",
    nomPlaceholder: "ФАМИЛИЯ",
    prenomPlaceholder: "Имя",
    addPerson: "➕ Добавить участника",
    remove: "Удалить участника",
    startLabel: "Начало",
    endLabel: "Конец",
    categoryLabel: "Место стенда",
    errorNames: "Укажите фамилию и имя каждого участника.",
    errorStart: "Укажите дату и время начала.",
    errorEnd: "Время окончания должно быть позже начала.",
    deleteSlot: "🔒 Удалить запись (администратор)"
  },
  uk: {
    navPlanning: "Розклад",
    navInstructions: "Інструкції",
    navGestion: "Керування",
    openMenu: "Відкрити меню",
    closeMenu: "Закрити меню",
    changeTheme: "Змінити тему",
    changeLang: "Змінити мову",
    offlineBanner: "🚫 Немає підключення до інтернету — автономний режим",
    loading: "Завантаження календаря...",
    loadingOffline: "Автономний режим — локальні дані...",
    addEvent: "Додати запис",
    consent: "Користуючись цим розкладом, ви погоджуєтеся вказувати своє прізвище та ім’я. Інші персональні дані не зберігаються.",
    consentAccept: "Погоджуюся",
    today: "Сьогодні", month: "Місяць", week: "Тиждень", day: "День", list: "Список",
    noEvents: "У цей період записів немає",
    newEvent: "Новий запис",
    editEvent: "Змінити запис",
    save: "💾 Зберегти",
    cancel: "Скасувати",
    close: "Закрити",
    participantsLabel: "Учасники (не більше 3)",
    person: "Учасник",
    nomPlaceholder: "ПРІЗВИЩЕ",
    prenomPlaceholder: "Ім’я",
    addPerson: "➕ Додати учасника",
    remove: "Видалити учасника",
    startLabel: "Початок",
    endLabel: "Кінець",
    categoryLabel: "Місце стенда",
    errorNames: "Вкажіть прізвище та ім’я кожного учасника.",
    errorStart: "Вкажіть дату й час початку.",
    errorEnd: "Час закінчення має бути пізніше за початок.",
    deleteSlot: "🔒 Видалити запис (адміністратор)"
  },
  hy: {
    navPlanning: "Ժամանակացույց",
    navInstructions: "Հրահանգներ",
    navGestion: "Կառավարում",
    openMenu: "Բացել ընտրացանկը",
    closeMenu: "Փակել ընտրացանկը",
    changeTheme: "Փոխել թեման",
    changeLang: "Փոխել լեզուն",
    offlineBanner: "🚫 Ինտերնետ կապ չկա — անցանց ռեժիմ",
    loading: "Օրացույցը բեռնվում է...",
    loadingOffline: "Անցանց ռեժիմ — տեղային տվյալներ...",
    addEvent: "Ավելացնել գրանցում",
    consent: "Օգտվելով այս ժամանակացույցից՝ դուք համաձայնում եք նշել ձեր ազգանունը և անունը։ Այլ անձնական տվյալներ չեն պահպանվում։",
    consentAccept: "Համաձայն եմ",
    today: "Այսօր", month: "Ամիս", week: "Շաբաթ", day: "Օր", list: "Ցուցակ",
    noEvents: "Այս ժամանակահատվածում գրանցումներ չկան",
    newEvent: "Նոր գրանցում",
    editEvent: "Փոփոխել գրանցումը",
    save: "💾 Պահպանել",
    cancel: "Չեղարկել",
    close: "Փակել",
    participantsLabel: "Մասնակիցներ (առավելագույնը 3)",
    person: "Մասնակից",
    nomPlaceholder: "ԱԶԳԱՆՈՒՆ",
    prenomPlaceholder: "Անուն",
    addPerson: "➕ Ավելացնել մասնակից",
    remove: "Հեռացնել մասնակցին",
    startLabel: "Սկիզբ",
    endLabel: "Ավարտ",
    categoryLabel: "Ստենդի վայրը",
    errorNames: "Նշեք յուրաքանչյուր մասնակցի ազգանունը և անունը։",
    errorStart: "Նշեք սկզբի ամսաթիվը և ժամը։",
    errorEnd: "Ավարտը պետք է լինի սկզբից հետո։",
    deleteSlot: "🔒 Ջնջել գրանցումը (ադմինիստրատոր)"
  },
  ka: {
    navPlanning: "განრიგი",
    navInstructions: "ინსტრუქციები",
    navGestion: "მართვა",
    openMenu: "მენიუს გახსნა",
    closeMenu: "მენიუს დახურვა",
    changeTheme: "თემის შეცვლა",
    changeLang: "ენის შეცვლა",
    offlineBanner: "🚫 ინტერნეტთან კავშირი არ არის — ხაზგარეშე რეჟიმი",
    loading: "კალენდარი იტვირთება...",
    loadingOffline: "ხაზგარეშე რეჟიმი — ადგილობრივი მონაცემები...",
    addEvent: "ჩანაწერის დამატება",
    consent: "ამ განრიგით სარგებლობისას თქვენ თანხმდებით, მიუთითოთ თქვენი გვარი და სახელი. სხვა პერსონალური მონაცემები არ ინახება.",
    consentAccept: "ვეთანხმები",
    today: "დღეს", month: "თვე", week: "კვირა", day: "დღე", list: "სია",
    noEvents: "ამ პერიოდში ჩანაწერები არ არის",
    newEvent: "ახალი ჩანაწერი",
    editEvent: "ჩანაწერის შეცვლა",
    save: "💾 შენახვა",
    cancel: "გაუქმება",
    close: "დახურვა",
    participantsLabel: "მონაწილეები (მაქსიმუმ 3)",
    person: "მონაწილე",
    nomPlaceholder: "გვარი",
    prenomPlaceholder: "სახელი",
    addPerson: "➕ მონაწილის დამატება",
    remove: "მონაწილის წაშლა",
    startLabel: "დასაწყისი",
    endLabel: "დასასრული",
    categoryLabel: "სტენდის ადგილი",
    errorNames: "მიუთითეთ თითოეული მონაწილის გვარი და სახელი.",
    errorStart: "მიუთითეთ დაწყების თარიღი და დრო.",
    errorEnd: "დასრულება დაწყების შემდეგ უნდა იყოს.",
    deleteSlot: "🔒 ჩანაწერის წაშლა (ადმინისტრატორი)"
  },
  uz: {
    navPlanning: "Jadval",
    navInstructions: "Yoʻriqnoma",
    navGestion: "Boshqaruv",
    openMenu: "Menyuni ochish",
    closeMenu: "Menyuni yopish",
    changeTheme: "Mavzuni oʻzgartirish",
    changeLang: "Tilni oʻzgartirish",
    offlineBanner: "🚫 Internet aloqasi yoʻq — oflayn rejim",
    loading: "Kalendar yuklanmoqda...",
    loadingOffline: "Oflayn rejim — mahalliy maʼlumotlar...",
    addEvent: "Yozuv qoʻshish",
    consent: "Ushbu jadvaldan foydalanib, siz familiyangiz va ismingizni yozishga rozilik bildirasiz. Boshqa shaxsiy maʼlumotlar saqlanmaydi.",
    consentAccept: "Roziman",
    today: "Bugun", month: "Oy", week: "Hafta", day: "Kun", list: "Roʻyxat",
    noEvents: "Bu davrda yozuvlar yoʻq",
    newEvent: "Yangi yozuv",
    editEvent: "Yozuvni oʻzgartirish",
    save: "💾 Saqlash",
    cancel: "Bekor qilish",
    close: "Yopish",
    participantsLabel: "Ishtirokchilar (koʻpi bilan 3 kishi)",
    person: "Ishtirokchi",
    nomPlaceholder: "FAMILIYA",
    prenomPlaceholder: "Ism",
    addPerson: "➕ Ishtirokchi qoʻshish",
    remove: "Ishtirokchini olib tashlash",
    startLabel: "Boshlanishi",
    endLabel: "Tugashi",
    categoryLabel: "Stend joyi",
    errorNames: "Har bir ishtirokchining familiyasi va ismini kiriting.",
    errorStart: "Boshlanish sanasi va vaqtini kiriting.",
    errorEnd: "Tugash vaqti boshlanishdan keyin boʻlishi kerak.",
    deleteSlot: "🔒 Yozuvni oʻchirish (administrator)"
  },
  ku: {
    navPlanning: "Bername",
    navInstructions: "Rêwerz",
    navGestion: "Rêveberî",
    openMenu: "Menûyê veke",
    closeMenu: "Menûyê bigire",
    changeTheme: "Temayê biguherîne",
    changeLang: "Zimên biguherîne",
    offlineBanner: "🚫 Girêdana înternetê tune ye — moda negirêdayî",
    loading: "Salname tê barkirin...",
    loadingOffline: "Moda negirêdayî — daneyên herêmî...",
    addEvent: "Tomarekê zêde bike",
    consent: "Bi bikaranîna vê bernameyê, hûn qebûl dikin ku paşnav û navê xwe binivîsin. Tu daneyên din ên kesane nayên tomarkirin.",
    consentAccept: "Ez qebûl dikim",
    today: "Îro", month: "Meh", week: "Hefte", day: "Roj", list: "Lîste",
    noEvents: "Di vê demê de tu tomar tune ne",
    newEvent: "Tomara nû",
    editEvent: "Tomarê biguherîne",
    save: "💾 Tomar bike",
    cancel: "Betal bike",
    close: "Bigire",
    participantsLabel: "Beşdar (herî zêde 3)",
    person: "Beşdar",
    nomPlaceholder: "PAŞNAV",
    prenomPlaceholder: "Nav",
    addPerson: "➕ Beşdarekî zêde bike",
    remove: "Vî beşdarî rake",
    startLabel: "Destpêk",
    endLabel: "Dawî",
    categoryLabel: "Cihê standê",
    errorNames: "Paşnav û navê her beşdarî binivîsin.",
    errorStart: "Dîrok û demjimêra destpêkê binivîsin.",
    errorEnd: "Dawî divê piştî destpêkê be.",
    deleteSlot: "🔒 Tomarê jê bibe (rêveber)"
  }
};

/** Texte traduit dans la langue courante (repli : français). */
function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.fr[key] || key;
}

/** Traduit les éléments marqués data-i18n (texte), data-i18n-title et data-i18n-aria. */
function appliquerTraductions() {
  document.documentElement.lang = currentLang;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-title]").forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  const flag = flagSvg(currentLang);
  if (LANG_TOGGLE) LANG_TOGGLE.innerHTML = flag;
  if (SIDE_LANG_TOGGLE) SIDE_LANG_TOGGLE.innerHTML = flag;
  updateConsentText();
}

/** Petit menu de choix de langue sous le bouton drapeau. */
function ouvrirMenuLangue(button) {
  fermerMenuLangue();
  const menu = document.createElement("div");
  menu.id = "lang-menu";
  menu.className = "lang-menu";
  menu.setAttribute("role", "menu");
  Object.entries(LANGS).filter(([, info]) => !info.hidden).forEach(([code, info]) => {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitemradio");
    item.setAttribute("aria-checked", String(code === currentLang));
    item.className = "lang-menu-item" + (code === currentLang ? " active" : "");
    item.innerHTML = flagSvg(code);
    item.append(" " + info.label);
    item.addEventListener("click", (e) => {
      e.stopPropagation();
      fermerMenuLangue();
      if (code !== currentLang) changerLangue(code);
    });
    menu.appendChild(item);
  });
  document.body.appendChild(menu);

  const r = button.getBoundingClientRect();
  const left = Math.min(r.left, window.innerWidth - menu.offsetWidth - 8);
  menu.style.top = `${r.bottom + 6}px`;
  menu.style.left = `${Math.max(8, left)}px`;
  setTimeout(() => document.addEventListener("click", fermerMenuLangue, { once: true }), 0);
}

function fermerMenuLangue() {
  document.getElementById("lang-menu")?.remove();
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
const langueDisponible = (code) => !!(LANGS[code] && !LANGS[code].hidden);
let currentLang = langueDisponible(localStorage.getItem("lang")) ? localStorage.getItem("lang") : "fr";
// Langue masquée choisie auparavant : retour au français (aussi pour Instructions et hors ligne)
if (localStorage.getItem("lang") && !langueDisponible(localStorage.getItem("lang"))) localStorage.setItem("lang", "fr");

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
  appliquerTraductions();
  [LANG_TOGGLE, SIDE_LANG_TOGGLE].forEach(btn => btn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (document.getElementById("lang-menu")) return fermerMenuLangue();
    ouvrirMenuLangue(btn);
  }));

  // Menu latéral
  MENU_BTN?.addEventListener("click", openMenu);
  OVERLAY?.addEventListener("click", closeMenu);
  MENU_CLOSE?.addEventListener("click", closeMenu);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    fermerMenuLangue();
    if (document.body.classList.contains("menu-open")) closeMenu();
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
function changerLangue(langue) {
  currentLang = langue;
  localStorage.setItem("lang", langue);
  appliquerTraductions();
  if (calendar) renderCalendar(JSON.parse(localStorage.getItem("tplEvents") || "[]"));

  // 🔔 Notifier les pages ouvertes
  document.dispatchEvent(
    new CustomEvent("langChanged", { detail: langue })
  );
}



function updateConsentText() {
  if (CONSENT_TEXT) CONSENT_TEXT.textContent = t("consent");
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
const REFRESH_EVERY_MS = 2 * 60 * 1000; // rafraîchissement automatique : toutes les 2 minutes
let lastLoad = 0;
let pendingSaves = 0;   // envois en cours : on ne rafraîchit pas pendant ce temps
let saveCount = 0;      // nombre total d'envois lancés (pour ignorer une lecture devenue périmée)
let loading = false;

/**
 * Charge les événements depuis la Google Sheet.
 * silent = true : rafraîchissement en arrière-plan (pas de message, le calendrier garde sa vue et sa date).
 */
async function chargerPlanning({ silent = false } = {}) {
  if (!document.getElementById("planning")) return; // page sans calendrier
  if (loading) return;
  const loader = document.getElementById("loader");
  if (loader && !silent) {
    loader.classList.remove("hidden");
    loader.textContent = isOffline ? t("loadingOffline") : t("loading");
  }

  let events = [];
  if (isOffline) {
    events = JSON.parse(localStorage.getItem("tplEvents") || "[]");
    loader && loader.classList.add("hidden");
    return renderCalendar(events);
  }

  loading = true;
  const savesBefore = saveCount;
  try {
    const res = await fetch(PROXY_URL, { method: "GET", mode: "cors" });
    const text = await res.text();
    events = JSON.parse(text);
    if (!Array.isArray(events)) throw new Error("Réponse inattendue : " + text.slice(0, 200));
    // Un enregistrement a eu lieu pendant la lecture : ces données sont peut-être d'avant, on les ignore
    if (saveCount !== savesBefore) {
      loader && loader.classList.add("hidden");
      return;
    }
    localStorage.setItem("tplEvents", JSON.stringify(events));
    lastLoad = Date.now();
  } catch (err) {
    console.warn("⚠️ Erreur de chargement, mode local :", err);
    events = JSON.parse(localStorage.getItem("tplEvents") || "[]");
  } finally {
    loading = false;
  }

  loader && loader.classList.add("hidden");
  // Pendant qu'une fenêtre est ouverte ou qu'un envoi est en cours, on garde l'affichage actuel
  if (silent && (pendingSaves > 0 || uneFenetreEstOuverte())) return;
  renderCalendar(events);
}

function uneFenetreEstOuverte() {
  return !!document.querySelector(".modal:not(.hidden)");
}

/** Rafraîchit le planning si la page est visible et en ligne. */
function rafraichirPlanning() {
  if (document.hidden || isOffline || !calendar) return;
  if (pendingSaves > 0 || uneFenetreEstOuverte()) return;
  chargerPlanning({ silent: true });
}

setInterval(rafraichirPlanning, REFRESH_EVERY_MS);
// En revenant sur l'onglet / l'appli après plus de 30 s : rafraîchissement immédiat
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && Date.now() - lastLoad > 30 * 1000) rafraichirPlanning();
});

/**************************************************************
 * Calendrier
 **************************************************************/
const isMobile = () => window.innerWidth <= 900;

function toCalendarEvent(e) {
  const color = getCategoryColor(e.category);
  return {
    id: e.id,
    title: e.title,
    start: e.start,
    end: e.end,
    backgroundColor: color,
    borderColor: color,
    extendedProps: { category: e.category }
  };
}

function renderCalendar(events) {
  const calendarEl = document.getElementById("planning");
  if (!calendarEl) return;

  // Rafraîchissement : on garde la vue et la date affichées
  let view = null;
  let date = null;
  if (calendar) {
    view = calendar.view.type;
    date = calendar.getDate();
    calendar.destroy();
  }

  const mobile = isMobile();
  // La vue « mois » n'existe pas sur mobile
  if (mobile && view === "dayGridMonth") view = null;
  if (!mobile && view && view.startsWith("list")) view = null;

  calendar = new FullCalendar.Calendar(calendarEl, {
    locale: (LANGS[currentLang] || LANGS.fr).fc,
    firstDay: 1,
    nowIndicator: true,
    initialView: view || (mobile ? "timeGridWeek" : "dayGridMonth"),
    initialDate: date || undefined,
    headerToolbar: mobile
      ? { left: "timeGridDay,timeGridWeek,listWeek", center: "title", right: "prev,next today" }
      : { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" },
    buttonText: { today: t("today"), month: t("month"), week: t("week"), day: t("day"), list: t("list") },
    noEventsText: t("noEvents"),
    ...formatsDeSecours(currentLang),
    slotMinTime: "08:00:00",
    slotMaxTime: "18:00:00",
    allDaySlot: false,
    selectable: true,
    selectLongPressDelay: 600,
    // 🔒 Pas de glisser-déposer : un événement ne peut plus être déplacé par accident.
    // Pour changer l'heure ou le jour, on ouvre l'événement et on modifie Début / Fin.
    editable: false,
    height: "auto",
    events: events.filter(e => e && e.title).map(toCalendarEvent),
    // En vue liste : afficher aussi le point TPL sous les noms
    eventContent: (arg) => {
      if (!arg.view.type.startsWith("list")) return true;
      const wrap = document.createElement("div");
      const names = document.createElement("div");
      names.className = "list-event-names";
      names.textContent = arg.event.title;
      wrap.appendChild(names);
      if (arg.event.extendedProps.category) {
        const place = document.createElement("div");
        place.className = "list-event-place";
        place.textContent = "📍 " + arg.event.extendedProps.category;
        wrap.appendChild(place);
      }
      return { domNodes: [wrap] };
    },
    select: (info) => openEventModal(null, info),
    eventClick: (info) => openEventModal(info.event)
  });

  calendar.render();
}

// Passage téléphone ↔ ordinateur (rotation, redimensionnement) : on adapte la vue
let lastMobile = isMobile();
window.addEventListener("resize", () => {
  if (isMobile() === lastMobile || !calendar) return;
  lastMobile = isMobile();
  renderCalendar(JSON.parse(localStorage.getItem("tplEvents") || "[]"));
});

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
async function saveEvent(event) {
  let saved = JSON.parse(localStorage.getItem("tplEvents") || "[]");
  const i = saved.findIndex((e) => e.id === event.id);
  if (i >= 0) saved[i] = event;
  else saved.push(event);
  localStorage.setItem("tplEvents", JSON.stringify(saved));

  if (!isOffline) {
    pendingSaves++;
    saveCount++;
    try {
      await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, // pas de requête préalable CORS
        body: JSON.stringify({ mode: "patch", data: [event] }),
      });
    } catch (err) {
      console.warn("⚠️ Erreur réseau, enregistrement local uniquement :", err);
    } finally {
      pendingSaves--;
    }
  }
}

/** Retire un événement du calendrier et de la copie locale (après suppression par l'administrateur). */
function removeEventLocal(id) {
  const saved = JSON.parse(localStorage.getItem("tplEvents") || "[]").filter(e => String(e.id) !== String(id));
  localStorage.setItem("tplEvents", JSON.stringify(saved));
  calendar?.getEventById(id)?.remove();
}

/**************************************************************
 * Participants (nom + prénom, 3 maximum)
 **************************************************************/
const MAX_PARTICIPANTS = 3;

/** "jean-pierre" → "Jean-Pierre" */
function formatPrenom(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, letter) => sep + majuscules(letter));
}

/**
 * Met en majuscules, sauf l'alphabet géorgien : il n'a pas de majuscules d'usage
 * (toUpperCase() le transformerait en « mtavruli », mal affiché sur beaucoup d'appareils).
 */
function majuscules(value) {
  return value.replace(/[^\u10A0-\u10FF\u1C90-\u1CBF\u2D00-\u2D2F]+/g, (part) => part.toUpperCase());
}

function formatNom(value) {
  return majuscules(value.trim().replace(/\s+/g, " "));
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
    nom.value = majuscules(nom.value);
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

  const deleteBtn = document.getElementById("delete-event");
  // Textes de la fenêtre dans la langue courante
  const t = Object.fromEntries(Object.keys(I18N.fr).map(key => [key, window.t(key)]));

  if (labels.participantsLabel) labels.participantsLabel.textContent = t.participantsLabel;
  if (labels.startLabel) labels.startLabel.textContent = t.startLabel;
  if (labels.endLabel) labels.endLabel.textContent = t.endLabel;
  if (labels.categoryLabel) labels.categoryLabel.textContent = t.categoryLabel;
  if (saveBtn) saveBtn.textContent = t.save;
  if (cancelBtn) cancelBtn.textContent = event ? t.close : t.cancel;
  if (deleteBtn) {
    deleteBtn.textContent = t.deleteSlot;
    deleteBtn.classList.toggle("hidden", !event);
  }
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
  }

  modal.classList.remove("hidden");
  setTimeout(() => document.querySelector("#participants .participant-nom")?.focus(), 300);

  const closeModal = () => modal.classList.add("hidden");
  modal.onclick = (e) => { if (!modalContent.contains(e.target)) closeModal(); };
  if (cancelBtn) cancelBtn.onclick = closeModal;
  if (deleteBtn && event) {
    // Suppression réservée à l'administrateur : fenêtre spéciale + code (voir admin.js)
    deleteBtn.onclick = () => {
      closeModal();
      window.adminSupprimerCreneau?.({
        id: event.id,
        title: event.title,
        start: event.start,
        end: event.end,
        category: event.extendedProps?.category || ""
      });
    };
  }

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
      calendar?.addEvent(toCalendarEvent(newEvent));

      // Sauvegarde (local + serveur si disponible)
      saveEvent(newEvent);
      closeModal();
    };
  }
}
