//! Chiffrement authentifié par blocs (AES-256-GCM).
//!
//! Format : `ECMBK1` | id de clé (1 o) | taille de bloc (u32 BE) | préfixe de nonce (8 o) | blocs…
//! Chaque bloc : longueur (u32 BE) | texte chiffré + tag. Nonce = préfixe ‖ compteur (u32 BE).
//! Données authentifiées de chaque bloc : en-tête ‖ compteur ‖ drapeau « dernier bloc » : toute troncature, tout
//! réordonnancement, toute modification ou toute clé erronée fait échouer le déchiffrement.
use std::{
    collections::HashMap,
    io::{Read, Write},
};

use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use ecm_core::error::AppError;
use rand::{rngs::OsRng, RngCore};

const MAGIC: &[u8; 6] = b"ECMBK1";
const HEADER_LEN: usize = 19;
const TAG: usize = 16;
pub const DEFAULT_CHUNK: usize = 1 << 20;
const MAX_CHUNK: usize = 64 << 20;

fn bad(msg: &str) -> AppError {
    AppError::Internal(format!("sauvegarde illisible : {msg}"))
}

/// Trousseau : une clé active (chiffrement) et d'anciennes clés (déchiffrement des sauvegardes plus anciennes → rotation).
#[derive(Clone)]
pub struct KeyRing {
    active_id: u8,
    keys: HashMap<u8, [u8; 32]>,
}

impl KeyRing {
    pub fn new(active_id: u8, key: [u8; 32]) -> Self {
        Self { active_id, keys: HashMap::from([(active_id, key)]) }
    }

    pub fn with_old(mut self, id: u8, key: [u8; 32]) -> Self {
        self.keys.insert(id, key);
        self
    }

    pub fn active_id(&self) -> u8 {
        self.active_id
    }

    /// BACKUP_ENCRYPTION_KEY (64 hex), BACKUP_KEY_ID (défaut 1), BACKUP_OLD_KEYS (`id:hex,id:hex`).
    pub fn from_env() -> Result<Self, AppError> {
        let key = parse_hex_key(&std::env::var("BACKUP_ENCRYPTION_KEY").map_err(|_| AppError::Internal("BACKUP_ENCRYPTION_KEY manquant".into()))?)?;
        let id: u8 = std::env::var("BACKUP_KEY_ID").ok().and_then(|v| v.parse().ok()).unwrap_or(1);
        let mut ring = Self::new(id, key);
        if let Ok(old) = std::env::var("BACKUP_OLD_KEYS") {
            for part in old.split(',').filter(|p| !p.trim().is_empty()) {
                let (i, k) = part.trim().split_once(':').ok_or_else(|| AppError::Internal("BACKUP_OLD_KEYS : format id:hex".into()))?;
                ring = ring.with_old(i.parse().map_err(|_| AppError::Internal("BACKUP_OLD_KEYS : id invalide".into()))?, parse_hex_key(k)?);
            }
        }
        Ok(ring)
    }
}

pub fn parse_hex_key(s: &str) -> Result<[u8; 32], AppError> {
    let s = s.trim();
    if s.len() != 64 || !s.is_ascii() {
        return Err(AppError::Internal("clé de sauvegarde : 64 caractères hexadécimaux attendus (openssl rand -hex 32)".into()));
    }
    let mut out = [0u8; 32];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(&s[2 * i..2 * i + 2], 16).map_err(|_| AppError::Internal("clé de sauvegarde : hexadécimal invalide".into()))?;
    }
    Ok(out)
}

/// Lit jusqu'à `buf.len()` octets (moins seulement en fin de flux).
fn read_fully<R: Read>(r: &mut R, buf: &mut [u8]) -> Result<usize, AppError> {
    let mut n = 0;
    while n < buf.len() {
        match r.read(&mut buf[n..]) {
            Ok(0) => break,
            Ok(k) => n += k,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
            Err(e) => return Err(AppError::Internal(format!("lecture : {e}"))),
        }
    }
    Ok(n)
}

fn aad(header: &[u8], counter: u32, last: bool) -> Vec<u8> {
    let mut a = header.to_vec();
    a.extend(counter.to_be_bytes());
    a.push(last as u8);
    a
}

