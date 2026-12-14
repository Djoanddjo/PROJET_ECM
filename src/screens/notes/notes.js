/* ============================================================================
   GESCOLA · Carnet de notes & bulletins
   ============================================================================ */

/* =======================================================================
   CARNET DE NOTES & BULLETINS
   ======================================================================= */

// Notes publiées par les enseignants, par classe. Aucune donnée d'exemple.
const GRADES = {};
function getClassGrades(classe){
  if(!GRADES[classe]) GRADES[classe] = [];
  return GRADES[classe];
}

function mentionFor(moyenne){
  if(moyenne >= 16) return "Excellent";
  if(moyenne >= 14) return "Très bien";
  if(moyenne >= 12) return "Bien";
  if(moyenne >= 10) return "Passable";
  return "Insuffisant";
}

// Calcule, pour un élève et une période donnée (trimestre "1"/"2"/"3",
// "annee" ou "sequence" pour une évaluation précise), la moyenne par
// matière (coefficientée) et la moyenne générale, à partir des notes publiées.
// Renvoie aussi la moyenne générale de la classe et le rang de l'élève.
function computeBulletin(studentId, classe, periode, sequenceId){
  let evaluations = getClassGrades(classe);
  if(periode === "sequence"){
    evaluations = evaluations.filter(ev => ev.id === sequenceId);
  } else if(periode !== "annee"){
    evaluations = evaluations.filter(ev => ev.trimestre === periode);
  }

  // Moyenne par matière pour L'ÉLÈVE (moyenne simple des notes de la matière)
  const parMatiere = {};
  const apprecMatiere = {};
  evaluations.forEach(ev => {
    const note = ev.notes[studentId];
    if(note === undefined || note === null || note === "") return;
    if(!parMatiere[ev.matiere]) parMatiere[ev.matiere] = [];
    parMatiere[ev.matiere].push(parseFloat(note));
    // on conserve la dernière appréciation saisie pour la matière
    if(ev.appreciation) apprecMatiere[ev.matiere] = ev.appreciation;
  });
  const matieres = Object.keys(parMatiere).map(m => {
    const notes = parMatiere[m];
    const moyenne = notes.reduce((a,b) => a+b, 0) / notes.length;
    return {matiere: m, moyenne, coef: coefFor(m), appreciation: apprecMatiere[m] || ""};
  });

  // Moyenne générale COEFFICIENTÉE de l'élève
  const generale = matieres.length
    ? matieres.reduce((a,m) => a + m.moyenne * m.coef, 0) / matieres.reduce((a,m) => a + m.coef, 0)
    : null;

  // ---- Moyenne générale de la CLASSE (moyenne coefficientée de chaque élève) ----
  const roster = admittedStudentsInClasse(classe);
  const moyennesEleves = roster.map(s => {
    const b = computeEleveMoyenneCoef(classe, s.id, evaluations);
    return {id: s.id, moyenne: b};
  }).filter(x => x.moyenne !== null);

  const moyenneClasse = moyennesEleves.length
    ? moyennesEleves.reduce((a,x) => a + x.moyenne, 0) / moyennesEleves.length
    : null;

  // Rang de l'élève dans la classe (1 = meilleure moyenne)
  let rang = null;
  if(generale !== null && moyennesEleves.length){
    const meilleures = moyennesEleves.filter(x => x.moyenne > generale).length;
    rang = meilleures + 1;
  }
  const effectif = moyennesEleves.length;

  return {matieres, generale, moyenneClasse, rang, effectif};
}

// Moyenne générale coefficientée d'un élève pour un ensemble d'évaluations donné.
function computeEleveMoyenneCoef(classe, studentId, evaluations){
  const parMatiere = {};
  evaluations.forEach(ev => {
    const note = ev.notes[studentId];
    if(note === undefined || note === null || note === "") return;
    if(!parMatiere[ev.matiere]) parMatiere[ev.matiere] = [];
    parMatiere[ev.matiere].push(parseFloat(note));
  });
  const matieres = Object.keys(parMatiere).map(m => ({
    moyenne: parMatiere[m].reduce((a,b) => a+b, 0) / parMatiere[m].length,
    coef: coefFor(m)
  }));
  if(!matieres.length) return null;
  return matieres.reduce((a,m) => a + m.moyenne * m.coef, 0) / matieres.reduce((a,m) => a + m.coef, 0);
}

