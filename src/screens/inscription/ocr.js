/* ============================================================================
   GESCOLA · Lecture OCR (Tesseract.js) de l'acte de naissance
   ============================================================================ */

// Charge Tesseract.js à la demande (nécessite une connexion internet côté navigateur).
function loadTesseract(){
  return new Promise((resolve, reject) => {
    if(window.Tesseract){ resolve(window.Tesseract); return; }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () => reject(new Error("Moteur de lecture indisponible (connexion internet requise)."));
    document.head.appendChild(script);
  });
}

// Heuristiques de repérage des champs sur un acte de naissance camerounais type.
function extractCivilStateFromText(text){
  const t = text.replace(/\r/g, " ").replace(/[ \t]+/g, " ");
  const out = {};

  let m = t.match(/NOM[S]?\s*[:\-]?\s*([A-ZÀ-Ü][A-ZÀ-Ü'\- ]{1,40})/i);
  if(m) out.nom = m[1].trim();

  m = t.match(/PR[EÉ]NOM[S]?\s*[:\-]?\s*([A-ZÀ-Üa-zà-ü][A-ZÀ-Üa-zà-ü'\- ]{1,40})/i);
  if(m) out.prenom = m[1].trim();

  m = t.match(/N[ée]\(?e?\)?\s+le\s*[:\-]?\s*(\d{1,2}[\/\-. ]\d{1,2}[\/\-. ]\d{2,4})/i)
    || t.match(/DATE\s+DE\s+NAISSANCE\s*[:\-]?\s*(\d{1,2}[\/\-. ]\d{1,2}[\/\-. ]\d{2,4})/i);
  if(m){
    const d = m[1].split(/[\/\-. ]/).map(s => s.trim()).filter(Boolean);
    if(d.length === 3){
      let [j, mo, an] = d;
      if(an.length === 2) an = "20" + an;
      out.date_naissance = an + "-" + mo.padStart(2,"0") + "-" + j.padStart(2,"0");
    }
  }

  m = t.match(/(?:à|LIEU\s+DE\s+NAISSANCE)\s*[:\-]?\s*([A-ZÀ-Üa-zà-ü][A-ZÀ-Üa-zà-ü'\- ]{1,40})/);
  if(m) out.lieu_naissance = m[1].trim();

  m = t.match(/Fils\s+de\s+([A-ZÀ-Üa-zà-ü'\- ]{2,40})\s+et\s+de\s+([A-ZÀ-Üa-zà-ü'\- ]{2,40})/i)
    || t.match(/Fille\s+de\s+([A-ZÀ-Üa-zà-ü'\- ]{2,40})\s+et\s+de\s+([A-ZÀ-Üa-zà-ü'\- ]{2,40})/i);
  if(m){ out.pere = m[1].trim(); out.mere = m[2].trim(); }

  return out;
}
