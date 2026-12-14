/* ============================================================================
   EduCloud CM · Scènes 3D Babylon.js (design futuriste : néons, verre, grille holographique)
   Chaque fonction scene*() retourne un objet {update(...)} ; EduScene.dispose() libère le moteur.
   ============================================================================ */
const EduScene = {
  cur:null,
  dispose(){ if(this.cur){ try{ window.removeEventListener("resize", this.cur.onResize); this.cur.engine.stopRenderLoop(); this.cur.scene.dispose(); this.cur.engine.dispose(); }catch(e){} this.cur = null; } },
  available(){ return typeof BABYLON !== "undefined" && BABYLON.Engine && BABYLON.Engine.isSupported(); },
  col(h, a){ const c = BABYLON.Color3.FromHexString(h); return a == null ? c : new BABYLON.Color4(c.r, c.g, c.b, a); },
  glow(scene, hex, alpha){ const m = new BABYLON.StandardMaterial("m" + Math.random(), scene); const c = this.col(hex); m.emissiveColor = c; m.diffuseColor = c.scale(0.25); m.specularColor = new BABYLON.Color3(0, 0, 0); if(alpha != null){ m.alpha = alpha; } return m; },
  glass(scene, hex, alpha){ const m = new BABYLON.StandardMaterial("g" + Math.random(), scene); const c = this.col(hex); m.diffuseColor = c.scale(0.3); m.emissiveColor = c.scale(0.35); m.alpha = alpha == null ? 0.35 : alpha; m.specularColor = new BABYLON.Color3(0.6, 0.8, 1); m.specularPower = 64; m.backFaceCulling = false; return m; },
  /** Crée moteur + scène + caméra orbitale + halo + étoiles + grille. */
  create(canvas, o){
    this.dispose(); o = o || {};
    const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer:false, stencil:true, antialias:true }, true);
    const scene = new BABYLON.Scene(engine); scene.clearColor = this.col("#030610", 1);
    scene.fogMode = BABYLON.Scene.FOGMODE_EXP2; scene.fogDensity = 0.012; scene.fogColor = this.col("#030610");
    const cam = new BABYLON.ArcRotateCamera("cam", o.alpha != null ? o.alpha : -Math.PI / 2.4, o.beta || 1.05, o.radius || 22, o.target || BABYLON.Vector3.Zero(), scene);
    cam.attachControl(canvas, true); cam.lowerRadiusLimit = 6; cam.upperRadiusLimit = 60; cam.wheelPrecision = 30; cam.panningSensibility = 0; cam.useAutoRotationBehavior = !o.still;
    if(cam.autoRotationBehavior){ cam.autoRotationBehavior.idleRotationSpeed = 0.12; cam.autoRotationBehavior.idleRotationWaitTime = 2500; }
    new BABYLON.HemisphericLight("h", new BABYLON.Vector3(0, 1, 0.3), scene).intensity = 0.7;
    const gl = new BABYLON.GlowLayer("glow", scene, { blurKernelSize:48 }); gl.intensity = 0.9;
    this.stars(scene); if(!o.nogrid) this.grid(scene, o.gridY == null ? -4 : o.gridY);
    const onResize = () => engine.resize(); window.addEventListener("resize", onResize);
    engine.runRenderLoop(() => { if(scene.activeCamera) scene.render(); });
    const ctx = { engine, scene, cam, canvas, onResize, tick:[] }; scene.onBeforeRenderObservable.add(() => { const t = performance.now() / 1000; ctx.tick.forEach(f => f(t)); });
    this.cur = ctx; return ctx;
  },
  stars(scene){ const pcs = new BABYLON.PointsCloudSystem("stars", 2, scene); pcs.addPoints(700, (p) => { const r = 60 + Math.random() * 50, a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1); p.position = new BABYLON.Vector3(r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)); const k = 0.5 + Math.random() * 0.5; p.color = new BABYLON.Color4(0.5 * k, 0.8 * k, 1 * k, 1); }); pcs.buildMeshAsync(); },
  grid(scene, y){ const lines = [], R = 40, step = 4; for(let i = -R; i <= R; i += step){ lines.push([new BABYLON.Vector3(i, y, -R), new BABYLON.Vector3(i, y, R)], [new BABYLON.Vector3(-R, y, i), new BABYLON.Vector3(R, y, i)]); }
    const ls = BABYLON.MeshBuilder.CreateLineSystem("grid", { lines }, scene); ls.color = this.col("#0e3d63"); ls.alpha = 0.55; ls.isPickable = false; return ls; },
  /** Étiquette « hologramme » face caméra. */
  label(scene, text, o){ o = o || {}; const w = o.w || 3.2, h = o.h || 0.8, tex = new BABYLON.DynamicTexture("t" + Math.random(), { width:512, height:Math.round(512 * h / w) }, scene, true); tex.hasAlpha = true;
    const ctx = tex.getContext(), W = 512, H = Math.round(512 * h / w); ctx.clearRect(0, 0, W, H);
    ctx.font = "bold " + (o.size || 54) + "px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.shadowColor = o.color || "#22e6ff"; ctx.shadowBlur = 14; ctx.fillStyle = o.color || "#cfefff"; ctx.fillText(text, W / 2, H / 2); tex.update();
    const p = BABYLON.MeshBuilder.CreatePlane("lbl", { width:w, height:h }, scene), m = new BABYLON.StandardMaterial("lm" + Math.random(), scene);
    m.diffuseTexture = tex; m.emissiveTexture = tex; m.opacityTexture = tex; m.disableLighting = true; m.backFaceCulling = false; p.material = m; p.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.renderingGroupId = 1; return p; },
  tube(scene, a, b, hex, r, alpha){ const t = BABYLON.MeshBuilder.CreateTube("tb", { path:[a, b], radius:r || 0.03, tessellation:6 }, scene); t.material = this.glow(scene, hex || "#1b6fa8", alpha == null ? 0.7 : alpha); t.isPickable = false; return t; },
  pick(ctx, cb){ ctx.scene.onPointerObservable.add(pi => { if(pi.type === BABYLON.PointerEventTypes.POINTERPICK && pi.pickInfo.hit && pi.pickInfo.pickedMesh && pi.pickInfo.pickedMesh.metadata) cb(pi.pickInfo.pickedMesh.metadata); }); },
  hover(ctx){ ctx.scene.onPointerObservable.add(pi => { if(pi.type === BABYLON.PointerEventTypes.POINTERMOVE){ const m = pi.pickInfo && pi.pickInfo.hit ? pi.pickInfo.pickedMesh : null; ctx.canvas.style.cursor = m && m.metadata ? "pointer" : "grab"; } }); },
  recolor(mesh, hex){ if(mesh && mesh.material){ const c = this.col(hex); mesh.material.emissiveColor = c; mesh.material.diffuseColor = c.scale(0.25); } }
};

