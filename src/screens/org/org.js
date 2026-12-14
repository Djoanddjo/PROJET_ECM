/* ============================================================================
   GESCOLA · Espace « Organisation » du tableau de bord Admin
   Onglets : Bâtiments · Effectif & inscrits · Équipes par bâtiment · Fonctionnalités
   Route : #/admin-org/<categorie>/<onglet>
   ============================================================================ */
const ORG_TABS = [
  {id:"batiments",  t:"Bâtiments"},
  {id:"effectif",   t:"Effectif & inscrits"},
  {id:"equipes",    t:"Équipes par bâtiment"},
  {id:"fonctions",  t:"Fonctionnalités"},
  {id:"acces",      t:"Utilisateurs & droits"},
  {id:"bases",      t:"Bases de données"}
];
const ORG_ROLES = ["Admin", "Encadreur principal", "Technicien en chef", "Finances", "Enseignant"];
const ORG_FIELD_TYPES = [["text","Texte"],["number","Nombre"],["date","Date"],["money","Montant (FCFA)"],["bool","Oui / Non"],["list","Liste de choix"],["person","Élève / étudiant concerné"]];
const ORG_ICONS = ["default","users","coins","file","calendar","chart","book","building","school","health","message","award"];

let _orgEditFeature = null;   // id de la fonctionnalité en cours d'édition (ou "new")

function renderOrg(cat, tab){
  if(!DATA[cat]){ goHome(); return; }
  tab = ORG_TABS.some(t => t.id === tab) ? tab : "batiments";
  const label = getContent(cat + "_label");
  renderBreadcrumb(document.getElementById("breadcrumbOrg"), [
    {label:tp("Accueil"), hash:"#/"},
    {label:label, hash:"#/section/" + cat},
    {label:"Tableau de bord Admin", hash:"#/admin/" + cat},
    {label:"Organisation", hash:null}
  ]);
  const o = orgGet(cat), V = orgVocab(cat), pend = orgPendingCount(cat);
  const root = document.getElementById("orgRoot");
  root.className = "org-page";
  root.innerHTML =
    "<div class='org-head'>" +
      "<div><span class='cfg-badge'>Organisation · " + orgEsc(label) + "</span><h2>" + orgEsc(getIdentity(cat).nom) + "</h2></div>" +
      "<div class='org-head-actions'>" +
        "<button type='button' class='cfg-btn' data-act='back'>← Tableau de bord Admin</button>" +
        "<button type='button' class='cfg-btn primary org-refresh' data-act='refresh'>⟳ Rafraîchir le système" + (pend ? " <i class='org-dot'>" + pend + "</i>" : "") + "</button>" +
      "</div>" +
    "</div>" +
    "<nav class='org-tabs' role='tablist'>" + ORG_TABS.map(t =>
      "<button type='button' role='tab' class='org-tab" + (t.id === tab ? " on" : "") + "' data-tab='" + t.id + "'>" + t.t + "</button>").join("") + "</nav>" +
    "<div class='org-body' id='orgBody'></div>";

  const body = document.getElementById("orgBody");
  const again = () => renderOrg(cat, tab);
  ({batiments:orgTabBuildings, effectif:orgTabPeople, equipes:orgTabTeams, fonctions:orgTabFeatures, acces:orgTabUsers, bases:orgTabDatabases})[tab](body, cat, o, V, again);

  root.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { _orgEditFeature = null; navigate("#/admin-org/" + cat + "/" + b.dataset.tab); }));
  root.querySelector("[data-act=back]").addEventListener("click", () => navigate("#/admin/" + cat));
  root.querySelector("[data-act=refresh]").addEventListener("click", () => {
    const r = orgRefresh(cat);
    const n = r.added + r.edited + r.removed;
    showToast(n ? "Système rafraîchi : " + r.added + " ajoutée(s), " + r.edited + " modifiée(s), " + r.removed + " retirée(s)." : "Système rafraîchi : rien en attente.");
    again();
  });
  showScreen("screen-org");
}

