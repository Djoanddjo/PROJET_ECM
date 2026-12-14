/* ============================================================================
   GESCOLA · Pages de configuration d'une catégorie
   ============================================================================ */

function cfgEsc(s){ return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

/* =======================================================================
   PAGES DE CONFIGURATION (une par catégorie) — accessibles après connexion admin
   Types d'étape : bullets = champs libres | table = rôles et droits | check = modules | plan = périodes et actions
   ======================================================================= */
const CONFIG_PAGES = {
  primaire: {
    intro:"Configuration recommandée pour une école primaire : une plateforme légère, centrée sur le lien avec les parents et le suivi par compétences. Cochez les éléments au fur et à mesure de leur mise en place.",
    profile:[
      {k:"Effectif type", v:"≈ 300 élèves · 12 enseignants"},
      {k:"Durée de mise en place", v:"1 à 2 mois"},
      {k:"Équipe technique", v:"Minimale (un référent)"},
      {k:"Priorité n°1", v:"Lien avec les parents"}
    ],
    steps:[
      {t:"Identité complémentaire", ico:"🎨", identity:true},
      {t:"Structure de l'établissement", ico:"🏫", bullets:[
        "Niveaux CI à CM2, classes, <b>un enseignant titulaire par classe</b>.",
        "Année scolaire découpée en trimestres.",
        "Référentiel de <b>compétences</b> à évaluer (lecture, calcul, etc.) plutôt qu'une grille de matières à coefficients."
      ]},
      {t:"Comptes et rôles", ico:"👥", table:{head:["Rôle","Droits principaux"], rows:[
        ["Directeur","Accès total à l'espace"],
        ["Enseignant","Sa classe uniquement"],
        ["Parent","Un compte rattaché à un ou plusieurs enfants"],
        ["Élève","Accès par code ou QR code de classe, sans email personnel"]
      ]}},
      {t:"Modules à activer", ico:"📦", check:[
        "Fiche élève et inscriptions",
        "Présences et absences",
        "Cahier de liaison et cahier de textes",
        "Livret de compétences (appréciations plutôt que notes)",
        "Annonces et messagerie enseignant-parent",
        "Paiement des frais et reçus",
        "Ressources ludiques (optionnel)"
      ]},
      {t:"Sécurité", ico:"🔒", bullets:[
        "Aucune messagerie entre élèves, aucun contenu public.",
        "<b>Consentement parental</b> pour la collecte des données des mineurs.",
        "Sauvegarde hebdomadaire vérifiée."
      ]}
    ]
  },

  secondaire: {
    intro:"Configuration recommandée pour un collège / lycée : un logiciel de gestion complet (notes, bulletins, absences, emplois du temps) complété par un espace de cours en ligne. Cochez les éléments au fur et à mesure.",
    profile:[
      {k:"Effectif type", v:"≈ 1 200 élèves · 60 enseignants"},
      {k:"Durée de mise en place", v:"3 à 4 mois"},
      {k:"Équipe technique", v:"1 référent informatique"},
      {k:"Priorité n°1", v:"Notes et bulletins fiables"}
    ],
    steps:[
      {t:"Identité complémentaire", ico:"🎨", identity:true},
      {t:"Structure de l'établissement", ico:"🏫", bullets:[
        "Cycles (collège, lycée), niveaux, séries ou filières.",
        "Matières avec <b>coefficients</b>, par série.",
        "Trimestres ou semestres, périodes d'évaluation, conseils de classe.",
        "Emploi du temps : enseignants, salles, volumes horaires, avec détection des conflits."
      ]},
      {t:"Comptes et rôles", ico:"👥", table:{head:["Rôle","Droits principaux"], rows:[
        ["Direction","Vue globale, validation des bulletins"],
        ["Surveillant général","Absences, retards, discipline"],
        ["Professeur principal","Suivi de sa classe, appréciations"],
        ["Enseignant","Notes et cours de ses classes uniquement"],
        ["Secrétariat / économat","Inscriptions, paiements"],
        ["Élève","Consultation et dépôt de devoirs"],
        ["Parent","Consultation des notes, absences et paiements"]
      ]}},
      {t:"Modules à activer", ico:"📦", check:[
        "Inscriptions et dossiers élèves",
        "Notes, moyennes pondérées, classements",
        "Bulletins automatiques aux formats officiels",
        "Absences, retards, discipline",
        "Emploi du temps et cahier de textes",
        "Espace de cours, devoirs, quiz (Moodle)",
        "Paiement des frais, relances automatiques",
        "Messagerie encadrée et notifications aux parents",
        "Préparation aux examens officiels (annales, épreuves blanches)"
      ]},
      {t:"Sécurité", ico:"🔒", bullets:[
        "<b>Historique</b> de toute modification de note (qui, quand).",
        "Verrouillage des notes après clôture de période.",
        "Messagerie élèves-enseignants modérée.",
        "Charte d'usage signée par les élèves et les parents.",
        "Droits fins par rôle : un enseignant ne voit que ses classes."
      ]}
    ]
  },

  superieur: {
    intro:"Configuration recommandée pour une université, un centre de formation ou une école supérieure : un vrai LMS associé à un système de gestion de la scolarité, relié par un annuaire unique (SSO) et hébergé sur une infrastructure robuste.",
    profile:[
      {k:"Effectif type", v:"≈ 5 000 étudiants · 150 enseignants"},
      {k:"Durée de mise en place", v:"6 mois et plus"},
      {k:"Équipe technique", v:"Service informatique dédié"},
      {k:"Priorité n°1", v:"Structure LMD et enseignement hybride"}
    ],
    steps:[
      {t:"Identité complémentaire", ico:"🎨", identity:true},
      {t:"Structure de l'établissement", ico:"🏫", bullets:[
        "Université → facultés ou instituts → départements → filières → parcours.",
        "Système <b>LMD</b> : licence, master, doctorat ; semestres ; unités d'enseignement (UE), éléments constitutifs, crédits.",
        "Sessions normales et de rattrapage, règles de compensation et de validation.",
        "Années académiques et calendrier d'examens."
      ]},
      {t:"Comptes et rôles", ico:"👥", table:{head:["Rôle","Droits principaux"], rows:[
        ["Administrateur système","Configuration globale"],
        ["Scolarité","Inscriptions, relevés, diplômes"],
        ["Doyen / chef de département","Validation des résultats, suivi pédagogique"],
        ["Enseignant-chercheur / vacataire","Ses cours, ses notes, ses étudiants"],
        ["Tuteur / encadreur","Suivi des stages et des mémoires"],
        ["Étudiant","Cours, notes, relevés, demandes"]
      ]}},
      {t:"Modules à activer", ico:"📦", check:[
        "Inscriptions administratives et pédagogiques en ligne",
        "Catalogue des UE, maquettes de formation, crédits",
        "Emplois du temps et réservation des salles et amphis",
        "Cours en ligne (Moodle) : ressources, forums, devoirs, quiz",
        "Classes virtuelles et enseignement hybride",
        "Examens en ligne avec surveillance",
        "Saisie des notes, délibérations, procès-verbaux, relevés, attestations",
        "Gestion des stages et des mémoires, dépôt numérique",
        "Bibliothèque numérique et accès aux revues",
        "Paiement des droits d'inscription"
      ]},
      {t:"Sécurité", ico:"🔒", bullets:[
        "SSO et <b>authentification à deux facteurs</b> pour les enseignants et l'administration.",
        "Droits fins : un enseignant ne modifie que ses notes, la scolarité valide, le jury délibère.",
        "Traçabilité complète des notes et des diplômes, archivage à long terme.",
        "Banque de questions sécurisée pour les examens en ligne.",
        "Politique de protection des données conforme à la réglementation applicable."
      ]}
    ]
  }
};

function renderConfigAvancee(key){
  const C = CONFIG_PAGES[key], sess = getSession();
  if(!C || !DATA[key]){ goHome(); return; }
  const label = getContent(key + "_label");
  const draft = getConfigDraft(key);
  const fields = draft.fields || {};
  const selectedModules = new Set(draft.modules || []);
  const field = (label, id, value, multiline=false) =>
    "<label class='cfg-field'><span class='cfg-field-label'>" + cfgEsc(label) + "</span>" +
    (multiline
      ? "<textarea data-config-field='" + id + "' required>" + cfgEsc(value) + "</textarea>"
      : "<input type='text' data-config-field='" + id + "' value='" + cfgEsc(value) + "' required>") +
    "</label>";

  renderBreadcrumb(document.getElementById("breadcrumbConfig"), [
    {label:tp("Accueil"), hash:"#/"},
    {label:label, hash:"#/section/" + key},
    {label:"Tableau de bord Admin", hash:"#/admin/" + key},
    {label:"Configuration avancée", hash:null}
  ]);

  const moduleGroups = DATA[key].modules
    ? [{subKey:null, label:label, modules:DATA[key].modules}]
    : Object.entries(DATA[key].subs).map(([subKey, sub]) => ({
        subKey,
        label:getContent("sub_" + subKey + "_label"),
        modules:sub.modules
      }));

  const stepsHtml = C.steps.map((st, si) => {
    let body = "";
    if(st.identity){
      body = cfgIdentityHtml(fields);
    } else if(st.bullets){
      body = "<div class='cfg-fields'>" + st.bullets.map((value, ii) =>
        field(value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(), "step-" + si + "-bullet-" + ii, fields["step-" + si + "-bullet-" + ii] || "", true)
      ).join("") + "</div>";
    } else if(st.table){
      body = "<div class='cfg-fields'>" + st.table.rows.map((row, ri) =>
        field("Rôle " + (ri + 1), "step-" + si + "-role-" + ri, fields["step-" + si + "-role-" + ri] || "") +
        field("Droits principaux " + (ri + 1), "step-" + si + "-rights-" + ri, fields["step-" + si + "-rights-" + ri] || "", true)
      ).join("") + "</div>";
    } else if(st.check){
      body = "<div class='cfg-module-groups'>" + moduleGroups.map(group =>
        "<section class='cfg-module-group'><h4>" + cfgEsc(group.label) + "</h4><div class='cfg-module-options'>" +
        group.modules.map((module, idx) => {
          const id = moduleKey(key, group.subKey, idx);
          const title = getContent("module_" + (group.subKey || key) + "_" + idx + "_title") || module.title;
          return "<label class='cfg-module-option'><input type='checkbox' data-config-module='" + cfgEsc(id) + "'" +
            (selectedModules.has(id) ? " checked" : "") + "><span>" + cfgEsc(title) + "</span></label>";
        }).join("") +
        "</div></section>"
      ).join("") + "</div>";
    } else if(st.plan){
      body = "<div class='cfg-fields'>" + st.plan.map((item, ii) =>
        field("Période " + (ii + 1), "step-" + si + "-period-" + ii, fields["step-" + si + "-period-" + ii] || "") +
        field("Action " + (ii + 1), "step-" + si + "-action-" + ii, fields["step-" + si + "-action-" + ii] || "", true)
      ).join("") + "</div>";
    }
    return "<section class='cfg-step' id='cfgStep" + si + "'>" +
      "<h3><span class='n'>" + (si + 1) + "</span>" + cfgEsc(st.t) + "<span class='ico' aria-hidden='true'>" + st.ico + "</span></h3>" + body + "</section>";
  }).join("");

  document.getElementById("configRoot").innerHTML =
    "<form class='cfg-page' id='configForm' data-category='" + key + "'>" +
      "<div class='ornate-frame' aria-hidden='true'>" +
        "<svg class='ornate-top' viewBox='0 0 1000 120' preserveAspectRatio='none'><path d='M24 92 V78 C24 56 47 57 82 58 C162 60 222 28 302 32 C382 36 441 47 500 84 C559 47 618 36 698 32 C778 28 838 60 918 58 C953 57 976 56 976 78 V92'/></svg>" +
        "<svg class='ornate-bottom' viewBox='0 0 1000 120' preserveAspectRatio='none'><path d='M24 92 V78 C24 56 47 57 82 58 C162 60 222 28 302 32 C382 36 441 47 500 84 C559 47 618 36 698 32 C778 28 838 60 918 58 C953 57 976 56 976 78 V92'/></svg>" +
        "<svg class='ornate-side ornate-side-left' viewBox='0 0 80 1000' preserveAspectRatio='none'><path d='M42 0 C34 110 49 245 43 355 C41 400 39 443 40 474 M40 526 C39 560 43 620 44 700 C46 810 39 920 42 1000'/></svg>" +
        "<svg class='ornate-side ornate-side-right' viewBox='0 0 80 1000' preserveAspectRatio='none'><path d='M42 0 C34 110 49 245 43 355 C41 400 39 443 40 474 M40 526 C39 560 43 620 44 700 C46 810 39 920 42 1000'/></svg>" +
      "</div>" +
      "<div class='cfg-head'>" +
        "<div>" +
          "<div class='cfg-accent'></div>" +
          "<span class='cfg-badge'>Configuration · " + cfgEsc(DATA[key].num) + "</span>" +
          "<h2>Configuration avancée — " + cfgEsc(label) + "</h2>" +
          "<span class='cfg-admin'>🔑 Administrateur : <b>" + cfgEsc(sess.email) + "</b></span>" +
        "</div>" +
        "<div class='head-actions'>" +
          "<button type='button' class='cfg-btn' id='cfgHome'>← Tableau de bord Admin</button>" +
        "</div>" +
      "</div>" +
      "<div class='cfg-fields cfg-intro-field'>" + field("Présentation de la configuration", "intro", fields.intro || "", true) + "</div>" +
      "<div class='cfg-profile'>" + C.profile.map((item, idx) =>
        field(item.k, "profile-" + idx, fields["profile-" + idx] || "")
      ).join("") + "</div>" +
      "<div class='cfg-progress'><div class='cfg-progress-top'><span>Champs renseignés</span><b id='cfgPct'>0 %</b></div><div class='cfg-bar'><i id='cfgBar'></i></div></div>" +
      "<div class='cfg-nav'>" + C.steps.map((st, si) => "<button type='button' class='cfg-chip' data-go='" + si + "'>" + (si + 1) + ". " + cfgEsc(st.t) + "</button>").join("") + "</div>" +
      stepsHtml +
      "<div class='cfg-submit-actions'><button type='submit' class='cfg-btn primary'>Appliquer</button></div>" +
    "</form>";

  const root = document.getElementById("configRoot");
  const form = document.getElementById("configForm");
  const readConfiguration = () => ({
    fields:Object.fromEntries(Array.from(root.querySelectorAll("[data-config-field]"), input => [input.dataset.configField, input.value])),
    modules:Array.from(root.querySelectorAll("[data-config-module]:checked"), input => input.dataset.configModule)
  });
  const saveDraft = () => {
    const all = lsGet(AUTH_KEYS.configDraft, {});
    all[key] = readConfiguration();
    lsSet(AUTH_KEYS.configDraft, all);
    refreshProgress();
  };
  const refreshProgress = () => {
    const inputs = Array.from(root.querySelectorAll("[data-config-field]"));
    const filled = inputs.filter(input => input.value.trim()).length;
    const pct = inputs.length ? Math.round(filled * 100 / inputs.length) : 0;
    document.getElementById("cfgBar").style.width = pct + "%";
    document.getElementById("cfgPct").textContent = pct + " %  (" + filled + "/" + inputs.length + ")";
  };
  root.querySelectorAll("[data-config-field]").forEach(input => input.addEventListener("input", saveDraft));
  root.querySelectorAll("[data-config-module]").forEach(input => input.addEventListener("change", saveDraft));
  root.querySelectorAll(".cfg-chip").forEach(chip => chip.addEventListener("click", () => {
    document.getElementById("cfgStep" + chip.dataset.go).scrollIntoView({behavior:"smooth", block:"start"});
  }));
  document.getElementById("cfgHome").addEventListener("click", () => navigate("#/admin/" + key));
  cfgWireIdentity(root);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const configuration = readConfiguration();
    const all = lsGet(AUTH_KEYS.configuration, {});
    const prev = all[key] || {fields:{}, modules:[]};
    // on conserve les champs de base (nom, logo, image, site, numéro, slogan) saisis à la première configuration
    all[key] = {fields:Object.assign({}, prev.fields, configuration.fields), modules:configuration.modules};
    lsSet(AUTH_KEYS.configuration, all);
    const drafts = lsGet(AUTH_KEYS.configDraft, {});
    delete drafts[key];
    lsSet(AUTH_KEYS.configDraft, drafts);
    applyEtablissementIdentity(key);
    buildHomeMenu();
    showToast("Configuration avancée enregistrée.");
    navigate("#/admin/" + key);
  });
  refreshProgress();
  showScreen("screen-config");
}


