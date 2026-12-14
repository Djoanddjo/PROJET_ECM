/* ============================================================================
   GESCOLA · Cantine scolaire (Primaire)
   ============================================================================ */

/* =======================================================================
   CANTINE SCOLAIRE — Primaire
   ======================================================================= */

const CANTEEN_REGISTRATIONS = {};
function canteenKey(classe){ return "cantine|" + classe; }
function getCantineRegistrations(classe){ if(!CANTEEN_REGISTRATIONS[classe]) CANTEEN_REGISTRATIONS[classe] = []; return CANTEEN_REGISTRATIONS[classe]; }

function renderCantine(){
  showScreen("screen-cantine");
  renderBreadcrumb(document.getElementById("breadcrumbCantine"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_cantine"), hash:null}
  ]);
  document.getElementById("backFromCantine").onclick = () => goBack("#/section/primaire");

  const classeSel = document.getElementById("cantineClasseSelect");
  classeSel.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  function draw(){
    const classe = classeSel.value;
    const roster = admittedStudentsInClasse(classe);
    const regs = getCantineRegistrations(classe);
    const zone = document.getElementById("cantineContent");

    if(roster.length === 0){
      zone.innerHTML = "<p class='regis-empty'>" + t("regis_no_admitted_students") + " " + classe + "</p>";
      return;
    }

    zone.innerHTML =
      "<h3>Inscriptions cantine</h3>" +
      "<table class='doc-table'><thead><tr><th>Élève</th><th>Inscrit</th><th>Allergies</th><th>Action</th></tr></thead><tbody>" +
      roster.map(s => {
        const reg = regs.find(r => r.studentId === s.id);
        const checked = reg ? "checked" : "";
        const allergies = reg ? (reg.allergies || "") : "";
        return "<tr>" +
          "<td>" + s.nom + " " + s.prenom + "</td>" +
          "<td><input type='checkbox' class='cant-insc' data-id='" + s.id + "'" + checked + "></td>" +
          "<td><input type='text' class='cant-allergies' data-id='" + s.id + "' value=\"" + allergies.replace(/"/g,"&quot;") + "\" placeholder='Allergies alimentaires'></td>" +
          "<td>" + (reg ? "<span class='badge actif'>Inscrit</span>" : "<span class='badge attente'>Non inscrit</span>") + "</td>" +
        "</tr>";
      }).join("") +
      "</tbody></table>" +
      "<div class='insc-actions'><button type='button' class='btn primary' id='cantSaveBtn'>Enregistrer les inscriptions</button></div>" +
      "<h3 style='margin-top:20px;'>Menu du jour</h3>" +
      "<p style='color:var(--ink-soft);font-size:13px;'>Menu type : entrée + plat principal + dessert (varie selon le cycle et les allergies déclarées).</p>";

    document.getElementById("cantSaveBtn").onclick = () => {
      let count = 0;
      zone.querySelectorAll("input.cant-insc").forEach(cb => {
        const id = cb.getAttribute("data-id");
        const allergies = zone.querySelector("input.cant-allergies[data-id='" + id + "']").value;
        if(cb.checked){
          const existing = regs.find(r => r.studentId === id);
          if(existing){ existing.allergies = allergies; existing.inscrit = true; }
          else regs.push({studentId:id, inscrit:true, allergies:allergies});
          count++;
        } else {
          const idx = regs.findIndex(r => r.studentId === id);
          if(idx >= 0) regs.splice(idx, 1);
        }
      });
      showToast(count + " " + t("regis_toast_saved") + " — " + classe);
    };
  }

  classeSel.onchange = draw;
  draw();

  }
