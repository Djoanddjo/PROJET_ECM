/* ============================================================================
   GESCOLA · Transport scolaire (Primaire)
   ============================================================================ */

/* =======================================================================
   TRANSPORT SCOLAIRE — Primaire
   ======================================================================= */

const TRANSPORT_ASSIGNMENTS = {};
function transportKey(classe){ return "transport|" + classe; }
function getTransportAssignments(classe){ if(!TRANSPORT_ASSIGNMENTS[classe]) TRANSPORT_ASSIGNMENTS[classe] = []; return TRANSPORT_ASSIGNMENTS[classe]; }

function renderTransport(){
  showScreen("screen-transport");
  renderBreadcrumb(document.getElementById("breadcrumbTransport"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_transport"), hash:null}
  ]);
  document.getElementById("backFromTransport").onclick = () => goBack("#/section/primaire");

  const classeSel = document.getElementById("transportClasseSelect");
  classeSel.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  const busRoutes = ["Circuit A — Centre-ville", "Circuit B — Nord", "Circuit C — Sud", "Circuit D — Est", "Circuit E — Ouest"];

  function draw(){
    const classe = classeSel.value;
    const roster = admittedStudentsInClasse(classe);
    const assignments = getTransportAssignments(classe);
    const zone = document.getElementById("transportContent");

    if(roster.length === 0){
      zone.innerHTML = "<p class='regis-empty'>" + t("regis_no_admitted_students") + " " + classe + "</p>";
      return;
    }

    zone.innerHTML =
      "<h3>Affectation aux circuits</h3>" +
      "<table class='doc-table'><thead><tr><th>Élève</th><th>Circuit</th><tr><th> Arrêt</th></thead><tbody>" +
      roster.map(s => {
        const a = assignments.find(r => r.studentId === s.id);
        return "<tr>" +
          "<td>" + s.nom + " " + s.prenom + "</td>" +
          "<td><select class='trans-route' data-id='" + s.id + "'><option value=''>—</option>" + busRoutes.map(r => "<option value='" + r + "'" + (a&&a.route===r?" selected":"") + ">" + r + "</option>").join("") + "</select></td>" +
          "<td><input type='text' class='trans-stop' data-id='" + s.id + "' value=\"" + (a?a.stop||"" :"\").replace(/"/g,"&quot;") + "\" placeholder='Point d\'arrêt'></td>" +
        "</tr>";
      }).join("") +
      "</tbody></table>" +
      "<div class='insc-actions'><button type='button' class='btn primary' id='transSaveBtn'>Enregistrer les affectations</button></div>" +
      "<h3 style='margin-top:20px;'>Suivi des trajets</h3>" +
      "<p style='color:var(--ink-soft);font-size:13px;'>Les parents sont alertés automatiquement en cas de retard ou de changement de circuit. Les circuits sont définis par la direction et communiqués en début d'année.</p>";

    document.getElementById("transSaveBtn").onclick = () => {
      let count = 0;
      zone.querySelectorAll("select.trans-route").forEach(sel => {
        const id = sel.getAttribute("data-id");
        const route = sel.value;
        const stop = zone.querySelector("input.trans-stop[data-id='" + id + "']").value;
        if(!route) return;
        const existing = assignments.find(r => r.studentId === id);
        if(existing){ existing.route = route; existing.stop = stop; }
        else assignments.push({studentId:id, route:route, stop:stop});
        count++;
      });
      showToast(count + " " + t("regis_toast_saved") + " — " + classe);
    };
  }

  classeSel.onchange = draw;
  draw();

  }