/* =======================================================================
   CONFIGURATION DE BASE (première utilisation)
   Uniquement : nom, image, logo, site web, numéro et slogan de l'établissement.
   Tout le reste se règle ensuite dans le tableau de bord Admin (configuration avancée).
   ======================================================================= */
const CFG_ORNATE = "<div class='ornate-frame' aria-hidden='true'>" +
  "<svg class='ornate-top' viewBox='0 0 1000 120' preserveAspectRatio='none'><path d='M24 92 V78 C24 56 47 57 82 58 C162 60 222 28 302 32 C382 36 441 47 500 84 C559 47 618 36 698 32 C778 28 838 60 918 58 C953 57 976 56 976 78 V92'/></svg>" +
  "<svg class='ornate-bottom' viewBox='0 0 1000 120' preserveAspectRatio='none'><path d='M24 92 V78 C24 56 47 57 82 58 C162 60 222 28 302 32 C382 36 441 47 500 84 C559 47 618 36 698 32 C778 28 838 60 918 58 C953 57 976 56 976 78 V92'/></svg>" +
  "<svg class='ornate-side ornate-side-left' viewBox='0 0 80 1000' preserveAspectRatio='none'><path d='M42 0 C34 110 49 245 43 355 C41 400 39 443 40 474 M40 526 C39 560 43 620 44 700 C46 810 39 920 42 1000'/></svg>" +
  "<svg class='ornate-side ornate-side-right' viewBox='0 0 80 1000' preserveAspectRatio='none'><path d='M42 0 C34 110 49 245 43 355 C41 400 39 443 40 474 M40 526 C39 560 43 620 44 700 C46 810 39 920 42 1000'/></svg></div>";

