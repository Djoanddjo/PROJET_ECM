/* ============================================================================
   GESCOLA · Université (Supérieur) : 11 sous-modules
   ============================================================================ */

/* =======================================================================
   UNIVERSITÉ (Supérieur)
   Un écran unique, découpé en sous-onglets fonctionnels, un par module
   de l'espace « Université » (admissions LMD, facultés & filières,
   crédits ECTS, emplois du temps, notes, enseignants, bibliothèque,
   bourses, recherche, stages, vie de campus).
   ======================================================================= */
const UNI = {
  admissions: [],
  faculteCounter: 1, departementCounter: 1, filiereCounter: 1,
  faculte: [],
  cursus: [],
  emplois: [],
  notes: [],
  enseignants: [],
  fonds: [],
  bourses: [],
  labos: [],
  publications: [],
  stages: [],
  insertion: [],
  assos: [],
  logements: []
};
let uniId = {a:1, d:1, ue:1, e:1, n:1, ens:1, f:1, b:1, l:1, p:1, s:1, i:1, as:1, lo:1};

const UNI_SUBTABS = [
  ["admissions","Admissions & inscriptions LMD"],
  ["facultes","Facultés, départements & filières"],
  ["ects","Crédits ECTS & cursus"],
  ["emplois","Emplois du temps & amphis"],
  ["notes","Notes & délibérations"],
  ["enseignants","Corps enseignant-chercheur"],
  ["biblio","Bibliothèque universitaire"],
  ["bourses","Bourses & aides financières"],
  ["recherche","Recherche & publications"],
  ["stages","Stages & insertion"],
  ["campus","Vie associative & campus"]
];
let uniSubview = "admissions";

const UNI_NIVEAUX = ["Licence 1","Licence 2","Licence 3","Master 1","Master 2","Doctorat"];


/* =======================================================================
   UNIVERSITE (Superieur) — un ecran separe par module
   Chaque module de l espace « Universite » ouvre sa propre section
   (screen-uni-<key>) avec son formulaire et sa liste, alimentes par
   le meme etat UNI.
   ======================================================================= */
function uniRender(key){
  const t = UNI_SUBTABS.find(x => x[0] === key) || UNI_SUBTABS[0];
  key = t[0];
  const label = t[1];
  renderBreadcrumb(document.getElementById("crumbs-uni-" + key), [
    {label:"Accueil", hash:"#/"},
    {label:"Superieur", hash:"#/section/superieur"},
    {label:"Universite", hash:"#/section/superieur/universite"},
    {label: label, hash:null}
  ]);
  renderLetterhead(document.getElementById("lh-uni-" + key));
  const el = document.getElementById("content-uni-" + key);
  let html = "";
  switch(key){
    case "admissions": html = uniTplAdmissions(); break;
    case "facultes": html = uniTplFacultes(); break;
    case "ects": html = uniTplEcts(); break;
    case "emplois": html = uniTplEmplois(); break;
    case "notes": html = uniTplNotes(); break;
    case "enseignants": html = uniTplEnseignants(); break;
    case "biblio": html = uniTplBiblio(); break;
    case "bourses": html = uniTplBourses(); break;
    case "recherche": html = uniTplRecherche(); break;
    case "stages": html = uniTplStages(); break;
    case "campus": html = uniTplCampus(); break;
  }
  el.innerHTML = html;
  wireUniSubcontent(key);
  showScreen("screen-uni-" + key);
}

function renderUniAdmissions(){ uniRender("admissions"); }
function renderUniFacultes(){ uniRender("facultes"); }
function renderUniEcts(){ uniRender("ects"); }
function renderUniEmplois(){ uniRender("emplois"); }
function renderUniNotes(){ uniRender("notes"); }
function renderUniEnseignants(){ uniRender("enseignants"); }
function renderUniBiblio(){ renderBiblio("superieur", "Université", "#/section/superieur/universite", "Supérieur · Université · Module 07"); }
function renderUniBourses(){ uniRender("bourses"); }
function renderUniRecherche(){ uniRender("recherche"); }
function renderUniStages(){ uniRender("stages"); }
function renderUniCampus(){ uniRender("campus"); }


