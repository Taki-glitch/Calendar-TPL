// admin.js — Panneau d'administration (page Instructions), protégé par un code
// Le code est vérifié par le Google Apps Script : il n'est jamais écrit dans ce fichier.
// Dépend de script.js (PROXY_URL, getPoints, setPoints, getCategoryColor, isOffline).

(() => {
  const CODE_KEY = "tplAdminCode"; // gardé seulement le temps de l'onglet (sessionStorage)

  const $ = (id) => document.getElementById(id);
  let allEvents = [];

  /* ------------------------------------------------------------
     🌐 Appels au script Google
     ------------------------------------------------------------ */
  async function adminPost(payload) {
    if (!navigator.onLine) throw new Error("Vous êtes hors ligne.");
    const res = await fetch(PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "admin", code: sessionStorage.getItem(CODE_KEY) || "", ...payload })
    });
    let data;
    try {
      data = JSON.parse(await res.text());
    } catch (e) {
      throw new Error("Réponse inattendue du serveur. Le script Google a-t-il bien été mis à jour ?");
    }
    if (!data || data.status !== "success") {
      throw new Error((data && data.message ? data.message : "Erreur inconnue").replace(/^Error:\s*/, ""));
    }
    if (Array.isArray(data.points)) setPoints(data.points);
    return data;
  }

  async function fetchEvents() {
    const res = await fetch(PROXY_URL, { method: "GET", mode: "cors" });
    const data = JSON.parse(await res.text());
    if (!Array.isArray(data)) throw new Error("Impossible de lire le planning.");
    localStorage.setItem("tplEvents", JSON.stringify(data));
    return data;
  }

  /* ------------------------------------------------------------
     🧰 Utilitaires
     ------------------------------------------------------------ */
  const pad = (n) => String(n).padStart(2, "0");
  const toLocalDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function showMessage(el, text, isError = false) {
    el.textContent = text;
    el.classList.toggle("admin-error", isError);
    el.classList.toggle("admin-success", !isError && !!text);
  }

  async function withBusy(button, fn) {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "⏳ Patientez…";
    try { await fn(); } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  function formatEvent(e) {
    const start = new Date(e.start);
    const end = new Date(e.end);
    if (isNaN(start)) return e.start || "(sans date)";
    const day = start.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
    const t = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return `${day} ${t(start)}${isNaN(end) ? "" : "–" + t(end)}`;
  }

  /* ------------------------------------------------------------
     🔒 Fenêtre du code
     ------------------------------------------------------------ */
  function openCodeModal() {
    if (sessionStorage.getItem(CODE_KEY)) return openPanel();
    showMessage($("admin-code-message"), "");
    $("admin-code-input").value = "";
    $("admin-code-modal").classList.remove("hidden");
    setTimeout(() => $("admin-code-input").focus(), 100);
  }

  async function submitCode() {
    const code = $("admin-code-input").value.trim();
    const msg = $("admin-code-message");
    if (!code) return showMessage(msg, "Entrez le code.", true);

    await withBusy($("admin-code-submit"), async () => {
      sessionStorage.setItem(CODE_KEY, code);
      try {
        await adminPost({ action: "checkCode" });
        $("admin-code-modal").classList.add("hidden");
        openPanel();
      } catch (err) {
        sessionStorage.removeItem(CODE_KEY);
        showMessage(msg, err.message, true);
      }
    });
  }

  /* ------------------------------------------------------------
     🛠️ Panneau d'administration
     ------------------------------------------------------------ */
  function openPanel() {
    $("admin-panel").classList.remove("hidden");
    renderPointsList();
    fillPointSelects();
    if (!$("slot-date").value) $("slot-date").value = toLocalDate(new Date());
    loadEventsList();
  }

  function closePanel() {
    $("admin-panel").classList.add("hidden");
  }

  function logout() {
    sessionStorage.removeItem(CODE_KEY);
    closePanel();
  }

  /* ---------- 📍 Points TPL ---------- */
  function renderPointsList() {
    const list = $("admin-points-list");
    list.innerHTML = "";
    getPoints().forEach(p => {
      const li = document.createElement("li");
      li.className = "admin-row";

      const dot = document.createElement("span");
      dot.className = "legend-color";
      dot.style.background = p.color;

      const name = document.createElement("span");
      name.className = "admin-row-label";
      name.textContent = p.name;

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "admin-small-btn";
      edit.title = "Modifier la couleur";
      edit.textContent = "✏️";
      edit.onclick = () => {
        $("point-name").value = p.name;
        $("point-color").value = p.color;
        $("point-name").focus();
      };

      const del = document.createElement("button");
      del.type = "button";
      del.className = "admin-small-btn admin-danger";
      del.title = "Supprimer ce point";
      del.textContent = "🗑️";
      del.onclick = () => deletePoint(p.name, del);

      li.append(dot, name, edit, del);
      list.appendChild(li);
    });
  }

  function fillPointSelects() {
    const points = getPoints();
    [["slot-point", false], ["delete-filter", true]].forEach(([id, withAll]) => {
      const select = $(id);
      if (!select) return;
      const current = select.value;
      select.innerHTML = "";
      if (withAll) select.appendChild(new Option("Tous les points", ""));
      points.forEach(p => select.appendChild(new Option(p.name, p.name)));
      if ([...select.options].some(o => o.value === current)) select.value = current;
    });
  }

  async function savePoint() {
    const msg = $("admin-points-message");
    const name = $("point-name").value.trim();
    const color = $("point-color").value;
    if (!name) return showMessage(msg, "Indiquez le nom du point.", true);

    await withBusy($("point-save"), async () => {
      try {
        await adminPost({ action: "addPoint", name, color });
        $("point-name").value = "";
        showMessage(msg, `✅ Point « ${name} » enregistré.`);
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });
  }

  async function deletePoint(name, button) {
    const msg = $("admin-points-message");
    if (!confirm(`Supprimer le point « ${name} » ?\n\nLes créneaux déjà créés pour ce point restent dans le planning.`)) return;
    await withBusy(button, async () => {
      try {
        await adminPost({ action: "deletePoint", name });
        showMessage(msg, `🗑️ Point « ${name} » supprimé.`);
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });
  }

  /* ---------- ➕ Création de créneaux ---------- */
  function buildSlots() {
    const category = $("slot-point").value;
    const date = $("slot-date").value;
    const start = $("slot-start").value;
    const end = $("slot-end").value;
    const weeks = Math.max(1, Math.min(52, parseInt($("slot-weeks").value, 10) || 1));
    const title = $("slot-title").value.trim();

    if (!category) throw new Error("Choisissez un point TPL.");
    if (!date || !start || !end) throw new Error("Indiquez la date, l'heure de début et l'heure de fin.");
    if (end <= start) throw new Error("L'heure de fin doit être après l'heure de début.");

    const [y, m, d] = date.split("-").map(Number);
    const slots = [];
    for (let i = 0; i < weeks; i++) {
      const day = toLocalDate(new Date(y, m - 1, d + 7 * i));
      slots.push({ category, title, start: `${day}T${start}`, end: `${day}T${end}` });
    }
    return slots;
  }

  async function createSlots() {
    const msg = $("admin-slots-message");
    let slots;
    try { slots = buildSlots(); } catch (err) { return showMessage(msg, err.message, true); }

    const n = slots.length;
    if (n > 1 && !confirm(`Créer ${n} créneaux (un par semaine) ?`)) return;

    await withBusy($("slot-create"), async () => {
      try {
        const data = await adminPost({ action: "addSlots", slots });
        showMessage(msg, "✅ " + (data.message || `${n} créneau(x) créé(s).`));
        loadEventsList();
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });
  }

  /* ---------- 🗑️ Suppression de créneaux / événements ---------- */
  async function loadEventsList() {
    const msg = $("admin-delete-message");
    showMessage(msg, "Chargement du planning…");
    try {
      allEvents = await fetchEvents();
      showMessage(msg, "");
    } catch (err) {
      allEvents = JSON.parse(localStorage.getItem("tplEvents") || "[]");
      showMessage(msg, "Planning non actualisé (hors ligne ?) : liste locale affichée.", true);
    }
    renderEventsList();
  }

  function renderEventsList() {
    const list = $("admin-events-list");
    const filter = $("delete-filter").value;
    const showPast = $("delete-show-past").checked;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const events = allEvents
      .filter(e => e && e.id)
      .filter(e => !filter || e.category === filter)
      .filter(e => showPast || isNaN(new Date(e.start)) || new Date(e.end || e.start) >= today)
      .sort((a, b) => new Date(a.start) - new Date(b.start));

    list.innerHTML = "";
    if (!events.length) {
      const li = document.createElement("li");
      li.className = "admin-empty";
      li.textContent = "Aucun créneau à afficher.";
      list.appendChild(li);
    }

    events.forEach(e => {
      const li = document.createElement("li");
      li.className = "admin-row";

      const label = document.createElement("label");
      label.className = "admin-row-label admin-check";

      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = e.id;

      const dot = document.createElement("span");
      dot.className = "legend-color";
      dot.style.background = getCategoryColor(e.category);

      const text = document.createElement("span");
      text.textContent = `${formatEvent(e)} · ${e.category || "?"} · ${e.title || "(sans titre)"}`;

      label.append(box, dot, text);
      li.appendChild(label);
      list.appendChild(li);
    });
    updateDeleteButton();
  }

  function selectedIds() {
    return [...$("admin-events-list").querySelectorAll("input[type=checkbox]:checked")].map(b => b.value);
  }

  function updateDeleteButton() {
    const n = selectedIds().length;
    $("delete-selected").textContent = n ? `🗑️ Supprimer (${n})` : "🗑️ Supprimer la sélection";
    $("delete-selected").disabled = n === 0;
  }

  async function deleteSelected() {
    const msg = $("admin-delete-message");
    const ids = selectedIds();
    if (!ids.length) return;
    if (!confirm(`Supprimer définitivement ${ids.length} créneau(x) du planning ?`)) return;

    await withBusy($("delete-selected"), async () => {
      try {
        const data = await adminPost({ action: "deleteEvents", ids });
        await loadEventsList();
        showMessage(msg, "✅ " + (data.message || "Supprimé."));
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });
    updateDeleteButton();
  }

  /* ------------------------------------------------------------
     🚀 Branchements
     ------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("admin-open")) return;

    $("admin-open").addEventListener("click", openCodeModal);
    $("admin-code-submit").addEventListener("click", submitCode);
    $("admin-code-cancel").addEventListener("click", () => $("admin-code-modal").classList.add("hidden"));
    $("admin-code-input").addEventListener("keydown", (e) => { if (e.key === "Enter") submitCode(); });

    $("admin-close").addEventListener("click", closePanel);
    $("admin-logout").addEventListener("click", logout);

    $("point-save").addEventListener("click", savePoint);
    $("slot-create").addEventListener("click", createSlots);
    $("delete-filter").addEventListener("change", renderEventsList);
    $("delete-show-past").addEventListener("change", renderEventsList);
    $("delete-refresh").addEventListener("click", loadEventsList);
    $("delete-selected").addEventListener("click", deleteSelected);
    $("admin-events-list").addEventListener("change", updateDeleteButton);

    // Fermer en cliquant à côté
    ["admin-code-modal", "admin-panel"].forEach(id => {
      $(id).addEventListener("click", (e) => { if (e.target.id === id) $(id).classList.add("hidden"); });
    });

    document.addEventListener("pointsChanged", () => {
      if ($("admin-panel").classList.contains("hidden")) return;
      renderPointsList();
      fillPointSelects();
      renderEventsList();
    });
  });
})();
