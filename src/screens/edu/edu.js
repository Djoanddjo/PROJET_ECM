/* ============================================================================
   EduCloud CM · Console (HTML + Babylon.js) — 5 périmètres du document directeur v3.0 :
   1) bases de données  2) responsabilités F#/Julia  3) frontend 3D  4) provisionnement/migrations/cycle de vie
   5) transactions, événements, rapports consolidés.   Les autres sections du document sont hors périmètre.
   ============================================================================ */
const eE = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
const eDate = s => s ? new Date(s).toLocaleString("fr-FR", { dateStyle:"short", timeStyle:"medium" }) : "—";
const eNum = n => Number(n).toLocaleString("fr-FR");
const eBadge = s => "<span class='edu-badge' style='color:" + (EDU_STATE_COLOR[s] || "#7f9bb8") + "'>" + eE(s) + "</span>";
let eduTab = "hub", eduSub = {}, eduTok = 0, eduScene = null, eduSel = null;
const EDU_TABS = [["hub", "Vue d'ensemble"], ["base", "Bases de données"], ["calculs", "Calculs F# / Julia"], ["provisionnement", "Provisionnement & cycle de vie"], ["transactions", "Transactions & rapports"]];
function eduDispose(){ eduTok++; EduScene.dispose(); eduScene = null; }

function renderEdu(tab){
  const sess = getSession(), key = sess.cat, id = getIdentity(key);
  eduLoad(id && id.nom); tab = EDU_TABS.some(t => t[0] === tab) ? tab : "hub"; eduTab = tab; eduDispose();
  const tok = eduTok;
  document.getElementById("eduRoot").innerHTML =
    "<div class='edu-top'><div><h2 class='edu-title'>EduCloud CM · Console 3D</h2><div class='edu-sub'>Plateforme → établissement → bâtiment · données simulées dans ce navigateur · " + eE(id && id.nom || "") + "</div></div><div class='edu-spacer'></div>" +
    "<button class='edu-btn' id='eduBackAdm'>← Tableau de bord admin</button><button class='edu-btn warn' id='eduReset' title='Recrée les données de démonstration'>Réinitialiser la simulation</button></div>" +
    "<nav class='edu-tabs'>" + EDU_TABS.map(t => "<button class='edu-tab" + (t[0] === tab ? " on" : "") + "' data-t='" + t[0] + "'>" + t[1] + "</button>").join("") + "</nav>" +
    "<div id='eduBody'></div>";
  document.querySelectorAll(".edu-tab[data-t]").forEach(b => b.onclick = () => navigate(b.dataset.t === "hub" ? "#/edu" : "#/edu/" + b.dataset.t));
  document.getElementById("eduBackAdm").onclick = () => navigate("#/admin/" + key);
  document.getElementById("eduReset").onclick = () => { if(confirm("Réinitialiser toutes les données simulées ?")){ eduReset(id && id.nom); renderEdu(tab); } };
  renderBreadcrumb(document.getElementById("breadcrumbEdu"), [{ label:"Accueil", hash:"#/" }, { label:"Tableau de bord Admin", hash:"#/admin/" + key }, { label:"EduCloud CM", hash:null }]);
  ({ hub:eduHub, base:eduBase, calculs:eduCalculs, provisionnement:eduProv, transactions:eduTx })[tab](document.getElementById("eduBody"), tok);
  showScreen("screen-edu");
}
const eduLive = tok => tok === eduTok;
/** Gabarit « scène 3D + panneau » ; build(canvas) retourne le contexte de scène. */
function eduStage(body, legend, hint, panelHtml, build){
  body.insertAdjacentHTML("beforeend", "<div class='edu-grid'><div class='edu-stage'><canvas id='eduCanvas'></canvas><div class='edu-hud'>" + legend.map(l => "<span style='color:" + l[1] + "'><i></i>" + l[0] + "</span>").join("") + "</div><div class='edu-hint'>" + hint + "</div></div><aside class='edu-panel' id='eduPanel'>" + panelHtml + "</aside></div>");
  const st = body.querySelector(".edu-stage");
  if(!EduScene.available()){ st.innerHTML = "<div class='edu-nogl'>⚠ Babylon.js / WebGL indisponible (hors ligne ou GPU non supporté). Le panneau de droite reste pleinement fonctionnel.</div>"; return null; }
  try{ eduScene = build(document.getElementById("eduCanvas")); }catch(e){ console.error(e); st.innerHTML = "<div class='edu-nogl'>⚠ Erreur 3D : " + eE(e.message) + "</div>"; eduScene = null; }
  return eduScene;
}
const eduSubTabs = (key, items, cur) => "<div class='edu-sub-tabs'>" + items.map(i => "<button class='edu-tab" + (i[0] === cur ? " on" : "") + "' data-sub='" + key + ":" + i[0] + "'>" + i[1] + "</button>").join("") + "</div>";
function eduBindSub(key, rerender){ document.querySelectorAll("[data-sub^='" + key + ":']").forEach(b => b.onclick = () => { eduSub[key] = b.dataset.sub.split(":")[1]; rerender(); }); }
const STATE_LEGEND = EDU_STATES.slice(0, 9).map(s => [s, EDU_STATE_COLOR[s]]);

/* =======================================================================
   0. VUE D'ENSEMBLE (hub 3D)
   ======================================================================= */
function eduHub(body, tok){
  const S = EDU, behind = S.cp.registry.filter(r => r.status !== "ARCHIVED" && r.schema_version !== eduLatest(r.owner_type === "building" ? "building-template" : "establishment")).length;
  const panel = "<div class='edu-card'><h3>État de la plateforme</h3><div class='edu-kpis'>" +
    [["Établissements", S.cp.establishments.length], ["Bâtiments", S.cp.buildings.length], ["Bases (registre)", S.cp.registry.length], ["Bases en retard", behind], ["Travaux ouverts", S.cp.jobs.filter(j => ["QUEUED", "RUNNING", "FAILED"].includes(j.status)).length]].map(k => "<div class='edu-kpi'><b>" + k[1] + "</b><span>" + k[0] + "</span></div>").join("") + "</div></div>" +
    "<div class='edu-card' id='eduInfo'><h3>Sélection</h3><p class='edu-note'>Cliquez un nœud 3D : plateforme, établissement ou bâtiment. Faites glisser pour tourner, molette pour zoomer.</p></div>" +
    "<div class='edu-card'><h3>Périmètres livrés</h3><div class='edu-feat'>" +
    [["base", "1 · Bases de données", "3 niveaux PostgreSQL, tables réelles, registre"], ["calculs", "2 · F# & Julia", "Responsabilités, contrats, calculs"], ["provisionnement", "4 · Provisionnement", "Création, migrations, cycle de vie"], ["transactions", "5 · Transactions", "Saga, outbox/inbox, rapports"]].map(f => "<a data-go='" + f[0] + "'><b>" + f[1] + "</b><span>" + f[2] + "</span></a>").join("") + "</div></div>";
  eduStage(body, [["ACTIVE", EDU_STATE_COLOR.ACTIVE], ["FAILED", EDU_STATE_COLOR.FAILED], ["MIGRATING", EDU_STATE_COLOR.MIGRATING], ["base de données", "#33ff9a"]], "plateforme → établissements → bâtiments", panel,
    cv => sceneHub(cv, m => { eduSel = m; const el = document.getElementById("eduInfo"); if(!el || !eduLive(tok)) return; el.innerHTML = eduInfoHtml(m); }));
  document.querySelectorAll("[data-go]").forEach(a => a.onclick = () => navigate("#/edu/" + a.dataset.go));
}
function eduInfoHtml(m){
  if(m.type === "platform") return "<h3>Control Plane</h3><p class='edu-note'>Registre de routage et de gouvernance : " + EDU.cp.establishments.length + " établissements, " + EDU.cp.buildings.length + " bâtiments, " + EDU.cp.registry.length + " bases. Aucun dossier scolaire n'y est stocké.</p>";
  const ent = eduEntity(m.type, m.id), reg = EDU.cp.registry.find(r => r.id === ent.database_ref);
  return "<h3>" + (m.type === "building" ? "Bâtiment " + eE(ent.code) : "Établissement") + " · " + eE(ent.name || ent.display_name) + "</h3><p>" + eBadge(ent.status) + "</p><table class='edu-tbl'><tr><th>id</th><td>" + ent.id + "</td></tr>" +
    (reg ? "<tr><th>base</th><td>" + eE(reg.db_name_ref) + " @ " + eE(reg.host_ref) + "</td></tr><tr><th>secret_ref</th><td>" + eE(reg.secret_ref) + "</td></tr><tr><th>schéma</th><td>" + eE(reg.schema_version || "—") + "</td></tr>" : "") +
    (m.type === "building" ? "<tr><th>élèves</th><td>" + EDU.bld[ent.id].students.length + "</td></tr>" : "<tr><th>bâtiments</th><td>" + EDU.cp.buildings.filter(b => b.establishment_id === ent.id).length + "</td></tr>") + "</table>";
}

