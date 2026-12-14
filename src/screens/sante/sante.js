/* ============================================================================
   GESCOLA · Santé scolaire : carnet médical et suivi mensuel
   ============================================================================ */

/* =======================================================================
   SANTÉ SCOLAIRE
   ======================================================================= */

// Dossiers médicaux : uniquement pour les élèves admis. Aucune donnée d'exemple.
const MEDICAL_RECORDS = {};
function getMedicalRecord(studentId){
  if(!MEDICAL_RECORDS[studentId]) MEDICAL_RECORDS[studentId] = {carnet:null, suivis:[]};
  return MEDICAL_RECORDS[studentId];
}

function etatChipClass(etat){
  if(etat === "Bon") return "bon";
  if(etat === "À surveiller") return "surveiller";
  return "preoccupant";
}

function renderCarnetSection(student, record){
  if(!record.carnet){
    return "<h3 style='margin:0 0 4px;'>Carnet médical</h3>" +
      "<p class='notes-teacher-tag'>" + t("sante_no_carnet") + "</p>" +
      "<form id='carnetForm' autocomplete='off'>" +
        "<fieldset class='insc-fieldset'><legend>Créer le carnet médical</legend>" +
          "<div class='insc-grid'>" +
            "<div class='insc-field'><label for='cGroupe'>Groupe sanguin</label>" +
              "<select id='cGroupe'><option value=''>— Choisir —</option>" +
              "<option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option><option>O+</option><option>O-</option><option>Inconnu</option></select></div>" +
            "<div class='insc-field'><label for='cMedecin'>Médecin traitant (facultatif)</label><input id='cMedecin'></div>" +
            "<div class='insc-field full'><label for='cAllergies'>Allergies connues</label><input id='cAllergies' placeholder='Ex. Arachides, pénicilline… ou « Aucune »'></div>" +
            "<div class='insc-field full'><label for='cAntecedents'>Antécédents médicaux</label><input id='cAntecedents' placeholder='Ex. Asthme, opérations… ou « Aucun »'></div>" +
            "<div class='insc-field full'><label for='cVaccins'>Vaccins reçus</label><input id='cVaccins' placeholder='Ex. BCG, DTC, Rougeole…'></div>" +
            "<div class='insc-field'><label for='cContactUrgence'>Contact d'urgence</label><input id='cContactUrgence' placeholder='Nom et téléphone'></div>" +
            "<div class='insc-field'><label for='cGestionnaire'>Créé par (gestionnaire infirmerie)</label><input id='cGestionnaire'></div>" +
          "</div>" +
        "</fieldset>" +
        "<div class='insc-actions'><button type='submit' class='btn primary'>Créer le carnet médical</button></div>" +
      "</form>";
  }
  const c = record.carnet;
  return "<h3 style='margin:0 0 4px;'>Carnet médical</h3>" +
    "<div class='sante-carnet-view'>" +
      "<div class='insc-sheet-row'><span>Groupe sanguin</span><span>" + c.groupe + "</span></div>" +
      "<div class='insc-sheet-row'><span>Allergies</span><span>" + c.allergies + "</span></div>" +
      "<div class='insc-sheet-row'><span>Antécédents médicaux</span><span>" + c.antecedents + "</span></div>" +
      "<div class='insc-sheet-row'><span>Vaccins reçus</span><span>" + c.vaccins + "</span></div>" +
      "<div class='insc-sheet-row'><span>Médecin traitant</span><span>" + (c.medecin || "—") + "</span></div>" +
      "<div class='insc-sheet-row'><span>Contact d'urgence</span><span>" + c.contactUrgence + "</span></div>" +
      "<div class='insc-sheet-row'><span>Créé par</span><span>" + c.gestionnaire + " le " + c.dateCreation + "</span></div>" +
    "</div>";
}

