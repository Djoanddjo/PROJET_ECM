/* ============================================================================
   GESCOLA · Orientation scolaire : avis du conseil de classe
   ============================================================================ */

/* =======================================================================
   ORIENTATION SCOLAIRE
   Enregistrement des avis d'orientation issus du conseil de classe.
   ======================================================================= */
// Avis d'orientation enregistrés (persistant en localStorage).
const ORIENTATION_AVIS = [];
const OR_STORAGE_KEY = "gescola_orientation_v1";

function orLoad(){
  try{
    const a = JSON.parse(localStorage.getItem(OR_STORAGE_KEY) || "null");
    if(Array.isArray(a)) a.forEach(x => ORIENTATION_AVIS.push(x));
  }catch(e){ /* stockage indisponible : on démarre vide */ }
}
function orSave(){
  try{ localStorage.setItem(OR_STORAGE_KEY, JSON.stringify(ORIENTATION_AVIS)); }
  catch(e){ /* stockage indisponible : on ignore */ }
}

function renderOrientation(){
  renderBreadcrumb(document.getElementById("breadcrumbOrientation"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("secondaire_label"), hash:"#/section/secondaire"},
    {label:t("orientation_titre"), hash:null}
  ]);
  document.getElementById("backFromOrientation").onclick = () => goBack("#/section/secondaire");

  document.getElementById("orBadge").textContent = t("secondaire_badge") + " · Module 07";
  renderLetterhead(document.getElementById("orLetterhead"));

  // remplit la liste des séries proposées par la direction (réutilise SERIES)
  const serieSel = document.getElementById("or_serie");
  serieSel.innerHTML = "<option value=''>" + t("choisir") + "</option>" +
    (SERIES.length ? SERIES.map(s => "<option value='" + s.nom + "'>" + s.nom + "</option>").join("")
                   : "<option value='' disabled>" + t("series_no_configured") + "</option>");

  function renderList(){
    const cont = document.getElementById("orListContent");
    if(ORIENTATION_AVIS.length === 0){
      cont.innerHTML = "<p class='ens-sched-empty'>" + t("orientation_no_avis") + "</p>";
      return;
    }
    cont.innerHTML = ORIENTATION_AVIS.slice().reverse().map(a =>
      "<div class='ser-choice-line'>" +
        "<span><strong>" + a.eleve + "</strong> · " + a.classe + "</span>" +
        "<span>" + a.decision + (a.serie ? " → " + a.serie : "") + "</span>" +
      "</div>" +
      (a.avis ? "<p class='insc-auto-note' style='margin:0 0 12px;'>" + a.avis + "</p>" : "")
    ).join("");
  }

  const form = document.getElementById("orForm");
  form.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const eleve = (fd.get("eleve") || "").toString().trim();
    const decision = (fd.get("decision") || "").toString().trim();
    if(!eleve){ showToast(t("orientation_toast_nom_required")); return; }
    if(!decision){ showToast(t("orientation_toast_decision_required")); return; }
    ORIENTATION_AVIS.push({
      eleve: eleve,
      classe: (fd.get("classe_actuelle") || "").toString().trim() || "—",
      decision: decision,
      serie: (fd.get("serie") || "").toString().trim(),
      avis: (fd.get("avis") || "").toString().trim()
    });
    orSave();
    renderList();
    form.reset();
    showToast(t("orientation_toast_enregistre") + " " + eleve + " " + t("orientation_toast_enregistre_suffix"));
  };

  renderList();
  showScreen("screen-orientation");
}
