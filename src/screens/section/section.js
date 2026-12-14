/* ============================================================================
   GESCOLA · Écran d'un niveau : bandeau de stats, grille de modules, icônes
   ============================================================================ */

/* ---- page catégorie (+ sous-choix pour supérieur) ---- */
function renderSection(key, subKey){
  const s = DATA[key];
  if(!s){ goHome(); return; }
  window.__secKey = key;

  document.getElementById("sectionAccent").style.background = s.color;
  document.getElementById("backFromSection").textContent = tp("← Catalogues");

  const crumbs = [{label:tp("Accueil"), hash:"#/"}];

  if(s.subs){
    // section SUPERIEUR
    if(!subKey){
      // écran de choix des 3 sous-dossiers
      document.getElementById("sectionTitle").textContent = getContent(key + "_label");
      document.getElementById("sectionDesc").textContent = getContent(key + "_desc");
      crumbs.push({label:getContent(key + "_label"), hash:null});
      renderBreadcrumb(document.getElementById("breadcrumbSection"), crumbs);

      document.getElementById("sectionStats").innerHTML = "";
      document.getElementById("sectionModules").innerHTML = "";

      const wrap = document.getElementById("sectionSubchoice");
      wrap.innerHTML = "<div class='subchoice-grid'></div>";
      const grid = wrap.querySelector(".subchoice-grid");
      Object.entries(s.subs).filter(([subK, sub]) =>
        sub.modules.some((_, idx) => isModuleEnabled(key, subK, idx))
      ).forEach(([subK, sub]) => {
        const card = document.createElement("button");
        card.className = "subchoice-card";
        card.innerHTML =
          "<span class='icon'>" + sub.icon + "</span>" +
          "<h3>" + getContent("sub_" + subK + "_label") + "</h3>" +
          "<span class='meta'>" + sub.modules.filter((_, idx) => isModuleEnabled(key, subK, idx)).length + " " + tp("modules") + "</span>" +
          "<span class='go'>" + tp("Ouvrir →") + "</span>";
        card.addEventListener("click", () => navigate("#/section/" + key + "/" + subK));
        grid.appendChild(card);
      });
      if(!grid.childElementCount){
        grid.innerHTML = "<p class='module-empty'>Aucun module activé. Ouvrez la configuration pour en sélectionner.</p>";
      }
    } else {
      const sub = s.subs[subKey];
      if(!sub){ navigate("#/section/" + key); return; }
      document.getElementById("sectionTitle").textContent = getContent(key + "_label") + " — " + getContent("sub_" + subKey + "_label");
      document.getElementById("sectionDesc").textContent = getContent(key + "_desc");
      crumbs.push({label:getContent(key + "_label"), hash:"#/section/" + key});
      crumbs.push({label:getContent("sub_" + subKey + "_label"), hash:null});
      renderBreadcrumb(document.getElementById("breadcrumbSection"), crumbs);

      document.getElementById("sectionSubchoice").innerHTML = "";
      renderStats(document.getElementById("sectionStats"), sub.stats);
      renderModuleGrid(document.getElementById("sectionModules"), sub.modules, key, subKey);
    }
  } else {
    document.getElementById("sectionTitle").textContent = getContent(key + "_label");
    document.getElementById("sectionDesc").textContent = getContent(key + "_desc");
    crumbs.push({label:getContent(key + "_label"), hash:null});
    renderBreadcrumb(document.getElementById("breadcrumbSection"), crumbs);

    document.getElementById("sectionSubchoice").innerHTML = "";
    renderStats(document.getElementById("sectionStats"), s.stats);
    renderModuleGrid(document.getElementById("sectionModules"), s.modules, key, null);
  }

  if(!subKey && typeof renderCustomCards === "function") renderCustomCards(key);
  showScreen("screen-section");
}

function renderStats(el, stats){
  el.innerHTML = "";
  stats.forEach(st => {
    const d = document.createElement("div");
    d.className = "stat";
    d.innerHTML = "<span class='val'>" + st.val + "</span><span class='lbl'>" + st.lbl + "</span>";
    el.appendChild(d);
  });
}

const MODULE_ICON_RULES = [
  [/cantine|restauration/i, "meal"],
  [/transport/i, "bus"],
  [/santé|médical|vaccin/i, "health"],
  [/bibliothèque|ressources/i, "book"],
  [/notes|bulletins|évaluation/i, "grade"],
  [/présence|absence/i, "calendar"],
  [/communication|messagerie|correspondance/i, "message"],
  [/frais|bourses|aides financières|financement/i, "coins"],
  [/emploi du temps|horaire|amphi/i, "calendar"],
  [/enseignant|formateur|intervenant|professeur/i, "users"],
  [/examen|concours|certification|attestation/i, "award"],
  [/orientation|stage|insertion|apprentissage/i, "briefcase"],
  [/statistique|rapport/i, "chart"],
  [/discipline|sanction/i, "scales"],
  [/activité|club|campus|vie scolaire|vie associative/i, "activity"],
  [/recherche|publication|laboratoire/i, "research"],
  [/partenariat|international|échange|mobilité/i, "globe"],
  [/école|institut/i, "building"],
  [/classe|effectif|série|option|faculté|département|filière|formation|cours|cursus|crédit|catalogue/i, "school"],
  [/inscription|admission|dossier|session/i, "file"]
];

