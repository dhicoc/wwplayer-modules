// 山楂4K（小山）WWPlayer 影视内容模块
// 迁移自 TVBox / FongMi Python 站源（ECDH P-256 + HKDF-SHA256 + HMAC-SHA256 + AES-256-GCM）
// 宿主契约：WWPlayer 契约 7；纯标准 JS 实现，无外部依赖。

var WidgetMetadata = {
  id: "shanzha.4k.catalog",
  title: "山楂4K",
  description: "山楂4K 影视内容来源，支持分类浏览、筛选、搜索、多线路详情与按集实时取票最高画质优先起播。",
  version: "1.0.0",
  author: "Migrated from Shanzha4K Spider",
  detailCacheDuration: 60,
  globalParams: [
    {
      name: "apiBase",
      title: "接口地址",
      type: "string",
      required: true,
      defaultValue: "http://43.248.128.122:578"
    },
    {
      name: "deviceId",
      title: "设备标识（留空自动生成）",
      type: "string",
      defaultValue: ""
    }
  ],
  modules: [
    {
      id: "catalog",
      title: "山楂 影视片库",
      type: "media_list",
      functionName: "loadCatalog",
      params: [
        {
          name: "typeId",
          title: "频道",
          type: "enumeration",
          defaultValue: "2",
          enumOptions: [
            { title: "电影", value: "1" },
            { title: "连续剧", value: "2" },
            { title: "综艺", value: "3" },
            { title: "动漫", value: "4" },
            { title: "短剧", value: "20" },
            { title: "少儿", value: "21" },
            { title: "漫剧", value: "22" },
            { title: "纪录片", value: "23" }
          ]
        },
        {
          name: "sort",
          title: "排序",
          type: "enumeration",
          defaultValue: "",
          enumOptions: [
            { title: "默认", value: "" },
            { title: "最热", value: "hits" },
            { title: "评分", value: "score" }
          ]
        },
        {
          name: "area",
          title: "地区",
          type: "enumeration",
          defaultValue: "",
          enumOptions: [
            { title: "全部", value: "" },
            { title: "内地", value: "内地" },
            { title: "中国香港", value: "中国香港" },
            { title: "中国台湾", value: "中国台湾" },
            { title: "美国", value: "美国" },
            { title: "韩国", value: "韩国" },
            { title: "日本", value: "日本" },
            { title: "英国", value: "英国" },
            { title: "法国", value: "法国" },
            { title: "泰国", value: "泰国" },
            { title: "印度", value: "印度" }
          ]
        },
        {
          name: "year",
          title: "年份",
          type: "enumeration",
          defaultValue: "",
          enumOptions: [
            { title: "全部", value: "" },
            { title: "2026", value: "2026" },
            { title: "2025", value: "2025" },
            { title: "2024", value: "2024" },
            { title: "2023", value: "2023" },
            { title: "2022", value: "2022" },
            { title: "2021", value: "2021" },
            { title: "2020", value: "2020" },
            { title: "2019", value: "2019" },
            { title: "2018", value: "2018" },
            { title: "2017", value: "2017" },
            { title: "2016", value: "2016" },
            { title: "2015", value: "2015" },
            { title: "2014", value: "2014" },
            { title: "2013", value: "2013" },
            { title: "2012", value: "2012" },
            { title: "2011", value: "2011" },
            { title: "2010", value: "2010" }
          ]
        },
        {
          name: "lang",
          title: "语言",
          type: "enumeration",
          defaultValue: "",
          enumOptions: [
            { title: "全部", value: "" },
            { title: "国语", value: "国语" },
            { title: "英语", value: "英语" },
            { title: "日语", value: "日语" },
            { title: "韩语", value: "韩语" },
            { title: "粤语", value: "粤语" }
          ]
        },
        { name: "page", type: "page", startPage: 1 },
        { name: "count", type: "count", defaultValue: 20 }
      ]
    },
    {
      id: "categories",
      title: "频道分类",
      type: "category",
      functionName: "loadCategories"
    }
  ],
  search: {
    id: "search",
    title: "山楂搜索",
    type: "search",
    functionName: "searchCatalog",
    params: [
      { name: "keyword", title: "关键词", type: "search", required: true },
      { name: "page", type: "page", startPage: 1 }
    ]
  }
};

// ---------------- 协议常量 ----------------
var MINO_UA = "okhttp/4.12.0";
var MINO_APP_VERSION = "1.0.13";
var MINO_VERSION_CODE = "13";
var MINO_DEVICE_RISK = "5";
var MINO_APP_VERIFY_SIGN = "9D3F7BAD0E160DD63437A1D3267AE87C426700E376D505809E1055BBA42C15E9";
var MINO_DEFAULT_HOST = "http://43.248.128.122:578";
var MINO_STORAGE_OPTIONS = "shanzha-source-options";
var MINO_STORAGE_SESSION = "shanzha-session";
var MINO_STORAGE_DETAIL_PREFIX = "shanzha-vod-lines:";

var MINO_CLASSES = [
  { id: "1", name: "电影", params: { typeId: "1" } },
  { id: "2", name: "连续剧", params: { typeId: "2" } },
  { id: "3", name: "综艺", params: { typeId: "3" } },
  { id: "4", name: "动漫", params: { typeId: "4" } },
  { id: "20", name: "短剧", params: { typeId: "20" } },
  { id: "21", name: "少儿", params: { typeId: "21" } },
  { id: "22", name: "漫剧", params: { typeId: "22" } },
  { id: "23", name: "纪录片", params: { typeId: "23" } }
];

// ---------------- 字节与编码工具 ----------------
var _utf8Encoder = new TextEncoder();
var _utf8Decoder = new TextDecoder("utf-8");

function utf8Bytes(str) {
  return _utf8Encoder.encode(String(str));
}

function bytesToUtf8(bytes) {
  return _utf8Decoder.decode(bytes);
}

function bytesToHex(bytes) {
  var out = "";
  for (var i = 0; i < bytes.length; i++) {
    out += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
  }
  return out;
}

