/* ============================================================================
   GESCOLA · Fonctionnalités ajoutées par l'Admin (intégrées après « Rafraîchir »)
   Écran générique construit à partir de la configuration « live » : formulaire + liste.
   Route : #/custom/<categorie>/<id>
   ============================================================================ */
function renderCustom(cat, fid){
  const o = orgGet(cat), f = o.features.find(x => x.id === fid);
  if(!f || !f.live || f.remove){ showToast("Cette fonctionnalité n'est pas (encore) intégrée. Rafraîchissez le système."); navigate("#/section/" + cat); return; }
  if(!orgFeatureAllowed(f)){ showToast("Accès refusé : le rôle « " + orgRole() + " » n'a pas accès à cette fonctionnalité."); navigate("#/section/" + cat); return; }
  const myB = orgSessionBid(), canDel = orgCanDelete();
  const L = f.live, recs = (o.fdata[fid] || []).filter(r => !myB || r.bid === myB);
  renderBreadcrumb(document.getElementById("breadcrumbCustom"), [
    {label:tp("Accueil"), hash:"#/"}, {label:getContent(cat + "_label"), hash:"#/section/" + cat}, {label:L.nom, hash:null}]);
  const bats = (L.portee === "all" ? o.buildings : o.buildings.filter(b => L.batiments.includes(b.id))).filter(b => !myB || b.id === myB);
  const V = orgVocab(cat), eff = L.effectif || {prevu:0, niveaux:[]}, eqs = L.equipes || {};
  // élèves / étudiants concernés : inscrits dans les bâtiments et niveaux de la fonctionnalité
  const concerned = o.people.filter(p => (!bats.length || bats.some(b => b.id === p.bid)) && (!(eff.niveaux || []).length || eff.niveaux.includes(p.niveau)));
  const pname = id => { const p = o.people.find(x => x.id === id); return p ? p.nom + " " + p.prenom : "—"; };
  const inp = (c, i) => {
    const n = "f" + i, req = c.req ? " required" : "";
    if(c.type === "person") return "<label>" + orgEsc(c.label) + "<select name='" + n + "'" + req + "><option value=''>— choisir —</option>" + concerned.map(p => "<option value='" + p.id + "'>" + orgEsc(p.nom + " " + p.prenom) + " (" + orgEsc(p.niveau) + ")</option>").join("") + "</select></label>";
    if(c.type === "bool") return "<label class='org-chk'><input type='checkbox' name='" + n + "'> " + orgEsc(c.label) + "</label>";
    let ctl;
    if(c.type === "list") ctl = "<select name='" + n + "'" + req + ">" + (c.opts || "").split(",").map(s => s.trim()).filter(Boolean).map(s => "<option>" + orgEsc(s) + "</option>").join("") + "</select>";
    else ctl = "<input name='" + n + "' type='" + ({number:"number", money:"number", date:"date"}[c.type] || "text") + "'" + (c.type === "money" || c.type === "number" ? " step='any' min='0'" : " maxlength='200'") + req + ">";
    return "<label>" + orgEsc(c.label) + (c.type === "money" ? " (FCFA)" : "") + ctl + "</label>";
  };
  const root = document.getElementById("customRoot");
  root.className = "org-page";
  root.innerHTML =
    "<div class='org-head'><div><span class='cfg-badge'>Fonctionnalité · " + orgEsc(getContent(cat + "_label")) + "</span><h2>" + orgEsc(L.nom) + "</h2>" +
      "<p class='org-help'>" + orgEsc(L.desc || "") + "</p><div class='org-chips'>" + L.roles.map(r => "<span class='org-chip'>" + orgEsc(r) + "</span>").join("") + "</div></div>" +
      "<div class='org-head-actions'><button class='cfg-btn' id='cuBack'>← Retour</button></div></div>" +
    "<section class='org-card'><h3>Effectif et équipes</h3>" +
      "<p class='org-sum'>Effectif prévu : <b>" + (eff.prevu || "—") + "</b> · " + V.persPl + " concernés actuellement : <b>" + concerned.length + "</b>" + ((eff.niveaux || []).length ? " · niveaux : " + orgEsc(eff.niveaux.join(", ")) : " · tous niveaux") +
      (eff.prevu && concerned.length > eff.prevu ? " <span class='org-warn'>⚠ effectif prévu dépassé</span>" : "") + "</p>" +
      (bats.length ? bats.map(b => { const e = eqs[b.id] || {encadreur:b.encadreur, tech:b.tech, finance:b.finance, teachers:b.teachers};
        const who = (r, t) => "<span class='org-chip'>" + t + " : <b>" + orgEsc((e[r] || {}).nom || "—") + "</b> <small>" + orgEsc((e[r] || {}).contact || "") + "</small></span>";
        const ens = (e.teachers || []).map(id => o.teachers.find(t => t.id === id)).filter(Boolean);
        return "<div class='org-eq'><h4>" + orgEsc(b.nom) + " <small>" + concerned.filter(p => p.bid === b.id).length + " " + V.persPl + "</small></h4><div class='org-chips'>" + who("encadreur", V.encadreur) + who("tech", "Technicien en chef") + who("finance", "Finances") + "</div>" +
          "<div class='org-chips'>" + (ens.length ? ens.map(t => "<span class='org-chip'>" + orgEsc(t.nom) + " <small>" + orgEsc(t.matieres.join(", ")) + "</small></span>").join("") : "<span class='org-empty'>Aucun enseignant.</span>") + "</div></div>"; }).join("") : "<p class='org-empty'>Aucun bâtiment concerné.</p>") +
    "</section>" +
    "<section class='org-card'><h3>Nouvel enregistrement</h3><form id='cuForm' class='org-grid'>" +
      (bats.length ? "<label>Bâtiment<select name='bid' required>" + bats.map(b => "<option value='" + b.id + "'>" + orgEsc(b.nom) + "</option>").join("") + "</select></label>" : "") +
      L.champs.map(inp).join("") + "<div class='org-actions'><button class='cfg-btn primary' type='submit'>Enregistrer</button></div></form></section>" +
    "<section class='org-card'><h3>Enregistrements (" + recs.length + ")</h3>" + (recs.length ?
      "<div class='org-table'><table><thead><tr><th>Date</th>" + (bats.length ? "<th>Bâtiment</th>" : "") + L.champs.map(c => "<th>" + orgEsc(c.label) + "</th>").join("") + "<th></th></tr></thead><tbody>" +
      recs.map(r => "<tr><td>" + orgEsc(new Date(r.ts).toLocaleDateString("fr-FR")) + "</td>" + (bats.length ? "<td>" + orgEsc((orgBuildingById(o, r.bid) || {nom:"—"}).nom) + "</td>" : "") +
        L.champs.map((c, i) => "<td>" + orgEsc(c.type === "bool" ? (r.v["f" + i] ? "Oui" : "Non") : c.type === "person" ? pname(r.v["f" + i]) : (r.v["f" + i] == null ? "" : r.v["f" + i])) + "</td>").join("") +
        "<td>" + (canDel ? "<button class='cfg-btn' data-rm='" + r.id + "'>Supprimer</button>" : "") + "</td></tr>").join("") + "</tbody></table></div>" : "<p class='org-empty'>Aucun enregistrement.</p>") + "</section>";
  document.getElementById("cuBack").onclick = () => history.length > 1 ? history.back() : navigate("#/section/" + cat);
  document.getElementById("cuForm").addEventListener("submit", e => {
    e.preventDefault(); const fd = new FormData(e.target), v = {};
    L.champs.forEach((c, i) => { v["f" + i] = c.type === "bool" ? fd.has("f" + i) : fd.get("f" + i); });
    orgUpdate(cat, x => { (x.fdata[fid] = x.fdata[fid] || []).push({id:orgUid(), ts:Date.now(), bid:fd.get("bid") || "", v:v}); });
    showToast("Enregistré."); renderCustom(cat, fid);
  });
  root.querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", () => {
    if(!orgCanDelete()){ showToast("Suppression réservée à l'Admin et à l'encadreur principal."); return; }
    orgUpdate(cat, x => { x.fdata[fid] = (x.fdata[fid] || []).filter(r => r.id !== b.dataset.rm); }); renderCustom(cat, fid);
  }));
  showScreen("screen-custom");
}

/** Cartes des fonctionnalités intégrées, ajoutées à la page d'un niveau et au tableau de bord Admin. */
function customCardsHtml(cat, hrefPrefix){
  const list = orgLiveFeatures(cat).filter(orgFeatureAllowed);
  if(!list.length) return "";
  return list.map(f => "<a class='module org-mod' href='#/custom/" + cat + "/" + f.id + "'><span class='idx'>Fonctionnalité ajoutée</span><h3>" + orgEsc(f.live.nom) + "</h3>" +
    (typeof moduleIcon === "function" ? moduleIcon(f.live.nom) : "") + "<span class='open'>Ouvrir →</span></a>").join("");
}
function renderCustomCards(cat){
  const el = document.getElementById("sectionModules"); if(!el) return;
  const h = customCardsHtml(cat); if(!h) return;
  if(el.querySelector(".module-empty")) el.innerHTML = "";
  el.insertAdjacentHTML("beforeend", h);
}
