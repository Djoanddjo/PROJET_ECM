/* ============================================================================
   GESCOLA · Bibliothèque scolaire : catalogue, emprunts, réservations, pénalités, stats
   ============================================================================ */

/* =======================================================================
   BIBLIOTHÈQUE SCOLAIRE — système complet (catalogue, emprunts, réservations,
   pénalités, avis, gestion, comptes, statistiques). Port du principe de
   fonctionnement d'une médiathèque numérique, adapté au design GESCOLA,
   sans login (pas encore de système d'authentification dans GESCOLA) et
   sans aucune donnée d'exemple : tout démarre vide.
   ======================================================================= */

const BIB_DB = {
  documents: [],
  emprunts: [],
  reservations: [],
  penalites: [],
  avis: [],
  notifications: [],
  statutsMembres: {}, // studentId -> "ACTIF" / "SUSPENDU"
  _seq: 1000
};
const BIB_QUOTA_EMPRUNTS = 3;

function bibNextId(){ return ++BIB_DB._seq; }
function bibToday(){ return new Date(); }
function bibFmt(d){
  if(!d) return "—";
  const dt = (d instanceof Date) ? d : new Date(d);
  return dt.toLocaleDateString("fr-FR");
}
function bibAddDays(date, n){ const d = new Date(date); d.setDate(d.getDate()+n); return d; }
function bibDiffDays(a,b){ return Math.round((new Date(a) - new Date(b)) / (1000*60*60*24)); }

function bibNotifier(studentId, type, contenu){
  BIB_DB.notifications.unshift({id:bibNextId(), studentId, type, contenu, dateEnvoi:new Date(), lu:false});
}

function bibMemberStatus(studentId){
  return BIB_DB.statutsMembres[studentId] || "ACTIF";
}

/* Recherche multicritère */
function bibRechercher({texte="", categorie="", type=""}={}){
  texte = texte.trim().toLowerCase();
  return BIB_DB.documents.filter(doc => {
    const matchTexte = !texte || doc.titre.toLowerCase().includes(texte) || doc.auteur.toLowerCase().includes(texte) || (doc.isbn||"").includes(texte);
    const matchCat = !categorie || doc.categorie === categorie;
    const matchType = !type || doc.type === type;
    return matchTexte && matchCat && matchType;
  });
}

/* Disponibilité (physique = exemplaire libre / numérique = quota d'accès simultané) */
function bibDisponibilite(doc){
  if(doc.type === "PHYSIQUE"){
    const total = doc.exemplaires.length;
    const dispo = doc.exemplaires.filter(e => e.statut === "DISPONIBLE").length;
    return {disponible: dispo > 0, dispo, total};
  }
  const enCours = BIB_DB.emprunts.filter(e => e.idDocument === doc.id && e.statut === "EN_COURS").length;
  return {disponible: enCours < doc.quotaAccesSimultane, dispo: doc.quotaAccesSimultane - enCours, total: doc.quotaAccesSimultane};
}

function bibEmpruntsActifs(studentId){
  return BIB_DB.emprunts.filter(e => e.idAdherent === studentId && e.statut === "EN_COURS");
}

/* Emprunter un document */
function bibEmprunter(studentId, idDocument){
  const student = STUDENTS.find(s => s.id === studentId);
  const doc = BIB_DB.documents.find(d => d.id === idDocument);
  if(student.statut !== "admis") return {ok:false, msg:t("biblio_emprunt_admis_only")};
  if(bibMemberStatus(studentId) !== "ACTIF") return {ok:false, msg:"Compte bibliothèque suspendu : emprunt impossible."};
  if(bibEmpruntsActifs(studentId).length >= BIB_QUOTA_EMPRUNTS)
    return {ok:false, msg:"Quota d'emprunts simultanés atteint (" + BIB_QUOTA_EMPRUNTS + ")."};

  const dispo = bibDisponibilite(doc);
  if(!dispo.disponible) return {ok:false, msg:"Document indisponible. Vous pouvez le réserver.", proposerReservation:true};

  let idExemplaire = null;
  if(doc.type === "PHYSIQUE"){
    const ex = doc.exemplaires.find(e => e.statut === "DISPONIBLE");
    ex.statut = "EMPRUNTE";
    idExemplaire = ex.id;
  }
  const duree = doc.type === "PHYSIQUE" ? 14 : 21;
  const emprunt = {id:bibNextId(), idAdherent:studentId, idExemplaire, idDocument:doc.id, dateEmprunt:bibToday(), dateEcheance:bibAddDays(bibToday(), duree), dateRetour:null, statut:"EN_COURS", prolongations:0};
  BIB_DB.emprunts.push(emprunt);
  bibNotifier(studentId, "CONFIRMATION", "Emprunt confirmé : « " + doc.titre + " », à rendre le " + bibFmt(emprunt.dateEcheance) + ".");
  return {ok:true, msg:"« " + doc.titre + " » emprunté avec succès. Échéance : " + bibFmt(emprunt.dateEcheance) + "."};
}

/* Réserver un document */
function bibReserver(studentId, idDocument){
  const student = STUDENTS.find(s => s.id === studentId);
  const doc = BIB_DB.documents.find(d => d.id === idDocument);
  if(student.statut !== "admis") return {ok:false, msg:t("biblio_reservation_admis_only")};
  const deja = BIB_DB.reservations.find(r => r.idAdherent === studentId && r.idDocument === idDocument && r.statut === "EN_ATTENTE");
  if(deja) return {ok:false, msg:t("biblio_already_reserved")};
  const rang = BIB_DB.reservations.filter(r => r.idDocument === idDocument && r.statut === "EN_ATTENTE").length + 1;
  BIB_DB.reservations.push({id:bibNextId(), idAdherent:studentId, idDocument, dateReservation:bibToday(), statut:"EN_ATTENTE", rang});
  bibNotifier(studentId, "RESERVATION", "Réservation enregistrée pour « " + doc.titre + " » (position " + rang + " dans la file).");
  return {ok:true, msg:"Réservation enregistrée, position " + rang + " dans la file d'attente."};
}
function bibAnnulerReservation(idReservation){
  const r = BIB_DB.reservations.find(x => x.id === idReservation);
  r.statut = "ANNULEE";
  return {ok:true, msg:"Réservation annulée."};
}

