// admin.js — Gestion des points TPL (page Instructions), protégée par un code
// Le code est vérifié par le Google Apps Script : il n'est jamais écrit dans ce fichier.
// Dépend de script.js (PROXY_URL, getPoints, setPoints).

(() => {
  const CODE_KEY = "tplAdminCode"; // gardé seulement le temps de l'onglet (sessionStorage)

  const $ = (id) => document.getElementById(id);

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

  /* ------------------------------------------------------------
     🧰 Utilitaires
     ------------------------------------------------------------ */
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
    if (!confirm(`Supprimer le point « ${name} » ?\n\nLes événements déjà inscrits sur ce point restent dans le planning.`)) return;
    await withBusy(button, async () => {
      try {
        await adminPost({ action: "deletePoint", name });
        showMessage(msg, `🗑️ Point « ${name} » supprimé.`);
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });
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

    // Fermer en cliquant à côté
    ["admin-code-modal", "admin-panel"].forEach(id => {
      $(id).addEventListener("click", (e) => { if (e.target.id === id) $(id).classList.add("hidden"); });
    });

    document.addEventListener("pointsChanged", () => {
      if ($("admin-panel").classList.contains("hidden")) return;
      renderPointsList();
    });
  });
})();
