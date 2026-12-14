/* ============================================================================
   GESCOLA · Page de bienvenue de l'établissement
   Affichée 3 secondes après « Appliquer », puis ouverture du tableau de bord Admin.
   ============================================================================ */

const WELCOME_DELAY_MS = 3000;
let welcomeTimer = null;

function renderBienvenue(key){
  const id = getIdentity(key);
  const root = document.getElementById("welcomeRoot");
  clearTimeout(welcomeTimer);

  root.innerHTML =
    "<div class='welcome-card'>" +
      (id.logo ? "<img class='welcome-logo' alt=''>" : "") +
      "<p class='welcome-name'>" + cfgEsc(id.nom) + "</p>" +
      (id.slogan ? "<p class='welcome-sub'>" + cfgEsc(id.slogan) + "</p>" : "") +
      (id.image ? "<img class='welcome-photo' alt=''>" : "<div class='welcome-photo welcome-photo-empty'>🏫</div>") +
      "<h1 class='welcome-msg'>" + cfgEsc(id.bienvenue) + "</h1>" +
      "<div class='welcome-bar' aria-hidden='true'><i></i></div>" +
      "<p class='welcome-sub'>Ouverture du tableau de bord…</p>" +
    "</div>";
  if(id.logo) root.querySelector(".welcome-logo").src = id.logo;
  if(id.image) root.querySelector(".welcome-photo").src = id.image;

  // relance l'animation de la barre de progression
  const bar = root.querySelector(".welcome-bar i");
  bar.style.animationDuration = WELCOME_DELAY_MS + "ms";

  showScreen("screen-bienvenue");

  welcomeTimer = setTimeout(() => {
    // on n'ouvre le tableau de bord que si l'admin est toujours sur la page de bienvenue
    if((window.location.hash || "").indexOf("#/bienvenue/") === 0) navigate("#/admin/" + key);
  }, WELCOME_DELAY_MS);
}
