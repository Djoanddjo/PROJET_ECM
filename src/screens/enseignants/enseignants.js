/* ============================================================================
   GESCOLA · Gestion des enseignants (Secondaire)
   ============================================================================ */

/* =======================================================================
   GESTION DES ENSEIGNANTS (Secondaire)
   - Le système affecte une matière à un enseignant (un enseignant peut
     enseigner plusieurs matières).
   - Le système définit l'emploi du temps de l'enseignant et le lui fournit
     dans sa page (plateforme).
   - La direction peut changer l'enseignant d'une matière et l'affecter à
     une autre matière.
   - L'enseignant publie une évaluation en ligne (durée qu'il détermine) ;
     l'évaluation (examen) est enregistrée automatiquement et alimente son
     rapport annuel.
   ======================================================================= */

// Liste des matières : vide au démarrage. La direction les saisit librement
// lors de la configuration (aucune matière pré-définie).
const MATIERES = [];
const CLASSES_SECONDAIRE = ["6e","5e","4e","3e","2nde","1re","Terminale"];
const JOURS_SEMAINE = ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];

// Enseignants : alimentée manuellement (aucune donnée d'exemple au démarrage).
const TEACHERS = [];
let teacherIdCounter = 1;

function teacherById(id){ return TEACHERS.find(t => t.id === id); }

// Enseignant actuellement affecté à une matière (une matière = un enseignant).
function enseignantDeMatiere(matiere){
  return TEACHERS.find(t => t.matieres.includes(matiere)) || null;
}

// Change l'enseignant d'une matière : on retire la matière de tous les
// enseignants, puis on l'ajoute à celui choisi (ou aucun).
function setEnseignantDeMatiere(matiere, teacherId){
  TEACHERS.forEach(t => {
    t.matieres = t.matieres.filter(m => m !== matiere);
  });
  if(teacherId){
    const t = teacherById(teacherId);
    if(t && !t.matieres.includes(matiere)) t.matieres.push(matiere);
  }
}

const ENS_SUBTABS = [
  ["direction","Direction — affectations & emplois du temps"],
  ["plateforme","Plateforme enseignant — évaluations"]
];
let ensSubview = "direction";
let ensPlatformTeacherId = null;

function renderEnseignants(){
  renderBreadcrumb(document.getElementById("breadcrumbEnseignants"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("secondaire_label"), hash:"#/section/secondaire"},
    {label:t("crumb_enseignants"), hash:null}
  ]);
  document.getElementById("backFromEnseignants").onclick = () => goBack("#/section/secondaire");

  // sélection par défaut de l'enseignant de la plateforme
  if(!ensPlatformTeacherId && TEACHERS.length) ensPlatformTeacherId = TEACHERS[0].id;

  renderEnsSubnav();
  renderEnsSubcontent();

  showScreen("screen-enseignants");
}

function renderEnsSubnav(){
  document.getElementById("ensSubnav").innerHTML = ENS_SUBTABS.map(([key,label]) =>
    "<button class='" + (ensSubview===key?"active":"") + "' data-tab='" + key + "'>" + label + "</button>"
  ).join("");
  document.querySelectorAll("#ensSubnav button").forEach(btn => {
    btn.onclick = () => { ensSubview = btn.getAttribute("data-tab"); renderEnsSubcontent(); };
  });
}

function renderEnsSubcontent(){
  const el = document.getElementById("ensSubcontent");
  if(ensSubview === "direction") el.innerHTML = ensTplDirection();
  else el.innerHTML = ensTplPlateforme();
  wireEnsSubcontent();
}

