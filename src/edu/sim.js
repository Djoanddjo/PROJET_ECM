/* ============================================================================
   EduCloud CM · Simulation locale des trois niveaux de bases (maquette sans serveur)
   Control Plane (cp) · une base par établissement (est) · une base par bâtiment (bld)
   Chaque « base » est un objet séparé : AUCUNE opération ne lit ni n'écrit deux bases à la fois
   (ADR-011) ; les flux inter-bases passent par Saga + outbox/inbox + clés d'idempotence.
   Persistance : localStorage (clé educloud_sim_v1).
   ============================================================================ */
const EDU_KEY = "educloud_sim_v1";
const EDU_STATES = ["PENDING","PROVISIONING","ACTIVE","DEGRADED","SUSPENDED","MIGRATING","RESTORING","ARCHIVED","FAILED"];
const EDU_STATE_COLOR = { PENDING:"#8aa0c8", PROVISIONING:"#22e6ff", ACTIVE:"#33ff9a", DEGRADED:"#ffb340", SUSPENDED:"#ff8a3d", MIGRATING:"#8b5cff", RESTORING:"#d96bff", ARCHIVED:"#5b6478", FAILED:"#ff4d6d" };
/* même graphe que database/control-plane/migrations/002 : valeur = justification obligatoire */
const EDU_TRANSITIONS = {
  PENDING:{PROVISIONING:0, ARCHIVED:1}, PROVISIONING:{ACTIVE:0, FAILED:0},
  ACTIVE:{DEGRADED:0, SUSPENDED:1, MIGRATING:0, RESTORING:1, ARCHIVED:1}, DEGRADED:{ACTIVE:0, SUSPENDED:1, RESTORING:1},
  SUSPENDED:{ACTIVE:1, RESTORING:1, ARCHIVED:1}, MIGRATING:{ACTIVE:0, FAILED:0, RESTORING:1},
  RESTORING:{ACTIVE:0, FAILED:0}, FAILED:{PROVISIONING:0, RESTORING:1, ARCHIVED:1}, ARCHIVED:{}
};
const EDU_STEPS = {
  CREATE_ESTABLISHMENT:[["REGISTER_PENDING","Enregistrement établissement dans le Control Plane (PENDING)"],["ALLOCATE_DB","Allocation de la base établissement + compte de service"],["APPLY_MIGRATIONS","Migrations et seeds établissement"],["REGISTER_DB_SECRET","Référence de base + secret dans le coffre"],["CREATE_ADMIN","Administrateur d'établissement + affectations"],["HEALTH_AND_ACTIVATE","Contrôles de santé puis activation"]],
  CREATE_BUILDING:[["CHECK_SCOPE","Rôle, périmètre et quota d'abonnement"],["REGISTER_PENDING","Bâtiment dans le Control Plane (PENDING)"],["CREATE_DB_FROM_TEMPLATE","Base bâtiment depuis building-template"],["APPLY_MIGRATIONS","Migrations et données de référence"],["REGISTER_DB_SECRET","database_ref / secret_ref dans le registre"],["CREATE_ADMIN","Administrateur de bâtiment + périmètre"],["TEST_CONNECTION","Test connexion, permissions, sauvegarde, santé"],["ACTIVATE","Activation du bâtiment"]]
};
const EDU_CHAINS = {   // trois chaînes indépendantes (§12.3) ; les entrées marquées demo ne sont pas livrées en SQL
  "control-plane":[{v:"cp-001",d:"Registre SaaS"},{v:"cp-002",d:"Cycle de vie, provisionnement, migrations"}],
  "establishment":[{v:"est-001",d:"Base établissement"}],
  "building-template":[{v:"bld-001",d:"Base bâtiment (template)"},{v:"bld-002",d:"[démo] Index complémentaires sur élèves/notes",demo:true},{v:"bld-003",d:"[démo] Suppression de colonnes obsolètes",demo:true,destructive:true}]
};
const EDU_PLANS = { STARTER:{max:2,label:"Starter"}, STANDARD:{max:5,label:"Standard"}, NETWORK:{max:50,label:"Réseau"} };
const eduSleep = ms => new Promise(r => setTimeout(r, ms));
let EDU = null;
const EDU_FAST = { v:false };   // tests : supprime les délais d'animation

