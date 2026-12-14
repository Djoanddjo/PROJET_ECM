/* ============================================================================
   GESCOLA · Préférences utilisateur : langue et thème courants (état + application)
   ============================================================================ */

/* =======================================================================
   PARAMÈTRES : LANGUE + THÈME DE FOND D'ÉCRAN  (deux fonctions actives)
   ======================================================================= */
const LANGS = [
  {code:"fr", flag:"🇫🇷", name:"Français"},
  {code:"en", flag:"🇬🇧", name:"English"},
  {code:"es", flag:"🇪🇸", name:"Español"},
  {code:"zh", flag:"🇨🇳", name:"中文"},
  {code:"ar", flag:"🇸🇦", name:"العربية"},
  {code:"pt", flag:"🇵🇹", name:"Português"},
  {code:"de", flag:"🇩🇪", name:"Deutsch"},
  {code:"it", flag:"🇮🇹", name:"Italiano"},
  {code:"ru", flag:"🇷🇺", name:"Русский"},
  {code:"hi", flag:"🇮🇳", name:"हिन्दी"}
];

const THEMES = [
  {id:"ice-futur",  swatch:"sw-ice-futur"},
  {id:"blanc-or",   swatch:"sw-blanc-or"},
  {id:"blanc-bleu", swatch:"sw-blanc-bleu"},
  {id:"noir-or",    swatch:"sw-noir-or"},
  {id:"vert-or",    swatch:"sw-vert-or"},
  {id:"violet-argent", swatch:"sw-violet-argent"},
  {id:"marine-cuivre", swatch:"sw-marine-cuivre"}
];

let currentLang = localStorage.getItem("gescola_lang");
if(!currentLang){
  const browserLang = (navigator.language || navigator.userLanguage || "fr").split("-")[0].toLowerCase();
  currentLang = I18N[browserLang] ? browserLang : "fr";
}
let currentTheme = localStorage.getItem("gescola_theme") || "ice-futur";
if(!I18N[currentLang]) currentLang = "fr";
if(!THEMES.some(t => t.id === currentTheme)) currentTheme = "ice-futur";

/* Applique le thème de fond d'écran */
function applyTheme(){
  document.body.setAttribute("data-theme", currentTheme);
  if(window.refreshBg3d) setTimeout(refreshBg3d, 0);
}

function setLang(code){
  if(!I18N[code]) return;
  currentLang = code;
  localStorage.setItem("gescola_lang", code);
  applyLanguage();
  // reconstruire le menu principal (labels de niveaux traduits)
  if(typeof buildHomeMenu === "function") buildHomeMenu();
  // re-rendre l'écran courant pour traduire ses contenus dynamiques
  if(typeof render === "function") render();
  renderSettings();
  if(typeof showToast === "function") showToast(t("lang_title") + " · " + LANGS.find(l=>l.code===code).name);
}

function setTheme(id){
  if(!THEMES.some(t => t.id === id)) return;
  currentTheme = id;
  localStorage.setItem("gescola_theme", id);
  applyTheme();
  renderSettings();
  const th = t("themes")[id];
  if(typeof showToast === "function") showToast((th ? th[0] : id));
}
