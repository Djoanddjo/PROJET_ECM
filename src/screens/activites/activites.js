/* ============================================================================
   GESCOLA · Activités extrascolaires — clubs
   ============================================================================ */

/* =======================================================================
   ACTIVITÉS EXTRASCOLAIRES — CLUBS
   ======================================================================= */

// Clubs créés par la direction. Aucune donnée d'exemple : liste vide au départ.
const CLUBS = [];
let clubIdCounter = 1;
// Un élève ne peut appartenir qu'à un seul club à la fois (inscription gratuite).
const CLUB_MEMBERSHIPS = {}; // studentId -> clubId

function membersOfClub(clubId){
  return STUDENTS.filter(s => CLUB_MEMBERSHIPS[s.id] === clubId);
}

function clubAffiliationBlock(club){
  if(club.statutAffiliation === "validee"){
    return "<div class='club-affiliation'>" +
      "<span class='club-status-chip affilie'>Affilié — cotisation validée</span><br>" +
      "Cotisation : <strong>" + Number(club.montantCotisation).toLocaleString("fr-FR") + " FCFA</strong>" +
    "</div>";
  }
  if(club.statutAffiliation === "demandee"){
    return "<div class='club-affiliation'>" +
      "<span class='club-status-chip attente'>Demande d'affiliation en attente</span>" +
      "<div class='insc-grid' style='margin-top:8px;'>" +
        "<div class='insc-field'><label>Cotisation à fixer (FCFA)</label><input type='number' min='0' step='500' id='clubCotisation-" + club.id + "'></div>" +
      "</div>" +
      "<button type='button' class='btn primary' data-validate='" + club.id + "' style='font-size:11.5px;padding:7px 12px;margin-top:6px;'>Valider l'affiliation</button>" +
    "</div>";
  }
  return "<div class='club-affiliation'>" +
    "<span class='club-status-chip non'>Non affilié</span><br>" +
    "<button type='button' class='btn ghost' data-request='" + club.id + "' style='font-size:11.5px;padding:7px 12px;margin-top:4px;'>Demander une affiliation au compte de frais scolaire</button>" +
  "</div>";
}

function renderClubs(){
  const grid = document.getElementById("clubGrid");
  if(CLUBS.length === 0){
    grid.innerHTML = "<p style='color:var(--ink-soft);font-size:13px;'>" + t("club_no_clubs_created") + "</p>";
    return;
  }
  grid.innerHTML = CLUBS.map(club => {
    const members = membersOfClub(club.id);
    return "<div class='club-card'>" +
      "<h4>" + club.nom + "</h4>" +
      "<div class='club-resp'>Encadrant : " + club.responsable + "</div>" +
      "<div class='club-desc'>" + club.description + "</div>" +
      "<div class='club-comm'>Communication : messagerie interne du club + réunions en présentiel</div>" +
      clubAffiliationBlock(club) +
      "<div class='club-members'>👥 " + members.length + " élève(s) inscrit(s)" +
        (members.length ? " — " + members.map(m => m.nom + " " + m.prenom).join(", ") : "") +
      "</div>" +
    "</div>";
  }).join("");

  grid.querySelectorAll("button[data-request]").forEach(btn => {
    btn.onclick = () => {
      const club = CLUBS.find(c => c.id === btn.getAttribute("data-request"));
      club.statutAffiliation = "demandee";
      renderClubs();
      showToast(t("club_toast_demande_envoyee") + " « " + club.nom + " » " + t("club_toast_demande_envoyee_suffix"));
    };
  });
  grid.querySelectorAll("button[data-validate]").forEach(btn => {
    btn.onclick = () => {
      const club = CLUBS.find(c => c.id === btn.getAttribute("data-validate"));
      const montant = document.getElementById("clubCotisation-" + club.id).value;
      if(!montant || Number(montant) <= 0){ showToast(t("club_toast_montant_required")); return; }
      club.statutAffiliation = "validee";
      club.montantCotisation = montant;
      renderClubs();
      showToast(t("club_toast_affiliation_validee") + " « " + club.nom + " » " + t("club_toast_affiliation_validee_suffix") + " " + Number(montant).toLocaleString("fr-FR") + " FCFA.");
    };
  });
}

