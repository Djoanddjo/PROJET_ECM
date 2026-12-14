/* ============================================================================
   GESCOLA · Statistiques & rapports (Secondaire)
   ============================================================================ */

/* =======================================================================
   STATISTIQUES & RAPPORTS (Secondaire — Module 11)
   ======================================================================= */
function renderStatsScreen(){
  renderBreadcrumb(document.getElementById("breadcrumbStats"), [
    {label:"Accueil", hash:"#/"},
    {label:"Secondaire", hash:"#/section/secondaire"},
    {label:"Statistiques & rapports", hash:null}
  ]);
  document.getElementById("backFromStats").onclick = () => goBack("#/section/secondaire");
  document.getElementById("statsBadge").textContent = t("secondaire_badge") + " · " + t("module_features");

  const totalEleves = STUDENTS.length;
  const admis = STUDENTS.filter(s => s.statut === "admis").length;
  const payes = PAYMENTS.filter(p => p.statut === "valide").length;
  const sanctions = DISCIPLINE_SANCTIONS.length;
  const main = document.getElementById("statsMain");
  main.innerHTML = [
    {val: totalEleves, lbl:t("stats_students_enrolled")},
    {val: admis, lbl:t("stats_students_admitted")},
    {val: payes, lbl:t("stats_payments_validated")},
    {val: SERIES.length, lbl:t("stats_series_offered")},
    {val: sanctions, lbl:t("stats_disciplinary_measures")},
    {val: CHOIX_SERIES.length, lbl:t("stats_orientation_wishes")}
  ].map(s => "<div class='stat'><span class='val'>" + s.val + "</span><span class='lbl'>" + s.lbl + "</span></div>").join("");

  // effectifs par classe
  const classesBox = document.getElementById("statsClasses");
  const eff = CLASSES_CONFIG.map(c => ({nom:c.classe, n: studentsInClasse(c.classe).length}));
  const maxEff = Math.max(1, ...eff.map(e => e.n));
  classesBox.innerHTML = "<div style='font-family:var(--font-mono);font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-soft);margin-bottom:10px;'>" + t("stats_repartition_classe") + "</div>" +
    eff.map(e => {
      const pct = Math.round((e.n / maxEff) * 100);
      return "<div class='biblio-bar-row'><span class='biblio-label'>" + e.nom + "</span>" +
        "<div class='biblio-bar-track'><div class='biblio-bar-fill' style='width:" + pct + "%;'></div></div>" +
        "<span class='biblio-val'>" + e.n + "</span></div>";
    }).join("");

  // orientation par série
  const seriesBox = document.getElementById("statsSeries");
  if(SERIES.length === 0 && CHOIX_SERIES.length === 0){
    seriesBox.innerHTML = "<p class='regis-empty'>" + t("stats_no_series_configured") + "</p>";
  } else {
    const parSerie = {};
    CHOIX_SERIES.forEach(c => { parSerie[c.serie] = (parSerie[c.serie] || 0) + 1; });
    const serSet = new Set([...SERIES.map(s => s.nom), ...Object.keys(parSerie)]);
    const maxSer = Math.max(1, ...Object.values(parSerie));
    seriesBox.innerHTML = serSet.size
      ? Array.from(serSet).map(nom => {
          const n = parSerie[nom] || 0;
          const pct = Math.round((n / maxSer) * 100);
          return "<div class='biblio-bar-row'><span class='biblio-label'>" + nom + "</span>" +
            "<div class='biblio-bar-track'><div class='biblio-bar-fill' style='width:" + pct + "%;'></div></div>" +
            "<span class='biblio-val'>" + n + "</span></div>";
        }).join("")
      : "<p class='regis-empty'>" + t("regis_no_wishes") + "</p>";
  }

  showScreen("screen-stats");
}
