/* ============================================================================
   GESCOLA · Organisation de l'établissement (données de l'Admin)
   Bâtiments, effectif cible, élèves / étudiants, équipes par bâtiment,
   fonctionnalités ajoutées par l'Admin (brouillon → « Rafraîchir » → intégrées).
   Stockage local par catégorie (clé educloud_org_v1). Aucune donnée n'est envoyée ailleurs.
   ============================================================================ */
const ORG_KEY = "educloud_org_v1";

const ORG_VOCAB = {
  primaire:   {pers:"élève",    persPl:"élèves",    Pers:"Élève",    encadreur:"Vice-directeur", niveaux:["CI","CP","CE1","CE2","CM1","CM2"],
               matieres:["Mathématiques","Français","Anglais","Sciences","Histoire-Géographie","Éducation civique","Sport","Arts"]},
  secondaire: {pers:"élève",    persPl:"élèves",    Pers:"Élève",    encadreur:"Censeur",        niveaux:["6e","5e","4e","3e","2nde","1ère","Tle"],
               matieres:["Mathématiques","Français","Anglais","Physique-Chimie","SVT","Histoire-Géographie","Philosophie","Informatique","EPS","ECM"]},
  superieur:  {pers:"étudiant", persPl:"étudiants", Pers:"Étudiant", encadreur:"Doyen",           niveaux:["Licence 1","Licence 2","Licence 3","Master 1","Master 2","Doctorat"],
               matieres:["Mathématiques","Informatique","Économie","Gestion","Droit","Langues","Réseaux","Génie logiciel"]}
};
function orgVocab(cat){ return ORG_VOCAB[cat] || ORG_VOCAB.primaire; }

function orgUid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function orgLetters(i){ let s = ""; i++; while(i > 0){ i--; s = String.fromCharCode(65 + i % 26) + s; i = Math.floor(i / 26); } return s; }
function orgEsc(s){ return cfgEsc(s == null ? "" : s); }

/* ============================================================================
   BASES DE DONNÉES PAR CATÉGORIE (primaire / secondaire / supérieur : aucune ne dépend d'une autre)
   Chaque catégorie possède :  cp_<cat> (control plane) · est_<cat> (base établissement) · bld_<cat>_<bâtiment> (une base par bâtiment).
   Placement des données (document §4.2 / §4.3) :
     base établissement : profil, référentiel des bâtiments (+ base associée), politiques communes, référentiels partagés
                          (matières, catalogue de fonctionnalités), personnels partagés / affectations, comptes, agrégats.
     base bâtiment      : dossiers des élèves/étudiants et inscriptions, enregistrements opérationnels (notes, paiements,
                          caisse…) du bâtiment ; jamais les données d'un autre bâtiment.
   Ici, chaque « base » est un espace de stockage navigateur séparé : educloud_<cat>_est_v1 et educloud_<cat>_bld_<id>_v1.
   ============================================================================ */
const ORG_LEGACY_KEY = "educloud_org_v1";
const ORG_CATS = ["primaire", "secondaire", "superieur"];
function orgEstKey(cat){ return "educloud_" + cat + "_est_v1"; }
function orgBldKey(cat, bid){ return "educloud_" + cat + "_bld_" + bid + "_v1"; }
function orgSlug(s){ return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "b"; }

/** Étapes de provisionnement (document §12.1 établissement, §12.2 bâtiment). */
const ORG_STEPS_EST = ["Enregistrement établissement dans le Control Plane (PENDING)", "Allocation de la base établissement et de son compte de service", "Migrations et seeds établissement", "Référence de base et secret enregistrés dans le coffre", "Administrateur d'établissement et affectations créés", "Contrôles de santé puis activation (ACTIVE)"];
const ORG_STEPS_BLD = ["Vérification du rôle et du périmètre de l'administrateur d'établissement", "Bâtiment créé dans le Control Plane (PENDING)", "Base bâtiment dédiée créée depuis building-template", "Migrations et données de référence appliquées", "database_ref / secret_ref enregistrés dans le registre", "Administrateur de bâtiment et périmètre créés", "Tests : connexion, permissions, sauvegarde, santé", "Bâtiment activé (ACTIVE)"];
function orgRunSteps(list){ const t = Date.now(); return list.map((n, i) => ({n:n, ok:true, ts:t + i})); }