function uniLine(c1, c2){
  return "<div class='ser-choice-line'><span>" + c1 + "</span><span>" + (c2||"") + "</span></div>";
}
function uniEmpty(txt){ return "<p class='regis-empty'>" + txt + "</p>"; }

function uniTplAdmissions(){
  return "<h3 style='margin:6px 0 4px;'>" + t("uni_enregistrer_admission") + "</h3>" +
    "<form id='uniAdmForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'><legend>Dossier de candidature</legend>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field'><label>Nom</label><input id='uniAdmNom' placeholder='Ex. Mbarga'></div>" +
          "<div class='insc-field'><label>Prénom(s)</label><input id='uniAdmPrenom' placeholder='Ex. Jean'></div>" +
          "<div class='insc-field'><label>Filière visée</label><input id='uniAdmFiliere' placeholder='Ex. Informatique'></div>" +
          "<div class='insc-field'><label>Niveau LMD</label><select id='uniAdmNiveau'>" + UNI_NIVEAUX.map(n=>"<option>"+n+"</option>").join("") + "</select></div>" +
          "<div class='insc-field'><label>Statut</label><select id='uniAdmStatut'><option>En attente</option><option>Admis</option><option>Inscrit(e)</option><option>Refusé(e)</option></select></div>" +
        "</div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer le dossier</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Dossiers enregistrés (" + UNI.admissions.length + ")</h3>" +
    (UNI.admissions.length === 0 ? uniEmpty(t("uni_no_admissions")) :
      UNI.admissions.slice().reverse().map(a => uniLine("<strong>" + a.nom + " " + a.prenom + "</strong> · " + a.filiere, a.niveau + " — " + a.statut)).join(""));
}

function uniTplFacultes(){
  let h = "<h3 style='margin:6px 0 4px;'>Ajouter une faculté</h3>" +
    "<form id='uniFacForm' autocomplete='off'>" +
      "<div class='insc-grid'><div class='insc-field full'><label>Nom de la faculté</label><input id='uniFacNom' placeholder='Ex. Faculté des Sciences'></div></div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter la faculté</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Ajouter un département / filière</h3>" +
    "<form id='uniDepForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Faculté</label><select id='uniDepFac'>" + UNI.faculte.map(f=>"<option value='"+f.id+"'>"+f.nom+"</option>").join("") + "</select></div>" +
        "<div class='insc-field'><label>Département</label><input id='uniDepNom' placeholder='Ex. Département Informatique'></div>" +
        "<div class='insc-field'><label>Filière (parcours)</label><input id='uniDepFil' placeholder='Ex. Génie logiciel'></div>" +
        "<div class='insc-field'><label>Niveau</label><select id='uniDepNiv'>" + UNI_NIVEAUX.map(n=>"<option>"+n+"</option>").join("") + "</select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter le département / filière</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Organisation (" + UNI.faculte.length + " faculté(s))</h3>";
  h += UNI.faculte.length === 0 ? uniEmpty(t("uni_no_facultes")) :
    "<div class='ser-grid'>" + UNI.faculte.map(f => {
      const deps = f.departements.length ? f.departements.map(d =>
        "<div class='ser-classe'><strong>" + d.nom + "</strong>" +
        (d.filieres.length ? "<div class='ser-opts'>" + d.filieres.map(fl=>"<span class='ser-opt-chip'>"+fl.nom+" · "+fl.niveau+"</span>").join("") + "</div>" : "<span class='ser-opt-chip empty'>Aucune filière</span>")
      ).join("") : "<span class='ser-opt-chip empty'>" + t("cfs_aucun_departement") + "</span>";
      return "<div class='ser-card'><h4>" + f.nom + "</h4><div class='ser-meta'>" + f.departements.length + " département(s)</div>" + deps + "</div>";
    }).join("") + "</div>";
  return h;
}

