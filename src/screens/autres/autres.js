/* ============================================================================
   GESCOLA · Autres établissements (Supérieur) : 5 sous-modules
   ============================================================================ */

const AUTRES_SUBTABS = [
  ["ecoles","Écoles techniques & professionnelles"],
  ["instituts","Instituts spécialisés"],
  ["grandes-ecoles","Grandes écoles & concours"],
  ["formation-distance","Formation à distance & e-learning"],
  ["partenariats","Partenariats internationaux"]
];
let autresId = {ec:1, in:1, ge:1, fd:1, pa:1};
const AUTRES = {
  ecoles: [],
  instituts: [],
  "grandes-ecoles": [],
  "formation-distance": [],
  partenariats: []
};

function autresLine(c1, c2){
  return "<div class='ser-choice-line'><span>" + c1 + "</span><span>" + (c2||"") + "</span></div>";
}
function autresEmpty(txt){ return "<p class='regis-empty'>" + txt + "</p>"; }

/* =======================================================================
   AUTRES ÉTABLISSEMENTS (Supérieur) — un écran séparé par module
   ======================================================================= */

function autresTplEcoles(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter une école technique / professionnelle</h3>" +
    "<form id='autresEcForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom de l'établissement</label><input id='autresEcNom' placeholder='Ex. Lycée technique industriel'></div>" +
        "<div class='insc-field'><label>Ville / Région</label><input id='autresEcVille' placeholder='Ex. Douala, Littoral'></div>" +
        "<div class='insc-field'><label>Filière principale</label><input id='autresEcFil' placeholder='Ex. Bâtiment, Mécanique, Secrétariat'></div>" +
        "<div class='insc-field'><label>Type</label><select id='autresEcType'><option>École technique</option><option>Centre professionnel</option><option>Lycée professionnel</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter l'établissement</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Écoles techniques & professionnelles (" + AUTRES.ecoles.length + ")</h3>" +
    (AUTRES.ecoles.length === 0 ? autresEmpty(t("autres_no_ecoles")) :
      AUTRES.ecoles.slice().reverse().map(e => autresLine("<strong>" + e.nom + "</strong> · " + e.ville, e.filiere + " — " + e.type)).join(""));
}

function autresTplInstituts(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter un institut spécialisé</h3>" +
    "<form id='autresInForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom de l'institut</label><input id='autresInNom' placeholder='Ex. Institut supérieur de santé'></div>" +
        "<div class='insc-field'><label>Domaine</label><input id='autresInDom' placeholder='Ex. Santé, Informatique, Arts, Journalisme'></div>" +
        "<div class='insc-field'><label>Ville</label><input id='autresInVille' placeholder='Ex. Yaoundé'></div>" +
        "<div class='insc-field'><label>Type de cursus</label><select id='autresInType'><option>Cycle court</option><option>Diplômant</option><option>Certifiant</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter l'institut</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Instituts spécialisés (" + AUTRES.instituts.length + ")</h3>" +
    (AUTRES.instituts.length === 0 ? autresEmpty(t("autres_no_instituts")) :
      AUTRES.instituts.slice().reverse().map(i => autresLine("<strong>" + i.nom + "</strong> · " + i.domaine, i.ville + " — " + i.type)).join(""));
}

function autresTplGrandesEcoles(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter une grande école / concours</h3>" +
    "<form id='autresGeForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom de l'établissement</label><input id='autresGeNom' placeholder='Ex. École nationale d'administration'></div>" +
        "<div class='insc-field'><label>Concours / filière</label><input id='autresGeConc' placeholder='Ex. Concours ENS, filière A'></div>" +
        "<div class='insc-field'><label>Nombre de places</label><input id='autresGePlaces' type='number' placeholder='Ex. 120'></div>" +
        "<div class='insc-field'><label>Statut</label><select id='autresGeStat'><option>Ouvert</option><option>Clôturé</option><option>En attente</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Grandes écoles & concours (" + AUTRES["grandes-ecoles"].length + ")</h3>" +
    (AUTRES["grandes-ecoles"].length === 0 ? autresEmpty(t("autres_no_ecoles")) :
      AUTRES["grandes-ecoles"].slice().reverse().map(g => autresLine("<strong>" + g.nom + "</strong> · " + g.concours, g.places + " places — " + g.statut)).join(""));
}

function autresTplFormationDistance(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter une plateforme / cours en ligne</h3>" +
    "<form id='autresFdForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Nom de la plateforme</label><input id='autresFdNom' placeholder='Ex. Campus numérique francophone'></div>" +
        "<div class='insc-field'><label>Type</label><select id='autresFdType'><option>Plateforme LMS</option><option>Classe virtuelle</option><option>MOOC</option></select></div>" +
        "<div class='insc-field'><label>Nb d'inscrits</label><input id='autresFdInscrits' type='number' placeholder='Ex. 250'></div>" +
        "<div class='insc-field'><label>Mode</label><select id='autresFdMode'><option>Synchrone</option><option>Asynchrone</option><option>Hybride</option></select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter la plateforme</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Formation à distance & e-learning (" + AUTRES["formation-distance"].length + ")</h3>" +
    (AUTRES["formation-distance"].length === 0 ? autresEmpty(t("autres_no_plateformes")) :
      AUTRES["formation-distance"].slice().reverse().map(f => autresLine("<strong>" + f.nom + "</strong> · " + f.type, f.inscrits + " inscrits — " + f.mode)).join(""));
}

