# 📅 Planning TPL

**Planning TPL** est une application web progressive (PWA) permettant de consulter, gérer et exporter un planning de manière simple, moderne et responsive.  
Elle fonctionne **en ligne et hors ligne**, s’adapte à tous les écrans, et propose une **interface multilingue** avec un mode clair/sombre automatique.

---

## 🚀 Fonctionnalités principales

- 📆 Affichage du planning avec **FullCalendar**
- 🌍 Interface **multilingue** (français, russe, etc.)
- 🌗 **Mode clair / sombre** automatique et manuel
- ✏️ **Édition locale** des événements
- 📱 **Responsive** (mobile, tablette, ordinateur)
- 🔌 **Fonctionnement hors ligne** (Service Worker)
- 📲 **PWA installable** (ajout à l’écran d’accueil)
- 🛡️ Gestion robuste des erreurs et fallback hors ligne

---

## 🧱 Technologies utilisées

- **HTML5**
- **CSS3**
- **JavaScript (Vanilla)**
- **FullCalendar**
- **Service Workers**
- **Web App Manifest (PWA)**
- **LocalStorage**
- **Google Apps Script** (backend pour certaines fonctionnalités)

---

## 📁 Structure du projet

```text
📦 planning-tpl
├── index.html
├── instructions.html
├── offline.html
├── style.css
├── script.js
├── service-worker.js
├── manifest.json
├── planning.json
├── tpl-logo.png
├── tpl-logo-blue.svg
├── favicon.ico
└── icons/


⚙️ Installation
	1.	Cloner le dépôt :

git clone https://github.com/ton-utilisateur/planning-tpl.git
	2.	Ouvrir le projet :

Ouvrir le fichier index.html dans un navigateur moderne
ou lancer un serveur local pour un fonctionnement optimal des Service Workers.

⸻

📲 Installation PWA

L’application peut être installée sur ordinateur ou mobile via l’option
« Ajouter à l’écran d’accueil » proposée par le navigateur.

⸻

🌍 Langues

La langue est gérée dynamiquement et mémorisée dans le navigateur via le localStorage.
Le changement de langue est immédiat et ne nécessite pas de rechargement de page.

⸻

📴 Mode hors ligne

Les fichiers essentiels sont mis en cache afin de permettre la consultation du planning sans connexion internet.
Une page dédiée s’affiche automatiquement en cas d’absence de réseau.

⸻

✅ État du projet

Projet terminé, stable et entièrement fonctionnel.
Prêt à être utilisé et déployé.

⸻

👤 Auteur

Timothé Devin

⸻

📄 Licence

Ce projet est distribué sous licence MIT.
Il peut être librement utilisé, modifié et redistribué.


---

## 🔒 Administration (points TPL)

En bas de la page **Instructions**, le bouton « 🔒 Gérer les points TPL » ouvre, après saisie d'un code, un panneau pour
ajouter, recolorer ou supprimer des **points TPL** (nom + couleur). Ils apparaissent dans la liste « Point TPL » et la légende du planning.

Le code est vérifié par le Google Apps Script (`apps-script/Code.gs`), jamais dans le site.
Pour l'installer : copier `apps-script/Code.gs` dans Extensions → Apps Script de la Google Sheet,
ajouter la propriété de script `ADMIN_CODE` (Paramètres du projet → Propriétés du script),
puis **Déployer → Gérer les déploiements → Modifier → Nouvelle version**.

## 🖼️ Image de la page Planning

Sous l'image de la page **Planning**, le bouton « 🔒 Modifier l'image » (même code) permet de remplacer l'image,
de la supprimer ou de remettre l'image d'origine (`programme-tpl.png`).
Les images envoyées sont rangées dans le dossier Google Drive « Planning TPL — images » ; les anciennes partent à la corbeille.

## 👥 Inscription

Chaque événement contient de 1 à 3 personnes, avec **nom et prénom obligatoires**.
Le nom est écrit automatiquement en majuscules ; l'événement est enregistré sous la forme `DUPONT Jean, MARTIN Paul`.
