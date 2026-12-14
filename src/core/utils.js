/* ============================================================================
   GESCOLA · Utilitaires communs (pad, moduleKey, mockRows, showToast…)
   ============================================================================ */

/* =======================================================================
   UTILITAIRES
   ======================================================================= */
function pad(n){ return String(n).padStart(2,"0"); }

// Transforme une description "A, B et C." en 3-4 items de fonctionnalités
function descToFeatures(desc, title){
  let clean = desc.replace(/\.$/, "");
  let parts = clean.split(/,| et /i).map(s => s.trim()).filter(Boolean);
  let features = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1));
  features.push("Recherche, filtres et export du registre « " + title + " »");
  return features;
}

/* ---- état d'activation des fonctionnalités (persiste pendant la session) ---- */
const featureState = {};
function moduleKey(sectionKey, subKey, idx){
  return sectionKey + "|" + (subKey || "") + "|" + idx;
}
function getFeatureState(key, count){
  if(!featureState[key] || featureState[key].length !== count){
    featureState[key] = new Array(count).fill(false);
  }
  return featureState[key];
}

function mockRows(sectionKey, moduleIdx){
  const statuses = [
    {cls:"actif", label:"Actif"},
    {cls:"attente", label:"En attente"},
    {cls:"cloture", label:"Clôturé"},
    {cls:"actif", label:"Actif"}
  ];
  const dates = ["02/07/2026","28/06/2026","19/06/2026","05/06/2026"];
  let rows = "";
  for(let i=0;i<4;i++){
    const n = moduleIdx*4 + i + 1;
    const st = statuses[(moduleIdx+i)%statuses.length];
    rows += "<tr><td>Fiche N° " + pad(n) + "</td><td>" + dates[i] + "</td><td><span class='badge " + st.cls + "'>" + st.label + "</span></td></tr>";
  }
  return "<thead><tr><th>Référence</th><th>Date</th><th>Statut</th></tr></thead><tbody>" + rows + "</tbody>";
}

function showToast(msg){
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove("show"), 2200);
}
