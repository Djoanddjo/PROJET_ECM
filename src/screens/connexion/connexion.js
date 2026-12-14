/* ============================================================================
   GESCOLA · Écran de connexion / création du compte administrateur
   Une carte centrale sur un décor 3D Babylon.js. Identifiant + mot de passe + case
   « Je ne suis pas un robot ». Si aucun administrateur n'existe pour la catégorie,
   la même carte sert à créer le compte (seule façon d'en créer un).
   ============================================================================ */

const LG_RECAPTCHA = "data:image/png;base64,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";

function renderLogin(key){
  if(!DATA[key]){ goHome(); return; }
  const label = getContent(key + "_label");
  const exists = !!getAdmins()[key];
  const sess = getSession();
  const id = (typeof getIdentity === "function") ? getIdentity(key) : null;
  const brandName = (id && id.nom) ? id.nom : "EduCloud CM";
  const brandSub = (id && id.slogan) ? id.slogan : "Système de gestion scolaire";
  const root = document.getElementById("loginRoot");
  // un éventuel mot de passe mémorisé par une ancienne version est purgé
  try{ setRemember(key, null); }catch(e){}

  const pwField = (inputId, ph, auto) =>
    "<div class='lg-row'><input class='lg-input' type='password' id='" + inputId + "' placeholder='" + ph + "' autocomplete='" + auto + "' spellcheck='false' autocapitalize='off' maxlength='128'>" +
    "<button type='button' class='lg-eye' data-eye='" + inputId + "' aria-pressed='false' aria-label='Afficher le mot de passe' title='Afficher / masquer le mot de passe'>" +
      "<svg viewBox='0 0 24 24'><path d='M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z'/><circle cx='12' cy='12' r='3.2'/></svg></button></div>";

  root.innerHTML =
    "<div class='lg-card'>" +
      "<div class='ornate-frame' aria-hidden='true'>" +
        "<svg class='ornate-top' viewBox='0 0 1000 120' preserveAspectRatio='none'><path d='M24 92 V78 C24 56 47 57 82 58 C162 60 222 28 302 32 C382 36 441 47 500 84 C559 47 618 36 698 32 C778 28 838 60 918 58 C953 57 976 56 976 78 V92'/></svg>" +
        "<svg class='ornate-bottom' viewBox='0 0 1000 120' preserveAspectRatio='none'><path d='M24 92 V78 C24 56 47 57 82 58 C162 60 222 28 302 32 C382 36 441 47 500 84 C559 47 618 36 698 32 C778 28 838 60 918 58 C953 57 976 56 976 78 V92'/></svg>" +
        "<svg class='ornate-side ornate-side-left' viewBox='0 0 80 1000' preserveAspectRatio='none'><path d='M42 0 C34 110 49 245 43 355 C41 400 39 443 40 474 M40 526 C39 560 43 620 44 700 C46 810 39 920 42 1000'/></svg>" +
        "<svg class='ornate-side ornate-side-right' viewBox='0 0 80 1000' preserveAspectRatio='none'><path d='M42 0 C34 110 49 245 43 355 C41 400 39 443 40 474 M40 526 C39 560 43 620 44 700 C46 810 39 920 42 1000'/></svg>" +
      "</div>" +
      ((id && id.logo) ? "<div class='lg-logo'><img alt=''></div>" : "") +
      "<h1 class='lg-name'>" + cfgEsc(brandName) + "</h1>" +
      "<p class='lg-sub'>" + cfgEsc(brandSub) + "</p>" +
      "<div class='lg-sep'></div>" +
      "<p class='lg-mode'>" + (exists ? "Connexion" : "Créer le compte administrateur") + " · " + cfgEsc(label) + "</p>" +
      "<form id='authForm' novalidate>" +
        "<input class='lg-input' type='text' id='aId' placeholder='Identifiant' autocomplete='username' spellcheck='false' autocapitalize='off' maxlength='80'>" +
        pwField("aPw", "Mot de passe", exists ? "current-password" : "new-password") +
        (exists ? "" :
          pwField("aPw2", "Confirmer le mot de passe", "new-password") +
          "<div class='auth-meter' id='aMeter' data-s='0'><i></i><i></i><i></i><i></i></div><div class='lg-hint' id='aMeterLbl'>Mot de passe : 8 caractères minimum, tous caractères acceptés.</div>") +
        "<label class='lg-robot' id='lgRobot'><input type='checkbox' id='aRobot'><span class='lg-box'></span><span class='lg-robot-t'>Je ne suis pas un robot</span>" +
          "<img class='lg-robot-ic' alt='reCAPTCHA' src='" + LG_RECAPTCHA + "'></label>" +
        "<p class='lg-msg' id='authMsg' role='alert' aria-live='polite'></p>" +
        "<button type='submit' class='lg-submit'>" + (exists ? "SE CONNECTER" : "CRÉER LE COMPTE") + "</button>" +
      "</form>" +
      "<div class='lg-foot'>" +
        "<button type='button' class='lg-link' id='authBack'>Catalogues</button>" +
        ((sess && sess.cat === key) ? "<button type='button' class='lg-link' id='authContinue'>Reprendre la session (" + cfgEsc(sess.email) + ")</button>" : "") +
      "</div>" +
    "</div>";
  if(id && id.logo) root.querySelector(".lg-logo img").src = id.logo;

  const $ = i => document.getElementById(i);
  const idEl = $("aId"), pw = $("aPw"), pw2 = $("aPw2"), msg = $("authMsg"), robot = $("aRobot");

  root.querySelectorAll(".lg-eye").forEach(btn => btn.addEventListener("click", () => {
    const inp = $(btn.dataset.eye), show = inp.type === "password";
    inp.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", String(show));
    btn.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
    inp.focus();
  }));

  if(!exists){
    pw.addEventListener("input", () => {
      const s = pwStrength(pw.value);
      $("aMeter").dataset.s = s;
      $("aMeterLbl").textContent = pw.value ? ("Force : " + PW_LABELS[s] + " · " + [...pw.value].length + " caractère(s)") : "Mot de passe : 8 caractères minimum, tous caractères acceptés.";
    });
  }

  /* case anti-robot : courte vérification animée (contrôle local de la maquette, pas un service externe) */
  let verified = false, verifying = false;
  const box = $("lgRobot");
  robot.addEventListener("change", () => {
    if(verifying) return;
    if(!robot.checked){ verified = false; box.classList.remove("ok"); return; }
    verifying = true; box.classList.add("busy");
    setTimeout(() => { verifying = false; verified = true; box.classList.remove("busy"); box.classList.add("ok"); }, 650);
  });

  const fail = (t, el) => { msg.textContent = t; if(el) el.focus(); };
  $("authForm").addEventListener("submit", ev => {
    ev.preventDefault(); msg.textContent = "";
    const ident = idEl.value.trim();
    const pass = pw.value;               // jamais "trim" : tous les caractères comptent
    if([...ident].length < 3){ fail("Saisissez un identifiant (3 caractères minimum).", idEl); return; }
    if(!pass){ fail("Saisissez le mot de passe.", pw); return; }
    if(!exists){
      if([...pass].length < 8){ fail("Le mot de passe doit contenir au moins 8 caractères.", pw); return; }
      if(pass !== pw2.value){ fail("Les deux mots de passe ne sont pas identiques.", pw2); return; }
    }
    if(!verified){ fail("Cochez « Je ne suis pas un robot ».", null); return; }
    if(exists){
      const adm = getAdmins()[key];
      const ok = adm && String(adm.email).toLowerCase() === ident.toLowerCase() && hashPassword(pass, adm.salt) === adm.hash;
      const usr = ok ? null : orgUserAuth(key, ident, pass);   // compte créé par l'Admin (rôle + bâtiment)
      if(!ok && !usr){ fail("Identifiant ou mot de passe incorrect.", pw); return; }
      if(usr) openSession(key, usr.login, false, pass, {role:usr.role, bid:usr.bid, uid:usr.id});
      else openSession(key, adm.email, false, pass);
    } else {
      const all = getAdmins();
      if(all[key]){ fail("Un administrateur existe déjà pour cet espace.", null); renderLogin(key); return; }
      const salt = randomSalt();
      all[key] = {email:ident, salt:salt, hash:hashPassword(pass, salt), created:Date.now()};
      lsSet(AUTH_KEYS.admins, all);
      showToast("Compte administrateur créé : " + ident);
      openSession(key, ident, false, pass);
    }
  });

  $("authBack").addEventListener("click", goHome);
  const cont = $("authContinue"); if(cont) cont.addEventListener("click", () => navigate("#/config/" + key));
  showScreen("screen-login");
  loginSceneStart($("loginCanvas"), !!(id && id.image));
  if(window.refreshBg3d) refreshBg3d();
  idEl.focus({preventScroll:true});
}
