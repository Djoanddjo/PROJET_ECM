/* ============================================================================
   GESCOLA · Navigation par hash : navigate, goBack, goHome, showScreen, fil d'Ariane
   ============================================================================ */

/* =======================================================================
   ROUTAGE (basé sur location.hash)
   Formats :
     #/                                     -> menu principal
     #/section/primaire                     -> page catégorie
     #/section/secondaire
     #/section/superieur                    -> choix des 3 sous-dossiers
     #/section/superieur/universite         -> page sous-catégorie
     #/section/superieur/cfs
     #/section/superieur/autres
     #/module/primaire/0                    -> page module
     #/module/superieur/universite/3
     #/feature/primaire/0/2                 -> page fonctionnalité
     #/feature/superieur/universite/3/1
      #/inscription                          -> fiche d'inscription élève (Primaire)
      #/dossier-secondaire                   -> dossiers académiques élèves (Secondaire : acte de naissance + copie du diplôme)
      #/examens                              -> dépôt du dossier de candidat aux examens officiels (Secondaire)
      #/orientation                          -> orientation scolaire (Secondaire)
      #/enseignants                         -> gestion des enseignants (Secondaire)
      #/registre                             -> registre numérique de classe (Primaire)
     #/emploi-temps                         -> emploi du temps & programmes (Primaire)
     #/notes                                -> carnet de notes & bulletins (Primaire)
     #/communication                        -> communication parents (Primaire)
      #/frais                                -> frais de scolarité (Primaire)
      #/frais-secondaire                     -> frais de scolarité (Secondaire)
      #/discipline                           -> présences & discipline (Secondaire)
      #/communication-secondaire             -> communication parents (Secondaire)
      #/bibliotheque-secondaire              -> bibliothèque & ressources (Secondaire)
      #/vie-scolaire                         -> vie scolaire (Secondaire)
      #/stats-secondaire                     -> statistiques & rapports (Secondaire)
      #/uni/<module>                        -> module de l'Université (Supérieur) — un écran par module
       #/cfs/<module>                         -> module du Centre de formation spécialisée (Supérieur) — un écran par module
       #/autres/<module>                      -> module des Autres établissements (Supérieur) — un écran par module
      #/sante                                -> santé scolaire (Primaire)
     #/activites                            -> activités extrascolaires / clubs (Primaire)
     #/bibliotheque                         -> bibliothèque scolaire (Primaire)
   ======================================================================= */
function navigate(hash){
  window.location.hash = hash;
}

function goBack(fallback){
  if(window.history.length > 1){
    window.history.back();
  } else if(fallback){
    navigate(fallback);
  } else {
    goHome();
  }
}

function goHome(){ navigate("#/"); }
/** « Catalogues » : le catalogue de la catégorie de l'Admin connecté (chaque catégorie est indépendante) ; sinon la liste des catalogues. */
function goCatalogues(){
  let s = null; try{ s = getSession(); }catch(e){}
  navigate(s && s.cat ? "#/section/" + s.cat : "#/");
}

function showScreen(id){
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  if(typeof applyPhraseTranslations === "function") applyPhraseTranslations();
  if(typeof translateBackButtons === "function") translateBackButtons();
  window.scrollTo({top:0, behavior:"instant" in window ? "instant" : "auto"});
}

/* ---- rendu breadcrumb générique ---- */
function renderBreadcrumb(el, crumbs){
  // crumbs: [{label, hash|null}]
  el.innerHTML = "";
  // dans le système d'une catégorie, la racine du fil d'Ariane est « Catalogues » (catalogue de la catégorie)
  let sess = null; try{ sess = getSession(); }catch(e){}
  if(sess && sess.cat && crumbs.length && crumbs[0].hash === "#/"){
    const root = "#/section/" + sess.cat;
    crumbs = crumbs.slice(); crumbs[0] = {label:"Catalogues", hash:root};
    if(crumbs[1] && crumbs[1].hash === root) crumbs.splice(1, 1);
    if(crumbs.length === 1) crumbs[0] = {label:"Catalogues", hash:null};
  }
  crumbs.forEach((c, i) => {
    if(i > 0){
      const sep = document.createElement("span");
      sep.className = "sep";
      sep.textContent = "/";
      el.appendChild(sep);
    }
    const span = document.createElement("span");
    span.textContent = c.label;
    if(c.hash){
      span.className = "crumb";
      span.addEventListener("click", () => navigate(c.hash));
    } else {
      span.className = "crumb current";
    }
    el.appendChild(span);
  });
}