/* ---------- 1. HUB : plateforme → établissements → bâtiments (+ leurs bases) ---------- */
function sceneHub(canvas, onPick){
  const ctx = EduScene.create(canvas, { radius:30, beta:1.0 }), sc = ctx.scene, S = EDU, meshes = {};
  const core = BABYLON.MeshBuilder.CreatePolyhedron("core", { type:3, size:1.6 }, sc); core.material = EduScene.glass(sc, "#22e6ff", 0.55); core.metadata = { type:"platform" };
  const wire = BABYLON.MeshBuilder.CreatePolyhedron("corew", { type:3, size:1.95 }, sc); const wm = EduScene.glow(sc, "#22e6ff"); wm.wireframe = true; wire.material = wm; wire.isPickable = false;
  const cl = EduScene.label(sc, "CONTROL PLANE", { w:5, h:0.9, size:56 }); cl.position.y = 3.2;
  ctx.tick.push(t => { core.rotation.y = t * 0.4; core.rotation.x = t * 0.15; wire.rotation.y = -t * 0.3; wire.rotation.z = t * 0.2; });
  const N = S.cp.establishments.length;
  S.cp.establishments.forEach((e, i) => {
    const a = i / N * Math.PI * 2 + 0.4, R = 11, ex = Math.cos(a) * R, ez = Math.sin(a) * R, col = EDU_STATE_COLOR[e.status];
    const hex = BABYLON.MeshBuilder.CreateCylinder("e" + i, { diameter:3.2, height:0.7, tessellation:6 }, sc); hex.position.set(ex, 0, ez); hex.material = EduScene.glass(sc, col, 0.55); hex.metadata = { type:"establishment", id:e.id };
    const ring = BABYLON.MeshBuilder.CreateTorus("er" + i, { diameter:4.1, thickness:0.06, tessellation:64 }, sc); ring.position.copyFrom(hex.position); ring.material = EduScene.glow(sc, col); ring.isPickable = false;
    const dbm = BABYLON.MeshBuilder.CreateCylinder("edb" + i, { diameter:1.2, height:1.3, tessellation:24 }, sc); dbm.position.set(ex, -1.5, ez); dbm.material = EduScene.glow(sc, "#8b5cff", 0.8); dbm.metadata = { type:"establishment", id:e.id };
    EduScene.tube(sc, new BABYLON.Vector3(0, 0, 0), new BABYLON.Vector3(ex, 0, ez), "#1b6fa8", 0.025, 0.5);
    const l = EduScene.label(sc, e.display_name.slice(0, 22), { w:4.6, h:0.8, size:42, color:"#e6f7ff" }); l.position.set(ex, 2.0, ez);
    meshes[e.id] = hex; ctx.tick.push(t => { ring.rotation.x = Math.PI / 2 + Math.sin(t + i) * 0.15; hex.rotation.y = t * 0.3; });
    const bl = S.cp.buildings.filter(b => b.establishment_id === e.id);
    bl.forEach((b, j) => { const bc = EDU_STATE_COLOR[b.status], ba = j / bl.length * Math.PI * 2, br = 3.6, bx = ex + Math.cos(ba) * br, bz = ez + Math.sin(ba) * br;
      const box = BABYLON.MeshBuilder.CreateBox("b" + b.id, { width:1.1, height:1.4 + (S.bld[b.id].students.length % 5) * 0.12, depth:1.1 }, sc); box.position.set(bx, 0.35, bz); box.material = EduScene.glass(sc, bc, 0.6); box.metadata = { type:"building", id:b.id };
      const edge = BABYLON.MeshBuilder.CreateBox("be", { width:1.14, height:box.getBoundingInfo().boundingBox.extendSize.y * 2 + 0.04, depth:1.14 }, sc); edge.position.copyFrom(box.position); const em = EduScene.glow(sc, bc); em.wireframe = true; edge.material = em; edge.isPickable = false;
      const d = BABYLON.MeshBuilder.CreateCylinder("bd", { diameter:0.7, height:0.5, tessellation:20 }, sc); d.position.set(bx, -1.2, bz); d.material = EduScene.glow(sc, "#33ff9a", 0.8); d.metadata = { type:"building", id:b.id };
      EduScene.tube(sc, hex.position, box.position, bc, 0.02, 0.45); EduScene.tube(sc, box.position, d.position, "#33ff9a", 0.015, 0.4);
      const bl2 = EduScene.label(sc, b.code, { w:1.6, h:0.5, size:50, color:bc }); bl2.position.set(bx, 1.7, bz); meshes[b.id] = box; });
  });
  EduScene.pick(ctx, onPick); EduScene.hover(ctx); return ctx;
}

