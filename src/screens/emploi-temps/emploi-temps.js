/* ============================================================================
   GESCOLA · Emploi du temps & programmes (dépôt de documents)
   ============================================================================ */

/* =======================================================================
   EMPLOI DU TEMPS & PROGRAMMES DES MATIÈRES (dépôt de documents par la direction)
   ======================================================================= */

// Documents déposés par la direction, conservés en mémoire pour la session en
// cours (via URL.createObjectURL). Aucune donnée d'exemple : tout démarre vide.
const CLASS_DOCUMENTS = {};
function getClassDocuments(classe){
  if(!CLASS_DOCUMENTS[classe]){
    CLASS_DOCUMENTS[classe] = {edt: null, programme: null};
  }
  return CLASS_DOCUMENTS[classe];
}

function formatFileSize(bytes){
  if(bytes < 1024) return bytes + " o";
  if(bytes < 1024*1024) return (bytes/1024).toFixed(0) + " Ko";
  return (bytes/(1024*1024)).toFixed(1) + " Mo";
}

function renderDocCard(el, doc, emptyLabel){
  if(!doc){
    el.className = "doc-current empty";
    el.innerHTML = emptyLabel;
    return;
  }
  el.className = "doc-current";
  el.innerHTML =
    "<iframe class='doc-preview' src='" + doc.url + "' title='" + doc.name + "'></iframe>" +
    "<div class='doc-row'>" +
      "<div class='doc-info'>" +
        "<span class='doc-name'>" + doc.name + "</span>" +
        "<span class='doc-meta'>" + formatFileSize(doc.size) + " · déposé le " + doc.date + "</span>" +
      "</div>" +
      "<a class='doc-open' href='" + doc.url + "' download='" + doc.name + "'>⬇️ Télécharger le PDF</a>" +
    "</div>";
}

function renderEmploi(){
  renderBreadcrumb(document.getElementById("breadcrumbEmploi"), [
    {label:t("accueil"), hash:"#/"},
    {label:getContent("primaire_label"), hash:"#/section/primaire"},
    {label:t("crumb_emploi"), hash:null}
  ]);
  document.getElementById("backFromEmploi").onclick = () => goBack("#/section/primaire");

  const select = document.getElementById("emploiClasseSelect");
  select.innerHTML = CLASSES_CONFIG.map(c => "<option value='" + c.classe + "'>" + c.classe + "</option>").join("");

  const fileEDT = document.getElementById("emploiFileEDT");
  const fileProg = document.getElementById("emploiFileProg");
  const curEDT = document.getElementById("emploiCurrentEDT");
  const curProg = document.getElementById("emploiCurrentProg");

  function draw(classe){
    const docs = getClassDocuments(classe);
    renderDocCard(curEDT, docs.edt, t("emploi_no_edt") + " " + classe + ".");
    renderDocCard(curProg, docs.programme, t("emploi_no_prog") + " " + classe + ".");
  }

  function handleUpload(input, key, label){
    input.onchange = () => {
      const file = input.files[0];
      if(!file) return;
      if(file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")){
        showToast(t("emploi_toast_pdf_only"));
        input.value = "";
        return;
      }
      const classe = select.value;
      const docs = getClassDocuments(classe);
      if(docs[key] && docs[key].url) URL.revokeObjectURL(docs[key].url);
      docs[key] = {
        name: file.name,
        size: file.size,
        url: URL.createObjectURL(file),
        date: new Date().toLocaleDateString("fr-FR")
      };
      draw(classe);
      showToast(t(label) + " " + t("emploi_toast_updated") + " " + classe + ".");
      input.value = "";
    };
  }
  handleUpload(fileEDT, "edt", "emploi_edt");
  handleUpload(fileProg, "programme", "emploi_prog");

  draw(select.value || CLASSES_CONFIG[0].classe);
  select.onchange = () => draw(select.value);

  showScreen("screen-emploi");
}
