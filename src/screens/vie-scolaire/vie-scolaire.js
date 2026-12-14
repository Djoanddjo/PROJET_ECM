/* ============================================================================
   GESCOLA · Vie scolaire (Secondaire)
   ============================================================================ */

/* =======================================================================
   VIE SCOLAIRE (Secondaire — Module 10)
   ======================================================================= */
const VIE_CLUBS = [];
const VIE_EVENTS = [];
let vieClubCounter = 1, vieEventCounter = 1;

function renderVie(){
  renderBreadcrumb(document.getElementById("breadcrumbVie"), [
    {label:"Accueil", hash:"#/"},
    {label:"Secondaire", hash:"#/section/secondaire"},
    {label:"Vie scolaire", hash:null}
  ]);
  document.getElementById("backFromVie").onclick = () => goBack("#/section/secondaire");
  document.getElementById("vieBadge").textContent = t("secondaire_badge") + " · " + t("module_features");
  renderLetterhead(document.getElementById("vieLetterhead"));

  function renderClubs(){
    const el = document.getElementById("vieClubList");
    el.innerHTML = VIE_CLUBS.length === 0
      ? "<p class='regis-empty'>" + t("activites_no_clubs_created") + "</p>"
      : VIE_CLUBS.map(c =>
          "<div class='ser-choice-line'><span><strong>" + c.nom + "</strong>" + (c.resp ? " · " + c.resp : "") + "</span><span>" + (c.jour || "—") + "</span></div>"
        ).join("");
  }
  function renderEvents(){
    const el = document.getElementById("vieEventList");
    el.innerHTML = VIE_EVENTS.length === 0
      ? "<p class='regis-empty'>" + t("vie_no_events") + "</p>"
      : VIE_EVENTS.slice().reverse().map(ev =>
          "<div class='ser-choice-line'><span><strong>" + ev.nom + "</strong></span><span>" + (ev.date || "—") + (ev.lieu ? " · " + ev.lieu : "") + "</span></div>"
        ).join("");
  }

  document.getElementById("vieClubForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = document.getElementById("vieClubNom").value.trim();
    if(!nom){ showToast(t("vie_toast_nom_required")); return; }
    VIE_CLUBS.push({id:"CL"+(vieClubCounter++), nom, resp: document.getElementById("vieClubResp").value.trim(), jour: document.getElementById("vieClubJour").value.trim()});
    e.target.reset(); renderClubs(); showToast(t("activites_toast_club_ajoute"));
  };
  document.getElementById("vieEventForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = document.getElementById("vieEventNom").value.trim();
    if(!nom){ showToast(t("vie_toast_event_required")); return; }
    VIE_EVENTS.push({id:"EV"+(vieEventCounter++), nom, date: document.getElementById("vieEventDate").value, lieu: document.getElementById("vieEventLieu").value.trim()});
    e.target.reset(); renderEvents(); showToast(t("vie_toast_event_programme"));
  };

  renderClubs(); renderEvents();
  showScreen("screen-vie");
}