function renderClubInscription(){
  const classeSel = document.getElementById("clubClasseSelect");
  const eleveSel = document.getElementById("clubEleveSelect");
  const zone = document.getElementById("clubInscriptionZone");

  classeSel.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  function drawZone(){
    const roster = admittedStudentsInClasse(classeSel.value);
    if(roster.length === 0){
      eleveSel.innerHTML = "<option value=''>Aucun élève admis</option>";
      zone.innerHTML = "<p class='regis-empty'>" + t("activites_no_admitted_students_clubs") + "</p>";
      return;
    }
    eleveSel.innerHTML = roster.map(s => "<option value='" + s.id + "'>" + s.nom + " " + s.prenom + "</option>").join("");
    drawEleveZone(roster.find(s => s.id === eleveSel.value) || roster[0]);
  }

  function drawEleveZone(student){
    if(!student){ zone.innerHTML = ""; return; }
    const currentClubId = CLUB_MEMBERSHIPS[student.id];
    const currentClub = CLUBS.find(c => c.id === currentClubId);
    if(CLUBS.length === 0){
      zone.innerHTML = "<p style='color:var(--ink-soft);font-size:13px;'>" + t("activites_no_clubs_direction") + "</p>";
      return;
    }
    zone.innerHTML =
      (currentClub
        ? "<p style='font-size:13.5px;margin-bottom:10px;'>Club actuel de " + student.nom + " " + student.prenom + " : <strong>" + currentClub.nom + "</strong></p>"
        : "<p style='font-size:13.5px;margin-bottom:10px;color:var(--ink-soft);'>" + student.nom + " " + student.prenom + " n'est inscrit(e) dans aucun club.</p>") +
      "<div class='insc-grid'>" +
        "<div class='insc-field full'><label>Choisir un club</label><select id='clubChoiceSelect'>" +
          CLUBS.map(c => "<option value='" + c.id + "'" + (c.id === currentClubId ? " selected" : "") + ">" + c.nom + "</option>").join("") +
        "</select></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='button' class='btn primary' id='clubJoinBtn'>Rejoindre ce club (gratuit)</button></div>";

    document.getElementById("clubJoinBtn").onclick = () => {
      const clubId = document.getElementById("clubChoiceSelect").value;
      const club = CLUBS.find(c => c.id === clubId);
      CLUB_MEMBERSHIPS[student.id] = clubId;
      drawEleveZone(student);
      renderClubs();
      showToast(student.nom + " " + student.prenom + " a rejoint le club « " + club.nom + "  » — inscription gratuite.");
    };
  }

  classeSel.onchange = drawZone;
  eleveSel.onchange = () => {
    const roster = admittedStudentsInClasse(classeSel.value);
    drawEleveZone(roster.find(s => s.id === eleveSel.value));
  };

  drawZone();
}

function renderActivites(){
  renderBreadcrumb(document.getElementById("breadcrumbActivites"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_activites"), hash:null}
  ]);
  document.getElementById("backFromActivites").onclick = () => goBack("#/section/primaire");

  renderClubs();
  renderClubInscription();

  document.getElementById("clubForm").onsubmit = (e) => {
    e.preventDefault();
    const nom = document.getElementById("clubNom").value.trim();
    const responsable = document.getElementById("clubResponsable").value.trim();
    const description = document.getElementById("clubDescription").value.trim();
    if(!nom || !responsable || !description){
      showToast(t("activites_toast_nom_required"));
      return;
    }
    CLUBS.push({
      id: "CLUB" + (clubIdCounter++),
      nom, responsable, description,
      statutAffiliation: "non_demandee",
      montantCotisation: null
    });
    e.target.reset();
    renderClubs();
    renderClubInscription();
    showToast(t("activites_club_cree") + " « " + nom + " » " + t("activites_club_cree_suffix"));
  };

  showScreen("screen-activites");
}
