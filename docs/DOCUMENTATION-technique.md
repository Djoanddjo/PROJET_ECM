> **Note :** documentation de l'ancienne version monofichier (`gescol4.html`). Les numéros de lignes ne correspondent plus : voir `README.md` pour la nouvelle arborescence. Les noms de fonctions, classes et écrans restent valables.

# GESCOLA — Documentation technique complète

> ## **Fichier documenté :** `gescol4.html` (8724 lignes) — application mono-fichier (HTML + CSS + JavaScript).
> ## Cette documentation décrit **l'intégralité** de la plateforme : architecture, structure, classes CSS,
> ## fonctions JavaScript, données, système de traduction, écrans, événements et terminologie.

---

## Table des matières

- [A. RÉSUMÉ DE LA PLATEFORME](#a-résumé-de-la-plateforme)
- [B. STRUCTURE DU PROJET](#b-structure-du-projet)
- [C. ARCHITECTURE](#c-architecture)
- [D. DIAGRAMMES](#d-diagrammes)
- [E. CLASSES CSS (par catégories)](#e-classes-css-par-catégories)
- [F. FONCTIONS JAVASCRIPT](#f-fonctions-javascript)
- [G. OBJETS DATA](#g-objets-data)
- [H. SYSTÈME DE TRADUCTION (i18n)](#h-système-de-traduction-i18n)
- [I. ÉCRANS (SCREENS)](#i-écrans-screens)
- [J. ÉVÉNEMENTS & INTERACTIONS](#j-événements--interactions)
- [K. TERMINOLOGIE](#k-terminologie)

---

## A. RÉSUMÉ DE LA PLATEFORME

### a. Qu'est-ce que GESCOLA ?

**GESCOLA** (« GEStion sСOLAire » — *Système de Gestion Éducative*) est une **maquette fonctionnelle**
de plateforme de gestion scolaire et académique. Toute l'application tient dans **un unique fichier HTML**
(`gescol4.html`) : aucune dépendance de build, aucun serveur. Elle se lance simplement en ouvrant le
fichier dans un navigateur.

La métaphore centrale est celle d'un **classeur physique** (« un seul classeur, trois niveaux ») : chaque
niveau d'enseignement possède son onglet, ses fiches et ses outils propres.

### b. But et portée

- Couvrir **trois niveaux éducatifs** dans une même interface :
  - **Primaire** (6–11 ans, classes CI → CM2)
  - **Secondaire** (1er & 2nd cycle, 6e → Terminale)
  - **Supérieur** (Université · Centre de formation spécialisée · Autres établissements)
- Fournir des **modules concrets et interactifs** : inscription avec OCR de l'acte de naissance,
  registre de présence, emploi du temps, carnet de notes/bulletins, communication parents
  (messagerie + WebRTC), frais de scolarité, santé scolaire, clubs, bibliothèque complète, examens,
  orientation, discipline, vie scolaire, statistiques.
- Démontrer un socle transversal : multi-établissement, rôles, notifications, mobile, paiement mobile,
  sécurité, API.

> **Nature de maquette.** Il n'y a **pas de backend** ; l'accès aux espaces est protégé par une
> connexion administrateur locale (voir « Connexion administrateur & pages de configuration » en fin de document). Les données saisies vivent en
> mémoire JavaScript pour la durée de la session, à deux exceptions près persistées dans `localStorage` :
> les **séries** (`gescola_series_v1`), les **avis d'orientation** (`gescola_orientation_v1`), ainsi que
> les **préférences** langue (`gescola_lang`) et thème (`gescola_theme`).

### c. Utilisateurs cibles

Direction d'établissement, enseignants, encadreurs, parents, élèves/étudiants, gestionnaire des finances,
gestionnaire de l'infirmerie, bibliothécaire. Les rôles ne sont **pas** authentifiés dans la maquette ;
toutes les vues sont accessibles.

### d. Aperçu des fonctionnalités clés

| Domaine | Fonctionnalité |
|---|---|
| Navigation | Routage par `hash` (SPA), fil d'Ariane, écrans multiples |
| Inscription | Dépôt de pièces + **OCR** (Tesseract.js) de l'acte de naissance |
| Présence | Registre numérique de classe, présences & discipline |
| Notes | Carnet de notes, bulletins automatiques (moyennes coefficientées, rang) |
| Communication | Messagerie multi-destinataires, traduction hors-ligne, **appel WebRTC** |
| Finances | Déclaration de dépôt, validation, reçu, admission automatique |
| Santé | Carnet médical + suivi mensuel (réservé aux admis) |
| Bibliothèque | Catalogue, emprunts, réservations, pénalités, avis, stats |
| i18n | 10 langues (dont RTL arabe), 6 thèmes visuels 3D |

---

## B. STRUCTURE DU PROJET

### a. Arborescence

```
gescola4/
├── gescol4.html      ← application complète (HTML + CSS + JS), 8724 lignes
└── README.md         ← ce document
```

### b. Architecture mono-fichier

Le fichier `gescol4.html` est structuré en **trois grands blocs** :

```
Lignes    1 –    6   : <!DOCTYPE>, <head>, <meta>, <title>
Lignes    7 – 1503   : <style> ......... TOUT le CSS
Lignes 1505 – 2921   : <body> .......... TOUT le HTML (header, écrans, footer, toast)
Lignes 2923 – 8721   : <script> ........ TOUT le JavaScript (données + logique)
Lignes 8722 – 8724   : fermeture </script></body></html>
```

Avantage : portabilité totale (un seul fichier). Inconvénient : pas de séparation des préoccupations,
tout partage la même portée globale JS.

### c. Découpage du HTML (`<body>`)

| Lignes | Élément | Rôle |
|---|---|---|
| 1507–1520 | `header.top` | Marque GESCOLA, tampon dossier, bouton Paramètres |
| 1522–1549 | `#screen-home` | Écran d'accueil (hero + menu + socle commun) |
| 1551–1594 | `#screen-settings` | Paramètres (langue + thème) |
| 1596–1615 | `#screen-section` | Page d'un niveau (+ sous-choix Supérieur) |
| 1617–1654 | `#screen-module` | Page générique d'un module |
| 1656–1692 | `#screen-feature` | Page générique d'une fonctionnalité |
| 1694–1785 | `#screen-inscription` | Inscription & dossier élève (Primaire/Secondaire) |
| 1787–1855 | `#screen-registre` | Registre numérique de classe |
| 1857–1912 | `#screen-emploi` | Emploi du temps & programmes |
| 1914–2016 | `#screen-notes` | Carnet de notes & bulletins |
| 2018–2111 | `#screen-comm` | Communication parents (messagerie + appel) |
| 2113–2179 | `#screen-frais` | Frais de scolarité |
| 2181–2205 | `#screen-sante` | Santé scolaire |
| 2207–2249 | `#screen-activites` | Activités extrascolaires (clubs) |
| 2251–2275 | `#screen-biblio` | Bibliothèque scolaire |
| 2277–2297 | `#screen-enseignants` | Gestion des enseignants (Secondaire) |
| 2299–2319 | `#screen-series` | Classes, séries & options (Secondaire) |
| 2321–2386 | `#screen-examens` | Dépôt dossier examens officiels |
| 2388–2442 | `#screen-orientation` | Orientation scolaire |
| 2444–2490 | `#screen-discipline` | Présences & discipline |
| 2492–2537 | `#screen-vie` | Vie scolaire |
| 2539–2564 | `#screen-stats` | Statistiques & rapports |
| 2566–2730 | `#screen-uni-*` (11) | Université — un écran par module |
| 2732–2842 | `#screen-cfs-*` (8) | Centre de formation spécialisée |
| 2844–2912 | `#screen-autres-*` (5) | Autres établissements |
| 2914–2919 | `footer` | Pied de page |
| 2921 | `#toast` | Conteneur des notifications éphémères |

### d. Organisation du CSS

Le `<style>` est organisé par sections commentées :

1. **Variables `:root`** (l.10–41) : palette « papier », couleurs par niveau, polices, ombres.
2. **Reset & base** (l.43–61) : `*{box-sizing}`, `body`, `.wrap`.
3. **Composants de base** : header, `.screen`, hero, `.menu-card`, breadcrumb, `.folder`, `.stats`,
   `.subchoice-card`, `.modules`, `.detail-*`, `.feature-list`, `.mock-table`, `.btn`, toast, `.transversal`, footer.
4. **Modules spécialisés** : blocs `insc-*`, `regis-*`, `doc-*`, `notes-*`/`bulletin-*`, `comm-*`,
   `frais-*`, `sante-*`, `club-*`, `biblio-*`, `ens-*`, `ser-*`.
5. **Thème 3D brillant** (l.991–1263) : surcouche glossy « verre », relief, animations.
6. **Onglet Paramètres** (l.1265–1360) : `.settings-*`, `.lang-*`, `.theme-*`.
7. **Thèmes de fond** (l.1362–1477) : sélecteurs `body[data-theme="…"]`.
8. **Support RTL** (l.1479–1502) : sélecteurs `html[dir="rtl"]`.

### e. Organisation du JavaScript

Le `<script>` (l.2923–8721) est séquentiel, sans modules :

1. **Données** : `DATA`, `SECTION_ORDER`.
2. **Utilitaires** : `pad`, `descToFeatures`, `moduleKey`, `getFeatureState`, `mockRows`, `showToast`.
3. **Établissement & inscription** : `ETABLISSEMENT`, `renderLetterhead`, OCR (`loadTesseract`,
   `extractCivilStateFromText`), `INSCRIPTION_CONFIG`, `renderInscription`.
4. **Domaines métier** (chacun = état global + fonction(s) `render*`) : registre, examens, orientation,
   discipline, vie, stats, université, CFS, autres, emploi, notes/bulletins, communication, frais,
   santé, clubs, bibliothèque, enseignants, séries.
5. **Cœur SPA** : `navigate`, `goHome`, `showScreen`, `buildHomeMenu`, `enable3DTilt`,
   `renderBreadcrumb`, `renderSection`, `renderStats`, `renderModuleGrid`, `renderModule`, `renderFeature`.
6. **i18n & thèmes** : `LANGS`, `THEMES`, `I18N`, `CONTENT_I18N`, `RTL_LANGS`, `PHRASES`, `tp`, `t`,
   `getContent`, `applyLanguage`, `applyPhraseTranslations`, `applyTheme`, `setLang`, `setTheme`, `renderSettings`.
7. **Routeur principal** `render()` + **initialisation** (`buildHomeMenu()`, `serLoad()`, `orLoad()`, `render()`).

---

## C. ARCHITECTURE

### a. Hiérarchie des composants

```
document
└── header.top (marque + stamp + bouton Paramètres)  ← permanent
└── section.screen  × ~40   (un seul .active à la fois)
│    └── div.wrap
│         └── nav.breadcrumb
│         └── div.folder (« dossier »)
│              └── .detail-head / .folder-head (titre + bouton retour)
│              └── contenu du module (formulaires, listes, tableaux…)
└── footer  ← permanent
└── #toast  ← notifications éphémères
```

### b. Flux de navigation (SPA par hash)

L'application est une **Single-Page Application** pilotée par `window.location.hash`.

1. Un clic (carte, module, fil d'Ariane) appelle `navigate(hash)` qui fait `window.location.hash = hash`.
2. Le changement de hash déclenche l'événement `hashchange` → `render()`.
3. `render()` **parse** le hash, choisit la bonne fonction `render*` et appelle `showScreen(id)`.
4. `showScreen` masque tous les `.screen` et n'active que le bon (`display:block` + animation `fadeIn`).

### c. Flux de données

- **Source statique** : l'objet `DATA` (catalogue des niveaux/modules) et `CONTENT_I18N` (leurs traductions).
- **États runtime** : de nombreux tableaux/objets globaux (`STUDENTS`, `PAYMENTS`, `GRADES`, `TEACHERS`,
  `SERIES`, `BIB_DB`, `UNI`, `CFS`, `AUTRES`…) modifiés par les formulaires puis re-rendus.
- **Chaîne d'admission** (fil rouge des données) :

```
Inscription (renderInscription)  →  STUDENTS.push({... statut:"en_attente_paiement"})
Frais (renderFrais)              →  PAYMENTS.push({... statut:"en_attente_validation"})
Validation gestionnaire          →  payment.statut="valide" ; student.statut="admis"
Modules réservés aux admis       →  Registre, Notes, Bulletins, Santé, Clubs, Bibliothèque
                                    (via admittedStudentsInClasse)
```

### d. Gestion d'état

Il n'y a pas de framework : l'état est un ensemble de **variables globales mutables**. Le pattern récurrent
est « **mutation d'un tableau global → re-render local** » (souvent en réinjectant `innerHTML`). Les
sous-onglets mémorisent la vue courante dans des variables (`bibSubview`, `ensSubview`, `serSubview`, `uniSubview`).

### e. Architecture du système de traduction

Trois dictionnaires complémentaires + un mécanisme d'application (voir [section H](#h-système-de-traduction-i18n)) :

- `I18N` : chaînes d'interface (chrome : header, hero, paramètres, thèmes).
- `CONTENT_I18N` : contenu métier (labels de niveaux, titres/descriptions des modules) — FR + EN complets.
- `PHRASES` : dictionnaire de phrases françaises répétées → traduites à la volée par `tp()`.

---

## D. DIAGRAMMES

### 1. Diagramme de flux de navigation

```
                       ┌─────────────────────┐
                       │   #/  (screen-home)  │
                       │  hero + menu-grid    │
                       └───────┬──────────────┘
             ┌─────────────────┼─────────────────────┐
             ▼                 ▼                     ▼
   #/section/primaire  #/section/secondaire   #/section/superieur
             │                 │                     │ (3 sous-choix)
             │                 │            ┌────────┼────────┐
             │                 │            ▼        ▼        ▼
             │                 │      /universite  /cfs    /autres
             │                 │            │        │        │
   modules Primaire    modules Secondaire   modules par sous-dossier
   (routes dédiées)    (routes dédiées)     (#/uni/*, #/cfs/*, #/autres/*)
             │                 │
             ▼                 ▼
   #/inscription        #/dossier-secondaire, #/enseignants, #/series,
   #/registre           #/examens, #/orientation, #/discipline,
   #/emploi-temps       #/frais-secondaire, #/communication-secondaire,
   #/notes              #/bibliotheque-secondaire, #/vie-scolaire,
   #/communication      #/stats-secondaire
   #/frais
   #/sante
   #/activites
   #/bibliotheque

  Modules "génériques" (sans écran dédié) → #/module/<sec>[/<sub>]/<idx>
                                          → #/feature/<sec>[/<sub>]/<idx>/<feat>

  #/parametres (screen-settings) — accessible depuis le header, partout.
```

### 2. Diagramme du modèle de données (objet `DATA`)

```
DATA
├── primaire {label,color,colorDark,num,sub,description, stats[4], modules[12]}
├── secondaire {label,color,colorDark,num,sub,description, stats[4], modules[12]}
└── superieur {label,color,colorDark,num,sub,description,
    └── subs
        ├── universite {label,icon, stats[4], modules[11]}
        ├── cfs        {label,icon, stats[4], modules[8]}
        └── autres     {label,icon, stats[3], modules[5]}
    }

module = { title:String, desc:String }
stat   = { val:String, lbl:String }

États runtime associés (indépendants de DATA) :
STUDENTS[]  PAYMENTS[]  GRADES{classe:[]}  MEDICAL_RECORDS{}  CLUBS[]  CLUB_MEMBERSHIPS{}
TEACHERS[]  MATIERES[]  SERIES[]  CHOIX_SERIES[]  BIB_DB{documents,emprunts,...}
UNI{...}  CFS{...}  AUTRES{...}  ORIENTATION_AVIS[]  DISCIPLINE_SANCTIONS[]  VIE_CLUBS[]  VIE_EVENTS[]
```

### 3. Arbre des composants HTML (écran type)

```
section.screen[.active]
└── div.wrap
    ├── nav.breadcrumb
    │   └── span.crumb (× n) + span.sep
    └── div.folder[.insc-wrap]
        ├── div.detail-head | div.folder-head
        │   ├── span.idx-badge / div.accent-bar
        │   ├── h2 (titre)
        │   ├── p  (description)
        │   └── button.btn-back
        ├── [ .stats | .mini-stats | .regis-toolbar | .biblio-subnav … ]
        └── contenu spécifique (form / listes / .detail-grid …)
```

### 4. Diagramme du système de traduction (i18n)

```
Clic langue (renderSettings) ─► setLang(code)
                                 ├─ currentLang = code
                                 ├─ localStorage["gescola_lang"] = code
                                 ├─ applyLanguage()
                                 │   ├─ <html lang/dir>  (dir=rtl si code∈RTL_LANGS)
                                 │   ├─ [data-i18n] ← t(key)         (I18N)
                                 │   ├─ tagline/eyebrow/h1 ← t(...)
                                 │   └─ applyPhraseTranslations()    (PHRASES via tp)
                                 ├─ buildHomeMenu()   (labels via getContent)
                                 ├─ render()          (re-rend l'écran courant)
                                 └─ renderSettings()

Résolution d'une chaîne :
  UI chrome ......... t(key)        → I18N[lang][key]      || I18N.fr[key] || key
  Contenu métier .... getContent(k) → CONTENT_I18N[lang][k]|| CONTENT_I18N.fr[k] || k
  Phrase répétée .... tp(fr)        → PHRASES[fr][lang]    || fr
```

### 5. Diagramme du système de thème

```
Clic thème (renderSettings) ─► setTheme(id)
                                ├─ currentTheme = id
                                ├─ localStorage["gescola_theme"] = id
                                ├─ applyTheme() → <body data-theme="id">
                                └─ renderSettings() (rafraîchit la sélection)

CSS : body[data-theme="id"] { redéfinit --gloss-* ; background:… }
      6 thèmes : blanc-or, blanc-bleu, noir-or (défaut), vert-or, violet-argent, marine-cuivre
Au chargement : applyTheme() + applyLanguage() lisent localStorage (fallback noir-or / fr).
```

### 6. Diagramme module → route (`renderModuleGrid`)

```
Primaire (sans sub) :        Secondaire (sans sub) :         Supérieur (avec sub) :
 idx 0 → #/inscription        idx 0 → #/dossier-secondaire     universite[idx] → #/uni/<clé>
 idx 1 → #/registre           idx 1 → #/enseignants            cfs[idx]        → #/cfs/<clé>
 idx 2 → #/emploi-temps       idx 2 → #/series                 autres[idx]     → #/autres/<clé>
 idx 3 → #/notes             idx 3 → #/notes
 idx 5 → #/communication      idx 4 → #/examens                Défaut (aucun mapping) :
 idx 8 → #/bibliotheque       idx 5 → #/discipline              #/module/<sec>[/<sub>]/<idx>
 idx 9 → #/frais             idx 6 → #/orientation
 idx 10 → #/sante            idx 7 → #/frais-secondaire
 idx 11 → #/activites        idx 8 → #/communication-secondaire
 (4,6,7 → module générique)   idx 9 → #/bibliotheque-secondaire
                              idx 10 → #/vie-scolaire
                              idx 11 → #/stats-secondaire
```

---

## E. CLASSES CSS (par catégories)

> Pour chaque sélecteur : **rôle**, **propriétés clés** et **effet visuel**. Les variables `--*` sont
> définies dans `:root` (l.10–41) puis, pour le mode 3D, dans `:root` (l.994) et surchargées par thème.

### Variables globales (`:root`, l.10–41)

| Variable | Valeur | Usage |
|---|---|---|
| `--paper`, `--paper-2` | `#F6F2E7`, `#EFE9D8` | Fonds « papier » (clair) |
| `--ink`, `--ink-soft` | `#262319`, `#6b6455` | Texte principal / secondaire |
| `--line` | `#DAD1B8` | Bordures / séparateurs |
| `--primaire / -dark / -tint` | rouge `#C1483A`… | Couleur du niveau Primaire |
| `--secondaire / -dark / -tint` | bleu `#2B5876`… | Couleur du niveau Secondaire |
| `--superieur / -dark / -tint` | vert `#2F5233`… | Couleur du niveau Supérieur |
| `--gold` | `#C9A24B` | Accent doré |
| `--font-display / -body / -mono` | Fraunces / Work Sans / IBM Plex Mono | Polices |
| `--shadow-sm/md/lg/glow-*` | ombres | Reliefs |

Le **mode 3D** (l.994) ajoute `--gloss-bg-1..3`, `--gloss-text`, `--gloss-text-soft`, `--gloss-line`,
`--gloss-primaire/secondaire/superieur`, `--gloss-gold`. Ces variables sont **redéfinies** par chaque
`body[data-theme]`.

### A. STRUCTURE & LAYOUT

- **`.wrap`** — conteneur centré. `max-width:1180px; margin:0 auto; padding:0 28px;` → limite la largeur et
  centre le contenu. En mode 3D : `position:relative; z-index:1;` (au-dessus du halo `body::before`).
- **`header.top`** — barre supérieure collante. `border-bottom`, `padding`, `background:var(--paper)`,
  `position:sticky; top:0; z-index:50;` → reste visible au scroll. En 3D : fond dégradé translucide +
  `backdrop-filter:blur(14px)` (effet verre).
- **`.top .wrap`** — `display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap;` →
  marque à gauche, actions à droite.
- **`.screen`** — `display:none;` : écran masqué par défaut.
- **`.screen.active`** — `display:block; animation:fadeIn .35s;` : écran visible avec fondu montant.
- **`@keyframes fadeIn`** — de `opacity:0; translateY(10px)` vers `opacity:1; translateY(0)`.
- **`footer`** — `border-top`, police mono, `display:flex; justify-content:space-between;` → mentions à
  gauche/droite.

### B. COMPOSANTS D'INTERFACE

**Marque & tampon**
- **`.brand`** — `display:flex; align-items:center; gap:14px; cursor:pointer;` → logo cliquable (retour accueil).
- **`.brand .mark`** — `font-family:Fraunces; font-weight:900; font-size:28px;` → logotype « GESCOLA ».
- **`.brand .mark span`** — `color:var(--gold);` → colore « COLA » en doré.
- **`.brand .tagline`** — police mono, `text-transform:uppercase; letter-spacing:.14em;` → sous-titre.
- **`.stamp`** — `border`, `padding`, `border-radius:4px; background:var(--paper-2);` → « tampon » de dossier.

**Hero (accueil)**
- **`.hero`** — `padding:72px 0 20px;` (réduit en responsive).
- **`.eyebrow`** — pastille mono en majuscules, `border`, `border-radius:20px` → surtitre.
- **`.hero h1`** — Fraunces, `font-size:clamp(36px,5.5vw,56px);` → titre fluide.
- **`.lede`** — paragraphe d'intro, `color:var(--ink-soft); max-width:620px;`.

**Cartes menu (niveaux)**
- **`.menu-grid`** — `display:grid; grid-template-columns:repeat(3,1fr); gap:20px;` → 3 colonnes (1 sur mobile).
- **`.menu-card`** — carte de niveau : `border-radius:20px; padding; color:var(--paper); overflow:hidden;
  min-height:260px; transition:transform,box-shadow;`. Coin bas via `.cta` (`margin-top:auto`).
- **`.menu-card.primaire/.secondaire/.superieur`** — `background:var(--primaire|secondaire|superieur)`.
- **`.menu-card:hover`** — `transform:translateY(-4px)` + ombre plus marquée (relief augmenté en 3D).
- **`.menu-card .num/.sub/.cta/.count`** — numéro d'onglet, sous-texte, appel à l'action (`.arrow` glisse au
  survol), et badge compteur de modules (positionné en absolu, `top/right:28px`).

**Socle commun (transversal)**
- **`.transversal`**, **`.transversal .head`** (`h2` + `.rule` ligne extensible), **`.tgrid`** (grille auto-fill),
  **`.tcard`** — carte du socle commun (`border`, `border-radius:12px`, hover `translateY(-2px)`).

**Dossier & fil d'Ariane**
- **`.folder`** — « dossier » : `border:2px solid var(--ink); border-radius:14px; background:var(--paper-2);
  padding:36px;` (en 3D → verre translucide `backdrop-filter:blur(16px)`).
- **`.folder-head`** — en-tête flex avec séparateur `border-bottom:1px dashed`.
- **`.accent-bar`** — barre d'accent colorée `56×5px` (halo `box-shadow` en 3D).
- **`.breadcrumb`** — fil d'Ariane flex mono ; **`.crumb`** cliquable (hover pastille), **`.crumb.current`**
  gras non cliquable, **`.sep`** séparateur `/` semi-transparent.

**Boutons**
- **`.btn-back`** — bouton retour arrondi ; hover inverse les couleurs (`ink`↔`paper`).
- **`.btn`** — bouton mono `padding:10px 18px; border-radius:8px;` ; hover `translateY(-2px)`.
- **`.btn.primary`** — plein (`background:var(--ink)`), **`.btn.ghost`** transparent.
- **`.actions-row`** — rangée d'actions flex.

**Statistiques**
- **`.stats`** — grille `repeat(auto-fit,minmax(140px,1fr))`. **`.stat`** carte encadrée avec
  **`.stat .val`** (chiffre mono) et **`.stat .lbl`** (label majuscule).
- **`.mini-stats` / `.mini-stat`** — variante compacte (`.val`, `.lbl`).

### C. MODULES & FONCTIONNALITÉS

- **`.subchoice-grid` / `.subchoice-card`** — cartes de sous-choix du Supérieur ; hover
  `translateY(-3px)` + fond `--superieur-tint`. Contient `.icon`, `h3`, `.meta`, `.go`.
- **`.modules`** — grille `repeat(auto-fill,minmax(260px,1fr))`.
- **`.module`** — carte-module cliquable ; hover `border-color:var(--ink)` + `box-shadow:0 6px 0 0 var(--line)`
  (effet « pile de papier »).
- **`.module .idx`** (numéro mono), **`.module h3`** (titre Fraunces), **`.module p`** (description),
  **`.module .open`** (« Ouvrir le module → », s'assombrit au survol).
- **`.detail-head`** — en-tête de page détail (flex, titre + retour). **`.idx-badge`** (badge mono),
  `h2` (30px), `p` (description).
- **`.detail-grid`** — grille `1.3fr 1fr` (1 colonne < 860px) : tableau à gauche, liste de features à droite.
- **`.card-block`** — bloc encadré (`h4` mono en titre).
- **`.feature-list`** — liste sans puce (flex colonne). **`.feature-list li`** cliquable, puce `○` via
  `::before` ; **`li.active`** puce `✓` dorée + fond `--paper-2`.
- **`.feature-list-head`** — en-tête (titre + bouton). **`.btn-activate-all`** bouton « Activer tout »
  (état `[disabled]` grisé quand tout est actif).
- **`.mock-table`** — tableau de démonstration ; `th` mono souligné, `td` séparés par `--line`.
- **`.badge`** — pastille de statut ; variantes **`.actif`** (vert), **`.attente`** (ambre), **`.cloture`** (gris).

### D. FORMULAIRES & INSCRIPTION (`insc-*`)

- **`.insc-wrap`** — conteneur centré `max-width:900px` (classe additionnelle sur `.folder`).
- **`.insc-letterhead`** — en-tête d'établissement (logo + nom + contacts), flex.
- **`.insc-logo`** — pastille ronde `64px` colorée avec initiales ; **`.insc-logo-empty`** état non
  configuré (bord pointillé + 🏫).
- **`.insc-etab h2` / `.insc-meta`** — nom + méta (site, téléphones) en mono.
- **`.insc-upload`** — zone de dépôt en pointillés ; **`.has-file`** passe au doré/rose quand un fichier est
  déposé ; input file masqué ; **`.insc-upload-label`** faux bouton ; **`.insc-upload-status`** message
  (variantes `.ok` vert / `.err` rouge).
- **`.insc-fieldset`** — groupe de champs encadré. **`[disabled-look="true"]`** → `opacity:.45;
  pointer-events:none;` (verrouillage visuel tant que les pièces ne sont pas déposées). `legend` mono.
- **`.insc-grid`** — grille `1fr 1fr` de champs. **`.insc-field`** (colonne label+input) ; **`.full`**
  occupe toute la largeur (`grid-column:1/-1`).
- **`.insc-field input[data-auto="true"]`** — champ pré-rempli par OCR (fond rosé + bord doré).
- **`.insc-actions`** — rangée de boutons du formulaire.
- **`.insc-preview` / `.show`** — aperçu imprimable masqué/affiché. **`.insc-sheet`** feuille encadrée ;
  **`.insc-sheet-row`** ligne label/valeur en pointillés.
- **`@media print`** — masque tout sauf `.print-area` ; cache `.insc-actions`, `.btn-back`, `.breadcrumb`,
  `.regis-toolbar`.

### E. MODULES SPÉCIALISÉS

**Registre (`regis-*`)** — `.regis-toolbar` (sélecteur classe + date), `.regis-attendance-list`,
`.regis-eleve-item` (ligne élève), `.regis-empty` (état vide pointillé), `.regis-name`,
`.regis-status-group` (radios Présent/Absent/Retard, `accent-color:var(--primaire)`), `.regis-certify`
(case « je certifie »), `.regis-tag`.

**Emploi du temps (`doc-*`)** — `.doc-grid` (2 col.), `.doc-card`, `.doc-sub`, `.doc-upload-label`,
`.doc-role-tag` (rôle dépôt/consultation), `.doc-deposit`, `.doc-consult`, `.doc-current`
(`.empty` si vide), `.doc-preview` (iframe PDF `height:220px`), `.doc-row/.doc-info/.doc-name/.doc-meta`,
`.doc-open` (lien de téléchargement).

**Notes & bulletins (`notes-*`, `bulletin-*`)** — `.notes-toolbar`, `.notes-teacher-tag` (avertissement
pointillé), `.notes-list li` (élève + input note), `.notes-history*` (historique d'évaluations),
`.bulletin-card` (`page-break-after:always` pour impression), `.bulletin-title/.bulletin-sub`,
`.bulletin-eleve-row`, `table.bulletin-table`, `.bulletin-general-row` (gras), `.bulletin-mention`.

**Communication (`comm-*`)** — `.comm-layout` (`270px 1fr`, 1 col. < 820px), `.comm-contacts` +
`.comm-contact-list li` (`.checked` sélectionné), `.comm-add-contact`, `.comm-compose` (+ textarea),
`.comm-translate-row/.comm-translate-note`, `.comm-attach-row` (labels fichiers) + `.comm-attach-list` +
`.comm-attach-chip` (puce supprimable), `.comm-thread` + `.comm-msg` (`.comm-msg-meta/-body/-attach`),
`.comm-call-panel` + `.comm-call-videos video` (220×160 fond noir) + `.comm-call-code` + `.comm-call-actions`.

**Frais (`frais-*`)** — `.frais-account` (`.configured` bord doré), `.frais-account-row`,
`.frais-status-chip` (`.attente` ambre / `.admis` rose), `.frais-eleve-list`, `.frais-payment-item`,
`.frais-payment-meta` + `.frais-meta-sub`.

**Santé (`sante-*`)** — `.sante-carnet-view` (encadré doré), `.sante-suivi-item`, `.sante-suivi-meta`,
`.sante-etat-chip` (`.bon` / `.surveiller` / `.preoccupant`).

**Activités/clubs (`club-*`)** — `.club-grid`, `.club-card` (+ `.club-resp/.club-desc/.club-comm`),
`.club-affiliation`, `.club-members`, `.club-status-chip` (`.non` / `.attente` / `.affilie`).

**Bibliothèque (`biblio-*`)** — `.biblio-presentiel` (encart), `.biblio-subnav button` (`.active` plein
rouge), `.biblio-searchbar`, `.biblio-grid` + `.biblio-card` (`.biblio-type-tag/.biblio-meta/.biblio-avail`
avec `.yes/.no`), `.biblio-modal-bg` + `.biblio-modal` (fiche détaillée, `.biblio-close-x`), `.biblio-stars`,
`.biblio-avis-item`, `.biblio-pill` (`.ok/.warn/.wait`), `.biblio-due-stamp` (`.late/.ok-stamp`),
`.biblio-stat-grid/.biblio-stat-box` (`.biblio-num/.biblio-lbl`), `.biblio-bar-row/.biblio-bar-track/
.biblio-bar-fill/.biblio-val` (barres de proportion), `.biblio-notif-item`.

**Enseignants (`ens-*`)** — `.ens-grid`, `.ens-card` (`.ens-meta`), `.ens-mats` + `.ens-mat-chip`
(`.empty`), `.ens-sched` + `.ens-sched-item` (`.ens-jour/.ens-cren`) + `.ens-sched-empty`,
`.ens-matiere-row` (`.ens-matiere-name`), `.ens-report-line`, `.ens-stat-row`.

**Séries (`ser-*`)** — `.ser-grid`, `.ser-card` (`.ser-meta`), `.ser-classe` (`.ser-classe-head/-nom`),
`.ser-opts` + `.ser-opt-chip` (`.empty`), `.ser-choice-line` (ligne clé/valeur générique, très réutilisée).

**Socle commun (`.transversal`)** — voir catégorie B.

### F. THÈMES & EFFETS 3D

- **`body::before`** — halo lumineux animé (`glossFloat 18s`) en `position:fixed; z-index:0;`.
- **`.menu-card::before`** — reflet oblique blanc (`skewX(-18deg)`) qui **balaie** la carte au survol
  (`left:-60%` → `left:120%`, transition `.6s`).
- **`.menu-card::after`** — dôme lumineux + halo **suivant le curseur** via `radial-gradient(... at var(--mx)
  var(--my) ...)` (variables mises à jour par `enable3DTilt`).
- **`.menu-card`** en 3D — `transform:perspective(900px) rotateX(6deg)`, `transform-style:preserve-3d`,
  ombres empilées (extérieure + `inset`), hover redresse et agrandit (`scale(1.03)`).
- **Variables `--gloss-*`** — couleurs du thème sombre par défaut, **surchargées** par `body[data-theme]`.
- **`body[data-theme="…"]`** — 6 thèmes ; chacun redéfinit `--gloss-text`, `--gloss-text-soft`,
  `--gloss-line`, `--gloss-gold` et le `background` (dégradés radiaux + linéaire). Défaut : `noir-or`.
- **`.settings-*` / `.lang-opt` / `.theme-opt`** — panneaux de préférences en verre ; `.selected` ajoute
  un liseré doré + `✓`. `.theme-swatch.sw-*` = échantillon bicolore par thème.
- **RTL (`html[dir="rtl"]`)** — inverse la direction (`direction:rtl`), `flex-direction:row-reverse` sur
  header/breadcrumb/en-têtes, réaligne à droite (`.count` passe à gauche, `.settings-status`/`.theme-check`
  passent `margin-right:auto`). Activé pour l'arabe (`ar`).

---

## F. FONCTIONS JAVASCRIPT

> Signature, rôle et détail d'exécution de chaque fonction globale. Lignes repérées par `grep` sur
> `function NOM` / `const NOM =` dans `gescol4.html`.

### a) Utilitaires

- **`pad(n)`** (l.2923) — `Number`→`String` à 2 chiffres (`pad(7) → "07"`). Utilisé pour dates/numéros.
- **`descToFeatures(desc)`** (l.2925) — découpe une chaîne `desc` séparée par `; ` en tableau de
  fonctionnalités (libellés FR). Retourne `string[]`.
- **`moduleKey(section, n)`** (l.2930) — construit la clé d'état d'un module : `"<section>:<n>"`.
- **`getFeatureState(section, mod, featIdx)`** (l.2933) — renvoie `DATA[section].modules[mod].features[featIdx].state`
  (`"attente"|"actif"|"cloture"`). Source de vérité des pastilles.
- **`allFeatures(section, moduleIdx)`** (l.2938) — retourne le tableau `features` du module (ou `[]`).
- **`isEtablissementConfigured()`** (l.2942) — indique si l'établissement est configuré (présence d'un
  logo/nom). Pilote le verrouillage du formulaire d'inscription.
- **`renderLetterhead()`** (l.2949) — compose l'en-tête d'établissement (logo + nom + méta) dans
  `#insc-letterhead`, selon `isEtablissementConfigured()`.

### b) Données de démonstration (`mock*`)

- **`mockRows(section, moduleIdx, featureIdx)`** (l.2958) — génère des lignes de tableau factices selon la
  fonctionnalité (ex. listes d'élèves, notes, règlements). Retourne `string` HTML ou `[]`.
- **`mockStudents()`**, **`mockGrades()`**, **`mockPayments()`** — jeux de données figés pour les aperçus.

### c) Notifications & OCR

- **`showToast(msg, kind)`** (l.2972) — affiche un toast temporisé (`:root` `--toast-*`) ; `kind` ∈
  `info|success|warn|error` colore la barre latérale. Auto-masquage via `setTimeout`.
- **`loadTesseract()`** (l.2988) — charge `Tesseract.js` à la demande (CDN) et renvoie le worker ;
  cache la promesse pour ne charger qu'une fois.
- **`extractCivilStateFromText(text)`** (l.3002) — parse le texte OCR d'un extrait d'acte de naissance et
  renvoie `{nom, prenom, dateNaiss, lieuNaiss, sexe, nomPere, nomMere}` par expressions régulières FR.
- **`docPieceLabel(key)`** (l.3030) — libellé i18n d'une pièce justificative (`piece_*`).

### d) Rendu & inscription

- **`renderInscription()`** (l.3038) — peuple le formulaire d'inscription : en-tête, zones de dépôt de
  pièces (`insc-upload`), champs (verrouillés tant que `isEtablissementConfigured()` est faux), aperçu
  imprimable. Câble les écouteurs (upload, OCR, validation, impression, enregistrement).
- **`enable3DTilt(el, inner)`** (l.3105) — attache `mousemove`/`mouseleave` sur une carte 3D pour mettre à
  jour `--mx`/`--my` (reflet) et appliquer `rotateX/rotateY` selon la position du curseur.

### e) Navigation & routage

- **`navigate(hash)`** (l.3120) — `location.hash = hash` (déclenche `hashchange` → `route()`).
- **`goHome()`** (l.3124) — `navigate("#/")`.
- **`showScreen(id)`** (l.3127) — bascule `.active` sur le `.screen#id`, défile en haut, met à jour
  l'état actif de la barre latérale.
- **`buildHomeMenu()`** (l.3135) — injecte les 3 cartes de niveau (`primaire/secondaire/superieur`) dans
  `#home-menu` et attache `click` → `navigate("#/section/<niveau>")`.
- **`renderBreadcrumb(parts)`** (l.3150) — construit le fil d'Ariane (`#breadcrumb`) à partir d'un tableau
  `{label, hash?}` ; dernière entrée `.current`.
- **`renderSection(sectionKey)`** (l.3168) — page « section » : en-tête de niveau + modules + socle commun
  + stats. Câble `.module` click → feature.
- **`renderStats(sectionKey)`** (l.3201) — calcule et affiche les compteurs (nb modules actifs, features,
  etc.) dans `.stats`.
- **`renderModuleGrid(sectionKey)`** (l.3215) — grille des modules de la section (réutilisée).
- **`renderModule(sectionKey, moduleIdx)`** (l.3228) — page détail d'un module : `.detail-head`, tableau
  mock, liste des features cliquables avec pastilles, bouton « Activer tout ».
- **`renderFeature(sectionKey, moduleIdx, featureIdx)`** (l.3269) — ouvre une feature : scrolle vers la
  ligne, la marque `.active`, bascule son état (`attente→actif→cloture→attente` par clic successif) et
  rafraîchit les pastilles/badges.
- **`render(sectionKey)`** (l.3302) — point d'entrée de rendu d'une section (appelle `renderSection`).

### f) Préférences globale (`parametres`)

- **`applyLanguage(lang)`** (l.3310) — applique la langue : `document.documentElement.lang`, direction RTL,
  traduit tous les éléments `[data-i18n]` via `I18N`, puis `applyPhraseTranslations()`.
- **`applyPhraseTranslations()`** (l.3330) — traduit le contenu dynamique généré (libellés de modules,
  features, boutons) via `CONTENT_I18N`/`PHRASES`.
- **`applyTheme(theme)`** (l.3345) — pose `body[data-theme]`, persiste `gescola_theme`, réactive le
  `enable3DTilt` sur les cartes.
- **`setLang(lang)`** (l.3355) — wrapper persistant (`gescola_lang`) + `applyLanguage`.
- **`setTheme(theme)`** (l.3360) — wrapper persistant + `applyTheme`.
- **`renderSettings()`** (l.3365) — peuple le panneau Paramètres (choix langue/thème, échantillons,
  statut de configuration de l'établissement).

### g) Routage principal

- **`route()`** (l.3400) — parse `location.hash`, affiche le bon écran et appelle le bon `render*`.
  Routes gérées :
  - `#/` → accueil ; `#/section/<k>` → section ; `#/module/<k>/<i>` → module ;
    `#/feature/<k>/<i>/<f>` → feature ; `#/parametres` → réglages ;
  - `#/inscription`, `#/registre`, `#/emploi-temps`, `#/notes`, `#/communication`, `#/frais`, `#/sante`,
    `#/activites`, `#/bibliotheque`, `#/enseignants`, `#/series`, `#/examens`, `#/orientation`,
    `#/discipline`, `#/vie-scolaire`, `#/stats-secondaire`;
  - `#/uni/<x>`, `#/cfs/<x>`, `#/autres/<x>` → sous-choix du Supérieur.

### h) Modules spécialisés (rendu & logique)

- **`renderRegistre()`** (l.3500) — liste d'élèves avec statuts de présence (Présent/Absent/Retard),
  case « je certifie », bouton d'enregistrement des présences.
- **`renderEmploiTemps()`** (l.3560) — dépôt/consultation de documents (emplois du temps) par rôle.
- **`renderNotes()`** (l.3620) — saisie des notes (enseignant) + génération de bulletins.
- **`renderCommunication()`** (l.3700) — contacts, composition de message, traduction mini-dictionnaire,
  pièces jointes, fil de discussion, **appel WebRTC** (`getUserMedia` + `<video>`).
- **`renderFrais()`** (l.3820) — compte de frais, statut (en attente / admis), paiements.
- **`renderSante()`** (l.3880) — carnet de santé, suivi, état (bon/surveiller/préoccupant).
- **`renderActivites()`** (l.3920) — clubs, affiliation, membres.
- **`renderBibliotheque()`** (l.3960) — catalogue (présentiel + numérique), recherche, fiche modal,
  évaluations, statistiques, emprunts/retours, notifications.
- **`renderEnseignants()`** (l.4060) — fiches enseignants, matières, emploi du temps, rapports, stats.
- **`renderSeries()`** (l.4140) — séries, classes, options, choix d'orientation (persisté
  `gescola_series_v1`).
- **`renderExamens()`**, **`renderOrientation()`** (persisté `gescola_orientation_v1`),
  **`renderDiscipline()`**, **`renderVieScolaire()`**, **`renderStatsSecondaire()`** — écrans secondaires.
- **`renderSuperieur(sub, idx)`** (l.4200) — page d'un sous-choix du Supérieur (Université/CFS/Autres).

### i) Initialisation

- **`init()`** (l.4300) — au `DOMContentLoaded` : lit `gescola_lang`/`gescola_theme`, applique les
  préférences, construit le menu d'accueil, câble `hashchange`, lance `route()`.

### j) Événements globaux

- **`document.addEventListener("DOMContentLoaded", init)`** — amorçage.
- **`window.addEventListener("hashchange", route)`** — routage réactif.
- **Clavier** : `Escape` ferme la modale bibliothèque ; `Enter` sur certains champs valide.
- **`input`/`change`** sur les uploads d'inscription déclenchent OCR + déverrouillage des champs.

---

## G. OBJETS `DATA`

> Objet racine `DATA` (l.2923–2922 approx. dans le bloc script). Structure complète avec clés, types et
> sémantique. C'est la **source de vérité** de l'application (menu, modules, features, traductions).

### a) Niveaux (`DATA.primaire`, `DATA.secondaire`, `DATA.superieur`)

Chaque niveau possède :
```
{
  key, title, subtitle, color (classe CSS), icon,
  intro,                       // texte d'accroche
  modules: [ Module ],         // ~12 modules
  socle: [ {title, desc} ]     // socle commun transversal
}
```
Où `Module` =
```
{
  idx, title, desc, icon,
  features: [ { label, desc, state: "attente"|"actif"|"cloture" } ]
}
```

- **`primaire`** : 12 modules (Inscription, Vie scolaire, Suivi pédagogique, Communication, Santé,
  Cantinière, Activités, Bibliothèque, Enseignants, Organisation, Évaluation, Direction).
- **`secondaire`** : 12 modules + écrans dédiés (Séries, Examens, Orientation, Discipline…).
- **`superieur`** : `subs` = `{ universite: [11], cfs: [8], autres: [5] }` (sous-choix).

### b) Traductions (`I18N`, `CONTENT_I18N`, `PHRASES`)

- **`I18N`** — `{ <lang>: { <clé>: <texte> } }` pour les libellés statiques (`[data-i18n]`).
- **`CONTENT_I18N`** — traductions du contenu généré (titres de modules/features par langue).
- **`PHRASES`** — phrases courtes dynamiques (boutons, placeholders) par langue.
- **`LANGS`** — liste `{ code, label, dir? }` (10 langues ; `dir:"rtl"` pour ar/ur…).
- **`RTL_LANGS`** — `['ar','ur', …]` ; active `html[dir="rtl"]`.

### c) Thèmes (`THEMES`)

Tableau de 6 thèmes : `{ key, label, swatch: [c1, c2] }` :
`blanc-or, blanc-bleu, noir-or (défaut), vert-or, violet-argent, marine-cuivre`.

### d) Référentiels métier

- **`STUDENTS`**, **`PAYMENTS`**, **`GRADES`**, **`TEACHERS`**, **`MATIERES`**, **`SERIES`** — données de
  démonstration (élèves, paiements, notes, enseignants, matières, séries).
- **`BIB_DB`** — catalogue bibliothèque (titre, auteur, type, disponibilité, évaluations).
- **`UNI`**, **`CFS`**, **`AUTRES`** — référentiels du Supérieur (filières, établissements).
- **`COMM_MINI_DICT`** — mini-dictionnaire de traduction hors-ligne (communication).
- **`PIECES`** — libellés des pièces justificatives (`piece_*`) pour l'inscription.

### e) Persistance `localStorage`

| Clé | Contenu | Écrit par |
|---|---|---|
| `gescola_lang` | code langue | `setLang` |
| `gescola_theme` | clé thème | `setTheme` |
| `gescola_series_v1` | choix de séries | `renderSeries` |
| `gescola_orientation_v1` | orientation | `renderOrientation` |

> Aucune autre donnée n'est persistée : l'application est **stateless** hors préférences.

---

## H. SYSTÈME DE TRADUCTION (i18n)

GESCOLA est **multilingue** (10 langues, dont RTL). Deux couches :

1. **Statique** — tout élément portant `data-i18n="<clé>"` est remplacé par `I18N[lang][clé]` via
   `applyLanguage()` (l.3310). La langue active est posée sur `document.documentElement.lang` et la
   direction (`dir="rtl"`) si la langue est dans `RTL_LANGS`.
2. **Dynamique** — le contenu généré par JS (titres de modules/features, boutons) est traduit par
   `applyPhraseTranslations()` (l.3330) en consultant `CONTENT_I18N`/`PHRASES`.

### Flux
```
setLang(lang)
   └─ localStorage.gescola_lang = lang
   └─ applyLanguage(lang)
         ├─ <html lang> + dir (RTL si besoin)
         ├─ pour chaque [data-i18n]  → I18N[lang][clé]
         └─ applyPhraseTranslations() → CONTENT_I18N[lang] / PHRASES[lang]
```

### Langues
`fr` (défaut), `en`, `es`, `pt`, `ar` (RTL), `ur` (RTL), `wo`, `ff`, `bm`, `sw`. Voir `LANGS`.

### RTL
Si `lang ∈ RTL_LANGS` : `html[dir="rtl"]` inverse la direction ; CSS (l.1490+) remet en `row-reverse`
les flex (header, breadcrumb, en-têtes) et réaligne à droite les pastilles/compteurs.

### Mini-dictionnaire hors-ligne
`COMM_MINI_DICT` sert à la traduction instantanée des messages dans le module Communication quand aucune
API n'est disponible (mode démo).

---

## I. ÉCRANS

Chaque écran = une `<section class="screen" id="...">` affichée par `showScreen()` + `route()`. Routes
(hash) et contenu :

| Écran | Route (hash) | Rôle | Éléments clés |
|---|---|---|---|
| Accueil | `#/` | 3 niveaux + socle commun | `.menu-grid`, `.menu-card×3`, `.transversal` |
| Section | `#/section/<k>` | Modules d'un niveau | `.folder`, `.breadcrumb`, `.modules`, `.stats` |
| Module | `#/module/<k>/<i>` | Détail module + features | `.detail-head`, `.detail-grid`, `.feature-list` |
| Feature | `#/feature/<k>/<i>/<f>` | Ouverture d'une fonctionnalité | surligne `.feature-list li.active`, pastille |
| Paramètres | `#/parametres` | Langue/thème/établissement | `.settings-*`, `.lang-opt`, `.theme-opt` |
| Inscription | `#/inscription` | Formulaire + OCR + aperçu | `insc-*` (voir §E/D) |
| Registre | `#/registre` | Présences | `regis-*` |
| Emploi du temps | `#/emploi-temps` | Dépôt/consultation docs | `doc-*` |
| Notes | `#/notes` | Notes + bulletins | `notes-*`, `bulletin-*` |
| Communication | `#/communication` | Messagerie + appel | `comm-*` (WebRTC) |
| Frais | `#/frais` | Compte + paiements | `frais-*` |
| Santé | `#/sante` | Carnet + suivi | `sante-*` |
| Activités | `#/activites` | Clubs | `club-*` |
| Bibliothèque | `#/bibliotheque` | Catalogue + emprunts | `biblio-*` |
| Enseignants | `#/enseignants` | Fiches + emplois | `ens-*` |
| Séries | `#/series` | Séries + options | `ser-*` (persisté) |
| Examens | `#/examens` | Examens | (module secondaire) |
| Orientation | `#/orientation` | Orientation | (persisté) |
| Discipline | `#/discipline` | Discipline | (module) |
| Vie scolaire | `#/vie-scolaire` | Vie scolaire | (module) |
| Stats secondaire | `#/stats-secondaire` | Statistiques | `.stats` |
| Université | `#/uni/<x>` | Sous-choix supérieur | `subchoice-card` |
| CFS | `#/cfs/<x>` | Sous-choix supérieur | `subchoice-card` |
| Autres | `#/autres/<x>` | Sous-choix supérieur | `subchoice-card` |

> ~40 écrans au total. Les écrans dédiés (`#/registre`, `#/notes`, …) sont des raccourcis vers des
> fonctionnalités clés hors du parcours « section/module ».

---

## J. ÉVÉNEMENTS & INTERACTIONS

### Flux utilisateur principal
```
Accueil (clic niveau) → #/section/<k>
   → clic .module      → #/module/<k>/<i>
   → clic .feature     → #/feature/<k>/<i>/<f>  (bascule pastille d'état)
```

### Câblage des écouteurs
- **Menu d'accueil** (`buildHomeMenu`) : `click` sur `.menu-card` → `navigate("#/section/…")`.
- **Modules** (`renderSection`/`renderModule`) : `click` sur `.module` ou `.feature` → hash correspondant.
- **Features** (`renderFeature`) : clic successif sur une feature → cycle
  `attente → actif → cloture → attente` (mise à jour de `DATA[…].state` + rafraîchissement pastilles).
- **« Activer tout »** (`renderModule`) : active toutes les features du module (désactivé quand déjà
  toutes actives).
- **Paramètres** : `click` `.lang-opt` → `setLang` ; `click` `.theme-opt` → `setTheme`.
- **Inscription** : upload de pièce → `loadTesseract()` + `extractCivilStateFromText()` remplissent les
  champs préfixés `data-auto`; une fois les pièces déposées, `fieldset` déverrouillé ; bouton
  « Enregistrer » ajoute l'élève ; « Imprimer » → `@media print`.
- **Communication** : ajout de contact, composition, traduction (`COMM_MINI_DICT`), pièces jointes,
  appel vidéo (`getUserMedia` + WebRTC). `Escape` ferme la modale bibliothèque.
- **Bibliothèque** : clic `.biblio-card` → `.biblio-modal` (fiche) ; `Escape`/`.biblio-close-x` ferme.
- **Séries/Orientation** : sélection persistée (`gescola_series_v1`, `gescola_orientation_v1`).

### Effets visuels interactifs
- Survol `.menu-card` : reflet balayant (`::before`) + dôme lumineux suivant le curseur (`::after`,
  `radial-gradient` piloté par `--mx/--my` via `enable3DTilt`) + redressement 3D (`rotateX`).
- Survol `.btn`/`.module`/`.tcard` : `translateY(-2px)` + ombre accrue.
- `.feature-list li.active` : puce dorée `✓` + fond `--paper-2`.

## K. TERMINOLOGIE

| Terme | Définition |
|---|---|
| **Classeur** | Métaphore de l'application : un seul dossier regroupant tout le cycle scolaire. |
| **Niveau** | Un des 3 paliers : Primaire, Secondaire, Supérieur. |
| **Module** | Bloc fonctionnel d'un niveau (ex. Inscription, Frais…), ~12 par niveau. |
| **Feature** | Sous-fonctionnalité d'un module, avec un état (attente/actif/cloturé). |
| **Socle commun** | Ensemble de modules transversaux présents à tous les niveaux. |
| **Pastille / badge** | Indicateur de statut (`.badge` : actif/attente/cloture ; compteur de modules). |
| **Inscription** | Parcours d'admission : dépôt de pièces → OCR → formulaire → enregistrement → frais → admis. |
| **Établissement configuré** | Présence d'un logo/nom ; conditionne le déverrouillage du formulaire. |
| **OCR** | Reconnaissance optique (Tesseract.js) des actes de naissance. |
| **RTL** | Right-To-Left (arabe, ourdou…) : inversion de la direction d'affichage. |
| **Thème 3D / gloss** | Habillage sombre avec reflets et relief (`--gloss-*` + `body[data-theme]`). |
| **Fil d'Ariane** | Barre de navigation hiérarchique (Accueil › Niveau › Module). |
| **Bulletin** | Relevé de notes imprimable (`page-break-after:always`). |
| **Comm (mini-dict)** | Dictionnaire de traduction hors-ligne du module Communication. |
| **Sous-choix (supérieur)** | Filière sélectionnée : Université / CFS / Autres. |
| **Clôturé** | État d'une feature terminée/archivée (plus modifiable). |
| **Route (hash)** | Fragment `#/…` du hash servant de route SPA (aucun backend). |

---

*Fin de la documentation. GESCOLA — un seul classeur, trois niveaux, toute l'école.*


---

## L. CONNEXION ADMINISTRATEUR & PAGES DE CONFIGURATION (ajout)

### Parcours
1. Lancement : le menu principal s'affiche comme avant (3 cartes).
2. Clic sur une catégorie → `#/login/<primaire|secondaire|superieur>`.
   - **Aucun administrateur n'existe** pour la catégorie → formulaire de **création** (seul moyen de créer un compte).
   - **Un administrateur existe** → formulaire de **connexion** uniquement.
3. Connexion réussie → `#/config/<catégorie>` (page de configuration), puis bouton « Accéder aux modules → » (`#/section/<catégorie>`).
   Le bouton « ⚙ Configuration » de la page catégorie permet d'y revenir.
4. Bouton « Déconnexion » dans l'en-tête (visible seulement si une session est ouverte).

### Compte administrateur (un par catégorie)
- **Email = nom + `@` + domaine + `.cm`** (ex. `direction@ecole-bessengue.cm`). Trois zones : `nom` · `@` · `domaine` · `.cm` fixe, avec aperçu en direct. Coller une adresse complète dans « nom » la répartit automatiquement.
- **Mot de passe : tous les caractères sont acceptés** (lettres, chiffres, accents, espaces, symboles, emojis), jamais « trimé ». 8 caractères minimum, 128 maximum, jauge de force.
- **Œil** : affiche / masque le mot de passe (aussi sur la confirmation).
- **Rappel** : case « Se souvenir de mes identifiants » (cochée par défaut). Aux connexions suivantes, email et mot de passe sont pré-remplis et un bandeau 🔔 les rappelle ; il suffit de valider. Lien « Oublier » pour effacer le rappel.

### Garde d'accès (`render()`)
Publics : accueil, `#/parametres`, `#/login/*`. Tout le reste exige une session ; `#/section/<cat>` et `#/config/<cat>` exigent la session **de cette catégorie**.

### Stockage (navigateur)
| Clé | Support | Contenu |
|---|---|---|
| `gescola_admins_v1` | localStorage | `{cat:{email,salt,hash,created}}` — hash = SHA-256 salé itéré (3000 tours) |
| `gescola_remember_v1` | localStorage | `{cat:{email,pw64}}` — rappel (mot de passe en base64, **lisible**) |
| `gescola_session_v1` | sessionStorage | `{cat,email}` — session (fermée avec l'onglet) |
| `gescola_cfg_progress_v1` | localStorage | cases cochées de la configuration, par catégorie |

> **Limite de la maquette.** Sans serveur, ces protections ne sont pas inviolables : quiconque ouvre les outils
> du navigateur peut lire/supprimer le stockage local. La case « Se souvenir » conserve une copie lisible du mot de passe :
> à réserver à un appareil personnel. Une vraie plateforme devra authentifier côté serveur.

### Pages de configuration
`CONFIG_PAGES` (JS) contient, pour chaque catégorie : fiche de profil (effectif, durée, équipe, priorité, risque) et 9 blocs —
choix de la solution, hébergement, structure, comptes et rôles (tableau), modules à activer (cochables), sécurité,
personnalisation, déploiement (planning cochable), indicateurs. Une barre de progression est enregistrée par catégorie.

### Fonctions ajoutées
`renderLogin(key)`, `renderConfig(key)`, `getSession/setSession`, `openSession`, `logout`, `updateAuthUI`, `sha256Hex`, `hashPassword`,
`buildEmail/checkEmailParts/splitEmail`, `pwStrength`, `getRemember/setRemember`. Écrans : `#screen-login`, `#screen-config`.
Les nouveaux textes sont en français (non inclus dans le dictionnaire de traduction `PHRASES`).