/* ---------- 2. TROIS NIVEAUX DE BASES PostgreSQL (couches) ---------- */
function sceneTiers(canvas, onPick, sel){
  const ctx = EduScene.create(canvas, { radius:24, beta:1.1, gridY:-7 }), sc = ctx.scene, S = EDU;
  const tiers = [{ k:"cp", y:4.5, hex:"#22e6ff", name:"CONTROL PLANE", sub:EDU_SCHEMA.cp.tables.length + " tables", n:1 }, { k:"est", y:0, hex:"#8b5cff", name:"BASES ÉTABLISSEMENT", sub:EDU_SCHEMA.est.tables.length + " tables / base", n:S.cp.establishments.length }, { k:"bld", y:-4.5, hex:"#33ff9a", name:"BASES BÂTIMENT", sub:EDU_SCHEMA.bld.tables.length + " tables / base", n:S.cp.buildings.length }];
  const pos = {};
  tiers.forEach(t => {
    const slab = BABYLON.MeshBuilder.CreateCylinder("slab" + t.k, { diameter:20, height:0.18, tessellation:64 }, sc); slab.position.y = t.y - 1.1; slab.material = EduScene.glass(sc, t.hex, sel === t.k ? 0.38 : 0.18); slab.metadata = { type:"tier", k:t.k };
    const ring = BABYLON.MeshBuilder.CreateTorus("ring" + t.k, { diameter:20, thickness:0.05, tessellation:96 }, sc); ring.position.y = t.y - 1.1; ring.material = EduScene.glow(sc, t.hex); ring.isPickable = false;
    const lb = EduScene.label(sc, t.name, { w:6.4, h:0.9, size:50, color:t.hex }); lb.position.set(0, t.y + 1.7, 0);
    const ls = EduScene.label(sc, t.sub + " · " + t.n + " base" + (t.n > 1 ? "s" : ""), { w:5.2, h:0.6, size:34, color:"#9bb7d4" }); ls.position.set(0, t.y + 1.1, 0);
    pos[t.k] = [];
    for(let i = 0; i < t.n; i++){ const a = t.n === 1 ? 0 : i / t.n * Math.PI * 2, r = t.n === 1 ? 0 : 6.8, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const stack = BABYLON.MeshBuilder.CreateCylinder("db", { diameter:t.n > 6 ? 1.1 : 1.7, height:1.1, tessellation:28 }, sc); stack.position.set(x, t.y, z); stack.material = EduScene.glow(sc, t.hex, 0.85); stack.metadata = { type:"tier", k:t.k };
      for(let k = 0; k < 2; k++){ const disc = BABYLON.MeshBuilder.CreateTorus("d", { diameter:(t.n > 6 ? 1.1 : 1.7) + 0.1, thickness:0.05, tessellation:28 }, sc); disc.position.set(x, t.y + 0.28 - k * 0.55, z); disc.material = EduScene.glow(sc, "#ffffff", 0.9); disc.isPickable = false; }
      pos[t.k].push(new BABYLON.Vector3(x, t.y, z)); ctx.tick.push(tt => { stack.rotation.y = tt * 0.5; }); }
  });
  // liens logiques : UUID globaux SANS clé étrangère (traits discontinus = événements/contrôles applicatifs)
  const link = (a, b, hex) => { const ls = BABYLON.MeshBuilder.CreateDashedLines("dl", { points:[a, b], dashSize:0.4, gapSize:0.3, dashNb:24 }, sc); ls.color = EduScene.col(hex); ls.alpha = 0.7; ls.isPickable = false; };
  S.cp.establishments.forEach((e, i) => { link(pos.cp[0], pos.est[i], "#22e6ff"); S.cp.buildings.forEach((b, j) => { if(b.establishment_id === e.id) link(pos.est[i], pos.bld[j], "#8b5cff"); }); });
  const pk = new BABYLON.Mesh("pk", sc); const sph = BABYLON.MeshBuilder.CreateSphere("pulse", { diameter:0.35 }, sc); sph.material = EduScene.glow(sc, "#ffffff"); sph.isPickable = false;
  ctx.tick.push(t => { const u = (t * 0.35) % 1, a = pos.cp[0], b = pos.bld[Math.floor(t * 0.35) % pos.bld.length]; sph.position = BABYLON.Vector3.Lerp(a, b, u); });
  EduScene.pick(ctx, onPick); EduScene.hover(ctx); return ctx;
}