function renderSuiviSection(student, record){
  const rows = record.suivis.slice().reverse().map(s =>
    "<div class='sante-suivi-item'>" +
      "<div class='sante-suivi-meta'>Suivi de " + s.mois + " · consigné le " + s.date + " par " + s.gestionnaire + "</div>" +
      "<div>Poids : <strong>" + s.poids + " kg</strong> · Taille : <strong>" + s.taille + " cm</strong> · Température : <strong>" + s.temperature + " °C</strong></div>" +
      "<div style='margin-top:6px;'><span class='sante-etat-chip " + etatChipClass(s.etat) + "'>" + s.etat + "</span></div>" +
      (s.observations ? "<p style='margin:8px 0 0;font-size:13px;'>" + s.observations + "</p>" : "") +
    "</div>"
  ).join("");

  const defaultMonth = new Date().toISOString().slice(0,7);

  return "<h3 style='margin:26px 0 4px;'>Suivi médical mensuel</h3>" +
    "<p class='notes-teacher-tag'>Un suivi doit être consigné chaque fin de mois par le gestionnaire de l'infirmerie.</p>" +
    "<form id='suiviForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'><legend>Ajouter le suivi du mois</legend>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field'><label for='sMois'>Mois</label><input type='month' id='sMois' value='" + defaultMonth + "'></div>" +
          "<div class='insc-field'><label for='sPoids'>Poids (kg)</label><input type='number' id='sPoids' min='0' step='0.1'></div>" +
          "<div class='insc-field'><label for='sTaille'>Taille (cm)</label><input type='number' id='sTaille' min='0' step='0.5'></div>" +
          "<div class='insc-field'><label for='sTemperature'>Température (°C)</label><input type='number' id='sTemperature' min='30' max='43' step='0.1'></div>" +
          "<div class='insc-field'><label for='sEtat'>État de santé général</label><select id='sEtat'>" +
            "<option value=''>— Choisir —</option><option>Bon</option><option>À surveiller</option><option>Préoccupant</option></select></div>" +
          "<div class='insc-field'><label for='sGestionnaire'>Consigné par</label><input id='sGestionnaire'></div>" +
          "<div class='insc-field full'><label for='sObservations'>Observations</label><input id='sObservations' placeholder='Facultatif'></div>" +
        "</div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Enregistrer le suivi du mois</button></div>" +
    "</form>" +
    "<div style='margin-top:18px;'>" +
      (rows || "<p style='color:var(--ink-soft);font-size:13px;'>" + t("sante_no_monthly_followup") + "</p>") +
    "</div>";
}

function drawSanteContent(student){
  const contentEl = document.getElementById("santeContent");
  if(!student){
    contentEl.innerHTML = "<p class='regis-empty'>" + t("sante_no_admitted_students") + "</p>";
    return;
  }
  const record = getMedicalRecord(student.id);
  contentEl.innerHTML = renderCarnetSection(student, record) + renderSuiviSection(student, record);

  if(!record.carnet){
    document.getElementById("carnetForm").onsubmit = (e) => {
      e.preventDefault();
      const groupe = document.getElementById("cGroupe").value;
      const allergies = document.getElementById("cAllergies").value.trim();
      const antecedents = document.getElementById("cAntecedents").value.trim();
      const vaccins = document.getElementById("cVaccins").value.trim();
      const contactUrgence = document.getElementById("cContactUrgence").value.trim();
      const gestionnaire = document.getElementById("cGestionnaire").value.trim();
      if(!groupe || !allergies || !antecedents || !contactUrgence || !gestionnaire){
        showToast(t("sante_toast_required_fields"));
        return;
      }
      record.carnet = {
        groupe, allergies, antecedents, vaccins: vaccins || "—",
        medecin: document.getElementById("cMedecin").value.trim(),
        contactUrgence, gestionnaire,
        dateCreation: new Date().toLocaleDateString("fr-FR")
      };
      showToast(t("sante_toast_carnet_cree") + " " + student.nom + " " + student.prenom + ".");
      drawSanteContent(student);
    };
  }

  document.getElementById("suiviForm").onsubmit = (e) => {
    e.preventDefault();
    const mois = document.getElementById("sMois").value;
    const poids = document.getElementById("sPoids").value;
    const taille = document.getElementById("sTaille").value;
    const temperature = document.getElementById("sTemperature").value;
    const etat = document.getElementById("sEtat").value;
    const gestionnaire = document.getElementById("sGestionnaire").value.trim();
    const observations = document.getElementById("sObservations").value.trim();

    if(!mois || !poids || !taille || !temperature || !etat || !gestionnaire){
      showToast(t("sante_toast_suivi_complete"));
      return;
    }
    record.suivis.push({mois, poids, taille, temperature, etat, gestionnaire, observations, date:new Date().toLocaleDateString("fr-FR")});
    showToast(t("sante_toast_suivi_enregistre") + " " + mois + " " + t("sante_toast_suivi_enregistre_suffix"));
    drawSanteContent(student);
  };
}

function renderSante(){
  renderBreadcrumb(document.getElementById("breadcrumbSante"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_sante"), hash:null}
  ]);
  document.getElementById("backFromSante").onclick = () => goBack("#/section/primaire");

  const classeSel = document.getElementById("santeClasseSelect");
  const eleveSel = document.getElementById("santeEleveSelect");
  classeSel.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  function drawEleveOptions(classe){
    const roster = admittedStudentsInClasse(classe);
    if(roster.length === 0){
      eleveSel.innerHTML = "<option value=''>" + t("sante_no_admitted_students_option") + "</option>";
      drawSanteContent(null);
      return;
    }
    eleveSel.innerHTML = roster.map(s => "<option value='" + s.id + "'>" + s.nom + " " + s.prenom + "</option>").join("");
    drawSanteContent(roster.find(s => s.id === eleveSel.value) || roster[0]);
  }

  classeSel.onchange = () => drawEleveOptions(classeSel.value);
  eleveSel.onchange = () => {
    const roster = admittedStudentsInClasse(classeSel.value);
    drawSanteContent(roster.find(s => s.id === eleveSel.value));
  };

  drawEleveOptions(classeSel.value);

  showScreen("screen-sante");
}
