/* ============================================================================
   GESCOLA · Inscription & dossier élève (Primaire / Secondaire)
   ============================================================================ */

/* =======================================================================
   INSCRIPTION & DOSSIER ÉLÈVE
   ======================================================================= */

// Configurations des fiches d'inscription / dossiers, par niveau.
// `docs` liste les pièces justificatives à déposer (le champ `extract:true`
// déclenche la lecture automatique de l'état civil à partir de l'acte de naissance).
// `entryClass` est la classe d'entrée du cycle : à partir de la classe suivante,
// la pièce marquée `conditional:true` (bulletin de l'ancienne classe) devient
// obligatoire. `piece` sert au libellé affiché dans la fiche imprimable.
const INSCRIPTION_CONFIG = {
  primaire: {
    sectionKey:"primaire", sectionLabel:"Primaire", sectionHash:"#/section/primaire",
    badge:"Primaire · Module 01",
    title:"Inscription & dossier élève",
    intro:"Déposez l'acte de naissance de l'élève : ses informations d'état civil sont extraites automatiquement. Pour toute inscription à partir de CP, déposez aussi le bulletin annuel de l'ancienne classe. Complétez ensuite le reste de la fiche.",
    previewTitle:"Fiche d'inscription de l'élève",
    classOptions:["CI","CP","CE1","CE2","CM1","CM2"],
    entryClass:"CI",
    docs:[
      {key:"acte", label:"📎 Déposer l'acte de naissance (image ou PDF scanné)", extract:true},
      {key:"bulletin", label:"📎 Déposer le bulletin annuel de l'ancienne classe (image ou PDF scanné)", extract:false, conditional:true, piece:"Bulletin annuel de l'ancienne classe"}
    ]
  },
  secondaire: {
    sectionKey:"secondaire", sectionLabel:"Secondaire", sectionHash:"#/section/secondaire",
    badge:"Secondaire · Module 01",
    title:"Dossiers académiques élèves",
    intro:"Déposez l'acte de naissance de l'élève et la copie de son diplôme : les deux pièces sont obligatoires. À partir de la 5e, déposez également le bulletin de l'ancienne classe. L'état civil est extrait automatiquement de l'acte de naissance, puis vous complétez le reste de la fiche académique.",
    previewTitle:"Dossier académique de l'élève",
    classOptions:["6e","5e","4e","3e","2nde","1re","Terminale"],
    entryClass:"6e",
    afficheSerie:true,
    docs:[
      {key:"acte", label:"📎 Déposer l'acte de naissance de l'élève (image ou PDF scanné)", extract:true},
      {key:"diplome", label:"📎 Déposer la copie du diplôme (image ou PDF scanné)", extract:false},
      {key:"bulletin", label:"📎 Déposer le bulletin de l'ancienne classe (image ou PDF scanné)", extract:false, conditional:true, piece:"Bulletin de l'ancienne classe"}
    ]
  }
};

function docPieceLabel(doc){
  if(doc.piece) return doc.piece;
  if(doc.key === "acte") return "Acte de naissance";
  if(doc.key === "diplome") return "Copie du diplôme";
  return doc.label;
}

