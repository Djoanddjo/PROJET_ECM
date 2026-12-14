/* ============================================================================
   EduCloud CM · MIROIR JavaScript des moteurs F# et Julia (démonstration navigateur)
   Un navigateur ne peut pas exécuter .NET ni Julia : ce fichier reproduit, algorithme par algorithme,
   backend/fsharp et backend/julia afin de montrer les contrats (§9.3). En production, c'est le Rust
   (calculation_gateway) qui appelle le service F# et les workers Julia. Ce miroir n'accède à AUCUNE base.
   ============================================================================ */
const EDU_SCHEMA_VERSION = 1;
const EDU_CALC = { academic:"ACAD-1.0.0", financial:"FIN-1.0.0", accounting:"ACC-1.0.0", payroll:"CM-DEMO-1.0.0", julia:"JL-1.0.0" };
const EDU_FORBIDDEN_KEYS = ["connection_string","connectionstring","db_name","database","database_ref","secret_ref","password","tenant_id","dsn","host"];

/* ---------------- F# (règles métier déterministes) ---------------- */
const EduFs = {
  round(x, d){ const f = Math.pow(10, d); return Math.sign(x) * Math.round(Math.abs(x) * f + 1e-9) / f; },   // half away from zero
  subjectAverage(scaleMax, d, marks){
    const v = marks.filter(m => !m.absent && m.score != null && m.max > 0 && m.weight > 0);
    if(!v.length) return null;
    const num = v.reduce((s, m) => s + m.score / m.max * scaleMax * m.weight, 0), den = v.reduce((s, m) => s + m.weight, 0);
    return this.round(num / den, d);
  },
  mention(scaleMax, avg){ const r = avg / scaleMax * 20; return r >= 16 ? "Très bien" : r >= 14 ? "Bien" : r >= 12 ? "Assez bien" : r >= 10 ? "Passable" : "Insuffisant"; },
  bulletin(i){
    const lines = i.subjects.map(s => ({ subject:s.code, coefficient:s.coef, average:this.subjectAverage(i.scaleMax, i.decimals, s.marks) }));
    const g = lines.filter(l => l.average != null), den = g.reduce((s, l) => s + l.coefficient, 0);
    const avg = den ? this.round(g.reduce((s, l) => s + l.average * l.coefficient, 0) / den, i.decimals) : null;
    return { lines, average:avg, mention: avg == null ? "Non classé" : this.mention(i.scaleMax, avg), passed: avg != null && avg >= i.passMark };
  },
  rank(list){ const s = [...list].sort((a, b) => b[1] - a[1]); return s.map(([id, a]) => [id, 1 + s.findIndex(x => x[1] === a)]); },
  schedule(i){
    const each = this.round(i.total / i.installments, i.decimals), out = [];
    for(let n = 1; n <= i.installments; n++){
      const d = new Date(i.firstDue + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + (n - 1) * i.intervalMonths);
      out.push({ no:n, due:d.toISOString().slice(0, 10), amount: n === i.installments ? i.total - each * (i.installments - 1) : each });
    }
    return out;
  },
  accounts:{ customers:"411", revenue:"706", cash:"571", bank:"521", mobileMoney:"585" },
  propose(src, a, method){
    const m = this.accounts;
    if(src === "invoice") return [{account:m.customers, debit:a, credit:0, memo:"Facture élève"}, {account:m.revenue, debit:0, credit:a, memo:"Frais de scolarité"}];
    const t = method === "CASH" ? m.cash : method === "MOBILE_MONEY" ? m.mobileMoney : m.bank;
    return [{account:t, debit:a, credit:0, memo:"Encaissement"}, {account:m.customers, debit:0, credit:a, memo:"Règlement client"}];
  },
  payrollParams:{ pension:0.028, ceiling:750000, cfc:0.01, abatement:0.30,
    brackets:[{upTo:2e6, rate:0.10}, {upTo:3e6, rate:0.15}, {upTo:5e6, rate:0.25}, {upTo:null, rate:0.35}] },
  progressiveTax(br, base){ let lower = 0, rem = base, acc = 0;
    for(const b of br){ const up = b.upTo == null ? Infinity : b.upTo, slice = Math.min(rem, up - lower); if(slice <= 0) break; acc += slice * b.rate; rem -= slice; lower = up; } return acc; },
  payslip(gross, allowances){
    const p = this.payrollParams, pension = this.round(Math.min(gross, p.ceiling) * p.pension, 0), cfc = this.round(gross * p.cfc, 0);
    const base = Math.max(0, (gross - pension) * 12 * (1 - p.abatement)), tax = this.round(this.progressiveTax(p.brackets, base) / 12, 0);
    return { gross, pension, cfc, incomeTax:tax, allowances, net: gross - pension - cfc - tax + allowances };
  }
};