function uniTplEcts(){
  const totalCredits = UNI.cursus.filter(c=>c.valide).reduce((a,c)=>a+c.credits,0);
  let h = "<div class='stats' style='margin-bottom:18px;'><div class='stat'><span class='val'>" + UNI.cursus.filter(c=>c.valide).length + "</span><span class='lbl'>UE validées</span></div>" +
    "<div class='stat'><span class='val'>" + totalCredits + "</span><span class='lbl'>Crédits capitalisés</span></div></div>" +
    "<h3 style='margin:6px 0 4px;'>Suivi de progression d'un étudiant</h3>" +
    "<form id='uniEctsForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom de l'étudiant</label><input id='uniEctsEtu' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Unité d'enseignement (UE)</label><input id='uniEctsUe' placeholder='Ex. Algorithmique'></div>" +
        "<div class='insc-field'><label>Crédits</label><input type='number' id='uniEctsCredit' min='1' step='1' value='6'></div>" +
        "<div class='insc-field'><label>Statut</label><select id='uniEctsStat'><option value='1'>Validée</option><option value='0'>En cours</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer l'UE</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Cursus suivis</h3>";
  h += UNI.cursus.length === 0 ? uniEmpty(t("uni_no_ue")) :
    UNI.cursus.slice().reverse().map(c => uniLine("<strong>" + c.etudiant + "</strong> — " + c.ue + " (" + c.credits + " crédits)", c.valide ? "✓ Validée" : "En cours")).join("");
  return h;
}

function uniTplEmplois(){
  return "<h3 style='margin:6px 0 4px;'>Réserver un amphithéâtre / salle</h3>" +
    "<form id='uniEmpForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Jour</label><input type='date' id='uniEmpJour'></div>" +
        "<div class='insc-field'><label>Créneau</label><input id='uniEmpCreneau' placeholder='Ex. 08h00–10h00'></div>" +
        "<div class='insc-field'><label>Salle / amphithéâtre</label><input id='uniEmpSalle' placeholder='Ex. Amphie A'></div>" +
        "<div class='insc-field'><label>Matière / enseignement</label><input id='uniEmpMat' placeholder='Ex. Probabilités'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Réserver</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Réservations (" + UNI.emplois.length + ")</h3>" +
    (UNI.emplois.length === 0 ? uniEmpty(t("uni_no_reservation")) :
      UNI.emplois.slice().reverse().map(e => uniLine(e.jour + " · " + e.creneau + " — " + e.salle, e.mat)).join(""));
}

function uniTplNotes(){
  let h = "<h3 style='margin:6px 0 4px;'>Saisir une note / délibération</h3>" +
    "<form id='uniNoteForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Étudiant</label><input id='uniNoteEtu' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Semestre</label><select id='uniNoteSem'><option>S1</option><option>S2</option><option>S3</option><option>S4</option><option>S5</option><option>S6</option></select></div>" +
        "<div class='insc-field'><label>Matière</label><input id='uniNoteMat' placeholder='Ex. Analyse'></div>" +
        "<div class='insc-field'><label>Note /20</label><input type='number' id='uniNoteVal' min='0' max='20' step='0.5'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer la note</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Délibérations (" + UNI.notes.length + ")</h3>";
  h += UNI.notes.length === 0 ? uniEmpty(t("uni_no_notes")) :
    UNI.notes.slice().reverse().map(n => uniLine("<strong>" + n.etudiant + "</strong> — " + n.matiere + " (" + n.semestre + ")", "Note : " + n.note + "/20")).join("");
  return h;
}

