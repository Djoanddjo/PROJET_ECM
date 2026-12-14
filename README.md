# EduCLoud_CM (base GESCOLA) — Système de Gestion Éducative

Maquette de plateforme de gestion scolaire (Primaire · Secondaire · Supérieur), **sans dépendance ni framework**.
Le projet, auparavant un seul fichier de ~10 900 lignes, est maintenant découpé : **un dossier par écran** (HTML + CSS + JS) et des dossiers communs.

## Utilisation

| Besoin | Commande |
|---|---|
| Lancer l'application | ouvrir `index.html` (double-clic, aucun serveur) |
| Régénérer `index.html` après modification | `node build.mjs` (ou `npm run build`) |
| Reconstruire automatiquement | `npm run watch` |
| Produire un fichier unique autonome | `npm run bundle` → `dist/gescola.html` |
| Vérifier le manifeste | `npm run check` |

> Le HTML des écrans vit dans des fragments ; `build.mjs` les assemble dans `index.html`. Il ne transforme rien (pas de minification, pas de réécriture).
> Les scripts sont des fichiers classiques (pas de modules ES) : tout reste en portée globale, comme avant, et l'ouverture en `file://` fonctionne.

## Arborescence

```
gescola/
├── index.html              ← GÉNÉRÉ (ne pas éditer)
├── build.mjs               ← assemblage
├── dist/gescola.html       ← GÉNÉRÉ : version monofichier
├── docs/                   ← ancienne documentation technique
└── src/
    ├── manifest.json       ← ORDRE de chargement des CSS, écrans et scripts
    ├── index.template.html ← squelette de la page
    ├── layout/             ← header, footer, toast (html + css)
    ├── styles/             ← variables, base, fil d'Ariane, composants communs
    ├── themes/             ← thème 3D brillant, fonds d'écran
    ├── i18n/               ← dictionnaires (10 langues), moteur de traduction, RTL
    ├── core/               ← data, utils, préférences, auth, crypto, navigation, routeur, main
    ├── shared/             ← état partagé (établissement, élèves)
    └── screens/            ← UN DOSSIER PAR ÉCRAN
        ├── accueil/  section/  module/  feature/  parametres/  connexion/  configuration/
        ├── inscription/ registre/ emploi-temps/ notes/ communication/ frais/ sante/
        │   activites/ presences/ cantine/ transport/ bibliotheque/        (Primaire, certains partagés)
        ├── enseignants/ series/ examens/ orientation/ discipline/ vie-scolaire/ statistiques/   (Secondaire)
        └── universite/ (11 écrans) · cfs/ (8) · autres/ (5)                (Supérieur)
```
Chaque dossier d'écran contient `<nom>.html`, `<nom>.css`, `<nom>.js`. Les groupes Supérieur ont un `.html` par écran et un seul `.js`.
Les écrans Primaire/Secondaire partagent parfois le même écran (inscription, notes, communication, frais, bibliothèque).

## Parcours administrateur
1. Connexion admin d'un niveau → page **Configuration** : étape 1 *Identité de l'établissement* (nom, logo, e-mail, contacts, combinaison de couleurs, image de l'établissement, mot de bienvenue) + structure, rôles, modules, sécurité.
2. Clic sur **Appliquer** → `#/bienvenue/<niveau>` (page de bienvenue, 3 s) → `#/admin/<niveau>` (tableau de bord Admin).
3. L'identité alimente aussi les en-têtes imprimables (`ETABLISSEMENT`) et les variables CSS `--etab-1/2/3`.
Fichiers : `screens/configuration/identite.js`, `screens/bienvenue/`, `screens/admin/`, `shared/etablissement.js` (`getIdentity`, `applyEtablissementIdentity`).

## Ajouter un écran
1. Créer `src/screens/mon-ecran/mon-ecran.{html,css,js}` (le HTML = une `<section class="screen" id="screen-mon-ecran">`).
2. Ajouter les 3 chemins dans `src/manifest.json` (`styles`, `screens`, `scripts`).
3. Brancher la route dans `src/core/router.js`, puis `npm run build`.

## Règles d'ordre (importantes)
- **CSS** : l'ordre est celui de la cascade d'origine ; `themes/glossy-3d.css` doit rester après les écrans qu'il surcharge.
- **JS** : `core/data.js` en premier ; `core/module-routes.js` après `universite/cfs/autres` ; `core/main.js` **en dernier**.
- `npm run check` signale les fichiers de `src/` oubliés dans le manifeste.

## Intégrité du découpage
Le découpage initial a été vérifié contre l'original dans Chromium (174 routes, DOM identique, captures identiques au pixel près). La page de configuration a ensuite été volontairement modifiée (voir ci-dessus).


## EduCloud CM (document directeur v3.0)
Console 3D HTML + Babylon.js : Tableau de bord Admin → cartes EduCloud (`#/edu`). Détails, périmètre et limites : `docs/EDUCLOUD-perimetre.md`.
Babylon.js est embarqué dans `src/vendor/` (fonctionne hors ligne via `index.html`) ; `dist/gescola.html` le charge depuis jsDelivr (repli local si présent).
