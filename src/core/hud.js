(function () {
  function drawCircuitScene(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.save();
    ctx.scale(dpr, dpr);

    const horizonY = h * 0.56;

    // 1. Ciel / Fond lumineux argent-bleu cristallin avec halo solaire central
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#d6e4f5');
    skyGrad.addColorStop(0.55, '#eaf2fc');
    skyGrad.addColorStop(1, '#f8fbff');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY);

    const sunGlow = ctx.createRadialGradient(w * 0.5, horizonY * 0.85, 10, w * 0.5, horizonY * 0.85, w * 0.42);
    sunGlow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    sunGlow.addColorStop(0.45, 'rgba(232, 243, 255, 0.65)');
    sunGlow.addColorStop(1, 'rgba(214, 228, 245, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, horizonY);

    // 2. Sol transparent réfléchissant avec grille perspective bleue et anneaux concentriques
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, '#eef5fd');
    floorGrad.addColorStop(0.35, '#dce8f8');
    floorGrad.addColorStop(1, '#c8daf2');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, w, h - horizonY);
    ctx.clip();

    // Lignes horizontales de profondeur
    const rows = 14;
    for (let i = 1; i <= rows; i++) {
      const t = Math.pow(i / rows, 1.75);
      const y = horizonY + t * (h - horizonY);
      ctx.strokeStyle = `rgba(79, 129, 219, ${0.14 + t * 0.24})`;
      ctx.lineWidth = 0.8 + t * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Lignes radiales convergentes vers le point de fuite central
    const vpX = w * 0.5;
    const cols = 22;
    for (let j = -cols; j <= cols; j++) {
      const spread = (j / cols) * w * 1.35;
      ctx.strokeStyle = 'rgba(79, 129, 219, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(vpX + spread * 0.14, horizonY);
      ctx.lineTo(vpX + spread, h);
      ctx.stroke();
    }

    // Anneaux concentriques aplatis en perspective sur le sol réfléchissant
    const centerGroundY = horizonY + (h - horizonY) * 0.46;
    [0.18, 0.30, 0.44].forEach((rxRatio, idx) => {
      ctx.strokeStyle = `rgba(79, 129, 219, ${0.28 - idx * 0.05})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(vpX, centerGroundY, w * rxRatio, (h - horizonY) * (rxRatio * 0.72), 0, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Reflet lumineux doux au centre du sol
    const floorReflect = ctx.createRadialGradient(vpX, centerGroundY, 10, vpX, centerGroundY, w * 0.38);
    floorReflect.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    floorReflect.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = floorReflect;
    ctx.fillRect(0, horizonY, w, h - horizonY);
    ctx.restore();

    // Ligne d'horizon lumineuse
    ctx.strokeStyle = 'rgba(130, 170, 235, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    // 3. Lignes de circuit imprimé horizontales bleues (et quelques touches or) avec double rond au bout
    function drawTrace(points, color, glowColor, nodeRadius) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i][0], points[i][1]);
      }
      ctx.stroke();

      const tip = points[points.length - 1];
      // Anneau externe
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tip[0], tip[1], nodeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Point central lumineux
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(tip[0], tip[1], nodeRadius * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const blue = '#3b82f6';
    const blueGlow = 'rgba(59, 130, 246, 0.55)';
    const gold = '#eab308';
    const goldGlow = 'rgba(234, 179, 8, 0.5)';

    // Faisceau gauche (lignes bleues et dorées avec ronds au bout)
    drawTrace([[0, horizonY - 68], [w * 0.14, horizonY - 68], [w * 0.16, horizonY - 56], [w * 0.25, horizonY - 56]], blue, blueGlow, 5);
    drawTrace([[0, horizonY - 52], [w * 0.11, horizonY - 52], [w * 0.13, horizonY - 40], [w * 0.31, horizonY - 40]], blue, blueGlow, 5.5);
    drawTrace([[0, horizonY - 36], [w * 0.19, horizonY - 36], [w * 0.21, horizonY - 26], [w * 0.34, horizonY - 26]], gold, goldGlow, 4.5);
    drawTrace([[0, horizonY - 22], [w * 0.08, horizonY - 22], [w * 0.10, horizonY - 12], [w * 0.29, horizonY - 12]], blue, blueGlow, 5);
    drawTrace([[0, horizonY - 8], [w * 0.15, horizonY - 8], [w * 0.17, horizonY + 2], [w * 0.30, horizonY + 2]], blue, blueGlow, 4.5);

    // Faisceau droit (symétrique fidèle à la capture 2)
    drawTrace([[w, horizonY - 82], [w * 0.88, horizonY - 82], [w * 0.86, horizonY - 70], [w * 0.80, horizonY - 70]], blue, blueGlow, 5);
    drawTrace([[w, horizonY - 58], [w * 0.91, horizonY - 58], [w * 0.89, horizonY - 44], [w * 0.96, horizonY - 44]], blue, blueGlow, 6);
    drawTrace([[w, horizonY - 40], [w * 0.87, horizonY - 40], [w * 0.85, horizonY - 30], [w * 0.82, horizonY - 30]], blue, blueGlow, 5);
    drawTrace([[w, horizonY - 22], [w * 0.85, horizonY - 22], [w * 0.83, horizonY - 12], [w * 0.81, horizonY - 12]], blue, blueGlow, 5.5);
    drawTrace([[w, horizonY - 10], [w * 0.93, horizonY - 10], [w * 0.91, horizonY + 2], [w * 0.92, horizonY + 2]], blue, blueGlow, 4.5);

    // Particules lumineuses flottantes
    const specks = [
      [0.24, 0.18], [0.76, 0.22], [0.18, 0.32], [0.83, 0.28], [0.35, 0.14], [0.68, 0.16]
    ];
    specks.forEach(([sx, sy]) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(w * sx, h * sy, 2, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  function renderAllCanvases() {
    drawCircuitScene(document.getElementById('gescolaHudCircuitBg'));
    // #loginCanvas est réservé à Babylon (contexte WebGL) : on n'y dessine jamais en 2D.
  }

  // Synchronisation de l'état des pilules HUD avec la route active
  function syncHudPills() {
    const hash = location.hash || '';
    document.querySelectorAll('.hud-pill').forEach((btn) => {
      const target = (btn.getAttribute('onclick') || '');
      const isMatch =
        (hash.includes('primaire') && target.includes('primaire')) ||
        (hash.includes('secondaire') && target.includes('secondaire')) ||
        (hash.includes('superieur') && target.includes('superieur'));
      btn.classList.toggle('active', Boolean(isMatch));
    });
  }


  // ================= NETTETÉ & RELIEF ÉQUILIBRÉ DES SCÈNES 3D (BABYLON.JS) =================
  function boostBabylon3DScenes() {
    if (!window.BABYLON || !BABYLON.Engine || !Array.isArray(BABYLON.Engine.Instances)) return;
    BABYLON.Engine.Instances.forEach((engine) => {
      try {
        // Résolution HD nette sans sur-brillance
        const targetScale = 1 / Math.min(window.devicePixelRatio || 1, 2);
        if (Math.abs(engine.getHardwareScalingLevel() - targetScale) > 0.05) {
          engine.setHardwareScalingLevel(targetScale);
        }
        (engine.scenes || []).forEach((scene) => {
          if (!scene || scene._gescolaBoosted) return;
          var cv = engine.getRenderingCanvas && engine.getRenderingCanvas();
          if (cv && (cv.id === 'loginCanvas' || cv.id === 'bgCanvas')) { scene._gescolaBoosted = true; return; }
          scene._gescolaBoosted = true;

          // Fond bleu ardoise profond et reposant pour bien détacher les formes et textes
          if (scene.clearColor && scene.clearColor.a > 0.5) {
            scene.clearColor = new BABYLON.Color4(0.045, 0.105, 0.185, 1.0);
          }

          // Modérer tout GlowLayer existant pour éviter l'effet néon aveuglant
          (scene.effectLayers || []).forEach((layer) => {
            if (layer instanceof BABYLON.GlowLayer) {
              layer.intensity = 0.22;
            }
          });

          // Éclairage équilibré : lumière ambiante douce + lumière directionnelle pour sculpter les faces
          const hemi = new BABYLON.HemisphericLight('gescolaHemiClean', new BABYLON.Vector3(0, 1, 0), scene);
          hemi.intensity = 0.75;
          hemi.diffuse = new BABYLON.Color3(0.92, 0.96, 1.0);
          hemi.groundColor = new BABYLON.Color3(0.18, 0.28, 0.42);

          const dir = new BABYLON.DirectionalLight('gescolaDirClean', new BABYLON.Vector3(-0.5, -1, 0.6), scene);
          dir.intensity = 0.65;
          dir.diffuse = new BABYLON.Color3(1.0, 0.98, 0.94);

          // Atténuer légèrement l'émissivité excessive des matériaux pour conserver les arêtes visibles
          (scene.materials || []).forEach((mat) => {
            if (mat.emissiveColor) {
              const maxComp = Math.max(mat.emissiveColor.r, mat.emissiveColor.g, mat.emissiveColor.b);
              if (maxComp > 0.65) {
                mat.emissiveColor = mat.emissiveColor.scale(0.62);
              }
            }
          });
        });
      } catch (e) { /* ignore si scène en cours d'init */ }
    });
  }

  setInterval(boostBabylon3DScenes, 800);

  window.addEventListener('resize', () => { renderAllCanvases(); boostBabylon3DScenes(); });
  window.addEventListener('hashchange', () => {
    syncHudPills();
    renderAllCanvases();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      renderAllCanvases();
      syncHudPills();
    });
  } else {
    renderAllCanvases();
    syncHudPills();
  }
})();
