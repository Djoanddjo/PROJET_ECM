/* ============================================================================
   GESCOLA · Examens officiels : dépôt du dossier du candidat
   ============================================================================ */

/* =======================================================================
   EXAMENS OFFICIELS — DÉPÔT DU DOSSIER DU CANDIDAT
   Le candidat dépose sur la plateforme toutes les pièces scannées de
   son dossier d'examen officiel (BEPC, Probatoire, Baccalauréat).
   ======================================================================= */
const EXAMENS_CONFIG = {
  sectionKey:"secondaire", sectionLabel:"Secondaire", sectionHash:"#/section/secondaire",
  badge:"Secondaire · Module 05",
  title:"Dépôt du dossier de candidat aux examens officiels",
  // Liste des pièces constituant un dossier d'examen complet (scannées).
  docs:[
    {key:"acte", label:"📎 Acte de naissance du candidat (image ou PDF scanné)"},
    {key:"photo", label:"📎 Photo d'identité récente du candidat (image)"},
    {key:"bulletin", label:"📎 Bulletins de l'ancienne classe / dernier établissement (image ou PDF scanné)"},
    {key:"certificat", label:"📎 Certificat de scolarité ou de radiation (image ou PDF scanné)"},
    {key:"piece", label:"📎 Pièce d'identité du parent / tuteur (image ou PDF scanné)"},
    {key:"fiche", label:"📎 Fiche de préinscription dûment remplie (image ou PDF scanné)"}
  ]
};

function docExamLabel(doc){
  const map = {
    acte:"Acte de naissance", photo:"Photo d'identité",
    bulletin:"Bulletin de l'ancienne classe", certificat:"Certificat de scolarité / radiation",
    piece:"Pièce d'identité du tuteur", fiche:"Fiche de préinscription"
  };
  return map[doc.key] || doc.label;
}

function renderExamens(){
  const opts = EXAMENS_CONFIG;
  renderBreadcrumb(document.getElementById("breadcrumbExamens"), [
    {label:t("accueil"), hash:"#/"},
    {label:opts.sectionLabel, hash:opts.sectionHash},
    {label:t("examens_titre"), hash:null}
  ]);
  document.getElementById("backFromExamens").onclick = () => goBack(opts.sectionHash);

  document.getElementById("examBadge").textContent = opts.badge;
  document.getElementById("examPreviewTitle").textContent = t("examens_recu_titre");

  renderLetterhead(document.getElementById("examLetterhead"));
  renderLetterhead(document.getElementById("examLetterheadPrint"));

  // zones de dépôt des pièces du dossier
  const uploadsEl = document.getElementById("examUploads");
  uploadsEl.innerHTML = opts.docs.map(d =>
    "<div class='insc-upload' id='examUploadZone-" + d.key + "'>" +
      "<label class='insc-upload-label' for='examFileInput-" + d.key + "'>" + d.label + "</label>" +
      "<input type='file' id='examFileInput-" + d.key + "' accept='image/*,application/pdf'>" +
      "<div class='insc-upload-status' id='examUploadStatus-" + d.key + "'>" + t("insc_no_document_deposited") + "</div>" +
    "</div>"
  ).join("");

  const form = document.getElementById("examForm");
  const fsIdentite = document.getElementById("examFieldsetIdentite");
  const fsDossier = document.getElementById("examFieldsetDossier");
  const printBtn = document.getElementById("examPrintBtn");
  const preview = document.getElementById("examPreview");

  // état des pièces déposées (null tant que non déposée)
  const deposited = {};
  opts.docs.forEach(d => deposited[d.key] = null);

  function allDeposited(){
    return opts.docs.every(d => deposited[d.key]);
  }

  // les champs se déverrouillent quand toutes les pièces du dossier sont déposées
  function refreshLock(){
    if(allDeposited()){
      fsIdentite.removeAttribute("disabled-look");
      fsDossier.removeAttribute("disabled-look");
    } else {
      fsIdentite.setAttribute("disabled-look", "true");
      fsDossier.setAttribute("disabled-look", "true");
    }
  }

  // réinitialisation à chaque ouverture de la page
  function resetForm(){
    form.reset();
    fsIdentite.setAttribute("disabled-look", "true");
    fsDossier.setAttribute("disabled-look", "true");
    printBtn.disabled = true;
    preview.classList.remove("show");
    opts.docs.forEach(d => {
      deposited[d.key] = null;
      const zone = document.getElementById("examUploadZone-" + d.key);
      const status = document.getElementById("examUploadStatus-" + d.key);
      zone.classList.remove("has-file");
      status.className = "insc-upload-status";
      status.textContent = t("insc_no_document_deposited");
      const input = document.getElementById("examFileInput-" + d.key);
      if(input) input.value = "";
    });
  }

  opts.docs.forEach(d => {
    const input = document.getElementById("examFileInput-" + d.key);
    const zone = document.getElementById("examUploadZone-" + d.key);
    const status = document.getElementById("examUploadStatus-" + d.key);
    input.onchange = () => {
      const file = input.files[0];
      if(!file) return;
      zone.classList.add("has-file");
      deposited[d.key] = {name: file.name, type: file.type};
      status.className = "insc-upload-status ok";
      status.textContent = "✓ " + docExamLabel(d) + " déposé(e) : " + file.name;
      refreshLock();
      if(!allDeposited()){
        const restantes = opts.docs.filter(x => !deposited[x.key]).map(x => docExamLabel(x)).join(", ");
        showToast(t("examens_piece_recue") + " " + restantes + ".");
      }
    };
  });

  form.onsubmit = (e) => {
    e.preventDefault();
    if(!allDeposited()){
      const restantes = opts.docs.filter(x => !deposited[x.key]).map(x => docExamLabel(x)).join(", ");
      showToast(t("examens_piece_manquante") + " " + restantes + " " + t("examens_piece_manquante_suffix") + ".");
      return;
    }
    const fd = new FormData(form);
    const labels = {
      nom:t("examens_nom"), prenom:t("examens_prenom"), examen:t("examens_examen"),
      centre:t("examens_centre"), annee_scolaire:t("examens_annee_scolaire"), tel:t("examens_tel")
    };
    const required = ["nom","prenom","examen","centre","annee_scolaire","tel"];
    for(const key of required){
      if(!fd.get(key)){
        showToast(t("examens_toast_complete_field") + " « " + labels[key] + " » " + t("examens_toast_complete_field_suffix"));
        return;
      }
    }

    const rowsEl = document.getElementById("examPreviewRows");
    rowsEl.innerHTML = Object.keys(labels).map(k =>
      "<div class='insc-sheet-row'><span>" + labels[k] + "</span><span>" + (fd.get(k) || "—") + "</span></div>"
    ).join("");

    const docsEl = document.getElementById("examPreviewDocs");
    docsEl.innerHTML =
      "<div style='font-family:var(--font-mono);font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-soft);margin-bottom:8px;'>Pièces du dossier déposées</div>" +
      opts.docs.map(d => {
        const dep = deposited[d.key];
        return "<div class='insc-sheet-row'><span>" + docExamLabel(d) + "</span><span>✓ " + (dep ? dep.name : "—") + "</span></div>";
      }).join("");

    preview.classList.add("show");
    printBtn.disabled = false;
    showToast(t("examens_dossier_candidat_depose"));
    preview.scrollIntoView({behavior:"smooth", block:"start"});
  };

  printBtn.onclick = () => window.print();

  resetForm();
  showScreen("screen-examens");
}