/* ------------------------------------------------------------------ Bâtiments */
function orgTabBuildings(body, cat, o, V, again){
  const totalCap = o.buildings.reduce((s, b) => s + (+b.capacite || 0), 0);
  body.innerHTML =
    "<section class='org-card'>" +
      "<h3>Répartition des bâtiments</h3>" +
      "<p class='org-help'>Un établissement peut avoir un ou plusieurs bâtiments. Générez-les d'un coup (Bâtiment A, B, C…) ou ajoutez-les un par un, puis renommez-les librement.</p>" +
      "<form class='org-row' id='fGen'>" +
        "<label>Nombre de bâtiments à générer<input type='number' name='n' min='1' max='60' value='3' required></label>" +
        "<label>Nommer avec<select name='mode'><option value='L'>Lettres (Bâtiment A, B, C…)</option><option value='N'>Numéros (Bâtiment 1, 2, 3…)</option></select></label>" +
        "<label>Capacité par bâtiment (" + V.persPl + ")<input type='number' name='cap' min='0' value='0'></label>" +
        "<button class='cfg-btn primary' type='submit'>Générer</button>" +
      "</form>" +
      "<form class='org-row' id='fOne'>" +
        "<label>Ajouter un bâtiment (nom libre)<input type='text' name='nom' maxlength='60' placeholder='Ex. Bloc pédagogique' required></label>" +
        "<label>Capacité (" + V.persPl + ")<input type='number' name='cap' min='0' value='0'></label>" +
        "<button class='cfg-btn' type='submit'>Ajouter</button>" +
      "</form>" +
    "</section>" +
    "<section class='org-card'>" +
      "<h3>Bâtiments définis (" + o.buildings.length + ")</h3>" +
      (o.buildings.length ?
        "<div class='org-table'><table><thead><tr><th>Nom</th><th>Capacité</th><th>" + V.Pers + "s inscrits</th><th>Remplissage</th><th></th></tr></thead><tbody>" +
        o.buildings.map(b => {
          const n = orgCount(o, b.id), cap = +b.capacite || 0, pc = cap ? Math.min(100, Math.round(n * 100 / cap)) : 0;
          return "<tr data-b='" + b.id + "'><td><input type='text' data-f='nom' value='" + orgEsc(b.nom) + "' maxlength='60'></td>" +
            "<td><input type='number' data-f='capacite' min='0' value='" + (+b.capacite || 0) + "'></td><td>" + n + "</td>" +
            "<td><div class='org-bar" + (pc >= 100 ? " full" : "") + "'><i style='width:" + pc + "%'></i></div><small>" + (cap ? pc + " %" : "capacité non définie") + "</small></td>" +
            "<td><button class='cfg-btn' data-del='" + b.id + "'>Supprimer</button></td></tr>";
        }).join("") + "</tbody></table></div>" +
        "<p class='org-sum'>Capacité totale des bâtiments : <b>" + totalCap + "</b>" + (o.cible ? " · effectif cible de l'établissement : <b>" + o.cible + "</b>" + (totalCap && totalCap < o.cible ? " <span class='org-warn'>⚠ capacité inférieure à l'effectif cible</span>" : "") : "") + "</p>"
        : "<p class='org-empty'>Aucun bâtiment pour l'instant.</p>") +
    "</section>";

  const add = (nom, cap) => orgUpdate(cat, x => x.buildings.push({id:orgUid(), nom:nom, capacite:cap, encadreur:{nom:"", contact:""}, tech:{nom:"", contact:""}, finance:{nom:"", contact:""}, teachers:[]}));
  body.querySelector("#fGen").addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target), n = Math.max(1, Math.min(60, +f.get("n") || 1)), cap = Math.max(0, +f.get("cap") || 0);
    const start = o.buildings.length;
    for(let i = 0; i < n; i++) add("Bâtiment " + (f.get("mode") === "N" ? (start + i + 1) : orgLetters(start + i)), cap);
    showToast(n + " bâtiment(s) ajouté(s)."); again();
  });
  body.querySelector("#fOne").addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target), nom = String(f.get("nom")).trim();
    if(!nom) return; add(nom, Math.max(0, +f.get("cap") || 0)); again();
  });
  body.querySelectorAll("tr[data-b] input").forEach(inp => inp.addEventListener("change", () => {
    const id = inp.closest("tr").dataset.b;
    orgUpdate(cat, x => { const b = orgBuildingById(x, id); if(!b) return; if(inp.dataset.f === "nom"){ const v = inp.value.trim(); if(v) b.nom = v; } else b.capacite = Math.max(0, +inp.value || 0); });
    again();
  }));
  body.querySelectorAll("[data-del]").forEach(btn => btn.addEventListener("click", () => {
    const id = btn.dataset.del, b = orgBuildingById(o, id), n = orgCount(o, id);
    if(!confirm("Supprimer « " + b.nom + " » ?" + (n ? "\n" + n + " " + V.persPl + " y sont rattachés : ils resteront inscrits sans bâtiment." : ""))) return;
    orgUpdate(cat, x => { x.buildings = x.buildings.filter(y => y.id !== id); x.people.forEach(p => { if(p.bid === id) p.bid = ""; }); });
    again();
  }));
}