function uniTplEnseignants(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter un enseignant-chercheur</h3>" +
    "<form id='uniEnsForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom &amp; prénom</label><input id='uniEnsNom' placeholder='Ex. Pr. Biya'></div>" +
        "<div class='insc-field'><label>Grade</label><input id='uniEnsGrade' placeholder='Ex. Maître de conférences'></div>" +
        "<div class='insc-field'><label>Charge (h/an)</label><input type='number' id='uniEnsCharge' min='0' step='10'></div>" +
        "<div class='insc-field'><label>Encadrement de thèse</label><input id='uniEnsThese' placeholder='Ex. 2 doctorants'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Corps enseignant (" + UNI.enseignants.length + ")</h3>" +
    (UNI.enseignants.length === 0 ? uniEmpty(t("uni_no_enseignants")) :
      UNI.enseignants.slice().reverse().map(e => uniLine("<strong>" + e.nom + "</strong> · " + e.grade, (e.charge?e.charge+" h/an · ":"") + (e.these||""))).join(""));
}

function uniTplBiblio(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter une ressource au fonds</h3>" +
    "<form id='uniBibForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field full'><label>Titre</label><input id='uniBibTitre' placeholder='Ex. Traité d'analyse mathématique'></div>" +
        "<div class='insc-field'><label>Type</label><select id='uniBibType'><option>Ouvrage</option><option>Revue</option><option>Ressource numérique</option><option>Thèse</option></select></div>" +
        "<div class='insc-field'><label>Cote</label><input id='uniBibCote' placeholder='Ex. 510 TRA'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter au fonds</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Fonds documentaire (" + UNI.fonds.length + ")</h3>" +
    (UNI.fonds.length === 0 ? uniEmpty(t("uni_no_ressources")) :
      UNI.fonds.slice().reverse().map(f => uniLine("<strong>" + f.titre + "</strong>", f.type + (f.cote? " · "+f.cote : ""))).join(""));
}

function uniTplBourses(){
  const total = UNI.bourses.reduce((a,b)=>a+(parseFloat(b.montant)||0),0);
  let h = "<div class='stats' style='margin-bottom:18px;'><div class='stat'><span class='val'>" + UNI.bourses.length + "</span><span class='lbl'>Bourses attribuées</span></div>" +
    "<div class='stat'><span class='val'>" + total.toLocaleString("fr-FR") + "</span><span class='lbl'>FCFA cumulés</span></div></div>" +
    "<h3 style='margin:6px 0 4px;'>Attribuer une bourse / aide</h3>" +
    "<form id='uniBourseForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Étudiant</label><input id='uniBourseEtu' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Type</label><select id='uniBourseType'><option>Bourse d'État</option><option>Prêt étudiant</option><option>Exonération</option></select></div>" +
        "<div class='insc-field'><label>Montant (FCFA)</label><input type='number' id='uniBourseMontant' min='0' step='5000'></div>" +
        "<div class='insc-field'><label>Statut</label><select id='uniBourseStat'><option>Attribuée</option><option>En instruction</option><option>Refusée</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Aides enregistrées</h3>";
  h += UNI.bourses.length === 0 ? uniEmpty(t("uni_no_aide")) :
    UNI.bourses.slice().reverse().map(b => uniLine("<strong>" + b.etudiant + "</strong> — " + b.type, (Number(b.montant).toLocaleString("fr-FR")) + " FCFA · " + b.statut)).join("");
  return h;
}