/* Lire en ligne / télécharger une ressource numérique (nécessite un emprunt actif) */
function bibAccederRessource(studentId, idDocument, mode){
  const doc = BIB_DB.documents.find(d => d.id === idDocument);
  const emprunt = BIB_DB.emprunts.find(e => e.idAdherent === studentId && e.idDocument === idDocument && e.statut === "EN_COURS");
  if(!emprunt) return {ok:false, msg:t("biblio_no_active_loan")};
  if(mode === "telecharger" && doc.fichierUrl){
    const a = document.createElement("a");
    a.href = doc.fichierUrl; a.download = doc.fichierNom || (doc.titre + ".pdf");
    document.body.appendChild(a); a.click(); a.remove();
  } else if(mode === "lire" && doc.fichierUrl){
    window.open(doc.fichierUrl, "_blank");
  }
  return {ok:true, msg:(mode === "telecharger" ? "Téléchargement" : "Lecture en ligne") + " autorisé — accès valable jusqu'au " + bibFmt(emprunt.dateEcheance) + "."};
}

/* Prolongation d'un emprunt (une seule fois, sauf réservation en attente) */
function bibProlonger(idEmprunt){
  const emp = BIB_DB.emprunts.find(e => e.id === idEmprunt);
  if(emp.prolongations >= 1) return {ok:false, msg:"Cet emprunt a déjà été prolongé une fois."};
  const enAttente = BIB_DB.reservations.some(r => r.idDocument === emp.idDocument && r.statut === "EN_ATTENTE");
  if(enAttente) return {ok:false, msg:"Prolongation refusée : une réservation est en attente sur ce document."};
  emp.dateEcheance = bibAddDays(emp.dateEcheance, 7);
  emp.prolongations++;
  return {ok:true, msg:"Emprunt prolongé jusqu'au " + bibFmt(emp.dateEcheance) + "."};
}

/* Retour d'un exemplaire (bibliothécaire) + pénalité automatique de retard */
function bibRetourner(idEmprunt){
  const emp = BIB_DB.emprunts.find(e => e.id === idEmprunt);
  const doc = BIB_DB.documents.find(d => d.id === emp.idDocument);
  emp.dateRetour = bibToday();
  emp.statut = "CLOTURE";
  if(emp.idExemplaire){
    const ex = doc.exemplaires.find(e => e.id === emp.idExemplaire);
    ex.statut = "DISPONIBLE";
  }
  const retard = Math.max(0, bibDiffDays(emp.dateRetour, emp.dateEcheance));
  if(retard > 0){
    const montant = +(retard * 100).toFixed(0);
    BIB_DB.penalites.push({id:bibNextId(), idAdherent:emp.idAdherent, idEmprunt:emp.id, montant, motif:"Retard de " + retard + " jour(s) — " + doc.titre, statut:"DUE"});
    bibNotifier(emp.idAdherent, "PENALITE", "Retour enregistré avec " + retard + " jour(s) de retard : pénalité de " + montant + " FCFA.");
  } else {
    bibNotifier(emp.idAdherent, "CONFIRMATION", "Retour de « " + doc.titre + " » enregistré, merci !");
  }
  const prochain = BIB_DB.reservations.filter(r => r.idDocument === doc.id && r.statut === "EN_ATTENTE").sort((a,b) => a.rang - b.rang)[0];
  if(prochain){
    prochain.statut = "DISPONIBLE_POUR_RETRAIT";
    bibNotifier(prochain.idAdherent, "DISPONIBILITE", "Le document « " + doc.titre + " » que vous avez réservé est maintenant disponible.");
  }
  return {ok:true, msg:"Retour enregistré." + (retard > 0 ? " Pénalité de " + montant_display(retard) + " générée." : "")};
  function montant_display(r){ return (r*100) + " FCFA"; }
}

function bibReglerPenalite(idPenalite){
  const p = BIB_DB.penalites.find(x => x.id === idPenalite);
  p.statut = "REGLEE";
  return {ok:true, msg:"Pénalité réglée."};
}

/* Avis (uniquement sur un document déjà emprunté) */
function bibLaisserAvis(studentId, idDocument, note, commentaire){
  const dejaEmprunte = BIB_DB.emprunts.some(e => e.idAdherent === studentId && e.idDocument === idDocument);
  if(!dejaEmprunte) return {ok:false, msg:t("biblio_only_borrowed_can_be_rated")};
  BIB_DB.avis.push({id:bibNextId(), idAdherent:studentId, idDocument, note:+note, commentaire, date:bibToday()});
  return {ok:true, msg:"Avis publié, merci pour votre retour !"};
}
function bibNoteMoyenne(idDocument){
  const list = BIB_DB.avis.filter(a => a.idDocument === idDocument);
  if(!list.length) return null;
  return (list.reduce((s,a) => s+a.note, 0) / list.length).toFixed(1);
}

