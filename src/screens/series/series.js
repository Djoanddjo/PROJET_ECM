/* ============================================================================
   GESCOLA · Classes, séries & options (Secondaire)
   ============================================================================ */

/* =======================================================================
   CLASSES, SÉRIES & OPTIONS (Secondaire)
   - La direction met à disposition les séries disponibles dans
     l'établissement (ajout manuel) ; chaque série peut comporter
     plusieurs classes, et chaque classe des options / spécialités.
   - Les classes sont réparties par série.
   - C'est l'élève qui opte librement pour la série de son choix
     (classe + options), parmi celles proposées par l'établissement.
   ======================================================================= */

// Séries configurées manuellement par la direction (aucune série pré-définie).
const SERIES = []; // {id, nom, description, classes:[{id, nom, options:[]}]}
let serieIdCounter = 1;
let classeSerieIdCounter = 1;
// Choix d'orientation enregistrés (l'élève opte pour une série).
const CHOIX_SERIES = [];

function serieById(id){ return SERIES.find(s => s.id === id); }

// ---- Persistance locale (les séries & choix survivent au rechargement) ----
const SER_STORAGE_KEY = "gescola_series_v1";
const CHOIX_STORAGE_KEY = "gescola_choix_series_v1";

function serLoad(){
  try{
    const s = JSON.parse(localStorage.getItem(SER_STORAGE_KEY) || "null");
    const c = JSON.parse(localStorage.getItem(CHOIX_STORAGE_KEY) || "null");
    if(Array.isArray(s)) s.forEach(x => SERIES.push(x));
    if(Array.isArray(c)) c.forEach(x => CHOIX_SERIES.push(x));
    // reconstitue les compteurs pour éviter les doublons d'identifiants
    const maxSer = SERIES.reduce((m,x) => { const n = parseInt((x.id||"").replace(/\D/g,""),10); return isNaN(n)?m:Math.max(m,n); }, 0);
    const maxCl = SERIES.reduce((m,x) => x.classes.reduce((mm,c) => { const n = parseInt((c.id||"").replace(/\D/g,""),10); return isNaN(n)?mm:Math.max(mm,n); }, m), 0);
    serieIdCounter = maxSer + 1;
    classeSerieIdCounter = maxCl + 1;
  }catch(e){ /* stockage indisponible : on démarre vide */ }
}
function serSave(){
  try{
    localStorage.setItem(SER_STORAGE_KEY, JSON.stringify(SERIES));
    localStorage.setItem(CHOIX_STORAGE_KEY, JSON.stringify(CHOIX_SERIES));
  }catch(e){ /* stockage indisponible : on ignore */ }
}

const SER_SUBTABS = [
  ["direction","Direction — séries & classes"],
  ["eleve","Choix de l'élève — opte pour une série"],
  ["vue","Vue d'ensemble & orientation"]
];
let serSubview = "direction";

function renderSeries(){
  renderBreadcrumb(document.getElementById("breadcrumbSeries"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("secondaire_label"), hash:"#/section/secondaire"},
    {label:t("crumb_series"), hash:null}
  ]);
  document.getElementById("backFromSeries").onclick = () => goBack("#/section/secondaire");

  renderSerSubnav();
  renderSerSubcontent();

  showScreen("screen-series");
}

function renderSerSubnav(){
  document.getElementById("serSubnav").innerHTML = SER_SUBTABS.map(([key,label]) =>
    "<button class='" + (serSubview===key?"active":"") + "' data-tab='" + key + "'>" + label + "</button>"
  ).join("");
  document.querySelectorAll("#serSubnav button").forEach(btn => {
    btn.onclick = () => { serSubview = btn.getAttribute("data-tab"); renderSerSubcontent(); };
  });
}

function renderSerSubcontent(){
  const el = document.getElementById("serSubcontent");
  if(serSubview === "direction") el.innerHTML = ensTplSerDirection();
  else if(serSubview === "eleve") el.innerHTML = ensTplSerEleve();
  else el.innerHTML = ensTplSerVue();
  wireSerSubcontent();
}

/* ---------- Direction : séries, classes, options ---------- */
function ensTplSerDirection(){
  return "<h3 style='margin:6px 0 4px;'>Ajouter une série</h3>" +
    "<form id='serAddSerieForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'><legend>Nouvelle série</legend>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field'><label>Nom de la série</label><input id='serNewNom' placeholder='Ex. Série C, Série D, Série TI…'></div>" +
          "<div class='insc-field full'><label>Description (facultatif)</label><input id='serNewDesc' placeholder='Ex. Profil scientifique'></div>" +
        "</div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter la série</button></div>" +
    "</form>" +

    "<h3 style='margin:30px 0 12px;'>Séries &amp; classes</h3>" +
    (SERIES.length === 0
      ? "<p class='regis-empty'>" + t("series_aucune_serie_configuree") + "</p>"
      : "<div class='ser-grid'>" + SERIES.map(s => serCard(s)).join("") + "</div>");
}