function uniTplRecherche(){
  let h = "<h3 style='margin:6px 0 4px;'>Laboratoire / projet de recherche</h3>" +
    "<form id='uniLaboForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom du laboratoire</label><input id='uniLaboNom' placeholder='Ex. LARIT'></div>" +
        "<div class='insc-field'><label>Projet</label><input id='uniLaboProjet' placeholder='Ex. IA pour la santé'></div>" +
        "<div class='insc-field full'><label>Financement</label><input id='uniLaboFin' placeholder='Ex. Fondation, ministère…'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter le laboratoire</button></div>" +
    "</form>" +
    "<h3 style='margin:24px 0 12px;'>Publication scientifique</h3>" +
    "<form id='uniPubForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field full'><label>Titre</label><input id='uniPubTitre' placeholder='Ex. Modèles prédictifs du paludisme'></div>" +
        "<div class='insc-field'><label>Auteur(s)</label><input id='uniPubAuteur' placeholder='Ex. Mbarga J., Biya P.'></div>" +
        "<div class='insc-field'><label>Année</label><input type='number' id='uniPubAnnee' min='1990' max='2100' value='2026'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter la publication</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Laboratoires (" + UNI.labos.length + ")</h3>" +
    (UNI.labos.length === 0 ? uniEmpty(t("uni_no_labo")) : UNI.labos.slice().reverse().map(l => uniLine("<strong>" + l.nom + "</strong> — " + l.projet, l.financement)).join("")) +
    "<h3 style='margin:30px 0 12px;'>Publications (" + UNI.publications.length + ")</h3>" +
    (UNI.publications.length === 0 ? uniEmpty(t("uni_no_publication")) : UNI.publications.slice().reverse().map(p => uniLine("<strong>" + p.titre + "</strong>", p.auteur + " · " + p.annee)).join(""));
  return h;
}

function uniTplStages(){
  let h = "<h3 style='margin:6px 0 4px;'>Convention de stage</h3>" +
    "<form id='uniStageForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Étudiant</label><input id='uniStageEtu' placeholder='Ex. Jean Mbarga'></div>" +
        "<div class='insc-field'><label>Entreprise</label><input id='uniStageEnt' placeholder='Ex. MTN'></div>" +
        "<div class='insc-field'><label>Tuteur</label><input id='uniStageTut' placeholder='Ex. M. Ngo'></div>" +
        "<div class='insc-field'><label>Statut</label><select id='uniStageStat'><option>En cours</option><option>Validé</option><option>Terminé</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer la convention</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Stages (" + UNI.stages.length + ")</h3>" +
    (UNI.stages.length === 0 ? uniEmpty(t("uni_no_stages")) : UNI.stages.slice().reverse().map(s => uniLine("<strong>" + s.etudiant + "</strong> — " + s.entreprise, (s.tuteur? "Tuteur : "+s.tuteur+" · ":"") + s.statut)).join(""));
  h += "<h3 style='margin:30px 0 12px;'>Insertion professionnelle (promotions)</h3>" +
    "<form id='uniInserForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Promotion</label><input id='uniInserPromo' placeholder='Ex. 2025'></div>" +
        "<div class='insc-field'><label>Taux d'insertion (%)</label><input type='number' id='uniInserTaux' min='0' max='100'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer</button></div>" +
    "</form>" +
    (UNI.insertion.length === 0 ? uniEmpty(t("uni_no_insertion")) : UNI.insertion.slice().reverse().map(i => uniLine("Promotion " + i.promotion, "Taux d'insertion : " + i.taux + "%")).join(""));
  return h;
}

function uniTplCampus(){
  let h = "<h3 style='margin:6px 0 4px;'>Association étudiante</h3>" +
    "<form id='uniAssoForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field full'><label>Nom de l'association</label><input id='uniAssoNom' placeholder='Ex. AEI — Association des étudiants en informatique'></div>" +
        "<div class='insc-field'><label>Type</label><select id='uniAssoType'><option>Culturelle</option><option>Sportive</option><option>Scientifique</option><option>Humanitaire</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter l'association</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Résidence / logement universitaire</h3>" +
    "<form id='uniLogForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Résidence</label><input id='uniLogNom' placeholder='Ex. Résidence A'></div>" +
        "<div class='insc-field'><label>Places totales</label><input type='number' id='uniLogPlaces' min='0' step='1'></div>" +
        "<div class='insc-field'><label>Places occupées</label><input type='number' id='uniLogOcc' min='0' step='1'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Associations (" + UNI.assos.length + ")</h3>" +
    (UNI.assos.length === 0 ? uniEmpty(t("uni_no_associations")) : UNI.assos.slice().reverse().map(a => uniLine("<strong>" + a.nom + "</strong>", a.type)).join("")) +
    "<h3 style='margin:30px 0 12px;'>Logements (" + UNI.logements.length + ")</h3>" +
    (UNI.logements.length === 0 ? uniEmpty(t("uni_no_residences")) : UNI.logements.slice().reverse().map(l => uniLine("<strong>" + l.residence + "</strong>", l.occupees + " / " + l.places + " places occupées")).join(""));
  return h;
}

