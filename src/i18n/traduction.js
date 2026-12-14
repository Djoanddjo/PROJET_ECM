/* ============================================================================
   GESCOLA · Moteur de traduction : tp(), t(), getContent(), applyLanguage()…
   ============================================================================ */

const RTL_LANGS = ["ar"];

/* Traduit une phrase française vers la langue courante (retourne l'original si absent) */
function tp(frText){
  if(currentLang === "fr") return frText;
  const key = (frText || "").trim();
  const entry = PHRASES[key];
  if(entry && entry[currentLang]) return entry[currentLang];
  return frText;
}

function t(key){ return I18N[currentLang]?.[key] ?? I18N.fr[key] ?? ""; }

function getContent(key){
  return CONTENT_I18N[currentLang]?.[key] ?? CONTENT_I18N.fr[key] ?? "";
}

/* Traduit tous les textes répétés de l'interface via le dictionnaire PHRASES.
   On mémorise le texte français d'origine dans data-fr pour pouvoir re-traduire
   à chaque changement de langue sans perdre l''original. */
const STATIC_TEXTS = {
  ".hero .eyebrow": "hero_eyebrow",
  ".hero h1": "hero_h1",
   ".hero .lede": "hero_lede",
  ".insc-fieldset > legend": "insc_fieldset_legend",
  ".insc-field > label": "insc_field_label",
  ".doc-card h4": "doc_card_h4",
  ".doc-card .doc-sub": "doc_card_sub",
  ".doc-role-tag": "doc_role_tag",
  ".doc-upload-label": "doc_upload_label",
  ".biblio-presentiel": "biblio_presentiel",
  ".comm-call-panel h4": "comm_call_panel_h4",
  ".comm-call-note": "comm_call_note",
  ".comm-translate-note": "comm_translate_note",
  ".insc-upload-label": "insc_upload_label",
  ".actions-row .btn": "actions_row_btn",
  ".card-block > h4": "card_block_h4",
  ".card-block .feature-list-head h4": "feature_list_head_h4",
  "footer .wrap span": "footer_span",
  ".stats h3": "stats_h3"
};

/* Traduit les boutons retour : chaque écran a son propre bouton dédié. */
function translateBackButtons(){
  const map = {
    "backFromSettings": "back_home",
    "backFromSection": "back_section",
    "backFromModule": "back_module",
    "backFromFeature": "back_feature",
    "backFromInscription": "back_inscription",
    "backFromRegistre": "back_registre",
    "backFromEmploi": "back_emploi",
    "backFromNotes": "back_notes",
    "backFromComm": "back_comm",
    "backFromFrais": "back_frais",
    "backFromSante": "back_sante",
    "backFromActivites": "back_activites",
    "backFromBiblio": "back_biblio",
    "backFromEnseignants": "back_enseignants",
    "backFromSeries": "back_series",
    "backFromExamens": "back_examens",
    "backFromOrientation": "back_orientation",
    "backFromDiscipline": "back_discipline",
    "backFromVie": "back_vie",
    "backFromStats": "back_stats"
  };
  Object.entries(map).forEach(([id, key]) => {
    const el = document.getElementById(id);
    if(el) el.textContent = t(key);
  });
  document.querySelectorAll(".btn-back[onclick^=\"navigate('#/section/superieur\"]").forEach(el => {
    el.textContent = t("back_retour");
  });
}

/* Applique la langue : traductions + sens d'écriture */
function applyLanguage(){
  document.documentElement.lang = currentLang;
  document.documentElement.dir  = RTL_LANGS.includes(currentLang) ? "rtl" : "ltr";
  document.body.setAttribute("data-lang", currentLang);
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if(I18N[currentLang] && I18N[currentLang][key] !== undefined) el.textContent = t(key);
  });
  // page title
  if(document.title) document.title = t("page_title");
  // header / hero
  const tag = document.querySelector(".brand .tagline"); if(tag) tag.textContent = t("tagline");
  const sbl = document.getElementById("settingsBtnLabel"); if(sbl) sbl.textContent = t("settings_btn");
  const eb  = document.querySelector(".hero .eyebrow");    if(eb)  eb.textContent  = t("hero_eyebrow");
  const h1  = document.querySelector(".hero h1");          if(h1)  h1.textContent  = t("hero_h1");
  const lede = document.querySelector(".hero .lede");       if(lede) lede.textContent = t("hero_lede");
  const footText = document.querySelector("footer .wrap span:first-child"); if(footText) footText.textContent = t("footer_text");
  const footLevels = document.querySelector("footer .wrap span:last-child"); if(footLevels) footLevels.textContent = t("footer_levels");
  // textes statiques identifiés par sélecteur
  Object.entries(STATIC_TEXTS).forEach(([sel, key]) => {
    if(t(key) === "") return;
    document.querySelectorAll(sel).forEach(el => {
      if(!el.hasAttribute("data-i18n")) {
        if(el.tagName === "LABEL" && el.querySelector("input, select, textarea, button")) return;
        el.textContent = t(key);
      }
    });
  });
  translateBackButtons();
  // traduction généralisée par correspondance de phrases (titres, descriptions, légendes, libellés…)
  applyPhraseTranslations();
}

/* Traduit tous les textes répétés de l'interface via le dictionnaire PHRASES.
   On mémorise le texte français d'origine dans data-fr pour pouvoir re-traduire
   à chaque changement de langue sans perdre l'original. */
function applyPhraseTranslations(){
  const sel = ".btn-back, .btn[data-action], .card-block > h4, " +
               ".card-block .feature-list-head h4, " +
               ".insc-fieldset > legend, " +
               ".insc-field > label, .doc-card h4, .doc-card .doc-sub, .doc-role-tag, " +
               ".doc-upload-label, .biblio-presentiel, .notes-teacher-tag, " +
               ".comm-call-panel h4, .comm-call-note, .comm-translate-note, " +
               ".regis-toolbar label, .insc-upload-label, .actions-row .btn, " +
               ".stats h3, " +
               "footer .wrap span, .hero .lede, .screen .idx-badge";
  document.querySelectorAll(sel).forEach(el => {
    // ne pas écraser les éléments déjà gérés par data-i18n
    if(el.hasAttribute("data-i18n")) return;
    // #activateAllBtn est traduit dynamiquement ailleurs (état activé/désactivé)
    if(el.id === "activateAllBtn") return;
    // ne pas modifier un <label> qui contient un contrôle de formulaire (on détruirait le/les enfants)
    if(el.tagName === "LABEL" && el.querySelector("input, select, textarea, button")) return;
    if(!el.dataset.fr) el.dataset.fr = el.textContent.trim();
    el.textContent = tp(el.dataset.fr);
  });
}