/* Gestion du catalogue (direction / bibliothécaire) */
function bibAjouterDocument(data){
  const id = bibNextId();
  const doc = {
    id, titre:data.titre, isbn:data.isbn || "—", resume:data.resume || "",
    categorie:data.categorie || "Non classé", auteur:data.auteur || "—", editeur:data.editeur || "—",
    type:data.type
  };
  if(data.type === "PHYSIQUE"){
    const n = Math.max(1, +data.nbExemplaires || 1);
    doc.exemplaires = [];
    for(let i=0;i<n;i++){
      doc.exemplaires.push({id:bibNextId(), codeBarre:"BC-" + id + "-" + (i+1), etat:"BON", statut:"DISPONIBLE"});
    }
  } else {
    doc.format = data.format || "PDF";
    doc.quotaAccesSimultane = Math.max(1, +data.quotaAccesSimultane || 1);
    doc.fichierNom = data.fichierNom || null;
    doc.fichierUrl = data.fichierUrl || null;
  }
  BIB_DB.documents.push(doc);
  return {ok:true, msg:t("biblio_doc_added").replace("{0}", doc.titre)};
}
function bibSupprimerDocument(idDocument){
  BIB_DB.documents = BIB_DB.documents.filter(d => d.id !== idDocument);
  return {ok:true, msg:t("biblio_doc_removed")};
}

function bibChangerStatutMembre(studentId, statut){
  BIB_DB.statutsMembres[studentId] = statut;
  const s = STUDENTS.find(x => x.id === studentId);
  return {ok:true, msg:"Statut bibliothèque de " + s.nom + " " + s.prenom + " mis à jour : " + statut + "."};
}

function bibStatistiques(){
  const totalEmprunts = BIB_DB.emprunts.length;
  const enCours = BIB_DB.emprunts.filter(e => e.statut === "EN_COURS").length;
  const retards = BIB_DB.emprunts.filter(e => e.statut === "EN_COURS" && new Date() > new Date(e.dateEcheance)).length;
  const revenusPenalites = BIB_DB.penalites.filter(p => p.statut === "REGLEE").reduce((s,p) => s+p.montant, 0);
  const parDoc = {};
  BIB_DB.emprunts.forEach(e => { parDoc[e.idDocument] = (parDoc[e.idDocument]||0) + 1; });
  const top = Object.entries(parDoc).sort((a,b) => b[1]-a[1]).slice(0,5).map(([id,c]) => ({doc: BIB_DB.documents.find(d => d.id == id), c}));
  const admis = STUDENTS.filter(s => s.statut === "admis");
  return {
    totalEmprunts, enCours, retards, revenusPenalites, top,
    membresActifs: admis.filter(s => bibMemberStatus(s.id) === "ACTIF").length,
    totalMembres: admis.length
  };
}

/* ---------- rendu ---------- */
function bibToast(r){ if(!r) return r; showToast(r.msg); return r; }

const BIB_SUBTABS = [
  ["catalogue","Catalogue"],
  ["espace","Espace élève"],
  ["retours","Retours & pénalités"],
  ["gestion","Gestion du catalogue"],
  ["comptes","Comptes bibliothèque"],
  ["stats","Statistiques"]
];
let bibSubview = "catalogue";
let bibSearchState = {texte:"", categorie:"", type:""};
let bibFicheOuverte = null;
let bibEspaceStudentId = null;

function renderBiblioSubnav(){
  document.getElementById("biblioSubnav").innerHTML = BIB_SUBTABS.map(([key,label]) =>
    "<button class='" + (bibSubview===key?"active":"") + "' data-tab='" + key + "'>" + label + "</button>"
  ).join("");
  document.querySelectorAll("#biblioSubnav button").forEach(btn => {
    btn.onclick = () => { bibSubview = btn.getAttribute("data-tab"); bibFicheOuverte = null; renderBiblioSubcontent(); };
  });
}

function bibAuteursLabel(doc){ return doc.auteur; }
function bibCatLabel(doc){ return doc.categorie; }

function renderBiblioSubcontent(){
  const el = document.getElementById("biblioSubcontent");
  if(bibSubview === "catalogue") el.innerHTML = bibTplCatalogue();
  else if(bibSubview === "espace") el.innerHTML = bibTplEspace();
  else if(bibSubview === "retours") el.innerHTML = bibTplRetours();
  else if(bibSubview === "gestion") el.innerHTML = bibTplGestion();
  else if(bibSubview === "comptes") el.innerHTML = bibTplComptes();
  else if(bibSubview === "stats") el.innerHTML = bibTplStats();
  bibWireSubcontent();
  if(bibFicheOuverte) renderBibFicheModal(bibFicheOuverte);
}

