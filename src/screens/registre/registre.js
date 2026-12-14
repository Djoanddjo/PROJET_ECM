/* ============================================================================
   GESCOLA · Registre numérique de classe
   ============================================================================ */

/* =======================================================================
   REGISTRE NUMÉRIQUE DE CLASSE
   ======================================================================= */

// état de présence saisi manuellement, conservé par classe pendant la session
const registreState = {};
function getRegistreState(classe, count){
  if(!registreState[classe] || registreState[classe].eleves.length !== count){
    registreState[classe] = {
      eleves: new Array(count).fill(null).map(() => ({statut:"", justification:""})),
      lecon: {matiere:"", theme:"", heureDebut:"", heureFin:"", effectue:false, observations:""}
    };
  }
  return registreState[classe];
}

function renderRegistre(){
  renderBreadcrumb(document.getElementById("breadcrumbRegistre"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_registre"), hash:null}
  ]);
  document.getElementById("backFromRegistre").onclick = () => goBack("#/section/primaire");

  const select = document.getElementById("regisClasseSelect");
  select.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  document.getElementById("regisDate").textContent =
    "📅 " + new Date().toLocaleDateString("fr-FR", {weekday:"long", day:"2-digit", month:"long", year:"numeric"});

  function draw(classe){
    const cfg = CLASSES_CONFIG.find(c => c.classe === classe);
    const roster = admittedStudentsInClasse(classe);
    const st = getRegistreState(classe, roster.length);

    // en-tête : entièrement automatique (établissement + classe + titulaire configurés
    // par le futur module de configuration générale de l'établissement)
    const etabBlock = isEtablissementConfigured()
      ? "<div class='insc-logo'>" + ETABLISSEMENT.initiales + "</div>" +
        "<div class='insc-etab'><h2>" + ETABLISSEMENT.nom + "</h2><div class='insc-meta'>" +
          "<span>🌐 " + ETABLISSEMENT.siteWeb + "</span>" +
          ETABLISSEMENT.contacts.map(c => "<span>📞 " + c + "</span>").join("")
      : "<div class='insc-logo insc-logo-empty'>🏫</div>" +
        "<div class='insc-etab'><h2>" + t("etab_non_configure") + "</h2><div class='insc-meta'>" +
          "<span>" + t("etab_a_renseigner_module") + "</span>";

    document.getElementById("regisLetterhead").innerHTML =
      etabBlock +
          "<span class='regis-tag'>🏫 " + t("regis_tag_classe") + " " + cfg.classe + "</span>" +
          "<span class='regis-tag'>👩‍🏫 " + t("regis_tag_titulaire") + " " + (cfg.titulaire || t("regis_tag_titulaire_fallback")) + "</span>" +
          "<span class='regis-tag'>👥 " + t("regis_tag_effectif") + " " + roster.length + " " + t("regis_tag_eleves") + "</span>" +
        "</div>" +
      "</div>";

    // fiche de présence des élèves, sous forme de liste — saisie manuelle
  const list = document.getElementById("regisAttendanceList");
  if(roster.length === 0){
    list.innerHTML = "<li class='regis-empty'>" + t("regis_no_admitted_students") + " " + classe + "</li>";
  } else {
    list.innerHTML = roster.map((s, i) => {
      const st_i = st.eleves[i];
      const mk = (val, label) =>
        "<label><input type='radio' name='pres_" + i + "' value='" + val + "'" + (st_i.statut===val?" checked":"") + "> " + t(label) + "</label>";
      return "<li class='regis-eleve-item'>" +
        "<span class='regis-name'>" + s.nom + " " + s.prenom + "</span>" +
        "<div class='regis-status-group'>" + mk("present","regis_present") + mk("absent","regis_absent") + mk("retard","regis_retard") + "</div>" +
        "<input type='text' placeholder='" + t("regis_justification_placeholder") + "' value=\"" + (st_i.justification||"").replace(/"/g,"&quot;") + "\" data-idx='" + i + "'>" +
      "</li>";
    }).join("");

      list.querySelectorAll("input[type=radio]").forEach(r => {
        r.addEventListener("change", (e) => {
          const i = parseInt(e.target.name.split("_")[1], 10);
          st.eleves[i].statut = e.target.value;
        });
      });
      list.querySelectorAll("input[type=text]").forEach(inp => {
        inp.addEventListener("input", (e) => {
          const i = parseInt(e.target.getAttribute("data-idx"), 10);
          st.eleves[i].justification = e.target.value;
        });
      });
    }

    // note de présence de l'enseignant pour la leçon — saisie manuelle
    document.getElementById("regisMatiere").value = st.lecon.matiere;
    document.getElementById("regisTheme").value = st.lecon.theme;
    document.getElementById("regisHeureDebut").value = st.lecon.heureDebut;
    document.getElementById("regisHeureFin").value = st.lecon.heureFin;
    document.getElementById("regisEffectue").checked = st.lecon.effectue;
    document.getElementById("regisObservations").value = st.lecon.observations;

    document.getElementById("regisMatiere").oninput = e => st.lecon.matiere = e.target.value;
    document.getElementById("regisTheme").oninput = e => st.lecon.theme = e.target.value;
    document.getElementById("regisHeureDebut").onchange = e => st.lecon.heureDebut = e.target.value;
    document.getElementById("regisHeureFin").onchange = e => st.lecon.heureFin = e.target.value;
    document.getElementById("regisEffectue").onchange = e => st.lecon.effectue = e.target.checked;
    document.getElementById("regisObservations").oninput = e => st.lecon.observations = e.target.value;
  }

  draw(select.value || CLASSES_CONFIG[0].classe);
  select.onchange = () => draw(select.value);

  document.getElementById("regisSaveBtn").onclick = () => {
    const classe = select.value;
    const roster = admittedStudentsInClasse(classe);
    const st = getRegistreState(classe, roster.length);
    const missing = st.eleves.filter(e => !e.statut).length;
    if(missing > 0){
      showToast(missing + " " + t("regis_toast_missing_status"));
      return;
    }
    if(!st.lecon.matiere || !st.lecon.theme || !st.lecon.heureDebut || !st.lecon.heureFin){
      showToast(t("regis_toast_complete_fields"));
      return;
    }
    if(!st.lecon.effectue){
      showToast(t("regis_toast_certify"));
      return;
    }
    showToast(t("regis_toast_save") + " " + document.getElementById("regisDate").textContent.replace("📅 ", "") + " " + t("regis_toast_saved") + " " + classe + ".");
  };

  document.getElementById("regisPrintBtn").onclick = () => window.print();

  showScreen("screen-registre");
}
