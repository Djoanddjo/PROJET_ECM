/* ============================================================================
   GESCOLA · Configuration — étape « Identité de l'établissement »
   Champs (stockés dans configuration[niveau].fields) :
     id-nom · id-logo · id-email · id-contacts · id-c1/c2/c3 · id-image · id-welcome
   ============================================================================ */

const COLOR_PRESETS = [
  {nom:"Nuit & Or",         c:["#1b2742", "#c9a24b", "#3aa0ff"]},
  {nom:"Forêt & Or",        c:["#1f4d36", "#d6b657", "#3fd07a"]},
  {nom:"Bordeaux & Sable",  c:["#5a1f2b", "#e0b36a", "#ff6a55"]},
  {nom:"Océan",             c:["#0f3d5c", "#7fd1e8", "#3aa0ff"]},
  {nom:"Violet & Argent",   c:["#3a2a5c", "#c9ced8", "#a68bff"]},
  {nom:"Ardoise & Cuivre",  c:["#263238", "#e0965f", "#4db6ac"]}
];

const _cfgV = (fields, k) => cfgEsc(fields[k] || "");
const _cfgLbl = (txt, inner) => "<label class='cfg-field'><span class='cfg-field-label'>" + txt + "</span>" + inner + "</label>";
function _cfgImgBox(fields, k, title, hint){
  return "<div class='cfg-field cfg-upload' data-upload='" + k + "'>" +
      "<span class='cfg-field-label'>" + title + "</span>" +
      "<div class='cfg-upload-row'>" +
        "<div class='cfg-upload-preview' data-preview='" + k + "'><span>Aucun fichier</span></div>" +
        "<div class='cfg-upload-actions'>" +
          "<label class='cfg-btn'>Choisir une image<input type='file' accept='image/png,image/jpeg,image/webp' data-file='" + k + "' hidden></label>" +
          "<small>" + hint + "</small>" +
        "</div>" +
      "</div>" +
      "<input type='hidden' data-config-field='" + k + "' value='" + _cfgV(fields, k) + "'>" +
    "</div>";
}

/** Configuration de base (première utilisation) : nom, logo, image, site, numéro, slogan. */
function cfgIdentityBasicHtml(fields){
  return "<div class='cfg-fields cfg-identity'>" +
    _cfgLbl("Nom de l'établissement", "<input type='text' data-config-field='id-nom' value='" + _cfgV(fields, "id-nom") + "' required autocomplete='off' maxlength='120'>") +
    _cfgImgBox(fields, "id-logo", "Logo de l'établissement", "PNG, JPEG ou WebP · redimensionné automatiquement") +
    _cfgImgBox(fields, "id-image", "Image de l'établissement (affichée au centre de la page de bienvenue)", "Photo de façade, de campus… · 1280 px max") +
    _cfgLbl("Site web de l'établissement", "<input type='text' inputmode='url' data-config-field='id-site' value='" + _cfgV(fields, "id-site") + "' placeholder='www.exemple.cm' autocomplete='off' maxlength='160'>") +
    _cfgLbl("Numéro de l'établissement", "<input type='tel' data-config-field='id-tel' value='" + _cfgV(fields, "id-tel") + "' placeholder='+237 6XX XX XX XX' autocomplete='off' maxlength='40'>") +
    _cfgLbl("Slogan de l'établissement (à définir manuellement)", "<input type='text' data-config-field='id-slogan' value='" + _cfgV(fields, "id-slogan") + "' placeholder='Votre devise' autocomplete='off' maxlength='140'>") +
  "</div>";
}

