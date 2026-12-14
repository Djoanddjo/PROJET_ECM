/* ============================================================================
   GESCOLA · Authentification administrateur : stockage, session, e-mail, configuration appliquée
   ============================================================================ */

/* =======================================================================
   AUTHENTIFICATION ADMINISTRATEUR  (par catégorie : primaire / secondaire / superieur)
   -----------------------------------------------------------------------
   • Un clic sur une catégorie ouvre #/login/<categorie>.
   • Si aucun administrateur n'existe pour cette catégorie : formulaire de CRÉATION
     (c'est la seule façon de créer un compte). Sinon : formulaire de CONNEXION.
   • Email = nom + "@" + domaine + ".cm"   (ex. : direction@ecole-bessengue.cm)
   • Mot de passe : tous les caractères sont acceptés (lettres, chiffres, espaces,
     symboles, accents, emojis…), aucune troncature, aucun "trim".
   • Œil = afficher / masquer le mot de passe.
   • Rappel : si la case est cochée, email + mot de passe sont mémorisés sur
     l'appareil et pré-remplis aux connexions suivantes.
   Stockage (maquette sans serveur) : localStorage / sessionStorage du navigateur.
   ======================================================================= */
const AUTH_KEYS = {
  admins:"gescola_admins_v1",        // {cat:{email,salt,hash,created}}
  remember:"gescola_remember_v1",    // {cat:{email,pw64}}
  session:"gescola_session_v1",      // sessionStorage : {cat,email}
  lastcat:"gescola_lastcat_v1",
  configuration:"gescola_configuration_v1",
  configDraft:"gescola_configuration_draft_v1"
};
const _memStore = {};
function lsGet(k, def){
  try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; }
  catch(e){ return (_memStore[k] !== undefined) ? _memStore[k] : def; }
}
function lsSet(k, v){
  try{ localStorage.setItem(k, JSON.stringify(v)); }
  catch(e){ _memStore[k] = v; }
}
function getAppliedConfiguration(sectionKey){
  return lsGet(AUTH_KEYS.configuration, {})[sectionKey] || null;
}
function getConfigDraft(sectionKey){
  const drafts = lsGet(AUTH_KEYS.configDraft, {});
  return drafts[sectionKey] || getAppliedConfiguration(sectionKey) || {fields:{}, modules:[]};
}
function isModuleEnabled(sectionKey, subKey, idx){
  const config = getAppliedConfiguration(sectionKey);
  return !!config && Array.isArray(config.modules) && config.modules.includes(moduleKey(sectionKey, subKey, idx));
}
function activeModuleCount(sectionKey){
  const section = DATA[sectionKey];
  const groups = section.modules ? [{subKey:null, modules:section.modules}] :
    Object.entries(section.subs).map(([subKey, sub]) => ({subKey, modules:sub.modules}));
  return groups.reduce((total, group) => total + group.modules.reduce((count, _, idx) =>
    count + (isModuleEnabled(sectionKey, group.subKey, idx) ? 1 : 0), 0), 0);
}
function getSession(){
  try{ const v = sessionStorage.getItem(AUTH_KEYS.session); return v ? JSON.parse(v) : null; }
  catch(e){ return _memStore[AUTH_KEYS.session] || null; }
}
function setSession(s){
  try{
    if(s) sessionStorage.setItem(AUTH_KEYS.session, JSON.stringify(s));
    else sessionStorage.removeItem(AUTH_KEYS.session);
  }catch(e){ _memStore[AUTH_KEYS.session] = s; }
}

/* ---- email = nom + @ + domaine + .cm ---- */
const EMAIL_TLD = ".cm";
function cleanDomain(d){ return (d || "").trim().toLowerCase().replace(/\.cm$/, ""); }
function buildEmail(nom, dom){ return (nom || "").trim().toLowerCase() + "@" + cleanDomain(dom) + EMAIL_TLD; }
function checkEmailParts(nom, dom){
  nom = (nom || "").trim().toLowerCase(); dom = cleanDomain(dom);
  if(!nom) return "Saisissez le nom de l'adresse (avant le @).";
  if(!/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(nom)) return "Le nom ne peut contenir que des lettres, chiffres, point, tiret ou underscore (sans espace ni accent).";
  if(!dom) return "Saisissez le domaine (par exemple : ecole-bessengue).";
  if(!/^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/.test(dom)) return "Le domaine n'est pas valide (lettres, chiffres et tirets uniquement).";
  return "";
}
function splitEmail(email){
  const m = /^([^@]+)@(.+)\.cm$/.exec(email || "");
  return m ? {nom:m[1], dom:m[2]} : {nom:"", dom:""};
}

function pwStrength(p){
  if([...p].length < 8) return 0;
  let s = 1;
  if([...p].length >= 12) s++;
  const cls = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length;
  if(cls >= 3) s++;
  if(cls === 4 && [...p].length >= 10) s++;
  return Math.min(4, s);
}
const PW_LABELS = ["Minimum 8 caractères", "Faible", "Moyen", "Bon", "Excellent"];

function getAdmins(){ return lsGet(AUTH_KEYS.admins, {}); }
function getRemember(key){ const r = lsGet(AUTH_KEYS.remember, {}); return r[key] || null; }
function setRemember(key, email, pw){
  const r = lsGet(AUTH_KEYS.remember, {});
  if(email === null) delete r[key]; else r[key] = {email:email, pw64:b64enc(pw)};
  lsSet(AUTH_KEYS.remember, r);
}

function updateAuthUI(){
  const s = getSession();
  const b = document.getElementById("logoutBtn");
  if(!b) return;
  b.hidden = !s;
  if(s) b.title = s.email;
}
function logout(){
  setSession(null);
  updateAuthUI();
  showToast("Vous êtes déconnecté.");
  navigate("#/");
}

function openSession(key, email, remember, pw, extra){
  if(remember) setRemember(key, email, pw); else setRemember(key, null);
  setSession(Object.assign({cat:key, email:email}, extra || {}));
  try{ sessionStorage.setItem(AUTH_KEYS.lastcat, key); }catch(e){}
  updateAuthUI();
  const idn = (typeof getIdentity === "function") ? getIdentity(key) : null;
  if(extra && extra.role){ navigate("#/section/" + key); return; }   // compte non-Admin : directement le catalogue
  navigate((idn && idn.nom) ? "#/admin/" + key : "#/config/" + key);
}
