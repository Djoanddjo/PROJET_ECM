use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Meta {
    pub request_id: Option<String>,
}

/// Enveloppe standard : { "data": ..., "meta": { "request_id": ... } }
#[derive(Debug, Serialize)]
pub struct Envelope<T: Serialize> {
    pub data: T,
    pub meta: Meta,
}

impl<T: Serialize> Envelope<T> {
    pub fn new(data: T, request_id: Option<String>) -> Self {
        Self { data, meta: Meta { request_id } }
    }
}

#[derive(Debug, Serialize)]
pub struct PageMeta {
    pub page: u32,
    pub per_page: u32,
    pub total: u64,
    pub total_pages: u32,
    pub request_id: Option<String>,
}

/// Réponse paginée : { "data": [...], "meta": { page, per_page, total, total_pages } }
#[derive(Debug, Serialize)]
pub struct PageEnvelope<T: Serialize> {
    pub data: Vec<T>,
    pub meta: PageMeta,
}

impl PageMeta {
    pub fn new(page: u32, per_page: u32, total: u64) -> Self {
        let per = per_page.max(1) as u64;
        Self { page, per_page, total, total_pages: total.div_ceil(per) as u32, request_id: None }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn total_pages_rounds_up() {
        assert_eq!(PageMeta::new(1, 20, 120).total_pages, 6);
        assert_eq!(PageMeta::new(1, 20, 121).total_pages, 7);
        assert_eq!(PageMeta::new(1, 20, 0).total_pages, 0);
    }
}