/* ---------- 3. PIPELINE générique (provisionnement, Saga, événements) ---------- */
function scenePipeline(canvas, nodes, o){
  o = o || {}; const ctx = EduScene.create(canvas, { radius:o.radius || 20, beta:1.15, alpha:-Math.PI / 2, still:false }), sc = ctx.scene, parts = [], N = nodes.length, span = Math.min(30, N * 3.2);
  nodes.forEach((n, i) => { const x = -span / 2 + (N === 1 ? 0 : i * span / (N - 1)), y = (i % 2 ? 0.9 : -0.2) * (o.zigzag === false ? 0 : 1);
    const shape = n.shape === "db" ? BABYLON.MeshBuilder.CreateCylinder("n", { diameter:1.5, height:1.4, tessellation:28 }, sc) : BABYLON.MeshBuilder.CreateSphere("n", { diameter:1.35, segments:20 }, sc);
    shape.position.set(x, y, 0); shape.material = EduScene.glow(sc, n.color || "#2a4466", 0.9); shape.metadata = { type:"node", i };
    const ring = BABYLON.MeshBuilder.CreateTorus("r", { diameter:2.0, thickness:0.04, tessellation:48 }, sc); ring.position.copyFrom(shape.position); ring.rotation.x = Math.PI / 2; ring.material = EduScene.glow(sc, "#22e6ff", 0.6); ring.isPickable = false;
    const lb = EduScene.label(sc, n.label, { w:3.0, h:0.6, size:38, color:"#cfefff" }); lb.position.set(x, y + 1.5, 0); const lc = EduScene.label(sc, n.sub || "", { w:3.0, h:0.5, size:30, color:"#7fa6c9" }); lc.position.set(x, y - 1.35, 0);
    if(i) EduScene.tube(sc, parts[i - 1].shape.position, shape.position, "#1b6fa8", 0.03, 0.6);
    parts.push({ shape, ring, lb }); });
  const pkt = BABYLON.MeshBuilder.CreateSphere("pkt", { diameter:0.5 }, sc); pkt.material = EduScene.glow(sc, "#ffffff"); pkt.isPickable = false; const st = { cur:0, target:0, u:1, from:0, color:"#22e6ff" };
  ctx.tick.push(t => { parts.forEach((p, i) => { p.ring.rotation.z = t * (i === st.target ? 2 : 0.4); });
    if(st.u < 1){ st.u = Math.min(1, st.u + 0.04); } const a = parts[st.from].shape.position, b = parts[st.target].shape.position; pkt.position = BABYLON.Vector3.Lerp(a, b, st.u); pkt.position.y += Math.sin(st.u * Math.PI) * 0.8; });
  ctx.update = (states, active) => { states.forEach((s, i) => { const c = s === "DONE" || s === "SUCCEEDED" ? "#33ff9a" : s === "RUNNING" ? "#22e6ff" : s === "FAILED" ? "#ff4d6d" : s === "REJECTED" ? "#ff8a3d" : s === "COMPENSATED" ? "#d96bff" : (nodes[i].color || "#2a4466"); EduScene.recolor(parts[i].shape, c); });
    if(active != null && active !== st.target){ st.from = st.target; st.target = active; st.u = 0; } };
  return ctx;
}

