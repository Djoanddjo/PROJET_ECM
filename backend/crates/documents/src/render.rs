//! Mise en page des documents (reçu, bulletin). Les montants et moyennes sont formatés à la française.
use chrono::NaiveDate;
use rust_decimal::Decimal;

use crate::pdf::PdfBuilder;

pub fn fmt_decimal(d: Decimal) -> String {
    d.to_string().replace('.', ",")
}

/// 175000.00 → « 175 000 FCFA » ; 1234.5 → « 1 234,50 FCFA ».
pub fn fmt_money(d: Decimal) -> String {
    let s = d.round_dp(2).to_string();
    let (int, frac) = s.split_once('.').unwrap_or((s.as_str(), ""));
    let (neg, digits) = int.strip_prefix('-').map(|r| (true, r)).unwrap_or((false, int));
    let mut grouped = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            grouped.push(' ');
        }
        grouped.push(c);
    }
    let frac = if frac.chars().all(|c| c == '0') { String::new() } else { format!(",{frac:0<2}") };
    format!("{}{grouped}{frac} FCFA", if neg { "-" } else { "" })
}

fn date(d: NaiveDate) -> String {
    d.format("%d/%m/%Y").to_string()
}

pub fn method_label(m: &str) -> &str {
    match m {
        "cash" => "Espèces",
        "bank_transfer" => "Virement",
        "mobile_money" => "Mobile money",
        "cheque" => "Chèque",
        other => other,
    }
}

pub struct ReceiptData {
    pub school: String,
    pub receipt_number: String,
    pub paid_on: NaiveDate,
    pub student_name: String,
    pub student_number: String,
    pub invoice_number: String,
    pub invoice_total: Decimal,
    pub amount: Decimal,
    pub method: String,
    pub reference: Option<String>,
    pub cancelled: bool,
}

pub fn render_receipt(r: &ReceiptData) -> Vec<u8> {
    let mut p = PdfBuilder::new();
    p.fill_rect(0.0, 770.0, 595.0, 72.0, 0.15);
    p.text(50.0, 800.0, 22.0, true, "ECM");
    p.text(50.0, 780.0, 11.0, false, &r.school);
    p.text(50.0, 720.0, 20.0, true, if r.cancelled { "REÇU DE PAIEMENT - ANNULÉ" } else { "REÇU DE PAIEMENT" });
    p.text(400.0, 720.0, 12.0, false, &format!("N° {}", r.receipt_number));
    p.line(50.0, 705.0, 545.0, 705.0, 1.0);

    let rows: Vec<(&str, String)> = vec![
        ("Date de paiement", date(r.paid_on)),
        ("Élève", format!("{} ({})", r.student_name, r.student_number)),
        ("Facture", r.invoice_number.clone()),
        ("Total de la facture", fmt_money(r.invoice_total)),
        ("Mode de paiement", method_label(&r.method).to_owned()),
        ("Référence", r.reference.clone().unwrap_or_else(|| "-".into())),
    ];
    let mut y = 675.0;
    for (label, value) in rows {
        p.text(50.0, y, 11.0, false, label);
        p.text(230.0, y, 11.0, true, &value);
        y -= 26.0;
    }
    p.line(50.0, y + 10.0, 545.0, y + 10.0, 0.5);
    p.text(50.0, y - 20.0, 14.0, true, "Montant payé");
    p.text(230.0, y - 20.0, 16.0, true, &fmt_money(r.amount));
    if r.cancelled {
        p.text(50.0, y - 60.0, 12.0, true, "Ce paiement a été annulé : ce reçu n'a plus de valeur.");
    }
    p.text(50.0, 60.0, 8.0, false, "Document généré par ECM - le numéro de reçu est unique et continu.");
    p.finish()
}

pub struct SubjectLine {
    pub label: String,
    pub coefficient: Decimal,
    pub average: Option<Decimal>,
}

pub struct ReportCardData {
    pub school: String,
    pub academic_year: String,
    pub term: String,
    pub class_name: String,
    pub student_name: String,
    pub student_number: String,
    pub subjects: Vec<SubjectLine>,
    pub overall: Option<Decimal>,
    pub rank: Option<u32>,
    pub class_size: usize,
    pub generated_on: NaiveDate,
}

