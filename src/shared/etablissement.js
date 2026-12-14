/* ============================================================================
   GESCOLA · Identité de l'établissement et en-tête imprimable (letterhead)
   ============================================================================ */

// Renseigné automatiquement par la configuration de l'administrateur
// (étape « Identité de l'établissement », voir applyEtablissementIdentity ci-dessous).
// Aucune donnée d'exemple : tant qu'il n'est pas configuré, l'en-tête l'indique.
const ETABLISSEMENT = {
  nom: "",
  initiales: "",
  siteWeb: "",
  email: "",
  logo: "",
  contacts: []
};

const WELCOME_DEFAULT = "Bienvenue dans GESCOLA, votre éducation, notre priorité";
const DEFAULT_COLORS = {c1:"#1b2742", c2:"#c9a24b", c3:"#3aa0ff"};
const IMG_DATA_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/;

/** Identité saisie par l'admin pour un niveau (null si aucune configuration appliquée). */
function getIdentity(cat){
  const cfg = getAppliedConfiguration(cat);
  if(!cfg) return null;
  const f = cfg.fields || {};
  const img = v => (typeof v === "string" && IMG_DATA_RE.test(v)) ? v : "";
  return {
    nom: (f["id-nom"] || "").trim(),
    email: (f["id-email"] || "").trim(),
    contacts: (f["id-contacts"] || "").split(/\n+/).map(s => s.trim()).filter(Boolean),
    couleurs: {c1:f["id-c1"] || DEFAULT_COLORS.c1, c2:f["id-c2"] || DEFAULT_COLORS.c2, c3:f["id-c3"] || DEFAULT_COLORS.c3},
    site: (f["id-site"] || "").trim(),
    tel: (f["id-tel"] || "").trim(),
    slogan: (f["id-slogan"] || "").trim(),
    logo: img(f["id-logo"]),
    image: img(f["id-image"]),
    bienvenue: (f["id-welcome"] || "").trim() || WELCOME_DEFAULT
  };
}

/** Pousse l'identité du niveau dans ETABLISSEMENT (en-têtes imprimables) et dans les variables CSS --etab-*. */
function applyEtablissementIdentity(cat){
  const id = getIdentity(cat), css = document.documentElement.style;
  if(!id || !id.nom){
    Object.assign(ETABLISSEMENT, {nom:"", initiales:"", email:"", logo:"", siteWeb:"", slogan:"", contacts:[]});
    ["--etab-1","--etab-2","--etab-3"].forEach(v => css.removeProperty(v));
    return null;
  }
  Object.assign(ETABLISSEMENT, {
    nom: id.nom,
    initiales: id.nom.split(/\s+/).filter(w => w.length > 2 || /^[A-ZÀ-Ý]/.test(w)).map(w => w[0]).join("").slice(0, 3).toUpperCase() || id.nom.slice(0, 2).toUpperCase(),
    email: id.email, logo: id.logo, siteWeb: id.site, slogan: id.slogan,
    contacts: [id.tel].concat(id.contacts).filter((c, i, a) => c && a.indexOf(c) === i)
  });
  css.setProperty("--etab-1", id.couleurs.c1);
  css.setProperty("--etab-2", id.couleurs.c2);
  css.setProperty("--etab-3", id.couleurs.c3);
  return id;
}

function isEtablissementConfigured(){
  return !!ETABLISSEMENT.nom;
}

function renderLetterhead(el){
  if(!isEtablissementConfigured()){
    el.innerHTML =
      "<div class='insc-logo insc-logo-empty'>🏫</div>" +
      "<div class='insc-etab'>" +
        "<h2>" + t("etab_non_configure") + "</h2>" +
        "<div class='insc-meta'><span>" + t("etab_a_renseigner_module") + "</span></div>" +
      "</div>";
    return;
  }
  const logo = ETABLISSEMENT.logo
    ? "<div class='insc-logo'><img src='" + cfgEsc(ETABLISSEMENT.logo) + "' alt='' style='max-width:100%;max-height:100%;object-fit:contain'></div>"
    : "<div class='insc-logo'>" + cfgEsc(ETABLISSEMENT.initiales) + "</div>";
  el.innerHTML =
    logo +
    "<div class='insc-etab'>" +
      "<h2>" + cfgEsc(ETABLISSEMENT.nom) + "</h2>" +
      "<div class='insc-meta'>" +
        (ETABLISSEMENT.siteWeb ? "<span>🌐 " + cfgEsc(ETABLISSEMENT.siteWeb) + "</span>" : "") +
        (ETABLISSEMENT.email ? "<span>✉ " + cfgEsc(ETABLISSEMENT.email) + "</span>" : "") +
        ETABLISSEMENT.contacts.map(c => "<span>📞 " + cfgEsc(c) + "</span>").join("") +
      "</div>" +
    "</div>";
}
