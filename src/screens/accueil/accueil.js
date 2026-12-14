/* ============================================================================
   GESCOLA · Écran d'accueil : construction du menu et effet 3D
   ============================================================================ */

/* ---- construction du menu principal ---- */
function buildHomeMenu(){
  const grid = document.getElementById("menuGrid");
  grid.innerHTML = "";
  SECTION_ORDER.forEach((key, i) => {
    const s = DATA[key];
    const count = activeModuleCount(key);
    const card = document.createElement("button");
    card.className = "menu-card " + key;
    card.setAttribute("aria-label", tp("Ouvrir l'espace") + " " + getContent(key + "_label"));
    card.innerHTML =
      "<span class='count'>" + count + " " + tp("modules") + "</span>" +
      "<span class='num'>" + s.num + "</span>" +
      "<h2>" + getContent(key + "_label").toUpperCase() + "</h2>" +
      "<p class='sub'>" + getContent(key + "_sub") + "</p>" +
      "<span class='cta' data-fr=\"Ouvrir l'espace\">" + tp("Ouvrir l'espace") + " <span class='arrow'>→</span></span>";
    card.addEventListener("click", () => {
      const session = getSession();
      navigate(session && session.cat === key
        ? (getAppliedConfiguration(key) ? "#/section/" + key : "#/config/" + key)
        : "#/login/" + key);
    });
    grid.appendChild(card);
  });
  enable3DTilt();
}

/* ---- effet 3D brillant : inclinaison des cartes selon le curseur ---- */
function enable3DTilt(){
  const cards = document.querySelectorAll(".menu-card");
  cards.forEach(card => {
    if(card.dataset.tilt) return;
    card.dataset.tilt = "1";
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;   // 0..1
      const py = (e.clientY - r.top) / r.height;   // 0..1
      const rotY = (px - 0.5) * 18;   // gauche/droite
      const rotX = (0.5 - py) * 16;   // haut/bas
      card.style.transform =
        "perspective(900px) rotateX(" + rotX + "deg) rotateY(" + rotY +
        "deg) translateY(-10px) scale(1.04)";
      // halo lumineux suivant le curseur
      card.style.background = card.style.background; // keep gradient
      card.style.setProperty("--mx", (px*100) + "%");
      card.style.setProperty("--my", (py*100) + "%");
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
    });
  });
}