function serCard(s){
  const classes = s.classes.length
    ? s.classes.map(c => {
        const opts = c.options.length
          ? c.options.map(o => "<span class='ser-opt-chip'>" + o + "</span>").join("")
          : "<span class='ser-opt-chip empty'>" + t("series_aucune_option") + "</span>";
        return "<div class='ser-classe'>" +
          "<div class='ser-classe-head'><span class='ser-classe-nom'>" + c.nom + "</span>" +
            "<button type='button' class='btn ghost' data-del-classe='" + s.id + "|" + c.id + "' style='font-size:10px;padding:4px 9px;'>Retirer</button></div>" +
          "<form class='ser-add-opt' data-serie='" + s.id + "' data-classe='" + c.id + "' autocomplete='off'>" +
            "<div class='insc-grid' style='margin-top:6px;'>" +
              "<div class='insc-field full'><label>Ajouter une option / spécialité</label><input name='opt' placeholder='Ex. Espagnol LV2, Section bilingue…'></div>" +
            "</div>" +
            "<div class='insc-actions'><button type='submit' class='btn ghost' style='font-size:10.5px;padding:5px 10px;'>＋ Option</button></div>" +
          "</form>" +
          "<div class='ser-opts'>" + opts + "</div>" +
        "</div>";
      }).join("")
    : "<p class='ens-sched-empty'>" + t("series_aucune_classe") + "</p>";

  return "<div class='ser-card'>" +
    "<h4>" + s.nom + "</h4>" +
    "<div class='ser-meta'>" + s.classes.length + " classe(s)" + (s.description ? " · " + s.description : "") + "</div>" +
    "<form class='ser-add-classe' data-serie='" + s.id + "' autocomplete='off'>" +
      "<div class='insc-grid' style='margin-top:6px;'>" +
        "<div class='insc-field full'><label>Ajouter une classe à cette série</label><input name='classe' placeholder='Ex. 6e A, 5e C…'></div>" +
      "</div>" +
      "<div class='insc-actions'><button type='submit' class='btn ghost' style='font-size:11px;padding:6px 11px;'>＋ Ajouter une classe</button></div>" +
    "</form>" +
    classes +
    "<div class='insc-actions'><button type='button' class='btn ghost' data-del-serie='" + s.id + "' style='font-size:11px;padding:6px 11px;'>Retirer la série</button></div>" +
  "</div>";
}

