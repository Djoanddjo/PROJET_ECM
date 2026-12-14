/* ============================================================================
   GESCOLA · Présences & discipline (Secondaire)
   ============================================================================ */

/* =======================================================================
   PRÉSENCES & DISCIPLINE (Secondaire — Module 05)
   ======================================================================= */
const DISCIPLINE_SANCTIONS = [];
let discSanctionCounter = 1;
const discPresenceState = {};

function renderDiscipline(){
  renderBreadcrumb(document.getElementById("breadcrumbDiscipline"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("secondaire_label"), hash:"#/section/secondaire"},
    {label:t("discipline_titre"), hash:null}
  ]);
  document.getElementById("backFromDiscipline").onclick = () => goBack("#/section/secondaire");
  document.getElementById("discBadge").textContent = t("secondaire_badge") + " · Module 05";
  document.getElementById("discDate").value = new Date().toISOString().slice(0,10);

  const classeSel = document.getElementById("discClasseSelect");
  classeSel.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  const elSel = document.getElementById("discEl");

  function refreshEleveSelect(){
    const roster = admittedStudentsInClasse(classeSel.value);
    elSel.innerHTML = roster.length === 0
      ? "<option value=''>" + t("disc_no_admitted_students_option") + "</option>"
      : roster.map(s => "<option value='" + s.id + "'>" + s.nom + " " + s.prenom + "</option>").join("");
    drawAttendance();
  }

  function drawAttendance(){
    const classe = classeSel.value;
    const roster = admittedStudentsInClasse(classe);
    if(!discPresenceState[classe] || discPresenceState[classe].length !== roster.length){
      discPresenceState[classe] = new Array(roster.length).fill(null).map(() => ({statut:"", justification:""}));
    }
    const st = discPresenceState[classe];
    const list = document.getElementById("discAttendanceList");
    if(roster.length === 0){
      list.innerHTML = "<li class='regis-empty'>" + t("disc_no_admitted_students") + " " + classe + "</li>";
      return;
    }
    list.innerHTML = roster.map((s, i) => {
      const mk = (val, label) =>
        "<label><input type='radio' name='disc_pres_" + i + "' value='" + val + "'" + (st[i].statut===val?" checked":"") + "> " + label + "</label>";
      return "<li class='regis-eleve-item'>" +
        "<span class='regis-name'>" + s.nom + " " + s.prenom + "</span>" +
        "<div class='regis-status-group'>" + mk("present","Présent") + mk("absent","Absent") + mk("retard","En retard") + "</div>" +
        "<input type='text' placeholder='Justificatif' value=\"" + (st[i].justification||"").replace(/"/g,"&quot;") + "\" data-idx='" + i + "'>" +
      "</li>";
    }).join("");
    list.querySelectorAll("input[type=radio]").forEach(r => {
      r.addEventListener("change", (e) => {
        const i = parseInt(e.target.name.split("_pres_")[1], 10);
        st[i].statut = e.target.value;
      });
    });
    list.querySelectorAll("input[type=text]").forEach(inp => {
      inp.addEventListener("input", (e) => {
        const i = parseInt(e.target.getAttribute("data-idx"), 10);
        st[i].justification = e.target.value;
      });
    });
  }

  function renderSanctions(){
    const el = document.getElementById("discSanctionList");
    if(DISCIPLINE_SANCTIONS.length === 0){
      el.innerHTML = "<p class='regis-empty'>" + t("disc_no_sanctions") + "</p>";
      return;
    }
    el.innerHTML = DISCIPLINE_SANCTIONS.slice().reverse().map(s => {
      const st = STUDENTS.find(x => x.id === s.studentId);
      const nom = st ? st.nom + " " + st.prenom : "Élève inconnu";
      return "<div class='regis-eleve-item' style='border-left:3px solid var(--primaire);'>" +
        "<span class='regis-name'>" + nom + " — <strong>" + s.type + "</strong></span>" +
        "<span class='regis-meta-sub'>" + (s.motif || "—") + " · " + s.date + "</span>" +
      "</div>";
    }).join("");
  }

  document.getElementById("discSanctionForm").onsubmit = (e) => {
    e.preventDefault();
    const studentId = elSel.value;
    const type = document.getElementById("discType").value;
    const motif = document.getElementById("discMotif").value.trim();
    if(!studentId){ showToast(t("discipline_toast_eleve_required")); return; }
    DISCIPLINE_SANCTIONS.push({id:"SAN"+(discSanctionCounter++), studentId, type, motif, date: document.getElementById("discDate").value});
    e.target.reset();
    renderSanctions();
    showToast(t("discipline_toast_mesure_enregistree"));
  };

  classeSel.onchange = refreshEleveSelect;
  refreshEleveSelect();
  renderSanctions();
  showScreen("screen-discipline");
}