/* ------------------------------------------------------------------ Effectif & inscrits */
function orgTabPeople(body, cat, o, V, again){
  const n = o.people.length, cible = +o.cible || 0, pc = cible ? Math.min(100, Math.round(n * 100 / cible)) : 0;
  const bOpts = o.buildings.map(b => "<option value='" + b.id + "'>" + orgEsc(b.nom) + "</option>").join("");
  const nOpts = V.niveaux.map(x => "<option>" + orgEsc(x) + "</option>").join("");
  body.innerHTML =
    "<section class='org-card'>" +
      "<h3>Effectif total que l'établissement doit contenir</h3>" +
      "<form class='org-row' id='fCible'><label>Effectif total (" + V.persPl + ")<input type='number' name='c' min='0' max='1000000' value='" + cible + "'></label><button class='cfg-btn primary' type='submit'>Enregistrer</button></form>" +
      "<div class='org-bar big" + (n >= cible && cible ? " full" : "") + "'><i style='width:" + pc + "%'></i></div>" +
      "<p class='org-sum'><b>" + n + "</b> " + (n > 1 ? V.persPl : V.pers) + " inscrit(s) sur <b>" + (cible || "—") + "</b> prévus" + (cible ? " · reste <b>" + Math.max(0, cible - n) + "</b> place(s)" : "") + "</p>" +
    "</section>" +
    "<section class='org-card'>" +
      "<h3>Ajouter un " + V.pers + "</h3>" +
      "<form class='org-grid' id='fAdd'>" +
        "<label>Nom<input name='nom' maxlength='80' required></label>" +
        "<label>Prénom<input name='prenom' maxlength='80' required></label>" +
        "<label>Sexe<select name='sexe'><option value='F'>Féminin</option><option value='M'>Masculin</option></select></label>" +
        "<label>Date de naissance<input type='date' name='naissance'></label>" +
        "<label>" + (cat === "superieur" ? "Niveau" : "Classe") + "<select name='niveau'>" + nOpts + "</select></label>" +
        "<label>Bâtiment<select name='bid'>" + (o.buildings.length ? bOpts : "<option value=''>— aucun bâtiment défini —</option>") + "</select></label>" +
        "<div class='org-actions'><button class='cfg-btn primary' type='submit'>Ajouter le " + V.pers + "</button></div>" +
      "</form>" +
      "<details class='org-bulk'><summary>Ajout en lot (une ligne par " + V.pers + ")</summary>" +
        "<p class='org-help'>Format : <code>Nom;Prénom;" + (cat === "superieur" ? "Niveau" : "Classe") + ";Bâtiment</code> (bâtiment facultatif). Exemple : <code>Mbarga;Alice;" + V.niveaux[0] + ";" + (o.buildings[0] ? orgEsc(o.buildings[0].nom) : "Bâtiment A") + "</code></p>" +
        "<textarea id='bulkTxt' rows='5' placeholder='Nom;Prénom;" + V.niveaux[0] + ";Bâtiment A'></textarea>" +
        "<button type='button' class='cfg-btn' id='bulkGo'>Importer</button><span class='org-msg' id='bulkMsg'></span></details>" +
    "</section>" +
    "<section class='org-card'>" +
      "<h3>Liste des " + V.persPl + " (" + n + ")</h3>" +
      (n ?
        "<div class='org-row'><label>Rechercher<input id='qPers' placeholder='Nom, prénom…'></label>" +
        "<label>Bâtiment<select id='qB'><option value=''>Tous</option>" + bOpts + "<option value='-'>Sans bâtiment</option></select></label></div>" +
        "<div class='org-table'><table><thead><tr><th>Nom</th><th>Prénom</th><th>Sexe</th><th>" + (cat === "superieur" ? "Niveau" : "Classe") + "</th><th>Bâtiment</th><th>Statut</th><th></th></tr></thead><tbody id='persBody'></tbody></table></div>"
        : "<p class='org-empty'>Aucun " + V.pers + " inscrit pour l'instant.</p>") +
    "</section>";

  body.querySelector("#fCible").addEventListener("submit", e => {
    e.preventDefault(); const c = Math.max(0, Math.floor(+new FormData(e.target).get("c") || 0));
    if(c < o.people.length && !confirm("L'effectif cible (" + c + ") est inférieur au nombre déjà inscrit (" + o.people.length + "). Continuer ?")) return;
    orgUpdate(cat, x => { x.cible = c; }); showToast("Effectif enregistré."); again();
  });
  const room = (x, bid) => {
    if(x.cible && x.people.length >= x.cible) return "Effectif total atteint (" + x.cible + "). Augmentez l'effectif pour inscrire davantage.";
    const b = bid && orgBuildingById(x, bid);
    if(b && +b.capacite && orgCount(x, bid) >= +b.capacite) return b.nom + " est complet (" + b.capacite + ").";
    return "";
  };
  body.querySelector("#fAdd").addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target); let err = "";
    orgUpdate(cat, x => {
      err = room(x, f.get("bid")); if(err) return;
      x.people.push({id:orgUid(), nom:String(f.get("nom")).trim(), prenom:String(f.get("prenom")).trim(), sexe:f.get("sexe"), naissance:f.get("naissance") || "", niveau:f.get("niveau"), bid:f.get("bid") || ""});
    });
    if(err){ showToast(err); return; }
    showToast(V.Pers + " ajouté."); again();
  });
  body.querySelector("#bulkGo").addEventListener("click", () => {
    const lines = body.querySelector("#bulkTxt").value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let ok = 0; const bad = [];
    orgUpdate(cat, x => lines.forEach((l, i) => {
      const [nom, prenom, niveau, bat] = l.split(";").map(s => (s || "").trim());
      const b = bat ? x.buildings.find(y => y.nom.toLowerCase() === bat.toLowerCase()) : null;
      if(!nom || !prenom){ bad.push("ligne " + (i + 1) + " : nom/prénom manquant"); return; }
      if(bat && !b){ bad.push("ligne " + (i + 1) + " : bâtiment « " + bat + " » inconnu"); return; }
      const err = room(x, b ? b.id : ""); if(err){ bad.push("ligne " + (i + 1) + " : " + err); return; }
      x.people.push({id:orgUid(), nom:nom, prenom:prenom, sexe:"", naissance:"", niveau:niveau || V.niveaux[0], bid:b ? b.id : ""}); ok++;
    }));
    body.querySelector("#bulkMsg").textContent = ok + " ajouté(s)" + (bad.length ? " · " + bad.length + " refusé(s) : " + bad.slice(0, 3).join(" ; ") + (bad.length > 3 ? "…" : "") : "");
    if(ok) setTimeout(again, bad.length ? 2500 : 600);
  });
  const draw = () => {
    const tb = body.querySelector("#persBody"); if(!tb) return;
    const q = (body.querySelector("#qPers").value || "").toLowerCase(), qb = body.querySelector("#qB").value;
    tb.innerHTML = o.people.filter(p => (!q || (p.nom + " " + p.prenom).toLowerCase().includes(q)) && (!qb || (qb === "-" ? !p.bid : p.bid === qb))).slice(0, 400).map(p => {
      const b = orgBuildingById(o, p.bid);
      return "<tr><td>" + orgEsc(p.nom) + "</td><td>" + orgEsc(p.prenom) + "</td><td>" + orgEsc(p.sexe || "—") + "</td><td>" + orgEsc(p.niveau) + "</td><td>" + (b ? orgEsc(b.nom) : "—") + "</td><td>" + (p.statut === "admis" ? "<span class='org-chip'>Admis</span>" : "<span class='org-chip'>En attente de paiement</span>") + "</td><td><button class='cfg-btn' data-rm='" + p.id + "'>Retirer</button></td></tr>";
    }).join("");
    tb.querySelectorAll("[data-rm]").forEach(btn => btn.addEventListener("click", () => { orgUpdate(cat, x => { x.people = x.people.filter(p => p.id !== btn.dataset.rm); }); again(); }));
  };
  if(n){ draw(); body.querySelector("#qPers").addEventListener("input", draw); body.querySelector("#qB").addEventListener("change", draw); }
}

