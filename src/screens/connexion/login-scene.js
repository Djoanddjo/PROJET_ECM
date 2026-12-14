/* ============================================================================
   GESCOLA · Décor 3D de la page de connexion (Babylon.js)
   Ciel clair, sol quadrillé, pistes « circuit » bleues et dorées avec impulsions,
   anneaux au sol et particules. Purement décoratif : aucune donnée n'y circule.
   ============================================================================ */
let _loginScene = null, _bgScene = null;

function _sceneKill(o){
  if(!o) return;
  try{ window.removeEventListener("resize", o.onResize); }catch(e){}
  try{ o.engine.stopRenderLoop(); o.scene.dispose(); o.engine.dispose(); }catch(e){}
}
function loginSceneDispose(){ _sceneKill(_loginScene); _loginScene = null; }
function loginSceneStart(canvas, transparent){
  loginSceneDispose();
  _loginScene = brightSceneBuild(canvas, !!transparent);
  return !!_loginScene;
}
/* Fond 3D lumineux commun à tous les tableaux de bord (même décor que la page de connexion). */
function bgSceneStart(canvas, transparent){ transparent = !!transparent; if(_bgScene && _bgScene.transparent === transparent) return true; bgSceneStop(); _bgScene = brightSceneBuild(canvas, transparent); return !!_bgScene; }
function bgSceneStop(){ _sceneKill(_bgScene); _bgScene = null; }

