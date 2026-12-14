/* ============================================================================
   GESCOLA · Routeur principal : render() choisit l'écran selon le hash
   ============================================================================ */

/* =======================================================================
   RENDU PRINCIPAL
   ======================================================================= */
function render(){
  const hash = window.location.hash || "#/";
  const parts = hash.replace(/^#\//, "").split("/").filter(Boolean);
  if(typeof loginSceneDispose === "function") loginSceneDispose();
  if(typeof eduDispose === "function") eduDispose();   // libère le moteur Babylon en quittant la console EduCloud
  // parts examples: [] | ["section","primaire"] | ["section","superieur","universite"]
  //                 | ["module","primaire","3"] | ["module","superieur","universite","2"]

  if(parts.length === 0){
    updateAuthUI();
    showScreen("screen-home");
    return;
  }

  if(parts[0] === "parametres" || parts[0] === "settings"){
    renderSettings();
    showScreen("screen-settings");
    return;
  }

  /* ---- accès : connexion administrateur obligatoire pour tout le reste ---- */
  updateAuthUI();
  if(parts[0] === "login"){
    renderLogin(parts[1]);
    return;
  }
  const sess = getSession();
  if(sess) orgSyncStudents(sess.cat);
  const _cb = document.getElementById("cfgFromSection"); if(_cb) _cb.hidden = !!(sess && sess.role && sess.role !== "Admin");
  if(sess && sess.role && sess.role !== "Admin" && ["config","admin-config","admin-org","admin","bienvenue","edu"].includes(parts[0])){
    showToast("Accès réservé à l'administrateur."); navigate("#/section/" + sess.cat); return;
  }
  if(parts[0] === "config"){
    if(!DATA[parts[1]]){ goHome(); return; }
    if(!sess || sess.cat !== parts[1]){ navigate("#/login/" + parts[1]); return; }
    renderConfig(parts[1]);
    return;
  }
  if(sess) applyEtablissementIdentity(sess.cat);
  if(parts[0] === "admin-config"){
    if(!DATA[parts[1]]){ goHome(); return; }
    if(!sess || sess.cat !== parts[1]){ navigate("#/login/" + parts[1]); return; }
    if(!getAppliedConfiguration(parts[1]) || !getIdentity(parts[1]).nom){ navigate("#/config/" + parts[1]); return; }
    applyEtablissementIdentity(parts[1]);
    renderConfigAvancee(parts[1]);
    return;
  }
  if(parts[0] === "admin-org"){
    if(!DATA[parts[1]]){ goHome(); return; }
    if(!sess || sess.cat !== parts[1]){ navigate("#/login/" + parts[1]); return; }
    if(!getAppliedConfiguration(parts[1]) || !getIdentity(parts[1]).nom){ navigate("#/config/" + parts[1]); return; }
    renderOrg(parts[1], parts[2]);
    return;
  }
  if(parts[0] === "bienvenue" || parts[0] === "admin"){
    if(!DATA[parts[1]]){ goHome(); return; }
    if(!sess || sess.cat !== parts[1]){ navigate("#/login/" + parts[1]); return; }
    if(!getAppliedConfiguration(parts[1]) || !getIdentity(parts[1]).nom){ navigate("#/config/" + parts[1]); return; }
    if(parts[0] === "bienvenue") renderBienvenue(parts[1]); else renderAdmin(parts[1]);
    return;
  }
  if(!sess){
    let k = null;
    if(parts[0] === "section") k = parts[1];
    else { try{ k = sessionStorage.getItem(AUTH_KEYS.lastcat); }catch(e){} }
    navigate(k && DATA[k] ? "#/login/" + k : "#/");
    return;
  }
  if(parts[0] === "custom"){
    if(!DATA[parts[1]] || sess.cat !== parts[1]){ goHome(); return; }
    renderCustom(parts[1], parts[2]);
    return;
  }
  if(parts[0] === "edu"){
    if(!getAppliedConfiguration(sess.cat) || !getIdentity(sess.cat).nom){ navigate("#/config/" + sess.cat); return; }
    renderEdu(parts[1]);
    return;
  }
  if(parts[0] === "section" && DATA[parts[1]] && sess.cat !== parts[1]){
    navigate("#/login/" + parts[1]);
    return;
  }

  const routedModule = resolveModuleRoute(sess.cat, parts);
  if(routedModule && (routedModule.sectionKey !== sess.cat || !isModuleEnabled(routedModule.sectionKey, routedModule.subKey, routedModule.idx))){
    navigate(getAppliedConfiguration(sess.cat) ? "#/section/" + sess.cat : "#/config/" + sess.cat);
    return;
  }

  if(parts[0] === "section"){
    const key = parts[1];
    const subKey = parts[2] || null;
    renderSection(key, subKey);
    return;
  }

  if(parts[0] === "module"){
    if(parts.length === 3){
      // module direct : primaire / secondaire
      renderModule(parts[1], null, parseInt(parts[2],10));
    } else if(parts.length === 4){
      // module sous supérieur
      renderModule(parts[1], parts[2], parseInt(parts[3],10));
    } else {
      goHome();
    }
    return;
  }

  if(parts[0] === "feature"){
    if(parts.length === 4){
      // fonctionnalité d'un module direct : primaire / secondaire
      renderFeature(parts[1], null, parseInt(parts[2],10), parseInt(parts[3],10));
    } else if(parts.length === 5){
      // fonctionnalité d'un module sous supérieur
      renderFeature(parts[1], parts[2], parseInt(parts[3],10), parseInt(parts[4],10));
    } else {
      goHome();
    }
    return;
  }

  if(parts[0] === "inscription"){
    renderInscription(INSCRIPTION_CONFIG.primaire);
    return;
  }

  if(parts[0] === "dossier-secondaire"){
    renderInscription(INSCRIPTION_CONFIG.secondaire);
    return;
  }

  if(parts[0] === "examens"){
    renderExamens();
    return;
  }

  if(parts[0] === "orientation"){
    renderOrientation();
    return;
  }

  if(parts[0] === "enseignants"){
    renderEnseignants();
    return;
  }

  if(parts[0] === "series"){
    renderSeries();
    return;
  }

  if(parts[0] === "registre"){
    renderRegistre();
    return;
  }

  if(parts[0] === "emploi-temps"){
    renderEmploi();
    return;
  }

  if(parts[0] === "notes" || parts[0] === "notes-secondaire"){
    renderNotes(parts[0] === "notes-secondaire" ? "secondaire" : "primaire");
    return;
  }

  if(parts[0] === "communication"){
    renderComm("primaire", "Primaire", "#/section/primaire", "Primaire · Module 06");
    return;
  }

  if(parts[0] === "communication-secondaire"){
    renderComm("secondaire", "Secondaire", "#/section/secondaire", "Secondaire · Module 08");
    return;
  }

  if(parts[0] === "frais"){
    renderFrais("primaire", "Primaire", "#/section/primaire", "Primaire · Module 09");
    return;
  }

  if(parts[0] === "frais-secondaire"){
    renderFrais("secondaire", "Secondaire", "#/section/secondaire", "Secondaire · Module 08");
    return;
  }

  if(parts[0] === "discipline"){
    renderDiscipline();
    return;
  }

  if(parts[0] === "vie-scolaire"){
    renderVie();
    return;
  }

  if(parts[0] === "stats-secondaire"){
    renderStatsScreen();
    return;
  }

  if(parts[0] === "sante"){
    renderSante();
    return;
  }

  if(parts[0] === "activites"){
    renderActivites();
    return;
  }

  if(parts[0] === "bibliotheque"){
    renderBiblio("primaire", "Primaire", "#/section/primaire", "Primaire · Module 08");
    return;
  }

  if(parts[0] === "bibliotheque-secondaire"){
    renderBiblio("secondaire", "Secondaire", "#/section/secondaire", "Secondaire · Module 09");
    return;
  }

  if(parts[0] === "presences"){
    renderPresences();
    return;
  }

  if(parts[0] === "cantine"){
    renderCantine();
    return;
  }

  if(parts[0] === "transport"){
    renderTransport();
    return;
  }

  if(parts[0] === "cfs"){
    const key = parts[1];
    if(key === "catalogue") renderCfsCatalogue();
    else if(key === "inscriptions") renderCfsInscriptions();
    else if(key === "formateurs") renderCfsFormateurs();
    else if(key === "certifications") renderCfsCertifications();
    else if(key === "stages") renderCfsStages();
    else if(key === "evaluation") renderCfsEvaluation();
    else if(key === "financements") renderCfsFinancements();
    else if(key === "insertion") renderCfsInsertion();
    else goHome();
    return;
  }

  if(parts[0] === "autres"){
    const key = parts[1];
    if(key === "ecoles") renderAutresEcoles();
    else if(key === "instituts") renderAutresInstituts();
    else if(key === "grandes-ecoles") renderAutresGrandesEcoles();
    else if(key === "formation-distance") renderAutresFormationDistance();
    else if(key === "partenariats") renderAutresPartenariats();
    else goHome();
    return;
  }

  if(parts[0] === "uni"){
    const key = parts[1];
    if(key === "admissions") renderUniAdmissions();
    else if(key === "facultes") renderUniFacultes();
    else if(key === "ects") renderUniEcts();
    else if(key === "emplois") renderUniEmplois();
    else if(key === "notes") renderUniNotes();
    else if(key === "enseignants") renderUniEnseignants();
    else if(key === "biblio") renderUniBiblio();
    else if(key === "bourses") renderUniBourses();
    else if(key === "recherche") renderUniRecherche();
    else if(key === "stages") renderUniStages();
    else if(key === "campus") renderUniCampus();
    else goHome();
    return;
  }

  goHome();
}
