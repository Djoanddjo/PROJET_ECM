/* ============================================================================
   GESCOLA · Table des routes de modules (dépend des modules Supérieur : à charger après eux)
   ============================================================================ */

const MODULE_ROUTE_GROUPS = {
  universite:{prefix:"uni", routes:UNI_SUBTABS.map(([slug]) => slug)},
  cfs:{prefix:"cfs", routes:CFS_SUBTABS.map(([slug]) => slug)},
  autres:{prefix:"autres", routes:AUTRES_SUBTABS.map(([slug]) => slug)}
};
const DIRECT_MODULE_ROUTES = {
  primaire:["inscription","registre","emploi-temps","notes","presences","communication","cantine","transport","bibliotheque","frais","sante","activites"],
  secondaire:["dossier-secondaire","enseignants","series","notes-secondaire","examens","discipline","orientation","frais-secondaire","communication-secondaire","bibliotheque-secondaire","vie-scolaire","stats-secondaire"]
};
function moduleRoute(sectionKey, subKey, idx){
  if(sectionKey === "primaire" && !subKey && DIRECT_MODULE_ROUTES.primaire[idx]) return "#/" + DIRECT_MODULE_ROUTES.primaire[idx];
  if(sectionKey === "secondaire" && !subKey && DIRECT_MODULE_ROUTES.secondaire[idx]) return "#/" + DIRECT_MODULE_ROUTES.secondaire[idx];
  const group = MODULE_ROUTE_GROUPS[subKey];
  if(sectionKey === "superieur" && group && group.routes[idx]) return "#/" + group.prefix + "/" + group.routes[idx];
  return subKey ? "#/module/" + sectionKey + "/" + subKey + "/" + idx : "#/module/" + sectionKey + "/" + idx;
}
function resolveModuleRoute(sessionCategory, parts){
  if(parts[0] === "module" || parts[0] === "feature"){
    const isFeature = parts[0] === "feature";
    const subKey = parts.length === (isFeature ? 5 : 4) ? parts[2] : null;
    const idx = parseInt(parts[parts.length - (isFeature ? 2 : 1)], 10);
    return {sectionKey:parts[1], subKey, idx};
  }
  if(["uni","cfs","autres"].includes(parts[0])){
    const entry = Object.entries(MODULE_ROUTE_GROUPS).find(([, group]) =>
      group.prefix === parts[0] && group.routes.includes(parts[1])
    );
    if(entry) return {sectionKey:"superieur", subKey:entry[0], idx:entry[1].routes.indexOf(parts[1])};
  }
  const categories = sessionCategory
    ? [sessionCategory, ...SECTION_ORDER.filter(category => category !== sessionCategory)]
    : SECTION_ORDER;
  for(const category of categories){
    const idx = DIRECT_MODULE_ROUTES[category]?.indexOf(parts[0]) ?? -1;
    if(idx !== -1) return {sectionKey:category, subKey:null, idx};
  }
  return null;
}
