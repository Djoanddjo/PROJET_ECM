/* ============================================================================
   GESCOLA · Écran Paramètres : choix de la langue et du thème
   ============================================================================ */

/* Rendu de l'écran paramètres */
function renderSettings(){
  applyLanguage();
  // langues
  const lo = document.getElementById("langOptions");
  if(lo){
    lo.innerHTML = "";
    LANGS.forEach(l => {
      const b = document.createElement("button");
      b.className = "lang-opt" + (l.code === currentLang ? " selected" : "");
      b.innerHTML = "<span class='flag'>" + l.flag + "</span><span>" + l.name + "</span>";
      b.addEventListener("click", () => setLang(l.code));
      lo.appendChild(b);
    });
  }
  // thèmes
  const to = document.getElementById("themeOptions");
  if(to){
    to.innerHTML = "";
    const rawLabels = t("themes");
    const labels = (rawLabels && typeof rawLabels === "object") ? rawLabels : {};
    THEMES.forEach(th => {
      const lab = labels[th.id] || [th.id, ""];
      const b = document.createElement("button");
      b.className = "theme-opt" + (th.id === currentTheme ? " selected" : "");
      b.innerHTML =
        "<span class='theme-swatch " + th.swatch + "'></span>" +
        "<span><span class='theme-label'>" + lab[0] + "</span>" +
        "<span class='theme-desc'>" + (lab[1]||"") + "</span></span>" +
        "<span class='theme-check'>✓</span>";
      b.addEventListener("click", () => setTheme(th.id));
      to.appendChild(b);
    });
  }
}