function autresTplPartenariats(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter un partenariat international</h3>" +
    "<form id='autresPaForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field'><label>Partenaire</label><input id='autresPaPart' placeholder='Ex. Université de Lyon'></div>" +
        "<div class='insc-field'><label>Pays</label><input id='autresPaPays' placeholder='Ex. France'></div>" +
        "<div class='insc-field'><label>Type d'accord</label><select id='autresPaType'><option>Échange étudiant</option><option>Double diplôme</option><option>Recherche</option><option>Mobilité</option></select></div>" +
        "<div class='insc-field'><label>Année</label><input id='autresPaAnnee' type='number' placeholder='Ex. 2026'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter le partenariat</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Partenariats internationaux (" + AUTRES.partenariats.length + ")</h3>" +
    (AUTRES.partenariats.length === 0 ? autresEmpty(t("autres_no_partenariats")) :
      AUTRES.partenariats.slice().reverse().map(p => autresLine("<strong>" + p.partenaire + "</strong> · " + p.pays, p.type + " — " + p.annee)).join(""));
}

function autresRender(key){
  const t = AUTRES_SUBTABS.find(x => x[0] === key) || AUTRES_SUBTABS[0];
  key = t[0];
  const label = t[1];
  renderBreadcrumb(document.getElementById("crumbs-autres-" + key), [
    {label:"Accueil", hash:"#/"},
    {label:"Supérieur", hash:"#/section/superieur"},
    {label:"Autres établissements", hash:"#/section/superieur/autres"},
    {label: label, hash:null}
  ]);
  renderLetterhead(document.getElementById("lh-autres-" + key));
  const el = document.getElementById("content-autres-" + key);
  let html = "";
  switch(key){
    case "ecoles": html = autresTplEcoles(); break;
    case "instituts": html = autresTplInstituts(); break;
    case "grandes-ecoles": html = autresTplGrandesEcoles(); break;
    case "formation-distance": html = autresTplFormationDistance(); break;
    case "partenariats": html = autresTplPartenariats(); break;
  }
  el.innerHTML = html;
  wireAutresSubcontent(key);
  showScreen("screen-autres-" + key);
}

function wireAutresSubcontent(key){
  const form = (id) => document.getElementById(id);
  const val = (id) => (form(id).value||"").trim();

  if(form("autresEcForm")) form("autresEcForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("autresEcNom"), ville = val("autresEcVille");
    if(!nom || !ville){ showToast(t("autres_toast_nom_ville_required")); return; }
    AUTRES.ecoles.push({id:"EC"+(autresId.ec++), nom, ville, filiere:val("autresEcFil"), type:val("autresEcType")});
    autresRender(key); showToast(t("autres_toast_ecole_ajoutee"));
  };
  if(form("autresInForm")) form("autresInForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("autresInNom"), domaine = val("autresInDom");
    if(!nom || !domaine){ showToast(t("autres_toast_nom_domaine_required")); return; }
    AUTRES.instituts.push({id:"IN"+(autresId.in++), nom, domaine, ville:val("autresInVille"), type:val("autresInType")});
    autresRender(key); showToast(t("autres_toast_institut_ajoute"));
  };
  if(form("autresGeForm")) form("autresGeForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("autresGeNom"), concours = val("autresGeConc");
    if(!nom || !concours){ showToast(t("autres_toast_nom_concours_required")); return; }
    AUTRES["grandes-ecoles"].push({id:"GE"+(autresId.ge++), nom, concours, places:val("autresGePlaces"), statut:val("autresGeStat")});
    autresRender(key); showToast(t("autres_toast_grande_ecole_ajoutee"));
  };
  if(form("autresFdForm")) form("autresFdForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = val("autresFdNom");
    if(!nom){ showToast(t("autres_toast_nom_required")); return; }
    AUTRES["formation-distance"].push({id:"FD"+(autresId.fd++), nom, type:val("autresFdType"), inscrits:val("autresFdInscrits"), mode:val("autresFdMode")});
    autresRender(key); showToast(t("autres_toast_plateforme_ajoutee"));
  };
  if(form("autresPaForm")) form("autresPaForm").onsubmit = (e) => {
    e.preventDefault();
    const partenaire = val("autresPaPart"), pays = val("autresPaPays");
    if(!partenaire || !pays){ showToast(t("autres_toast_partenaire_pays_required")); return; }
    AUTRES.partenariats.push({id:"PA"+(autresId.pa++), partenaire, pays, type:val("autresPaType"), annee:val("autresPaAnnee")});
    autresRender(key); showToast(t("autres_toast_partenariat_ajoute"));
  };
}

function renderAutresEcoles(){ autresRender("ecoles"); }
function renderAutresInstituts(){ autresRender("instituts"); }
function renderAutresGrandesEcoles(){ autresRender("grandes-ecoles"); }
function renderAutresFormationDistance(){ autresRender("formation-distance"); }
function renderAutresPartenariats(){ autresRender("partenariats"); }
