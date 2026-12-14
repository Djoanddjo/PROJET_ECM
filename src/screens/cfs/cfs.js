/* ============================================================================
   GESCOLA · Centre de formation spécialisée (Supérieur) : 8 sous-modules
   ============================================================================ */

/* =======================================================================
   CENTRE DE FORMATION SPECIALISEE (Supérieur) — un ecran separe par module
   Chaque module du CFS ouvre sa propre section (screen-cfs-<key>),
   alimentee par le meme etat CFS.
   ======================================================================= */
const CFS_SUBTABS = [
  ["catalogue","Catalogue des formations"],
  ["inscriptions","Inscriptions & sessions"],
  ["formateurs","Formateurs & intervenants"],
  ["certifications","Certifications & attestations"],
  ["stages","Stages, alternance & apprentissage"],
  ["evaluation","Évaluation des compétences"],
  ["financements","Financements & partenariats"],
  ["insertion","Suivi & insertion des apprenants"]
];
let cfsId = {f:1, c:1, i:1, fo:1, ce:1, s:1, e:1, fi:1, in:1};
const CFS = {
  formations: [],
  inscriptions: [],
  formateurs: [],
  certifs: [],
  stages: [],
  evals: [],
  financements: [],
  insertion: []
};

function cfsLine(c1, c2){
  return "<div class='ser-choice-line'><span>" + c1 + "</span><span>" + (c2||"") + "</span></div>";
}
function cfsEmpty(txt){ return "<p class='regis-empty'>" + txt + "</p>"; }

function cfsTplCatalogue(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter une formation au catalogue</h3>" +
    "<form id='cfsCatForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Intitulé</label><input id='cfsCatNom' placeholder='Ex. Maintenance industrielle'></div>" +
        "<div class='insc-field'><label>Métier / domaine</label><input id='cfsCatMetier' placeholder='Ex. BTP, informatique, santé…'></div>" +
        "<div class='insc-field'><label>Durée</label><input id='cfsCatDuree' placeholder='Ex. 6 mois'></div>" +
        "<div class='insc-field'><label>Type</label><select id='cfsCatType'><option>Module court</option><option>Thématique</option><option>Session</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter la formation</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Catalogue (" + CFS.formations.length + ")</h3>" +
    (CFS.formations.length === 0 ? cfsEmpty(t("cfs_no_formations")) :
      CFS.formations.slice().reverse().map(f => cfsLine("<strong>" + f.nom + "</strong> · " + f.metier, f.duree + " — " + f.type)).join(""));
}

function cfsTplInscriptions(){
  return "<h3 style='margin:6px 0 4px;'>Inscrire un apprenant à une session</h3>" +
    "<form id='cfsInsForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom de l'apprenant</label><input id='cfsInsNom' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Formation</label><input id='cfsInsForma' placeholder='Ex. Maintenance industrielle'></div>" +
        "<div class='insc-field'><label>Session</label><input id='cfsInsSession' placeholder='Ex. Session 2026-2'></div>" +
        "<div class='insc-field'><label>Statut</label><select id='cfsInsStat'><option>Inscrit</option><option>En attente</option><option>Liste d'attente</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer l'inscription</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Inscriptions (" + CFS.inscriptions.length + ")</h3>" +
    (CFS.inscriptions.length === 0 ? cfsEmpty(t("cfs_no_inscriptions")) :
      CFS.inscriptions.slice().reverse().map(i => cfsLine("<strong>" + i.nom + "</strong> — " + i.formation, i.session + " · " + i.statut)).join(""));
}

function cfsTplFormateurs(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter un formateur / intervenant</h3>" +
    "<form id='cfsFoForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom & prénom</label><input id='cfsFoNom' placeholder='Ex. M. Atangana'></div>" +
        "<div class='insc-field'><label>Spécialité</label><input id='cfsFoSpec' placeholder='Ex. Soudure'></div>" +
        "<div class='insc-field'><label>Disponibilité</label><select id='cfsFoDisp'><option>" + t("cfs_fo_disp_disponible") + "</option><option>" + t("cfs_fo_disp_partiel") + "</option><option>" + t("cfs_fo_disp_indisponible") + "</option></select></div>" +
        "<div class='insc-field'><label>Évaluation</label><select id='cfsFoEval'><option>Excellent</option><option>Bon</option><option>À améliorer</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter le formateur</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Formateurs (" + CFS.formateurs.length + ")</h3>" +
    (CFS.formateurs.length === 0 ? cfsEmpty(t("cfs_no_formateurs")) :
      CFS.formateurs.slice().reverse().map(f => cfsLine("<strong>" + f.nom + "</strong> · " + f.spec, f.disp + " — " + f.eval)).join(""));
}