function bibTplCatalogue(){
  const results = bibRechercher(bibSearchState);
  const cats = Array.from(new Set(BIB_DB.documents.map(d => d.categorie)));
  return "<h3 style='margin:0 0 4px;'>Catalogue</h3>" +
    "<p class='notes-teacher-tag'>Recherchez par titre, auteur ou ISBN ; filtrez par catégorie et par format.</p>" +
    "<div class='biblio-searchbar'>" +
      "<input type='text' id='bibQ' placeholder='Titre, auteur, ISBN…' value=\"" + bibSearchState.texte.replace(/"/g,"&quot;") + "\">" +
      "<select id='bibFCat'><option value=''>Toutes catégories</option>" + cats.map(c => "<option value='" + c + "'" + (bibSearchState.categorie===c?" selected":"") + ">" + c + "</option>").join("") + "</select>" +
      "<select id='bibFType'><option value=''>Tous formats</option>" +
        "<option value='PHYSIQUE'" + (bibSearchState.type==="PHYSIQUE"?" selected":"") + ">Physique</option>" +
        "<option value='NUMERIQUE'" + (bibSearchState.type==="NUMERIQUE"?" selected":"") + ">Numérique</option>" +
      "</select>" +
    "</div>" +
    "<div class='biblio-grid'>" +
      (results.map(doc => bibCardDoc(doc)).join("") || "<p style='color:var(--ink-soft);font-size:13px;'>" + t("biblio_no_results") + "</p>") +
    "</div>";
}
function bibCardDoc(doc){
  const dispo = bibDisponibilite(doc);
  const note = bibNoteMoyenne(doc.id);
  return "<div class='biblio-card'>" +
    "<span class='biblio-type-tag'>" + (doc.type === "PHYSIQUE" ? "Livre physique" : "Numérique · " + doc.format) + "</span>" +
    "<h4>" + doc.titre + "</h4>" +
    "<div class='biblio-meta'>" + doc.auteur + " — " + doc.categorie + (note ? " · <span class='biblio-stars'>★</span> " + note + "/5" : "") + "</div>" +
    "<div class='biblio-avail " + (dispo.disponible?"yes":"no") + "'>" + (dispo.disponible ? t("biblio_disponible").replace("{0}", dispo.dispo).replace("{1}", dispo.total) : t("biblio_indisponible").replace("{0}", dispo.total)) + "</div>" +
    "<button type='button' class='btn ghost' data-fiche='" + doc.id + "' style='font-size:11.5px;padding:6px 12px;'>Voir la fiche</button>" +
  "</div>";
}

function bibTplEspace(){
  const admis = STUDENTS.filter(s => s.statut === "admis");
  if(!bibEspaceStudentId && admis.length) bibEspaceStudentId = admis[0].id;
  const student = admis.find(s => s.id === bibEspaceStudentId);

  const selecteur = "<div class='regis-toolbar'><label for='bibEspaceSelect'>Élève :</label> <select id='bibEspaceSelect'>" +
    (admis.length ? admis.map(s => "<option value='" + s.id + "'" + (s.id===bibEspaceStudentId?" selected":"") + ">" + s.nom + " " + s.prenom + " (" + s.classe + ")</option>").join("") : "<option value=''>Aucun élève admis</option>") +
    "</select></div>";

  if(!student){
    return "<h3 style='margin:0 0 4px;'>Espace élève</h3>" + selecteur + "<p class='regis-empty'>" + t("biblio_no_admitted_students_moment") + "</p>";
  }

  const emprunts = BIB_DB.emprunts.filter(e => e.idAdherent === student.id).sort((a,b) => new Date(b.dateEmprunt) - new Date(a.dateEmprunt));
  const reservations = BIB_DB.reservations.filter(r => r.idAdherent === student.id);
  const penalites = BIB_DB.penalites.filter(p => p.idAdherent === student.id);
  const notifs = BIB_DB.notifications.filter(n => n.studentId === student.id);
  const enCours = bibEmpruntsActifs(student.id).length;

  return "<h3 style='margin:0 0 4px;'>Espace élève</h3>" + selecteur +
    "<p class='notes-teacher-tag'>" + student.nom + " " + student.prenom + " · Statut bibliothèque : " + bibMemberStatus(student.id) + " · Emprunts en cours : " + enCours + "/" + BIB_QUOTA_EMPRUNTS + "</p>" +

    "<h4 style='font-size:14px;margin:18px 0 8px;'>Mes emprunts</h4>" +
    "<table><thead><tr><th>Document</th><th>Emprunté le</th><th>Échéance</th><th>Statut</th><th></th></tr></thead><tbody>" +
    (emprunts.map(e => {
      const doc = BIB_DB.documents.find(d => d.id === e.idDocument);
      const enRetard = e.statut === "EN_COURS" && new Date() > new Date(e.dateEcheance);
      return "<tr><td>" + (doc?doc.titre:"—") + "</td><td class='mono'>" + bibFmt(e.dateEmprunt) + "</td>" +
        "<td><span class='biblio-due-stamp " + (e.statut==="CLOTURE"?"ok-stamp":(enRetard?"late":"")) + "'>" + (e.statut==="CLOTURE" ? "Rendu le " + bibFmt(e.dateRetour) : (enRetard?"En retard — ":"À rendre — ") + bibFmt(e.dateEcheance)) + "</span></td>" +
        "<td>" + (e.statut==="EN_COURS" ? "<span class='biblio-pill ok'>En cours</span>" : "<span class='biblio-pill'>Clôturé</span>") + "</td>" +
        "<td>" + (e.statut==="EN_COURS" ? "<button type='button' class='btn ghost' data-prolonger='" + e.id + "' style='font-size:11px;padding:5px 10px;'>Prolonger</button>" +
          (doc && doc.type==="NUMERIQUE" ? " <button type='button' class='btn ghost' data-lire='" + e.idDocument + "' style='font-size:11px;padding:5px 10px;'>Lire</button> <button type='button' class='btn ghost' data-telecharger='" + e.idDocument + "' style='font-size:11px;padding:5px 10px;'>Télécharger</button>" : "") : "") + "</td>" +
      "</tr>";
    }).join("") || "<tr><td colspan='5' class='empty-row'>" + t("biblio_no_emprunt") + "</td></tr>") +
    "</tbody></table>" +

    "<h4 style='font-size:14px;margin:20px 0 8px;'>Mes réservations</h4>" +
    "<table><thead><tr><th>Document</th><th>Demandée le</th><th>Position</th><th>Statut</th><th></th></tr></thead><tbody>" +
    (reservations.map(r => {
      const doc = BIB_DB.documents.find(d => d.id === r.idDocument);
      return "<tr><td>" + (doc?doc.titre:"—") + "</td><td class='mono'>" + bibFmt(r.dateReservation) + "</td><td>" + r.rang + "</td>" +
        "<td>" + (r.statut==="EN_ATTENTE"?"<span class='biblio-pill wait'>En attente</span>":r.statut==="DISPONIBLE_POUR_RETRAIT"?"<span class='biblio-pill ok'>Disponible</span>":"<span class='biblio-pill'>Annulée</span>") + "</td>" +
        "<td>" + (r.statut==="EN_ATTENTE" ? "<button type='button' class='btn ghost' data-annuler='" + r.id + "' style='font-size:11px;padding:5px 10px;'>Annuler</button>" : "") + "</td></tr>";
    }).join("") || "<tr><td colspan='5' class='empty-row'>" + t("biblio_no_reservation") + "</td></tr>") +
    "</tbody></table>" +

    "<h4 style='font-size:14px;margin:20px 0 8px;'>Mes pénalités</h4>" +
    "<table><thead><tr><th>Motif</th><th>Montant</th><th>Statut</th></tr></thead><tbody>" +
    (penalites.map(p => "<tr><td>" + p.motif + "</td><td class='mono'>" + p.montant + " FCFA</td><td>" + (p.statut==="DUE"?"<span class='biblio-pill warn'>Due</span>":"<span class='biblio-pill ok'>Réglée</span>") + "</td></tr>").join("") || "<tr><td colspan='3' class='empty-row'>Aucune pénalité.</td></tr>") +
    "</tbody></table>" +

    "<h4 style='font-size:14px;margin:20px 0 8px;'>Notifications</h4>" +
    (notifs.map(n => "<div class='biblio-notif-item'><span>" + n.contenu + "</span><span class='biblio-t'>" + bibFmt(n.dateEnvoi) + "</span></div>").join("") || "<p class='empty-row'>Aucune notification.</p>");
}

function bibTplRetours(){
  const enCours = BIB_DB.emprunts.filter(e => e.statut === "EN_COURS");
  const penalitesDues = BIB_DB.penalites.filter(p => p.statut === "DUE");
  return "<h3 style='margin:0 0 4px;'>Retours en cours</h3>" +
    "<p class='notes-teacher-tag'>⚠️ Section réservée au bibliothécaire (rôle non authentifié dans cette maquette).</p>" +
    "<table><thead><tr><th>Élève</th><th>Document</th><th>Échéance</th><th></th></tr></thead><tbody>" +
    (enCours.map(e => {
      const doc = BIB_DB.documents.find(d => d.id === e.idDocument);
      const s = STUDENTS.find(x => x.id === e.idAdherent);
      const enRetard = new Date() > new Date(e.dateEcheance);
      return "<tr><td>" + (s?s.nom+" "+s.prenom:"—") + "</td><td>" + (doc?doc.titre:"—") + "</td>" +
        "<td><span class='biblio-due-stamp " + (enRetard?"late":"") + "'>" + bibFmt(e.dateEcheance) + "</span></td>" +
        "<td><button type='button' class='btn primary' data-retourner='" + e.id + "' style='font-size:11.5px;padding:6px 12px;'>Enregistrer le retour</button></td></tr>";
    }).join("") || "<tr><td colspan='4' class='empty-row'>" + t("biblio_no_emprunt_en_cours") + "</td></tr>") +
    "</tbody></table>" +
    "<h3 style='margin:26px 0 4px;'>Pénalités dues</h3>" +
    "<table><thead><tr><th>Élève</th><th>Motif</th><th>Montant</th><th></th></tr></thead><tbody>" +
    (penalitesDues.map(p => {
      const s = STUDENTS.find(x => x.id === p.idAdherent);
      return "<tr><td>" + (s?s.nom+" "+s.prenom:"—") + "</td><td>" + p.motif + "</td><td class='mono'>" + p.montant + " FCFA</td>" +
        "<td><button type='button' class='btn ghost' data-regler='" + p.id + "' style='font-size:11.5px;padding:6px 12px;'>Marquer réglée</button></td></tr>";
    }).join("") || "<tr><td colspan='4' class='empty-row'>" + t("biblio_no_penalites") + "</td></tr>") +
    "</tbody></table>";
}

function bibTplGestion(){
  return "<h3 style='margin:0 0 4px;'>Ajouter un document</h3>" +
    "<p class='notes-teacher-tag'>⚠️ Réservé à la direction / au bibliothécaire.</p>" +
    "<form id='bibAjoutForm' autocomplete='off'>" +
      "<fieldset class='insc-fieldset'>" +
        "<div class='insc-grid'>" +
          "<div class='insc-field'><label>Titre</label><input id='bfTitre'></div>" +
          "<div class='insc-field'><label>ISBN (facultatif)</label><input id='bfIsbn'></div>" +
          "<div class='insc-field'><label>Auteur</label><input id='bfAuteur'></div>" +
          "<div class='insc-field'><label>Éditeur</label><input id='bfEditeur'></div>" +
          "<div class='insc-field'><label>Catégorie</label><input id='bfCategorie' placeholder='Ex. Conte, Roman jeunesse…'></div>" +
          "<div class='insc-field'><label>Type</label><select id='bfType'><option value='PHYSIQUE'>Physique</option><option value='NUMERIQUE'>Numérique</option></select></div>" +
          "<div class='insc-field full'><label>Résumé</label><input id='bfResume'></div>" +
        "</div>" +
        "<div class='insc-grid' id='bfChampsPhysique'>" +
          "<div class='insc-field'><label>Nombre d'exemplaires</label><input type='number' min='1' value='1' id='bfNbEx'></div>" +
        "</div>" +
        "<div class='insc-grid' id='bfChampsNumerique' style='display:none;'>" +
          "<div class='insc-field'><label>Format</label><input id='bfFormat' placeholder='PDF, EPUB…'></div>" +
          "<div class='insc-field'><label>Quota d'accès simultané</label><input type='number' min='1' value='1' id='bfQuota'></div>" +
          "<div class='insc-field full'><label>Fichier (PDF, facultatif — pour lecture/téléchargement réels)</label><input type='file' id='bfFichier' accept='.pdf,application/pdf'></div>" +
        "</div>" +
      "</fieldset>" +
      "<div class='insc-actions'><button type='submit' class='btn primary'>Ajouter au catalogue</button></div>" +
    "</form>" +
    "<h3 style='margin:26px 0 12px;'>Catalogue actuel (" + BIB_DB.documents.length + " documents)</h3>" +
    "<table><thead><tr><th>Titre</th><th>Type</th><th>Catégorie</th><th>Disponibilité</th><th></th></tr></thead><tbody>" +
    (BIB_DB.documents.map(doc => {
      const dispo = bibDisponibilite(doc);
      return "<tr><td>" + doc.titre + "</td><td>" + (doc.type==="PHYSIQUE"?"Physique":"Numérique · "+doc.format) + "</td><td>" + doc.categorie + "</td>" +
        "<td class='" + (dispo.disponible?"biblio-avail yes":"biblio-avail no") + "'>" + dispo.dispo + "/" + dispo.total + "</td>" +
        "<td><button type='button' class='btn ghost' data-supprimer='" + doc.id + "' style='font-size:11.5px;padding:6px 12px;'>Retirer</button></td></tr>";
    }).join("") || "<tr><td colspan='5' class='empty-row'>" + t("biblio_no_documents") + "</td></tr>") +
    "</tbody></table>";
}

function bibTplComptes(){
  const admis = STUDENTS.filter(s => s.statut === "admis");
  return "<h3 style='margin:0 0 4px;'>Comptes bibliothèque des élèves</h3>" +
    "<p class='notes-teacher-tag'>⚠️ Réservé au bibliothécaire / à la direction. Ne concerne que les élèves admis (scolarité payée).</p>" +
    "<table><thead><tr><th>Élève</th><th>Classe</th><th>Emprunts actifs</th><th>Statut</th><th></th></tr></thead><tbody>" +
    (admis.map(s => {
      const statut = bibMemberStatus(s.id);
      return "<tr><td>" + s.nom + " " + s.prenom + "</td><td>" + s.classe + "</td><td>" + bibEmpruntsActifs(s.id).length + "/" + BIB_QUOTA_EMPRUNTS + "</td>" +
        "<td>" + (statut==="ACTIF" ? "<span class='biblio-pill ok'>Actif</span>" : "<span class='biblio-pill warn'>Suspendu</span>") + "</td>" +
        "<td>" + (statut==="ACTIF"
          ? "<button type='button' class='btn ghost' data-suspendre='" + s.id + "' style='font-size:11px;padding:5px 10px;'>Suspendre</button>"
          : "<button type='button' class='btn ghost' data-reactiver='" + s.id + "' style='font-size:11px;padding:5px 10px;'>Réactiver</button>") + "</td></tr>";
    }).join("") || "<tr><td colspan='5' class='empty-row'>" + t("biblio_no_admitted_students_moment") + "</td></tr>") +
    "</tbody></table>";
}

function bibTplStats(){
  const s = bibStatistiques();
  const maxTop = Math.max(1, ...s.top.map(t => t.c));
  return "<h3 style='margin:0 0 14px;'>Statistiques d'usage</h3>" +
    "<div class='biblio-stat-grid'>" +
      "<div class='biblio-stat-box'><div class='biblio-num'>" + s.totalEmprunts + "</div><div class='biblio-lbl'>Emprunts au total</div></div>" +
      "<div class='biblio-stat-box'><div class='biblio-num'>" + s.enCours + "</div><div class='biblio-lbl'>Emprunts en cours</div></div>" +
      "<div class='biblio-stat-box'><div class='biblio-num'>" + s.retards + "</div><div class='biblio-lbl'>Emprunts en retard</div></div>" +
      "<div class='biblio-stat-box'><div class='biblio-num'>" + s.membresActifs + "/" + s.totalMembres + "</div><div class='biblio-lbl'>Membres actifs</div></div>" +
      "<div class='biblio-stat-box'><div class='biblio-num'>" + s.revenusPenalites + " FCFA</div><div class='biblio-lbl'>Pénalités réglées</div></div>" +
    "</div>" +
    "<h4 style='font-size:14px;margin-bottom:10px;'>Documents les plus empruntés</h4>" +
    (s.top.map(t => "<div class='biblio-bar-row'><div class='biblio-label'>" + t.doc.titre + "</div><div class='biblio-bar-track'><div class='biblio-bar-fill' style='width:" + (t.c/maxTop*100).toFixed(0) + "%;'></div></div><div class='biblio-val'>" + t.c + "</div></div>").join("") || "<p class='empty-row'>Aucune donnée pour le moment.</p>");
}

function bibWireSubcontent(){
  // catalogue
  const q = document.getElementById("bibQ");
  if(q){
    const fc = document.getElementById("bibFCat"), ft = document.getElementById("bibFType");
    const apply = () => { bibSearchState = {texte:q.value, categorie:fc.value, type:ft.value}; renderBiblioSubcontent(); };
    q.addEventListener("input", apply);
    fc.addEventListener("change", apply);
    ft.addEventListener("change", apply);
    document.querySelectorAll("[data-fiche]").forEach(btn => btn.onclick = () => { bibFicheOuverte = btn.getAttribute("data-fiche")*1; renderBiblioSubcontent(); });
  }

  // espace élève
  const espaceSel = document.getElementById("bibEspaceSelect");
  if(espaceSel){
    espaceSel.onchange = () => { bibEspaceStudentId = espaceSel.value; renderBiblioSubcontent(); };
    document.querySelectorAll("[data-prolonger]").forEach(btn => btn.onclick = () => { bibToast(bibProlonger(btn.getAttribute("data-prolonger")*1)); renderBiblioSubcontent(); });
    document.querySelectorAll("[data-lire]").forEach(btn => btn.onclick = () => bibToast(bibAccederRessource(bibEspaceStudentId, btn.getAttribute("data-lire")*1, "lire")));
    document.querySelectorAll("[data-telecharger]").forEach(btn => btn.onclick = () => bibToast(bibAccederRessource(bibEspaceStudentId, btn.getAttribute("data-telecharger")*1, "telecharger")));
    document.querySelectorAll("[data-annuler]").forEach(btn => btn.onclick = () => { bibToast(bibAnnulerReservation(btn.getAttribute("data-annuler")*1)); renderBiblioSubcontent(); });
  }

  // retours
  document.querySelectorAll("[data-retourner]").forEach(btn => btn.onclick = () => { bibToast(bibRetourner(btn.getAttribute("data-retourner")*1)); renderBiblioSubcontent(); });
  document.querySelectorAll("[data-regler]").forEach(btn => btn.onclick = () => { bibToast(bibReglerPenalite(btn.getAttribute("data-regler")*1)); renderBiblioSubcontent(); });

  // gestion catalogue
  const ajoutForm = document.getElementById("bibAjoutForm");
  if(ajoutForm){
    const typeSel = document.getElementById("bfType");
    typeSel.onchange = () => {
      document.getElementById("bfChampsPhysique").style.display = typeSel.value === "PHYSIQUE" ? "grid" : "none";
      document.getElementById("bfChampsNumerique").style.display = typeSel.value === "NUMERIQUE" ? "grid" : "none";
    };
    ajoutForm.onsubmit = (e) => {
      e.preventDefault();
      const titre = document.getElementById("bfTitre").value.trim();
      const auteur = document.getElementById("bfAuteur").value.trim();
      if(!titre || !auteur){ showToast(t("biblio_toast_titre_auteur_required")); return; }
      const type = typeSel.value;
      const data = {
        titre, auteur, type,
        isbn: document.getElementById("bfIsbn").value.trim(),
        editeur: document.getElementById("bfEditeur").value.trim(),
        categorie: document.getElementById("bfCategorie").value.trim(),
        resume: document.getElementById("bfResume").value.trim()
      };
      if(type === "PHYSIQUE"){
        data.nbExemplaires = document.getElementById("bfNbEx").value;
        bibToast(bibAjouterDocument(data));
        ajoutForm.reset();
        renderBiblioSubcontent();
      } else {
        data.format = document.getElementById("bfFormat").value.trim();
        data.quotaAccesSimultane = document.getElementById("bfQuota").value;
        const fileInput = document.getElementById("bfFichier");
        const file = fileInput.files[0];
        if(file){
          if(file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")){
            showToast(t("biblio_toast_pdf_only"));
            return;
          }
          data.fichierNom = file.name;
          data.fichierUrl = URL.createObjectURL(file);
        }
        bibToast(bibAjouterDocument(data));
        ajoutForm.reset();
        renderBiblioSubcontent();
      }
    };
  }
  document.querySelectorAll("[data-supprimer]").forEach(btn => btn.onclick = () => { bibToast(bibSupprimerDocument(btn.getAttribute("data-supprimer")*1)); renderBiblioSubcontent(); });

  // comptes
  document.querySelectorAll("[data-suspendre]").forEach(btn => btn.onclick = () => { bibToast(bibChangerStatutMembre(btn.getAttribute("data-suspendre"), "SUSPENDU")); renderBiblioSubcontent(); });
  document.querySelectorAll("[data-reactiver]").forEach(btn => btn.onclick = () => { bibToast(bibChangerStatutMembre(btn.getAttribute("data-reactiver"), "ACTIF")); renderBiblioSubcontent(); });
}

function renderBibFicheModal(idDoc){
  const doc = BIB_DB.documents.find(d => d.id === idDoc);
  if(!doc) return;
  const dispo = bibDisponibilite(doc);
  const avisListe = BIB_DB.avis.filter(a => a.idDocument === doc.id);
  const note = bibNoteMoyenne(doc.id);
  const admis = STUDENTS.filter(s => s.statut === "admis");
  const currentId = bibEspaceStudentId || (admis[0] && admis[0].id);
  const empruntActif = currentId && BIB_DB.emprunts.find(e => e.idAdherent === currentId && e.idDocument === doc.id && e.statut === "EN_COURS");
  const dejaEmprunteHistorique = currentId && BIB_DB.emprunts.some(e => e.idAdherent === currentId && e.idDocument === doc.id);

  const div = document.createElement("div");
  div.className = "biblio-modal-bg";
  div.id = "bibFicheModalBg";
  div.innerHTML =
    "<div class='biblio-modal'>" +
      "<button type='button' class='biblio-close-x' id='bibFermerFiche'>✕</button>" +
      "<span class='biblio-type-tag'>" + (doc.type === "PHYSIQUE" ? "Livre physique" : "Ressource numérique · " + doc.format) + "</span>" +
      "<h2 style='margin:6px 0 4px;'>" + doc.titre + "</h2>" +
      "<div class='notes-teacher-tag' style='margin-bottom:12px;'>" + doc.auteur + " — " + doc.categorie + " · ISBN " + doc.isbn + (note ? " · <span class='biblio-stars'>★</span> " + note + "/5 (" + avisListe.length + " avis)" : " · aucun avis") + "</div>" +
      "<p style='font-size:14.5px;line-height:1.6;'>" + (doc.resume || t("biblio_no_resume")) + "</p>" +
      "<div class='biblio-avail " + (dispo.disponible?"yes":"no") + "' style='margin:10px 0;'>" + (dispo.disponible ? "● Disponible (" + dispo.dispo + "/" + dispo.total + ")" : "● Indisponible — réservation possible") + "</div>" +

      "<div class='regis-toolbar' style='margin-bottom:10px;'><label for='bibFicheEleveSelect'>" + t("biblio_agir_en_tant_que") + "</label> <select id='bibFicheEleveSelect'>" +
        (admis.length ? admis.map(s => "<option value='" + s.id + "'" + (s.id===currentId?" selected":"") + ">" + s.nom + " " + s.prenom + "</option>").join("") : "<option value=''>Aucun élève admis</option>") +
      "</select></div>" +

      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;'>" +
        (empruntActif
          ? "<span class='biblio-pill ok'>" + t("biblio_deja_emprunte").replace("{0}", bibFmt(empruntActif.dateEcheance)) + "</span>" +
            (doc.type==="NUMERIQUE" ? " <button type='button' class='btn ghost' id='bibActionLire' style='font-size:11.5px;padding:6px 12px;'>Lire en ligne</button> <button type='button' class='btn ghost' id='bibActionTelecharger' style='font-size:11.5px;padding:6px 12px;'>Télécharger</button>" : "")
          : dispo.disponible
            ? "<button type='button' class='btn primary' id='bibActionEmprunter' style='font-size:11.5px;padding:7px 14px;'>Emprunter</button>"
            : "<button type='button' class='btn ghost' id='bibActionReserver' style='font-size:11.5px;padding:7px 14px;'>Réserver</button>") +
      "</div>" +

      "<h3 style='font-size:15px;margin-bottom:8px;'>" + t("biblio_avis_eleves") + "</h3>" +
      "<div style='margin-bottom:14px;'>" +
        (avisListe.length ? avisListe.map(a => "<div class='biblio-avis-item'><span class='biblio-stars'>" + "★".repeat(a.note) + "☆".repeat(5-a.note) + "</span> — " + (a.commentaire || "<i>" + t("biblio_sans_commentaire") + "</i>") + "</div>").join("") : "<p class='empty-row'>" + t("biblio_no_avis") + "</p>") +
      "</div>" +

      (dejaEmprunteHistorique ?
        "<h3 style='font-size:15px;margin-bottom:8px;'>" + t("biblio_laisser_avis") + "</h3>" +
        "<form id='bibAvisForm' style='display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;'>" +
          "<div class='insc-field' style='margin:0;'><label>Note</label><select id='bibAvisNote'>" + [5,4,3,2,1].map(n => "<option value='"+n+"'>"+n+" ★</option>").join("") + "</select></div>" +
          "<div class='insc-field' style='flex:1;min-width:160px;margin:0;'><label>Commentaire</label><input id='bibAvisTxt' type='text' placeholder='" + t("biblio_placeholder_avis") + "'></div>" +
          "<button type='submit' class='btn primary' style='font-size:11.5px;padding:7px 14px;'>Publier</button>" +
        "</form>" : "") +
    "</div>";
  document.body.appendChild(div);

  div.addEventListener("click", e => { if(e.target === div) bibFermerFiche(); });
  document.getElementById("bibFermerFiche").onclick = bibFermerFiche;
  document.getElementById("bibFicheEleveSelect").onchange = (e) => { bibEspaceStudentId = e.target.value; renderBiblioSubcontent(); };

  const btnEmp = document.getElementById("bibActionEmprunter");
  if(btnEmp) btnEmp.onclick = () => { bibToast(bibEmprunter(currentId, doc.id)); renderBiblioSubcontent(); };
  const btnRes = document.getElementById("bibActionReserver");
  if(btnRes) btnRes.onclick = () => { bibToast(bibReserver(currentId, doc.id)); renderBiblioSubcontent(); };
  const btnLire = document.getElementById("bibActionLire");
  if(btnLire) btnLire.onclick = () => bibToast(bibAccederRessource(currentId, doc.id, "lire"));
  const btnDl = document.getElementById("bibActionTelecharger");
  if(btnDl) btnDl.onclick = () => bibToast(bibAccederRessource(currentId, doc.id, "telecharger"));
  const avisForm = document.getElementById("bibAvisForm");
  if(avisForm) avisForm.onsubmit = (e) => {
    e.preventDefault();
    bibToast(bibLaisserAvis(currentId, doc.id, document.getElementById("bibAvisNote").value, document.getElementById("bibAvisTxt").value));
    renderBiblioSubcontent();
  };
}
function bibFermerFiche(){
  bibFicheOuverte = null;
  const bg = document.getElementById("bibFicheModalBg");
  if(bg) bg.remove();
}

function renderBiblio(sectionKey, sectionLabel, sectionHash, badgeText){
  sectionKey = sectionKey || "primaire";
  sectionLabel = sectionLabel || "Primaire";
  sectionHash = sectionHash || "#/section/primaire";
  badgeText = badgeText || (sectionLabel + " · Module");
  document.getElementById("bibBadge").textContent = badgeText + " — " + t("suffix_biblio");
  renderBreadcrumb(document.getElementById("breadcrumbBiblio"), [
    {label:t("accueil"), hash:"#/"},
    {label:sectionLabel, hash:sectionHash},
    {label:t("suffix_biblio"), hash:null}
  ]);
  document.getElementById("backFromBiblio").onclick = () => goBack(sectionHash);

  bibFicheOuverte = null;
  renderBiblioSubnav();
  renderBiblioSubcontent();

  showScreen("screen-biblio");
}