pub fn render_report_card(r: &ReportCardData) -> Vec<u8> {
    let mut p = PdfBuilder::new();
    p.fill_rect(0.0, 770.0, 595.0, 72.0, 0.15);
    p.text(50.0, 800.0, 22.0, true, "ECM");
    p.text(50.0, 780.0, 11.0, false, &r.school);
    p.text(50.0, 725.0, 20.0, true, "BULLETIN DE NOTES");
    p.text(50.0, 703.0, 11.0, false, &format!("{} - {} - Classe {}", r.academic_year, r.term, r.class_name));
    p.line(50.0, 692.0, 545.0, 692.0, 1.0);
    p.text(50.0, 670.0, 13.0, true, &r.student_name);
    p.text(400.0, 670.0, 11.0, false, &format!("Matricule {}", r.student_number));

    let header = |p: &mut PdfBuilder, y: f32| {
        p.fill_rect(50.0, y - 5.0, 495.0, 20.0, 0.88);
        p.text(58.0, y, 10.0, true, "Matière");
        p.text(380.0, y, 10.0, true, "Coef.");
        p.text(450.0, y, 10.0, true, "Moyenne /20");
    };
    let mut y = 635.0;
    header(&mut p, y);
    y -= 24.0;
    for s in &r.subjects {
        if y < 110.0 {
            p.new_page();
            y = 790.0;
            header(&mut p, y);
            y -= 24.0;
        }
        p.text(58.0, y, 10.0, false, &s.label);
        p.text(380.0, y, 10.0, false, &fmt_decimal(s.coefficient));
        p.text(450.0, y, 10.0, false, &s.average.map(fmt_decimal).unwrap_or_else(|| "-".into()));
        p.line(50.0, y - 6.0, 545.0, y - 6.0, 0.25);
        y -= 20.0;
    }
    y -= 14.0;
    p.text(58.0, y, 13.0, true, "Moyenne générale");
    p.text(450.0, y, 13.0, true, &r.overall.map(fmt_decimal).unwrap_or_else(|| "-".into()));
    y -= 22.0;
    if let Some(rank) = r.rank {
        p.text(58.0, y, 11.0, false, &format!("Rang : {rank} / {}", r.class_size));
    }
    p.text(50.0, 60.0, 8.0, false, &format!("Document généré par ECM le {}. Moyennes calculées sur 20 à partir des évaluations publiées ; les absences sont exclues.", date(r.generated_on)));
    p.finish()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> Decimal {
        s.parse().unwrap()
    }

    #[test]
    fn money_and_decimal_formatting() {
        assert_eq!(fmt_money(d("175000.00")), "175 000 FCFA");
        assert_eq!(fmt_money(d("1234.5")), "1 234,50 FCFA");
        assert_eq!(fmt_money(d("999")), "999 FCFA");
        assert_eq!(fmt_money(d("1000000")), "1 000 000 FCFA");
        assert_eq!(fmt_decimal(d("14.20")), "14,20");
    }

    #[test]
    fn documents_render_and_contain_expected_text() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        let rc = render_receipt(&ReceiptData {
            school: "École Acme".into(), receipt_number: "REC-2026-00001".into(), paid_on: today, student_name: "Awa Dupont".into(),
            student_number: "ECM-2026-0001".into(), invoice_number: "INV-2026-00001".into(), invoice_total: d("175000"), amount: d("100000"),
            method: "cash".into(), reference: None, cancelled: true,
        });
        let s = String::from_utf8(rc).unwrap();
        assert!(s.starts_with("%PDF-1.4") && s.contains("REC-2026-00001") && s.contains("100 000 FCFA") && s.contains("ANNUL\\311"));

        let subjects = (0..40).map(|i| SubjectLine { label: format!("Matiere {i}"), coefficient: d("2"), average: Some(d("12.5")) }).collect();
        let bc = render_report_card(&ReportCardData {
            school: "École Acme".into(), academic_year: "2026-2027".into(), term: "Trimestre 1".into(), class_name: "5ème A".into(),
            student_name: "Awa Dupont".into(), student_number: "ECM-2026-0001".into(), subjects, overall: Some(d("14.20")), rank: Some(1), class_size: 30, generated_on: today,
        });
        let s = String::from_utf8(bc).unwrap();
        assert!(s.contains("/Count 2"), "40 matières débordent sur une 2e page");
        assert!(s.contains("14,20") && s.contains("Rang : 1 / 30"));
    }
}