function wireUniSubcontent(key){
  const form = (id) => document.getElementById(id);
  const val = (id) => (form(id).value||"").trim();

  if(form("uniAdmForm")) form("uniAdmForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("uniAdmNom"), prenom = val("uniAdmPrenom"), fil = val("uniAdmFiliere");
    if(!nom || !prenom || !fil){ showToast(t("universite_toast_nom_prenom_fil_required")); return; }
    UNI.admissions.push({id:"ADM"+(uniId.a++), nom, prenom, filiere:fil, niveau:val("uniAdmNiveau"), statut:val("uniAdmStatut")});
    uniRender(key); showToast(t("universite_toast_dossier_enregistre"));
  };

  if(form("uniFacForm")) form("uniFacForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("uniFacNom"); if(!nom){ showToast(t("universite_toast_nom_required")); return; }
    UNI.faculte.push({id:"FAC"+(uniId.d++), nom, departements:[]});
    uniRender(key); showToast(t("universite_toast_faculte_ajoutee"));
  };
  if(form("uniDepForm")) form("uniDepForm").onsubmit = (e) => {
    e.preventDefault();
    const fid = val("uniDepFac"); const fnom = val("uniDepNom"); const fl = val("uniDepFil"); const niv = val("uniDepNiv");
    const fac = UNI.faculte.find(f=>f.id===fid); if(!fac || !fnom){ showToast(t("universite_toast_faculte_dept_required")); return; }
    let dep = fac.departements.find(d=>d.nom===fnom);
    if(!dep){ dep = {id:"DEP"+(uniId.d++), nom:fnom, filieres:[]}; fac.departements.push(dep); }
    if(fl) dep.filieres.push({id:"FIL"+(uniId.f++), nom:fl, niveau:niv});
    uniRender(key); showToast(t("universite_toast_dept_enregistre"));
  };

  if(form("uniEctsForm")) form("uniEctsForm").onsubmit = (e) => {
    e.preventDefault();
    const etu = val("uniEctsEtu"), ue = val("uniEctsUe"), cr = parseInt(val("uniEctsCredit"),10);
    if(!etu || !ue || !cr){ showToast(t("universite_toast_ue_required")); return; }
    UNI.cursus.push({id:"UE"+(uniId.ue++), etudiant:etu, ue, credits:cr, valide: val("uniEctsStat")==="1"});
    uniRender(key); showToast(t("universite_toast_ue_enregistree"));
  };

  if(form("uniEmpForm")) form("uniEmpForm").onsubmit = (e) => {
    e.preventDefault();
    const jour = val("uniEmpJour"), cre = val("uniEmpCreneau"), salle = val("uniEmpSalle"), mat = val("uniEmpMat");
    if(!jour || !salle){ showToast(t("universite_toast_jour_salle_required")); return; }
    UNI.emplois.push({id:"EMP"+(uniId.e++), jour, creneau:cre, salle, matiere:mat});
    uniRender(key); showToast(t("universite_toast_reservation_enregistree"));
  };

  if(form("uniNoteForm")) form("uniNoteForm").onsubmit = (e) => {
    e.preventDefault();
    const etu = val("uniNoteEtu"), sem = val("uniNoteSem"), mat = val("uniNoteMat"), n = val("uniNoteVal");
    if(!etu || !mat || n===""){ showToast(t("universite_toast_note_required")); return; }
    UNI.notes.push({id:"N"+(uniId.n++), etudiant:etu, semestre:sem, matiere:mat, note:n});
    uniRender(key); showToast(t("universite_toast_note_enregistree"));
  };

  if(form("uniEnsForm")) form("uniEnsForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("uniEnsNom"), grade = val("uniEnsGrade");
    if(!nom){ showToast(t("universite_toast_nom_required")); return; }
    UNI.enseignants.push({id:"ENS"+(uniId.ens++), nom, grade, charge:val("uniEnsCharge"), these:val("uniEnsThese")});
    uniRender(key); showToast(t("universite_toast_enseignant_ajoute"));
  };

  if(form("uniBibForm")) form("uniBibForm").onsubmit = (e) => {
    e.preventDefault();
    const titre = val("uniBibTitre"); if(!titre){ showToast(t("universite_toast_titre_required")); return; }
    UNI.fonds.push({id:"BIB"+(uniId.f++), titre, type:val("uniBibType"), cote:val("uniBibCote")});
    uniRender(key); showToast(t("universite_toast_ressource_ajoutee"));
  };

  if(form("uniBourseForm")) form("uniBourseForm").onsubmit = (e) => {
    e.preventDefault();
    const etu = val("uniBourseEtu"), montant = val("uniBourseMontant");
    if(!etu){ showToast(t("universite_toast_etu_required")); return; }
    UNI.bourses.push({id:"BOU"+(uniId.b++), etudiant:etu, type:val("uniBourseType"), montant, statut:val("uniBourseStat")});
    uniRender(key); showToast(t("universite_toast_aide_enregistree"));
  };

  if(form("uniLaboForm")) form("uniLaboForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("uniLaboNom"), projet = val("uniLaboProjet");
    if(!nom){ showToast(t("universite_toast_labo_nom_required")); return; }
    UNI.labos.push({id:"LAB"+(uniId.l++), nom, projet, financement:val("uniLaboFin")});
    uniRender(key); showToast(t("universite_toast_labo_ajoute"));
  };
  if(form("uniPubForm")) form("uniPubForm").onsubmit = (e) => {
    e.preventDefault();
    const titre = val("uniPubTitre"), auteur = val("uniPubAuteur");
    if(!titre){ showToast(t("universite_toast_titre_required")); return; }
    UNI.publications.push({id:"PUB"+(uniId.p++), titre, auteur, annee:val("uniPubAnnee")});
    uniRender(key); showToast(t("universite_toast_publication_enregistree"));
  };

  if(form("uniStageForm")) form("uniStageForm").onsubmit = (e) => {
    e.preventDefault();
    const etu = val("uniStageEtu"), ent = val("uniStageEnt");
    if(!etu || !ent){ showToast(t("universite_toast_stage_required")); return; }
    UNI.stages.push({id:"STG"+(uniId.s++), etudiant:etu, entreprise:ent, tuteur:val("uniStageTut"), statut:val("uniStageStat")});
    uniRender(key); showToast(t("universite_toast_convention_enregistree"));
  };
  if(form("uniInserForm")) form("uniInserForm").onsubmit = (e) => {
    e.preventDefault();
    const promo = val("uniInserPromo"), taux = val("uniInserTaux");
    if(!promo){ showToast(t("universite_toast_promo_required")); return; }
    UNI.insertion.push({id:"INS"+(uniId.i++), promotion:promo, taux});
    uniRender(key); showToast(t("universite_toast_insertion_enregistree"));
  };

  if(form("uniAssoForm")) form("uniAssoForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("uniAssoNom"); if(!nom){ showToast(t("universite_toast_asso_nom_required")); return; }
    UNI.assos.push({id:"AS"+(uniId.as++), nom, type:val("uniAssoType")});
    uniRender(key); showToast(t("universite_toast_asso_ajoutee"));
  };
  if(form("uniLogForm")) form("uniLogForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("uniLogNom");
    if(!nom){ showToast(t("universite_toast_residence_required")); return; }
    UNI.logements.push({id:"LOG"+(uniId.lo++), residence:nom, places:val("uniLogPlaces"), occupees:val("uniLogOcc")});
    uniRender(key); showToast(t("universite_toast_residence_enregistree"));
  };
}