/** Identité complémentaire, modifiable depuis le tableau de bord Admin (configuration avancée). */
function cfgIdentityHtml(fields){
  const v = k => _cfgV(fields, k), col = (k, def) => cfgEsc(fields[k] || def);
  const presets = COLOR_PRESETS.map((p, i) =>
    "<button type='button' class='cfg-preset' data-preset='" + i + "' title='" + cfgEsc(p.nom) + "'>" +
      p.c.map(c => "<i style='background:" + c + "'></i>").join("") + "<span>" + cfgEsc(p.nom) + "</span></button>").join("");
  return "<div class='cfg-fields cfg-identity'>" +
    _cfgLbl("Adresse e-mail de l'établissement", "<input type='email' data-config-field='id-email' value='" + v("id-email") + "' autocomplete='off'>") +
    _cfgLbl("Contacts de l'établissement (un numéro ou une adresse par ligne)", "<textarea data-config-field='id-contacts'>" + v("id-contacts") + "</textarea>") +
    "<div class='cfg-field cfg-colors'>" +
      "<span class='cfg-field-label'>Combinaison de couleurs</span>" +
      "<div class='cfg-presets'>" + presets + "</div>" +
      "<div class='cfg-color-row'>" +
        ["c1:Couleur principale:" + DEFAULT_COLORS.c1, "c2:Couleur secondaire:" + DEFAULT_COLORS.c2, "c3:Couleur d'accent:" + DEFAULT_COLORS.c3].map(s => {
          const [k, name, def] = s.split(":");
          return "<label class='cfg-color'><input type='color' data-config-field='id-" + k + "' value='" + col("id-" + k, def) + "'><span>" + name + "</span></label>";
        }).join("") +
      "</div>" +
      "<div class='cfg-color-preview' id='cfgColorPreview'><b>Aperçu</b><span></span><span></span><span></span></div>" +
    "</div>" +
    _cfgLbl("Mot de bienvenue", "<textarea data-config-field='id-welcome'>" + (fields["id-welcome"] ? cfgEsc(fields["id-welcome"]) : cfgEsc(WELCOME_DEFAULT)) + "</textarea>") +
  "</div>";
}

/** Redimensionne une image côté navigateur et renvoie une data-URL. */
function cfgResizeImage(file, maxSide, mime, quality){
  return new Promise((resolve, reject) => {
    if(!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Format non pris en charge (PNG, JPEG ou WebP)."));
    if(file.size > 12 * 1024 * 1024) return reject(new Error("Image trop lourde (12 Mo maximum)."));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const ctx = c.getContext("2d");
      if(mime === "image/jpeg"){ ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL(mime, quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image illisible.")); };
    img.src = url;
  });
}

function cfgWireIdentity(root){
  const fire = el => el.dispatchEvent(new Event("input", {bubbles:true}));
  const hidden = k => root.querySelector("[data-config-field='" + k + "']");

  const paintPreview = k => {
    const box = root.querySelector("[data-preview='" + k + "']"), hk = hidden(k); if(!box || !hk) return; const val = hk.value;
    box.innerHTML = "";
    if(IMG_DATA_RE.test(val)){ const im = document.createElement("img"); im.src = val; im.alt = ""; box.appendChild(im); }
    else box.innerHTML = "<span>Aucun fichier</span>";
  };
  ["id-logo", "id-image"].forEach(paintPreview);

  root.querySelectorAll("[data-file]").forEach(input => input.addEventListener("change", async () => {
    const k = input.dataset.file, f = input.files[0];
    if(!f) return;
    try{
      hidden(k).value = k === "id-logo"
        ? await cfgResizeImage(f, 256, "image/png")
        : await cfgResizeImage(f, 1280, "image/jpeg", 0.82);
      fire(hidden(k)); paintPreview(k);
    }catch(e){ showToast(e.message); }
    input.value = "";
  }));

  const paintColors = () => {
    const sp = root.querySelectorAll("#cfgColorPreview span"); if(!sp.length) return;
    ["id-c1", "id-c2", "id-c3"].forEach((k, i) => { sp[i].style.background = hidden(k).value; });
  };
  root.querySelectorAll("[data-preset]").forEach(b => b.addEventListener("click", () => {
    COLOR_PRESETS[+b.dataset.preset].c.forEach((c, i) => { const el = hidden("id-c" + (i + 1)); el.value = c; fire(el); });
    paintColors();
  }));
  ["id-c1", "id-c2", "id-c3"].forEach(k => { const el = hidden(k); if(el) el.addEventListener("input", paintColors); });
  paintColors();
}