/* ------------------------------------------------------------------ Équipes par bâtiment */
function orgTabTeams(body, cat, o, V, again){
  const sugg = "<datalist id='dlMat'>" + o.matieres.map(m => "<option value='" + orgEsc(m) + "'>").join("") + "</datalist>";
  body.innerHTML = sugg +
    "<section class='org-card'>" +
      "<h3>Enseignants de l'établissement</h3>" +
      "<p class='org-help'>Enregistrez d'abord les enseignants avec leur(s) matière(s), puis affectez-les aux bâtiments ci-dessous en fonction de leurs matières.</p>" +
      "<form class='org-row' id='fTeach'><label>Nom complet<input name='nom' maxlength='80' required></label>" +
        "<label>Matière(s) (séparées par des virgules)<input name='mat' list='dlMat' maxlength='160' placeholder='Mathématiques, Physique-Chimie' required></label>" +
        "<button class='cfg-btn primary' type='submit'>Ajouter l'enseignant</button></form>" +
      (o.teachers.length ? "<div class='org-chips'>" + o.teachers.map(t => "<span class='org-chip'>" + orgEsc(t.nom) + " <small>" + orgEsc(t.matieres.join(", ")) + "</small><button title='Supprimer' data-delt='" + t.id + "'>×</button></span>").join("") + "</div>" : "<p class='org-empty'>Aucun enseignant enregistré.</p>") +
    "</section>" +
    (o.buildings.length ? o.buildings.map(b => {
      const assigned = b.teachers.map(id => o.teachers.find(t => t.id === id)).filter(Boolean);
      const covered = new Set(); assigned.forEach(t => t.matieres.forEach(m => covered.add(m.toLowerCase())));
      const missing = o.matieres.filter(m => !covered.has(m.toLowerCase()));
      const role = (k, title) => "<fieldset><legend>" + title + "</legend><input data-r='" + k + "' data-k='nom' placeholder='Nom' maxlength='80' value='" + orgEsc(b[k].nom) + "'><input data-r='" + k + "' data-k='contact' placeholder='Téléphone ou e-mail' maxlength='80' value='" + orgEsc(b[k].contact) + "'></fieldset>";
      return "<section class='org-card org-bat' data-b='" + b.id + "'><h3>" + orgEsc(b.nom) + " <small>" + orgCount(o, b.id) + " " + V.persPl + "</small></h3>" +
        "<div class='org-roles'>" + role("encadreur", V.encadreur + " (encadreur principal)") + role("tech", "Administrateur technicien en chef") + role("finance", "Responsable des Finances") + "</div>" +
        "<button class='cfg-btn' data-saveroles='" + b.id + "'>Enregistrer les responsables</button><span class='org-msg'></span>" +
        "<h4>Enseignants affectés (" + assigned.length + ")</h4>" +
        "<div class='org-chips'>" + (assigned.length ? assigned.map(t => "<span class='org-chip'>" + orgEsc(t.nom) + " <small>" + orgEsc(t.matieres.join(", ")) + "</small><button title='Retirer' data-unassign='" + b.id + "|" + t.id + "'>×</button></span>").join("") : "<span class='org-empty'>Aucun enseignant affecté.</span>") + "</div>" +
        "<div class='org-row'><label>Matière<select data-mat><option value=''>— choisir —</option>" + o.matieres.map(m => "<option>" + orgEsc(m) + "</option>").join("") + "</select></label>" +
        "<label>Enseignant de cette matière<select data-teacher><option value=''>— choisir une matière —</option></select></label>" +
        "<button class='cfg-btn primary' data-assign='" + b.id + "'>Affecter</button></div>" +
        (missing.length && o.teachers.length ? "<p class='org-sum'><span class='org-warn'>Matières sans enseignant ici :</span> " + orgEsc(missing.join(", ")) + "</p>" : "") +
      "</section>";
    }).join("") : "<section class='org-card'><p class='org-empty'>Définissez d'abord vos bâtiments (onglet Bâtiments).</p></section>");

  body.querySelector("#fTeach").addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target);
    const mats = String(f.get("mat")).split(",").map(s => s.trim()).filter(Boolean);
    if(!mats.length) return;
    orgUpdate(cat, x => { x.teachers.push({id:orgUid(), nom:String(f.get("nom")).trim(), matieres:mats});
      mats.forEach(m => { if(!x.matieres.some(y => y.toLowerCase() === m.toLowerCase())) x.matieres.push(m); }); });
    again();
  });
  body.querySelectorAll("[data-delt]").forEach(btn => btn.addEventListener("click", () => {
    if(!confirm("Supprimer cet enseignant et ses affectations ?")) return;
    orgUpdate(cat, x => { x.teachers = x.teachers.filter(t => t.id !== btn.dataset.delt); x.buildings.forEach(b => { b.teachers = b.teachers.filter(i => i !== btn.dataset.delt); }); }); again();
  }));
  body.querySelectorAll("[data-saveroles]").forEach(btn => btn.addEventListener("click", () => {
    const sec = btn.closest(".org-bat");
    orgUpdate(cat, x => { const b = orgBuildingById(x, btn.dataset.saveroles);
      sec.querySelectorAll("[data-r]").forEach(i => { b[i.dataset.r][i.dataset.k] = i.value.trim(); }); });
    sec.querySelector(".org-msg").textContent = "✓ Enregistré";
  }));
  body.querySelectorAll(".org-bat").forEach(sec => {
    const selM = sec.querySelector("[data-mat]"), selT = sec.querySelector("[data-teacher]");
    selM.addEventListener("change", () => {
      const m = selM.value.toLowerCase(), b = orgBuildingById(o, sec.dataset.b);
      const list = o.teachers.filter(t => m && t.matieres.some(x => x.toLowerCase() === m) && !b.teachers.includes(t.id));
      selT.innerHTML = list.length ? list.map(t => "<option value='" + t.id + "'>" + orgEsc(t.nom) + "</option>").join("") : "<option value=''>— aucun enseignant disponible —</option>";
    });
  });
  body.querySelectorAll("[data-assign]").forEach(btn => btn.addEventListener("click", () => {
    const tid = btn.closest(".org-bat").querySelector("[data-teacher]").value; if(!tid) return;
    orgUpdate(cat, x => { const b = orgBuildingById(x, btn.dataset.assign); if(!b.teachers.includes(tid)) b.teachers.push(tid); }); again();
  }));
  body.querySelectorAll("[data-unassign]").forEach(btn => btn.addEventListener("click", () => {
    const [bid, tid] = btn.dataset.unassign.split("|");
    orgUpdate(cat, x => { const b = orgBuildingById(x, bid); b.teachers = b.teachers.filter(i => i !== tid); }); again();
  }));
}

