/* ============================================================================
   GESCOLA · Tableau de bord Administrateur
   Socle : identité de l'établissement + accès rapides.
   Les fonctionnalités de l'administrateur et leurs niveaux d'action seront ajoutés ici.
   ============================================================================ */

function renderAdmin(key){
  const id = getIdentity(key), label = getContent(key + "_label"), sess = getSession();
  renderBreadcrumb(document.getElementById("breadcrumbAdmin"), [
    {label:tp("Accueil"), hash:"#/"},
    {label:label, hash:"#/section/" + key},
    {label:"Tableau de bord Admin", hash:null}
  ]);

  document.getElementById("adminRoot").innerHTML =
    "<div class='adm-page' data-category='" + key + "'>" +
      "<header class='adm-hero'>" +
        (id.logo ? "<img class='adm-logo' alt=''>" : "<div class='adm-logo adm-logo-txt'>" + cfgEsc(ETABLISSEMENT.initiales) + "</div>") +
        "<div class='adm-id'>" +
          "<span class='adm-badge'>Tableau de bord Admin · " + cfgEsc(label) + "</span>" +
          "<h2>" + cfgEsc(id.nom) + "</h2>" +
          "<div class='adm-meta'>" +
            (id.slogan ? "<span>“" + cfgEsc(id.slogan) + "”</span>" : "") +
            (id.site ? "<span>🌐 " + cfgEsc(id.site) + "</span>" : "") +
            (id.tel ? "<span>📞 " + cfgEsc(id.tel) + "</span>" : "") +
            (id.email ? "<span>✉ " + cfgEsc(id.email) + "</span>" : "") +
            id.contacts.map(c => "<span>📞 " + cfgEsc(c) + "</span>").join("") +
          "</div>" +
          "<span class='adm-user'>🔑 Connecté : <b>" + cfgEsc(sess.email) + "</b></span>" +
        "</div>" +
        "<div class='adm-actions'>" +
          "<button type='button' class='cfg-btn primary' id='admOpen'>Ouvrir l'espace " + cfgEsc(label) + "</button>" +
          "<button type='button' class='cfg-btn' id='admEdit'>Identité de l'établissement</button>" +
          "<button type='button' class='cfg-btn' id='admAdv'>Configuration avancée</button>" +
          "<button type='button' class='cfg-btn primary' id='admRef'>⟳ Rafraîchir le système" + (orgPendingCount(key) ? " (" + orgPendingCount(key) + ")" : "") + "</button>" +
        "</div>" +
      "</header>" +
      "<section class='adm-body'>" +
        "<h3>Fonctionnalités de l'administrateur</h3>" +
        "<div class='adm-edu'>" +
          "<a href='#/admin-org/" + key + "/batiments'><b>Bâtiments & répartition</b><span>Bâtiment A, B, C… · capacités</span></a>" +
          "<a href='#/admin-org/" + key + "/effectif'><b>Effectif & " + orgVocab(key).persPl + "</b><span>Effectif cible · ajout d'" + orgVocab(key).persPl + "</span></a>" +
          "<a href='#/admin-org/" + key + "/equipes'><b>Équipes par bâtiment</b><span>" + orgVocab(key).encadreur + ", technicien, finances, enseignants</span></a>" +
          "<a href='#/admin-org/" + key + "/fonctions'><b>Ajout de fonctionnalité</b><span>Créer, puis Rafraîchir le système</span></a>" +
          "<a href='#/admin-org/" + key + "/bases'><b>Bases de données de la catégorie</b><span>Base établissement + une base par bâtiment</span></a>" +
          "<a href='#/admin-org/" + key + "/acces'><b>Utilisateurs & droits</b><span>Comptes par rôle et par bâtiment</span></a>" +
          "<a href='#/admin-config/" + key + "'><b>Configuration avancée</b><span>Modules, rôles, couleurs, contacts</span></a>" +
          "<a href='#/edu'><b>EduCloud · Vue 3D</b><span>Plateforme → établissements → bâtiments</span></a>" +
          "<a href='#/edu/base'><b>Bases de données</b><span>Control Plane · établissement · bâtiment</span></a>" +
          "<a href='#/edu/calculs'><b>Calculs F# / Julia</b><span>Responsabilités et contrats de calcul</span></a>" +
          "<a href='#/edu/provisionnement'><b>Provisionnement & cycle de vie</b><span>Création, migrations, états</span></a>" +
          "<a href='#/edu/transactions'><b>Transactions & rapports</b><span>Saga, outbox/inbox, consolidation</span></a>" +
        "</div>" +
        (orgLiveFeatures(key).length ? "<h3>Fonctionnalités intégrées</h3><div class='adm-edu'>" + orgLiveFeatures(key).map(f => "<a href='#/custom/" + key + "/" + f.id + "'><b>" + orgEsc(f.live.nom) + "</b><span>" + orgEsc(f.live.desc || "Fonctionnalité ajoutée par l'Admin") + "</span></a>").join("") + "</div>" : "") +
      "</section>" +
    "</div>";

  if(id.logo) document.querySelector("#adminRoot .adm-logo").src = id.logo;
  document.getElementById("admOpen").onclick = () => navigate("#/section/" + key);
  document.getElementById("admEdit").onclick = () => navigate("#/config/" + key);
  document.getElementById("admAdv").onclick = () => navigate("#/admin-config/" + key);
  document.getElementById("admRef").onclick = () => { const r = orgRefresh(key); showToast("Système rafraîchi : " + (r.added + r.edited + r.removed) + " changement(s) intégré(s)."); renderAdmin(key); };
  showScreen("screen-admin");
}
