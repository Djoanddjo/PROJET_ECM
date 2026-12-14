/* ============================================================================
   GESCOLA · Frais de scolarité : dépôts, validation, reçus, admission
   ============================================================================ */

/* =======================================================================
   FRAIS DE SCOLARITÉ
   ======================================================================= */

// Compte de dépôt de l'établissement — configuration locale (pas de vraie
// connexion bancaire). Vide par défaut, à configurer par la direction/le
// gestionnaire des finances.
const BANK_ACCOUNT_CONFIG = {banque:"", numero:""};

// Paiements déclarés. Aucune donnée d'exemple : tout démarre vide.
const PAYMENTS = [];
let paymentIdCounter = 1;

function statutLabel(statut){
  return statut === "admis"
    ? "<span class='frais-status-chip admis'>" + t("frais_admis_paye") + "</span>"
    : "<span class='frais-status-chip attente'>En attente de paiement</span>";
}

function renderFraisAccountBox(){
  const box = document.getElementById("fraisAccountBox");
  if(!BANK_ACCOUNT_CONFIG.banque || !BANK_ACCOUNT_CONFIG.numero){
    box.className = "frais-account";
    box.innerHTML =
      "<p style='margin:0 0 12px;font-size:13.5px;color:var(--ink-soft);'>" + t("frais_no_account_configured") + "</p>" +
      "<div class='frais-account-row'>" +
        "<div class='insc-field'><label>Banque</label><select id='fraisCfgBanque'>" +
          "<option value=''>— Choisir —</option><option>UBA</option><option>NFC Bank</option><option>CCA Bank</option><option>Autre</option>" +
        "</select></div>" +
        "<div class='insc-field'><label>Numéro de compte</label><input type='text' id='fraisCfgNumero' placeholder='Ex. CM21 0000 1234 5678'></div>" +
        "<button type='button' class='btn primary' id='fraisCfgSaveBtn'>Enregistrer le compte</button>" +
      "</div>";
    document.getElementById("fraisCfgSaveBtn").onclick = () => {
      const banque = document.getElementById("fraisCfgBanque").value;
      const numero = document.getElementById("fraisCfgNumero").value.trim();
      if(!banque || !numero){ showToast(t("frais_toast_banque_required")); return; }
      BANK_ACCOUNT_CONFIG.banque = banque;
      BANK_ACCOUNT_CONFIG.numero = numero;
      renderFraisAccountBox();
      showToast(t("frais_toast_account_configured"));
    };
  } else {
    box.className = "frais-account configured";
    box.innerHTML =
      "<div class='frais-account-row' style='justify-content:space-between;'>" +
        "<div><strong>🏦 Compte de dépôt de l'établissement</strong><br>" +
          "<span style='font-family:var(--font-mono);font-size:12.5px;color:var(--ink-soft);'>" +
            BANK_ACCOUNT_CONFIG.banque + " — Compte n° " + BANK_ACCOUNT_CONFIG.numero +
          "</span></div>" +
        "<button type='button' class='btn ghost' id='fraisCfgEditBtn' style='font-size:11.5px;padding:7px 12px;'>Modifier</button>" +
      "</div>";
    document.getElementById("fraisCfgEditBtn").onclick = () => {
      BANK_ACCOUNT_CONFIG.banque = ""; BANK_ACCOUNT_CONFIG.numero = "";
      renderFraisAccountBox();
    };
  }
}