/* ------------------------------------------------------------------ Fonctionnalités (ajout → Rafraîchir → intégration) */
const ORG_STATUS = {live:["Intégrée", "ok"], new:["En attente · nouvelle", "wait"], edit:["En attente · modifiée", "wait"], remove:["Retrait en attente", "rm"]};

function orgTabFeatures(body, cat, o, V, again){
  const editing = _orgEditFeature;
  const cur = editing && editing !== "new" ? o.features.find(f => f.id === editing) : null;
  const d = cur ? Object.assign({effectif:{prevu:0, niveaux:[]}, equipes:{}}, cur.draft) : {nom:"", desc:"", icon:"default", roles:["Admin"], portee:"all", batiments:[], champs:[{label:"", type:"text", req:true, opts:""}], effectif:{prevu:0, niveaux:[]}, equipes:{}};

  body.innerHTML =
    "<section class='org-card'>" +
      "<div class='org-flex'><h3>Fonctionnalités du système</h3>" +
      (editing ? "" : "<button class='cfg-btn primary' data-act='newf'>＋ Ajout de fonctionnalité</button>") + "</div>" +
      "<p class='org-help'>Ajoutez une fonctionnalité avec toute sa configuration, puis cliquez sur <b>Rafraîchir le système</b> (en haut) : elle s'intègre alors à l'espace « " + orgEsc(getContent(cat + "_label")) + " ».</p>" +
      (o.features.length ? "<div class='org-flist'>" + o.features.map(f => {
        const st = orgFeatureStatus(f), s = ORG_STATUS[st];
        return "<div class='org-feat'><span class='org-st " + s[1] + "'>" + s[0] + "</span><b>" + orgEsc(f.draft.nom) + "</b><small>" + orgEsc(f.draft.desc || "") + "</small>" +
          "<small>" + f.draft.champs.length + " champ(s) · rôles : " + orgEsc(f.draft.roles.join(", ")) + " · " + (f.draft.portee === "all" ? "tous les bâtiments" : f.draft.batiments.length + " bâtiment(s)") + (f.live ? " · " + ((o.fdata[f.id] || []).length) + " enregistrement(s)" : "") + "</small>" +
          "<div class='org-fact'>" + (f.live && !f.remove ? "<button class='cfg-btn' data-open='" + f.id + "'>Ouvrir</button>" : "") +
          (f.remove ? "<button class='cfg-btn' data-undo='" + f.id + "'>Annuler le retrait</button>" : "<button class='cfg-btn' data-edit='" + f.id + "'>Modifier</button><button class='cfg-btn' data-rmf='" + f.id + "'>Retirer</button>") + "</div></div>";
      }).join("") + "</div>" : "<p class='org-empty'>Aucune fonctionnalité ajoutée.</p>") +
    "</section>" +
    (editing ? orgFeatureForm(o, d, !!cur, V, cat) : "");

  const nb = body.querySelector("[data-act=newf]"); if(nb) nb.addEventListener("click", () => { _orgEditFeature = "new"; again(); });
  body.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => { _orgEditFeature = b.dataset.edit; again(); }));
  body.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => navigate("#/custom/" + cat + "/" + b.dataset.open)));
  body.querySelectorAll("[data-rmf]").forEach(b => b.addEventListener("click", () => {
    const f = o.features.find(x => x.id === b.dataset.rmf);
    if(!confirm("Retirer « " + f.draft.nom + " » ? Le retrait sera appliqué au prochain rafraîchissement" + (f.live ? " et ses données seront supprimées" : "") + ".")) return;
    orgUpdate(cat, x => { const y = x.features.find(z => z.id === f.id); if(!y.live) x.features = x.features.filter(z => z.id !== f.id); else y.remove = true; }); again();
  }));
  body.querySelectorAll("[data-undo]").forEach(b => b.addEventListener("click", () => { orgUpdate(cat, x => { x.features.find(z => z.id === b.dataset.undo).remove = false; }); again(); }));
  if(editing) orgWireFeatureForm(body, cat, cur, again, o, V);
}

/** Bâtiments concernés par une fonctionnalité selon la portée choisie. */
function orgScopeIds(o, portee, sel){ return portee === "all" ? o.buildings.map(b => b.id) : o.buildings.filter(b => sel.includes(b.id)).map(b => b.id); }

