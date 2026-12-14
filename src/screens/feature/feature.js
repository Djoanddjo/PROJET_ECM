/* ============================================================================
   GESCOLA · Page générique d'une fonctionnalité
   ============================================================================ */

/* ---- page fonctionnalité ---- */
function renderFeature(sectionKey, subKey, moduleIdx, featureIdx){
  const s = DATA[sectionKey];
  if(!s){ goHome(); return; }
  let modules, parentLabel, sectionHash, stats;

  if(s.subs){
    const sub = s.subs[subKey];
    if(!sub){ navigate("#/section/" + sectionKey); return; }
    modules = sub.modules;
    parentLabel = getContent(sectionKey + "_label") + " — " + getContent("sub_" + subKey + "_label");
    sectionHash = "#/section/" + sectionKey + "/" + subKey;
    stats = sub.stats;
  } else {
    modules = s.modules;
    parentLabel = getContent(sectionKey + "_label");
    sectionHash = "#/section/" + sectionKey;
    stats = s.stats;
  }

  const m = modules[moduleIdx];
  if(!m){ navigate(sectionHash); return; }

  const contentKey = (subKey || sectionKey);
  const translatedTitle = getContent("module_" + contentKey + "_" + moduleIdx + "_title");
  const translatedDesc = getContent("module_" + contentKey + "_" + moduleIdx + "_desc");

  const moduleHash = subKey
    ? "#/module/" + sectionKey + "/" + subKey + "/" + moduleIdx
    : "#/module/" + sectionKey + "/" + moduleIdx;

  const features = descToFeatures(translatedDesc, translatedTitle);
  const featureText = features[featureIdx];
  if(featureText === undefined){ navigate(moduleHash); return; }

  const crumbs = [
    {label:tp("Accueil"), hash:"#/"},
    {label:getContent(sectionKey + "_label"), hash: s.subs ? "#/section/" + sectionKey : sectionHash}
  ];
  if(s.subs){ crumbs.push({label:getContent("sub_" + subKey + "_label"), hash:sectionHash}); }
  crumbs.push({label:translatedTitle, hash:moduleHash});
  crumbs.push({label:featureText, hash:null});
  renderBreadcrumb(document.getElementById("breadcrumbFeature"), crumbs);

  document.getElementById("backFromFeature").onclick = () => goBack(moduleHash);
  document.getElementById("featureIdxBadge").textContent =
    parentLabel + " · " + translatedTitle + " · Fonctionnalité " + pad(featureIdx+1) + " / " + pad(features.length);
  document.getElementById("featureTitle").textContent = featureText;
  document.getElementById("featureDesc").textContent =
    t("feature_module_register_status").replace("{0}", translatedTitle);

  const miniEl = document.getElementById("featureMiniStats");
  miniEl.innerHTML = "";
  stats.slice(0,3).forEach(st => {
    const d = document.createElement("div");
    d.className = "mini-stat";
    d.innerHTML = "<span class='val'>" + st.val + "</span><span class='lbl'>" + st.lbl + "</span>";
    miniEl.appendChild(d);
  });

  document.getElementById("featureTable").innerHTML = mockRows(sectionKey, moduleIdx * 7 + featureIdx);

  const key = moduleKey(sectionKey, subKey, moduleIdx);
  const state = getFeatureState(key, features.length);

  function renderStatus(){
    const active = state[featureIdx];
    const block = document.getElementById("featureStatusBlock");
    block.innerHTML =
      "<p style='margin:0 0 14px;font-size:14px;line-height:1.6;color:var(--ink-soft);'>" + t("feature_currently_active").replace("{0}", active ? t("feature_activated") : t("feature_deactivated")) + "</p>" +
      "<button class='btn-activate-all' id='featureToggleBtn'>" +
      (active ? t("feature_deactivate") : t("feature_activate")) + "</button>";
    document.getElementById("featureToggleBtn").addEventListener("click", () => {
      state[featureIdx] = !state[featureIdx];
      renderStatus();
      showToast(t("module_toast_feature_toggled") + " « " + featureText + " » " + t("module_toast_feature_toggled_suffix") + " " + (state[featureIdx] ? t("module_toast_feature_activated") : t("module_toast_feature_deactivated")) + ".");
    });
  }
  renderStatus();

  showScreen("screen-feature");
}