function hexToBytes(hex) {
  var clean = String(hex || "").trim();
  var out = new Uint8Array(clean.length >> 1);
  for (var i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes) {
  var bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  var clean = String(b64 || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  while (clean.length % 4 !== 0) clean += "=";
  var bin = atob(clean);
  var out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(arrays) {
  var total = 0;
  for (var i = 0; i < arrays.length; i++) total += arrays[i].length;
  var out = new Uint8Array(total);
  var offset = 0;
  for (var j = 0; j < arrays.length; j++) {
    out.set(arrays[j], offset);
    offset += arrays[j].length;
  }
  return out;
}

function randomHex(length) {
  var chars = "0123456789abcdef";
  var out = "";
  for (var i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * 16)];
  }
  return out;
}

// ---------------- SHA-256 / HMAC-SHA256 / HKDF-SHA256 ----------------
var SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function sha256(bytes) {
  var len = bytes.length;
  var bitLenHi = Math.floor(len / 0x20000000);
  var bitLenLo = (len << 3) >>> 0;
  var paddedLen = ((len + 9 + 63) & ~63);
  var buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[len] = 0x80;
  var view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  var w = new Uint32Array(64);

  for (var offset = 0; offset < paddedLen; offset += 64) {
    for (var i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (var j = 16; j < 64; j++) {
      var s0 = ((w[j - 15] >>> 7) | (w[j - 15] << 25)) ^ ((w[j - 15] >>> 18) | (w[j - 15] << 14)) ^ (w[j - 15] >>> 3);
      var s1 = ((w[j - 2] >>> 17) | (w[j - 2] << 15)) ^ ((w[j - 2] >>> 19) | (w[j - 2] << 13)) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
    }
    var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (var k = 0; k < 64; k++) {
      var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      var ch = (e & f) ^ (~e & g);
      var temp1 = (h + S1 + ch + SHA256_K[k] + w[k]) >>> 0;
      var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  var out = new Uint8Array(32);
  var outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false); outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false); outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false); outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false); outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256(keyBytes, msgBytes) {
  var blockKey = keyBytes.length > 64 ? sha256(keyBytes) : keyBytes;
  var ipad = new Uint8Array(64);
  var opad = new Uint8Array(64);
  ipad.fill(0x36);
  opad.fill(0x5c);
  for (var i = 0; i < blockKey.length; i++) {
    ipad[i] ^= blockKey[i];
    opad[i] ^= blockKey[i];
  }
  return sha256(concatBytes([opad, sha256(concatBytes([ipad, msgBytes]))]));
}

function hkdfSha256(ikm, salt, info, length) {
  var prk = hmacSha256(salt, ikm);
  var chunks = [];
  var total = 0;
  var prev = new Uint8Array(0);
  var counter = 1;
  while (total < length) {
    prev = hmacSha256(prk, concatBytes([prev, info, new Uint8Array([counter])]));
    chunks.push(prev);
    total += prev.length;
    counter++;
  }
  return concatBytes(chunks).slice(0, length);
}

// ---------------- MD5 (用于 parse_api 的 {md5} 占位符) ----------------
var MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];
var MD5_K = new Uint32Array(64);
for (var _mi = 0; _mi < 64; _mi++) {
  MD5_K[_mi] = Math.floor(Math.abs(Math.sin(_mi + 1)) * 0x100000000) >>> 0;
}

function md5Hex(str) {
  var bytes = utf8Bytes(str);
  var len = bytes.length;
  var paddedLen = ((len + 9 + 63) & ~63);
  var buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[len] = 0x80;
  var view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, (len << 3) >>> 0, true);
  view.setUint32(paddedLen - 4, Math.floor(len / 0x20000000), true);

  var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  var M = new Uint32Array(16);

  for (var offset = 0; offset < paddedLen; offset += 64) {
    for (var i = 0; i < 16; i++) M[i] = view.getUint32(offset + i * 4, true);
    var A = a0, B = b0, C = c0, D = d0;
    for (var j = 0; j < 64; j++) {
      var F, g;
      if (j < 16) { F = (B & C) | (~B & D); g = j; }
      else if (j < 32) { F = (D & B) | (~D & C); g = (5 * j + 1) % 16; }
      else if (j < 48) { F = B ^ C ^ D; g = (3 * j + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * j) % 16; }
      F = (F + A + MD5_K[j] + M[g]) >>> 0;
      A = D; D = C; C = B;
      var s = MD5_S[j];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }

  var out = new Uint8Array(16);
  var outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true); outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true); outView.setUint32(12, d0, true);
  return bytesToHex(out);
}

// ---------------- P-256 (secp256r1) ECDH ----------------
var P256_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
var P256_A = P256_P - 3n;
var P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
var P256_GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n;
var P256_GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n;

function modP(a) {
  var r = a % P256_P;
  return r >= 0n ? r : r + P256_P;
}

function modInv(a, m) {
  var t = 0n, newT = 1n;
  var r = m, newR = ((a % m) + m) % m;
  while (newR !== 0n) {
    var q = r / newR;
    var tmpT = t - q * newT; t = newT; newT = tmpT;
    var tmpR = r - q * newR; r = newR; newR = tmpR;
  }
  if (r > 1n) throw new Error("ECDH 模逆计算失败。");
  return t < 0n ? t + m : t;
}

function ecAdd(p1, p2) {
  if (!p1) return p2;
  if (!p2) return p1;
  var x1 = p1[0], y1 = p1[1], x2 = p2[0], y2 = p2[1];
  if (x1 === x2 && modP(y1 + y2) === 0n) return null;
  var lam;
  if (x1 === x2 && y1 === y2) {
    lam = modP((3n * x1 * x1 + P256_A) * modInv(modP(2n * y1), P256_P));
  } else {
    lam = modP((y2 - y1) * modInv(modP(x2 - x1), P256_P));
  }
  var x3 = modP(lam * lam - x1 - x2);
  var y3 = modP(lam * (x1 - x3) - y1);
  return [x3, y3];
}

function ecMul(k, pt) {
  var r = null;
  var addend = pt;
  var n = k;
  while (n > 0n) {
    if (n & 1n) r = ecAdd(r, addend);
    addend = ecAdd(addend, addend);
    n >>= 1n;
  }
  return r;
}

function bigIntToBytes(n, size) {
  var hex = n.toString(16);
  if (hex.length > size * 2) throw new Error("大整数超出预期字节长度。");
  while (hex.length < size * 2) hex = "0" + hex;
  return hexToBytes(hex);
}

function bytesToBigInt(bytes) {
  if (!bytes.length) return 0n;
  return BigInt("0x" + bytesToHex(bytes));
}

function ecKeypair() {
  var d = 0n;
  while (d <= 0n || d >= P256_N) {
    d = BigInt("0x" + randomHex(64)) % P256_N;
  }
  var pt = ecMul(d, [P256_GX, P256_GY]);
  var pub = concatBytes([new Uint8Array([4]), bigIntToBytes(pt[0], 32), bigIntToBytes(pt[1], 32)]);
  return { d: d, pub: pub };
}

