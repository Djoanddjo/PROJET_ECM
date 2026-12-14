#!/usr/bin/env node
/* ============================================================================
   GESCOLA — build (aucune dépendance, Node ≥ 18)

   node build.mjs             → index.html            (liens vers src/…, à ouvrir directement)
   node build.mjs --bundle    → dist/gescola.html     (fichier unique autonome, CSS + JS inclus)
   node build.mjs --watch     → reconstruit index.html à chaque modification de src/
   node build.mjs --check     → vérifie seulement le manifeste (fichiers manquants / orphelins)

   Ce script ne fait QU'ASSEMBLER : il ne transforme ni le CSS, ni le JS, ni le HTML.
   ============================================================================ */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");
const args = new Set(process.argv.slice(2));

const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = rel => fs.existsSync(path.join(ROOT, rel));

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}

/** Contrôle du manifeste : fichiers manquants (erreur) et orphelins (avertissement). */
function check(manifest) {
  const listed = new Set([...manifest.styles, ...manifest.screens, ...manifest.scripts, ...(manifest.vendor || []).map(v => v.local)]);
  const missing = [...listed].filter(f => !exists(f));
  if (missing.length) {
    console.error("✖ Fichiers listés dans src/manifest.json mais introuvables :\n  " + missing.join("\n  "));
    process.exit(1);
  }
  const partials = new Set(["src/layout/header.html", "src/layout/footer.html", "src/index.template.html", "src/manifest.json"]);
  const orphans = walk(SRC).map(f => path.relative(ROOT, f).split(path.sep).join("/"))
    .filter(f => /\.(css|js|html)$/.test(f) && !listed.has(f) && !partials.has(f));
  if (orphans.length) {
    console.warn("⚠ Fichiers présents dans src/ mais absents de src/manifest.json (donc non chargés) :\n  " + orphans.join("\n  "));
  }
  return listed.size;
}

const indent = (text, n) => text.split("\n").map(l => (l ? " ".repeat(n) + l : l)).join("\n");

function assemble({ bundle }) {
  const manifest = JSON.parse(read("src/manifest.json"));
  const n = check(manifest);
  let page = read("src/index.template.html");

  // <!-- @include chemin --> : insertion d'un fragment (en-tête, pied de page…)
  page = page.replace(/<!-- @include (\S+) -->/g, (_, rel) => read(rel).trimEnd());

  // <!-- @screens --> : tous les écrans, dans l'ordre du manifeste
  page = page.replace("<!-- @screens -->", () => manifest.screens.map(f => read(f).trimEnd()).join("\n\n"));

  if (bundle) {
    const css = manifest.styles.map(f => `/* ── ${f} ── */\n` + read(f).trimEnd()).join("\n\n");
    const js = manifest.scripts.map(f => `/* ── ${f} ── */\n` + read(f).trimEnd()).join("\n\n")
      .replace(/<\/script/gi, "<\\/script");
    page = page.replace("<!-- @styles -->", () => `<style>\n${css}\n</style>`);
    // bibliothèques externes (Babylon.js) : chargées depuis le CDN dans le fichier monofichier, avec repli local si présent à côté
    const vend = (manifest.vendor || []).map(v => `<script src="${v.cdn}" onerror="var s=document.createElement('script');s.src='${v.local}';document.head.appendChild(s)"></script>`).join("\n");
    page = page.replace("<!-- @scripts -->", () => `${vend}\n<script>\n${js}\n</script>`);
    const out = path.join(ROOT, "dist", "gescola.html");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, page);
    console.log(`✔ dist/gescola.html  (${(page.length / 1024).toFixed(0)} Ko · ${n} fichiers assemblés)`);
  } else {
    const links = manifest.styles.map(f => `<link rel="stylesheet" href="${f}">`).join("\n");
    const scripts = [...(manifest.vendor || []).map(v => v.local), ...manifest.scripts].map(f => `<script src="${f}"></script>`).join("\n");
    page = page.replace("<!-- @styles -->", () => links);
    page = page.replace("<!-- @scripts -->", () => scripts);
    fs.writeFileSync(path.join(ROOT, "index.html"), page);
    console.log(`✔ index.html  (${manifest.styles.length} CSS · ${manifest.screens.length} écrans · ${manifest.scripts.length} scripts)`);
  }
}

if (args.has("--check")) {
  const n = check(JSON.parse(read("src/manifest.json")));
  console.log(`✔ manifeste cohérent (${n} fichiers)`);
} else if (args.has("--watch")) {
  assemble({ bundle: false });
  let timer;
  fs.watch(SRC, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => { try { assemble({ bundle: false }); } catch (e) { console.error(e.message); } }, 120);
  });
  console.log("… surveillance de src/ (Ctrl+C pour arrêter)");
} else {
  assemble({ bundle: args.has("--bundle") });
}
