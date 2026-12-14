/* ============================================================================
   GESCOLA · SHA-256 synchrone, sel, base64 (mots de passe jamais stockés en clair)
   ============================================================================ */

/* ---- SHA-256 synchrone (UTF-8) : le mot de passe n'est jamais stocké en clair pour l'authentification ---- */
let _SHA_K = null, _SHA_H = null;
function sha256Hex(msg){
  if(!_SHA_K){
    _SHA_K = []; _SHA_H = [];
    for(let c = 2; _SHA_K.length < 64; c++){
      let prime = true;
      for(let d = 2; d*d <= c; d++){ if(c % d === 0){ prime = false; break; } }
      if(!prime) continue;
      if(_SHA_H.length < 8) _SHA_H.push(Math.floor((Math.sqrt(c) % 1) * 4294967296));
      _SHA_K.push(Math.floor((Math.cbrt(c) % 1) * 4294967296));
    }
  }
  const K = _SHA_K, rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const data = new TextEncoder().encode(msg), l = data.length;
  const total = ((l + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total); buf.set(data); buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor(l * 8 / 4294967296));
  dv.setUint32(total - 4, (l * 8) >>> 0);
  const H = _SHA_H.slice(), w = new Array(64);
  for(let off = 0; off < total; off += 64){
    for(let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i*4);
    for(let i = 16; i < 64; i++){
      const s0 = rotr(w[i-15],7) ^ rotr(w[i-15],18) ^ (w[i-15] >>> 3);
      const s1 = rotr(w[i-2],17) ^ rotr(w[i-2],19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
    }
    let a=H[0], b=H[1], c=H[2], d=H[3], e=H[4], f=H[5], g=H[6], h=H[7];
    for(let i = 0; i < 64; i++){
      const S1 = rotr(e,6) ^ rotr(e,11) ^ rotr(e,25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a,2) ^ rotr(a,13) ^ rotr(a,22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h=g; g=f; f=e; e=(d + t1) | 0; d=c; c=b; b=a; a=(t1 + t2) | 0;
    }
    H[0]=(H[0]+a)|0; H[1]=(H[1]+b)|0; H[2]=(H[2]+c)|0; H[3]=(H[3]+d)|0;
    H[4]=(H[4]+e)|0; H[5]=(H[5]+f)|0; H[6]=(H[6]+g)|0; H[7]=(H[7]+h)|0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
function hashPassword(pw, salt){
  let h = sha256Hex(salt + ":" + pw);
  for(let i = 0; i < 3000; i++) h = sha256Hex(h + salt + pw);
  return h;
}
function randomSalt(){
  const a = new Uint8Array(16);
  if(window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for(let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, x => x.toString(16).padStart(2, "0")).join("");
}
function b64enc(s){ let bin = ""; new TextEncoder().encode(s).forEach(x => bin += String.fromCharCode(x)); return btoa(bin); }
function b64dec(s){ return new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))); }
