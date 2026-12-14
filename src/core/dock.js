/* Dock flottant (thème Ice Néon) : raccourcis vers les écrans existants, aucune nouvelle fonction. */
(function(){
  const ICON = {
    home:"<svg viewBox='0 0 24 24'><path d='M3 11l9-8 9 8'/><path d='M5 10v10h5v-6h4v6h5V10'/></svg>",
    cfg:"<svg viewBox='0 0 24 24'><circle cx='12' cy='12' r='3'/><path d='M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2L10 21h4l.6-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z'/></svg>",
    orb:"<svg viewBox='0 0 24 24'><path d='M12 3l8 4.5v9L12 21l-8-4.5v-9z'/><path d='M12 12l8-4.5M12 12v9M12 12L4 7.5'/></svg>",
    adm:"<svg viewBox='0 0 24 24'><rect x='3' y='3' width='7' height='9' rx='2'/><rect x='14' y='3' width='7' height='5' rx='2'/><rect x='14' y='12' width='7' height='9' rx='2'/><rect x='3' y='16' width='7' height='5' rx='2'/></svg>",
    set:"<svg viewBox='0 0 24 24'><circle cx='12' cy='8' r='4'/><path d='M4 21c1-4 4.5-6 8-6s7 2 8 6'/></svg>"
  };
  function build(){
    let d = document.getElementById("iceDock");
    if(!d){ d = document.createElement("nav"); d.id = "iceDock"; d.setAttribute("aria-label","Navigation rapide"); document.body.appendChild(d); }
    const s = typeof getSession === "function" ? getSession() : null;
    if(!s){ d.hidden = true; return; }
    d.hidden = false; const h = location.hash || "#/";
    const items = [["#/section/" + s.cat, ICON.home, "Catalogues", "section/"], ["#/admin-config/" + s.cat, ICON.cfg, "Configuration avancée", "admin-config"], ["#/edu", ICON.orb, "EduCloud 3D", "edu", "orb"], ["#/admin/" + s.cat, ICON.adm, "Tableau de bord", "admin/"], ["#/parametres", ICON.set, "Paramètres", "parametres"]];
    const _items = orgIsAdmin() ? items : items.filter(i => i[3] === "section/" || i[3] === "parametres");
    d.innerHTML = _items.map(i => "<a href='" + i[0] + "' title='" + i[2] + "' aria-label='" + i[2] + "' class='" + (i[4] || "") + ((i[3] ? h.indexOf("#/" + i[3]) === 0 : h === "#/") ? " on" : "") + "'>" + i[1] + "</a>").join("");
  }
  window.addEventListener("hashchange", build); window.addEventListener("load", build); document.addEventListener("DOMContentLoaded", build);
  window.refreshIceDock = build;
})();
