// 片帝4K（dongpian17.com）WWPlayer 影视内容模块
// 迁移自 TVBox / FongMi Python 站源（HMAC-SHA256 签名 + 两步播放解析）
// 宿主契约：WWPlayer 契约 7；纯标准 JS 实现，无外部依赖。

var WidgetMetadata = {
  id: "piandi.4k.catalog",
  title: "片帝4K",
  description: "片帝4K 影视内容来源，支持分类榜单、搜索、完整分集目录与多线路最高画质优先起播。",
  version: "1.0.0",
  author: "Migrated from Piandi4K Spider",
  detailCacheDuration: 60,
  globalParams: [
    {
      name: "apiBase",
      title: "接口地址",
      type: "string",
      required: true,
      defaultValue: "https://dongpian17.com"
    }
  ],
  modules: [
    {
      id: "catalog",
      title: "片帝 影视片库",
      type: "media_list",
      functionName: "loadCatalog",
      params: [
        {
          name: "kind",
          title: "分类",
          type: "enumeration",
          defaultValue: "all",
          enumOptions: [
            { title: "全部", value: "all" },
            { title: "电影", value: "movie" },
            { title: "剧集", value: "series" },
            { title: "短剧", value: "short_drama" },
            { title: "动漫", value: "anime" },
            { title: "综艺", value: "variety" }
          ]
        },
        {
          name: "window",
          title: "榜单",
          type: "enumeration",
          defaultValue: "day",
          enumOptions: [
            { title: "日榜", value: "day" },
            { title: "周榜", value: "week" },
            { title: "月榜", value: "month" },
            { title: "总榜", value: "total" }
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
    title: "片帝搜索",
    type: "search",
    functionName: "searchCatalog",
    params: [
      { name: "keyword", title: "关键词", type: "search", required: true },
      { name: "page", type: "page", startPage: 1 }
    ]
  }
};

// ---------------- 协议常量 ----------------
var PD_DEFAULT_HOST = "https://dongpian17.com";
var PD_SIGN_KEY = "8b9a908a05eac640e1ee06f52acaa741bfe4ba9e004eeffdbeb635e532e06666";
var PD_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36";
var PD_CLIENT_HEADERS = {
  "x-ai-movie-client-name": "movie-search-frontend",
  "x-ai-movie-client-version": "1.0.0",
  "x-ai-movie-build-version": "dongpiandi-v2026.10.04.1-episode-resume-efd9a7f2e87e-web",
  "x-ai-movie-protocol-version": "2026-07-05.library-v2.playback-v1"
};
var PD_STORAGE_OPTIONS = "piandi-source-options";
var PD_STORAGE_COOKIES = "piandi-cookies";
var PD_STORAGE_DETAIL_PREFIX = "piandi-detail:";

var PD_CATEGORIES = [
  { id: "all", name: "全部", params: { kind: "all" } },
  { id: "movie", name: "电影", params: { kind: "movie" } },
  { id: "series", name: "剧集", params: { kind: "series" } },
  { id: "short_drama", name: "短剧", params: { kind: "short_drama" } },
  { id: "anime", name: "动漫", params: { kind: "anime" } },
  { id: "variety", name: "综艺", params: { kind: "variety" } }
];

// ---------------- 编码与 HMAC-SHA256 ----------------
var _utf8Encoder = new TextEncoder();

function utf8Bytes(str) {
  return _utf8Encoder.encode(String(str));
}

function bytesToHex(bytes) {
  var out = "";
  for (var i = 0; i < bytes.length; i++) {
    out += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
  }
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
  for (var i = 0; i < length; i++) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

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

function hmacSha256Hex(keyStr, msgStr) {
  var keyBytes = utf8Bytes(keyStr);
  var msgBytes = utf8Bytes(msgStr);
  var blockKey = keyBytes.length > 64 ? sha256(keyBytes) : keyBytes;
  var ipad = new Uint8Array(64);
  var opad = new Uint8Array(64);
  ipad.fill(0x36);
  opad.fill(0x5c);
  for (var i = 0; i < blockKey.length; i++) {
    ipad[i] ^= blockKey[i];
    opad[i] ^= blockKey[i];
  }
  return bytesToHex(sha256(concatBytes([opad, sha256(concatBytes([ipad, msgBytes]))])));
}

// ---------------- 来源配置与签名 HTTP ----------------
function cleanText(s) {
  return String(s || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function normalizePic(url) {
  var u = String(url || "").trim();
  if (!u) return "";
  while (u.indexOf("&amp;") >= 0) u = u.replace(/&amp;/g, "&");
  var lastHttp = u.lastIndexOf("http://");
  var lastHttps = u.lastIndexOf("https://");
  var cut = Math.max(lastHttp, lastHttps);
  if (cut > 0) u = u.slice(cut);
  if (u.indexOf("//") === 0) return "https:" + u;
  return u;
}

function normalizeBaseUrl(rawBase) {
  var text = String(rawBase || PD_DEFAULT_HOST).trim();
  var parsed = new URL(text);
  if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error("接口地址必须是有效的 HTTP(S) 来源，且不能包含内嵌凭据。");
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

function resolveOptions(params) {
  var base = normalizeBaseUrl(params && params.apiBase ? params.apiBase : PD_DEFAULT_HOST);
  var options = { base: base };
  Widget.storage.set(PD_STORAGE_OPTIONS, options);
  return options;
}

function readStoredOptions() {
  var stored = Widget.storage.get(PD_STORAGE_OPTIONS);
  if (stored && typeof stored === "object" && stored.base) {
    return { base: normalizeBaseUrl(stored.base) };
  }
  return { base: PD_DEFAULT_HOST };
}

function loadCookies(host) {
  var all = Widget.storage.get(PD_STORAGE_COOKIES);
  if (!all || typeof all !== "object" || all.host !== host || !all.map) return {};
  return all.map;
}

function mergeResponseCookies(host, headers) {
  if (!headers || typeof headers !== "object") return;
  var setCookie = headers["set-cookie"] || headers["Set-Cookie"];
  if (!setCookie) return;
  var list = Array.isArray(setCookie) ? setCookie : [String(setCookie)];
  var map = Object.assign({}, loadCookies(host));
  var changed = false;
  for (var i = 0; i < list.length; i++) {
    var firstPart = String(list[i] || "").split(";")[0];
    var eq = firstPart.indexOf("=");
    if (eq > 0) {
      var k = firstPart.slice(0, eq).trim();
      var v = firstPart.slice(eq + 1).trim();
      if (k) {
        map[k] = v;
        changed = true;
      }
    }
  }
  if (changed) {
    Widget.storage.set(PD_STORAGE_COOKIES, { host: host, map: map });
  }
}

async function pdRequest(options, method, pathQuery, bodyObj, timeoutMs) {
  var httpMethod = String(method || "GET").toUpperCase();
  var ts = String(Date.now());
  var nonce = randomHex(32);
  var signMsg = httpMethod + "\n" + pathQuery + "\n" + ts + "\n" + nonce;
  var sig = hmacSha256Hex(PD_SIGN_KEY, signMsg);

  var headers = Object.assign(
    {
      "User-Agent": PD_UA,
      "Accept": "application/json",
      "x-ai-movie-timestamp": ts,
      "x-ai-movie-nonce": nonce,
      "x-ai-movie-signature": sig
    },
    PD_CLIENT_HEADERS
  );

  var cookies = loadCookies(options.base);
  var cookiePairs = Object.keys(cookies).map(function(k) { return k + "=" + cookies[k]; });
  if (cookiePairs.length) headers["Cookie"] = cookiePairs.join("; ");

  var rawBody = "";
  if (bodyObj !== undefined && bodyObj !== null) {
    rawBody = typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj);
    headers["Content-Type"] = "application/json";
  }

  var url = options.base + pathQuery;
  var timeout = timeoutMs || 15000;
  var response = httpMethod === "POST"
    ? await Widget.http.post(url, rawBody, { headers: headers, timeout: timeout })
    : await Widget.http.get(url, { headers: headers, timeout: timeout });

  if (!response || !response.ok) {
    throw new Error("片帝接口 " + pathQuery + " 失败：HTTP " + (response ? response.status : "unknown"));
  }
  mergeResponseCookies(options.base, response.headers);

  var data = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
  if (!data || typeof data !== "object") {
    throw new Error("片帝接口 " + pathQuery + " 未返回有效 JSON 对象。");
  }
  return data;
}

// ---------------- 数据映射与详情链接 ----------------
function buildDetailLink(base, vid, epNum) {
  var link = base + "/v1/catalog/" + encodeURIComponent(String(vid));
  if (epNum !== undefined && epNum !== null) {
    link += "?ep=" + encodeURIComponent(String(epNum));
  }
  return link;
}

function parseDetailLink(link, expectedBase) {
  var parsed = new URL(String(link || ""));
  var expected = new URL(expectedBase);
  if (parsed.origin !== expected.origin) {
    throw new Error("详情链接不属于当前配置的片帝来源。");
  }
  var prefix = "/v1/catalog/";
  var idx = parsed.pathname.indexOf(prefix);
  if (idx < 0) throw new Error("详情链接格式无效。");
  var vid = decodeURIComponent(parsed.pathname.slice(idx + prefix.length)).replace(/\/+$/, "").trim();
  if (!vid) throw new Error("详情链接缺少影片 id。");
  var epRaw = parsed.searchParams.get("ep");
  var epNum = epRaw !== null && epRaw !== "" ? Number(epRaw) : undefined;
  return { vid: vid, epNum: Number.isInteger(epNum) && epNum > 0 ? epNum : undefined };
}

function inferMediaTypeFromKind(kind, episodeCount) {
  var k = String(kind || "").toLowerCase();
  if (k === "movie") return "movie";
  if (k === "series" || k === "short_drama" || k === "anime" || k === "variety" || k === "tv") return "tv";
  if (Number(episodeCount || 0) > 1) return "tv";
  return "movie";
}

function mapCardItem(card, base, fallbackKind) {
  if (!card || typeof card !== "object" || !card.id) return null;
  var vid = String(card.id).trim();
  var title = cleanText(card.title || card.normalized_title);
  if (!vid || !title) return null;

  var rating = Number(card.rating || card.score || card.douban_score || 0);
  var kind = card.kind || card.media_type || fallbackKind || "";
  return {
    id: "piandi-" + vid,
    type: "link",
    mediaType: inferMediaTypeFromKind(kind, card.episode_count),
    title: title,
    posterUrl: normalizePic(card.poster_url || card.backdrop_url),
    backdropUrl: normalizePic(card.backdrop_url),
    description: cleanText(card.remarks || card.badge || card.update_status || card.summary || ""),
    releaseDate: String(card.year || "").trim().slice(0, 4),
    rating: Number.isFinite(rating) ? rating : 0,
    link: buildDetailLink(base, vid)
  };
}

function parsePeopleList(raw, prefix) {
  var names = [];
  if (Array.isArray(raw)) {
    names = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    names = raw.split(/[,，/、]+/);
  }
  var out = [];
  for (var i = 0; i < names.length; i++) {
    var name = cleanText(names[i]);
    if (!name) continue;
    out.push({ id: prefix + "-" + (i + 1), name: name });
  }
  return out;
}

async function fetchAllEpisodes(options, vid, initialEps, expectedCount) {
  var out = Array.isArray(initialEps) ? initialEps.slice() : [];
  if (!expectedCount || out.length >= expectedCount) return out;
  var offset = out.length;
  for (var i = 0; i < 15; i++) {
    var pageJson = await pdRequest(
      options,
      "GET",
      "/v1/catalog/" + encodeURIComponent(vid) + "/episodes?limit=48&offset=" + offset,
      null,
      12000
    );
    var arr = Array.isArray(pageJson.episodes) ? pageJson.episodes : [];
    if (!arr.length) break;
    out = out.concat(arr);
    var pag = pageJson.episode_pagination || {};
    if (!pag.has_more) break;
    offset += arr.length;
  }
  return out;
}

function isExtraFeatureTitle(title) {
  return /(?:特辑|花絮|彩蛋|番外|预告|先导|幕后|采访|片花|精编|抢先看)/i.test(String(title || ""));
}

async function fetchCatalogRecord(options, vid) {
  var json = await pdRequest(options, "GET", "/v1/catalog/" + encodeURIComponent(vid), null, 15000);
  var card = (json && json.card) || json;
  if (!card || typeof card !== "object") {
    throw new Error("未找到片帝影片详情（id=" + vid + "）。");
  }
  var rawEps = Array.isArray(card.episodes) ? card.episodes : [];
  var need = Number(card.episode_count || 0);
  if (need > rawEps.length) {
    rawEps = await fetchAllEpisodes(options, vid, rawEps, need);
  }

  var kindLower = String(card.kind || card.media_type || "").toLowerCase();
  var isMovie = kindLower === "movie";

  var validRaw = rawEps.filter(function(e) { return e && typeof e === "object" && String(e.token || "").trim(); });
  var nonExtra = validRaw.filter(function(e) {
    return !isExtraFeatureTitle(e.title || e.display_name || "");
  });
  var effectiveRaw = nonExtra.length ? nonExtra : validRaw;

  var episodeTokens = [];
  var episodes = [];
  if (isMovie) {
    if (effectiveRaw.length) {
      var mEp = effectiveRaw[0];
      episodeTokens.push({
        episodeNumber: 1,
        title: cleanText(mEp.title || mEp.display_name || "正片"),
        token: String(mEp.token).trim()
      });
    }
  } else {
    for (var i = 0; i < effectiveRaw.length; i++) {
      var e = effectiveRaw[i];
      var tok = String(e.token || "").trim();
      var epNum = episodeTokens.length + 1;
      var title = cleanText(e.title || e.display_name || "") || ("第" + (e.number || epNum) + "集");
      episodeTokens.push({ episodeNumber: epNum, title: title, token: tok });
      episodes.push({
        id: "piandi-" + vid + "-s1e" + epNum,
        type: "link",
        mediaType: "episode",
        title: title,
        seasonNumber: 1,
        episodeNumber: epNum,
        link: buildDetailLink(options.base, vid, epNum)
      });
    }
  }

  var cached = {
    host: options.base,
    vid: vid,
    title: cleanText(card.title || card.normalized_title),
    isMovie: isMovie,
    episodeTokens: episodeTokens,
    savedAt: Date.now()
  };
  Widget.storage.set(PD_STORAGE_DETAIL_PREFIX + vid, cached);

  return { card: card, episodes: episodes, isMovie: isMovie, cached: cached };
}

// ---------------- 画质匹配与线路排序 ----------------
function inferLineQuality(option, resolvedLine) {
  var fields = [
    resolvedLine && resolvedLine.quality,
    resolvedLine && resolvedLine.resolution,
    resolvedLine && resolvedLine.label,
    option && option.quality,
    option && option.resolution,
    option && option.badge,
    option && option.label,
    option && option.name,
    option && option.provider_id
  ];
  var combined = fields
    .filter(function(x) { return x !== undefined && x !== null && String(x).trim() !== ""; })
    .map(function(x) { return String(x); })
    .join(" ");

  if (/(?:8k|4320p)/i.test(combined)) return "8K";
  if (/(?:4k|2160p|uhd|臻彩)/i.test(combined)) return "4K";
  if (/(?:2k|1440p)/i.test(combined)) return "2K";
  if (/(?:1080p|fhd|原画|蓝光|1080zyk)/i.test(combined)) return "1080P";
  if (/(?:720p|超清|高清|u酷|无尽|如意)/i.test(combined)) return "720P";
  if (/(?:^|[^a-z])hd(?:[^a-z]|$)/i.test(combined)) return "720P";
  if (/(?:480p)/i.test(combined)) return "480P";
  if (/(?:360p|标清|枪版|抢先|(?:^|[^a-z])(?:tc|ts)(?:[^a-z]|$))/i.test(combined)) return "标清";
  return "1080P";
}

function qualityRank(quality, option, mediaUrl) {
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

  // 同画质内：官方线路优先、推荐/直链次之（加分远小于画质档位差，绝不越级）
  var label = String((option && (option.label || option.name)) || "");
  var pid = String((option && option.provider_id) || "").toLowerCase();
  var isOfficial = label.indexOf("官方") >= 0 || pid.indexOf("official") === 0 || pid.indexOf("bytevod") === 0;
  if (isOfficial) score += 12;
  if (label.indexOf("推荐") >= 0 || label.indexOf("秒播") >= 0) score += 5;
  if (/\.mp4(?:$|\?)/i.test(String(mediaUrl || ""))) score += 2;
  return score;
}

function sanitizeHeaders(rawHeaders) {
  var out = { "User-Agent": PD_UA };
  if (rawHeaders && typeof rawHeaders === "object") {
    var keys = Object.keys(rawHeaders);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = rawHeaders[k];
      if (!k || v === undefined || v === null || String(v).trim() === "") continue;
      // 保留合法头，若为跨源完整 Referer 仅保留 origin + '/' 以符合 Chromium 策略
      if (k.toLowerCase() === "referer") {
        try {
          var u = new URL(String(v));
          out["Referer"] = u.origin + "/";
        } catch (_) {}
      } else {
        out[k] = String(v);
      }
    }
  }
  return out;
}

async function resolveLineOption(options, opt, idx) {
  var rawUrl = String((opt && opt.url) || "").trim();
  if (!rawUrl) throw new Error("线路缺少 url。");

  var playUrl = "";
  var resolvedLine = null;
  if (rawUrl.indexOf("resolve://") === 0) {
    var ticket = rawUrl.slice("resolve://".length);
    var r = await pdRequest(options, "POST", "/v1/playback/resolve-line?view=compact", { ticket: ticket }, 10000);
    resolvedLine = (r && r.line) || {};
    playUrl = String(resolvedLine.url || "").trim();
  } else if (/^https?:\/\//.test(rawUrl)) {
    playUrl = rawUrl;
  }

  if (!/^https?:\/\//.test(playUrl)) {
    throw new Error("未解析出有效 HTTP(S) 播放地址。");
  }

  var label = cleanText((opt && (opt.label || opt.name)) || (resolvedLine && resolvedLine.label) || ("线路" + (idx + 1)));
  var quality = inferLineQuality(opt, resolvedLine, playUrl);
  var headers = sanitizeHeaders((resolvedLine && resolvedLine.headers) || (opt && opt.headers));
  var lineId = String((opt && (opt.id || opt.provider_id)) || ("line-" + (idx + 1))).replace(/[^a-zA-Z0-9_-]/g, "_");

  return {
    id: lineId + "-" + (idx + 1),
    name: label,
    url: playUrl,
    quality: quality,
    headers: headers,
    _rank: qualityRank(quality, opt, playUrl)
  };
}

// ---------------- WWPlayer 入口函数 ----------------
async function loadCategories() {
  return PD_CATEGORIES.map(function(c) {
    return { id: c.id, name: c.name, params: { kind: c.params.kind } };
  });
}

async function loadCatalog(params) {
  var options = resolveOptions(params);
  var page = Number(params.page || 1);
  var count = Number(params.count || 20);
  if (!Number.isInteger(page) || page < 1) throw new Error("分页参数 page 必须是正整数。");
  // WWPlayer 发现页默认会传 count=50/60，片帝服务端对 limit>20 易返回 HTTP 503，封顶为 20
  if (!Number.isInteger(count) || count < 1) count = 20;
  if (count > 20) count = 20;

  var kind = String(params.kind || "all").trim();
  var win = String(params.window || "day").trim() || "day";
  var q = "/v1/browse/catalog?sort=trending&window=" + encodeURIComponent(win) +
    "&page=" + page + "&limit=" + count;
  if (kind && kind !== "all") {
    q += "&kind=" + encodeURIComponent(kind);
  }

  var json = await pdRequest(options, "GET", q, null, 15000);
  if (!Array.isArray(json.cards)) {
    throw new Error("片帝目录接口缺少 cards 数组。");
  }
  var out = [];
  for (var i = 0; i < json.cards.length; i++) {
    var mapped = mapCardItem(json.cards[i], options.base, kind);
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

  var q = "/v1/browse/catalog?q=" + encodeURIComponent(keyword) + "&page=" + page + "&limit=20";
  var json = await pdRequest(options, "GET", q, null, 15000);
  if (!Array.isArray(json.cards)) {
    throw new Error("片帝搜索接口缺少 cards 数组。");
  }
  var out = [];
  for (var i = 0; i < json.cards.length; i++) {
    var mapped = mapCardItem(json.cards[i], options.base, "");
    if (mapped) out.push(mapped);
  }
  return out;
}

async function resolvePiandiEpisodeSources(options, vid, targetEp, throwOnAllFailed) {
  if (!targetEp || !targetEp.token) return [];
  var resolveJson = await pdRequest(
    options,
    "GET",
    "/v1/playback/resolve/" + encodeURIComponent(targetEp.token) + "?view=compact",
    null,
    12000
  );
  var lineOptions = Array.isArray(resolveJson.line_options)
    ? resolveJson.line_options.filter(function(x) { return x && typeof x === "object"; })
    : [];
  if (!lineOptions.length) {
    if (throwOnAllFailed) throw new Error("片帝解析接口未返回可用线路。");
    return [];
  }

  var settled = await Promise.allSettled(
    lineOptions.map(function(opt, idx) {
      return resolveLineOption(options, opt, idx);
    })
  );

  var resolved = [];
  var errors = [];
  for (var i = 0; i < settled.length; i++) {
    if (settled[i].status === "fulfilled") {
      resolved.push(settled[i].value);
    } else {
      var err = settled[i].reason;
      var lbl = (lineOptions[i] && lineOptions[i].label) || ("线路" + (i + 1));
      errors.push(lbl + ": " + (err && err.message ? err.message : String(err)));
    }
  }

  if (!resolved.length && errors.length && throwOnAllFailed) {
    throw new Error("所有线路解析失败：" + errors.join("；"));
  }

  resolved.sort(function(a, b) { return b._rank - a._rank; });
  return resolved.map(function(item, idx) {
    return {
      id: "piandi-" + vid + "-e" + targetEp.episodeNumber + "-" + item.id,
      name: item.name + (targetEp.title ? " · " + targetEp.title : ""),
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
  var fetched = await fetchCatalogRecord(options, parsed.vid);
  var card = fetched.card;
  var episodes = fetched.episodes;
  var isMovie = fetched.isMovie;

  var rating = Number(card.rating || card.score || card.douban_score || 0);
  var detail = {
    id: "piandi-" + parsed.vid,
    type: "link",
    mediaType: isMovie ? "movie" : "tv",
    title: cleanText(card.title || card.normalized_title),
    posterUrl: normalizePic(card.poster_url || card.backdrop_url),
    backdropUrl: normalizePic(card.backdrop_url),
    description: cleanText(card.description || card.summary || card.update_status || ""),
    releaseDate: String(card.year || "").trim().slice(0, 4),
    rating: Number.isFinite(rating) ? rating : 0,
    link: buildDetailLink(options.base, parsed.vid),
    credits: {
      cast: parsePeopleList(card.actors, "cast-" + parsed.vid),
      directors: parsePeopleList(card.directors, "dir-" + parsed.vid)
    }
  };

  if (isMovie) {
    var movieEp = fetched.cached.episodeTokens[0];
    if (movieEp) {
      var movieSources = await resolvePiandiEpisodeSources(options, parsed.vid, movieEp, false);
      if (movieSources.length) detail.playSources = movieSources;
    }
  } else if (episodes.length) {
    detail.seasons = [
      {
        id: "piandi-" + parsed.vid + "-s1",
        title: "全集",
        seasonNumber: 1,
        episodes: episodes
      }
    ];
    if (parsed.epNum) {
      var targetEp = episodes.find(function(ep) { return ep.episodeNumber === parsed.epNum; });
      if (targetEp) {
        detail.id = targetEp.id;
        detail.mediaType = "episode";
        detail.seasonNumber = targetEp.seasonNumber;
        detail.episodeNumber = targetEp.episodeNumber;
        detail.link = targetEp.link;
        var epTokenRec = fetched.cached.episodeTokens.find(function(t) { return t.episodeNumber === parsed.epNum; });
        if (epTokenRec) {
          var epSources = await resolvePiandiEpisodeSources(options, parsed.vid, epTokenRec, false);
          if (epSources.length) detail.playSources = epSources;
        }
      }
    } else if (fetched.cached.episodeTokens[0]) {
      var firstSources = await resolvePiandiEpisodeSources(options, parsed.vid, fetched.cached.episodeTokens[0], false);
      if (firstSources.length) episodes[0].playSources = firstSources;
    }
  }
  return detail;
}

function extractTarget(params, base) {
  var vid = "";
  var epNum;

  if (params && params.link) {
    var parsed = parseDetailLink(params.link, base);
    vid = parsed.vid;
    epNum = parsed.epNum;
  }

  if (!vid && params && params.id) {
    var idText = String(params.id).trim();
    var m = /^piandi-(.+)-s(\d+)e(\d+)$/.exec(idText);
    if (m) {
      vid = m[1];
      epNum = Number(m[3]);
    } else if (idText.indexOf("piandi-") === 0) {
      vid = idText.slice(7);
    } else {
      vid = idText;
    }
  }

  if (epNum === undefined && params) {
    var cand = params.episodeNumber !== undefined ? params.episodeNumber : params.episode;
    if (cand !== undefined && cand !== null && cand !== "") {
      var n = Number(cand);
      if (Number.isInteger(n) && n > 0) epNum = n;
    }
  }

  return { vid: vid, epNum: epNum };
}

async function loadResource(params) {
  var options = resolveOptions(params);
  var target = extractTarget(params, options.base);
  if (!target.vid) return [];

  var record = Widget.storage.get(PD_STORAGE_DETAIL_PREFIX + target.vid);
  if (!record || record.host !== options.base || !Array.isArray(record.episodeTokens)) {
    var fetched = await fetchCatalogRecord(options, target.vid);
    record = fetched.cached;
  }
  if (!record.episodeTokens.length) return [];

  var targetEp;
  if (record.isMovie) {
    targetEp = record.episodeTokens[0];
  } else {
    if (!target.epNum) {
      throw new Error("请先选择具体的分集后再解析播放资源。");
    }
    targetEp = record.episodeTokens.find(function(item) {
      return item.episodeNumber === target.epNum;
    });
    if (!targetEp) return [];
  }

  return resolvePiandiEpisodeSources(options, target.vid, targetEp, true);
}