/** Bloc « responsables + enseignants » par bâtiment concerné, pré-rempli depuis la configuration du bâtiment. */
function orgEquipesHtml(o, d, bids, V){
  if(!bids.length) return "<p class='org-empty'>Aucun bâtiment concerné (définissez-les dans l'onglet Bâtiments).</p>";
  return bids.map(id => {
    const b = orgBuildingById(o, id), e = (d.equipes && d.equipes[id]) || {encadreur:b.encadreur, tech:b.tech, finance:b.finance, teachers:b.teachers};
    const inp = (k, title) => "<fieldset><legend>" + title + "</legend><input data-eq='" + id + "|" + k + "|nom' placeholder='Nom' maxlength='80' value='" + orgEsc((e[k] || {}).nom || "") + "'><input data-eq='" + id + "|" + k + "|contact' placeholder='Téléphone ou e-mail' maxlength='80' value='" + orgEsc((e[k] || {}).contact || "") + "'></fieldset>";
    const pool = b.teachers.map(t => o.teachers.find(x => x.id === t)).filter(Boolean);
    return "<div class='org-eq' data-eqb='" + id + "'><h4>" + orgEsc(b.nom) + "</h4><div class='org-roles'>" + inp("encadreur", V.encadreur + " (encadreur principal)") + inp("tech", "Administrateur technicien en chef") + inp("finance", "Responsable des Finances") + "</div>" +
      "<div class='org-chips'>" + (pool.length ? pool.map(t => "<label class='org-chk'><input type='checkbox' data-eqt='" + id + "' value='" + t.id + "'" + ((e.teachers || []).includes(t.id) ? " checked" : "") + "> " + orgEsc(t.nom) + " <small>(" + orgEsc(t.matieres.join(", ")) + ")</small></label>").join("") : "<span class='org-empty'>Aucun enseignant affecté à ce bâtiment (onglet Équipes).</span>") + "</div></div>";
  }).join("");
}
function orgReadEquipes(root){
  const eq = {};
  root.querySelectorAll(".org-eq").forEach(div => {
    const id = div.dataset.eqb, e = {encadreur:{}, tech:{}, finance:{}, teachers:[]};
    div.querySelectorAll("[data-eq]").forEach(i => { const [, k, f] = i.dataset.eq.split("|"); e[k][f] = i.value.trim(); });
    div.querySelectorAll("[data-eqt]:checked").forEach(c => e.teachers.push(c.value));
    eq[id] = e;
  });
  return eq;
}

function orgFeatureForm(o, d, isEdit, V, cat){
  const rows = d.champs.map(orgFieldRow).join("");
  return "<section class='org-card'><h3>" + (isEdit ? "Modifier la fonctionnalité" : "Nouvelle fonctionnalité") + "</h3>" +
    "<form id='fFeat' class='org-grid'>" +
      "<label>Nom de la fonctionnalité<input name='nom' maxlength='80' required value='" + orgEsc(d.nom) + "'></label>" +
      "<label>Icône<select name='icon'>" + ORG_ICONS.map(i => "<option" + (i === d.icon ? " selected" : "") + ">" + i + "</option>").join("") + "</select></label>" +
      "<label class='wide'>Description<input name='desc' maxlength='200' value='" + orgEsc(d.desc) + "'></label>" +
      "<fieldset class='wide'><legend>Rôles autorisés</legend>" + ORG_ROLES.map(r => "<label class='org-chk'><input type='checkbox' name='roles' value='" + r + "'" + (d.roles.includes(r) ? " checked" : "") + "> " + r + "</label>").join("") + "</fieldset>" +
      "<fieldset class='wide'><legend>Portée</legend>" +
        "<label class='org-chk'><input type='radio' name='portee' value='all'" + (d.portee === "all" ? " checked" : "") + "> Tous les bâtiments</label>" +
        "<label class='org-chk'><input type='radio' name='portee' value='sel'" + (d.portee === "sel" ? " checked" : "") + "> Bâtiments choisis :</label> " +
        (o.buildings.length ? o.buildings.map(b => "<label class='org-chk'><input type='checkbox' name='bats' value='" + b.id + "'" + (d.batiments.includes(b.id) ? " checked" : "") + "> " + orgEsc(b.nom) + "</label>").join("") : "<small>(aucun bâtiment défini)</small>") + "</fieldset>" +
      "<fieldset class='wide'><legend>Effectif concerné (" + V.persPl + ")</legend>" +
        "<label>Effectif prévu<input type='number' name='prevu' min='0' value='" + (+(d.effectif || {}).prevu || 0) + "'></label> " +
        V.niveaux.map(n => "<label class='org-chk'><input type='checkbox' name='niv' value='" + orgEsc(n) + "'" + (((d.effectif || {}).niveaux || []).includes(n) ? " checked" : "") + "> " + orgEsc(n) + "</label>").join("") +
        "<small>Sans niveau coché : tous les niveaux. Les " + V.persPl + " inscrits dans les bâtiments et niveaux concernés sont rattachés automatiquement.</small></fieldset>" +
      "<fieldset class='wide'><legend>Responsables et enseignants par bâtiment</legend><div id='fEq'>" + orgEquipesHtml(o, d, orgScopeIds(o, d.portee, d.batiments), V) + "</div></fieldset>" +
      "<fieldset class='wide'><legend>Champs de la fonctionnalité</legend><div id='fRows'>" + rows + "</div><button type='button' class='cfg-btn' id='addRow'>＋ Ajouter un champ</button></fieldset>" +
      "<div class='org-actions wide'><button class='cfg-btn primary' type='submit'>Enregistrer (en attente de rafraîchissement)</button><button type='button' class='cfg-btn' id='cancelF'>Annuler</button></div>" +
    "</form></section>";
}
function orgFieldRow(c){
  return "<div class='org-frow'><input data-c='label' placeholder='Libellé du champ' maxlength='60' value='" + orgEsc(c.label) + "'>" +
    "<select data-c='type'>" + ORG_FIELD_TYPES.map(t => "<option value='" + t[0] + "'" + (t[0] === c.type ? " selected" : "") + ">" + t[1] + "</option>").join("") + "</select>" +
    "<input data-c='opts' placeholder='Choix (séparés par des virgules)' maxlength='200' value='" + orgEsc(c.opts || "") + "'>" +
    "<label class='org-chk'><input type='checkbox' data-c='req'" + (c.req ? " checked" : "") + "> requis</label><button type='button' class='cfg-btn' data-rrow>×</button></div>";
}
function orgWireFeatureForm(body, cat, cur, again, o, V){
  const form = body.querySelector("#fFeat");
  const rebuildEq = () => {
    const f = new FormData(form), keep = orgReadEquipes(form), bids = orgScopeIds(o, f.get("portee"), f.getAll("bats"));
    form.querySelector("#fEq").innerHTML = orgEquipesHtml(o, {equipes:keep}, bids, V);
  };
  form.querySelectorAll("[name=portee],[name=bats]").forEach(i => i.addEventListener("change", rebuildEq));
  const rows = body.querySelector("#fRows");
  const bind = () => rows.querySelectorAll("[data-rrow]").forEach(b => b.onclick = () => { if(rows.children.length > 1) b.closest(".org-frow").remove(); });
  bind();
  body.querySelector("#addRow").addEventListener("click", () => { rows.insertAdjacentHTML("beforeend", orgFieldRow({label:"", type:"text", req:false, opts:""})); bind(); });
  body.querySelector("#cancelF").addEventListener("click", () => { _orgEditFeature = null; again(); });
  body.querySelector("#fFeat").addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target);
    const champs = Array.from(rows.querySelectorAll(".org-frow"), r => ({
      label:r.querySelector("[data-c=label]").value.trim(), type:r.querySelector("[data-c=type]").value,
      opts:r.querySelector("[data-c=opts]").value.trim(), req:r.querySelector("[data-c=req]").checked
    })).filter(c => c.label);
    if(!champs.length){ showToast("Ajoutez au moins un champ."); return; }
    const portee = f.get("portee"), bats = f.getAll("bats");
    if(portee === "sel" && !bats.length){ showToast("Choisissez au moins un bâtiment ou « Tous les bâtiments »."); return; }
    const scope = orgScopeIds(o, portee, bats), allEq = orgReadEquipes(body), equipes = {};
    scope.forEach(id => { if(allEq[id]) equipes[id] = allEq[id]; });
    const draft = {nom:String(f.get("nom")).trim(), icon:f.get("icon"), desc:String(f.get("desc")).trim(), roles:f.getAll("roles"), portee:portee, batiments:bats, champs:champs,
      effectif:{prevu:Math.max(0, Math.floor(+f.get("prevu") || 0)), niveaux:f.getAll("niv")}, equipes:equipes};
    if(!draft.roles.length){ showToast("Choisissez au moins un rôle."); return; }
    orgUpdate(cat, x => {
      if(cur){ const y = x.features.find(z => z.id === cur.id); y.draft = draft; y.dirty = !!y.live; }
      else x.features.push({id:orgUid(), draft:draft, live:null, dirty:false, remove:false});
    });
    _orgEditFeature = null; showToast("Enregistré. Cliquez sur « Rafraîchir le système » pour l'intégrer."); again();
  });
}