const MODULE_ICON_MARKS = {
  meal: "<circle cx='8' cy='12' r='6'/><path d='M16 3v18M19 3v6h-3M4 12h8'/>",
  bus: "<path d='M5 17h14l1-7-2-5H6l-2 5zM4 10h16M7 17v3M17 17v3'/><circle cx='7.5' cy='14' r='1'/><circle cx='16.5' cy='14' r='1'/>",
  health: "<rect x='3' y='3' width='18' height='18' rx='5'/><path d='M12 8v8M8 12h8'/>",
  book: "<path d='M12 7v14M3 18V5a2 2 0 0 1 2-2h3a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1h-4a4 4 0 0 0-4 2 4 4 0 0 0-4-2H4a1 1 0 0 1-1-1z'/>",
  grade: "<path d='m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z'/>",
  calendar: "<rect x='3' y='4' width='18' height='17' rx='2'/><path d='M16 2v4M8 2v4M3 10h18M8 15l2 2 5-5'/>",
  message: "<path d='M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z'/><path d='M8 11h8M8 15h5'/>",
  coins: "<circle cx='12' cy='12' r='9'/><path d='M15 8.5c-.7-.6-1.5-.9-2.7-.9-1.6 0-2.7.8-2.7 2s1 1.8 2.7 2.2 2.7 1 2.7 2.2-1.1 2-2.8 2c-1.1 0-2.1-.4-2.9-1.1M12 6v12'/>",
  users: "<path d='M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2'/><circle cx='10' cy='7' r='4'/><path d='M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8'/>",
  award: "<circle cx='12' cy='8' r='6'/><path d='m8.2 13-1 8 4.8-2.5 4.8 2.5-1-8'/><path d='m10 8 1.3 1.3L14 6.5'/>",
  briefcase: "<rect x='3' y='7' width='18' height='14' rx='2'/><path d='M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2'/>",
  chart: "<path d='M3 3v18h18'/><path d='M8 16v-4M13 16V7M18 16v-7'/>",
  scales: "<path d='M12 3v18M5 7h14M8 7l-4 7h8zM16 7l-4 7h8zM8 21h8'/>",
  activity: "<path d='M6 6 4 8a2 2 0 0 0 0 3l9 9a2 2 0 0 0 3 0l2-2M8 4l12 12M14 4l6 6M4 14l6 6'/><circle cx='7' cy='7' r='2'/><circle cx='17' cy='17' r='2'/>",
  research: "<path d='M9 3h6M10 3v6l-5.5 9a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9V3M8 15h8'/><path d='m10 18 1.5-1.5L13 18l2-2'/>",
  globe: "<circle cx='12' cy='12' r='9'/><path d='M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18'/>",
  school: "<path d='m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7'/><path d='M8 10h.01M16 10h.01'/>",
  file: "<path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><path d='M14 2v6h6M8 13h8M8 17h8'/>",
  building: "<path d='M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4'/>",
  default: "<rect x='4' y='4' width='16' height='16' rx='3'/><path d='M8 9h8M8 13h8M8 17h5'/>",
};

function moduleIcon(title){
  const iconName = MODULE_ICON_RULES.find(([pattern]) => pattern.test(title))?.[1] || "default";
  return "<span class='module-icon module-icon--" + iconName + "' aria-hidden='true'><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'>" + MODULE_ICON_MARKS[iconName] + "</svg></span>";
}

function renderModuleGrid(el, modules, sectionKey, subKey){
  el.innerHTML = "";
  let activeModules = 0;
  modules.forEach((m, idx) => {
    if(!isModuleEnabled(sectionKey, subKey, idx)) return;
    activeModules++;
    const btn = document.createElement("button");
    btn.className = "module";
    const contentKey = (subKey || sectionKey);
    btn.innerHTML =
      "<span class='idx'>Module " + pad(idx+1) + "</span>" +
      "<h3>" + getContent("module_" + contentKey + "_" + idx + "_title") + "</h3>" +
      moduleIcon(m.title) +
      "<span class='open'>" + tp("Ouvrir le module →") + "</span>";
      const hash = moduleRoute(sectionKey, subKey, idx);
    btn.addEventListener("click", () => navigate(hash));
    el.appendChild(btn);
  });
  if(!activeModules){
    el.innerHTML = "<p class='module-empty'>Aucun module activé. Ouvrez la configuration pour en sélectionner.</p>";
  }
}