function eduLatest(chain){ return EDU_CHAINS[chain].slice(-1)[0].v; }
function eduNowIso(){ return new Date().toISOString(); }
function eduSlug(s){ return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

/* ---------- graines de démonstration ---------- */
function eduSeed(estName){
  const S = { v:1, cp:{ establishments:[], buildings:[], registry:[], jobs:[], lifecycle:[], audit:[], subscriptions:[], admins:[], runs:[] }, est:{}, bld:{} };
  EDU = S;
  const e1 = eduNewEstablishment(estName || "Établissement Démo", "STANDARD", "ACTIVE");
  ["A1:Bâtiment principal", "A2:Annexe Nord", "A3:Site Sud"].forEach((s, i) => eduNewBuilding(e1, s.split(":")[0], s.split(":")[1], "ACTIVE", 30 + i * 7));
  const e2 = eduNewEstablishment("Institut Horizon", "STARTER", "ACTIVE");
  ["B1:Campus central", "B2:Campus Est"].forEach((s, i) => eduNewBuilding(e2, s.split(":")[0], s.split(":")[1], "ACTIVE", 24 + i * 9));
  eduSave(); return S;
}
function eduRegistryRow(ownerType, ownerId, name, version, status){
  const r = { id:eduUuid(), owner_type:ownerType, owner_id:ownerId, engine:"postgresql", host_ref:"pg-cluster-" + (1 + EDU.cp.registry.length % 2), db_name_ref:name, secret_ref:"vault://educloud/" + ownerType + "/" + name, schema_version:version, status, migrations:[] };
  EDU.cp.registry.push(r); return r;
}
function eduNewEstablishment(name, plan, status){
  const e = { id:eduUuid(), display_name:name, legal_name:name, slug:eduSlug(name), status:"PENDING", country_code:"CM", timezone:"Africa/Douala", database_ref:null, created_at:eduNowIso() };
  EDU.cp.establishments.push(e);
  EDU.cp.subscriptions.push({ establishment_id:e.id, plan, status:"ACTIVE" });
  EDU.est[e.id] = { transfers:[], transferEvents:[], snapshots:[], reportJobs:[], outbox:[], inbox:[], studentRefs:{}, buildingsCatalog:[] };
  if(status === "ACTIVE"){
    const r = eduRegistryRow("establishment", e.id, "est_" + e.slug.replace(/-/g, "_"), eduLatest("establishment"), "ACTIVE");
    e.database_ref = r.id; e.status = "ACTIVE";
  }
  return e;
}
const EDU_FIRST = ["Aminatou","Brice","Carine","Didier","Estelle","Fabrice","Grâce","Hervé","Irène","Jules","Karelle","Landry","Mireille","Nadège","Olivier","Pascal","Rosalie","Serge"];
const EDU_LAST = ["Mbarga","Nkoulou","Tchoumi","Fotso","Essomba","Ngono","Kamga","Mvondo","Abena","Biya","Tagne","Onana","Ndzana","Atangana"];
function eduNewBuilding(est, code, name, status, studentCount){
  const b = { id:eduUuid(), establishment_id:est.id, code, name, address:"", status:"PENDING", database_ref:null, created_at:eduNowIso() };
  EDU.cp.buildings.push(b);
  EDU.est[est.id].buildingsCatalog.push({ building_id:b.id, code, name, status:"PENDING" });
  const history = []; const base = studentCount || 20;
  for(let y = 0; y < 5; y++) history.push(Math.round(base * (0.72 + y * 0.07) * (1 + ((y * 7 + code.charCodeAt(1)) % 5 - 2) / 60) * 3));
  EDU.bld[b.id] = { students:[], outbox:[], inbox:[], enrollmentHistory:history, attendanceRate:0.9 + (code.charCodeAt(1) % 5) / 100, schemaVersion:null };
  if(status === "ACTIVE"){
    const r = eduRegistryRow("building", b.id, "bld_" + est.slug.replace(/-/g, "_") + "_" + code.toLowerCase(), eduLatest("building-template"), "ACTIVE");
    b.database_ref = r.id; b.status = "ACTIVE"; EDU.bld[b.id].schemaVersion = r.schema_version;
    EDU.est[est.id].buildingsCatalog.find(x => x.building_id === b.id).status = "ACTIVE";
    for(let i = 0; i < (studentCount || 0); i++) eduAddStudent(b, est, i);
  }
  return b;
}
function eduAddStudent(b, est, i){
  const personId = eduUuid(), sref = eduUuid(), k = (i * 7 + b.code.charCodeAt(1) * 3);
  const total = 150000, paid = k % 4 === 0 ? total : k % 4 === 1 ? 90000 : k % 4 === 2 ? 150000 : 60000;
  const st = { id:eduUuid(), person_ref_id:personId, student_ref_id:sref, matricule:b.code + "-" + String(1000 + i), last_name:EDU_LAST[k % EDU_LAST.length], first_name:EDU_FIRST[(k * 3) % EDU_FIRST.length], status:"ACTIVE",
    medical_notes:"(données médicales locales : non exportées)", enrollments:[{ id:eduUuid(), status:"ENROLLED", idempotency_key:null, class:"6e" + String.fromCharCode(65 + i % 3) }],
    invoices:[{ no:"F-" + b.code + "-" + (1000 + i), total, paid }], documents:{ acte_naissance:k % 9 !== 0, bulletin:true } };
  EDU.bld[b.id].students.push(st);
  EDU.est[est.id].studentRefs[sref] = { id:sref, person_id:personId, global_matricule:"G-" + sref.slice(0, 8).toUpperCase(), home_building_id:b.id, status:"ACTIVE" };
  return st;
}

/* ---------- persistance ---------- */
function eduLoad(estName){
  if(EDU) return EDU;
  try{ const raw = localStorage.getItem(EDU_KEY); if(raw){ EDU = JSON.parse(raw); return EDU; } }catch(e){}
  return eduSeed(estName);
}
function eduSave(){ try{ localStorage.setItem(EDU_KEY, JSON.stringify(EDU)); }catch(e){} }
function eduReset(estName){ EDU = null; try{ localStorage.removeItem(EDU_KEY); }catch(e){} return eduSeed(estName); }

/* ---------- journal ---------- */
function eduAudit(action, targetType, targetId, result, details){
  EDU.cp.audit.unshift({ id:EDU.cp.audit.length + 1, t:eduNowIso(), actor:"admin@demo", action, target_type:targetType, target_id:targetId, result:result || "SUCCESS", details:details || {} });
  EDU.cp.audit.length = Math.min(EDU.cp.audit.length, 200);
}

/* ---------- 12.4 cycle de vie : transitions explicites et journalisées ---------- */
function eduEntity(type, id){ return (type === "establishment" ? EDU.cp.establishments : type === "building" ? EDU.cp.buildings : EDU.cp.registry).find(x => x.id === id); }
function eduTransition(type, id, to, reason){
  const ent = eduEntity(type, id); if(!ent) throw new Error("Entité introuvable");
  const need = (EDU_TRANSITIONS[ent.status] || {})[to];
  if(need === undefined) throw new Error("Transition interdite " + type + " : " + ent.status + " → " + to);
  if(need && !(reason || "").trim()) throw new Error("Justification obligatoire pour " + ent.status + " → " + to);
  if(to === "ACTIVE" && type !== "database"){
    const reg = EDU.cp.registry.find(r => r.id === ent.database_ref);
    if(!reg || reg.status !== "ACTIVE" || !reg.schema_version) throw new Error("Activation refusée : base absente, non ACTIVE ou non versionnée");
    if(type === "building"){ const par = eduEntity("establishment", ent.establishment_id); if(par.status !== "ACTIVE") throw new Error("Activation refusée : établissement parent " + par.status); }
  }
  EDU.cp.lifecycle.unshift({ t:eduNowIso(), entity_type:type, entity_id:id, label:ent.display_name || ent.name || ent.db_name_ref, from:ent.status, to, reason:reason || "" });
  EDU.cp.lifecycle.length = Math.min(EDU.cp.lifecycle.length, 300);
  ent.status = to;
  if(type === "building"){ const c = EDU.est[ent.establishment_id].buildingsCatalog.find(x => x.building_id === id); if(c) c.status = to; }
  eduAudit("lifecycle." + to, type, id, "SUCCESS", { reason }); eduSave();
}

/* ---------- 12.1 / 12.2 provisionnement avec reprise idempotente ---------- */
function eduQuotaLeft(estId){
  const sub = EDU.cp.subscriptions.find(s => s.establishment_id === estId), used = EDU.cp.buildings.filter(b => b.establishment_id === estId && b.status !== "ARCHIVED").length;
  return EDU_PLANS[sub.plan].max - used;
}
function eduStartJob(type, params){
  const idem = type + ":" + (params.idem || params.name);
  let job = EDU.cp.jobs.find(j => j.idempotency_key === idem);
  if(job) return job;                                       // rejeu : même travail, aucun doublon
  job = { id:eduUuid(), job_type:type, idempotency_key:idem, correlation_id:eduUuid(), status:"QUEUED", attempts:0, max_attempts:3, last_error:null, params,
    steps:EDU_STEPS[type].map((s, i) => ({ no:i + 1, code:s[0], label:s[1], status:"PENDING", attempts:0 })), target_id:null, created_at:eduNowIso() };
  EDU.cp.jobs.unshift(job); eduSave(); return job;
}
function eduStepEffect(job, step){
  const p = job.params, isB = job.job_type === "CREATE_BUILDING";
  const est = isB ? eduEntity("establishment", p.establishmentId) : (job.target_id ? eduEntity("establishment", job.target_id) : null);
  const bld = isB && job.target_id ? eduEntity("building", job.target_id) : null;
  const ent = isB ? bld : est, slug = est ? est.slug.replace(/-/g, "_") : eduSlug(p.name).replace(/-/g, "_");
  switch(step.code){
    case "CHECK_SCOPE": { const e = eduEntity("establishment", p.establishmentId);
      if(!e || e.status !== "ACTIVE") throw new Error("Établissement non ACTIVE : création de bâtiment refusée");
      if(eduQuotaLeft(e.id) <= 0) throw new Error("Quota de bâtiments de l'abonnement atteint"); break; }
    case "REGISTER_PENDING": {
      if(job.target_id) break;                              // idempotent : déjà créé
      if(isB){ const e = eduEntity("establishment", p.establishmentId); const b = eduNewBuilding(e, p.code, p.name, "PENDING", 0); job.target_id = b.id; }
      else { const e = eduNewEstablishment(p.name, p.plan, "PENDING"); job.target_id = e.id; } break; }
    case "ALLOCATE_DB": case "CREATE_DB_FROM_TEMPLATE": {
      if(EDU.cp.registry.some(r => r.owner_id === job.target_id && !["ARCHIVED", "FAILED"].includes(r.status))) break;
      const owner = isB ? "building" : "establishment", name = isB ? "bld_" + slug + "_" + p.code.toLowerCase() : "est_" + slug;
      eduRegistryRow(owner, job.target_id, name, null, "PENDING"); break; }
    case "APPLY_MIGRATIONS": { const r = EDU.cp.registry.find(x => x.owner_id === job.target_id && !["ARCHIVED", "FAILED"].includes(x.status));
      if(r.status === "PENDING") eduTransition("database", r.id, "PROVISIONING");
      r.schema_version = eduLatest(isB ? "building-template" : "establishment"); r.migrations = EDU_CHAINS[isB ? "building-template" : "establishment"].filter(m => !m.demo).map(m => m.v); break; }
    case "REGISTER_DB_SECRET": { const r = EDU.cp.registry.find(x => x.owner_id === job.target_id && !["ARCHIVED", "FAILED"].includes(x.status)); ent.database_ref = r.id; break; }
    case "CREATE_ADMIN": { if(!EDU.cp.admins.some(a => a.target_id === job.target_id)) EDU.cp.admins.push({ target_id:job.target_id, scope:isB ? "BUILDING_ADMIN" : "ESTABLISHMENT_ADMIN", email:"admin." + (isB ? p.code.toLowerCase() : slug) + "@demo.cm" }); break; }
    case "TEST_CONNECTION": case "HEALTH_AND_ACTIVATE": case "ACTIVATE": {
      if(ent.status === "PENDING") eduTransition(isB ? "building" : "establishment", ent.id, "PROVISIONING");
      const r = EDU.cp.registry.find(x => x.id === ent.database_ref);
      if(step.code === "TEST_CONNECTION") break;
      if(r.status === "PROVISIONING") eduTransition("database", r.id, "ACTIVE");
      eduTransition(isB ? "building" : "establishment", ent.id, "ACTIVE");
      if(isB){ const bb = EDU.bld[ent.id]; bb.schemaVersion = r.schema_version; } break; }
  }
  if(step.code === "ALLOCATE_DB" || step.code === "CREATE_DB_FROM_TEMPLATE"){ if(ent && ent.status === "PENDING") eduTransition(isB ? "building" : "establishment", ent.id, "PROVISIONING"); }
}
/** Exécute (ou reprend) un travail. opts.failAt = n° d'étape à faire échouer (une seule fois), opts.onStep(job) pour l'animation. */
async function eduRunJob(job, opts){
  opts = opts || {}; job.status = "RUNNING"; job.attempts++; job.last_error = null;
  const ent0 = () => job.target_id ? (job.job_type === "CREATE_BUILDING" ? eduEntity("building", job.target_id) : eduEntity("establishment", job.target_id)) : null;
  if(ent0() && ent0().status === "FAILED") eduTransition(job.job_type === "CREATE_BUILDING" ? "building" : "establishment", job.target_id, "PROVISIONING");
  const dbFailed = job.target_id && EDU.cp.registry.find(r => r.owner_id === job.target_id && r.status === "FAILED");
  if(dbFailed && !EDU.cp.registry.some(r => r.owner_id === job.target_id && r.status !== "FAILED" && r.status !== "ARCHIVED")) eduTransition("database", dbFailed.id, "PROVISIONING");
  for(const step of job.steps){
    if(step.status === "SUCCEEDED") continue;               // reprise : jamais rejoué
    job.current = step.no; step.status = "RUNNING"; step.attempts++; eduSave(); opts.onStep && opts.onStep(job);
    if(!EDU_FAST.v) await eduSleep(opts.delay || 650);
    try{
      if(opts.failAt === step.no && !job.injectedOnce){ job.injectedOnce = true; throw new Error("Panne simulée à l'étape " + step.no + " (" + step.code + ")"); }
      eduStepEffect(job, step); step.status = "SUCCEEDED";
    }catch(err){
      step.status = "FAILED"; step.error = err.message; job.status = "FAILED"; job.last_error = err.message;
      const type = job.job_type === "CREATE_BUILDING" ? "building" : "establishment", e = ent0();
      if(e && e.status === "PROVISIONING") eduTransition(type, e.id, "FAILED");
      const r = job.target_id && EDU.cp.registry.find(x => x.owner_id === job.target_id && x.status === "PROVISIONING");
      if(r) eduTransition("database", r.id, "FAILED");
      eduAudit("provisioning.failed", type, job.target_id, "FAILURE", { step:step.code, error:err.message }); eduSave(); opts.onStep && opts.onStep(job); return job;
    }
    eduSave(); opts.onStep && opts.onStep(job);
  }
  job.status = "SUCCEEDED"; job.finished_at = eduNowIso(); eduAudit("provisioning.succeeded", job.job_type, job.target_id); eduSave(); opts.onStep && opts.onStep(job); return job;
}

/* ---------- 12.3 migrations : déploiement progressif, quota de parallélisme, reprise ---------- */
function eduFleet(chain){
  if(chain === "establishment") return EDU.cp.registry.filter(r => r.owner_type === "establishment" && r.status !== "ARCHIVED");
  if(chain === "building-template") return EDU.cp.registry.filter(r => r.owner_type === "building" && r.status !== "ARCHIVED");
  return [];
}
function eduPlanRun(chain, version, o){
  const cat = EDU_CHAINS[chain].find(m => m.v === version);
  if(cat.destructive && !(o.backupVerified && (o.rollbackPlan || "").trim())) throw new Error("Migration destructive : sauvegarde vérifiée ET plan de restauration obligatoires");
  const run = { id:eduUuid(), chain, target_version:version, status:"PLANNED", max_parallel:o.maxParallel, wave_size:o.waveSize, is_destructive:!!cat.destructive, backup_verified_at:o.backupVerified ? eduNowIso() : null, rollback_plan:o.rollbackPlan || "", peak:0,
    items:eduFleet(chain).filter(r => r.schema_version !== version).map(r => ({ registry_id:r.id, status:"PENDING", attempts:0, error:null })), created_at:eduNowIso() };
  EDU.cp.runs.unshift(run); eduSave(); return run;
}
/** Exécute les éléments PENDING par vagues ; failIds = registres à faire échouer à la première tentative. */
async function eduExecRun(run, o){
  o = o || {}; run.status = "RUNNING"; let active = 0;
  const failSet = new Set(o.failIds || []);
  const one = async it => {
    const reg = eduEntity("database", it.registry_id); it.status = "RUNNING"; it.attempts++; active++; run.peak = Math.max(run.peak, active); o.onTick && o.onTick(run);
    try{
      if(reg.status !== "ACTIVE") throw new Error("Base " + reg.status + " : migration impossible");
      eduTransition("database", reg.id, "MIGRATING"); eduSave(); o.onTick && o.onTick(run);
      if(!EDU_FAST.v) await eduSleep(350 + Math.random() * 450);
      if(failSet.has(reg.id) && it.attempts === 1) throw new Error("Échec simulé : verrou long / contrainte violée");
      reg.schema_version = run.target_version; reg.migrations.push(run.target_version);
      const bb = EDU.bld[reg.owner_id]; if(bb) bb.schemaVersion = run.target_version;
      eduTransition("database", reg.id, "ACTIVE"); it.status = "DONE"; it.error = null;
    }catch(e){
      it.status = "FAILED"; it.error = e.message;
      if(reg.status === "MIGRATING") eduTransition("database", reg.id, "FAILED");   // l'état FAILED isole la base ; les autres continuent
    }finally{ active--; eduSave(); o.onTick && o.onTick(run); }
  };
  const queue = run.items.filter(i => i.status === "PENDING");
  for(let w = 0; w < queue.length; w += run.wave_size){               // vagues = déploiement progressif
    const wave = queue.slice(w, w + run.wave_size), pending = [...wave];
    await Promise.all(Array.from({ length:Math.min(run.max_parallel, pending.length) }, async () => { while(pending.length) await one(pending.shift()); }));
    if(wave.filter(i => i.status === "FAILED").length / wave.length > 0.5){ run.status = "PAUSED"; run.pausedReason = "Plus de 50 % d'échecs dans la vague : déploiement suspendu"; eduSave(); o.onTick && o.onTick(run); return run; }
  }
  run.status = run.items.some(i => i.status === "FAILED") ? "COMPLETED_WITH_ERRORS" : "COMPLETED"; run.finished_at = eduNowIso(); eduSave(); o.onTick && o.onTick(run); return run;
}
/** Récupération d'une base FAILED : restauration (justifiée) puis remise en ligne à son ancienne version. */
function eduRestoreDb(regId){ eduTransition("database", regId, "RESTORING", "Restauration après échec de migration"); eduTransition("database", regId, "ACTIVE"); }
function eduRetryFailed(run){ run.items.filter(i => i.status === "FAILED").forEach(i => { const r = eduEntity("database", i.registry_id); if(r.status === "FAILED") eduRestoreDb(r.id); i.status = "PENDING"; }); run.status = "PLANNED"; eduSave(); }

/* ---------- outbox / inbox (§13.2) ---------- */
function eduCtx(kind, id){ return kind === "est" ? EDU.est[id] : EDU.bld[id]; }
function eduEmit(ctx, estId, bldId, type, payload, corr){
  const ev = { event_id:eduUuid(), event_type:type, schema_version:1, establishment_id:estId, building_id:bldId || null, occurred_at:eduNowIso(), correlation_id:corr || null, payload, published_at:null, attempts:0 };
  ctx.outbox.unshift(ev); return ev;
}
/** Worker : publie les événements en attente ; livre aux consommateurs avec déduplication par inbox. */
function eduPublishPending(opts){
  opts = opts || {}; const out = { published:0, delivered:0, duplicates:0 };
  const ctxs = [ ...Object.entries(EDU.est).map(([id, c]) => ({ c, estId:id, inbox:c.inbox })), ...Object.entries(EDU.bld).map(([id, c]) => ({ c, estId:(EDU.cp.buildings.find(b => b.id === id) || {}).establishment_id, inbox:c.inbox })) ];
  ctxs.forEach(x => x.c.outbox.filter(e => !e.published_at).forEach(ev => {
    ev.attempts++; ev.published_at = eduNowIso(); out.published++;
    const dest = EDU.est[ev.establishment_id]; if(!dest) return;
    const deliveries = opts.duplicate ? 2 : 1;                              // livraison « au moins une fois » : doublon possible
    for(let i = 0; i < deliveries; i++){
      if(dest.inbox.some(x => x.event_id === ev.event_id)){ out.duplicates++; continue; }
      dest.inbox.unshift({ event_id:ev.event_id, event_type:ev.event_type, source:ev.building_id ? "bld:" + ev.building_id.slice(0, 8) : "est", received_at:eduNowIso(), processed_at:eduNowIso() }); out.delivered++;
    }
  }));
  eduSave(); return out;
}

/* ---------- 6.4 transfert d'un élève : Saga ---------- */
const EDU_SAGA_STEPS = [
  { code:"REQUEST", ctx:"est", label:"Demande de transfert (contexte établissement)" },
  { code:"VERIFY",  ctx:"src", label:"Vérification identité, dettes, pièces, statut" },
  { code:"APPROVE", ctx:"est", label:"Validation du workflow + événement signé" },
  { code:"EXPORT",  ctx:"src", label:"Export des données autorisées (minimisation)" },
  { code:"IMPORT",  ctx:"dst", label:"Import idempotent dans la base destination" },
  { code:"SWITCH",  ctx:"est", label:"Références communes + clôture inscription source" },
  { code:"RECONCILE", ctx:"est", label:"Réconciliation des totaux et journaux" }
];
function eduSign(s){ let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return "sim-hmac-" + h.toString(16).padStart(8, "0"); }
function eduNewTransfer(studentId, srcId, dstId){
  const src = eduEntity("building", srcId), dst = eduEntity("building", dstId), estId = src.establishment_id;
  if(srcId === dstId) throw new Error("Bâtiments source et destination identiques");
  if(dst.establishment_id !== estId) throw new Error("Le bâtiment destination n'appartient pas à l'établissement actif");
  const st = EDU.bld[srcId].students.find(s => s.id === studentId); if(!st) throw new Error("Élève introuvable dans la base source");
  const idem = "transfer:" + st.student_ref_id + ":" + srcId + ":" + dstId;
  const E = EDU.est[estId]; let tr = E.transfers.find(t => t.idempotency_key === idem && !["COMPLETED", "REJECTED", "COMPENSATED"].includes(t.status));
  if(tr) return tr;
  if(E.transfers.some(t => t.student_ref_id === st.student_ref_id && !["COMPLETED", "REJECTED", "COMPENSATED", "FAILED"].includes(t.status))) throw new Error("Un transfert est déjà ouvert pour cet élève");
  tr = { id:eduUuid(), student_ref_id:st.student_ref_id, student_id:studentId, source_building_id:srcId, target_building_id:dstId, est_id:estId, status:null, idempotency_key:idem + ":" + eduUuid().slice(0, 4), correlation_id:eduUuid(), steps:EDU_SAGA_STEPS.map((s, i) => ({ no:i + 1, ...s, status:"PENDING" })), log:[], created_at:eduNowIso(), compensated:false };
  tr.idempotency_key = idem;  E.transfers.unshift(tr); return tr;
}
function eduSagaLog(tr, step, msg, db){ tr.log.push({ t:eduNowIso(), step, db, msg }); const E = EDU.est[tr.est_id]; E.transferEvents.unshift({ transfer_id:tr.id, seq:tr.log.length, step, event_type:"transfer." + step.toLowerCase(), signature:step === "APPROVE" ? eduSign(tr.id + tr.student_ref_id) : null }); }
function eduSagaEffect(tr, s, o){
  const E = EDU.est[tr.est_id], S = EDU.bld[tr.source_building_id], D = EDU.bld[tr.target_building_id], st = S.students.find(x => x.id === tr.student_id);
  switch(s.code){
    case "REQUEST": tr.status = "REQUESTED"; eduSagaLog(tr, "REQUEST", "transfer_requests INSERT (clé " + tr.idempotency_key.slice(-12) + ")", "Établissement"); break;
    case "VERIFY": {
      const debt = st.invoices.reduce((a, i) => a + (i.total - i.paid), 0), checks = { dettes:debt, pieces:st.documents.acte_naissance, statut:st.status };
      tr.checks = checks;
      if(debt > 0){ tr.status = "REJECTED"; eduSagaLog(tr, "VERIFY", "REJET : solde dû " + debt.toLocaleString("fr-FR") + " XAF", "Bâtiment source"); const e = new Error("Transfert rejeté : solde impayé de " + debt.toLocaleString("fr-FR") + " XAF"); e.final = true; throw e; }
      if(!checks.pieces){ tr.status = "REJECTED"; eduSagaLog(tr, "VERIFY", "REJET : acte de naissance manquant", "Bâtiment source"); const e = new Error("Transfert rejeté : pièce manquante (acte de naissance)"); e.final = true; throw e; }
      tr.status = "VERIFIED"; eduSagaLog(tr, "VERIFY", "contrôles OK (dettes=0, pièces, statut ACTIVE)", "Bâtiment source"); break; }
    case "APPROVE": tr.status = "APPROVED"; { const ev = eduEmit(E, tr.est_id, null, "transfer.approved", { transfer_id:tr.id, student_ref_id:tr.student_ref_id, from:tr.source_building_id, to:tr.target_building_id }, tr.correlation_id); ev.signature = eduSign(JSON.stringify(ev.payload)); }
      eduSagaLog(tr, "APPROVE", "événement transfer.approved signé + outbox (même transaction)", "Établissement"); break;
    case "EXPORT": tr.status = "EXPORTED"; tr.package = { student_ref_id:st.student_ref_id, person_ref_id:st.person_ref_id, last_name:st.last_name, first_name:st.first_name, matricule:st.matricule, enrollments:st.enrollments.length, invoices_settled:st.invoices.length /* medical_notes volontairement exclu */ };
      eduEmit(S, tr.est_id, tr.source_building_id, "student.transfer.exported", { transfer_id:tr.id, student_ref_id:st.student_ref_id }, tr.correlation_id);
      eduSagaLog(tr, "EXPORT", "paquet exporté : " + Object.keys(tr.package).length + " champs (notes médicales exclues)", "Bâtiment source"); break;
    case "IMPORT": {
      const key = "transfer-import:" + tr.id, already = D.students.find(x => x.enrollments.some(e => e.idempotency_key === key));
      if(already){ eduSagaLog(tr, "IMPORT", "clé d'idempotence déjà vue → aucun doublon créé (UNIQUE enrollments.idempotency_key)", "Bâtiment destination"); }
      else { const p = tr.package; D.students.push({ id:eduUuid(), person_ref_id:p.person_ref_id, student_ref_id:p.student_ref_id, matricule:EDU.cp.buildings.find(b => b.id === tr.target_building_id).code + "-T" + (D.students.length + 1000), last_name:p.last_name, first_name:p.first_name, status:"ACTIVE", medical_notes:"", enrollments:[{ id:eduUuid(), status:"ENROLLED", idempotency_key:key, origin:"TRANSFER_IN", class:"6eA" }], invoices:[], documents:{ acte_naissance:true, bulletin:true } });
        eduSagaLog(tr, "IMPORT", "students + enrollments INSERT (origin=TRANSFER_IN)", "Bâtiment destination"); }
      tr.status = "IMPORTED";
      const ev = eduEmit(D, tr.est_id, tr.target_building_id, "student.transfer.imported", { transfer_id:tr.id, student_ref_id:tr.student_ref_id }, tr.correlation_id); if(o && o.duplicate) tr.dupDelivery = true; break; }
    case "SWITCH": E.studentRefs[tr.student_ref_id].home_building_id = tr.target_building_id; st.status = "TRANSFERRED_OUT"; st.enrollments.forEach(e => { if(e.status === "ENROLLED"){ e.status = "TRANSFERRED_OUT"; e.ended_on = eduNowIso().slice(0, 10); } });
      eduSagaLog(tr, "SWITCH", "global_student_refs.home_building ← destination ; inscription source TRANSFERRED_OUT (historique conservé)", "Établissement + source"); break;
    case "RECONCILE": { const n = D.students.filter(x => x.student_ref_id === tr.student_ref_id && x.status === "ACTIVE").length;
      if(n !== 1) throw new Error("Réconciliation : " + n + " inscriptions actives en destination (attendu 1)");
      tr.status = "COMPLETED"; tr.completed_at = eduNowIso(); eduSagaLog(tr, "RECONCILE", "1 inscription active en destination, 0 en source : cohérent", "Établissement"); break; }
  }
}
/** Exécute/reprend la Saga. o.failAt : panne APRÈS l'effet de l'étape n (avant l'acquittement) — le rejeu prouve l'idempotence. */
async function eduRunTransfer(tr, o){
  o = o || {}; tr.running = true;
  for(const s of tr.steps){
    if(s.status === "DONE") continue;
    s.status = "RUNNING"; o.onStep && o.onStep(tr); if(!EDU_FAST.v) await eduSleep(o.delay || 600);
    try{
      eduSagaEffect(tr, s, o);
      if(o.failAt === s.no && !tr.injectedOnce){ tr.injectedOnce = true; throw new Error("Panne réseau/worker après l'étape " + s.no + " (acquittement perdu)"); }
      s.status = "DONE";
    }catch(e){ s.status = e.final ? "REJECTED" : "FAILED"; tr.error = e.message; tr.running = false; if(e.final) tr.status = "REJECTED"; else tr.status = tr.status === "COMPLETED" ? "COMPLETED" : "FAILED_RETRYABLE"; eduSave(); o.onStep && o.onStep(tr); return tr; }
    eduSave(); o.onStep && o.onStep(tr);
  }
  tr.error = null; tr.running = false; eduSave(); o.onStep && o.onStep(tr); return tr;
}
/** Compensation : annule en ordre inverse sans effacer l'historique ; jamais de double inscription. */
function eduCompensate(tr){
  const E = EDU.est[tr.est_id], S = EDU.bld[tr.source_building_id], D = EDU.bld[tr.target_building_id];
  tr.status = "COMPENSATING";
  const imp = D.students.find(x => x.student_ref_id === tr.student_ref_id && x.enrollments.some(e => e.idempotency_key === "transfer-import:" + tr.id));
  if(imp){ imp.status = "LEFT"; imp.enrollments.forEach(e => { e.status = "WITHDRAWN"; }); eduSagaLog(tr, "COMPENSATE", "destination : inscription importée → WITHDRAWN (trace conservée)", "Bâtiment destination"); }
  const st = S.students.find(x => x.id === tr.student_id);
  if(st && st.status === "TRANSFERRED_OUT"){ st.status = "ACTIVE"; st.enrollments.forEach(e => { if(e.status === "TRANSFERRED_OUT"){ e.status = "ENROLLED"; e.ended_on = null; } }); eduSagaLog(tr, "COMPENSATE", "source : inscription rouverte", "Bâtiment source"); }
  E.studentRefs[tr.student_ref_id].home_building_id = tr.source_building_id;
  eduEmit(E, tr.est_id, null, "transfer.compensated", { transfer_id:tr.id, student_ref_id:tr.student_ref_id }, tr.correlation_id);
  tr.status = "COMPENSATED"; tr.steps.forEach(s => { if(s.status !== "PENDING") s.status = "COMPENSATED"; }); eduSave(); return tr;
}

/* ---------- 13.3 rapports consolidés : lectures orchestrées, jamais de SQL fédéré ---------- */
const EDU_REPORTS = { ENROLLMENT:{ label:"Effectifs inscrits", unit:"élèves", read:b => EDU.bld[b.id].students.filter(s => s.status === "ACTIVE").length },
  COLLECTIONS:{ label:"Encaissements", unit:"XAF", read:b => EDU.bld[b.id].students.reduce((a, s) => a + s.invoices.reduce((x, i) => x + i.paid, 0), 0) },
  ATTENDANCE:{ label:"Taux de présence", unit:"%", read:b => Math.round(EDU.bld[b.id].attendanceRate * 1000) / 10 } };
async function eduRunReport(o){
  const est = EDU.est[o.estId], job = { id:eduUuid(), report_type:o.type, scope:o.buildingIds.slice(), status:"RUNNING", max_concurrency:o.concurrency, included:[], failed:[], rows:[], peak:0, correlation_id:eduUuid(), created_at:eduNowIso() };
  est.reportJobs.unshift(job); const pending = o.buildingIds.slice(); let active = 0;
  const worker = async () => { while(pending.length){
    const id = pending.shift(), b = EDU.cp.buildings.find(x => x.id === id); active++; job.peak = Math.max(job.peak, active); o.onTick && o.onTick(job);
    if(!EDU_FAST.v) await eduSleep(300 + Math.random() * 500);
    const reg = EDU.cp.registry.find(r => r.id === b.database_ref);
    if(b.status !== "ACTIVE" || !reg || reg.status !== "ACTIVE") job.failed.push({ building_id:id, code:b.code, reason:"base " + (reg ? reg.status : "absente") + " / bâtiment " + b.status });
    else if((o.failIds || []).includes(id)) job.failed.push({ building_id:id, code:b.code, reason:"délai dépassé (timeout 5 s)" });
    else { const v = EDU_REPORTS[o.type].read(b); job.included.push(id); job.rows.push({ building_id:id, code:b.code, name:b.name, value:v, computed_at:eduNowIso(), schema_version:EDU.bld[id].schemaVersion }); est.snapshots.unshift({ building_id:id, kpi_code:o.type, period:new Date().getFullYear() + "", value:v, computed_at:eduNowIso(), report_job_id:job.id }); }
    active--; o.onTick && o.onTick(job); } };
  await Promise.all(Array.from({ length:Math.min(o.concurrency, pending.length) }, worker));
  job.status = job.failed.length === 0 ? "COMPLETED" : job.included.length ? "PARTIAL" : "FAILED"; job.finished_at = eduNowIso(); job.freshness_at = job.rows.length ? job.rows.map(r => r.computed_at).sort()[0] : null;
  job.total = job.rows.reduce((a, r) => a + r.value, 0); eduSave(); o.onTick && o.onTick(job); return job;
}