/* ------------------------------------------------------------------ Utilisateurs & droits d'accès */
function orgTabUsers(body, cat, o, V, again){
  const bOpts = "<option value=''>Tous les bâtiments</option>" + o.buildings.map(b => "<option value='" + b.id + "'>" + orgEsc(b.nom) + "</option>").join("");
  const rOpts = ORG_USER_ROLES.map(r => "<option>" + r + "</option>").join("");
  const feats = o.features.filter(f => f.live && !f.remove);
  body.innerHTML =
    "<section class='org-card'><h3>Créer un compte utilisateur</h3>" +
      "<p class='org-help'>Chaque compte a un rôle et, au choix, un bâtiment. Il se connecte sur la page de connexion de cet espace avec son identifiant. Il n'accède qu'aux fonctionnalités dont la liste de rôles l'inclut (onglet Fonctionnalités → Rôles autorisés), limitées à son bâtiment, et jamais au tableau de bord Admin.</p>" +
      "<form class='org-grid' id='fUser'>" +
        "<label>Nom complet<input name='nom' maxlength='80'></label>" +
        "<label>Identifiant<input name='login' maxlength='60' required autocomplete='off'></label>" +
        "<label>Mot de passe (8 caractères min.)<input name='pw' type='password' required autocomplete='new-password'></label>" +
        "<label>Rôle<select name='role'>" + rOpts + "</select></label>" +
        "<label>Bâtiment<select name='bid'>" + bOpts + "</select></label>" +
        "<div class='org-actions'><button class='cfg-btn primary' type='submit'>Créer le compte</button></div>" +
      "</form></section>" +
    "<section class='org-card'><h3>Comptes (" + o.users.length + ")</h3>" + (o.users.length ?
      "<div class='org-table'><table><thead><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th>Bâtiment</th><th>Accès</th><th></th></tr></thead><tbody>" +
      o.users.map(u => { const b = orgBuildingById(o, u.bid);
        const acc = feats.filter(f => orgRolePeek(f, u)).map(f => orgEsc(f.live.nom)).join(", ") || "—";
        return "<tr><td>" + orgEsc(u.nom || "—") + "</td><td>" + orgEsc(u.login) + "</td><td>" + orgEsc(u.role) + "</td><td>" + (b ? orgEsc(b.nom) : "Tous") + "</td><td>" + acc + "</td>" +
          "<td><button class='cfg-btn' data-pw='" + u.id + "'>Nouveau mot de passe</button> <button class='cfg-btn' data-del='" + u.id + "'>Supprimer</button></td></tr>"; }).join("") + "</tbody></table></div>"
      : "<p class='org-empty'>Aucun compte utilisateur.</p>") + "</section>";
  body.querySelector("#fUser").addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target);
    const err = orgUserAdd(cat, {nom:f.get("nom"), login:f.get("login"), pw:f.get("pw"), role:f.get("role"), bid:f.get("bid")});
    if(err){ showToast(err); return; }
    showToast("Compte créé."); again();
  });
  body.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    if(!confirm("Supprimer ce compte ?")) return;
    orgUpdate(cat, x => { x.users = x.users.filter(u => u.id !== b.dataset.del); }); again();
  }));
  body.querySelectorAll("[data-pw]").forEach(b => b.addEventListener("click", () => {
    const pw = prompt("Nouveau mot de passe (8 caractères minimum) :"); if(pw == null) return;
    if([...pw].length < 8){ showToast("Mot de passe : 8 caractères minimum."); return; }
    orgUpdate(cat, x => { const u = x.users.find(z => z.id === b.dataset.pw); if(u){ u.salt = randomSalt(); u.hash = hashPassword(pw, u.salt); } });
    showToast("Mot de passe modifié.");
  }));
}
/** Droit d'un compte sur une fonctionnalité (même règle que orgFeatureAllowed, pour un compte donné). */
function orgRolePeek(f, u){
  const L = f.live; if(!L || !(L.roles || []).includes(u.role)) return false;
  return !u.bid || L.portee === "all" || (L.batiments || []).includes(u.bid);
}

