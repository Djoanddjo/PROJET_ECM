/* ============================================================================
   GESCOLA · Page générique d'un module
   ============================================================================ */

/* ---- page module ---- */
function renderModule(sectionKey, subKey, idx){
  const s = DATA[sectionKey];
  if(!s){ goHome(); return; }
  let modules, parentLabel, parentHash, stats;

  if(s.subs){
    const sub = s.subs[subKey];
    if(!sub){ navigate("#/section/" + sectionKey); return; }
    modules = sub.modules;
    parentLabel = getContent(sectionKey + "_label") + " — " + getContent("sub_" + subKey + "_label");
    parentHash = "#/section/" + sectionKey + "/" + subKey;
    stats = sub.stats;
  } else {
    modules = s.modules;
    parentLabel = getContent(sectionKey + "_label");
    parentHash = "#/section/" + sectionKey;
    stats = s.stats;
  }

  const m = modules[idx];
  if(!m){ navigate(parentHash); return; }

  const contentKey = (subKey || sectionKey);
  const translatedTitle = getContent("module_" + contentKey + "_" + idx + "_title");
  const translatedDesc = getContent("module_" + contentKey + "_" + idx + "_desc");

  const crumbs = [
    {label:tp("Accueil"), hash:"#/"},
    {label:getContent(sectionKey + "_label"), hash: s.subs ? "#/section/" + sectionKey : parentHash},
  ];
  if(s.subs){ crumbs.push({label:getContent("sub_" + subKey + "_label"), hash:parentHash}); }
  crumbs.push({label:translatedTitle, hash:null});
  renderBreadcrumb(document.getElementById("breadcrumbModule"), crumbs);

  document.getElementById("backFromModule").onclick = () => goBack(parentHash);
  document.getElementById("moduleIdxBadge").textContent = parentLabel + " · Module " + pad(idx+1) + " / " + pad(modules.length);
  document.getElementById("moduleTitle").textContent = translatedTitle;
  document.getElementById("moduleDesc").textContent = translatedDesc;

  // mini-stats : on reprend 3 indicateurs de la catégorie parente, en les affichant tels quels
  const miniEl = document.getElementById("moduleMiniStats");
  miniEl.innerHTML = "";
  stats.slice(0,3).forEach(st => {
    const d = document.createElement("div");
    d.className = "mini-stat";
    d.innerHTML = "<span class='val'>" + st.val + "</span><span class='lbl'>" + st.lbl + "</span>";
    miniEl.appendChild(d);
  });

  document.getElementById("moduleTable").innerHTML = mockRows(sectionKey, idx);

  const features = descToFeatures(translatedDesc, translatedTitle);
  const key = moduleKey(sectionKey, subKey, idx);
  const state = getFeatureState(key, features.length);

  const featEl = document.getElementById("moduleFeatures");
  const activateAllBtn = document.getElementById("activateAllBtn");

  function renderFeatureList(){
    featEl.innerHTML = "";
    features.forEach((f, i) => {
      const li = document.createElement("li");
      li.textContent = f;
      li.className = state[i] ? "active" : "";
      li.setAttribute("role", "link");
      li.setAttribute("aria-pressed", state[i] ? "true" : "false");
      const featureHash = subKey
        ? "#/feature/" + sectionKey + "/" + subKey + "/" + idx + "/" + i
        : "#/feature/" + sectionKey + "/" + idx + "/" + i;
      li.addEventListener("click", () => navigate(featureHash));
      featEl.appendChild(li);
    });
    updateActivateAllBtn();
  }

  function updateActivateAllBtn(){
    const allActive = state.every(Boolean);
    activateAllBtn.textContent = allActive ? tp("Toutes activées ✓") : tp("Activer tout");
    activateAllBtn.disabled = allActive;
  }

  renderFeatureList();

  activateAllBtn.onclick = () => {
    for(let i=0;i<state.length;i++){ state[i] = true; }
    renderFeatureList();
    showToast(t("module_toast_all_enabled") + " « " + translatedTitle + " » " + t("module_toast_all_enabled_suffix"));
  };

  showScreen("screen-module");
}