function renderReceipt(payment, student){
  const etabBlock = isEtablissementConfigured()
    ? "<div class='insc-logo'>" + ETABLISSEMENT.initiales + "</div><div class='insc-etab'><h2>" + ETABLISSEMENT.nom + "</h2><div class='insc-meta'><span>🌐 " + ETABLISSEMENT.siteWeb + "</span>" + ETABLISSEMENT.contacts.map(c => "<span>📞 " + c + "</span>").join("") + "</div></div>"
    : "<div class='insc-logo insc-logo-empty'>🏫</div><div class='insc-etab'><h2>" + t("etab_non_configure") + "</h2><div class='insc-meta'><span>" + t("etab_a_renseigner_module") + "</span></div></div>";

  document.getElementById("fraisReceiptZone").innerHTML =
    "<div class='insc-sheet'>" +
      "<div class='insc-letterhead'>" + etabBlock + "</div>" +
      "<h3 style='text-align:center;font-family:var(--font-display);margin:16px 0 4px;'>Reçu de paiement de scolarité</h3>" +
      "<p style='text-align:center;font-family:var(--font-mono);font-size:12px;color:var(--ink-soft);margin:0 0 18px;'>N° " + payment.id + " · Validé le " + payment.dateValidation + "</p>" +
      "<div class='insc-sheet-row'><span>Élève</span><span>" + student.nom + " " + student.prenom + "</span></div>" +
      "<div class='insc-sheet-row'><span>Classe</span><span>" + student.classe + "</span></div>" +
      "<div class='insc-sheet-row'><span>Date de naissance</span><span>" + (student.dateNaissance || "—") + "</span></div>" +
      "<div class='insc-sheet-row'><span>Lieu de naissance</span><span>" + (student.lieuNaissance || "—") + "</span></div>" +
      "<div class='insc-sheet-row'><span>Montant déposé</span><span>" + Number(payment.montant).toLocaleString("fr-FR") + " FCFA</span></div>" +
      "<div class='insc-sheet-row'><span>Date du dépôt</span><span>" + payment.date + "</span></div>" +
      "<div class='insc-sheet-row'><span>Banque</span><span>" + payment.banque + "</span></div>" +
      "<div class='insc-sheet-row'><span>Référence</span><span>" + (payment.reference || "—") + "</span></div>" +
      "<div class='insc-sheet-row'><span>Statut</span><span>" + t("frais_paye_admis_definitif") + "</span></div>" +
    "</div>";
  window.print();
}

function renderFraisPayments(){
  const pendingEl = document.getElementById("fraisPendingList");
  const validatedEl = document.getElementById("fraisValidatedList");

  const pending = PAYMENTS.filter(p => p.statut === "en_attente_validation");
  const validated = PAYMENTS.filter(p => p.statut === "valide");

  pendingEl.innerHTML = pending.length === 0
    ? "<p style='color:var(--ink-soft);font-size:13px;'>" + t("frais_no_paiements_attente") + "</p>"
    : pending.map(p => {
        const s = STUDENTS.find(st => st.id === p.studentId);
        return "<div class='frais-payment-item'>" +
          "<div class='frais-payment-meta'><strong>" + (s ? s.nom + " " + s.prenom : "Élève inconnu") + "</strong> — " + Number(p.montant).toLocaleString("fr-FR") + " FCFA" +
            "<span class='frais-meta-sub'>" + p.banque + " · Réf. " + (p.reference || "—") + " · Déposé le " + p.date + (p.preuve ? " · <a href='" + p.preuve.url + "' target='_blank' rel='noopener'>Voir la preuve</a>" : "") + "</span>" +
          "</div>" +
          "<button type='button' class='btn primary' data-id='" + p.id + "' style='font-size:12px;'>✓ Valider le paiement</button>" +
        "</div>";
      }).join("");

  pendingEl.querySelectorAll("button[data-id]").forEach(btn => {
    btn.onclick = () => {
      const payment = PAYMENTS.find(p => p.id === btn.getAttribute("data-id"));
      const student = STUDENTS.find(s => s.id === payment.studentId);
      if(!student){ showToast(t("frais_toast_student_not_found")); return; }
      payment.statut = "valide";
      payment.dateValidation = new Date().toLocaleDateString("fr-FR");
      student.statut = "admis";
      if(typeof orgSetStudentStatut === "function") orgSetStudentStatut(student.id, "admis");
      renderFraisPayments();
      drawFraisEleveOptions();
      showToast(student.nom + " " + student.prenom + " " + t("frais_toast_student_admitted"));
    };
  });

  validatedEl.innerHTML = validated.length === 0
    ? "<p style='color:var(--ink-soft);font-size:13px;'>" + t("frais_toast_no_validated_payments") + "</p>"
    : validated.slice().reverse().map(p => {
        const s = STUDENTS.find(st => st.id === p.studentId);
        return "<div class='frais-payment-item'>" +
          "<div class='frais-payment-meta'><strong>" + (s ? s.nom + " " + s.prenom : t("frais_toast_unknown_student")) + "</strong> — " + Number(p.montant).toLocaleString("fr-FR") + " FCFA" +
            "<span class='frais-meta-sub'>" + t("frais_toast_validated_on") + " " + p.dateValidation + " · " + p.banque + "</span></div>" +
          "<button type='button' class='btn ghost' data-receipt='" + p.id + "' style='font-size:12px;'>🖨️ " + t("frais_toast_download_receipt") + "</button>" +
        "</div>";
      }).join("");

  validatedEl.querySelectorAll("button[data-receipt]").forEach(btn => {
    btn.onclick = () => {
      const payment = PAYMENTS.find(p => p.id === btn.getAttribute("data-receipt"));
      const student = STUDENTS.find(s => s.id === payment.studentId);
      if(!student){ showToast(t("frais_toast_student_not_found")); return; }
      renderReceipt(payment, student);
    };
  });
}