function renderConfig(key){
  const sess = getSession();
  if(!DATA[key]){ goHome(); return; }
  const label = getContent(key + "_label");
  const applied = getAppliedConfiguration(key);
  const fields = (applied && applied.fields) || {};
  const first = !(applied && (fields["id-nom"] || "").trim());

  renderBreadcrumb(document.getElementById("breadcrumbConfig"), [
    {label:tp("Accueil"), hash:"#/"},
    {label:label, hash:"#/section/" + key},
    {label:"Configuration", hash:null}
  ]);

  const root = document.getElementById("configRoot");
  root.innerHTML =
    "<form class='cfg-page' id='configForm' data-category='" + key + "'>" + CFG_ORNATE +
      "<div class='cfg-head'><div>" +
        "<div class='cfg-accent'></div>" +
        "<span class='cfg-badge'>Configuration · " + cfgEsc(DATA[key].num) + "</span>" +
        "<h2>Configuration — " + cfgEsc(label) + "</h2>" +
        "<span class='cfg-admin'>🔑 Administrateur : <b>" + cfgEsc(sess.email) + "</b></span>" +
      "</div><div class='head-actions'>" +
        (first ? "" : "<button type='button' class='cfg-btn' id='cfgHome'>← Tableau de bord Admin</button>") +
      "</div></div>" +
      "<p class='cfg-lead'>Renseignez l'identité de l'établissement : nom, logo, image, site web, numéro et slogan. " +
        "Toutes les autres options (modules, rôles, couleurs, contacts…) se règlent ensuite depuis le <b>tableau de bord Admin</b>.</p>" +
      cfgIdentityBasicHtml(fields) +
      "<div class='cfg-submit-actions'><button type='submit' class='cfg-btn primary'>" + (first ? "Appliquer et continuer" : "Enregistrer") + "</button></div>" +
    "</form>";

  const form = document.getElementById("configForm");
  const back = document.getElementById("cfgHome");
  if(back) back.addEventListener("click", () => navigate("#/admin/" + key));
  cfgWireIdentity(root);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const read = Object.fromEntries(Array.from(root.querySelectorAll("[data-config-field]"), el => [el.dataset.configField, el.value.trim()]));
    if(!read["id-nom"]){ showToast("Indiquez le nom de l'établissement."); root.querySelector("[data-config-field='id-nom']").focus(); return; }
    if(!read["id-logo"] || !read["id-image"]){ showToast("Ajoutez le logo et l'image de l'établissement."); return; }
    const all = lsGet(AUTH_KEYS.configuration, {});
    const prev = all[key] || {fields:{}, modules:[]};
    all[key] = {fields:Object.assign({}, prev.fields, read), modules:prev.modules || []};
    lsSet(AUTH_KEYS.configuration, all);
    applyEtablissementIdentity(key);
    buildHomeMenu();
    if(first) navigate("#/bienvenue/" + key);
    else { showToast("Configuration enregistrée."); navigate("#/admin/" + key); }
  });
  showScreen("screen-config");
}