function ecSharedSecret(d, peerBytes) {
  if (!peerBytes || peerBytes.length !== 65 || peerBytes[0] !== 4) {
    throw new Error("服务端公钥格式无效。");
  }
  var x = bytesToBigInt(peerBytes.slice(1, 33));
  var y = bytesToBigInt(peerBytes.slice(33, 65));
  var pt = ecMul(d, [x, y]);
  if (!pt) throw new Error("ECDH 共享密钥计算失败。");
  return bigIntToBytes(pt[0], 32);
}

// ---------------- AES-256-GCM 解密 ----------------
function aesXt(a) {
  return (a & 0x80) ? (((a << 1) ^ 0x1b) & 0xff) : (a << 1);
}

function aesGmul(a, b) {
  var r = 0;
  for (var i = 0; i < 8; i++) {
    if (b & 1) r ^= a;
    b >>= 1;
    a = aesXt(a);
  }
  return r;
}

var AES_SBOX = (function() {
  var exp = new Uint8Array(512);
  var log = new Uint8Array(256);
  var x = 1;
  for (var i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x ^= aesXt(x);
  }
  for (var j = 255; j < 512; j++) exp[j] = exp[j - 255];
  var sbox = new Uint8Array(256);
  sbox[0] = 0x63;
  for (var k = 1; k < 256; k++) {
    var inv = exp[255 - log[k]];
    var s = inv;
    for (var sh = 1; sh < 5; sh++) s ^= ((inv << sh) | (inv >> (8 - sh))) & 0xff;
    sbox[k] = s ^ 0x63;
  }
  return sbox;
})();

var AES_M2 = new Uint8Array(256);
var AES_M3 = new Uint8Array(256);
for (var _ai = 0; _ai < 256; _ai++) {
  AES_M2[_ai] = aesGmul(_ai, 2);
  AES_M3[_ai] = aesGmul(_ai, 3);
}
var AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36, 0x6c, 0xd8, 0xab];

function aesExpandKey(key) {
  var nk = key.length >> 2;
  var nr = nk + 6;
  var w = new Array(4 * (nr + 1));
  for (var i = 0; i < nk; i++) {
    w[i] = [key[4 * i], key[4 * i + 1], key[4 * i + 2], key[4 * i + 3]];
  }
  for (var j = nk; j < w.length; j++) {
    var t = w[j - 1].slice();
    if (j % nk === 0) {
      t = [AES_SBOX[t[1]], AES_SBOX[t[2]], AES_SBOX[t[3]], AES_SBOX[t[0]]];
      t[0] ^= AES_RCON[(j / nk) - 1];
    } else if (nk > 6 && j % nk === 4) {
      t = [AES_SBOX[t[0]], AES_SBOX[t[1]], AES_SBOX[t[2]], AES_SBOX[t[3]]];
    }
    var prev = w[j - nk];
    w[j] = [prev[0] ^ t[0], prev[1] ^ t[1], prev[2] ^ t[2], prev[3] ^ t[3]];
  }
  return { w: w, nr: nr };
}

function aesEncryptBlock(sched, block) {
  var w = sched.w;
  var nr = sched.nr;
  var st = new Uint8Array(block);
  for (var i = 0; i < 16; i++) st[i] ^= w[i >> 2][i & 3];
  for (var rnd = 1; rnd <= nr; rnd++) {
    for (var s = 0; s < 16; s++) st[s] = AES_SBOX[st[s]];
    var t = st.slice();
    for (var r = 1; r < 4; r++) {
      for (var c = 0; c < 4; c++) {
        st[4 * c + r] = t[4 * ((c + r) % 4) + r];
      }
    }
    if (rnd !== nr) {
      for (var mc = 0; mc < 4; mc++) {
        var b = 4 * mc;
        var a0 = st[b], a1 = st[b + 1], a2 = st[b + 2], a3 = st[b + 3];
        st[b] = AES_M2[a0] ^ AES_M3[a1] ^ a2 ^ a3;
        st[b + 1] = a0 ^ AES_M2[a1] ^ AES_M3[a2] ^ a3;
        st[b + 2] = a0 ^ a1 ^ AES_M2[a2] ^ AES_M3[a3];
        st[b + 3] = AES_M3[a0] ^ a1 ^ a2 ^ AES_M2[a3];
      }
    }
    var rk = 4 * rnd;
    for (var k = 0; k < 16; k++) st[k] ^= w[rk + (k >> 2)][k & 3];
  }
  return st;
}

var GCM_R = 0xe1000000000000000000000000000000n;

function gmul128(x, y) {
  var z = 0n;
  var v = y;
  for (var i = 0; i < 128; i++) {
    if ((x >> BigInt(127 - i)) & 1n) z ^= v;
    v = (v & 1n) ? ((v >> 1n) ^ GCM_R) : (v >> 1n);
  }
  return z;
}

function ghash(h, data) {
  var y = 0n;
  for (var i = 0; i < data.length; i += 16) {
    y = gmul128(y ^ bytesToBigInt(data.slice(i, i + 16)), h);
  }
  return y;
}

function aesGcmDecrypt(keyBytes, iv, cipherWithTag) {
  if (iv.length !== 12 || cipherWithTag.length < 16) {
    throw new Error("AES-GCM 密文长度无效。");
  }
  var sched = aesExpandKey(keyBytes);
  var h = bytesToBigInt(aesEncryptBlock(sched, new Uint8Array(16)));
  var cipher = cipherWithTag.slice(0, cipherWithTag.length - 16);
  var tag = cipherWithTag.slice(cipherWithTag.length - 16);

  var j0 = new Uint8Array(16);
  j0.set(iv, 0);
  j0[15] = 1;

  var counter = j0.slice();
  var out = new Uint8Array(cipher.length);
  var ctrView = new DataView(counter.buffer);

  for (var i = 0; i < cipher.length; i += 16) {
    var nextVal = (ctrView.getUint32(12, false) + 1) >>> 0;
    ctrView.setUint32(12, nextVal, false);
    var ks = aesEncryptBlock(sched, counter);
    var end = Math.min(16, cipher.length - i);
    for (var j = 0; j < end; j++) out[i + j] = cipher[i + j] ^ ks[j];
  }

  var padLen = (16 - (cipher.length % 16)) % 16;
  var ghashBuf = new Uint8Array(cipher.length + padLen + 16);
  ghashBuf.set(cipher, 0);
  var lenView = new DataView(ghashBuf.buffer, cipher.length + padLen, 16);
  var bitLen = BigInt(cipher.length) * 8n;
  lenView.setUint32(8, Number((bitLen >> 32n) & 0xffffffffn), false);
  lenView.setUint32(12, Number(bitLen & 0xffffffffn), false);

  var s = ghash(h, ghashBuf);
  var calc = bytesToBigInt(aesEncryptBlock(sched, j0)) ^ s;
  if (calc !== bytesToBigInt(tag)) {
    throw new Error("AES-GCM 密文认证标签校验失败。");
  }
  return out;
}