/* ---------- 4. CYCLE DE VIE : 9 états en anneau, entités posées sur leur état courant ---------- */
function sceneLifecycle(canvas, onPick){
  const ctx = EduScene.create(canvas, { radius:20, beta:1.0 }), sc = ctx.scene, pos = {}, R = 7.5, dots = [];
  EDU_STATES.forEach((s, i) => { const a = i / EDU_STATES.length * Math.PI * 2 - Math.PI / 2, p = new BABYLON.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R); pos[s] = p;
    const n = BABYLON.MeshBuilder.CreateCylinder("s", { diameter:2.0, height:0.35, tessellation:6 }, sc); n.position.copyFrom(p); n.material = EduScene.glass(sc, EDU_STATE_COLOR[s], 0.55); n.metadata = { type:"state", s };
    const l = EduScene.label(sc, s, { w:3.0, h:0.55, size:38, color:EDU_STATE_COLOR[s] }); l.position.set(p.x, 1.4, p.z); });
  Object.entries(EDU_TRANSITIONS).forEach(([f, tos]) => Object.entries(tos).forEach(([t, need]) => { const a = pos[f], b = pos[t], mid = a.add(b).scale(0.5); mid.y = 0.6 + a.subtract(b).length() * 0.08;
    const path = BABYLON.Curve3.CreateQuadraticBezier(a, mid, b, 14).getPoints(); const tb = BABYLON.MeshBuilder.CreateTube("tr", { path, radius:0.018, tessellation:5 }, sc); tb.material = EduScene.glow(sc, need ? "#ffb340" : "#1b6fa8", 0.5); tb.isPickable = false; }));
  ctx.update = () => { dots.forEach(d => d.dispose()); dots.length = 0; const cnt = {};
    [...EDU.cp.establishments.map(e => ({ s:e.status, c:"#ffffff", k:"E" })), ...EDU.cp.buildings.map(b => ({ s:b.status, c:"#cfefff", k:"B" })), ...EDU.cp.registry.map(r => ({ s:r.status, c:"#8b5cff", k:"D" }))].forEach(x => { const i = (cnt[x.s] = (cnt[x.s] || 0) + 1) - 1, p = pos[x.s];
      const sp = BABYLON.MeshBuilder.CreateSphere("d", { diameter:x.k === "D" ? 0.28 : 0.42 }, sc); sp.position.set(p.x + ((i % 5) - 2) * 0.32, 0.5 + Math.floor(i / 5) * 0.34, p.z + (x.k === "E" ? 0.6 : x.k === "B" ? 0 : -0.6)); sp.material = EduScene.glow(sc, x.c); sp.isPickable = false; dots.push(sp); }); };
  EduScene.pick(ctx, onPick); EduScene.hover(ctx); ctx.update(); return ctx;
}

