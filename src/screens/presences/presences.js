/* ============================================================================
   GESCOLA · Présences & absences (Primaire)
   ============================================================================ */

/* =======================================================================
   PRÉSENCES & ABSENCES — Primaire
   ======================================================================= */

const PRESENCE_RECORDS = {};
function prPresenceKey(classe){ return "presences|" + classe; }
function getPresences(classe){ if(!PRESENCE_RECORDS[classe]) PRESENCE_RECORDS[classe] = []; return PRESENCE_RECORDS[classe]; }

function renderPresences(){
  showScreen("screen-presences");
  renderBreadcrumb(document.getElementById("breadcrumbPresences"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_presences"), hash:null}
  ]);
  document.getElementById("backFromPresences").onclick = () => goBack("#/section/primaire");

  const classeSel = document.getElementById("presClasseSelect");
  classeSel.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  function draw(){
    const classe = classeSel.value;
    const roster = admittedStudentsInClasse(classe);
    const records = getPresences(classe);
    const zone = document.getElementById("presenceList");

    if(roster.length === 0){
      zone.innerHTML = "<p class='regis-empty'>" + t("regis_no_admitted_students") + " " + classe + "</p>";
      return;
    }

    zone.innerHTML =
      "<div class='regis-toolbar'><label for='presDate'>Date :</label> <input type='date' id='presDate'></div>" +
      "<table class='doc-table'><thead><tr><th>Élève</th><th>Statut</th><th>Justificatif</th></tr></thead><tbody>" +
      roster.map(s => {
        const rec = records.find(r => r.studentId === s.id);
        const statut = rec ? rec.statut : "";
        const just = rec ? rec.justification : "";
        return "<tr>" +
          "<td>" + s.nom + " " + s.prenom + "</td>" +
          "<td><select class='pres-stat' data-id='" + s.id + "'><option value=''>—</option><option value='present'" + (statut==='present'?" selected":"") + ">Présent</option><option value='absent'" + (statut==='absent'?" selected":"") + ">Absent</option><option value='retard'" + (statut==='retard'?" selected":"") + ">En retard</option></select></td>" +
          "<td><input type='text' class='pres-just' data-id='" + s.id + "' value=\"" + (just||"").replace(/"/g,"&quot;") + "\" placeholder='Justificatif'></td>" +
        "</tr>";
      }).join("") +
      "</tbody></table>" +
      "<div class='insc-actions'><button type='button' class='btn primary' id='presSaveBtn'>Enregistrer les présences</button></div>";

    document.getElementById("presSaveBtn").onclick = () => {
      const date = document.getElementById("presDate").value;
      if(!date){ showToast("Veuillez sélectionner une date."); return; }
      let count = 0;
      zone.querySelectorAll("select.pres-stat").forEach(sel => {
        const id = sel.getAttribute("data-id");
        const statut = sel.value;
        if(!statut) return;
        const just = zone.querySelector("input.pres-just[data-id='" + id + "']").value;
        const existing = records.find(r => r.studentId === id);
        if(existing){ existing.statut = statut; existing.justification = just; existing.date = date; }
        else records.push({studentId:id, statut:statut, justification:just, date:date});
        count++;
      });
      showToast(count + " " + t("regis_toast_saved") + " — " + classe);
    };
  }

  classeSel.onchange = draw;
  draw();
}