/** Garantit une entrée de registre (base + état) pour l'établissement et chaque bâtiment ; journalise le provisionnement. */
function orgProvision(cat, o){
  const r = o.registry = o.registry || {cp:"cp_" + cat, est:null, bld:{}, log:[]};
  r.cp = "cp_" + cat;
  if(!r.est){ r.est = {ref:"est_" + cat, state:"ACTIVE", steps:orgRunSteps(ORG_STEPS_EST), created:Date.now()}; r.log.push({ts:Date.now(), t:"Établissement : base est_" + cat + " créée et activée"}); }
  o.buildings.forEach(b => {
    const cur = r.bld[b.id];
    if(!cur){ r.bld[b.id] = {ref:"bld_" + cat + "_" + orgSlug(b.nom) + "_" + b.id.slice(-4), state:"ACTIVE", steps:orgRunSteps(ORG_STEPS_BLD), created:Date.now()}; r.log.push({ts:Date.now(), t:"Bâtiment « " + b.nom + " » : base " + r.bld[b.id].ref + " créée et activée"}); }
    else if(cur.state === "ARCHIVED"){ cur.state = "ACTIVE"; }
  });
  Object.keys(r.bld).forEach(id => { if(!o.buildings.some(b => b.id === id) && r.bld[id].state !== "ARCHIVED"){ r.bld[id].state = "ARCHIVED"; r.log.push({ts:Date.now(), t:"Base " + r.bld[id].ref + " archivée (bâtiment supprimé)"}); } });
  if(r.log.length > 100) r.log = r.log.slice(-100);
}

/** Migration unique de l'ancien stockage unique (educloud_org_v1) vers une base établissement + une base par bâtiment. */
function orgMigrateLegacy(cat){
  const all = lsGet(ORG_LEGACY_KEY, null);
  if(!all || !all[cat] || lsGet(orgEstKey(cat), null)) return;
  orgSave(cat, Object.assign(orgBlank(cat), all[cat]));
  delete all[cat]; lsSet(ORG_LEGACY_KEY, all);
}
function orgBlank(cat){ return {cible:0, buildings:[], people:[], teachers:[], matieres:null, features:[], fdata:{}, users:[], policies:{}, registry:null, rev:0}; }