/* ---------- Direction : affectations + emplois du temps ---------- */
function ensTplDirection(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter un enseignant</h3>" +
    "<form id='ensAddForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'><legend>Nouvel enseignant</legend>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field full'><label>Nom &amp; prénom de l'enseignant</label><input id='ensNewNom' placeholder='Ex. M. Élodie Ngoa'></div>" +
        "</div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter l'enseignant</button></div>" +
    "</form>" +

    "<h3 style='margin:28px 0 4px;'>Matières et enseignants assignés</h3>" +
    "<p class='notes-teacher-tag'>La direction saisit librement les matières lors de la configuration, puis attribue chacune à un enseignant. Un enseignant peut enseigner plusieurs matières — pour changer l'enseignant d'une matière (et l'affecter à une autre), utilisez le sélecteur ci-dessous.</p>" +
    "<form id='ensAddMatiereForm' autocomplete='off'>" +
      "<div class='insc-grid'>" +
        "<div class='insc-field full'><label>Ajouter une matière (saisie libre)</label><input id='ensNewMatiere' placeholder='Ex. Mathématiques, Physique-Chimie, EPS…'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>＋ Ajouter la matière</button></div>" +
    "</form>" +
    "<div id='ensMatieresGrid'>" + (MATIERES.length
      ? MATIERES.map(m => {
          const t = enseignantDeMatiere(m);
          const options = "<option value=''>" + (t ? "— Changer —" : "— Aucun —") + "</option>" +
            TEACHERS.map(te => "<option value='" + te.id + "'" + (t && t.id===te.id?" selected":"") + ">" + te.nom + "</option>").join("");
          return "<div class='ens-matiere-row'>" +
            "<span class='ens-matiere-name'>" + m + "</span>" +
            "<select data-matiere='" + m + "'>" + options + "</select>" +
            "<button type='button' class='btn ghost' data-del-matiere='" + m + "' style='font-size:10.5px;padding:4px 9px;'>Retirer</button>" +
          "</div>";
        }).join("")
      : "<p class='ens-sched-empty'>" + t("enseignants_aucune_matiere") + "</p>") +
    "</div>" +

    "<h3 style='margin:30px 0 12px;'>Enseignants &amp; emplois du temps</h3>" +
    (TEACHERS.length === 0
      ? "<p class='regis-empty'>" + t("enseignants_aucun_enseignant") + "</p>"
      : "<div class='ens-grid'>" + TEACHERS.map(t => ensTeacherCard(t)).join("") + "</div>");
}

function ensTeacherCard(t){
  const sched = t.schedule.length
    ? t.schedule.map(s =>
        "<div class='ens-sched-item'>" +
          "<span class='ens-jour'>" + s.jour + "</span>" +
          "<span class='ens-cren'>" + s.debut + " – " + s.fin + "</span>" +
          "<span>" + s.matiere + " · " + s.classe + "</span>" +
          "<span style='color:var(--ink-soft);'>" + (s.salle || "Salle à préciser") + "</span>" +
          "<button type='button' class='btn ghost' data-del-sched='" + t.id + "|" + s.id + "' style='font-size:10.5px;padding:4px 9px;'>Retirer</button>" +
        "</div>"
      ).join("")
    : "<div class='ens-sched-empty'>" + t("enseignants_aucun_creneau") + "</div>";

  const mats = t.matieres.length
    ? t.matieres.map(m => "<span class='ens-mat-chip'>" + m + "</span>").join("")
    : "<span class='ens-mat-chip empty'>Aucune matière</span>";

  return "<div class='ens-card'>" +
    "<h4>" + t.nom + "</h4>" +
    "<div class='ens-meta'>" + t.matieres.length + " matière(s) · " + t.evaluations.length + " évaluation(s) en ligne</div>" +
    "<div class='ens-mats'>" + mats + "</div>" +

    "<form class='ens-sched-form' data-teacher='" + t.id + "' autocomplete='off'>" +
      "<div class='insc-grid' style='margin-top:6px;'>" +
        "<div class='insc-field'><label>Jour</label><select name='jour'>" + JOURS_SEMAINE.map(j => "<option>" + j + "</option>").join("") + "</select></div>" +
        "<div class='insc-field'><label>Heure début</label><input type='time' name='debut' required></div>" +
        "<div class='insc-field'><label>Heure fin</label><input type='time' name='fin' required></div>" +
        "<div class='insc-field'><label>Matière</label><select name='matiere'>" + (t.matieres.length?t.matieres:t.matieres.concat(["—"])).map(m => "<option>" + m + "</option>").join("") + "</select></div>" +
        "<div class='insc-field'><label>Classe</label><select name='classe'>" + CLASSES_SECONDAIRE.map(c => "<option>" + c + "</option>").join("") + "</select></div>" +
        "<div class='insc-field'><label>Salle (facultatif)</label><input name='salle' placeholder='Ex. Salle 12'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn ghost' style='font-size:11.5px;padding:7px 12px;'>＋ Ajouter un créneau</button></div>" +
    "</form>" +

    "<div class='ens-sched'>" + sched + "</div>" +
    "<div class='insc-actions'><button type='button' class='btn ghost' data-del-teacher='" + t.id + "' style='font-size:11px;padding:6px 11px;'>Retirer l'enseignant</button></div>" +
  "</div>";
}