function cfsTplCertifications(){
  return "<h3 style='margin:6px 0 4px;'>Délivrer une attestation / certification</h3>" +
    "<form id='cfsCeForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Apprenant</label><input id='cfsCeNom' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Formation certifiée</label><input id='cfsCeForma' placeholder='Ex. Maintenance industrielle'></div>" +
        "<div class='insc-field'><label>Type</label><select id='cfsCeType'><option>Attestation</option><option>Certificat professionnel</option><option>Livret de compétences</option></select></div>" +
        "<div class='insc-field'><label>Date</label><input type='date' id='cfsCeDate'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Délivrer</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Certifications (" + CFS.certifs.length + ")</h3>" +
    (CFS.certifs.length === 0 ? cfsEmpty(t("cfs_no_certifications")) :
      CFS.certifs.slice().reverse().map(c => cfsLine("<strong>" + c.nom + "</strong> — " + c.formation, c.type + " · " + (c.date||""))).join(""));
}

function cfsTplStages(){
  return "<h3 style='margin:6px 0 4px;'>Convention de stage / alternance</h3>" +
    "<form id='cfsStForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Apprenant</label><input id='cfsStNom' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Entreprise partenaire</label><input id='cfsStEnt' placeholder='Ex. CAMSUD'></div>" +
        "<div class='insc-field'><label>Mode</label><select id='cfsStMode'><option>Stage</option><option>Alternance</option><option>Apprentissage</option></select></div>" +
        "<div class='insc-field'><label>Tuteur</label><input id='cfsStTut' placeholder='Ex. M. Ngo'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer la convention</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Conventions (" + CFS.stages.length + ")</h3>" +
    (CFS.stages.length === 0 ? cfsEmpty(t("cfs_no_conventions")) :
      CFS.stages.slice().reverse().map(s => cfsLine("<strong>" + s.nom + "</strong> — " + s.ent, s.mode + (s.tuteur ? " · " + s.tuteur : ""))).join(""));
}

function cfsTplEvaluation(){
  return "<h3 style='margin:6px 0 4px;'>Évaluation des compétences</h3>" +
    "<form id='cfsEvForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Apprenant</label><input id='cfsEvNom' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Compétence évaluée</label><input id='cfsEvComp' placeholder='Ex. Lecture de plan'></div>" +
        "<div class='insc-field'><label>Référentiel</label><input id='cfsEvRef' placeholder='Ex. RNCP…'></div>" +
        "<div class='insc-field'><label>Note /20</label><input type='number' id='cfsEvNote' min='0' max='20' step='0.5'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer l'évaluation</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Évaluations (" + CFS.evals.length + ")</h3>" +
    (CFS.evals.length === 0 ? cfsEmpty(t("cfs_no_evaluations")) :
      CFS.evals.slice().reverse().map(e => cfsLine("<strong>" + e.nom + "</strong> — " + e.comp, (e.ref||"") + " · " + (e.note||"") + "/20")).join(""));
}

function cfsTplFinancements(){
  return "<h3 style='margin:6px 0 4px;'>Financement / partenariat</h3>" +
    "<form id='cfsFiForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Partenaire / bailleur</label><input id='cfsFiNom' placeholder='Ex. Fondation XYZ'></div>" +
        "<div class='insc-field'><label>Type</label><select id='cfsFiType'><option>Public</option><option>Entreprise</option><option>Bailleur de fonds</option></select></div>" +
        "<div class='insc-field'><label>Montant (FCFA)</label><input type='number' id='cfsFiMontant' min='0' step='5000'></div>" +
        "<div class='insc-field'><label>Objet</label><input id='cfsFiObjet' placeholder='Ex. Bourse apprenants'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Financements (" + CFS.financements.length + ")</h3>" +
    (CFS.financements.length === 0 ? cfsEmpty(t("cfs_no_financements")) :
      CFS.financements.slice().reverse().map(f => cfsLine("<strong>" + f.nom + "</strong> · " + f.type, (Number(f.montant).toLocaleString("fr-FR")) + " FCFA — " + (f.objet||""))).join(""));
}

function cfsTplInsertion(){
  return "<h3 style='margin:6px 0 4px;'>Suivi & insertion des apprenants</h3>" +
    "<form id='cfsInForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Apprenant</label><input id='cfsInNom' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Emploi / statut</label><input id='cfsInEmploi' placeholder='Ex. Embauché CAMSUD'></div>" +
        "<div class='insc-field'><label>Délai d'insertion (mois)</label><input type='number' id='cfsInDelai' min='0' step='1'></div>" +
        "<div class='insc-field'><label>Enquête</label><select id='cfsInEnq'><option>6 mois</option><option>12 mois</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Insertions (" + CFS.insertion.length + ")</h3>" +
    (CFS.insertion.length === 0 ? cfsEmpty(t("cfs_no_insertion")) :
      CFS.insertion.slice().reverse().map(i => cfsLine("<strong>" + i.nom + "</strong> — " + i.emploi, "Délai " + (i.delai||"") + " mois · enquête " + i.enq)).join(""));
}