/* ---------------- Julia (analytique, prévision, simulation, optimisation) ---------------- */
const EduJl = {
  rng(seed){ let a = seed >>> 0;                               // mulberry32 — identique à EduCloudStatistics.Rng
    const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = ((t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t) >>> 0; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.randn = () => Math.sqrt(-2 * Math.log(Math.max(f(), 1e-12))) * Math.cos(2 * Math.PI * f()); return f; },
  mean:a => a.reduce((s, x) => s + x, 0) / a.length,
  std(a){ const m = this.mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); },
  holt(y, h, alpha = 0.5, beta = 0.3){
    let level = y[0], trend = y[1] - y[0]; const resid = [];
    for(let t = 1; t < y.length; t++){ resid.push(y[t] - (level + trend)); const nl = alpha * y[t] + (1 - alpha) * (level + trend); trend = beta * (nl - level) + (1 - beta) * trend; level = nl; }
    const s = this.std(resid), f = [], lo = [], hi = [];
    for(let k = 1; k <= h; k++){ const p = level + k * trend; f.push(p); lo.push(p - 1.96 * s * Math.sqrt(k)); hi.push(p + 1.96 * s * Math.sqrt(k)); }
    return { forecast:f, lower:lo, upper:hi, sigma:s };
  },
  mannKendall(y){ let s = 0; const n = y.length; for(let i = 0; i < n - 1; i++) for(let j = i + 1; j < n; j++) s += Math.sign(y[j] - y[i]);
    const v = n * (n - 1) * (2 * n + 5) / 18, z = s > 0 ? (s - 1) / Math.sqrt(v) : s < 0 ? (s + 1) / Math.sqrt(v) : 0;
    return { S:s, z, trend: z > 1.96 ? "increasing" : z < -1.96 ? "decreasing" : "none" }; },
  monteCarlo(o){ const r = this.rng(o.seed), res = [];
    for(let i = 0; i < o.runs; i++){ const n = o.students * (1 + o.growthSd * r.randn()), c = Math.min(1, Math.max(0, o.collMean + o.collSd * r.randn())); res.push(n * o.fee * c - o.expenses); }
    res.sort((a, b) => a - b); const q = p => res[Math.min(res.length, Math.max(1, Math.ceil(p * res.length))) - 1];
    return { mean:this.mean(res), p05:q(0.05), p50:q(0.5), p95:q(0.95), probDeficit: res.filter(x => x < 0).length / res.length, runs:o.runs, seed:o.seed, hist:this.hist(res, 16) }; },
  hist(a, bins){ const lo = a[0], hi = a[a.length - 1], w = (hi - lo) / bins || 1, h = new Array(bins).fill(0); a.forEach(x => h[Math.min(bins - 1, Math.floor((x - lo) / w))]++); return { lo, hi, counts:h }; },
  hungarian(c){ const n = c.length, u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0), p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0);
    for(let i = 1; i <= n; i++){ p[0] = i; let j0 = 0; const minv = new Array(n + 1).fill(Infinity), used = new Array(n + 1).fill(false);
      do{ used[j0] = true; const i0 = p[j0]; let delta = Infinity, j1 = 0;
        for(let j = 1; j <= n; j++) if(!used[j]){ const cur = c[i0 - 1][j - 1] - u[i0] - v[j]; if(cur < minv[j]){ minv[j] = cur; way[j] = j0; } if(minv[j] < delta){ delta = minv[j]; j1 = j; } }
        for(let j = 0; j <= n; j++) if(used[j]){ u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
        j0 = j1; }while(p[j0] !== 0);
      do{ const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; }while(j0); }
    const a = new Array(n); for(let j = 1; j <= n; j++) a[p[j] - 1] = j - 1;
    return { assignment:a, totalCost: a.reduce((s, j, i) => s + c[i][j], 0) }; },
  lpt(hours, k){ const load = new Array(k).fill(0), owner = new Array(hours.length);
    hours.map((h, i) => [h, i]).sort((a, b) => b[0] - a[0]).forEach(([h, i]) => { const r = load.indexOf(Math.min(...load)); load[r] += h; owner[i] = r; });
    return { owner, load, makespan: Math.max(...load) }; },
  collection(due, rates){ const e = due.map((d, i) => d * rates[i]); const td = due.reduce((s, x) => s + x, 0), te = e.reduce((s, x) => s + x, 0); return { expected:e, totalDue:td, totalExpected:te, collectionRate: te / td }; }
};

/* ---------------- Passerelle de calcul (calculation_gateway) : contrats versionnés ---------------- */
const EduGateway = {
  breaker:{ failures:0, openUntil:0 }, log:[],
  scanKeys(o, out = []){ if(o && typeof o === "object") for(const k in o){ if(EDU_FORBIDDEN_KEYS.includes(k.toLowerCase())) out.push(k); this.scanKeys(o[k], out); } return out; },
  envelope(payload, ruleVersion){ return { correlationId: eduUuid(), schemaVersion:EDU_SCHEMA_VERSION, idempotencyKey:"calc-" + eduUuid().slice(0, 8), timeoutMs:5000, ruleVersion, payload }; },
  /** engine: "fsharp" | "julia" ; fn reçoit le payload et retourne la valeur ; warnings optionnels */
  call(engine, ruleVersion, payload, fn, warnings = []){
    const env = this.envelope(payload, ruleVersion), t0 = performance.now(), res = { correlationId:env.correlationId, calcVersion:ruleVersion, value:null, warnings:[], errors:[], engine };
    if(Date.now() < this.breaker.openUntil){ res.errors.push({code:"CIRCUIT_OPEN", message:"Disjoncteur ouvert : moteur indisponible, nouvel essai dans quelques secondes"}); return { env, res }; }
    const bad = this.scanKeys(payload);
    if(bad.length){ res.errors = bad.map(k => ({code:"FORBIDDEN_KEY", message:"Clé interdite dans le contrat : " + k + " (jamais de secret/base/tenant vers F# ou Julia)", field:k})); this.log.unshift({t:Date.now(), engine, ok:false}); return { env, res }; }
    try{ res.value = fn(payload); res.warnings = warnings; this.breaker.failures = 0; }
    catch(e){ res.errors.push({code:"CALC_ERROR", message:e.message}); if(++this.breaker.failures >= 3){ this.breaker.openUntil = Date.now() + 5000; this.breaker.failures = 0; } }
    res.durationMs = +(performance.now() - t0).toFixed(2); this.log.unshift({t:Date.now(), engine, ok: !res.errors.length});
    return { env, res };
  }
};
function eduUuid(){ if(window.crypto && crypto.randomUUID) return crypto.randomUUID(); return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); }