/* =======================================================================
   1. BASES DE DONNÉES
   ======================================================================= */
const EDU_DOMAINS = {
  cp:{ "Identité plateforme":["platform_users", "platform_roles", "platform_permissions", "platform_role_permissions", "platform_user_roles"], "Registre":["establishments", "buildings", "database_registry"], "Affectations":["establishment_admin_assignments", "building_admin_assignments"], "Abonnements":["subscription_plans", "subscriptions"], "Provisionnement & migrations":["provisioning_jobs", "provisioning_job_steps", "provisioning_step_templates", "migration_catalog", "database_migrations", "migration_runs", "migration_run_items"], "Cycle de vie":["lifecycle_transitions", "lifecycle_events"], "Audit & support":["platform_audit_logs", "support_access_grants"] },
  est:{ "Organisation":["establishment_profile", "establishment_settings", "buildings_catalog"], "Référentiels":["academic_cycles", "shared_programs", "subject_catalog", "grading_policies", "shared_calendar", "document_templates"], "Identité partagée":["global_persons", "global_staff_refs", "global_student_refs", "data_governance_sheets"], "Gouvernance":["establishment_users", "building_admin_links", "cross_building_permissions", "shared_resource_assignments"], "Flux inter-bâtiments":["transfer_requests", "transfer_events", "shared_staff_assignments"], "Consolidation":["building_kpi_snapshots", "consolidated_report_jobs", "reporting_access_policies"], "Audit & événements":["establishment_audit_logs", "data_change_events", "outbox_events", "inbox_events"] },
  bld:{ "Sécurité locale":["users", "roles", "permissions", "role_permissions", "user_role_assignments", "sessions"], "Scolarité":["students", "guardians", "student_guardians", "enrollments", "classes", "class_subjects", "subjects", "levels", "teachers", "schedules", "academic_years", "terms"], "Vie scolaire":["attendance", "incidents", "disciplinary_records", "school_events"], "Évaluations":["assessments", "grades", "report_cards", "report_card_lines", "transcripts"], "Finances":["fee_structures", "invoices", "invoice_lines", "payments", "receipts", "refunds", "cash_sessions"], "Comptabilité":["chart_of_accounts", "journals", "accounting_entries", "ledger_lines", "fiscal_periods"], "RH / paie":["employees", "contracts", "leave_requests", "timesheets", "payroll_runs", "payslips"], "Documents & audit":["document_metadata", "attachments_refs", "audit_logs", "outbox_events", "inbox_events", "building_identity"] }
};
const EDU_TIER = { cp:["Control Plane", "Une base centrale · registre SaaS", "#22e6ff", "cp"], est:["Base établissement", "Une base par établissement · données communes", "#8b5cff", "est"], bld:["Base bâtiment", "Une base par bâtiment · données opérationnelles", "#33ff9a", "bld"] };
function eduBase(body, tok){
  const k = eduSub.dbTier || "cp", T = EDU_TIER[k], sch = EDU_SCHEMA[k], dom = EDU_DOMAINS[k], seen = new Set(Object.values(dom).flat());
  const groups = Object.entries(dom).map(([n, ts]) => [n, ts.filter(t => sch.tables.some(x => x.t === t))]).concat([["Technique", sch.tables.map(t => t.t).filter(t => !seen.has(t))]]).filter(g => g[1].length);
  const refs = []; EDU_SCHEMA.bld.tables.forEach(t => t.cols.forEach(c => { if(/(_ref_id|_ref|transfer_id|person_id)$/.test(c.n) && c.n !== "id") refs.push(t.t + "." + c.n); }));
  const fkCount = sch.fks.length, reg = EDU.cp.registry.filter(r => k === "cp" || r.owner_type === (k === "est" ? "establishment" : "building"));
  const panel = "<div class='edu-card'><h3>" + T[0] + " · schéma <code>" + k + "</code></h3><p class='edu-note'>" + T[1] + ". " + sch.tables.length + " tables, " + fkCount + " clés étrangères <b>intra-base</b> (lues depuis PostgreSQL 16 après application des migrations).</p>" +
    "<div class='edu-two'><div><label>Filtrer les tables</label><input type='text' id='eduTblQ' placeholder='ex. invoice'></div><div><label>Niveau</label><select id='eduTier'>" + Object.entries(EDU_TIER).map(([id, t]) => "<option value='" + id + "'" + (id === k ? " selected" : "") + ">" + t[0] + "</option>").join("") + "</select></div></div>" +
    "<div class='edu-scroll' style='max-height:300px;margin-top:10px' id='eduTbls'></div></div>" +
    "<div class='edu-card' id='eduCols'><h3>Colonnes</h3><p class='edu-note'>Sélectionnez une table.</p></div>" +
    "<div class='edu-card'><h3>database_registry (Control Plane)</h3><div class='edu-scroll'><table class='edu-tbl'><tr><th>base</th><th>type</th><th>version</th><th>état</th></tr>" + reg.slice(0, 40).map(r => "<tr><td>" + eE(r.db_name_ref) + "<br><span class='edu-note'>" + eE(r.secret_ref) + "</span></td><td>" + r.owner_type + "</td><td>" + eE(r.schema_version || "—") + "</td><td>" + eBadge(r.status) + "</td></tr>").join("") + "</table></div><p class='edu-note'>Seule la <i>référence</i> du secret est stockée (contrainte CHECK refusant tout DSN ou mot de passe en clair).</p></div>" +
    "<div class='edu-card'><h3>Intégrité inter-bases (§4.4 · ADR-011)</h3><p class='edu-note'>Aucune clé étrangère entre bases : les liens sont des UUID globaux, vérifiés par l'application, des événements et des contrôles de cohérence. " + refs.length + " colonnes de la base bâtiment sont des références globales :</p><div class='edu-scroll' style='max-height:110px'><code>" + refs.map(eE).join(" · ") + "</code></div></div>";
  body.innerHTML = eduSubTabs("dbTier", [["cp", "Control Plane"], ["est", "Établissement"], ["bld", "Bâtiment"]], k).replace(/data-sub='dbTier:/g, "data-sub='dbTier:");
  eduStage(body, [["Control Plane", "#22e6ff"], ["Établissement", "#8b5cff"], ["Bâtiment", "#33ff9a"], ["lien sans FK (UUID global)", "#7f9bb8"]], "cliquez une couche", panel, cv => sceneTiers(cv, m => { eduSub.dbTier = m.k; renderEdu("base"); }, k));
  eduBindSub("dbTier", () => renderEdu("base"));
  document.getElementById("eduTier").onchange = e => { eduSub.dbTier = e.target.value; renderEdu("base"); };
  const draw = () => { const q = document.getElementById("eduTblQ").value.trim().toLowerCase();
    document.getElementById("eduTbls").innerHTML = groups.map(([n, ts]) => { const f = ts.filter(t => !q || t.includes(q)); return f.length ? "<h4>" + eE(n) + "</h4><div>" + f.map(t => "<button class='edu-btn' style='margin:2px' data-tbl='" + t + "'>" + t + "</button>").join("") + "</div>" : ""; }).join("");
    document.querySelectorAll("[data-tbl]").forEach(b => b.onclick = () => { const t = sch.tables.find(x => x.t === b.dataset.tbl), fks = sch.fks.filter(f => f.from === t.t).map(f => f.to);
      document.getElementById("eduCols").innerHTML = "<h3>" + k + "." + t.t + "</h3><div class='edu-scroll'><table class='edu-tbl'><tr><th>colonne</th><th>type</th><th>nul ?</th></tr>" + t.cols.map(c => "<tr><td>" + c.n + "</td><td>" + c.t + "</td><td>" + (c.nn ? "NON" : "oui") + "</td></tr>").join("") + "</table></div><p class='edu-note'>Références (FK) : " + (fks.length ? [...new Set(fks)].join(", ") : "aucune") + "</p>"; }); };
  document.getElementById("eduTblQ").oninput = draw; draw();
}

/* =======================================================================
   2. F# / JULIA — responsabilités et calculs (miroir JS des moteurs, via la passerelle versionnée)
   ======================================================================= */
const EDU_RESP = [
  ["Rust", "API Axum, authentification, RBAC/ABAC, résolution établissement/bâtiment, accès PostgreSQL, transactions, orchestration, audit, workers.", "Calculs statistiques lourds spécialisés (→ Julia) ; interface web."],
  ["F#", "Règles métier formalisées, calculs académiques déterministes, règles financières, comptables et de paie, validation de politiques.", "Accès direct aux bases, décision d'autorisation, sélection de base."],
  ["Julia", "Statistiques, prévisions, séries temporelles, optimisation, simulation, analyses financières, calcul scientifique.", "Écritures comptables finales, accès direct aux bases, authentification."],
  ["HTML + Babylon.js", "Interface web, validation UX, état client, appels API et rendu 3D.", "Contrôle d'accès final, secret DB, règles métier faisant autorité."],
  ["SQL / PostgreSQL", "Contraintes, transactions locales, index, migrations, intégrité dans chaque base.", "Intégrité transactionnelle supposée entre bases distinctes."]
];
function eduCalcDefs(){
  const bl = EDU.cp.buildings;
  return {
    bulletin:{ eng:"fsharp", ver:EDU_CALC.academic, title:"Bulletin · moyennes pondérées", route:"POST /v1/academic/bulletin",
      fields:[["Maths (coef 4) — notes /20", "14,12,16"], ["Français (coef 3)", "11,13"], ["Anglais (coef 2)", "17,15,abs"], ["Seuil de réussite", "10"]],
      run(v){ const pm = s => s.split(",").map(x => x.trim()).filter(Boolean).map(x => /^abs/i.test(x) ? { score:null, max:20, weight:1, absent:true } : { score:parseFloat(x), max:20, weight:1 });
        return { scaleMax:20, passMark:+v[3], decimals:2, subjects:[{ code:"MATHS", coef:4, marks:pm(v[0]) }, { code:"FRANC", coef:3, marks:pm(v[1]) }, { code:"ANGL", coef:2, marks:pm(v[2]) }] }; },
      fn:p => EduFs.bulletin(p), show:r => "<table class='edu-tbl'><tr><th>matière</th><th>coef</th><th>moyenne</th></tr>" + r.lines.map(l => "<tr><td>" + l.subject + "</td><td>" + l.coefficient + "</td><td>" + (l.average == null ? "—" : l.average) + "</td></tr>").join("") + "</table><p><b class='" + (r.passed ? "edu-ok" : "edu-ko") + "'>Moyenne : " + r.average + " / 20 · " + r.mention + "</b></p>" },
    echeancier:{ eng:"fsharp", ver:EDU_CALC.financial, title:"Échéancier de frais (XAF)", route:"POST /v1/financial/schedule",
      fields:[["Total (XAF)", "450000"], ["Échéances", "4"], ["Première échéance", "2026-10-01"], ["Intervalle (mois)", "1"]],
      run:v => ({ total:+v[0], currency:"XAF", installments:+v[1], firstDue:v[2], intervalMonths:+v[3], decimals:0 }),
      fn:p => { if(p.installments < 1 || p.installments > 24) throw new Error("Entre 1 et 24 échéances"); return EduFs.schedule(p); }, show:r => "<table class='edu-tbl'><tr><th>n°</th><th>échéance</th><th>montant</th></tr>" + r.map(x => "<tr><td>" + x.no + "</td><td>" + x.due + "</td><td>" + eNum(x.amount) + "</td></tr>").join("") + "</table><p class='edu-note'>Somme = " + eNum(r.reduce((a, x) => a + x.amount, 0)) + " XAF (reliquat sur la dernière échéance).</p>" },
    ecriture:{ eng:"fsharp", ver:EDU_CALC.accounting, title:"Écriture comptable proposée", route:"POST /v1/accounting/propose",
      fields:[["Source (invoice | payment)", "payment"], ["Montant", "75000"], ["Mode (CASH | MOBILE_MONEY | BANK_TRANSFER)", "MOBILE_MONEY"]],
      run:v => ({ source:v[0], amount:+v[1], method:v[2] }), fn:p => { const l = EduFs.propose(p.source, p.amount, p.method), d = l.reduce((a, x) => a + x.debit, 0), c = l.reduce((a, x) => a + x.credit, 0); if(d !== c || d <= 0) throw new Error("Écriture non équilibrée"); return l; },
      show:r => "<table class='edu-tbl'><tr><th>compte</th><th>débit</th><th>crédit</th><th>libellé</th></tr>" + r.map(l => "<tr><td>" + l.account + "</td><td>" + eNum(l.debit) + "</td><td>" + eNum(l.credit) + "</td><td>" + eE(l.memo) + "</td></tr>").join("") + "</table><p class='edu-note'>F# <b>propose</b> ; Rust valide et persiste (F# n'écrit jamais en base). Plan de comptes de démonstration.</p>", warn:[{ code:"DEMO_ACCOUNTS", message:"Correspondance de comptes SYSCOHADA à valider par l'expert-comptable" }] },
    paie:{ eng:"fsharp", ver:EDU_CALC.payroll, title:"Bulletin de paie (barème démo)", route:"POST /v1/payroll/payslip",
      fields:[["Salaire brut mensuel (XAF)", "300000"], ["Indemnités (XAF)", "10000"]], run:v => ({ gross:+v[0], allowances:+v[1] }), fn:p => { if(p.gross < 0) throw new Error("Brut négatif"); return EduFs.payslip(p.gross, p.allowances); },
      show:r => "<table class='edu-tbl'>" + [["Brut", r.gross], ["Cotisation pension", -r.pension], ["CFC", -r.cfc], ["Impôt sur le revenu", -r.incomeTax], ["Indemnités", r.allowances], ["NET", r.net]].map(x => "<tr><td>" + x[0] + "</td><td>" + eNum(x[1]) + "</td></tr>").join("") + "</table>", warn:[{ code:"DEMO_RATES", message:"Barème de démonstration non validé légalement (§17.1)" }] },
    prevision:{ eng:"julia", ver:EDU_CALC.julia, title:"Prévision d'effectifs (Holt + Mann-Kendall)", route:"job julia · enrollment_forecast",
      fields:[["Bâtiment", bl.map(b => b.code + " — " + b.name).join(" | ")], ["Horizon (années)", "3"]],
      run:v => { const b = bl.find(x => v[0].startsWith(x.code + " ")) || bl[0]; return { series:EDU.bld[b.id].enrollmentHistory, horizon:+v[1] }; }, fn:p => ({ ...EduJl.holt(p.series, p.horizon), trend:EduJl.mannKendall(p.series).trend, history:p.series }),
      show:r => eduSpark(r) + "<p class='edu-note'>Tendance : <b>" + ({ increasing:"hausse", decreasing:"baisse", none:"stable" })[r.trend] + "</b> · prévision : " + r.forecast.map(x => Math.round(x)).join(" → ") + " (IC 95 % ±" + Math.round(1.96 * r.sigma) + "). Entrée = effectifs agrégés, aucune donnée nominative.</p>" },
    montecarlo:{ eng:"julia", ver:EDU_CALC.julia, title:"Simulation budgétaire Monte-Carlo", route:"job julia · budget_monte_carlo",
      fields:[["Effectif", "400"], ["Frais/élève (XAF)", "150000"], ["Recouvrement moyen (%)", "85"], ["Écart-type recouvrement (%)", "5"], ["Charges annuelles (XAF)", "40000000"], ["Aléa d'effectif (%)", "3"], ["Tirages", "5000"], ["Graine", "42"]],
      run:v => ({ students:+v[0], fee:+v[1], collMean:+v[2] / 100, collSd:+v[3] / 100, expenses:+v[4], growthSd:+v[5] / 100, runs:+v[6], seed:+v[7] }), fn:p => { if(p.runs < 100 || p.runs > 200000) throw new Error("Tirages entre 100 et 200 000"); return EduJl.monteCarlo(p); },
      show:r => { const m = Math.max(...r.hist.counts); return "<p>Résultat net — médiane <b>" + eNum(Math.round(r.p50)) + "</b> XAF · P5 " + eNum(Math.round(r.p05)) + " · P95 " + eNum(Math.round(r.p95)) + " · <b class='" + (r.probDeficit > 0.05 ? "edu-ko" : "edu-ok") + "'>P(déficit) = " + (r.probDeficit * 100).toFixed(1) + " %</b></p><div style='display:flex;gap:2px;align-items:end;height:70px'>" + r.hist.counts.map(c => "<i style='flex:1;background:linear-gradient(#22e6ff,#8b5cff);height:" + (c / m * 100) + "%'></i>").join("") + "</div><p class='edu-note'>Même graine ⇒ mêmes tirages (PRNG mulberry32 partagé Julia/JS) : calcul reproductible.</p>"; } },
    affectation:{ eng:"julia", ver:EDU_CALC.julia, title:"Affectation enseignants → cours (hongrois)", route:"job julia · assign_teachers",
      fields:[["Graine de la matrice de coûts", "7"]], run:v => { const r = EduJl.rng(+v[0]); return { cost:Array.from({ length:5 }, () => Array.from({ length:5 }, () => Math.round(r() * 9) + 1)) }; },
      fn:p => ({ ...EduJl.hungarian(p.cost), cost:p.cost }), show:r => "<table class='edu-tbl'><tr><th></th>" + r.cost.map((_, j) => "<th>Cours " + (j + 1) + "</th>").join("") + "</tr>" + r.cost.map((row, i) => "<tr><td>Ens. " + (i + 1) + "</td>" + row.map((c, j) => "<td style='" + (r.assignment[i] === j ? "background:rgba(51,255,154,.25);color:#33ff9a;font-weight:700" : "") + "'>" + c + "</td>").join("") + "</tr>").join("") + "</table><p class='edu-note'>Coût total minimal = <b>" + r.totalCost + "</b> (affectation en vert).</p>" },
    charge:{ eng:"julia", ver:EDU_CALC.julia, title:"Équilibrage de charge (salles / surveillants)", route:"job julia · schedule_load_balance",
      fields:[["Heures par tâche (virgules)", "5,4,3,3,3,6,2"], ["Nombre de ressources", "3"]], run:v => ({ hours:v[0].split(",").map(Number), k:+v[1] }), fn:p => EduJl.lpt(p.hours, p.k),
      show:r => "<p>Charges : " + r.load.map(x => "<b>" + x + "</b>").join(" · ") + " h — makespan <b>" + r.makespan + "</b> h</p>" }
  };
}
function eduSpark(r){ const all = [...r.history, ...r.forecast, ...r.upper, ...r.lower], mx = Math.max(...all), mn = Math.min(...all), W = 300, H = 110, n = r.history.length + r.forecast.length, X = i => 10 + i / (n - 1) * (W - 20), Y = v => H - 10 - (v - mn) / (mx - mn || 1) * (H - 20);
  const hp = r.history.map((v, i) => X(i) + "," + Y(v)).join(" "), fp = [r.history[r.history.length - 1], ...r.forecast].map((v, i) => X(r.history.length - 1 + i) + "," + Y(v)).join(" "), band = r.upper.map((v, i) => X(r.history.length + i) + "," + Y(v)).concat(r.lower.map((v, i) => X(r.history.length + i) + "," + Y(v)).reverse()).join(" ");
  return "<svg class='edu-spark' viewBox='0 0 " + W + " " + H + "'><polygon points='" + band + "' fill='rgba(139,92,255,.25)'/><polyline points='" + hp + "' fill='none' stroke='#22e6ff' stroke-width='2'/><polyline points='" + fp + "' fill='none' stroke='#c07cff' stroke-width='2' stroke-dasharray='4 3'/></svg>"; }

function eduCalculs(body, tok){
  const sub = eduSub.calc || "resp", defs = eduCalcDefs();
  body.innerHTML = eduSubTabs("calc", [["resp", "Responsabilités"], ["fsharp", "Moteur F#"], ["julia", "Moteur Julia"]], sub);
  let panel;
  if(sub === "resp"){
    panel = "<div class='edu-card'><h3>Qui fait quoi (§9)</h3><div class='edu-scroll' style='max-height:none'><table class='edu-tbl'><tr><th>Technologie</th><th class='edu-ok'>Autorisé</th><th class='edu-ko'>À ne pas confier</th></tr>" + EDU_RESP.map(r => "<tr><td><b>" + r[0] + "</b></td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>").join("") + "</table></div></div>" +
      "<div class='edu-card'><h3>Contrat d'échange (§9.3)</h3><p class='edu-note'>JSON versionné : <code>correlationId</code>, <code>schemaVersion</code>, <code>idempotencyKey</code>, <code>timeoutMs</code>, <code>ruleVersion</code>. Réponse : valeur + <code>calcVersion</code> + avertissements + erreurs structurées. Disjoncteur après 3 échecs.</p>" +
      "<button class='edu-btn bad' id='eduForbid'>Tester : envoyer un secret DB à F#</button><div id='eduForbidOut'></div></div>";
  } else {
    panel = "<div class='edu-card'><h3>Appels via la passerelle (calculation_gateway)</h3><label>Calcul</label><select id='eduCalcSel'>" + Object.entries(defs).filter(([, d]) => d.eng === sub).map(([k, d]) => "<option value='" + k + "'>" + d.title + "</option>").join("") + "</select><div id='eduCalcForm'></div><button class='edu-btn pri' id='eduCalcGo' style='margin-top:10px'>Appeler le moteur " + (sub === "fsharp" ? "F#" : "Julia") + "</button><p class='edu-note'>Exécuté ici par le miroir JavaScript (voir <code>backend/" + sub + "</code> pour le code réel).</p></div><div class='edu-card' id='eduCalcOut'><h3>Résultat</h3><p class='edu-note'>—</p></div>";
  }
  eduStage(body, [["Rust (orchestrateur)", "#ff8a3d"], ["F#", "#5aa9ff"], ["Julia", "#c07cff"], ["PostgreSQL", "#33ff9a"]], "F# et Julia n'ont aucun lien vers la base", panel, sceneGateway);
  eduBindSub("calc", () => renderEdu("calculs"));
  if(sub === "resp"){ document.getElementById("eduForbid").onclick = () => { const out = EduGateway.call("fsharp", EDU_CALC.academic, { scaleMax:20, connection_string:"postgres://user:pwd@host/db", subjects:[] }, () => 1);
    eduScene && eduScene.fire("fsharp", false); document.getElementById("eduForbidOut").innerHTML = "<div class='edu-msg ko'>" + out.res.errors.map(e => e.code + " — " + eE(e.message)).join("<br>") + "</div>"; }; return; }
  const sel = document.getElementById("eduCalcSel"), form = document.getElementById("eduCalcForm");
  const drawForm = () => { const d = defs[sel.value]; form.innerHTML = d.fields.map((f, i) => { const opts = f[1].includes(" | ") ? f[1].split(" | ") : null; return "<label>" + eE(f[0]) + "</label>" + (opts ? "<select data-i='" + i + "'>" + opts.map(o => "<option>" + eE(o) + "</option>").join("") + "</select>" : "<input type='text' data-i='" + i + "' value='" + eE(f[1]) + "'>"); }).join(""); };
  sel.onchange = drawForm; drawForm();
  document.getElementById("eduCalcGo").onclick = () => { const d = defs[sel.value], v = [...form.querySelectorAll("[data-i]")].map(x => x.value);
    let payload; try{ payload = d.run(v); }catch(e){ return; }
    const { env, res } = EduGateway.call(d.eng, d.ver, payload, d.fn, d.warn || []); eduScene && eduScene.fire(d.eng, !res.errors.length);
    document.getElementById("eduCalcOut").innerHTML = "<h3>" + eE(d.title) + "</h3><p class='edu-note'><code>" + d.route + "</code> · " + eE(res.calcVersion) + " · " + (res.durationMs || 0) + " ms</p>" + (res.errors.length ? "<div class='edu-msg ko'>" + res.errors.map(e => e.code + " — " + eE(e.message)).join("<br>") + "</div>" : d.show(res.value)) +
      (res.warnings.length ? "<div class='edu-msg' style='color:#ffb340;border-color:#ffb340'>⚠ " + res.warnings.map(w => eE(w.message)).join("<br>⚠ ") + "</div>" : "") +
      "<details><summary class='edu-note'>Requête (enveloppe versionnée)</summary><pre class='edu-pre'>" + eE(JSON.stringify(env, null, 1)) + "</pre></details><details><summary class='edu-note'>Réponse</summary><pre class='edu-pre'>" + eE(JSON.stringify({ correlationId:res.correlationId, calcVersion:res.calcVersion, warnings:res.warnings, errors:res.errors, value:"…" }, null, 1)) + "</pre></details>"; };
}

/* =======================================================================
   4. PROVISIONNEMENT, MIGRATIONS, CYCLE DE VIE
   ======================================================================= */
function eduProv(body, tok){
  const sub = eduSub.prov || "create";
  body.innerHTML = eduSubTabs("prov", [["create", "Provisionnement (§12.1-12.2)"], ["migr", "Migrations (§12.3)"], ["life", "Cycle de vie (§12.4)"]], sub);
  ({ create:eduProvCreate, migr:eduProvMigr, life:eduProvLife })[sub](body, tok); eduBindSub("prov", () => renderEdu("provisionnement"));
}
function eduStepsHtml(job){ return "<ul class='edu-steps'>" + job.steps.map(s => "<li class='" + s.status + "'><span class='n'>" + s.no + "</span><span>" + eE(s.label) + "</span><span class='c'>" + s.status + (s.attempts > 1 ? " ×" + s.attempts : "") + "</span></li>").join("") + "</ul>"; }
function eduProvCreate(body, tok){
  const kind = eduSub.provKind || "CREATE_BUILDING", ests = EDU.cp.establishments.filter(e => e.status === "ACTIVE"), steps = EDU_STEPS[kind];
  const nodes = steps.map((s, i) => ({ label:(i + 1) + "", sub:s[0].slice(0, 14), color:"#2a4466", shape:/DB|MIGR|SECRET/.test(s[0]) ? "db" : "sphere" }));
  const panel = "<div class='edu-card'><h3>Nouveau provisionnement</h3><label>Type</label><select id='pvKind'><option value='CREATE_BUILDING'" + (kind === "CREATE_BUILDING" ? " selected" : "") + ">Créer un bâtiment (8 étapes)</option><option value='CREATE_ESTABLISHMENT'" + (kind === "CREATE_ESTABLISHMENT" ? " selected" : "") + ">Créer un établissement (6 étapes)</option></select>" +
    (kind === "CREATE_BUILDING" ? "<label>Établissement</label><select id='pvEst'>" + ests.map(e => "<option value='" + e.id + "'>" + eE(e.display_name) + " — quota restant " + eduQuotaLeft(e.id) + "</option>").join("") + "</select><div class='edu-row'><div><label>Code</label><input type='text' id='pvCode' value='A" + (EDU.cp.buildings.length + 1) + "'></div><div><label>Nom</label><input type='text' id='pvName' value='Nouveau site'></div></div>"
      : "<div class='edu-row'><div><label>Nom</label><input type='text' id='pvName' value='Lycée Aurore'></div><div><label>Plan</label><select id='pvPlan'>" + Object.entries(EDU_PLANS).map(([k, p]) => "<option value='" + k + "'>" + p.label + " (" + p.max + " bât.)</option>").join("") + "</select></div></div>") +
    "<label>Simuler une panne à l'étape</label><select id='pvFail'><option value='0'>aucune</option>" + steps.map((s, i) => "<option value='" + (i + 1) + "'>" + (i + 1) + " · " + s[0] + "</option>").join("") + "</select><button class='edu-btn pri' id='pvGo' style='margin-top:12px'>Lancer le provisionnement</button><div id='pvMsg'></div></div>" +
    "<div class='edu-card'><h3>Étapes</h3><div id='pvSteps'><p class='edu-note'>Aucun travail en cours.</p></div></div>" +
    "<div class='edu-card'><h3>provisioning_jobs</h3><div class='edu-scroll' id='pvJobs'></div></div>";
  eduStage(body, [["à faire", "#2a4466"], ["en cours", "#22e6ff"], ["réussie", "#33ff9a"], ["échec", "#ff4d6d"]], "pipeline d'étapes idempotentes", panel, cv => scenePipeline(cv, nodes));
  const drawJobs = () => { const el = document.getElementById("pvJobs"); if(!el || !eduLive(tok)) return; el.innerHTML = "<table class='edu-tbl'><tr><th>type</th><th>état</th><th>étape</th><th>essais</th><th></th></tr>" + EDU.cp.jobs.slice(0, 12).map(j => "<tr><td>" + j.job_type.replace("CREATE_", "") + "<br><span class='edu-note'>" + eE(j.params.name) + "</span></td><td>" + eBadge(j.status === "SUCCEEDED" ? "ACTIVE" : j.status === "FAILED" ? "FAILED" : "PROVISIONING").replace(/>[A-Z]+</, ">" + j.status + "<") + "</td><td>" + (j.steps.filter(s => s.status === "SUCCEEDED").length) + "/" + j.steps.length + "</td><td>" + j.attempts + "/" + j.max_attempts + "</td><td>" + (j.status === "FAILED" && j.attempts < j.max_attempts ? "<button class='edu-btn warn' data-resume='" + j.id + "'>Reprendre</button>" : "") + "</td></tr>").join("") + "</table>";
    el.querySelectorAll("[data-resume]").forEach(b => b.onclick = () => run(EDU.cp.jobs.find(j => j.id === b.dataset.resume), 0)); };
  const onStep = job => { if(!eduLive(tok)) return; const el = document.getElementById("pvSteps"); if(el) el.innerHTML = eduStepsHtml(job) + (job.last_error ? "<div class='edu-msg ko'>" + eE(job.last_error) + "<br>Reprise : les étapes déjà réussies ne sont pas rejouées.</div>" : job.status === "SUCCEEDED" ? "<div class='edu-msg ok'>Provisionnement terminé : entité ACTIVE, base enregistrée et versionnée.</div>" : "");
    if(eduScene && eduScene.update) eduScene.update(job.steps.map(s => s.status), Math.max(0, (job.current || 1) - 1)); drawJobs(); };
  const run = async (job, failAt) => { document.getElementById("pvGo").disabled = true; await eduRunJob(job, { failAt, onStep }); if(eduLive(tok)) document.getElementById("pvGo").disabled = false; drawJobs(); };
  document.getElementById("pvKind").onchange = e => { eduSub.provKind = e.target.value; renderEdu("provisionnement"); };
  document.getElementById("pvGo").onclick = () => { const f = +document.getElementById("pvFail").value, name = document.getElementById("pvName").value.trim(); if(!name) return;
    const params = kind === "CREATE_BUILDING" ? { establishmentId:document.getElementById("pvEst").value, code:document.getElementById("pvCode").value.trim().toUpperCase(), name, idem:document.getElementById("pvEst").value + ":" + document.getElementById("pvCode").value.trim().toUpperCase() } : { name, plan:document.getElementById("pvPlan").value };
    if(kind === "CREATE_BUILDING" && !/^[A-Z0-9_-]{2,20}$/.test(params.code)){ document.getElementById("pvMsg").innerHTML = "<div class='edu-msg ko'>Code invalide (2-20 caractères A-Z, 0-9, _ -)</div>"; return; }
    const job = eduStartJob(kind, params); if(job.status === "SUCCEEDED"){ document.getElementById("pvMsg").innerHTML = "<div class='edu-msg ok'>Même clé d'idempotence : travail déjà exécuté, aucun doublon créé.</div>"; onStep(job); return; }
    document.getElementById("pvMsg").innerHTML = ""; run(job, f); };
  drawJobs();
}
function eduProvMigr(body, tok){
  const chain = eduSub.chain || "building-template", cat = EDU_CHAINS[chain], fleet = eduFleet(chain), latest = eduLatest(chain), cur = eduSub.run;
  const drift = {}; fleet.forEach(r => drift[r.schema_version || "—"] = (drift[r.schema_version || "—"] || 0) + 1);
  const panel = "<div class='edu-card'><h3>Trois chaînes indépendantes</h3><table class='edu-tbl'>" + Object.entries(EDU_CHAINS).map(([c, l]) => "<tr><td><b>" + c + "</b></td><td>" + l.map(m => m.v + (m.demo ? "*" : "")).join(" → ") + "</td></tr>").join("") + "</table><p class='edu-note'>* migration de démonstration (non livrée en SQL). Chaque base conserve sa version ; le registre suit l'état.</p></div>" +
    "<div class='edu-card'><h3>Déploiement progressif</h3><div class='edu-row'><div><label>Chaîne</label><select id='mgChain'>" + ["building-template", "establishment"].map(c => "<option" + (c === chain ? " selected" : "") + ">" + c + "</option>").join("") + "</select></div><div><label>Version cible</label><select id='mgVer'>" + cat.map(m => "<option value='" + m.v + "'" + (m.v === (cat.filter(x => !x.destructive).pop() || {}).v ? " selected" : "") + ">" + m.v + (m.destructive ? " (destructive)" : "") + "</option>").join("") + "</select></div></div>" +
    "<div class='edu-row'><div><label>Parallélisme max (quota) : <span id='mgPv'>3</span></label><input type='range' id='mgPar' min='1' max='8' value='3'></div><div><label>Taille de vague : <span id='mgWv'>6</span></label><input type='range' id='mgWave' min='1' max='12' value='6'></div></div>" +
    "<label><input type='checkbox' id='mgFail'>Simuler l'échec d'une base (1re tentative)</label><label><input type='checkbox' id='mgBk'>Sauvegarde vérifiée</label><input type='text' id='mgRb' placeholder='Plan de restauration (obligatoire si destructive)'>" +
    "<div style='display:flex;gap:8px;margin-top:10px;flex-wrap:wrap'><button class='edu-btn pri' id='mgGo'>Planifier et exécuter</button><button class='edu-btn' id='mgNet'>+ Simuler un réseau de 12 bâtiments</button></div><div id='mgMsg'></div></div>" +
    "<div class='edu-card'><h3>Flotte · " + fleet.length + " bases</h3><p class='edu-note'>" + Object.entries(drift).map(([v, n]) => "<b>" + v + "</b> × " + n).join(" · ") + "</p><div id='mgRun'></div></div>";
  eduStage(body, [["ACTIVE", EDU_STATE_COLOR.ACTIVE], ["MIGRATING", EDU_STATE_COLOR.MIGRATING], ["FAILED", EDU_STATE_COLOR.FAILED], ["RESTORING", EDU_STATE_COLOR.RESTORING]], "un cube = une base · version sous le cube", panel, cv => sceneFleet(cv, chain));
  const drawRun = () => { const el = document.getElementById("mgRun"); if(!el || !eduLive(tok)) return; const r = eduSub.run; if(!r){ el.innerHTML = "<p class='edu-note'>Aucun déploiement.</p>"; return; }
    const done = r.items.filter(i => i.status === "DONE").length, failed = r.items.filter(i => i.status === "FAILED").length;
    el.innerHTML = "<p>" + eBadge(r.status === "COMPLETED" ? "ACTIVE" : r.status === "RUNNING" ? "MIGRATING" : "FAILED").replace(/>[A-Z]+</, ">" + r.status + "<") + " " + r.target_version + " · pic de parallélisme <b>" + r.peak + "</b> / quota " + r.max_parallel + (r.pausedReason ? "<br><span class='edu-ko'>" + eE(r.pausedReason) + "</span>" : "") + "</p><div class='edu-bar'><i style='width:" + (r.items.length ? done / r.items.length * 100 : 100) + "%'></i></div><p class='edu-note'>" + done + "/" + r.items.length + " migrées · " + failed + " en échec</p>" +
      (failed ? "<button class='edu-btn warn' id='mgRetry'>Restaurer les bases en échec et relancer</button>" : "") + "<div class='edu-scroll' style='max-height:140px'><table class='edu-tbl'>" + r.items.filter(i => i.status !== "DONE").slice(0, 20).map(i => "<tr><td>" + eE(eduEntity("database", i.registry_id).db_name_ref) + "</td><td>" + i.status + "</td><td>" + eE(i.error || "") + "</td></tr>").join("") + "</table></div>";
    const rb = document.getElementById("mgRetry"); if(rb) rb.onclick = async () => { eduRetryFailed(r); await eduExecRun(r, { onTick:tick }); }; };
  const tick = () => { if(eduScene && eduScene.update) eduScene.update(); drawRun(); };
  const go = async () => { try{ const run = eduPlanRun(chain, document.getElementById("mgVer").value, { maxParallel:+document.getElementById("mgPar").value, waveSize:+document.getElementById("mgWave").value, backupVerified:document.getElementById("mgBk").checked, rollbackPlan:document.getElementById("mgRb").value });
      if(!run.items.length){ document.getElementById("mgMsg").innerHTML = "<div class='edu-msg ok'>Toutes les bases sont déjà à " + run.target_version + " : rien à faire (idempotent).</div>"; EDU.cp.runs.shift(); return; }
      eduSub.run = run; document.getElementById("mgMsg").innerHTML = ""; document.getElementById("mgGo").disabled = true;
      await eduExecRun(run, { failIds:document.getElementById("mgFail").checked ? [run.items[Math.floor(run.items.length / 2)].registry_id] : [], onTick:tick }); if(eduLive(tok)) document.getElementById("mgGo").disabled = false;
    }catch(e){ document.getElementById("mgMsg").innerHTML = "<div class='edu-msg ko'>" + eE(e.message) + "</div>"; } };
  document.getElementById("mgGo").onclick = go;
  document.getElementById("mgChain").onchange = e => { eduSub.chain = e.target.value; renderEdu("provisionnement"); };
  document.getElementById("mgPar").oninput = e => document.getElementById("mgPv").textContent = e.target.value; document.getElementById("mgWave").oninput = e => document.getElementById("mgWv").textContent = e.target.value;
  document.getElementById("mgNet").onclick = () => { let e = EDU.cp.establishments.find(x => x.slug === "reseau-excellence"); if(!e) e = eduNewEstablishment("Réseau Excellence", "NETWORK", "ACTIVE");
    const have = EDU.cp.buildings.filter(b => b.establishment_id === e.id).length; for(let i = 0; i < 12; i++) eduNewBuilding(e, "R" + (have + i + 1), "Site R" + (have + i + 1), "ACTIVE", 8 + i % 6); eduSave(); renderEdu("provisionnement"); };
  drawRun();
}
function eduProvLife(body, tok){
  const ents = [...EDU.cp.establishments.map(e => ["establishment", e.id, "É · " + e.display_name, e.status]), ...EDU.cp.buildings.map(b => ["building", b.id, "B · " + b.code + " " + b.name, b.status]), ...EDU.cp.registry.slice(0, 30).map(r => ["database", r.id, "DB · " + r.db_name_ref, r.status])];
  const selKey = eduSub.lifeEnt || (ents[0] && ents[0][0] + ":" + ents[0][1]), cur = ents.find(e => e[0] + ":" + e[1] === selKey) || ents[0];
  const panel = "<div class='edu-card'><h3>Transition d'état</h3><label>Entité</label><select id='lfEnt'>" + ents.map(e => "<option value='" + e[0] + ":" + e[1] + "'" + (e === cur ? " selected" : "") + ">" + eE(e[2]) + " [" + e[3] + "]</option>").join("") + "</select><p>État actuel : " + eBadge(cur[3]) + "</p><label>Justification (obligatoire pour les transitions sensibles)</label><input type='text' id='lfReason' placeholder='ex. impayé abonnement'>" +
    "<label>Passer à l'état</label><div>" + EDU_STATES.map(s => { const allowed = (EDU_TRANSITIONS[cur[3]] || {})[s] !== undefined; return "<button class='edu-btn' style='margin:2px;" + (allowed ? "border-color:" + EDU_STATE_COLOR[s] + ";color:" + EDU_STATE_COLOR[s] : "") + "' data-to='" + s + "'>" + s + (allowed && EDU_TRANSITIONS[cur[3]][s] ? " ✎" : "") + "</button>"; }).join("") + "</div><p class='edu-note'>Bordure colorée = transition autorisée ; ✎ = justification requise. Les autres sont refusées (essayez-les).</p><div id='lfMsg'></div></div>" +
    "<div class='edu-card'><h3>lifecycle_events (journal)</h3><div class='edu-scroll'><table class='edu-tbl'><tr><th>date</th><th>entité</th><th>transition</th><th>motif</th></tr>" + EDU.cp.lifecycle.slice(0, 25).map(l => "<tr><td>" + eDate(l.t) + "</td><td>" + eE(l.label) + "</td><td>" + l.from + " → " + l.to + "</td><td>" + eE(l.reason) + "</td></tr>").join("") + "</table></div></div>";
  eduStage(body, STATE_LEGEND, "cliquez un état pour tenter la transition", panel, cv => sceneLifecycle(cv, m => { if(m.type === "state") document.querySelector("[data-to='" + m.s + "']").click(); }));
  document.getElementById("lfEnt").onchange = e => { eduSub.lifeEnt = e.target.value; renderEdu("provisionnement"); };
  document.querySelectorAll("[data-to]").forEach(b => b.onclick = () => { try{ eduTransition(cur[0], cur[1], b.dataset.to, document.getElementById("lfReason").value); renderEdu("provisionnement"); }catch(e){ document.getElementById("lfMsg").innerHTML = "<div class='edu-msg ko'>" + eE(e.message) + "</div>"; } });
}

/* =======================================================================
   5. TRANSACTIONS, ÉVÉNEMENTS, RAPPORTS CONSOLIDÉS
   ======================================================================= */
function eduTx(body, tok){
  const sub = eduSub.tx || "saga";
  body.innerHTML = eduSubTabs("tx", [["saga", "Transfert (Saga §6.4)"], ["events", "Outbox / Inbox (§13.2)"], ["report", "Rapports consolidés (§13.3)"]], sub);
  ({ saga:eduTxSaga, events:eduTxEvents, report:eduTxReport })[sub](body, tok); eduBindSub("tx", () => renderEdu("transactions"));
}
var CTXCOL = { est:"#8b5cff", src:"#33ff9a", dst:"#22e6ff" };
function eduTxSaga(body, tok){
  const est = EDU.cp.establishments.find(e => e.id === eduSub.txEst) || EDU.cp.establishments.find(e => EDU.cp.buildings.filter(b => b.establishment_id === e.id && b.status === "ACTIVE").length > 1), blds = EDU.cp.buildings.filter(b => b.establishment_id === est.id && b.status === "ACTIVE");
  const src = blds.find(b => b.id === eduSub.txSrc) || blds[0], dst = blds.find(b => b.id === eduSub.txDst && b.id !== src.id) || blds.find(b => b.id !== src.id), studs = EDU.bld[src.id].students.filter(s => s.status === "ACTIVE");
  const nodes = EDU_SAGA_STEPS.map(s => ({ label:s.code, sub:s.ctx === "est" ? "base établ." : s.ctx === "src" ? "base source" : "base dest.", color:CTXCOL[s.ctx], shape:"db" }));
  const debt = s => s.invoices.reduce((a, i) => a + i.total - i.paid, 0);
  const panel = "<div class='edu-card'><h3>Transférer un élève entre bâtiments</h3><div class='edu-row'><div><label>Source</label><select id='sgSrc'>" + blds.map(b => "<option value='" + b.id + "'" + (b.id === src.id ? " selected" : "") + ">" + b.code + " — " + eE(b.name) + "</option>").join("") + "</select></div><div><label>Destination</label><select id='sgDst'>" + blds.filter(b => b.id !== src.id).map(b => "<option value='" + b.id + "'" + (b.id === dst.id ? " selected" : "") + ">" + b.code + " — " + eE(b.name) + "</option>").join("") + "</select></div></div>" +
    "<label>Élève</label><select id='sgSt'>" + studs.slice(0, 40).map(s => "<option value='" + s.id + "'>" + eE(s.last_name + " " + s.first_name) + " · " + s.matricule + (debt(s) ? " · dû " + eNum(debt(s)) : " · soldé") + (s.documents.acte_naissance ? "" : " · pièce manquante") + "</option>").join("") + "</select>" +
    "<label>Simuler une panne après l'étape</label><select id='sgFail'><option value='0'>aucune</option>" + EDU_SAGA_STEPS.map((s, i) => "<option value='" + (i + 1) + "'" + (i === 4 ? " selected" : "") + ">" + (i + 1) + " · " + s.code + (i === 4 ? " (acquittement perdu après import)" : "") + "</option>").join("") + "</select>" +
    "<label><input type='checkbox' id='sgDup' checked>Livraison dupliquée de l'événement d'import</label><div style='display:flex;gap:8px;margin-top:10px;flex-wrap:wrap'><button class='edu-btn pri' id='sgGo'>Lancer la Saga</button><button class='edu-btn warn' id='sgResume' disabled>Reprendre</button><button class='edu-btn bad' id='sgComp' disabled>Compenser</button></div><div id='sgMsg'></div></div>" +
    "<div class='edu-card'><h3>Étapes · une seule base par transaction</h3><div id='sgSteps'><p class='edu-note'>Choisissez un élève <i>soldé</i> pour un transfert réussi ; un élève avec solde dû est rejeté à l'étape 2.</p></div></div>" +
    "<div class='edu-card'><h3>Journal de la Saga</h3><div class='edu-scroll' id='sgLog'></div></div>";
  eduStage(body, [["établissement", CTXCOL.est], ["base source", CTXCOL.src], ["base destination", CTXCOL.dst], ["échec", "#ff4d6d"], ["compensée", "#d96bff"]], "chaque étape cible UNE base ; pas de transaction distribuée", panel, cv => scenePipeline(cv, nodes));
  let tr = null; const q = id => document.getElementById(id);
  const draw = t => { if(!eduLive(tok)) return; tr = t; q("sgSteps").innerHTML = "<ul class='edu-steps'>" + t.steps.map(s => "<li class='" + s.status + "'><span class='n'>" + s.no + "</span><span>" + eE(s.label) + "</span><span class='c'>" + (s.ctx === "est" ? "établ." : s.ctx === "src" ? "source" : "dest.") + " · " + s.status + "</span></li>").join("") + "</ul>";
    q("sgLog").innerHTML = "<table class='edu-tbl'>" + t.log.slice().reverse().map(l => "<tr><td>" + l.step + "</td><td>" + eE(l.db) + "</td><td>" + eE(l.msg) + "</td></tr>").join("") + "</table>";
    const fail = t.status === "FAILED_RETRYABLE"; q("sgResume").disabled = !fail; q("sgComp").disabled = !fail; q("sgGo").disabled = t.running;
    q("sgMsg").innerHTML = t.error ? "<div class='edu-msg ko'>" + eE(t.error) + (fail ? "<br>Choisir : reprendre (idempotent) ou compenser." : "") + "</div>" : t.status === "COMPLETED" ? "<div class='edu-msg ok'>Transfert terminé. Inscriptions actives en destination : " + EDU.bld[t.target_building_id].students.filter(s => s.student_ref_id === t.student_ref_id && s.status === "ACTIVE").length + " (jamais de doublon). Historique source conservé.</div>" : t.status === "COMPENSATED" ? "<div class='edu-msg ok'>Compensation effectuée : état initial restauré, trace conservée.</div>" : "";
    if(eduScene && eduScene.update) eduScene.update(t.steps.map(s => s.status), Math.max(0, t.steps.findIndex(s => s.status === "RUNNING" || s.status === "FAILED" || s.status === "REJECTED") < 0 ? t.steps.filter(s => s.status === "DONE").length - 1 : t.steps.findIndex(s => s.status === "RUNNING" || s.status === "FAILED" || s.status === "REJECTED"))); };
  ["sgSrc", "sgDst"].forEach(id => q(id).onchange = () => { eduSub.txEst = est.id; eduSub.txSrc = q("sgSrc").value; eduSub.txDst = id === "sgDst" ? q("sgDst").value : null; renderEdu("transactions"); });
  q("sgGo").onclick = async () => { try{ const t = eduNewTransfer(q("sgSt").value, q("sgSrc").value, q("sgDst").value); await eduRunTransfer(t, { failAt:+q("sgFail").value, duplicate:q("sgDup").checked, onStep:draw }); const o = eduPublishPending({ duplicate:q("sgDup").checked }); if(eduLive(tok) && o.duplicates) q("sgMsg").insertAdjacentHTML("beforeend", "<div class='edu-msg ok'>Inbox : " + o.duplicates + " livraison(s) dupliquée(s) ignorée(s) (déduplication par event_id).</div>"); }catch(e){ q("sgMsg").innerHTML = "<div class='edu-msg ko'>" + eE(e.message) + "</div>"; } };
  q("sgResume").onclick = async () => { await eduRunTransfer(tr, { onStep:draw }); eduPublishPending({ duplicate:true }); };
  q("sgComp").onclick = () => { eduCompensate(tr); draw(tr); eduPublishPending(); };
}
function eduTxEvents(body, tok){
  const all = [...Object.entries(EDU.est).map(([id, c]) => c.outbox.map(e => ({ ...e, ctx:"établ." }))), ...Object.entries(EDU.bld).map(([id, c]) => c.outbox.map(e => ({ ...e, ctx:"bât. " + ((EDU.cp.buildings.find(b => b.id === id) || {}).code || "") })))].flat().sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const inb = Object.values(EDU.est).flatMap(c => c.inbox).sort((a, b) => b.received_at.localeCompare(a.received_at)), pend = all.filter(e => !e.published_at).length;
  const nodes = [{ label:"OUTBOX", sub:"même transaction", color:"#33ff9a", shape:"db" }, { label:"WORKER", sub:"publie + marque", color:"#ff8a3d" }, { label:"TRANSPORT", sub:"Redis / file", color:"#22e6ff" }, { label:"INBOX", sub:"dédup. event_id", color:"#8b5cff", shape:"db" }];
  const panel = "<div class='edu-card'><h3>Événements</h3><div class='edu-kpis'><div class='edu-kpi'><b>" + all.length + "</b><span>outbox</span></div><div class='edu-kpi'><b class='" + (pend ? "edu-warn" : "") + "'>" + pend + "</b><span>en attente</span></div><div class='edu-kpi'><b>" + inb.length + "</b><span>inbox</span></div></div>" +
    "<label><input type='checkbox' id='evDup' checked>Livraison « au moins une fois » (doublons)</label><button class='edu-btn pri' id='evPub' style='margin-top:8px'>Exécuter le worker de publication</button><div id='evMsg'></div><p class='edu-note'>L'événement est écrit dans l'outbox <i>dans la transaction locale</i> ; un worker le publie, les consommateurs dédupliquent via l'inbox. Données personnelles minimisées (identifiants seulement). Lancez un transfert pour en produire.</p></div>" +
    "<div class='edu-card'><h3>outbox_events</h3><div class='edu-scroll'><table class='edu-tbl'><tr><th>type</th><th>source</th><th>v</th><th>corrélation</th><th>publié</th><th>essais</th></tr>" + all.slice(0, 30).map(e => "<tr><td>" + e.event_type + "<br><span class='edu-note'>" + e.event_id.slice(0, 8) + "</span></td><td>" + e.ctx + "</td><td>" + e.schema_version + "</td><td>" + (e.correlation_id || "—").toString().slice(0, 8) + "</td><td class='" + (e.published_at ? "edu-ok" : "edu-warn") + "'>" + (e.published_at ? "oui" : "non") + "</td><td>" + e.attempts + "</td></tr>").join("") + "</table></div></div>" +
    "<div class='edu-card'><h3>inbox_events</h3><div class='edu-scroll'><table class='edu-tbl'><tr><th>event_id</th><th>type</th><th>source</th><th>traité</th></tr>" + inb.slice(0, 30).map(e => "<tr><td>" + e.event_id.slice(0, 8) + "</td><td>" + e.event_type + "</td><td>" + e.source + "</td><td>" + eDate(e.processed_at) + "</td></tr>").join("") + "</table></div></div>";
  eduStage(body, [["outbox", "#33ff9a"], ["worker", "#ff8a3d"], ["transport", "#22e6ff"], ["inbox", "#8b5cff"]], "publication fiable + idempotence", panel, cv => scenePipeline(cv, nodes, { zigzag:false, radius:16 }));
  document.getElementById("evPub").onclick = async () => { const ctx = eduScene; if(ctx && ctx.update){ for(let i = 0; i < 4; i++){ ctx.update(["DONE", "DONE", "DONE", "DONE"].map((s, k) => k < i ? "DONE" : k === i ? "RUNNING" : "PENDING"), i); await eduSleep(350); if(!eduLive(tok)) return; } ctx.update(["DONE", "DONE", "DONE", "DONE"], 3); }
    const o = eduPublishPending({ duplicate:document.getElementById("evDup").checked }); document.getElementById("evMsg").innerHTML = "<div class='edu-msg ok'>" + o.published + " publié(s) · " + o.delivered + " livré(s) · " + o.duplicates + " doublon(s) ignoré(s)</div>"; setTimeout(() => eduLive(tok) && renderEdu("transactions"), 1200); };
}
function eduTxReport(body, tok){
  const est = EDU.cp.establishments.find(e => e.id === eduSub.rpEst) || EDU.cp.establishments[0], blds = EDU.cp.buildings.filter(b => b.establishment_id === est.id), type = eduSub.rpType || "ENROLLMENT";
  const last = EDU.est[est.id].reportJobs[0];
  const panel = "<div class='edu-card'><h3>Rapport multi-bâtiments (sans SQL fédéré)</h3><div class='edu-row'><div><label>Établissement</label><select id='rpEst'>" + EDU.cp.establishments.map(e => "<option value='" + e.id + "'" + (e.id === est.id ? " selected" : "") + ">" + eE(e.display_name) + "</option>").join("") + "</select></div><div><label>Indicateur</label><select id='rpType'>" + Object.entries(EDU_REPORTS).map(([k, r]) => "<option value='" + k + "'" + (k === type ? " selected" : "") + ">" + r.label + "</option>").join("") + "</select></div></div>" +
    "<label>Bâtiments du périmètre</label><div>" + blds.map(b => "<label style='display:inline-block;margin-right:10px'><input type='checkbox' class='rpB' value='" + b.id + "' checked>" + b.code + " " + eBadge(b.status) + "</label>").join("") + "</div>" +
    "<label>Concurrence max : <span id='rpCv'>2</span></label><input type='range' id='rpCc' min='1' max='6' value='2'><label><input type='checkbox' id='rpFail'>Simuler un délai dépassé sur un bâtiment</label><button class='edu-btn pri' id='rpGo' style='margin-top:10px'>Générer le rapport (asynchrone)</button><div id='rpMsg'></div></div>" +
    "<div class='edu-card' id='rpRes'><h3>Résultat</h3><p class='edu-note'>Le backend orchestre des lectures autorisées sur chaque base bâtiment, limite la concurrence, agrège, puis enregistre des snapshots dans la base établissement.</p></div>" +
    "<div class='edu-card'><h3>Prévision Julia sur les effectifs agrégés</h3><div class='edu-scroll' style='max-height:170px'><table class='edu-tbl'><tr><th>bât.</th><th>tendance</th><th>+1 an</th><th>+2 ans</th></tr>" + blds.filter(b => b.status === "ACTIVE").map(b => { const r = EduGateway.call("julia", EDU_CALC.julia, { series:EDU.bld[b.id].enrollmentHistory, horizon:2 }, p => ({ ...EduJl.holt(p.series, 2), trend:EduJl.mannKendall(p.series).trend })).res.value; return "<tr><td>" + b.code + "</td><td>" + ({ increasing:"↗ hausse", decreasing:"↘ baisse", none:"→ stable" })[r.trend] + "</td><td>" + Math.round(r.forecast[0]) + "</td><td>" + Math.round(r.forecast[1]) + "</td></tr>"; }).join("") + "</table></div></div>";
  eduStage(body, [["inclus", "#33ff9a"], ["exclu (échec)", "#ff4d6d"]], "barres = valeur par bâtiment", panel, sceneBars);
  const showRes = j => { if(!eduLive(tok)) return; const el = document.getElementById("rpRes"); const fmt = v => type === "COLLECTIONS" ? eNum(v) + " XAF" : type === "ATTENDANCE" ? v + " %" : v;
    el.innerHTML = "<h3>" + EDU_REPORTS[j.report_type].label + " · " + eBadge(j.status === "COMPLETED" ? "ACTIVE" : j.status === "RUNNING" ? "MIGRATING" : j.status === "PARTIAL" ? "DEGRADED" : "FAILED").replace(/>[A-Z]+</, ">" + j.status + "<") + "</h3><p class='edu-note'>Pic de concurrence <b>" + j.peak + "</b> / " + j.max_concurrency + (j.freshness_at ? " · <b>fraîcheur : " + eDate(j.freshness_at) + "</b>" : "") + "</p><p>Bâtiments inclus : <b class='edu-ok'>" + (j.rows.map(r => r.code).join(", ") || "—") + "</b>" + (j.failed.length ? " · exclus : <b class='edu-ko'>" + j.failed.map(f => f.code + " (" + eE(f.reason) + ")").join(", ") + "</b>" : "") + "</p>" +
      (j.status === "RUNNING" ? "" : "<table class='edu-tbl'><tr><th>bât.</th><th>valeur</th><th>schéma</th></tr>" + j.rows.map(r => "<tr><td>" + r.code + "</td><td>" + fmt(r.value) + "</td><td>" + eE(r.schema_version) + "</td></tr>").join("") + (type === "ATTENDANCE" ? "" : "<tr><td><b>TOTAL</b></td><td><b>" + fmt(j.total) + "</b></td><td></td></tr>") + "</table>" + (j.failed.length ? "<p class='edu-note edu-warn'>Rapport partiel : les totaux ne couvrent que les bâtiments inclus.</p>" : ""));
    if(eduScene && eduScene.update) eduScene.update(j.rows, EDU_REPORTS[j.report_type].unit, j.failed); };
  const q = id => document.getElementById(id);
  q("rpEst").onchange = e => { eduSub.rpEst = e.target.value; renderEdu("transactions"); }; q("rpType").onchange = e => { eduSub.rpType = e.target.value; renderEdu("transactions"); };
  q("rpCc").oninput = e => q("rpCv").textContent = e.target.value;
  q("rpGo").onclick = async () => { const ids = [...document.querySelectorAll(".rpB:checked")].map(x => x.value); if(!ids.length){ q("rpMsg").innerHTML = "<div class='edu-msg ko'>Périmètre explicite requis : cochez au moins un bâtiment.</div>"; return; }
    q("rpMsg").innerHTML = ""; q("rpGo").disabled = true; await eduRunReport({ estId:est.id, type, buildingIds:ids, concurrency:+q("rpCc").value, failIds:q("rpFail").checked ? [ids[ids.length - 1]] : [], onTick:showRes }); if(eduLive(tok)) q("rpGo").disabled = false; };
  if(last && last.report_type === type && last.status !== "RUNNING") showRes(last);
}