/* ---------- 5. FLOTTE de bases bâtiment (grille de cubes) ---------- */
function sceneFleet(canvas, chain){
  const ctx = EduScene.create(canvas, { radius:17, beta:1.0 }), sc = ctx.scene, cubes = {};
  const list = eduFleet(chain), cols = Math.ceil(Math.sqrt(list.length || 1));
  list.forEach((r, i) => { const x = (i % cols - (cols - 1) / 2) * 2.4, z = (Math.floor(i / cols) - (cols - 1) / 2) * 2.4;
    const b = BABYLON.MeshBuilder.CreateBox("c", { size:1.4 }, sc); b.position.set(x, 0, z); b.material = EduScene.glass(sc, "#33ff9a", 0.6); b.metadata = { type:"db", id:r.id };
    const l = EduScene.label(sc, r.db_name_ref.replace(/^(bld_|est_)/, "").slice(-10), { w:2.2, h:0.45, size:30, color:"#9bb7d4" }); l.position.set(x, 1.3, z);
    const v = EduScene.label(sc, r.schema_version || "—", { w:1.6, h:0.4, size:34, color:"#cfefff" }); v.position.set(x, -1.1, z); cubes[r.id] = { b, v, x, z }; });
  let lastStatus = {}; ctx.tick.push(t => { Object.entries(cubes).forEach(([id, c], i) => { const r = eduEntity("database", id); if(r.status === "MIGRATING"){ c.b.rotation.y = t * 3; c.b.position.y = 0.5 + Math.sin(t * 6 + i) * 0.2; } else { c.b.rotation.y *= 0.9; c.b.position.y *= 0.9; } }); });
  ctx.update = () => { Object.entries(cubes).forEach(([id, c]) => { const r = eduEntity("database", id); EduScene.recolor(c.b, EDU_STATE_COLOR[r.status]); }); };
  ctx.update(); EduScene.hover(ctx); return ctx;
}

/* ---------- 6. BARRES 3D (rapports consolidés) ---------- */
function sceneBars(canvas){
  const ctx = EduScene.create(canvas, { radius:16, beta:1.0, gridY:-0.01 }), sc = ctx.scene, bars = [];
  ctx.update = (rows, unit, failed) => { bars.forEach(b => b.dispose()); bars.length = 0; const max = Math.max(1, ...rows.map(r => r.value)), N = rows.length + (failed || []).length;
    rows.forEach((r, i) => { const h = Math.max(0.2, r.value / max * 7), x = (i - (N - 1) / 2) * 3;
      const b = BABYLON.MeshBuilder.CreateBox("bar", { width:1.7, depth:1.7, height:h }, sc); b.position.set(x, h / 2, 0); b.material = EduScene.glass(sc, "#33ff9a", 0.55); const e = BABYLON.MeshBuilder.CreateBox("be", { width:1.72, depth:1.72, height:h + 0.02 }, sc); e.position.copyFrom(b.position); const em = EduScene.glow(sc, "#33ff9a"); em.wireframe = true; e.material = em;
      const l = EduScene.label(sc, r.code + " · " + (unit === "XAF" ? Math.round(r.value / 1000) + " k" : r.value), { w:3, h:0.6, size:36, color:"#cfefff" }); l.position.set(x, h + 0.9, 0); bars.push(b, e, l); });
    (failed || []).forEach((f, k) => { const x = (rows.length + k - (N - 1) / 2) * 3, b = BABYLON.MeshBuilder.CreateBox("bf", { width:1.7, depth:1.7, height:0.4 }, sc); b.position.set(x, 0.2, 0); b.material = EduScene.glass(sc, "#ff4d6d", 0.6); const l = EduScene.label(sc, f.code + " ✕", { w:3, h:0.6, size:36, color:"#ff4d6d" }); l.position.set(x, 1.2, 0); bars.push(b, l); }); };
  return ctx;
}