// ---------------- 来源配置与会话管理 ----------------
function normalizeBaseUrl(rawBase) {
  var text = String(rawBase || MINO_DEFAULT_HOST).trim();
  var parsed = new URL(text);
  if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error("接口地址必须是有效的 HTTP(S) 来源，且不能包含内嵌凭据。");
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

function resolveOptions(params) {
  var base = normalizeBaseUrl(params && params.apiBase ? params.apiBase : MINO_DEFAULT_HOST);
  var deviceId = String((params && params.deviceId) || "").trim();
  var options = { base: base, deviceId: deviceId };
  Widget.storage.set(MINO_STORAGE_OPTIONS, options);
  return options;
}

function readStoredOptions() {
  var stored = Widget.storage.get(MINO_STORAGE_OPTIONS);
  if (stored && typeof stored === "object" && stored.base) {
    return { base: normalizeBaseUrl(stored.base), deviceId: String(stored.deviceId || "").trim() };
  }
  return { base: MINO_DEFAULT_HOST, deviceId: "" };
}

function parseResponseJson(response, label) {
  if (!response || !response.ok) {
    var status = response ? response.status : "unknown";
    throw new Error(label + "失败：HTTP " + status);
  }
  if (typeof response.data === "string") {
    var trimmed = response.data.trim();
    if (!trimmed) throw new Error(label + "返回空响应。");
    return JSON.parse(trimmed);
  }
  if (response.data && typeof response.data === "object") return response.data;
  throw new Error(label + "未返回有效的 JSON 对象。");
}

function loadValidSession(base, preferredDeviceId) {
  var s = Widget.storage.get(MINO_STORAGE_SESSION);
  if (!s || typeof s !== "object") return null;
  if (s.host !== base) return null;
  if (preferredDeviceId && s.deviceId !== preferredDeviceId) return null;
  if (!s.sessionId || !s.signKeyHex || !s.bodyKeyHex || !s.deviceId) return null;
  if (Number(s.expiresAt || 0) <= Date.now()) return null;
  return s;
}

async function ensureSession(options, forceRenew, forceNewDevice) {
  if (!forceRenew && !forceNewDevice) {
    var cached = loadValidSession(options.base, options.deviceId);
    if (cached) return cached;
  }

  var existing = Widget.storage.get(MINO_STORAGE_SESSION);
  var deviceId;
  if (forceNewDevice) {
    deviceId = randomHex(32);
  } else if (options.deviceId) {
    deviceId = options.deviceId;
  } else if (existing && existing.host === options.base && existing.deviceId) {
    deviceId = existing.deviceId;
  } else {
    deviceId = randomHex(32);
  }

  var kp = ecKeypair();
  var payload = JSON.stringify({
    platform: "android",
    version: MINO_APP_VERSION,
    device_id: deviceId,
    client_pub: bytesToBase64(kp.pub),
    device_brand: "Xiaomi",
    device_manufacturer: "Xiaomi",
    device_model: "MI 8",
    sig_src: "java",
    so_version: 13
  });

  var response = await Widget.http.post(options.base + "/api/v1/security/init", payload, {
    headers: {
      "User-Agent": MINO_UA,
      "Content-Type": "application/json"
    },
    timeout: 15000
  });
  var json = parseResponseJson(response, "安全握手");
  var data = (json && json.data) || {};
  var sid = String(data.session_id || "").trim();
  var serverPubB64 = String(data.server_pub || "").trim();
  if (!sid || !serverPubB64) {
    throw new Error("安全握手缺少 session_id 或 server_pub。");
  }

  var peerPub = base64ToBytes(serverPubB64);
  var secret = ecSharedSecret(kp.d, peerPub);
  var salt = utf8Bytes(sid);
  var signKey = hkdfSha256(secret, salt, utf8Bytes("bwv/apisec/ecdh-signkey/v1"), 32);
  var bodyKey = hkdfSha256(secret, salt, utf8Bytes("bwv/apisec/ecdh-bodykey/v1"), 32);
  var ttlSec = Math.max(60, Number(data.expires_in || 600) - 60);

  var session = {
    host: options.base,
    deviceId: deviceId,
    sessionId: sid,
    signKeyHex: bytesToHex(signKey),
    bodyKeyHex: bytesToHex(bodyKey),
    expiresAt: Date.now() + ttlSec * 1000
  };
  Widget.storage.set(MINO_STORAGE_SESSION, session);
  return session;
}

function buildSortedQuery(queryObj) {
  var pairs = [];
  if (queryObj && typeof queryObj === "object") {
    var keys = Object.keys(queryObj).sort();
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = queryObj[k];
      if (v === undefined || v === null || v === "") continue;
      pairs.push(k + "=" + encodeURIComponent(String(v)));
    }
  }
  return pairs.join("&");
}

async function minoApi(options, path, queryObj, method, bodyText) {
  var httpMethod = String(method || "GET").toUpperCase();
  var rawBody = bodyText ? String(bodyText) : "";
  var bodyBytes = utf8Bytes(rawBody);
  var bodySha = bytesToHex(sha256(bodyBytes));
  var sortedQuery = buildSortedQuery(queryObj);
  var url = options.base + path + (sortedQuery ? "?" + sortedQuery : "");

  var forceRenew = false;
  var forceNewDevice = false;

  for (var attempt = 0; attempt < 2; attempt++) {
    var session = await ensureSession(options, forceRenew, forceNewDevice);
    forceRenew = false;
    forceNewDevice = false;

    var ts = String(Math.floor(Date.now() / 1000));
    var nonce = randomHex(32);
    var signInput = [
      httpMethod, path, sortedQuery, bodySha, ts, nonce,
      session.deviceId, session.sessionId, MINO_APP_VERSION
    ].join("\n");
    var sign = bytesToHex(hmacSha256(hexToBytes(session.signKeyHex), utf8Bytes(signInput)));

    var headers = {
      "User-Agent": MINO_UA,
      "X-Session-Id": session.sessionId,
      "X-Device-Id": session.deviceId,
      "X-Version-Code": MINO_VERSION_CODE,
      "X-Device-Risk": MINO_DEVICE_RISK,
      "app-os": "android",
      "app-api-verify-sign": MINO_APP_VERIFY_SIGN,
      "X-App-Version": MINO_APP_VERSION,
      "X-Timestamp": ts,
      "X-Nonce": nonce,
      "X-Sign": sign,
      "X-Body-Sha256": bodySha
    };
    if (rawBody) {
      headers["Content-Type"] = "application/json; charset=utf-8";
    }

    var response = httpMethod === "POST"
      ? await Widget.http.post(url, rawBody, { headers: headers, timeout: 15000 })
      : await Widget.http.get(url, { headers: headers, timeout: 15000 });

    var json = parseResponseJson(response, "山楂接口 " + path);
    var code = Number(json.code);
    if ((code === 4600 || code === 4601 || code === 401) && attempt === 0) {
      forceRenew = true;
      continue;
    }
    if (code === 4805 && attempt === 0) {
      forceNewDevice = true;
      continue;
    }
    if (code !== 1) {
      throw new Error("山楂接口 " + path + " 返回错误 code=" + json.code + (json.msg ? " (" + json.msg + ")" : ""));
    }

    var data = json.data;
    if (data && typeof data === "object" && Number(data.enc) === 1 && data.payload) {
      var blob = base64ToBytes(data.payload);
      var plain = aesGcmDecrypt(hexToBytes(session.bodyKeyHex), blob.slice(0, 12), blob.slice(12));
      json.data = JSON.parse(bytesToUtf8(plain));
    }
    return json;
  }

  throw new Error("山楂接口 " + path + " 会话刷新后仍失败。");
}