function renderInscription(opts){
  renderBreadcrumb(document.getElementById("breadcrumbInscription"), [
    {label:"Accueil", hash:"#/"},
    {label:opts.sectionLabel, hash:opts.sectionHash},
    {label:opts.title, hash:null}
  ]);
  document.getElementById("backFromInscription").onclick = () => goBack(opts.sectionHash);

  document.getElementById("inscBadge").textContent = opts.badge;
  document.getElementById("inscTitle").textContent = opts.title;
  document.getElementById("inscIntro").textContent = opts.intro;
  document.getElementById("inscPreviewTitle").textContent = opts.previewTitle;

  renderLetterhead(document.getElementById("inscLetterhead"));
  renderLetterhead(document.getElementById("inscLetterheadPrint"));

  // listes de classes / années (propres au niveau)
  const classeSel = document.getElementById("f_classe");
  const anneeSel = document.getElementById("f_annee");
  classeSel.innerHTML = "<option value=''>" + t("choisir") + "</option>" + opts.classOptions.map(c => "<option>" + c + "</option>").join("");

  // ---- Série & options (Secondaire) : liés aux séries mises à disposition par la direction ----
  const serieField = document.getElementById("f_serie_field");
  const serieSel = document.getElementById("f_serie");
  const optField = document.getElementById("f_options_field");
  const optBox = document.getElementById("f_options_choisies");
  const choixParNom = {};
  CHOIX_SERIES.forEach(c => { if(!choixParNom[c.eleve]) choixParNom[c.eleve] = c; });

  function peuplerSeries(){
    if(serieField) serieField.style.display = opts.afficheSerie ? "" : "none";
    if(optField) optField.style.display = "none";
    if(!opts.afficheSerie) return;
    serieSel.innerHTML = "<option value=''>" + t("choisir") + "</option>" +
      (SERIES.length
        ? SERIES.map(s => "<option value='" + s.id + "'>" + s.nom + "</option>").join("")
        : "<option value='' disabled>" + t("series_no_configured") + "</option>");
  }
  function peuplerOptionsSerie(){
    if(!opts.afficheSerie) return;
    const sid = serieSel.value;
    const s = serieById(sid);
    if(!s){ optField.style.display = "none"; optBox.innerHTML = ""; return; }
    if(!s.classes.length){ optField.style.display = "none"; optBox.innerHTML = ""; return; }
    // options = union des options de toutes les classes de la série
    const set = new Set();
    s.classes.forEach(c => c.options.forEach(o => set.add(o)));
    const optsList = Array.from(set);
    if(!optsList.length){ optField.style.display = "none"; optBox.innerHTML = ""; return; }
    optField.style.display = "";
    optBox.innerHTML = optsList.map(o =>
      "<label style='font-size:13px;color:var(--ink);'><input type='checkbox' name='option_serie' value='" + o + "'> " + o + "</label>"
        ).join("");
}



  function preremplirSerieDepuisChoix(nomEleve){
    if(!opts.afficheSerie || !nomEleve) return;
    const ch = choixParNom[nomEleve.trim()];
    if(!ch) return;
    const s = SERIES.find(x => x.nom === ch.serie);
    if(s){ serieSel.value = s.id; peuplerOptionsSerie(); }
    // coche les options déjà choisies
    if(ch.options && ch.options.length){
      optBox.querySelectorAll("input[name=option_serie]").forEach(i => {
        i.checked = ch.options.includes(i.value);
      });
      optField.style.display = "";
    }
    showToast(nomEleve + " : série « " + ch.serie + " » pré-remplie d'après son choix d'orientation.");
  }
  // quand on saisit le nom de l'élève, on pré-remplit sa série si un choix existe
  const nomEleveInput = document.getElementById("f_nom");
  if(nomEleveInput){
    nomEleveInput.addEventListener("blur", () => preremplirSerieDepuisChoix(nomEleveInput.value));
  }
  if(serieSel) serieSel.addEventListener("change", peuplerOptionsSerie);
  peuplerSeries();

  // une pièce « conditionnelle » (ex. bulletin de l'ancienne classe) n'est
  // demandée qu'à partir d'une certaine classe (toute classe sauf la classe
  // d'entrée du cycle) ; elle est masquée tant que cette classe n'est pas choisie
  function isDocApplicable(doc){
    if(!doc.conditional) return true;
    const classe = classeSel.value;
    return !!classe && classe !== opts.entryClass;
  }
  function applicableDocs(){
    return opts.docs.filter(isDocApplicable);
  }

  // zones de dépôt des pièces justificatives
  const uploadsEl = document.getElementById("inscUploads");
  uploadsEl.innerHTML = opts.docs.map(d => {
    const hidden = (d.conditional && !isDocApplicable(d)) ? " style='display:none;'" : "";
    return "<div class='insc-upload' id='inscUploadZone-" + d.key + "'" + hidden + ">" +
      "<label class='insc-upload-label' for='inscFileInput-" + d.key + "'>" + d.label + "</label>" +
      "<input type='file' id='inscFileInput-" + d.key + "' accept='image/*,application/pdf'>" +
      "<div class='insc-upload-status' id='inscUploadStatus-" + d.key + "'>" + t("insc_no_document_deposited") + "</div>" +
    "</div>";
  }).join("");

  const form = document.getElementById("inscForm");
  const fsAuto = document.getElementById("inscFieldsetAuto");
  const fsManuel = document.getElementById("inscFieldsetManuel");
  const printBtn = document.getElementById("inscPrintBtn");
  const preview = document.getElementById("inscPreview");

  // état des pièces déposées (null tant que non déposée)
  const deposited = {};
  opts.docs.forEach(d => deposited[d.key] = null);

  function fillCivilState(info){
    const map = {nom:"f_nom", prenom:"f_prenom", date_naissance:"f_dnaiss", lieu_naissance:"f_lnaiss", pere:"f_pere", mere:"f_mere"};
    let found = 0;
    Object.keys(map).forEach(k => {
      const el = document.getElementById(map[k]);
      if(info[k]){ el.value = info[k]; el.setAttribute("data-auto", "true"); found++; }
    });
    return found;
  }

  // réinitialisation à chaque ouverture de la page : formulaire vide et verrouillé
  function resetForm(){
    form.reset();
  classeSel.innerHTML = "<option value=''>" + t("choisir") + "</option>" + opts.classOptions.map(c => "<option>" + c + "</option>").join("");
    if(serieField){ serieField.style.display = opts.afficheSerie ? "" : "none"; }
    if(serieSel) serieSel.innerHTML = "<option value=''>" + t("choisir") + "</option>";
    if(optField) optField.style.display = "none";
    if(optBox) optBox.innerHTML = "";
    fsAuto.setAttribute("disabled-look", "true");
    fsManuel.setAttribute("disabled-look", "true");
    printBtn.disabled = true;
    preview.classList.remove("show");
    document.querySelectorAll("#inscFieldsetAuto input").forEach(i => i.removeAttribute("data-auto"));
    opts.docs.forEach(d => {
      deposited[d.key] = null;
      const zone = document.getElementById("inscUploadZone-" + d.key);
      const status = document.getElementById("inscUploadStatus-" + d.key);
      zone.classList.remove("has-file");
      zone.style.display = (d.conditional && !isDocApplicable(d)) ? "none" : "";
      status.className = "insc-upload-status";
      status.textContent = t("insc_no_document_deposited");
      document.getElementById("inscFileInput-" + d.key).value = "";
    });
  }

  // le formulaire se déverrouille uniquement quand les pièces APPLICABLES
  // (selon la classe choisie) sont toutes déposées
  function allDeposited(){
    return applicableDocs().every(d => deposited[d.key]);
  }

  // déverrouille / verrouille les champs selon que les pièces applicables
  // sont toutes déposées ou non
  function refreshLock(){
    if(allDeposited()){
      fsAuto.removeAttribute("disabled-look");
      fsManuel.removeAttribute("disabled-look");
    } else {
      fsAuto.setAttribute("disabled-look", "true");
      fsManuel.setAttribute("disabled-look", "true");
    }
  }

  // quand la classe change, on (ré)affiche les pièces conditionnelles
  // (ex. bulletin de l'ancienne classe) et on revérifie le verrouillage
  classeSel.onchange = () => {
    opts.docs.forEach(d => {
      if(d.conditional){
        const zone = document.getElementById("inscUploadZone-" + d.key);
        zone.style.display = isDocApplicable(d) ? "" : "none";
      }
    });
    refreshLock();
  };

  opts.docs.forEach(d => {
    const input = document.getElementById("inscFileInput-" + d.key);
    const zone = document.getElementById("inscUploadZone-" + d.key);
    const status = document.getElementById("inscUploadStatus-" + d.key);

    input.onchange = async () => {
      const file = input.files[0];
      if(!file) return;
      zone.classList.add("has-file");
      status.className = "insc-upload-status";
      status.textContent = t("insc_doc_analyse_en_cours");
      deposited[d.key] = {name: file.name, type: file.type};

      if(d.extract){
        // lecture automatique de l'état civil à partir de l'acte de naissance
        if(file.type === "application/pdf"){
          status.className = "insc-upload-status ok";
          status.textContent = t("insc_doc_pdf_manuel");
        } else {
          try{
            const reader = new FileReader();
            const dataUrl = await new Promise((res, rej) => {
              reader.onload = () => res(reader.result);
              reader.onerror = rej;
              reader.readAsDataURL(file);
            });
            const Tesseract = await loadTesseract();
            const { data: { text } } = await Tesseract.recognize(dataUrl, "fra");
            const info = extractCivilStateFromText(text);
            const found = fillCivilState(info);
            if(found > 0){
              status.className = "insc-upload-status ok";
              status.textContent = "✓ " + found + " " + t("insc_doc_champs_extraits").replace("{0}", found);
            } else {
              status.className = "insc-upload-status err";
              status.textContent = t("insc_doc_lecture_echoue_champs");
            }
          } catch(err){
            status.className = "insc-upload-status err";
              status.textContent = t("insc_doc_lecture_echoue_erreur").replace("{0}", err.message);
          }
        }
      } else {
        status.className = "insc-upload-status ok";
        status.textContent = "✓ " + docPieceLabel(d) + " déposé(e).";
      }

      refreshLock();
      if(!allDeposited()){
        const restantes = applicableDocs().filter(x => !deposited[x.key]).map(x => docPieceLabel(x)).join(" et ");
        showToast(t("inscription_toast_piece_recue") + " " + restantes + ".");
      }
    };
  });

  form.onsubmit = (e) => {
    e.preventDefault();
    if(!allDeposited()){
      showToast(t("inscription_toast_depose_pieces") + " " + (opts.docs.length > 1 ? t("inscription_toast_all_pieces") : t("inscription_toast_acte")) + " " + t("inscription_toast_depose_pieces_suffix"));
      return;
    }
    const fd = new FormData(form);
    const labels = {
      nom:t("inscription_nom"), prenom:t("inscription_prenom"), date_naissance:t("inscription_date_naissance"), lieu_naissance:t("inscription_lieu_naissance"),
      pere:t("inscription_pere"), mere:t("inscription_mere"), classe:t("inscription_classe"), annee_scolaire:t("inscription_annee_scolaire"), sexe:t("inscription_sexe"),
      adresse:t("inscription_adresse"), tel_parent:t("inscription_tel_parent"), email_parent:t("inscription_email_parent")
    };
    const _sess = getSession(), _oc = _sess ? orgInscriptionCheck(_sess.cat) : "";
    if(_oc){ showToast(_oc); return; }
    const required = ["nom","prenom","date_naissance","lieu_naissance","classe","annee_scolaire","tel_parent"];
    for(const key of required){
      if(!fd.get(key)){
        showToast(t("inscription_toast_complete_field") + " « " + labels[key] + " » " + t("inscription_toast_complete_field_suffix"));
        return;
      }
    }

    const rowsEl = document.getElementById("inscPreviewRows");
    rowsEl.innerHTML = Object.keys(labels).map(k => {
      const v = fd.get(k) || "—";
      return "<div class='insc-sheet-row'><span>" + labels[k] + "</span><span>" + v + "</span></div>";
    }).join("");

    // série & options (Secondaire uniquement)
    if(opts.afficheSerie){
      const s = serieById(serieSel.value);
      const serieNom = s ? s.nom : (fd.get("serie") || "—");
      const optSerie = Array.from(optBox.querySelectorAll("input[name=option_serie]:checked")).map(i => i.value);
      rowsEl.innerHTML +=
        "<div class='insc-sheet-row'><span>" + t("insc_serie_label") + "</span><span>" + serieNom + "</span></div>" +
        "<div class='insc-sheet-row'><span>Options</span><span>" + (optSerie.length ? optSerie.join(", ") : "—") + "</span></div>";
    }

    // pièces justificatives déposées
    const docsEl = document.getElementById("inscPreviewDocs");
    docsEl.innerHTML =
      "<div style='font-family:var(--font-mono);font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-soft);margin-bottom:8px;'>Pièces justificatives déposées</div>" +
      opts.docs.map(d => {
        const dep = deposited[d.key];
        return "<div class='insc-sheet-row'><span>" + docPieceLabel(d) + "</span><span>✓ " + (dep ? dep.name : "—") + "</span></div>";
      }).join("");

    const serieChoisie = opts.afficheSerie ? (serieById(serieSel.value) || {}).nom || fd.get("serie") || "" : "";
    const optionsChoisies = opts.afficheSerie
      ? Array.from(optBox.querySelectorAll("input[name=option_serie]:checked")).map(i => i.value)
      : [];

    const _rec = {
      id: orgUid(),
      nom: fd.get("nom"), prenom: fd.get("prenom"), classe: fd.get("classe"),
      anneeScolaire: fd.get("annee_scolaire"), dateNaissance: fd.get("date_naissance"),
      lieuNaissance: fd.get("lieu_naissance"), pere: fd.get("pere"), mere: fd.get("mere"),
      sexe: fd.get("sexe"), adresse: fd.get("adresse"),
      telParent: fd.get("tel_parent"), emailParent: fd.get("email_parent"),
      serie: serieChoisie, options: optionsChoisies,
      // L'élève n'est admis définitivement qu'une fois sa scolarité payée
      // et validée par le gestionnaire des finances (module Frais de scolarité).
      statut: "en_attente_paiement"
    };
    // enregistré dans l'organisation (persistant) ; la liste STUDENTS est reconstruite depuis celle-ci
    if(_sess) orgAdoptStudent(_sess.cat, _rec); else STUDENTS.push(_rec);

    document.getElementById("inscPreview").classList.add("show");
    printBtn.disabled = false;
    showToast(t("inscription_toast_enregistre"));
    document.getElementById("inscPreview").scrollIntoView({behavior:"smooth", block:"start"});
  };

  printBtn.onclick = () => window.print();

  resetForm();
  showScreen("screen-inscription");
}
