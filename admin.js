// admin.js — Fonctions réservées, protégées par un code :
//   • page Instructions : gestion des points TPL
//   • page Planning     : modification / suppression de l'image, suppression d'un créneau
// Le code est vérifié par le Google Apps Script : il n'est jamais écrit dans ce fichier.
// Dépend de script.js (PROXY_URL, getPoints, setPoints, storeImageState, getCachedImageState, removeEventLocal).

(() => {
  const CODE_KEY = "tplAdminCode"; // gardé seulement le temps de l'onglet (sessionStorage)

  const $ = (id) => document.getElementById(id);
  let afterCode = null; // ce qu'on ouvre une fois le code validé

  /* ------------------------------------------------------------
     🌐 Appels au script Google
     ------------------------------------------------------------ */
  async function adminPost(payload) {
    if (!navigator.onLine) throw new Error("Vous êtes hors ligne.");
    let res;
    try {
      // "text/plain" évite la requête préalable CORS (OPTIONS) que le proxy
      // Cloudflare ne transmet pas : le script Google lit le JSON quand même.
      res = await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ mode: "admin", code: sessionStorage.getItem(CODE_KEY) || "", ...payload })
      });
    } catch (e) {
      throw new Error("Impossible de joindre le serveur (" + e.message + ").");
    }
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.warn("Réponse du serveur :", res.status, text.slice(0, 500));
      throw new Error("Réponse inattendue du serveur (HTTP " + res.status + "). Le script Google a-t-il bien été redéployé en « Nouvelle version » ?");
    }
    if (!data || data.status !== "success") {
      throw new Error((data && data.message ? data.message : "Erreur inconnue").replace(/^Error:\s*/, ""));
    }
    if (Array.isArray(data.points)) setPoints(data.points);
    if (data.image && data.image.status) storeImageState(data.image);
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
  function openCodeModal(next) {
    afterCode = next;
    if (sessionStorage.getItem(CODE_KEY)) return next();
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
        afterCode?.();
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
     🖼️ Image de la page Planning
     ------------------------------------------------------------ */
  const MAX_SIDE = 2000;                    // pixels (côté le plus long)
  const KEEP_ORIGINAL_BELOW = 1.5 * 1024 * 1024; // une image déjà légère est envoyée telle quelle
  let pendingImage = null;                  // data URL prête à envoyer

  function openImagePanel() {
    $("image-panel").classList.remove("hidden");
    $("image-file").value = "";
    $("image-new-preview").classList.add("hidden");
    $("image-upload").disabled = true;
    pendingImage = null;
    showMessage($("image-message"), "");
    renderImagePreview(getCachedImageState());
  }

  function closeImagePanel() {
    $("image-panel").classList.add("hidden");
  }

  function renderImagePreview(state) {
    const preview = $("image-preview");
    if (!preview) return;
    const status = state?.status === "custom" && !state.data ? "default" : (state?.status || "default");
    const current = $("programme-image");
    const src = status === "none" ? "" : (current?.getAttribute("src") || "programme-tpl.png");
    preview.classList.toggle("hidden", !src);
    $("image-preview-empty").classList.toggle("hidden", !!src);
    if (src) preview.src = src;
    $("image-delete").disabled = status === "none";
    $("image-reset").disabled = status === "default";
  }

  const readAsDataURL = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Lecture du fichier impossible."));
    reader.readAsDataURL(blob);
  });

  /** Réduit l'image si elle est trop grande ou trop lourde (sinon l'envoie telle quelle). */
  async function prepareImage(file) {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Choisissez une image JPEG, PNG, WebP ou GIF.");

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Ce fichier n'est pas une image lisible."));
        i.src = url;
      });

      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale === 1 && file.size <= KEEP_ORIGINAL_BELOW) return readAsDataURL(file);

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; // fond blanc pour les images transparentes
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.88);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function onImageChosen() {
    const msg = $("image-message");
    const file = $("image-file").files[0];
    pendingImage = null;
    $("image-upload").disabled = true;
    $("image-new-preview").classList.add("hidden");
    if (!file) return;

    try {
      showMessage(msg, "Préparation de l'image…");
      pendingImage = await prepareImage(file);
      $("image-new-preview").src = pendingImage;
      $("image-new-preview").classList.remove("hidden");
      $("image-upload").disabled = false;
      const kb = Math.round(pendingImage.length * 0.75 / 1024);
      showMessage(msg, `Image prête (${kb} Ko). Cliquez sur « Mettre en ligne ».`);
    } catch (err) {
      showMessage(msg, err.message, true);
    }
  }

  async function imageAction(button, payload, success) {
    const msg = $("image-message");
    await withBusy(button, async () => {
      try {
        await adminPost(payload);
        showMessage(msg, success);
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });
    renderImagePreview(getCachedImageState());
  }

  async function uploadImage() {
    if (!pendingImage) return;
    await imageAction($("image-upload"), { action: "setImage", data: pendingImage }, "✅ Nouvelle image en ligne.");
    if ($("image-message").classList.contains("admin-success")) {
      pendingImage = null;
      $("image-file").value = "";
      $("image-new-preview").classList.add("hidden");
      $("image-upload").disabled = true;
    }
  }

  function deleteImage() {
    if (!confirm("Supprimer l'image de la page Planning ?\n\nVous pourrez en remettre une à tout moment.")) return;
    imageAction($("image-delete"), { action: "deleteImage" }, "🗑️ Image supprimée de la page.");
  }

  function resetImage() {
    if (!confirm("Remettre l'image d'origine du site ?")) return;
    imageAction($("image-reset"), { action: "resetImage" }, "↩️ Image d'origine remise.");
  }

  /* ------------------------------------------------------------
     🗑️ Suppression d'un créneau (page Planning)
     ------------------------------------------------------------ */
  let slotToDelete = null;

  function formatSlotDate(start, end) {
    if (!start) return "";
    const day = start.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const time = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return end ? `${day}, ${time(start)} – ${time(end)}` : `${day}, ${time(start)}`;
  }

  function openDeletePanel(slot) {
    slotToDelete = slot;
    $("delete-slot-names").textContent = slot.title || "";
    $("delete-slot-date").textContent = formatSlotDate(slot.start, slot.end);
    $("delete-slot-place").textContent = slot.category ? "📍 " + slot.category : "";
    showMessage($("delete-slot-message"), "");
    $("delete-slot-confirm").disabled = false;
    $("delete-slot-panel").classList.remove("hidden");
  }

  function closeDeletePanel() {
    $("delete-slot-panel").classList.add("hidden");
    slotToDelete = null;
  }

  async function confirmDeleteSlot() {
    if (!slotToDelete) return;
    const msg = $("delete-slot-message");
    const slot = slotToDelete;
    let ok = false;

    await withBusy($("delete-slot-confirm"), async () => {
      try {
        if (!navigator.onLine) throw new Error("Vous êtes hors ligne.");
        // Le script Google supprime la ligne quand le titre est vide ET que le code est bon
        const res = await fetch(PROXY_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            mode: "patch",
            code: sessionStorage.getItem(CODE_KEY) || "",
            data: [{ id: slot.id, title: "" }]
          })
        });
        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch (e) {
          throw new Error("Réponse inattendue du serveur (HTTP " + res.status + ").");
        }
        if (!data || data.status !== "success") {
          throw new Error((data && data.message ? data.message : "Erreur inconnue").replace(/^Error:\s*/, ""));
        }
        // Le script répond « N événement(s) traité(s) » : 0 = rien supprimé
        if (parseInt(data.message, 10) === 0) {
          throw new Error("Ce créneau n'a pas été trouvé dans la Google Sheet (déjà supprimé ?) ou le code n'est plus valable.");
        }
        removeEventLocal(slot.id);
        ok = true;
      } catch (err) {
        showMessage(msg, err.message, true);
      }
    });

    if (ok) {
      showMessage(msg, "🗑️ Créneau supprimé.");
      $("delete-slot-confirm").disabled = true;
      setTimeout(closeDeletePanel, 1200);
    }
  }

  // Appelé par la fenêtre d'un événement (script.js) : demande le code puis ouvre la fenêtre de suppression
  window.adminSupprimerCreneau = (slot) => {
    if (!$("delete-slot-panel") || !slot || !slot.id) return;
    openCodeModal(() => openDeletePanel(slot));
  };

  /* ------------------------------------------------------------
     🚀 Branchements
     ------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("admin-code-modal")) return;

    // Fenêtre du code (commune aux deux pages)
    $("admin-code-submit").addEventListener("click", submitCode);
    $("admin-code-cancel").addEventListener("click", () => $("admin-code-modal").classList.add("hidden"));
    $("admin-code-input").addEventListener("keydown", (e) => { if (e.key === "Enter") submitCode(); });

    // Page Instructions : points TPL
    if ($("admin-open")) {
      $("admin-open").addEventListener("click", () => openCodeModal(openPanel));
      $("admin-close").addEventListener("click", closePanel);
      $("admin-logout").addEventListener("click", logout);
      $("point-save").addEventListener("click", savePoint);
      document.addEventListener("pointsChanged", () => {
        if ($("admin-panel").classList.contains("hidden")) return;
        renderPointsList();
      });
    }

    // Page Planning : image
    if ($("image-admin-open")) {
      $("image-admin-open").addEventListener("click", () => openCodeModal(openImagePanel));
      $("image-panel-close").addEventListener("click", closeImagePanel);
      $("image-logout").addEventListener("click", () => { sessionStorage.removeItem(CODE_KEY); closeImagePanel(); });
      $("image-file").addEventListener("change", onImageChosen);
      $("image-upload").addEventListener("click", uploadImage);
      $("image-delete").addEventListener("click", deleteImage);
      $("image-reset").addEventListener("click", resetImage);
    }

    // Page Planning : suppression d'un créneau
    if ($("delete-slot-panel")) {
      $("delete-slot-confirm").addEventListener("click", confirmDeleteSlot);
      $("delete-slot-cancel").addEventListener("click", closeDeletePanel);
      $("delete-slot-logout").addEventListener("click", () => { sessionStorage.removeItem(CODE_KEY); closeDeletePanel(); });
    }

    // Fermer en cliquant à côté
    ["admin-code-modal", "admin-panel", "image-panel", "delete-slot-panel"].forEach(id => {
      $(id)?.addEventListener("click", (e) => { if (e.target.id === id) $(id).classList.add("hidden"); });
    });
  });
})();