/* ---------- Choix de l'élève ---------- */
function ensTplSerEleve(){
  if(!SERIES.length){
    return "<h3 style='margin:6px 0 4px;'>Choix de l'élève</h3>" +
      "<p class='regis-empty'>" + t("series_aucune_serie_configuree_alt") + "</p>";
  }
  return "<h3 style='margin:6px 0 4px;'>Choix de l'élève — opte pour une série</h3>" +
    "<p class='notes-teacher-tag'>L'élève choisit librement la série de son choix parmi celles mises à disposition par l'établissement, puis la classe et les options souhaitées.</p>" +
    "<form id='serChoixForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'><legend>Mon choix de série</legend>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field full'><label>Nom de l'élève</label><input id='serChoixEleve' placeholder='Ex. Jean Mbarga'></div>" +
          "<div class='insc-field'><label>Série choisie</label><select id='serChoixSerie'>" + SERIES.map(s => "<option value='" + s.id + "'>" + s.nom + "</option>").join("") + "</select></div>" +
          "<div class='insc-field'><label>Classe</label><select id='serChoixClasse'></select></div>" +
        "</div>" +
        "<div id='serChoixOptions' style='margin-top:4px;'></div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Confirmer mon choix de série</button></div>" +
    "</form>" +
    "<h3 style='margin:30px 0 12px;'>Choix enregistrés</h3>" +
    (CHOIX_SERIES.length === 0
      ? "<p class='ens-sched-empty'>" + t("series_aucun_choix") + "</p>"
      : CHOIX_SERIES.slice().reverse().map(c =>
          "<div class='ser-choice-line'><span>" + c.eleve + "</span><span>" + c.serie + " · " + c.classe + (c.options.length ? " · " + c.options.join(", ") : "") + "</span></div>"
        ).join(""));
}
/* ---------- Vue d'ensemble : stats d'orientation + vue par élève ---------- */
function ensTplSerVue(){
  if(SERIES.length === 0 && CHOIX_SERIES.length === 0){
    return "<h3 style='margin:6px 0 4px;'>Vue d'ensemble &amp; orientation</h3>" +
      "<p class='regis-empty'>" + t("regis_no_series_configured") + "</p>";
  }

  // Statistiques d'orientation (répartition des choix par série)
  const totalChoix = CHOIX_SERIES.length;
  const parSerie = {};
  CHOIX_SERIES.forEach(c => { parSerie[c.serie] = (parSerie[c.serie] || 0) + 1; });
  const maxSerie = Math.max(0, ...Object.values(parSerie));

  const statsHtml = "<div class='stats'>" +
    "<div class='stat'><span class='val'>" + SERIES.length + "</span><span class='lbl'>Séries proposées</span></div>" +
    "<div class='stat'><span class='val'>" + SERIES.reduce((a,s) => a + s.classes.length, 0) + "</span><span class='lbl'>Classes ouvertes</span></div>" +
    "<div class='stat'><span class='val'>" + totalChoix + "</span><span class='lbl'>Choix d'orientation</span></div>" +
    "<div class='stat'><span class='val'>" + SERIES.reduce((a,s) => a + s.classes.reduce((aa,c) => aa + c.options.length, 0), 0) + "</span><span class='lbl'>Options au total</span></div>" +
  "</div>";

  // Barres de répartition par série
  const repartition = SERIES.length
    ? "<h3 style='margin:30px 0 12px;'>Répartition des élèves par série</h3>" +
      "<div class='biblio-stat-box' style='margin-bottom:16px;'>" +
      SERIES.map(s => {
        const n = parSerie[s.nom] || 0;
        const pct = maxSerie ? Math.round((n / maxSerie) * 100) : 0;
        return "<div class='biblio-bar-row'>" +
          "<span class='biblio-label'>" + s.nom + "</span>" +
          "<div class='biblio-bar-track'><div class='biblio-bar-fill' style='width:" + pct + "%;'></div></div>" +
          "<span class='biblio-val'>" + n + "</span>" +
        "</div>";
      }).join("") +
      "</div>"
    : "";

  // Vue par élève : regroupé par série puis par classe
  const choixParCle = {};
  CHOIX_SERIES.forEach(c => {
    const cle = c.serie + "||" + c.classe;
    (choixParCle[cle] = choixParCle[cle] || []).push(c);
  });
  const vueEleves = CHOIX_SERIES.length
    ? "<h3 style='margin:30px 0 12px;'>Élèves par série &amp; classe</h3>" +
      "<div class='ser-grid'>" +
      SERIES.map(s => {
        const classesSerie = s.classes.map(c => {
          const cle = s.nom + "||" + c.nom;
          const eleves = choixParCle[cle] || [];
          let liste;
          if(eleves.length){
            liste = eleves.map(function(e){
              let optHtml = "";
              if(e.options.length){
                optHtml = "<div class='ser-opts'>" + e.options.map(function(o){ return "<span class='ser-opt-chip'>" + o + "</span>"; }).join("") + "</div>";
              }
              return "<div class='ser-classe' style='margin-bottom:8px;'>" +
                "<div class='ser-classe-head'><span class='ser-classe-nom'>" + e.eleve + "</span></div>" +
                optHtml +
              "</div>";
            }).join("");
          } else {
            liste = "<p class='ens-sched-empty' style='margin:0;'>" + t("regis_no_students_in_class") + "</p>";
          }
          return "<div class='ser-card' style='background:var(--paper);'>" +
            "<h4>" + c.nom + "</h4>" +
            "<div class='ser-meta'>" + eleves.length + " élève(s)</div>" +
            liste +
          "</div>";
        }).join("");
        return "<div class='ser-card'>" +
          "<h4>" + s.nom + "</h4>" +
          "<div class='ser-meta'>" + (parSerie[s.nom] || 0) + " choix · " + s.classes.length + " classe(s)</div>" +
          classesSerie +
        "</div>";
      }).join("") +
      "</div>"
    : "";

  return "<h3 style='margin:6px 0 4px;'>Vue d'ensemble &amp; orientation</h3>" +
    "<p class='notes-teacher-tag'>Bilan pour la direction : séries proposées, répartition des choix d'orientation et liste des élèves par classe.</p>" +
    statsHtml + repartition + vueEleves;
}

function serPeuplerClasse(){
  const sid = document.getElementById("serChoixSerie").value;
  const s = serieById(sid);
  const classeSel = document.getElementById("serChoixClasse");
  if(!classeSel) return;
  classeSel.innerHTML = (s.classes.length
    ? s.classes.map(c => "<option value='" + c.id + "'>" + c.nom + "</option>").join("")
    : "<option value=''>" + t("series_aucune_classe_option") + "</option>");
  serPeuplerOptions();
}