fn nonce(prefix: &[u8], counter: u32) -> [u8; 12] {
    let mut n = [0u8; 12];
    n[..8].copy_from_slice(prefix);
    n[8..].copy_from_slice(&counter.to_be_bytes());
    n
}

pub fn encrypt_stream<R: Read, W: Write>(ring: &KeyRing, mut r: R, mut w: W, chunk: usize) -> Result<(), AppError> {
    let key = ring.keys[&ring.active_id];
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|e| AppError::Internal(e.to_string()))?;
    let mut prefix = [0u8; 8];
    OsRng.fill_bytes(&mut prefix);
    let mut header = Vec::with_capacity(HEADER_LEN);
    header.extend(MAGIC);
    header.push(ring.active_id);
    header.extend((chunk as u32).to_be_bytes());
    header.extend(prefix);
    let io = |e: std::io::Error| AppError::Internal(format!("écriture : {e}"));
    w.write_all(&header).map_err(io)?;

    let read_chunk = |r: &mut R| -> Result<Vec<u8>, AppError> {
        let mut buf = vec![0u8; chunk];
        let n = read_fully(r, &mut buf)?;
        buf.truncate(n);
        Ok(buf)
    };
    let mut cur = read_chunk(&mut r)?;
    let mut counter: u32 = 0;
    loop {
        let next = read_chunk(&mut r)?;
        let last = next.is_empty();
        let ct = cipher
            .encrypt(Nonce::from_slice(&nonce(&prefix, counter)), Payload { msg: &cur, aad: &aad(&header, counter, last) })
            .map_err(|_| AppError::Internal("chiffrement impossible".into()))?;
        w.write_all(&(ct.len() as u32).to_be_bytes()).map_err(io)?;
        w.write_all(&ct).map_err(io)?;
        if last {
            break;
        }
        cur = next;
        counter = counter.checked_add(1).ok_or_else(|| AppError::Internal("sauvegarde trop volumineuse".into()))?;
    }
    w.flush().map_err(io)
}

fn read_frame<R: Read>(r: &mut R, max: usize) -> Result<Option<Vec<u8>>, AppError> {
    let mut lenb = [0u8; 4];
    match read_fully(r, &mut lenb)? {
        0 => return Ok(None),
        4 => {}
        _ => return Err(bad("fichier tronqué")),
    }
    let len = u32::from_be_bytes(lenb) as usize;
    if !(TAG..=max).contains(&len) {
        return Err(bad("longueur de bloc invalide"));
    }
    let mut buf = vec![0u8; len];
    if read_fully(r, &mut buf)? != len {
        return Err(bad("fichier tronqué"));
    }
    Ok(Some(buf))
}