/** Lit la catégorie : assemble la base établissement + les bases de ses bâtiments. */
function orgGet(cat){
  orgMigrateLegacy(cat);
  const est = lsGet(orgEstKey(cat), {}), o = Object.assign(orgBlank(cat), est);
  o.matieres = est.matieres || orgVocab(cat).matieres.slice();
  o.people = (est.pending || []).slice(); o.fdata = {};
  Object.keys(est.fdataGlobal || {}).forEach(k => { o.fdata[k] = est.fdataGlobal[k].slice(); });
  o.buildings.forEach(b => {
    const d = lsGet(orgBldKey(cat, b.id), {});
    (d.people || []).forEach(p => o.people.push(p));
    Object.keys(d.fdata || {}).forEach(k => { o.fdata[k] = (o.fdata[k] || []).concat(d.fdata[k]); });
  });
  delete o.pending; delete o.fdataGlobal;
  return o;
}
/** Écrit la catégorie en répartissant les données selon §4.2 / §4.3. */
function orgSave(cat, o){
  orgProvision(cat, o);
  const ids = new Set(o.buildings.map(b => b.id));
  const est = Object.assign({}, o);
  est.pending = o.people.filter(p => !ids.has(p.bid)).map(p => Object.assign({}, p, {bid:""}));
  est.fdataGlobal = {};
  Object.keys(o.fdata).forEach(k => { const g = o.fdata[k].filter(r => !ids.has(r.bid)); if(g.length) est.fdataGlobal[k] = g; });
  delete est.people; delete est.fdata;
  lsSet(orgEstKey(cat), est);
  o.buildings.forEach(b => {
    const fd = {}; Object.keys(o.fdata).forEach(k => { const r = o.fdata[k].filter(x => x.bid === b.id); if(r.length) fd[k] = r; });
    lsSet(orgBldKey(cat, b.id), {people:o.people.filter(p => p.bid === b.id), fdata:fd});
  });
  try{ Object.keys(localStorage).forEach(k => { const m = k.indexOf("educloud_" + cat + "_bld_") === 0 && k.slice(("educloud_" + cat + "_bld_").length, -3); if(m && !ids.has(m)) localStorage.removeItem(k); }); }catch(e){}
  const s = getSession();
  if(s && s.cat === cat) orgSyncStudents(cat);   // les inscrits de l'organisation alimentent le module Inscriptions
}
/** Applique une modification : orgUpdate(cat, o => { ... }) */
function orgUpdate(cat, fn){ const o = orgGet(cat); const r = fn(o); orgSave(cat, o); return r; }

function orgBuildingById(o, id){ return o.buildings.find(b => b.id === id) || null; }
function orgCount(o, bid){ return o.people.filter(p => p.bid === bid).length; }

/* ---- fonctionnalités : brouillon (draft) / intégrée (live) ---- */
function orgFeatureStatus(f){
  if(f.remove) return "remove";
  if(!f.live) return "new";
  return f.dirty ? "edit" : "live";
}
function orgPendingCount(cat){ return orgGet(cat).features.filter(f => orgFeatureStatus(f) !== "live").length; }
function orgLiveFeatures(cat){ return orgGet(cat).features.filter(f => f.live && !f.remove); }

/** « Rafraîchir le système » : intègre tout ce qui est en attente. */
function orgRefresh(cat){
  let added = 0, edited = 0, removed = 0;
  orgUpdate(cat, o => {
    o.features = o.features.filter(f => {
      if(f.remove){ delete o.fdata[f.id]; removed++; return false; }
      if(!f.live){ f.live = JSON.parse(JSON.stringify(f.draft)); f.dirty = false; added++; }
      else if(f.dirty){ f.live = JSON.parse(JSON.stringify(f.draft)); f.dirty = false; edited++; }
      return true;
    });
    o.rev = (o.rev || 0) + 1;
  });
  if(typeof buildHomeMenu === "function") buildHomeMenu();
  return {added, edited, removed};
}

/* ============================================================================
   RÔLES ET DROITS D'ACCÈS
   Admin : tout. Les autres rôles (comptes créés par l'Admin, onglet « Utilisateurs & droits »)
   n'accèdent qu'aux fonctionnalités dont la liste de rôles les inclut, limitées à leur bâtiment.
   ============================================================================ */
const ORG_USER_ROLES = ["Encadreur principal", "Technicien en chef", "Finances", "Enseignant"];
function orgRole(){ const s = getSession(); return (s && s.role) || "Admin"; }
function orgIsAdmin(){ return orgRole() === "Admin"; }
function orgSessionBid(){ const s = getSession(); return (s && s.bid) || ""; }
/** Le rôle de la session peut-il ouvrir cette fonctionnalité intégrée ? */
function orgFeatureAllowed(f){
  if(orgIsAdmin()) return true;
  const L = f && f.live; if(!L) return false;
  if(!(L.roles || []).includes(orgRole())) return false;
  const bid = orgSessionBid();
  return !bid || L.portee === "all" || (L.batiments || []).includes(bid);
}
/** Seul l'Admin et l'encadreur principal peuvent supprimer un enregistrement. */
function orgCanDelete(){ return orgIsAdmin() || orgRole() === "Encadreur principal"; }

