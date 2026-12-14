/* ============================================================================
   GESCOLA · Amorçage : écouteurs globaux puis premier rendu (à charger EN DERNIER)
   ============================================================================ */

window.addEventListener("hashchange", render);
document.getElementById("brandHome").addEventListener("click", goHome);
document.getElementById("brandHome").addEventListener("keypress", e => { if(e.key==="Enter") goHome(); });
document.getElementById("backFromSection").addEventListener("click", goCatalogues);

document.querySelectorAll(".actions-row .btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const action = btn.dataset.action;
    const msgs = {
      ajouter: "Démonstration — formulaire d'ajout non connecté à une base de données.",
      exporter: "Démonstration — export PDF/Excel non connecté à une base de données.",
      imprimer: "Démonstration — impression non connectée à une base de données."
    };
    showToast(msgs[action] || "Démonstration.");
  });
});

const _cfgBtn = document.getElementById("cfgFromSection");
if(_cfgBtn) _cfgBtn.addEventListener("click", () => navigate("#/config/" + (window.__secKey || "primaire")));
const _logoutBtn = document.getElementById("logoutBtn");
if(_logoutBtn) _logoutBtn.addEventListener("click", logout);

/* init au chargement */
applyTheme();
applyLanguage();
const _sbtn = document.getElementById("settingsBtn");
if(_sbtn) _sbtn.addEventListener("click", () => navigate("#/parametres"));
const _sback = document.getElementById("backFromSettings");
if(_sback) _sback.addEventListener("click", goCatalogues);

buildHomeMenu();
serLoad();
orLoad();
render();