function renderBulletinCard(student, classe, periode, sequenceId){
  const bulletin = computeBulletin(student.id, classe, periode, sequenceId);
  const periodeLabel =
    periode === "annee" ? "Bulletin annuel — année scolaire complète" :
    periode === "sequence" ? "Bulletin séquentiel — évaluation" :
    "Bulletin du Trimestre " + periode;

  let body;
  if(bulletin.matieres.length === 0){
    body = "<p style='text-align:center;color:var(--ink-soft);font-size:13.5px;padding:20px 0;'>" + t("notes_no_grades_period") + "</p>";
  } else {
    const lignes = bulletin.matieres.map(m =>
      "<tr>" +
        "<td>" + m.matiere + "</td>" +
        "<td style='text-align:center;'>" + m.coef.toFixed(1) + "</td>" +
        "<td style='text-align:center;'>" + m.moyenne.toFixed(2) + " / 20</td>" +
        "<td>" + (m.appreciation || "—") + "</td>" +
      "</tr>"
    ).join("");
    let synthese =
      "<div class='bulletin-general-row'><span>Moyenne générale de l'élève</span><span>" + bulletin.generale.toFixed(2) + " / 20</span></div>" +
      "<div class='bulletin-mention'>Mention : " + mentionFor(bulletin.generale) + "</div>";
    if(bulletin.moyenneClasse !== null){
      synthese +=
        "<div class='bulletin-general-row' style='font-weight:600;color:var(--secondaire-dark);'>" +
          "<span>Moyenne générale de la classe</span><span>" + bulletin.moyenneClasse.toFixed(2) + " / 20</span></div>";
    }
    if(bulletin.rang !== null){
      synthese +=
        "<div class='bulletin-general-row' style='font-weight:600;'>" +
          "<span>Rang dans la classe</span><span>" + bulletin.rang + "e / " + bulletin.effectif + "</span></div>";
    }
    body =
      "<table class='bulletin-table'><thead><tr>" +
        "<th>Matière</th><th>Cœf.</th><th>Moyenne / 20</th><th>Appréciation</th>" +
      "</tr></thead><tbody>" + lignes + "</tbody></table>" + synthese;
  }

  const etabBlock = isEtablissementConfigured()
    ? "<div class='insc-logo'>" + ETABLISSEMENT.initiales + "</div><div class='insc-etab'><h2>" + ETABLISSEMENT.nom + "</h2><div class='insc-meta'><span>🌐 " + ETABLISSEMENT.siteWeb + "</span>" + ETABLISSEMENT.contacts.map(c => "<span>📞 " + c + "</span>").join("") + "</div></div>"
    : "<div class='insc-logo insc-logo-empty'>🏫</div><div class='insc-etab'><h2>" + t("etab_non_configure") + "</h2><div class='insc-meta'><span>" + t("etab_a_renseigner_config") + "</span></div></div>";

  return "<div class='bulletin-card'>" +
    "<div class='insc-letterhead'>" + etabBlock + "</div>" +
    "<h3 class='bulletin-title'>" + periodeLabel + "</h3>" +
    "<p class='bulletin-sub'>Généré automatiquement le " + new Date().toLocaleDateString("fr-FR") + "</p>" +
    "<div class='bulletin-eleve-row'>" +
      "<span><strong>" + student.nom + " " + student.prenom + "</strong></span>" +
      "<span>Classe : " + classe + "</span>" +
      "<span>Année scolaire : " + (student.anneeScolaire || "—") + "</span>" +
    "</div>" +
    body +
  "</div>";
}