/* ---------- 7. PASSERELLE DE CALCUL : Rust (orchestrateur) ↔ F# ↔ Julia ---------- */
function sceneGateway(canvas){
  const ctx = EduScene.create(canvas, { radius:15, beta:1.1 }), sc = ctx.scene;
  const mk = (name, sub, hex, x, z) => { const s = BABYLON.MeshBuilder.CreatePolyhedron("p", { type:name === "RUST" ? 1 : name === "F#" ? 2 : 3, size:1.3 }, sc); s.position.set(x, 0, z); s.material = EduScene.glass(sc, hex, 0.5); const w = BABYLON.MeshBuilder.CreatePolyhedron("pw", { type:name === "RUST" ? 1 : name === "F#" ? 2 : 3, size:1.55 }, sc); w.position.copyFrom(s.position); const wm = EduScene.glow(sc, hex); wm.wireframe = true; w.material = wm; w.isPickable = false;
    const l = EduScene.label(sc, name, { w:2.8, h:0.7, size:60, color:hex }); l.position.set(x, 2.3, z); const l2 = EduScene.label(sc, sub, { w:4.2, h:0.5, size:28, color:"#9bb7d4" }); l2.position.set(x, 1.7, z); ctx.tick.push(t => { s.rotation.y = t * 0.6; w.rotation.y = -t * 0.4; }); return s; };
  const rust = mk("RUST", "API · autorité · BD", "#ff8a3d", 0, 0), fs = mk("F#", "règles déterministes", "#5aa9ff", -7, -3), jl = mk("JULIA", "analytique · simulation", "#c07cff", 7, -3);
  const db = BABYLON.MeshBuilder.CreateCylinder("db", { diameter:2, height:1.2, tessellation:32 }, sc); db.position.set(0, 0, 6.5); db.material = EduScene.glow(sc, "#33ff9a", 0.8); const dl = EduScene.label(sc, "PostgreSQL", { w:3.4, h:0.6, size:40, color:"#33ff9a" }); dl.position.set(0, 1.6, 6.5);
  EduScene.tube(sc, rust.position, fs.position, "#5aa9ff", 0.04, 0.6); EduScene.tube(sc, rust.position, jl.position, "#c07cff", 0.04, 0.6); EduScene.tube(sc, rust.position, db.position, "#33ff9a", 0.04, 0.6);
  // barrière : F# et Julia n'ont AUCUN lien vers PostgreSQL
  const nope = EduScene.label(sc, "✕ aucun accès DB", { w:4.2, h:0.6, size:34, color:"#ff4d6d" }); nope.position.set(-7, -1.3, 2); const nope2 = EduScene.label(sc, "✕ aucun accès DB", { w:4.2, h:0.6, size:34, color:"#ff4d6d" }); nope2.position.set(7, -1.3, 2);
  const pk = [], to = { fsharp:fs, julia:jl }; ctx.fire = (engine, ok) => { const s = BABYLON.MeshBuilder.CreateSphere("pk", { diameter:0.4 }, sc); s.material = EduScene.glow(sc, ok ? (engine === "fsharp" ? "#5aa9ff" : "#c07cff") : "#ff4d6d"); s.isPickable = false; pk.push({ s, t0:performance.now(), tgt:to[engine].position.clone(), ok }); };
  ctx.tick.push(() => { const now = performance.now(); for(let i = pk.length - 1; i >= 0; i--){ const p = pk[i], u = (now - p.t0) / 1400; if(u >= 1){ p.s.dispose(); pk.splice(i, 1); continue; } const w = u < 0.5 ? u * 2 : 1 - (u - 0.5) * 2; p.s.position = BABYLON.Vector3.Lerp(rust.position, p.ok ? p.tgt : p.tgt.scale(0.4), w); } });
  return ctx;
}