function drawFraisEleveOptions(){
  const sel = document.getElementById("fraisEleve");
  if(STUDENTS.length === 0){
    sel.innerHTML = "<option value=''>" + t("frais_no_students_enrolled") + "</option>";
    return;
  }
  sel.innerHTML = STUDENTS.map(s =>
    "<option value='" + s.id + "'>" + s.nom + " " + s.prenom + " — " + s.classe +
    (s.statut === "admis" ? " (" + t("frais_deja_admis") + ")" : " (" + t("frais_en_attente_paiement") + ")") + "</option>"
  ).join("");
}

function renderFrais(sectionKey, sectionLabel, sectionHash, badgeText){
  sectionKey = sectionKey || "primaire";
  sectionLabel = sectionLabel || "Primaire";
  sectionHash = sectionHash || "#/section/primaire";
  badgeText = badgeText || (sectionLabel + " · Module");
  document.getElementById("fraisBadge").textContent = badgeText + " — " + t("suffix_frais");
  renderBreadcrumb(document.getElementById("breadcrumbFrais"), [
    {label:t("accueil"), hash:"#/"},
    {label:sectionLabel, hash:sectionHash},
    {label:t("suffix_frais"), hash:null}
  ]);
  document.getElementById("backFromFrais").onclick = () => goBack(sectionHash);

  renderFraisAccountBox();
  drawFraisEleveOptions();
  renderFraisPayments();
  document.getElementById("fraisDate").value = new Date().toISOString().slice(0,10);

  let fraisPreuveFile = null;
  document.getElementById("fraisPreuve").onchange = (e) => {
    const file = e.target.files[0];
    fraisPreuveFile = file ? {name:file.name, url:URL.createObjectURL(file)} : null;
  };

  document.getElementById("fraisForm").onsubmit = (e) => {
    e.preventDefault();
    const studentId = document.getElementById("fraisEleve").value;
    const montant = document.getElementById("fraisMontant").value;
    const date = document.getElementById("fraisDate").value;
    const banque = document.getElementById("fraisBanque").value;
    const reference = document.getElementById("fraisReference").value.trim();

    if(!studentId){ showToast(t("frais_toast_choose_student")); return; }
    if(!montant || Number(montant) <= 0){ showToast(t("frais_toast_valid_amount")); return; }
    if(!date){ showToast(t("frais_toast_date_required")); return; }
    if(!banque){ showToast(t("frais_toast_bank_required")); return; }

    PAYMENTS.push({
      id: "PAY" + (paymentIdCounter++),
      studentId, montant, date, banque, reference,
      preuve: fraisPreuveFile,
      statut: "en_attente_validation",
      dateValidation: null
    });

    e.target.reset();
    document.getElementById("fraisDate").value = new Date().toISOString().slice(0,10);
    fraisPreuveFile = null;
    renderFraisPayments();
    showToast(t("frais_toast_deposit_declared"));
  };

  showScreen("screen-frais");
}