/* ---------- Plateforme enseignant : évaluations + rapport annuel ---------- */
function ensTplPlateforme(){
  const selecteur = "<div class='regis-toolbar'><label for='ensPlatformSelect'>Enseignant :</label> <select id='ensPlatformSelect'>" +
    (TEACHERS.length ? TEACHERS.map(t => "<option value='" + t.id + "'" + (t.id===ensPlatformTeacherId?" selected":"") + ">" + t.nom + "</option>").join("") : "<option value=''>Aucun enseignant</option>") +
    "</select></div>";

  if(!TEACHERS.length){
    return "<h3 style='margin:6px 0 4px;'>" + t("enseignants_plateforme_titre") + "</h3>" + selecteur + "<p class='regis-empty'>" + t("enseignants_aucun_enseignant") + "</p>";
  }

  const t = teacherById(ensPlatformTeacherId) || TEACHERS[0];
  const mats = t.matieres.length ? t.matieres : ["—"];

  return "<h3 style='margin:6px 0 4px;'>" + t("enseignants_plateforme_titre") + "</h3>" + selecteur +
    "<p class='notes-teacher-tag'>" + t.nom + " · " + (t.matieres.length ? t.matieres.join(", ") : "aucune matière assignée") + "</p>" +

    "<h3 style='margin:22px 0 4px;'>Mon emploi du temps (fourni par l'établissement)</h3>" +
    (t.schedule.length
      ? "<div class='ens-sched'>" + t.schedule.map(s =>
          "<div class='ens-sched-item'><span class='ens-jour'>" + s.jour + "</span>" +
          "<span class='ens-cren'>" + s.debut + " – " + s.fin + "</span>" +
          "<span>" + s.matiere + " · " + s.classe + "</span>" +
          "<span style='color:var(--ink-soft);'>" + (s.salle || "Salle à préciser") + "</span></div>"
        ).join("") + "</div>"
      : "<p class='ens-sched-empty'>" + t("enseignants_aucun_creneau_direction") + "</p>") +

    "<h3 style='margin:26px 0 4px;'>Publier une évaluation en ligne</h3>" +
    "<p class='notes-teacher-tag'>L'enseignant choisit la durée de l'évaluation. Au moment de la publication, l'examen est enregistré automatiquement dans le système et intégré à son rapport annuel.</p>" +
    "<form id='ensEvalForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'><legend>Évaluation / examen en ligne</legend>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field'><label>Matière</label><select id='ensEvalMatiere'>" + mats.map(m => "<option>" + m + "</option>").join("") + "</select></div>" +
          "<div class='insc-field full'><label>Intitulé de l'évaluation</label><input id='ensEvalIntitule' placeholder='Ex. Devoir surveillé n°1'></div>" +
          "<div class='insc-field'><label>Date</label><input type='date' id='ensEvalDate'></div>" +
          "<div class='insc-field'><label>Heure de début</label><input type='time' id='ensEvalDebut'></div>" +
          "<div class='insc-field'><label>Durée (minutes)</label><input type='number' id='ensEvalDuree' min='5' step='5' value='60'></div>" +
          "<div class='insc-field'><label>Classe concernée</label><select id='ensEvalClasse'>" + CLASSES_SECONDAIRE.map(c => "<option>" + c + "</option>").join("") + "</select></div>" +
        "</div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Publier l'évaluation (enregistrement auto.)</button></div>" +
    "</form>" +

    "<h3 style='margin:30px 0 4px;'>Rapport annuel</h3>" +
    ensRapportAnnuel(t);
}

