// gestion.js — Page « Gestion » : liste des présentoirs et vérification mensuelle.
// Réservé : le code d'accès (le même que pour l'administration) est vérifié par le script Google.
// Dépend de script.js (PROXY_URL).

(() => {
  const CODE_KEY = "tplAdminCode"; // même clé que admin.js : un seul code par onglet
  const $ = (id) => document.getElementById(id);
  let presentoirs = [];
  let ouvert = null; // présentoir dont le formulaire de vérification est ouvert

  async function gestionPost(payload) {
    if (!navigator.onLine) throw new Error("Vous êtes hors ligne.");
    let res;
    try {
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
    try { data = JSON.parse(text); } catch (e) {
      throw new Error("Réponse inattendue du serveur (HTTP " + res.status + "). Le script Google a-t-il bien été redéployé en « Nouvelle version » ?");
    }
    if (!data || data.status !== "success") {
      const msg = (data && data.message ? data.message : "Erreur inconnue").replace(/^Error:\s*/, "");
      if (/Action inconnue/.test(msg)) throw new Error("Le script Google n'est pas encore à jour : recopiez le nouveau Code.gs et redéployez-le en « Nouvelle version ».");
      throw new Error(msg);
    }
    if (Array.isArray(data.presentoirs)) {
      presentoirs = data.presentoirs;
      localStorage.setItem("tplPresentoirs", JSON.stringify(presentoirs));
    }
    return data;
  }

  function message(el, text, isError = false) {
    el.textContent = text;
    el.classList.toggle("admin-error", isError);
    el.classList.toggle("admin-success", !isError && !!text);
  }

  async function occupe(button, fn) {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "⏳ Patientez…";
    try { await fn(); } finally { button.disabled = false; button.textContent = label; }
  }

  /* ---------- Dates ---------- */
  const dateFr = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  /** Vérifié pendant le mois en cours ? */
  function verifieCeMois(p) {
    if (!p.lastCheck) return false;
    const d = new Date(p.lastCheck), now = new Date();
    return !isNaN(d) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }

  /* ---------- Affichage ---------- */
  function afficher() {
    const list = $("gestion-list");
    list.innerHTML = "";

    const aFaire = presentoirs.filter(p => !verifieCeMois(p)).length;
    const mois = new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    $("gestion-resume").textContent = !presentoirs.length ? ""
      : aFaire === 0 ? `✅ Tous les présentoirs ont été vérifiés en ${mois}.`
      : `⚠️ ${aFaire} présentoir${aFaire > 1 ? "s" : ""} à vérifier en ${mois}.`;

    if (!presentoirs.length) {
      const li = document.createElement("li");
      li.className = "admin-empty";
      li.textContent = "Aucun présentoir pour l'instant.";
      list.appendChild(li);
      return;
    }

    presentoirs.forEach(p => {
      const ok = verifieCeMois(p);
      const li = document.createElement("li");
      li.className = "gestion-item" + (ok ? " gestion-ok" : " gestion-todo");

      const head = document.createElement("div");
      head.className = "gestion-item-head";
      const name = document.createElement("strong");
      name.textContent = p.name;
      const badge = document.createElement("span");
      badge.className = "gestion-badge";
      badge.textContent = ok ? "✅ Vérifié ce mois-ci" : "⚠️ À vérifier";
      head.append(name, badge);
      li.appendChild(head);

      const detail = document.createElement("div");
      detail.className = "gestion-detail";
      if (p.lastCheck) {
        const etat = [
          p.propre === "Oui" ? "propre" : "pas propre",
          p.publications === "Oui" ? "assez de publications" : "publications à compléter"
        ].join(" · ");
        detail.textContent = `Dernière vérification : ${dateFr(p.lastCheck)} — ${etat}`;
        if (p.remarque) {
          const rq = document.createElement("div");
          rq.className = "gestion-remarque";
          rq.textContent = "📝 " + p.remarque;
          detail.appendChild(rq);
        }
      } else {
        detail.textContent = "Jamais vérifié.";
      }
      li.appendChild(detail);

      const actions = document.createElement("div");
      actions.className = "gestion-actions";
      const check = document.createElement("button");
      check.type = "button";
      check.className = "admin-primary";
      check.textContent = "🔍 Vérifier";
      check.addEventListener("click", () => { ouvert = ouvert === p.name ? null : p.name; afficher(); });
      const del = document.createElement("button");
      del.type = "button";
      del.className = "admin-small-btn admin-danger";
      del.title = "Retirer ce présentoir de la liste";
      del.setAttribute("aria-label", `Retirer « ${p.name} »`);
      del.textContent = "🗑️";
      del.addEventListener("click", () => supprimer(p.name, del));
      actions.append(check, del);
      li.appendChild(actions);

      if (ouvert === p.name) li.appendChild(formulaire(p));
      list.appendChild(li);
    });
  }

  function formulaire(p) {
    const form = document.createElement("div");
    form.className = "gestion-form";
    const case1 = caseACocher("Le présentoir est propre", true);
    const case2 = caseACocher("Il y a assez de publications", true);
    const remarque = document.createElement("textarea");
    remarque.rows = 2;
    remarque.maxLength = 500;
    remarque.placeholder = "Remarque (facultatif) : publications manquantes, réparation…";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "admin-primary";
    save.textContent = "💾 Enregistrer la vérification";
    save.addEventListener("click", () => occupe(save, async () => {
      try {
        await gestionPost({
          action: "checkPresentoir", name: p.name,
          propre: case1.input.checked, publications: case2.input.checked, remarque: remarque.value
        });
        ouvert = null;
        afficher();
        message($("gestion-message"), `Vérification de « ${p.name} » enregistrée.`);
      } catch (err) { message($("gestion-message"), err.message, true); }
    }));
    form.append(case1.label, case2.label, remarque, save);
    return form;
  }

  function caseACocher(texte, coche) {
    const label = document.createElement("label");
    label.className = "admin-check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = coche;
    label.append(input, " " + texte);
    return { label, input };
  }

  /* ---------- Actions ---------- */
  async function supprimer(name, button) {
    if (!confirm(`Retirer « ${name} » de la liste des présentoirs ?`)) return;
    await occupe(button, async () => {
      try {
        await gestionPost({ action: "deletePresentoir", name });
        afficher();
        message($("gestion-message"), `« ${name} » a été retiré.`);
      } catch (err) { message($("gestion-message"), err.message, true); }
    });
  }

  async function ajouter() {
    const input = $("gestion-new-name");
    const name = input.value.trim();
    if (!name) return message($("gestion-message"), "Indiquez le nom du présentoir.", true);
    await occupe($("gestion-add"), async () => {
      try {
        await gestionPost({ action: "addPresentoir", name });
        input.value = "";
        afficher();
        message($("gestion-message"), `« ${name} » a été ajouté.`);
      } catch (err) { message($("gestion-message"), err.message, true); }
    });
  }

  /* ---------- Connexion ---------- */
  function montrer(etat) {
    $("gestion-login").classList.toggle("hidden", etat !== "login");
    $("gestion-content").classList.toggle("hidden", etat !== "liste");
    $("gestion-loading").classList.toggle("hidden", etat !== "chargement");
  }

  async function charger() {
    montrer("chargement");
    try {
      await gestionPost({ action: "listPresentoirs" });
      montrer("liste");
      afficher();
    } catch (err) {
      sessionStorage.removeItem(CODE_KEY);
      montrer("login");
      message($("gestion-code-message"), err.message, true);
    }
  }

  async function valider() {
    const code = $("gestion-code").value.trim();
    if (!code) return message($("gestion-code-message"), "Entrez le code.", true);
    message($("gestion-code-message"), "");
    sessionStorage.setItem(CODE_KEY, code);
    await charger();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("gestion-list")) return;
    $("gestion-code-submit").addEventListener("click", valider);
    $("gestion-code").addEventListener("keydown", (e) => { if (e.key === "Enter") valider(); });
    $("gestion-add").addEventListener("click", ajouter);
    $("gestion-new-name").addEventListener("keydown", (e) => { if (e.key === "Enter") ajouter(); });
    $("gestion-logout").addEventListener("click", () => {
      sessionStorage.removeItem(CODE_KEY);
      presentoirs = [];
      $("gestion-code").value = "";
      montrer("login");
    });
    if (sessionStorage.getItem(CODE_KEY)) charger();
    else montrer("login");
  });
})();