function renderNotes(sectionKey="primaire"){
  const label = getContent(sectionKey + "_label");
  const title = getContent("module_" + sectionKey + "_3_title");
  const classes = sectionKey === "secondaire" ? INSCRIPTION_CONFIG.secondaire.classOptions : CLASSES_CONFIG.map(c => c.classe);
  const classOptions = classes.map(classe => "<option value='" + cfgEsc(classe) + "'>" + cfgEsc(classe) + "</option>").join("");
  renderBreadcrumb(document.getElementById("breadcrumbNotes"), [
    {label:t("accueil"), hash:"#/"},
    {label:label, hash:"#/section/" + sectionKey},
    {label:title, hash:null}
  ]);
  document.getElementById("backFromNotes").onclick = () => goBack("#/section/" + sectionKey);
  document.getElementById("notesIdxBadge").textContent = label + " · Module 04";
  document.getElementById("notesTitle").textContent = title;
  document.getElementById("notesDesc").textContent = getContent("module_" + sectionKey + "_3_desc");
  renderLetterhead(document.getElementById("notesLetterhead"));

  const classeSel = document.getElementById("notesClasse");
  classeSel.innerHTML = classOptions;

  const studentListEl = document.getElementById("notesStudentList");
  const historyEl = document.getElementById("notesHistory");
  document.getElementById("notesDate").value = new Date().toISOString().slice(0,10);

  function drawStudentInputs(classe){
    const roster = admittedStudentsInClasse(classe);
    if(roster.length === 0){
      studentListEl.innerHTML = "<li class='regis-empty' style='border:none;'>" + t("notes_no_admitted_students") + " " + classe + "</li>";
    } else {
      studentListEl.innerHTML = roster.map(s =>
        "<li><span class='regis-name'>" + s.nom + " " + s.prenom + "</span>" +
        "<input type='number' min='0' max='20' step='0.25' placeholder='/20' data-student='" + s.id + "'></li>"
      ).join("");
    }
  }

  function drawHistory(classe){
    const evals = getClassGrades(classe);
    if(evals.length === 0){
      historyEl.innerHTML = "<p style='color:var(--ink-soft);font-size:13px;'>" + t("notes_no_evaluations") + " " + classe + "</p>";
      return;
    }
    historyEl.innerHTML = evals.slice().reverse().map(ev => {
      const roster = admittedStudentsInClasse(classe);
      const rows = roster.map(s => {
        const n = ev.notes[s.id];
        return "<span>" + s.nom + " " + s.prenom + " : " +
          (n === undefined || n === null || n === "" ? "<span class='abs'>" + t("notes_not_graded") + "</span>" : n + "/20") + "</span>";
      }).join("");
      return "<div class='notes-history-item'>" +
        "<h5>" + ev.matiere + " — " + ev.intitule + "</h5>" +
        "<div class='notes-history-meta'>" + t("notes_term") + " " + ev.trimestre + " · " + ev.date + " · " + t("notes_teacher_label") + " : " + ev.enseignant +
          (ev.coef ? " · " + t("notes_coef_label") + " " + ev.coef : "") + (ev.appreciation ? " · « " + ev.appreciation + " »" : "") + "</div>" +
        "<div class='notes-history-grid'>" + rows + "</div>" +
      "</div>";
    }).join("");
  }

  drawStudentInputs(classeSel.value);
  drawHistory(classeSel.value);
  classeSel.onchange = () => { drawStudentInputs(classeSel.value); drawHistory(classeSel.value); };

  document.getElementById("notesForm").onsubmit = (e) => {
    e.preventDefault();
    const classe = classeSel.value;
    const matiere = document.getElementById("notesMatiere").value.trim();
    const intitule = document.getElementById("notesIntitule").value.trim();
    const trimestre = document.getElementById("notesTrimestre").value;
    const date = document.getElementById("notesDate").value;
    const enseignant = document.getElementById("notesEnseignant").value.trim();

    if(!matiere || !intitule || !trimestre || !date || !enseignant){
      showToast(t("notes_toast_complete"));
      return;
    }
    const roster = admittedStudentsInClasse(classe);
    if(roster.length === 0){
      showToast(t("notes_toast_no_students"));
      return;
    }
    const notes = {};
    studentListEl.querySelectorAll("input[type=number]").forEach(inp => {
      notes[inp.getAttribute("data-student")] = inp.value === "" ? null : inp.value;
    });

    const coef = document.getElementById("notesCoef").value;
    const appreciation = document.getElementById("notesAppreciation").value.trim();
    setCoefFor(matiere, coef);

    getClassGrades(classe).push({
      id: "EV" + Date.now() + "_" + Math.floor(Math.random()*1000),
      matiere, intitule, trimestre, date, enseignant,
      coef: coefFor(matiere), appreciation, notes
    });
    drawHistory(classe);
    document.getElementById("notesForm").reset();
    document.getElementById("notesDate").value = new Date().toISOString().slice(0,10);
    drawStudentInputs(classe);
    showToast(t("notes_toast_published") + " « " + matiere + " — " + intitule + " » (" + t("notes_classe") + " " + classe + ").");
  };

  // ----- bulletins -----
  const bullClasse = document.getElementById("bullClasse");
  const bullEleve = document.getElementById("bullEleve");
  const bullPeriode = document.getElementById("bullPeriode");
  const bullPrintBtn = document.getElementById("bullPrintBtn");
  const bulletinZone = document.getElementById("bulletinZone");

  bullClasse.innerHTML = classOptions;

  function drawEleveOptions(classe){
    const roster = admittedStudentsInClasse(classe);
    bullEleve.innerHTML = "<option value='__tous__'>" + t("notes_all_students") + "</option>" +
      roster.map(s => "<option value='" + s.id + "'>" + s.nom + " " + s.prenom + "</option>").join("");
  }
  function drawSequenceOptions(classe){
    const seqField = document.getElementById("bullSeqField");
    const seqSel = document.getElementById("bullSequence");
    if(bullPeriode.value !== "sequence"){
      seqField.style.display = "none";
      return;
    }
    const evals = getClassGrades(classe);
    seqField.style.display = "";
    seqSel.innerHTML = evals.length
      ? evals.slice().reverse().map(ev =>
          "<option value='" + ev.id + "'>" + ev.matiere + " — " + ev.intitule + " (" + ev.date + ")</option>"
        ).join("")
      : "<option value=''>" + t("notes_no_evaluations") + "</option>";
  }
  drawEleveOptions(bullClasse.value);
  bullClasse.onchange = () => { drawEleveOptions(bullClasse.value); drawSequenceOptions(bullClasse.value); };
  bullPeriode.onchange = () => drawSequenceOptions(bullClasse.value);
  drawSequenceOptions(bullClasse.value);

  document.getElementById("bullGenerateBtn").onclick = () => {
    const classe = bullClasse.value;
    const periode = bullPeriode.value;
    const sequenceId = bullPeriode.value === "sequence" ? document.getElementById("bullSequence").value : null;
    const roster = admittedStudentsInClasse(classe);
    if(roster.length === 0){
      showToast(t("notes_toast_no_students") + " " + classe + ".");
      bulletinZone.innerHTML = "";
      bullPrintBtn.disabled = true;
      return;
    }
    if(periode === "sequence" && !sequenceId){
      showToast(t("notes_no_evaluations") + " " + t("notes_toast_complete_seq"));
      return;
    }
    const cible = bullEleve.value === "__tous__" ? roster : roster.filter(s => s.id === bullEleve.value);
    bulletinZone.innerHTML = cible.map(s => renderBulletinCard(s, classe, periode, sequenceId)).join("");
    bullPrintBtn.disabled = false;
    showToast(cible.length + " " + t("bulletins_generated"));
  };

  bullPrintBtn.onclick = () => window.print();

  showScreen("screen-notes");
}