function wireCfsSubcontent(key){
  const form = (id) => document.getElementById(id);
  const val = (id) => (form(id).value||"").trim();

  if(form("cfsCatForm")) form("cfsCatForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsCatNom"), metier = val("cfsCatMetier");
    if(!nom || !metier){ showToast(t("cfs_toast_intitule_metier_required")); return; }
    CFS.formations.push({id:"FO"+(cfsId.f++), nom, metier, duree:val("cfsCatDuree"), type:val("cfsCatType")});
    cfsRender(key); showToast(t("cfs_toast_formation_ajoutee"));
  };
  if(form("cfsInsForm")) form("cfsInsForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsInsNom"), formation = val("cfsInsForma");
    if(!nom || !formation){ showToast(t("cfs_toast_apprenant_formation_required")); return; }
    CFS.inscriptions.push({id:"IN"+(cfsId.i++), nom, formation, session:val("cfsInsSession"), statut:val("cfsInsStat")});
    cfsRender(key); showToast(t("cfs_toast_inscription_enregistree"));
  };
  if(form("cfsFoForm")) form("cfsFoForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsFoNom"); if(!nom){ showToast(t("cfs_toast_nom_required")); return; }
    CFS.formateurs.push({id:"FO"+(cfsId.fo++), nom, spec:val("cfsFoSpec"), disp:val("cfsFoDisp"), eval:val("cfsFoEval")});
    cfsRender(key); showToast(t("cfs_toast_formateur_ajoute"));
  };
  if(form("cfsCeForm")) form("cfsCeForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsCeNom"), formation = val("cfsCeForma");
    if(!nom || !formation){ showToast(t("cfs_toast_apprenant_formation_required")); return; }
    CFS.certifs.push({id:"CE"+(cfsId.ce++), nom, formation, type:val("cfsCeType"), date:val("cfsCeDate")});
    cfsRender(key); showToast(t("cfs_toast_certification_delivree"));
  };
  if(form("cfsStForm")) form("cfsStForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsStNom"), ent = val("cfsStEnt");
    if(!nom || !ent){ showToast(t("cfs_toast_apprenant_formation_required")); return; }
    CFS.stages.push({id:"ST"+(cfsId.s++), nom, ent, mode:val("cfsStMode"), tuteur:val("cfsStTut")});
    cfsRender(key); showToast(t("cfs_toast_convention_enregistree"));
  };
  if(form("cfsEvForm")) form("cfsEvForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsEvNom"), comp = val("cfsEvComp");
    if(!nom || !comp){ showToast(t("cfs_toast_apprenant_formation_required")); return; }
    CFS.evals.push({id:"EV"+(cfsId.e++), nom, comp, ref:val("cfsEvRef"), note:val("cfsEvNote")});
    cfsRender(key); showToast(t("cfs_toast_evaluation_enregistree"));
  };
  if(form("cfsFiForm")) form("cfsFiForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsFiNom"); if(!nom){ showToast(t("cfs_toast_partenaire_required")); return; }
    CFS.financements.push({id:"FI"+(cfsId.fi++), nom, type:val("cfsFiType"), montant:val("cfsFiMontant"), objet:val("cfsFiObjet")});
    cfsRender(key); showToast(t("cfs_toast_financement_enregistre"));
  };
  if(form("cfsInForm")) form("cfsInForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("cfsInNom"), emploi = val("cfsInEmploi");
    if(!nom || !emploi){ showToast(t("cfs_toast_emploi_required")); return; }
    CFS.insertion.push({id:"IN"+(cfsId.in++), nom, emploi, delai:val("cfsInDelai"), enq:val("cfsInEnq")});
    cfsRender(key); showToast(t("cfs_toast_insertion_enregistree"));
  };
}

function cfsRender(key){
  const t = CFS_SUBTABS.find(x => x[0] === key) || CFS_SUBTABS[0];
  key = t[0];
  const label = t[1];
  renderBreadcrumb(document.getElementById("crumbs-cfs-" + key), [
    {label:"Accueil", hash:"#/"},
    {label:"Supérieur", hash:"#/section/superieur"},
    {label:"Centre de formation spécialisée", hash:"#/section/superieur/cfs"},
    {label: label, hash:null}
  ]);
  renderLetterhead(document.getElementById("lh-cfs-" + key));
  const el = document.getElementById("content-cfs-" + key);
  let html = "";
  switch(key){
    case "catalogue": html = cfsTplCatalogue(); break;
    case "inscriptions": html = cfsTplInscriptions(); break;
    case "formateurs": html = cfsTplFormateurs(); break;
    case "certifications": html = cfsTplCertifications(); break;
    case "stages": html = cfsTplStages(); break;
    case "evaluation": html = cfsTplEvaluation(); break;
    case "financements": html = cfsTplFinancements(); break;
    case "insertion": html = cfsTplInsertion(); break;
  }
  el.innerHTML = html;
  wireCfsSubcontent(key);
  showScreen("screen-cfs-" + key);
}

function renderCfsCatalogue(){ cfsRender("catalogue"); }
function renderCfsInscriptions(){ cfsRender("inscriptions"); }
function renderCfsFormateurs(){ cfsRender("formateurs"); }
function renderCfsCertifications(){ cfsRender("certifications"); }
function renderCfsStages(){ cfsRender("stages"); }
function renderCfsEvaluation(){ cfsRender("evaluation"); }
function renderCfsFinancements(){ cfsRender("financements"); }
function renderCfsInsertion(){ cfsRender("insertion"); }