// ---------------- 数据映射 ----------------
function normalizePic(url) {
  var u = String(url || "").trim();
  if (!u) return "";
  while (u.indexOf("&amp;") >= 0) u = u.replace(/&amp;/g, "&");
  // 修复服务端脏数据如 "https://img3.doubanio.comhttps://..."
  var lastHttp = u.lastIndexOf("http://");
  var lastHttps = u.lastIndexOf("https://");
  var cut = Math.max(lastHttp, lastHttps);
  if (cut > 0) u = u.slice(cut);
  if (u.indexOf("//") === 0) return "https:" + u;
  return u;
}

function buildDetailLink(base, vodId, epNum) {
  var link = base + "/api/v1/video/detail?id=" + encodeURIComponent(String(vodId));
  if (epNum !== undefined && epNum !== null) {
    link += "&ep=" + encodeURIComponent(String(epNum));
  }
  return link;
}

function parseDetailLink(link, expectedBase) {
  var parsed = new URL(String(link || ""));
  var expected = new URL(expectedBase);
  if (parsed.origin !== expected.origin) {
    throw new Error("详情链接不属于当前配置的山楂来源。");
  }
  var vodId = String(parsed.searchParams.get("id") || "").trim();
  if (!vodId) throw new Error("详情链接缺少影片 id。");
  var epRaw = parsed.searchParams.get("ep");
  var epNum = epRaw !== null && epRaw !== "" ? Number(epRaw) : undefined;
  return { vodId: vodId, epNum: Number.isInteger(epNum) && epNum > 0 ? epNum : undefined };
}

function inferMediaType(v, fallbackTypeId) {
  var tid = String((v && v.type_id) || fallbackTypeId || "").trim();
  return tid === "1" ? "movie" : "tv";
}

function mapVodItem(v, base, fallbackTypeId) {
  if (!v || typeof v !== "object") return null;
  var vid = String(v.vod_id || "").trim();
  var name = String(v.vod_name || "").trim();
  if (!vid || !name) return null;

  var remarks = String(v.vod_remarks || "").trim();
  if (!remarks) {
    var bits = [];
    if (v.vod_year) bits.push(String(v.vod_year));
    if (v.vod_area) bits.push(String(v.vod_area));
    remarks = bits.join("·");
  }
  if (!remarks && v.vod_score) {
    remarks = "评分" + v.vod_score;
  }

  var rating = Number(v.vod_score || 0);
  return {
    id: "shanzha-" + vid,
    type: "link",
    mediaType: inferMediaType(v, fallbackTypeId),
    title: name,
    posterUrl: normalizePic(v.vod_pic),
    description: remarks,
    releaseDate: String(v.vod_year || "").trim().slice(0, 4),
    rating: Number.isFinite(rating) ? rating : 0,
    link: buildDetailLink(base, vid)
  };
}

function parsePlayLines(vodInfo) {
  var rawLines = Array.isArray(vodInfo.vod_url_with_player) ? vodInfo.vod_url_with_player : [];
  var lines = [];
  for (var i = 0; i < rawLines.length; i++) {
    var line = rawLines[i];
    if (!line || typeof line !== "object") continue;
    var code = String(line.code || "").trim();
    var name = String(line.name || "").trim() || code || ("线路" + (i + 1));
    var rawUrl = String(line.url || "").trim();
    if (!rawUrl) continue;

    var episodes = [];
    var seenTokens = Object.create(null);
    var segs = rawUrl.split("#");
    for (var j = 0; j < segs.length; j++) {
      var seg = segs[j].trim();
      var dollar = seg.indexOf("$");
      if (dollar < 0) continue;
      var epTitle = seg.slice(0, dollar).trim();
      var token = seg.slice(dollar + 1).trim();
      if (!epTitle || !token || seenTokens[token]) continue;
      seenTokens[token] = true;
      episodes.push({ title: epTitle, token: token });
    }
    if (episodes.length) {
      lines.push({ code: code || ("line" + (i + 1)), name: name, episodes: episodes });
    }
  }
  return lines;
}

function buildEpisodeMap(vodId, base, lines) {
  var maxCount = 0;
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].episodes.length > maxCount) maxCount = lines[i].episodes.length;
  }

  var episodeTokens = [];
  var episodes = [];
  for (var idx = 0; idx < maxCount; idx++) {
    var epNum = idx + 1;
    var epTitle = "";
    var sources = [];
    for (var l = 0; l < lines.length; l++) {
      var epEntry = lines[l].episodes[idx];
      if (!epEntry) continue;
      if (!epTitle) epTitle = epEntry.title;
      sources.push({
        lineCode: lines[l].code,
        lineName: lines[l].name,
        epTitle: epEntry.title,
        token: epEntry.token
      });
    }
    if (!sources.length) continue;
    episodeTokens.push({ episodeNumber: epNum, title: epTitle || ("第" + epNum + "集"), sources: sources });
    episodes.push({
      id: "shanzha-" + vodId + "-s1e" + epNum,
      type: "link",
      mediaType: "episode",
      title: epTitle || ("第" + epNum + "集"),
      seasonNumber: 1,
      episodeNumber: epNum,
      link: buildDetailLink(base, vodId, epNum)
    });
  }
  return { maxCount: maxCount, episodes: episodes, episodeTokens: episodeTokens };
}