function brightSceneBuild(canvas, transparent){
  if(!canvas || typeof BABYLON === "undefined") return null;
  let engine;
  try{ engine = new BABYLON.Engine(canvas, true, {antialias:true, alpha:!!transparent, premultipliedAlpha:true, preserveDrawingBuffer:false, stencil:false}, true); }
  catch(e){ return null; }
  const V3 = BABYLON.Vector3, C3 = BABYLON.Color3;
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = transparent ? new BABYLON.Color4(0, 0, 0, 0) : new BABYLON.Color4(0.86, 0.91, 0.97, 1);

  const cam = new BABYLON.FreeCamera("cam", new V3(0, 3.1, -11), scene);
  cam.fov = 0.95; cam.minZ = 0.1; cam.maxZ = 400;
  cam.setTarget(new V3(0, 3.0, 10));

  new BABYLON.HemisphericLight("h", new V3(0, 1, 0), scene).intensity = 1;

  const emissive = (name, col, alpha) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.disableLighting = true; m.emissiveColor = col; m.diffuseColor = C3.Black(); m.specularColor = C3.Black();
    if(alpha != null){ m.alpha = alpha; }
    return m;
  };
  const gradTex = (w, h, draw, name) => {
    const t = new BABYLON.DynamicTexture(name, {width:w, height:h}, scene, true);
    draw(t.getContext(), w, h); t.update(); return t;
  };

  if(!transparent){
  /* ---- ciel : sphère intérieure en dégradé ---- */
  const sky = BABYLON.MeshBuilder.CreateSphere("sky", {diameter:300, segments:16, sideOrientation:BABYLON.Mesh.BACKSIDE}, scene);
  const skyMat = new BABYLON.StandardMaterial("skyMat", scene);
  skyMat.disableLighting = true; skyMat.backFaceCulling = false; skyMat.specularColor = C3.Black();
  skyMat.emissiveTexture = gradTex(4, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#a9c3e8"); g.addColorStop(0.42, "#dbe7f7"); g.addColorStop(0.5, "#ffffff");
    g.addColorStop(0.58, "#e8eef7"); g.addColorStop(1, "#c9d8ee");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, "skyTex");
  sky.material = skyMat; sky.infiniteDistance = true;

  /* ---- sol : grille claire ---- */
  const ground = BABYLON.MeshBuilder.CreateGround("ground", {width:240, height:240}, scene);
  const gMat = new BABYLON.StandardMaterial("gMat", scene);
  gMat.disableLighting = true; gMat.specularColor = C3.Black();
  gMat.emissiveColor = new C3(0.80, 0.85, 0.94); ground.material = gMat;
  const lines = [];
  for(let i = -60; i <= 60; i += 3){
    lines.push([new V3(i, 0.02, -20), new V3(i, 0.02, 100)]);
    if(i >= -20 && i <= 100) lines.push([new V3(-60, 0.02, i), new V3(60, 0.02, i)]);
  }
  const grid = BABYLON.MeshBuilder.CreateLineSystem("gridLines", {lines}, scene);
  grid.color = new C3(0.28, 0.4, 0.88); grid.alpha = 0.75;

  }
  /* ---- anneaux au sol ---- */
  [[-14, 16, 11], [12, 26, 18]].forEach(([x, z, r], i) => {
    const ring = BABYLON.MeshBuilder.CreateTorus("ring" + i, {diameter:r * 2, thickness:0.12, tessellation:96}, scene);
    ring.position.set(x, 0.03, z); ring.scaling.y = 0.05;
    ring.material = emissive("ringM" + i, new C3(0.55, 0.65, 0.95), 0.55);
  });

  /* ---- pistes circuit ---- */
  const blue = new C3(0.17, 0.36, 0.95), gold = new C3(0.95, 0.68, 0.1);
  const mats = {blue:emissive("trB", blue), gold:emissive("trG", gold), node:emissive("nd", new C3(0.25, 0.45, 1))};
  const pulses = [], spinners = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const addTrace = (side, y, z, tone) => {
    const pts = []; let x = 3.2 * side, py = y;
    pts.push(new V3(x, py, z));
    const segs = 4 + Math.floor(rnd() * 3);
    for(let i = 0; i < segs; i++){
      x += side * (4 + rnd() * 7); pts.push(new V3(x, py, z));
      if(rnd() > 0.35){ const dy = (rnd() > 0.5 ? 1 : -1) * (0.3 + rnd() * 0.5); x += side * Math.abs(dy); py = Math.max(0.3, py + dy); pts.push(new V3(x, py, z)); }
    }
    const tube = BABYLON.MeshBuilder.CreateTube("tr", {path:pts, radius:0.045, tessellation:6, cap:BABYLON.Mesh.CAP_ALL}, scene);
    tube.material = mats[tone];
    const end = BABYLON.MeshBuilder.CreateTorus("nd", {diameter:0.42, thickness:0.07, tessellation:20}, scene);
    end.rotation.x = Math.PI / 2; end.position.copyFrom(pts[pts.length - 1]); end.material = mats.node;
    // impulsion qui parcourt la piste
    const seg = []; let total = 0;
    for(let i = 1; i < pts.length; i++){ const l = V3.Distance(pts[i - 1], pts[i]); seg.push(l); total += l; }
    const orb = BABYLON.MeshBuilder.CreateSphere("pl", {diameter:0.3, segments:8}, scene);
    orb.material = emissive("plm", tone === "gold" ? new C3(1, 0.9, 0.5) : new C3(0.7, 0.9, 1));
    pulses.push({orb, pts, seg, total, t:rnd(), v:0.04 + rnd() * 0.05});
  };
  const heights = [0.6, 1.1, 1.8, 2.4, 3.1, 3.8, 4.5, 5.2];
  [-1, 1].forEach(side => heights.forEach((y, i) => addTrace(side, y, 7 + i * 2.1 + rnd() * 2, (i % 3 === 1) ? "gold" : "blue")));

  /* ---- pylônes lumineux, anneaux dorés au sol, portiques holographiques ---- */
  const goldMat = emissive("pyG", new C3(1, 0.78, 0.22)), blueMat = emissive("pyB", new C3(0.12, 0.33, 0.95)), haloMat = emissive("pyH", new C3(0.35, 0.55, 1), 0.16);
  const mirrored = [];
  const rings = [];
  [-1, 1].forEach(side => [0, 1, 2, 3, 4, 5].forEach(i => {
    const x = side * (5.5 + i * 2.1 + rnd() * 1.5), z = 9 + i * 3.4 + rnd() * 2, h = 4 + rnd() * 6;
    const col = BABYLON.MeshBuilder.CreateCylinder("pyl", {diameter:0.16, height:h, tessellation:10}, scene);
    col.position.set(x, h / 2, z); col.material = (i % 2) ? goldMat : blueMat; mirrored.push(col);
    const halo = BABYLON.MeshBuilder.CreateCylinder("pylh", {diameter:0.55, height:h, tessellation:12}, scene);
    halo.position.copyFrom(col.position); halo.material = haloMat; mirrored.push(halo);
    const cap = BABYLON.MeshBuilder.CreateSphere("pylc", {diameter:0.42, segments:10}, scene);
    cap.position.set(x, h + 0.2, z); cap.material = (i % 2) ? goldMat : blueMat; mirrored.push(cap);
    const base = BABYLON.MeshBuilder.CreateTorus("pylr", {diameter:1.6, thickness:0.05, tessellation:40}, scene);
    base.position.set(x, 0.04, z); base.material = goldMat; base.scaling.y = 0.4; mirrored.push(base); rings.push({m:base, ph:rnd() * 6.28});
  }));
  [[-8.5, 17], [8.5, 17], [-13, 28], [13, 28]].forEach(([x, z], i) => {
    const gate = BABYLON.MeshBuilder.CreateTorus("gate", {diameter:6.5, thickness:0.07, tessellation:72}, scene);
    gate.position.set(x, 3.4, z); gate.rotation.x = Math.PI / 2; gate.rotation.z = i * 0.6; gate.material = (i % 2) ? goldMat : blueMat; mirrored.push(gate);
    const g2 = BABYLON.MeshBuilder.CreateTorus("gate2", {diameter:5.0, thickness:0.04, tessellation:72}, scene);
    g2.position.copyFrom(gate.position); g2.rotation.x = Math.PI / 2; g2.material = (i % 2) ? blueMat : goldMat; mirrored.push(g2);
    spinners.push(gate, g2);
  });
  [[-7, 11, 5.2], [7, 11, 5.2], [0, 15, 7.5]].forEach(([x, z, r], i) => {
    const gr = BABYLON.MeshBuilder.CreateTorus("goldring", {diameter:r, thickness:0.09, tessellation:96}, scene);
    gr.position.set(x, 0.05, z); gr.scaling.y = 0.3; gr.material = goldMat; mirrored.push(gr); rings.push({m:gr, ph:i});
  });
  mirrored.push(...scene.meshes.filter(m => m.name === "tr" || m.name === "nd"));
  if(!transparent){
    const mirror = new BABYLON.MirrorTexture("mir", 512, scene, true);
    mirror.mirrorPlane = new BABYLON.Plane(0, -1, 0, 0.02); mirror.renderList = mirrored;
    mirror.level = 0.4; mirror.adaptiveBlurKernel = 24;
    scene.getMaterialByName("gMat").reflectionTexture = mirror;
  }

  /* ---- particules ---- */
  const dotSrc = BABYLON.MeshBuilder.CreateSphere("dot", {diameter:0.11, segments:4}, scene);
  dotSrc.material = emissive("dotM", new C3(0.3, 0.45, 0.95)); dotSrc.isVisible = false;
  const dots = [];
  for(let i = 0; i < 110; i++){
    const d = dotSrc.createInstance("d" + i);
    d.position.set((rnd() - 0.5) * 60, 0.3 + rnd() * 12, 5 + rnd() * 40);
    const s = 0.5 + rnd() * 1.6; d.scaling.setAll(s);
    dots.push({m:d, vy:0.15 + rnd() * 0.35, ph:rnd() * 6.28});
  }

  const glow = new BABYLON.GlowLayer("glow", scene, {blurKernelSize:24});
  glow.intensity = transparent ? 0.28 : 0.5;
  scene.meshes.forEach(m => { if(m.name === "ground" || m.name === "gridLines" || m.name === "sky" || m.name.indexOf("ring") === 0) glow.addExcludedMesh(m); });

  let t0 = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = engine.getDeltaTime() / 1000; t0 += dt;
    cam.position.x = Math.sin(t0 * 0.12) * 1.4;
    cam.position.y = 3.1 + Math.sin(t0 * 0.09) * 0.25;
    cam.setTarget(new V3(Math.sin(t0 * 0.1) * 0.8, 3.0, 10));
    spinners.forEach((m, i) => { m.rotation.y += dt * (0.25 + (i % 3) * 0.1) * (i % 2 ? 1 : -1); });
    rings.forEach(r => { const k = 1 + Math.sin(t0 * 1.4 + r.ph) * 0.06; r.m.scaling.x = k; r.m.scaling.z = k; });
    dots.forEach(d => {
      d.m.position.y += d.vy * dt; d.m.position.x += Math.sin(t0 * 0.4 + d.ph) * 0.004;
      if(d.m.position.y > 13) d.m.position.y = 0.2;
    });
    pulses.forEach(p => {
      p.t = (p.t + p.v * dt) % 1;
      let d = p.t * p.total, i = 0;
      while(i < p.seg.length - 1 && d > p.seg[i]){ d -= p.seg[i]; i++; }
      p.orb.position = V3.Lerp(p.pts[i], p.pts[i + 1], Math.min(1, d / p.seg[i]));
    });
  });

  engine.runRenderLoop(() => { if(scene.activeCamera) scene.render(); });
  const onResize = () => engine.resize();
  window.addEventListener("resize", onResize);
  return {engine, scene, onResize, transparent:!!transparent};
}