pub fn decrypt_stream<R: Read, W: Write>(ring: &KeyRing, mut r: R, mut w: W) -> Result<(), AppError> {
    let mut header = [0u8; HEADER_LEN];
    if read_fully(&mut r, &mut header)? != HEADER_LEN || &header[..6] != MAGIC {
        return Err(bad("en-tête invalide"));
    }
    let key = ring.keys.get(&header[6]).ok_or_else(|| AppError::Internal(format!("clé de sauvegarde n°{} absente du trousseau", header[6])))?;
    let chunk = u32::from_be_bytes([header[7], header[8], header[9], header[10]]) as usize;
    if chunk == 0 || chunk > MAX_CHUNK {
        return Err(bad("taille de bloc invalide"));
    }
    let prefix = &header[11..19];
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| AppError::Internal(e.to_string()))?;
    let max = chunk + TAG;

    let mut cur = read_frame(&mut r, max)?.ok_or_else(|| bad("fichier tronqué"))?;
    let mut counter: u32 = 0;
    loop {
        let next = read_frame(&mut r, max)?;
        let last = next.is_none();
        let pt = cipher
            .decrypt(Nonce::from_slice(&nonce(prefix, counter)), Payload { msg: &cur, aad: &aad(&header, counter, last) })
            .map_err(|_| bad("authentification échouée (fichier modifié, tronqué ou mauvaise clé)"))?;
        w.write_all(&pt).map_err(|e| AppError::Internal(format!("écriture : {e}")))?;
        match next {
            Some(n) => {
                cur = n;
                counter = counter.checked_add(1).ok_or_else(|| bad("trop de blocs"))?;
            }
            None => break,
        }
    }
    w.flush().map_err(|e| AppError::Internal(format!("écriture : {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ring() -> KeyRing {
        KeyRing::new(1, [7u8; 32])
    }

    fn enc(data: &[u8], chunk: usize) -> Vec<u8> {
        let mut out = Vec::new();
        encrypt_stream(&ring(), data, &mut out, chunk).unwrap();
        out
    }

    fn dec(data: &[u8], ring: &KeyRing) -> Result<Vec<u8>, AppError> {
        let mut out = Vec::new();
        decrypt_stream(ring, data, &mut out).map(|_| out)
    }

    #[test]
    fn roundtrip_across_chunk_sizes_including_empty_and_exact_multiples() {
        for len in [0usize, 1, 15, 16, 17, 32, 33, 1000] {
            let data: Vec<u8> = (0..len).map(|i| (i % 251) as u8).collect();
            assert_eq!(dec(&enc(&data, 16), &ring()).unwrap(), data, "len {len}");
        }
    }

    #[test]
    fn ciphertext_hides_plaintext_and_differs_each_time() {
        let data = b"Dupont Awa - donnees confidentielles d'eleve".repeat(10);
        let (a, b) = (enc(&data, 64), enc(&data, 64));
        assert_ne!(a, b, "préfixe de nonce aléatoire");
        assert!(!a.windows(6).any(|w| w == b"Dupont"));
        assert_eq!(&a[..6], MAGIC);
    }

    #[test]
    fn tampering_truncation_reordering_and_wrong_key_are_detected() {
        let data: Vec<u8> = (0..96u8).collect(); // 6 blocs pleins : les retraits tombent sur une frontière de bloc
        let good = enc(&data, 16);
        let mut flipped = good.clone();
        flipped[HEADER_LEN + 10] ^= 1;
        assert!(dec(&flipped, &ring()).is_err(), "octet modifié");
        assert!(dec(&good[..good.len() - 1], &ring()).is_err(), "fin tronquée");
        let frame = 4 + 16 + TAG;
        assert!(dec(&good[..good.len() - frame], &ring()).is_err(), "dernier bloc retiré (troncature à la frontière)");
        let mut extended = good.clone();
        extended.extend(&good[HEADER_LEN..HEADER_LEN + frame]);
        assert!(dec(&extended, &ring()).is_err(), "bloc ajouté");
        let mut swapped = good.clone();
        let (a, b) = (HEADER_LEN, HEADER_LEN + frame);
        let first: Vec<u8> = swapped[a..a + frame].to_vec();
        let second: Vec<u8> = swapped[b..b + frame].to_vec();
        swapped[a..a + frame].copy_from_slice(&second);
        swapped[b..b + frame].copy_from_slice(&first);
        assert!(dec(&swapped, &ring()).is_err(), "blocs permutés");
        assert!(dec(&good, &KeyRing::new(1, [8u8; 32])).is_err(), "mauvaise clé");
        assert!(dec(&good, &KeyRing::new(2, [7u8; 32])).is_err(), "identifiant de clé absent");
        assert!(dec(b"pas une sauvegarde du tout", &ring()).is_err());
    }

    #[test]
    fn key_rotation_old_backups_stay_readable() {
        let data = b"avant la rotation".to_vec();
        let old = enc(&data, 16);
        let rotated = KeyRing::new(2, [9u8; 32]).with_old(1, [7u8; 32]);
        assert_eq!(dec(&old, &rotated).unwrap(), data);
        let mut fresh = Vec::new();
        encrypt_stream(&rotated, &data[..], &mut fresh, 16).unwrap();
        assert_eq!(fresh[6], 2, "nouvelles sauvegardes : clé active");
    }

    #[test]
    fn hex_keys() {
        assert!(parse_hex_key(&"ab".repeat(32)).is_ok());
        for bad in ["", "zz", &"ab".repeat(31), &"gg".repeat(32)] {
            assert!(parse_hex_key(bad).is_err());
        }
    }
}