function orgUserAdd(cat, u){
  const login = String(u.login || "").trim();
  if([...login].length < 3) return "Identifiant : 3 caractères minimum.";
  if([...String(u.pw || "")].length < 8) return "Mot de passe : 8 caractères minimum.";
  if(!ORG_USER_ROLES.includes(u.role)) return "Rôle invalide.";
  const adm = getAdmins()[cat];
  if(adm && String(adm.email).toLowerCase() === login.toLowerCase()) return "Cet identifiant est celui de l'administrateur.";
  let err = "";
  orgUpdate(cat, o => {
    if(o.users.some(x => x.login.toLowerCase() === login.toLowerCase())){ err = "Cet identifiant existe déjà."; return; }
    const salt = randomSalt();
    o.users.push({id:orgUid(), nom:String(u.nom || "").trim(), login:login, role:u.role, bid:u.bid || "", salt:salt, hash:hashPassword(u.pw, salt), created:Date.now()});
  });
  return err;
}
function orgUserAuth(cat, ident, pass){
  const o = orgGet(cat);
  return o.users.find(u => u.login.toLowerCase() === String(ident).toLowerCase() && hashPassword(pass, u.salt) === u.hash) || null;
}

/* ============================================================================
   LIAISON AVEC LE MODULE INSCRIPTIONS
   Les élèves / étudiants de l'organisation (persistés) alimentent la liste STUDENTS utilisée par
   les modules (inscriptions, frais, notes, bibliothèque…) ; une inscription faite dans le module
   est enregistrée dans l'organisation (bâtiment attribué selon la capacité).
   ============================================================================ */
function orgStudentFromPerson(p, cat){
  const ins = p.ins || {};
  return Object.assign({}, ins, {
    id:p.id, nom:p.nom, prenom:p.prenom, classe:p.niveau, bid:p.bid, orgCat:cat,
    sexe:p.sexe === "M" ? "Masculin" : p.sexe === "F" ? "Féminin" : (ins.sexe || ""),
    dateNaissance:p.naissance || ins.dateNaissance || "",
    statut:p.statut || "en_attente_paiement"
  });
}
function orgSyncStudents(cat){
  if(typeof STUDENTS === "undefined" || !cat) return;
  STUDENTS.length = 0;
  orgGet(cat).people.forEach(p => STUDENTS.push(orgStudentFromPerson(p, cat)));
}
/** Message d'erreur si l'effectif cible ou la capacité des bâtiments empêche une inscription ("" sinon). */
function orgInscriptionCheck(cat){
  const o = orgGet(cat);
  if(o.cible && o.people.length >= o.cible) return "Effectif total atteint (" + o.cible + ") : l'Admin doit l'augmenter (Organisation → Effectif).";
  if(o.buildings.length && o.buildings.every(b => +b.capacite && orgCount(o, b.id) >= +b.capacite)) return "Tous les bâtiments sont complets : l'Admin doit en ajouter ou augmenter leur capacité.";
  return "";
}
/** Enregistre dans l'organisation un élève inscrit via le module (id déjà attribué dans rec.id). */
function orgAdoptStudent(cat, rec){
  orgUpdate(cat, o => {
    const b = o.buildings.find(x => !(+x.capacite) || orgCount(o, x.id) < +x.capacite);
    o.people.push({id:rec.id, nom:rec.nom, prenom:rec.prenom, sexe:/^M/i.test(rec.sexe || "") ? "M" : "F", naissance:rec.dateNaissance || "",
      niveau:rec.classe, bid:b ? b.id : "", statut:rec.statut, ins:rec});
  });
}
function orgSetStudentStatut(id, statut){
  const s = getSession(); if(!s) return;
  orgUpdate(s.cat, o => { const p = o.people.find(x => x.id === id); if(p) p.statut = statut; });
}
