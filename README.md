# 📅 Planning TPL

Site d'inscription aux créneaux TPL (présentoir) de Nantes.
Chacun peut voir le planning, s'inscrire sur un créneau (1 à 3 personnes) et modifier son inscription.
Les données sont enregistrées dans une **Google Sheet** via un **Google Apps Script**.

Site en ligne : https://taki-glitch.github.io/Calendar-TPL/

---

## 🚀 Fonctionnalités

- 📆 **Planning** avec FullCalendar
  - ordinateur : vues Mois / Semaine / Jour ;
  - téléphone : vue **Semaine** par défaut, et boutons en haut pour passer en **Jour** ou en **Liste**
    (créneaux de la semaine, avec les noms et le point TPL).
- 👥 **Inscription** de 1 à 3 personnes, nom et prénom obligatoires
  (le nom est mis en majuscules : `DUPONT Jean, MARTIN Paul`).
- ✏️ **Modification** : on clique sur un créneau pour changer les personnes, l'heure ou le point TPL.
  Le glisser-déposer est désactivé, pour qu'un créneau ne soit pas déplacé par accident avec le doigt.
- 🔄 **Rafraîchissement automatique** du planning toutes les 2 minutes, et dès qu'on revient sur la page
  (sans changer la semaine affichée, et jamais pendant qu'une fenêtre est ouverte).
- 🌍 **4 langues** : français 🇫🇷, russe 🇷🇺, ukrainien 🇺🇦, arménien 🇦🇲 (bouton drapeau en haut à droite).
  Le choix est mémorisé dans le navigateur.
- 🌗 Mode clair / sombre.
- 📲 **PWA** installable sur l'écran d'accueil, consultation hors ligne de la dernière version du planning.
- 🗺️ Page **Instructions** avec la carte des points TPL (uMap).

## 🔒 Fonctions réservées (code administrateur)

Le code est vérifié par le Google Apps Script, il n'est jamais écrit dans le site.
Une fois le code saisi, il reste valable jusqu'à la fermeture de l'onglet (bouton « 🔓 Se déconnecter » pour l'oublier avant).

| Où | Bouton | Ce que ça fait |
| --- | --- | --- |
| Planning, dans la fenêtre d'un créneau | « 🔒 Supprimer ce créneau (administrateur) » | Ouvre une fenêtre de confirmation, puis supprime le créneau du planning et de la Google Sheet |
| Planning, sous l'image | « 🔒 Modifier l'image » | Remplacer, supprimer ou remettre l'image d'origine (`programme-tpl.png`). Les images envoyées vont dans le dossier Google Drive « Planning TPL — images » |
| Instructions, en bas de page | « 🔒 Gérer les points TPL » | Ajouter, recolorer ou supprimer des points TPL (nom + couleur), qui apparaissent dans la liste « Point TPL » et la légende |

Les autres utilisateurs ne peuvent pas supprimer un créneau : ils contactent le responsable des inscriptions.

## 🧱 Fonctionnement technique

```text
Navigateur ──► Cloudflare Worker (proxy) ──► Google Apps Script ──► Google Sheet « Planning » / « Points »
                                                              └──► Google Drive (image du planning)
```

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page Planning (calendrier, fenêtres d'inscription et d'administration) |
| `instructions.html` | Page Instructions (textes dans les 4 langues, carte, gestion des points TPL) |
| `script.js` | Calendrier, inscription, traductions de l'interface (`I18N`), rafraîchissement automatique |
| `admin.js` | Fonctions protégées par le code (points TPL, image, suppression d'un créneau) |
| `style.css` | Styles (clair / sombre, mobile) |
| `service-worker.js` | Cache hors ligne (le code du site est toujours repris du réseau en priorité) |
| `offline.html` | Page affichée sans connexion |
| `apps-script/Code.gs` | Code du Google Apps Script (à copier dans l'éditeur Apps Script) |

Les adresses du script Google (`GAS_URL`) et du proxy (`PROXY_BASE`) sont en haut de `script.js`.

## ⚙️ Installer ou mettre à jour le Google Apps Script

1. Ouvrir la Google Sheet → **Extensions → Apps Script**.
2. Remplacer le code par celui de `apps-script/Code.gs`.
3. **Paramètres du projet ⚙️ → Propriétés du script** :
   - `ADMIN_CODE` : le code administrateur (obligatoire) ;
   - `NOTIFY_EMAIL` : adresse qui reçoit un e-mail à chaque inscription ou modification (facultatif, par défaut le propriétaire du script).
4. **Déployer → Gérer les déploiements → ✏️ Modifier → Version : Nouvelle version → Déployer**
   (garder le même déploiement pour que l'URL ne change pas).

Si le site affiche « Trop de tentatives », lancer la fonction `debloquerCodeAdmin` depuis l'éditeur Apps Script.

## 🌍 Traductions

- Interface (menus, fenêtre d'inscription, calendrier) : objet `I18N` dans `script.js`.
- Page Instructions : objet `translations` dans `instructions.html`.
- Noms des jours et des mois du calendrier : fichiers de langue FullCalendar chargés dans `index.html`.

Pour corriger un texte, modifier la langue voulue dans ces objets (mêmes clés pour toutes les langues).

## 🖥️ Tester en local

Le service worker demande un serveur (pas d'ouverture directe du fichier) :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000/index.html
```

Après une mise à jour du site, les utilisateurs reçoivent la nouvelle version au chargement suivant.
En cas de doute, augmenter `CACHE_VERSION` dans `service-worker.js`.

## 👤 Auteur

Timothé Devin. Contact pour les inscriptions, les affiches et les incidents : Gleb VALIVAKHIN.

## 📄 Licence

MIT.