function serPeuplerOptions(){
  const sid = document.getElementById("serChoixSerie").value;
  const cid = document.getElementById("serChoixClasse").value;
  const s = serieById(sid);
  const c = s && s.classes.find(x => x.id === cid);
  const cont = document.getElementById("serChoixOptions");
  if(!cont) return;
  if(!c || !c.options.length){
    cont.innerHTML = "<p class='ens-sched-empty' style='margin:0;'>" + t("series_aucune_option_classe") + "</p>";
    return;
  }
  cont.innerHTML = "<div class='insc-field full'><label>Options choisies</label><div style='display:flex;flex-wrap:wrap;gap:12px;'>" +
    c.options.map(o => "<label style='font-size:13px;color:var(--ink);'><input type='checkbox' name='opt' value='" + o + "'> " + o + "</label>").join("") +
    "</div></div>";
}

function wireSerSubcontent(){
  const addSerie = document.getElementById("serAddSerieForm");
  if(addSerie){
    addSerie.onsubmit = (e) => {
      e.preventDefault();
      const nom = document.getElementById("serNewNom").value.trim();
      if(!nom){ showToast(t("series_toast_nom_required")); return; }
      if(SERIES.some(s => s.nom === nom)){ showToast(t("series_toast_serie_existe")); return; }
      SERIES.push({id:"SER" + (serieIdCounter++), nom, description:document.getElementById("serNewDesc").value.trim(), classes:[]});
      serSave();
      showToast(t("series_toast_serie_ajoutee") + " « " + nom + " » " + t("series_toast_serie_ajoutee_suffix"));
      renderSerSubcontent();
    };
  }

  document.querySelectorAll(".ser-add-classe").forEach(form => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const s = serieById(form.getAttribute("data-serie"));
      const nom = form.querySelector("[name=classe]").value.trim();
      if(!nom){ showToast(t("series_toast_classe_nom_required")); return; }
      s.classes.push({id:"CL" + (classeSerieIdCounter++), nom, options:[]});
      serSave();
      showToast(t("series_toast_classe_ajoutee") + " « " + nom + " » " + t("series_toast_classe_ajoutee_suffix") + " " + s.nom + ".");
      renderSerSubcontent();
    };
  });

  document.querySelectorAll(".ser-add-opt").forEach(form => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const s = serieById(form.getAttribute("data-serie"));
      const c = s.classes.find(x => x.id === form.getAttribute("data-classe"));
      const opt = form.querySelector("[name=opt]").value.trim();
      if(!opt){ showToast(t("series_toast_option_required")); return; }
      if(c.options.includes(opt)){ showToast(t("series_toast_option_existe")); return; }
      c.options.push(opt);
      serSave();
      showToast(t("series_toast_option_ajoutee") + " « " + opt + " » " + t("series_toast_option_ajoutee_suffix") + " " + c.nom + ".");
      renderSerSubcontent();
    };
  });

  document.querySelectorAll("[data-del-classe]").forEach(btn => {
    btn.onclick = () => {
      const [sid, cid] = btn.getAttribute("data-del-classe").split("|");
      const s = serieById(sid);
      s.classes = s.classes.filter(c => c.id !== cid);
      serSave();
      renderSerSubcontent();
    };
  });

  document.querySelectorAll("[data-del-serie]").forEach(btn => {
    btn.onclick = () => {
      const s = serieById(btn.getAttribute("data-del-serie"));
      SERIES.splice(SERIES.indexOf(s), 1);
      serSave();
      showToast(t("series_toast_serie_retiree") + " « " + s.nom + " » " + t("series_toast_serie_retiree_suffix"));
      renderSerSubcontent();
    };
  });

  const serieSel = document.getElementById("serChoixSerie");
  if(serieSel){
    serieSel.onchange = serPeuplerClasse;
    const classeSel = document.getElementById("serChoixClasse");
    if(classeSel) classeSel.onchange = serPeuplerOptions;
    serPeuplerClasse();
    const choixForm = document.getElementById("serChoixForm");
    if(choixForm){
      choixForm.onsubmit = (e) => {
        e.preventDefault();
        const eleve = document.getElementById("serChoixEleve").value.trim();
        const s = serieById(serieSel.value);
        const c = s.classes.find(x => x.id === classeSel.value);
        if(!eleve){ showToast(t("series_toast_eleve_nom_required")); return; }
        if(!c){ showToast(t("series_toast_classe_required")); return; }
        const opts = Array.from(choixForm.querySelectorAll("#serChoixOptions input[name=opt]:checked")).map(i => i.value);
        CHOIX_SERIES.push({id:"CH" + (Date.now()), eleve, serie:s.nom, classe:c.nom, options:opts, date:new Date().toLocaleDateString("fr-FR")});
        serSave();
        choixForm.reset();
        showToast(t("series_toast_eleve_opt").replace("{0}", eleve).replace("{1}", s.nom).replace("{2}", c.nom).replace("{3}", opts.length ? ", " + opts.join(", ") : "") + ").");
        renderSerSubcontent();
      };
    }
  }
}
