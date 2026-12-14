/* Fond d'écran de l'application (tous thèmes) :
   - si l'établissement a une image configurée : cette image est le fond d'écran (plein écran),
     avec par-dessus les éléments 3D lumineux (Babylon.js, fond transparent) ;
   - sinon : décor 3D lumineux complet (ciel, sol brillant, circuits).
   La page de connexion garde son propre canvas ; l'accueil (3 catégories) utilise le décor par défaut. */
(function(){
  function ctx(){
    const p = (location.hash || "#/").replace(/^#\/?/, "").split("/");
    let cat = null;
    if(p[0] === "login") cat = p[1];
    else if(p[0]){ try{ const s = getSession(); cat = s && s.cat; }catch(e){} }
    let img = "";
    if(cat && typeof DATA !== "undefined" && DATA[cat]){ try{ img = getIdentity(cat).image || ""; }catch(e){} }
    return {login:p[0] === "login", img:img};
  }
  function wall(img){
    let w = document.getElementById("wallpaper");
    if(!img){ if(w) w.remove(); document.body.classList.remove("has-wall"); return; }
    if(!w){ w = document.createElement("div"); w.id = "wallpaper"; w.setAttribute("aria-hidden", "true"); document.body.insertBefore(w, document.body.firstChild); }
    const css = 'url("' + img.replace(/"/g, "%22") + '")';
    if(w.dataset.src !== img){ w.style.backgroundImage = css; w.dataset.src = img; }
    document.body.classList.add("has-wall");
  }
  function sync(){
    const c = ctx();
    wall(c.img);
    let cv = document.getElementById("bgCanvas");
    const want = !c.login && typeof BABYLON !== "undefined" && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    if(want){
      if(!cv){ cv = document.createElement("canvas"); cv.id = "bgCanvas"; cv.setAttribute("aria-hidden", "true"); document.body.insertBefore(cv, document.body.firstChild); }
      if(!bgSceneStart(cv, true)){ cv.remove(); cv = null; }
    } else { bgSceneStop(); if(cv) cv.remove(); cv = null; }
    document.body.classList.toggle("bg3d-on", !c.login && (!!cv || !!c.img));
  }
  const later = () => setTimeout(sync, 0);
  window.addEventListener("hashchange", later); window.addEventListener("load", later); document.addEventListener("DOMContentLoaded", later);
  window.refreshBg3d = sync;
})();
