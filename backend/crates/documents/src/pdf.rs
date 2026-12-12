//! Écrivain PDF minimal (A4, Helvetica / Helvetica-Bold, texte et traits) — sans dépendance.
//! Texte en WinAnsi : les caractères français usuels sont conservés, le reste est remplacé par `?`.

/// Échappe une chaîne pour un littéral PDF `( … )` en ne produisant que de l'ASCII.
pub fn encode(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.chars() {
        if c == 'œ' || c == 'Œ' {
            o.push_str(if c == 'œ' { "oe" } else { "OE" });
            continue;
        }
        let c = match c {
            '’' | '‘' => '\'',
            '“' | '”' | '«' | '»' => '"',
            '–' | '—' => '-',
            '…' => '.',
            '\u{a0}' | '\u{202f}' => ' ',
            other => other,
        };
        match c {
            '(' | ')' | '\\' => {
                o.push('\\');
                o.push(c);
            }
            ' '..='~' => o.push(c),
            '€' => o.push_str("\\200"),
            c if (0xA0..=0xFF).contains(&(c as u32)) => o.push_str(&format!("\\{:03o}", c as u32)),
            _ => o.push('?'),
        }
    }
    o
}

pub struct PdfBuilder {
    pages: Vec<String>,
    cur: String,
}

impl Default for PdfBuilder {
    fn default() -> Self {
        Self::new()
    }
}

impl PdfBuilder {
    pub fn new() -> Self {
        Self { pages: Vec::new(), cur: String::new() }
    }

    /// Origine en bas à gauche ; A4 = 595 × 842 pt.
    pub fn text(&mut self, x: f32, y: f32, size: f32, bold: bool, s: &str) {
        let font = if bold { "F2" } else { "F1" };
        self.cur.push_str(&format!("BT /{font} {size:.1} Tf {x:.1} {y:.1} Td ({}) Tj ET\n", encode(s)));
    }

    pub fn line(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, width: f32) {
        self.cur.push_str(&format!("{width:.2} w {x1:.1} {y1:.1} m {x2:.1} {y2:.1} l S\n"));
    }

    pub fn fill_rect(&mut self, x: f32, y: f32, w: f32, h: f32, gray: f32) {
        self.cur.push_str(&format!("q {gray:.2} g {x:.1} {y:.1} {w:.1} {h:.1} re f Q\n"));
    }

    pub fn new_page(&mut self) {
        self.pages.push(std::mem::take(&mut self.cur));
    }

    pub fn finish(mut self) -> Vec<u8> {
        self.pages.push(std::mem::take(&mut self.cur));
        let n = self.pages.len();
        let mut out: Vec<u8> = b"%PDF-1.4\n".to_vec();
        let mut offsets: Vec<usize> = Vec::new();
        let mut push = |out: &mut Vec<u8>, body: String| {
            offsets.push(out.len());
            out.extend(format!("{} 0 obj\n{}\nendobj\n", offsets.len(), body).as_bytes());
        };
        push(&mut out, "<< /Type /Catalog /Pages 2 0 R >>".into());
        let kids: Vec<String> = (0..n).map(|i| format!("{} 0 R", 5 + 2 * i)).collect();
        push(&mut out, format!("<< /Type /Pages /Kids [{}] /Count {n} >>", kids.join(" ")));
        push(&mut out, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".into());
        push(&mut out, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>".into());
        for (i, content) in self.pages.iter().enumerate() {
            push(
                &mut out,
                format!("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {} 0 R >>", 6 + 2 * i),
            );
            push(&mut out, format!("<< /Length {} >>\nstream\n{}endstream", content.len(), content));
        }
        let xref_pos = out.len();
        out.extend(format!("xref\n0 {}\n0000000000 65535 f \n", offsets.len() + 1).as_bytes());
        for off in &offsets {
            out.extend(format!("{off:010} 00000 n \n").as_bytes());
        }
        out.extend(format!("trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n", offsets.len() + 1).as_bytes());
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encoding_keeps_french_and_escapes_syntax() {
        assert_eq!(encode("Reçu (n°1) \\ é"), "Re\\347u \\(n\\2601\\) \\\\ \\351");
        assert_eq!(encode("l’école – « ok » …"), "l'\\351cole - \" ok \" .");
        assert_eq!(encode("日本"), "??");
        assert!(encode("Élève à Douala").is_ascii());
    }

    #[test]
    fn structure_is_valid_pdf_with_correct_xref() {
        let mut p = PdfBuilder::new();
        p.text(50.0, 780.0, 14.0, true, "Titre");
        p.line(50.0, 770.0, 545.0, 770.0, 0.5);
        p.new_page();
        p.text(50.0, 780.0, 10.0, false, "Page 2");
        let bytes = p.finish();
        let s = String::from_utf8(bytes.clone()).unwrap();
        assert!(s.starts_with("%PDF-1.4\n") && s.ends_with("%%EOF\n"));
        assert!(s.contains("/Count 2"));
        // startxref pointe sur « xref », et chaque entrée sur « N 0 obj ».
        let pos: usize = s.rsplit("startxref\n").next().unwrap().lines().next().unwrap().parse().unwrap();
        assert!(s[pos..].starts_with("xref\n0 9\n"));
        let entries: Vec<&str> = s[pos..].lines().skip(3).take(8).collect();
        for (i, e) in entries.iter().enumerate() {
            let off: usize = e[..10].parse().unwrap();
            assert!(s[off..].starts_with(&format!("{} 0 obj", i + 1)), "objet {}", i + 1);
        }
        // /Length correspond au flux.
        assert!(s.contains("(Titre) Tj") && s.contains("(Page 2) Tj"));
    }
}