function parsePeopleList(text, prefix) {
  var raw = String(text || "").trim();
  if (!raw) return [];
  var parts = raw.split(/[,，/、]+/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var name = parts[i].trim();
    if (!name) continue;
    out.push({ id: prefix + "-" + (i + 1), name: name });
  }
  return out;
}

function isExtraFeatureTitle(title) {
  return /(?:特辑|花絮|彩蛋|番外|预告|先导|幕后|采访|片花|精编|抢先看)/i.test(String(title || ""));
}

function isMovieVersionTitle(title) {
  var t = String(title || "").trim();
  if (!t) return false;
  if (/第\s*\d+\s*[集话期]/.test(t) || /^(?:ep?|s\d+e)\s*\d+/i.test(t) || /^\d{1,4}$/.test(t)) return false;
  return /(?:正片|原片|备用|原声|国语|粤语|英语|中字|双语|4k|2k|1080p|720p|hd|bd|tc|ts|蓝光|超清|高清|枪版|未删减|完整版|剧场版)/i.test(t);
}

function detectIsMovie(info, lines) {
  if (String(info.type_id || "") === "1") return true;
  // 若非电影分类（如动漫剧场版/纪录片）但所有线路的非花絮条目都是单正片或电影版本名，也按电影处理
  var hasMultiSeriesEp = false;
  var totalValid = 0;
  var movieLike = 0;
  for (var i = 0; i < lines.length; i++) {
    var eps = (lines[i].episodes || []).filter(function(e) { return !isExtraFeatureTitle(e.title); });
    if (!eps.length) eps = lines[i].episodes || [];
    if (eps.length > 1) {
      var allMovieVer = eps.every(function(e) { return isMovieVersionTitle(e.title); });
      if (!allMovieVer) hasMultiSeriesEp = true;
    }
    for (var j = 0; j < eps.length; j++) {
      totalValid++;
      if (isMovieVersionTitle(eps[j].title)) movieLike++;
    }
  }
  return !hasMultiSeriesEp && totalValid > 0 && movieLike === totalValid;
}

function cleanSeriesLines(lines) {
  return lines.map(function(line) {
    var eps = line.episodes || [];
    var filtered = eps.filter(function(e) { return !isExtraFeatureTitle(e.title); });
    return {
      code: line.code,
      name: line.name,
      episodes: filtered.length ? filtered : eps
    };
  });
}

function buildMovieSources(lines) {
  var sources = [];
  for (var l = 0; l < lines.length; l++) {
    var eps = lines[l].episodes || [];
    if (!eps.length) continue;
    var picked = eps.find(function(e) { return !isExtraFeatureTitle(e.title); }) || eps[0];
    sources.push({
      lineCode: lines[l].code,
      lineName: lines[l].name,
      epTitle: picked.title,
      token: picked.token
    });
  }
  return sources;
}

async function fetchVodDetailRecord(options, vodId) {
  var json = await minoApi(options, "/api/v1/video/detail", { id: vodId }, "GET", "");
  var info = (json.data && json.data.vod_info) || null;
  if (!info || typeof info !== "object") {
    throw new Error("未找到影片详情（vod_id=" + vodId + "）。");
  }
  var lines = parsePlayLines(info);
  var isMovie = detectIsMovie(info, lines);
  var epData;
  if (isMovie) {
    var movieSources = buildMovieSources(lines);
    epData = {
      maxCount: movieSources.length ? 1 : 0,
      episodes: [],
      episodeTokens: movieSources.length
        ? [{ episodeNumber: 1, title: "正片", sources: movieSources }]
        : []
    };
  } else {
    epData = buildEpisodeMap(vodId, options.base, cleanSeriesLines(lines));
  }

  var cachedRecord = {
    host: options.base,
    vodId: String(info.vod_id || vodId),
    title: String(info.vod_name || "").trim(),
    isMovie: isMovie,
    episodeTokens: epData.episodeTokens,
    savedAt: Date.now()
  };
  Widget.storage.set(MINO_STORAGE_DETAIL_PREFIX + vodId, cachedRecord);

  return { info: info, epData: epData, isMovie: isMovie, cachedRecord: cachedRecord };
}

// ---------------- 票据与播放地址解析 ----------------
function decodeTicketData(ticket) {
  var firstPart = String(ticket || "").split(".")[0];
  if (!firstPart) throw new Error("取票结果格式无效。");
  var parsed = JSON.parse(bytesToUtf8(base64ToBytes(firstPart)));
  return (parsed && parsed.data) || {};
}

function buildParseCandidates(host, mediaUrl, parseApi) {
  var api = String(parseApi || "")
    .replace(/\\u00026/g, "&")
    .replace(/\u0002/g, "")
    .replace(/\\u0002/g, "")
    .trim();
  if (!api) return [];
  if (api.indexOf("/") === 0) api = host + api;

  var cands = [];
  if (api.indexOf("{md5}") >= 0) {
    cands.push(api.replace(/\{md5\}/g, md5Hex(mediaUrl)));
    cands.push(api.replace(/\{md5\}/g, encodeURIComponent(mediaUrl)));
  } else {
    cands.push(api + encodeURIComponent(mediaUrl));
  }
  return cands;
}

function isDirectMediaUrl(u) {
  var lower = String(u || "").toLowerCase();
  return /^https?:\/\//.test(lower) && (
    lower.indexOf(".m3u8") >= 0 ||
    lower.indexOf(".mp4") >= 0 ||
    lower.indexOf(".flv") >= 0 ||
    lower.indexOf("cmecloud") >= 0
  );
}

function inferLineQuality(lineName, lineCode, epTitle, parseObj) {
  // 若分集/版本名明确标明枪版/TC/TS，优先判定为标清，避免被线路名“蓝光”误导
  var epStr = String(epTitle || "");
  if (/(?:枪版|抢先|(?:^|[^a-z])(?:tc|ts)(?:[^a-z]|$))/i.test(epStr)) return "标清";

  var candidates = [
    parseObj && parseObj.quality,
    parseObj && parseObj.data && parseObj.data.quality,
    parseObj && parseObj.resolution,
    epTitle,
    lineName,
    lineCode
  ];
  var combined = candidates
    .filter(function(x) { return x !== undefined && x !== null && String(x).trim() !== ""; })
    .map(function(x) { return String(x); })
    .join(" ");

  if (/(?:8k|4320p)/i.test(combined)) return "8K";
  if (/(?:4k|2160p|uhd|臻彩)/i.test(combined)) return "4K";
  if (/(?:2k|1440p)/i.test(combined)) return "2K";
  if (/(?:1080p|fhd|原画|蓝光)/i.test(combined)) return "1080P";
  if (/(?:720p|超清|高清)/i.test(combined)) return "720P";
  if (/(?:^|[^a-z])hd(?:[^a-z]|$)/i.test(combined)) return "720P";
  if (/(?:480p)/i.test(combined)) return "480P";
  if (/(?:360p|标清)/i.test(combined)) return "标清";

  var codeLower = String(lineCode || "").toLowerCase();
  if (codeLower === "youku") return "1080P";
  if (codeLower === "qiyi") return "720P";
  if (codeLower === "qq" || codeLower === "mgtv" || codeLower === "bilibili") return "4K";
  return "高清";
}