function ensRapportAnnuel(t){
  if(!t.evaluations.length){
    return "<p class='ens-sched-empty'>" + t("enseignants_aucune_evaluation") + "</p>";
  }
  const totalDuree = t.evaluations.reduce((a,e) => a + (parseInt(e.duree,10)||0), 0);
  const matieresCouvertes = Array.from(new Set(t.evaluations.map(e => e.matiere)));
  return "<div class='ens-stat-row'>" +
    "<div class='mini-stat'><span class='val'>" + t.evaluations.length + "</span><span class='lbl'>Évaluations</span></div>" +
    "<div class='mini-stat'><span class='val'>" + (totalDuree/60).toFixed(1) + " h</span><span class='lbl'>Durée cumulée</span></div>" +
    "<div class='mini-stat'><span class='val'>" + matieresCouvertes.length + "</span><span class='lbl'>Matières couvertes</span></div>" +
  "</div>" +
  t.evaluations.slice().reverse().map(e =>
    "<div class='ens-report-line'><span>" + e.date + " · " + e.matiere + " · " + e.classe + "</span>" +
    "<span>" + e.intitule + " (" + e.duree + " min)</span></div>"
  ).join("");
}

function wireEnsSubcontent(){
  const addForm = document.getElementById("ensAddForm");
  if(addForm){
    addForm.onsubmit = (e) => {
      e.preventDefault();
      const nom = document.getElementById("ensNewNom").value.trim();
      if(!nom){ showToast(t("enseignants_toast_nom_required")); return; }
      TEACHERS.push({id:"ENS" + (teacherIdCounter++), nom, matieres:[], schedule:[], evaluations:[]});
      showToast(t("enseignants_toast_enseignant_ajoute") + " « " + nom + " » " + t("enseignants_toast_enseignant_ajoute_suffix"));
      renderEnsSubcontent();
    };
  }

  const addMatiereForm = document.getElementById("ensAddMatiereForm");
  if(addMatiereForm){
    addMatiereForm.onsubmit = (e) => {
      e.preventDefault();
      const nom = document.getElementById("ensNewMatiere").value.trim();
      if(!nom){ showToast(t("enseignants_toast_nom_matiere_required")); return; }
      if(MATIERES.includes(nom)){ showToast(t("enseignants_toast_matiere_existe")); return; }
      MATIERES.push(nom);
      showToast(t("enseignants_toast_matiere_ajoutee") + " « " + nom + " » " + t("enseignants_toast_matiere_ajoutee_suffix"));
      renderEnsSubcontent();
    };
  }

  document.querySelectorAll("#ensMatieresGrid select[data-matiere]").forEach(sel => {
    sel.onchange = () => {
      const matiere = sel.getAttribute("data-matiere");
      setEnseignantDeMatiere(matiere, sel.value || null);
      const t = enseignantDeMatiere(matiere);
      showToast(t("enseignants_toast_affecte") + " « " + matiere + " » " + t("enseignants_toast_affecte_suffix") + " " + (t ? t.nom : t("enseignants_toast_affecte_suffix2")) + ".");
      renderEnsSubcontent();
    };
  });

  document.querySelectorAll("[data-del-matiere]").forEach(btn => {
    btn.onclick = () => {
      const m = btn.getAttribute("data-del-matiere");
      const i = MATIERES.indexOf(m);
      if(i >= 0) MATIERES.splice(i, 1);
      TEACHERS.forEach(t => {
        t.matieres = t.matieres.filter(x => x !== m);
        t.schedule = t.schedule.filter(s => s.matiere !== m);
      });
      showToast(t("enseignants_toast_matiere_retiree") + " « " + m + " » " + t("enseignants_toast_matiere_retiree_suffix"));
      renderEnsSubcontent();
    };
  });

  document.querySelectorAll(".ens-sched-form").forEach(form => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const t = teacherById(form.getAttribute("data-teacher"));
      if(!t){ return; }
      const fd = new FormData(form);
      const debut = fd.get("debut"), fin = fd.get("fin");
      if(!debut || !fin){ showToast(t("enseignants_toast_creneau_heures_required")); return; }
      if(form.querySelector("[name=matiere]").value === "—"){ showToast(t("enseignants_toast_aucune_matiere")); return; }
      t.schedule.push({
        id: "S" + Date.now(),
        jour: fd.get("jour"), debut, fin,
        matiere: fd.get("matiere"), classe: fd.get("classe"), salle: fd.get("salle").trim()
      });
      showToast(t("enseignants_toast_creneau_ajoute") + " " + t.nom + ".");
      renderEnsSubcontent();
    };
  });

  document.querySelectorAll("[data-del-sched]").forEach(btn => {
    btn.onclick = () => {
      const [tid, sid] = btn.getAttribute("data-del-sched").split("|");
      const t = teacherById(tid);
      t.schedule = t.schedule.filter(s => s.id !== sid);
      renderEnsSubcontent();
    };
  });

  document.querySelectorAll("[data-del-teacher]").forEach(btn => {
    btn.onclick = () => {
      const t = teacherById(btn.getAttribute("data-del-teacher"));
      TEACHERS.splice(TEACHERS.indexOf(t), 1);
      if(ensPlatformTeacherId === t.id) ensPlatformTeacherId = TEACHERS.length ? TEACHERS[0].id : null;
      showToast(t("enseignants_toast_enseignant_retire") + " « " + t.nom + " » " + t("enseignants_toast_enseignant_retire_suffix"));
      renderEnsSubcontent();
    };
  });

  const platSel = document.getElementById("ensPlatformSelect");
  if(platSel){
    platSel.onchange = () => { ensPlatformTeacherId = platSel.value; renderEnsSubcontent(); };
    const evalForm = document.getElementById("ensEvalForm");
    if(evalForm){
      evalForm.onsubmit = (e) => {
        e.preventDefault();
        const t = teacherById(ensPlatformTeacherId);
        if(!t){ showToast(t("enseignants_toast_aucun_selectionne")); return; }
        const intitule = document.getElementById("ensEvalIntitule").value.trim();
        const date = document.getElementById("ensEvalDate").value;
        const debut = document.getElementById("ensEvalDebut").value;
        const duree = document.getElementById("ensEvalDuree").value;
        const classe = document.getElementById("ensEvalClasse").value;
        const matiere = document.getElementById("ensEvalMatiere").value;
        if(!intitule || !date || !debut || !duree){ showToast(t("enseignants_toast_evaluation_complete")); return; }
        if(matiere === "—"){ showToast(t("enseignants_toast_aucune_matiere")); return; }
        t.evaluations.push({
          id: "EV" + Date.now(),
          matiere, intitule, date, debut, duree, classe,
          enregistreLe: new Date().toLocaleDateString("fr-FR")
        });
        evalForm.reset();
        showToast(t("enseignants_toast_evaluation_enregistree") + " " + t.nom + ".");
        renderEnsSubcontent();
      };
    }
  }
}