/* ------------------------------------------------------------------ Bases de données de la catégorie */
function orgTabDatabases(body, cat, o, V, again){
  const r = o.registry || {est:null, bld:{}, log:[]}, d = t => new Date(t).toLocaleString("fr-FR");
  const stepsHtml = st => "<ol class='org-steps'>" + (st || []).map(x => "<li>" + (x.ok ? "✓ " : "… ") + orgEsc(x.n) + "</li>").join("") + "</ol>";
  const nRec = id => Object.keys(o.fdata).reduce((s, k) => s + o.fdata[k].filter(x => x.bid === id).length, 0);
  const pend = o.people.filter(p => !p.bid).length;
  body.innerHTML =
    "<section class='org-card'><h3>Bases de la catégorie « " + orgEsc(getContent(cat + "_label")) + " »</h3>" +
      "<p class='org-help'>Cette catégorie possède ses propres bases, totalement indépendantes de celles des deux autres catégories : un Control Plane, une base établissement et une base dédiée par bâtiment (créée depuis le modèle <code>building-template</code>). Les données sont réparties selon le document (§4.2 établissement, §4.3 bâtiment).</p>" +
      "<div class='org-table'><table><thead><tr><th>Base</th><th>Référence</th><th>État</th><th>Contenu</th></tr></thead><tbody>" +
        "<tr><td>Control Plane</td><td><code>" + orgEsc(r.cp || "cp_" + cat) + "</code></td><td>ACTIVE</td><td>Registre des établissements, bâtiments, bases, cycle de vie, provisionnement</td></tr>" +
        "<tr><td>Établissement</td><td><code>" + orgEsc(r.est ? r.est.ref : "—") + "</code></td><td>" + orgEsc(r.est ? r.est.state : "—") + "</td><td>Profil et identité · " + o.buildings.length + " bâtiment(s) au référentiel · " + o.matieres.length + " matière(s) de référence · " + o.features.length + " fonctionnalité(s) · " + o.users.length + " compte(s) · " + o.teachers.length + " personnel(s) partagé(s)" + (pend ? " · " + pend + " dossier(s) sans bâtiment" : "") + "</td></tr>" +
        o.buildings.map(b => { const x = r.bld[b.id] || {}; return "<tr><td>Bâtiment · " + orgEsc(b.nom) + "</td><td><code>" + orgEsc(x.ref || "—") + "</code></td><td>" + orgEsc(x.state || "—") + "</td><td>" + orgCount(o, b.id) + " " + V.persPl + " (dossiers et inscriptions) · " + nRec(b.id) + " enregistrement(s) opérationnel(s)</td></tr>"; }).join("") +
      "</tbody></table></div></section>" +
    "<section class='org-card'><h3>Provisionnement</h3>" +
      "<details open><summary>Création de l'établissement (12.1) · " + orgEsc(r.est ? r.est.ref : "") + "</summary>" + stepsHtml(r.est && r.est.steps) + "</details>" +
      o.buildings.map(b => { const x = r.bld[b.id]; return x ? "<details><summary>Création du bâtiment (12.2) · " + orgEsc(b.nom) + " → " + orgEsc(x.ref) + "</summary>" + stepsHtml(x.steps) + "</details>" : ""; }).join("") +
      "<p class='org-help'>Dans cette maquette sans serveur, chaque base est un espace de stockage navigateur séparé (<code>educloud_" + cat + "_est_v1</code>, <code>educloud_" + cat + "_bld_&lt;id&gt;_v1</code>) et les étapes sont simulées. Les scripts SQL réels se trouvent dans <code>scripts/provisioning/provision_category.sh</code>.</p>" +
    "</section>" +
    "<section class='org-card'><h3>Journal</h3>" + ((r.log || []).length ? "<ul class='org-log'>" + r.log.slice().reverse().slice(0, 30).map(l => "<li><small>" + d(l.ts) + "</small> " + orgEsc(l.t) + "</li>").join("") + "</ul>" : "<p class='org-empty'>Aucun événement.</p>") + "</section>";
}