function qualityRank(quality, lineName, lineCode, mediaUrl) {
  var q = String(quality || "").toUpperCase();
  var score = 10;
  if (q === "8K") score = 800;
  else if (q === "4K") score = 400;
  else if (q === "2K") score = 300;
  else if (q === "1080P") score = 200;
  else if (q === "720P") score = 150;
  else if (q === "480P") score = 100;
  else if (q === "高清") score = 80;
  else if (q === "标清") score = 40;

  // 同画质内：优先推荐线路、直链/MP4 稳定快开线路（加分远小于画质档位差，绝不越级）
  if (String(lineName || "").indexOf("推荐") >= 0) score += 10;
  var code = String(lineCode || "").toLowerCase();
  if (code === "duanju") score += 8;
  else if (code === "zijianm3u8") score += 6;
  else if (code === "bfzym3u8" || code === "xiguam3u8") score += 5;
  else if (code === "rose" || code === "youku") score += 3;
  if (/\.mp4(?:$|\?)/i.test(String(mediaUrl || "")) || String(mediaUrl || "").indexOf("cmecloud") >= 0) {
    score += 2;
  }
  return score;
}

async function resolveSingleToken(options, token) {
  var ticketJson = await minoApi(
    options,
    "/api/v1/vod/ticket",
    null,
    "POST",
    JSON.stringify({ token: token })
  );
  var ticket = String((ticketJson.data && ticketJson.data.ticket) || "").trim();
  if (!ticket) throw new Error("取票接口未返回 ticket。");

  var ticketData = decodeTicketData(ticket);
  var rawUrl = String(ticketData.url || "").trim();
  var parseApi = String(ticketData.parse_api || "").trim();
  if (!rawUrl) throw new Error("票据中缺少 url 字段。");

  // 若票据中的 rawUrl 本身已是可播放直链（如 bfzym3u8 / xiguam3u8 的原始 .m3u8），
  // 直接返回直链，避免经过 MCDN 转发壳导致 libmpv / ffprobe 返回 HTTP 400。
  if (isDirectMediaUrl(rawUrl)) {
    return { url: rawUrl, parseObj: null };
  }

  var candidates = buildParseCandidates(options.base, rawUrl, parseApi);
  if (!candidates.length) {
    if (/^https?:\/\//.test(rawUrl)) return { url: rawUrl, parseObj: null };
    throw new Error("票据缺少 parse_api，且原始 url 非 HTTP(S) 播放地址。");
  }

  var lastError = "解析接口未返回可用媒体地址";
  for (var i = 0; i < candidates.length; i++) {
    var target = candidates[i];
    try {
      var res = await Widget.http.get(target, {
        headers: { "User-Agent": MINO_UA },
        timeout: 10000
      });
      if (!res || !res.ok) {
        lastError = "解析接口返回 HTTP " + (res ? res.status : "unknown");
        continue;
      }
      var bodyText = typeof res.data === "string" ? res.data.trim() : JSON.stringify(res.data);
      if (!bodyText) {
        lastError = "解析接口返回空内容";
        continue;
      }
      if (bodyText.charAt(0) === "{") {
        var obj = JSON.parse(bodyText);
        var real = obj.url || (obj.data && obj.data.url) || "";
        if (real && typeof real === "object") real = real.url || "";
        real = String(real || "").trim();
        if (/^https?:\/\//.test(real)) return { url: real, parseObj: obj };
        lastError = "解析接口 JSON 未包含有效 http(s) url";
      } else if (/^https?:\/\//.test(bodyText)) {
        return { url: bodyText.split(/\r?\n/)[0].trim(), parseObj: null };
      } else {
        lastError = "解析接口返回非预期内容";
      }
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
    }
  }
  throw new Error(lastError);
}

// ---------------- WWPlayer 入口函数 ----------------
async function loadCategories() {
  return MINO_CLASSES.map(function(c) {
    return { id: c.id, name: c.name, params: { typeId: c.params.typeId } };
  });
}

async function loadCatalog(params) {
  var options = resolveOptions(params);
  var page = Number(params.page || 1);
  var count = Number(params.count || 20);
  if (!Number.isInteger(page) || page < 1) throw new Error("分页参数 page 必须是正整数。");
  if (!Number.isInteger(count) || count < 1) count = 20;
  if (count > 20) count = 20;

  var typeId = String(params.typeId || "2").trim();
  var query = {
    type_id: typeId,
    page: page,
    page_size: count
  };
  var filterKeys = ["sort", "area", "year", "lang"];
  for (var i = 0; i < filterKeys.length; i++) {
    var k = filterKeys[i];
    var val = String(params[k] || "").trim();
    if (val && val !== "全部" && val !== "默认") query[k] = val;
  }

  var json = await minoApi(options, "/api/v1/category/videos", query, "GET", "");
  var data = json.data;
  if (!data || typeof data !== "object" || !Array.isArray(data.videos)) {
    throw new Error("分类接口响应缺少 videos 数组。");
  }
  var out = [];
  for (var j = 0; j < data.videos.length; j++) {
    var mapped = mapVodItem(data.videos[j], options.base, typeId);
    if (mapped) out.push(mapped);
  }
  return out;
}

async function searchCatalog(params) {
  var options = resolveOptions(params);
  var keyword = String(params.keyword || "").trim();
  if (!keyword) throw new Error("请输入搜索关键词。");
  var page = Number(params.page || 1);
  if (!Number.isInteger(page) || page < 1) throw new Error("分页参数 page 必须是正整数。");

  var json = await minoApi(options, "/api/v1/search", { page: page, page_size: 20, wd: keyword }, "GET", "");
  var data = json.data;
  if (!data || typeof data !== "object" || !Array.isArray(data.hits)) {
    throw new Error("搜索接口响应缺少 hits 数组。");
  }
  var kwLow = keyword.toLowerCase();
  var hits = data.hits.slice().sort(function(a, b) {
    var aHit = a && String(a.vod_name || "").toLowerCase().indexOf(kwLow) >= 0 ? 0 : 1;
    var bHit = b && String(b.vod_name || "").toLowerCase().indexOf(kwLow) >= 0 ? 0 : 1;
    return aHit - bHit;
  });
  var out = [];
  for (var i = 0; i < hits.length; i++) {
    var mapped = mapVodItem(hits[i], options.base, "");
    if (mapped) out.push(mapped);
  }
  return out;
}

async function resolveEpisodeSources(options, vodId, targetEpisode, throwOnAllFailed) {
  if (!targetEpisode || !Array.isArray(targetEpisode.sources) || !targetEpisode.sources.length) {
    return [];
  }
  await ensureSession(options, false, false);

  var settled = await Promise.allSettled(
    targetEpisode.sources.map(function(src) {
      return resolveSingleToken(options, src.token).then(function(resObj) {
        var quality = inferLineQuality(src.lineName, src.lineCode, src.epTitle, resObj.parseObj);
        return {
          id: "shanzha-" + vodId + "-e" + targetEpisode.episodeNumber + "-" + src.lineCode,
          name: src.lineName + (src.epTitle ? " · " + src.epTitle : ""),
          url: resObj.url,
          quality: quality,
          headers: { "User-Agent": MINO_UA },
          _rank: qualityRank(quality, src.lineName, src.lineCode, resObj.url)
        };
      });
    })
  );

  var resolved = [];
  var errors = [];
  for (var i = 0; i < settled.length; i++) {
    if (settled[i].status === "fulfilled") {
      resolved.push(settled[i].value);
    } else {
      var err = settled[i].reason;
      errors.push(targetEpisode.sources[i].lineName + ": " + (err && err.message ? err.message : String(err)));
    }
  }

  if (!resolved.length && errors.length && throwOnAllFailed) {
    throw new Error("所有线路解析失败：" + errors.join("；"));
  }

  resolved.sort(function(a, b) { return b._rank - a._rank; });
  return resolved.map(function(item, idx) {
    return {
      id: item.id,
      name: item.name,
      url: item.url,
      quality: item.quality,
      headers: item.headers,
      isDefault: idx === 0
    };
  });
}

async function loadDetail(link) {
  var options = readStoredOptions();
  var parsed = parseDetailLink(link, options.base);
  var fetched = await fetchVodDetailRecord(options, parsed.vodId);
  var info = fetched.info;
  var epData = fetched.epData;
  var isMovie = fetched.isMovie;

  var vodId = String(info.vod_id || parsed.vodId);
  var title = String(info.vod_name || "").trim();
  var rating = Number(info.vod_score || 0);
  var detail = {
    id: "shanzha-" + vodId,
    type: "link",
    mediaType: isMovie ? "movie" : "tv",
    title: title,
    posterUrl: normalizePic(info.vod_pic),
    description: String(info.vod_content || info.vod_blurb || info.vod_remarks || "").trim(),
    releaseDate: String(info.vod_year || "").trim().slice(0, 4),
    rating: Number.isFinite(rating) ? rating : 0,
    link: buildDetailLink(options.base, vodId),
    credits: {
      cast: parsePeopleList(info.vod_actor, "cast-" + vodId),
      directors: parsePeopleList(info.vod_director, "dir-" + vodId)
    }
  };

  if (isMovie) {
    var movieEp = epData.episodeTokens[0];
    if (movieEp) {
      var movieSources = await resolveEpisodeSources(options, vodId, movieEp, false);
      if (movieSources.length) {
        detail.playSources = movieSources;
      }
    }
  } else if (epData.episodes.length) {
    detail.seasons = [
      {
        id: "shanzha-" + vodId + "-s1",
        title: "全集",
        seasonNumber: 1,
        episodes: epData.episodes
      }
    ];
    if (parsed.epNum) {
      var targetEp = epData.episodes.find(function(ep) { return ep.episodeNumber === parsed.epNum; });
      if (targetEp) {
        detail.id = targetEp.id;
        detail.mediaType = "episode";
        detail.seasonNumber = targetEp.seasonNumber;
        detail.episodeNumber = targetEp.episodeNumber;
        detail.link = targetEp.link;
        var epTokenRec = epData.episodeTokens.find(function(t) { return t.episodeNumber === parsed.epNum; });
        if (epTokenRec) {
          var epSources = await resolveEpisodeSources(options, vodId, epTokenRec, false);
          if (epSources.length) {
            detail.playSources = epSources;
          }
        }
      }
    } else if (epData.episodeTokens[0]) {
      // 剧集总览页仅预解析默认首集线路并挂在首集上（绝不复制到其他集），确保详情页资源栏立即可见
      var firstSources = await resolveEpisodeSources(options, vodId, epData.episodeTokens[0], false);
      if (firstSources.length) {
        epData.episodes[0].playSources = firstSources;
      }
    }
  }

  return detail;
}

function extractVodTarget(params, base) {
  var vodId = "";
  var epNum;

  if (params && params.link) {
    var parsed = parseDetailLink(params.link, base);
    vodId = parsed.vodId;
    epNum = parsed.epNum;
  }

  if (!vodId && params && params.id) {
    var idText = String(params.id).trim();
    var epMatch = /^shanzha-([^-]+)-s(\d+)e(\d+)$/.exec(idText);
    if (epMatch) {
      vodId = epMatch[1];
      epNum = Number(epMatch[3]);
    } else if (idText.indexOf("shanzha-") === 0) {
      vodId = idText.slice(8);
    } else {
      vodId = idText;
    }
  }

  if (epNum === undefined && params) {
    var candidateEp = params.episodeNumber !== undefined ? params.episodeNumber : params.episode;
    if (candidateEp !== undefined && candidateEp !== null && candidateEp !== "") {
      var n = Number(candidateEp);
      if (Number.isInteger(n) && n > 0) epNum = n;
    }
  }

  return { vodId: vodId, epNum: epNum };
}

async function loadResource(params) {
  var options = resolveOptions(params);
  var target = extractVodTarget(params, options.base);
  if (!target.vodId) return [];

  var record = Widget.storage.get(MINO_STORAGE_DETAIL_PREFIX + target.vodId);
  if (!record || record.host !== options.base || !Array.isArray(record.episodeTokens)) {
    var fetched = await fetchVodDetailRecord(options, target.vodId);
    record = fetched.cachedRecord;
  }

  if (!record.episodeTokens.length) return [];

  var targetEpisode;
  if (record.isMovie) {
    targetEpisode = record.episodeTokens[0];
  } else {
    if (!target.epNum) {
      throw new Error("请先选择具体的分集后再解析播放资源。");
    }
    targetEpisode = record.episodeTokens.find(function(item) {
      return item.episodeNumber === target.epNum;
    });
    if (!targetEpisode) return [];
  }

  return resolveEpisodeSources(options, target.vodId, targetEpisode, true);
}
