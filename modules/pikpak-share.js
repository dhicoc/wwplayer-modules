// PikPak 分享 WWPlayer 影视内容模块（全深度自动深挖纯视频版）
// 支持在模块设置中导入多条 PikPak 分享链接（每行一条），不管文件夹嵌套几层均自动递归深挖，
// 识别任意格式视频（扩展名 + MIME + file_category），页面仅呈现纯视频卡片、不显示文件夹，
// 支持断点续扫缓存与最高画质/原画优先起播。
// 宿主契约：WWPlayer 契约 7；纯标准 JS 实现，无外部依赖。

var WidgetMetadata = {
  id: "pikpak.share.catalog",
  title: "PikPak 分享",
  description: "支持导入多条 PikPak 分享链接，自动递归深挖任意层级文件夹中的所有视频文件，页面仅呈现纯视频，原画/最高画质优先起播。",
  version: "2.2.5",
  author: "Migrated from PikPak Share Spider",
  detailCacheDuration: 60,
  globalParams: [
    {
      name: "shareLinks",
      title: "PikPak 分享链接（每行一条，可写 名称|链接 或 链接?pwd=提取码）",
      type: "textarea",
      multiline: true,
      required: true,
      defaultValue: ""
    },
    {
      name: "accountUser",
      title: "PikPak 账号（可选，邮箱/手机号；留空走游客模式）",
      type: "string",
      defaultValue: ""
    },
    {
      name: "accountPass",
      title: "PikPak 密码（可选，与账号配合使用）",
      type: "password",
      defaultValue: ""
    },
    {
      name: "refreshToken",
      title: "PikPak Refresh Token（可选，优先于账号密码，更稳定）",
      type: "password",
      defaultValue: ""
    },
    {
      name: "saveMode",
      title: "登录后转存策略（留空账号时无效）",
      type: "enumeration",
      defaultValue: "smart",
      enumOptions: [
        { title: "智能省配额：≤38 分钟纯游客直连，长片才登录转存并滚动清理（推荐）", value: "smart" },
        { title: "总是自动转存并滚动清理", value: "always" },
        { title: "仅带登录态直播（不转存）", value: "none" }
      ]
    }
  ],
  modules: [
    {
      id: "catalog",
      title: "PikPak 分享视频",
      type: "media_list",
      functionName: "loadCatalog",
      params: [
        {
          name: "shareKey",
          title: "指定分享（留空显示全部）",
          type: "string",
          defaultValue: ""
        },
        { name: "page", type: "page", startPage: 1 },
        { name: "count", type: "count", defaultValue: 20 }
      ]
    },
    {
      id: "categories",
      title: "已导入分享",
      type: "category",
      functionName: "loadCategories"
    }
  ],
  search: {
    id: "search",
    title: "PikPak 视频搜索",
    type: "search",
    functionName: "searchCatalog",
    params: [
      { name: "keyword", title: "关键词", type: "search", required: true },
      { name: "page", type: "page", startPage: 1 }
    ]
  }
};

// ---------------- 协议常量 ----------------
var PP_CLIENT_ID = "YNxT9w7GMdWvEOKa";
var PP_WEB_CLIENT_ID = "YUMx5nI8ZU8Ap8pm";
var PP_VERSION = "1.53.2";
var PP_PACKAGE = "com.pikcloud.pikpak";
var PP_ALGOS = [
  "SOP04dGzk0TNO7t7t9ekDbAmx+eq0OI1ovEx",
  "nVBjhYiND4hZ2NCGyV5beamIr7k6ifAsAbl",
  "Ddjpt5B/Cit6EDq2a6cXgxY9lkEIOw4yC1GDF28KrA",
  "VVCogcmSNIVvgV6U+AochorydiSymi68YVNGiz",
  "u5ujk5sM62gpJOsB/1Gu/zsfgfZO",
  "dXYIiBOAHZgzSruaQ2Nhrqc2im",
  "z5jUTBSIpBN9g4qSJGlidNAutX6",
  "KJE2oveZ34du/g1tiimm"
];
// 覆盖所有常见及小众视频扩展名，并结合 PikPak 返回的 mime_type / file_category 联合识别
var PP_VIDEO_EXT_RE = /\.(?:mp4|mkv|avi|mov|ts|m2ts|mts|wmv|flv|f4v|rmvb|rm|webm|m4v|mpg|mpeg|3gp|3g2|vob|ogv|asf|divx|xvid|dat|mxf|hevc|h264|h265)$/i;
var PP_DRIVE_ORIGIN = "https://api-drive.mypikpak.net";
var PP_USER_ORIGIN = "https://user.mypikpak.net";
var PP_STORAGE_SHARES = "pikpak-parsed-shares";
var PP_STORAGE_DEVICE = "pikpak-global-device-v1";
var PP_STORAGE_CAPTCHA = "pikpak-global-captcha-v1";
var PP_STORAGE_SESSION_PREFIX = "pikpak-session:";
var PP_STORAGE_INDEX_PREFIX = "pikpak-vindex-v2:";
var PP_STORAGE_DETAIL_CACHE = "pikpak-detail-cache-v1";
var PP_STORAGE_COOLDOWN = "pikpak-cooldown-until";
var PP_STORAGE_AUTH_CFG = "pikpak-auth-cfg-v1";
var PP_STORAGE_AUTH_TOKEN = "pikpak-auth-token-v1";
var PP_STORAGE_TEMP_STATE = "pikpak-temp-state-v1";
var PP_TEMP_FOLDER_NAME = "WWPlayer_Temp";
var PP_SMART_DURATION_SEC = 38 * 60; // 智能模式：≤38 分钟短片纯游客直连（0 登录、0 转存配额），超过才走登录转存防 416
var PP_TEMP_STALE_MS = 2 * 60 * 60 * 1000; // 2 小时兜底清理残留临时文件
var PP_INDEX_TTL_MS = 24 * 60 * 60 * 1000; // 24 小时缓存已深挖的视频索引，大幅降低重复扫目录频次
var PP_DETAIL_CACHE_TTL_MS = 15 * 60 * 1000; // 15 分钟缓存详情播放地址，避免重复点开刷 file_info
var PP_COOLDOWN_MS = 90 * 1000; // 触发限流/风控后冷却 90 秒，防止继续连发加重风控
var PP_PACE_MIN_MS = 260;
var PP_PACE_JITTER_MS = 140;
var _lastRequestAt = 0;

// ---------------- 编码与哈希 (MD5 + SHA-1) ----------------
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

function sha1Hex(str) {
  var bytes = utf8Bytes(str);
  var len = bytes.length;
  var paddedLen = ((len + 9 + 63) & ~63);
  var buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[len] = 0x80;
  var view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(len / 0x20000000), false);
  view.setUint32(paddedLen - 4, (len << 3) >>> 0, false);

  var h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  var w = new Uint32Array(80);

  for (var offset = 0; offset < paddedLen; offset += 64) {
    for (var i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (var j = 16; j < 80; j++) {
      var x = w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16];
      w[j] = ((x << 1) | (x >>> 31)) >>> 0;
    }
    var a = h0, b = h1, c = h2, d = h3, e = h4;
    for (var k = 0; k < 80; k++) {
      var f, K;
      if (k < 20) { f = (b & c) | (~b & d); K = 0x5a827999; }
      else if (k < 40) { f = b ^ c ^ d; K = 0x6ed9eba1; }
      else if (k < 60) { f = (b & c) | (b & d) | (c & d); K = 0x8f1bbcdc; }
      else { f = b ^ c ^ d; K = 0xca62c1d6; }
      var temp = ((((a << 5) | (a >>> 27)) >>> 0) + f + e + K + w[k]) >>> 0;
      e = d; d = c; c = ((b << 30) | (b >>> 2)) >>> 0; b = a; a = temp;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }

  var out = new Uint8Array(20);
  var outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false); outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false); outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return bytesToHex(out);
}

// ---------------- 多条分享链接解析 ----------------
function parseShareLinksText(rawText) {
  var text = String(rawText || "").trim();
  if (!text) return [];
  var lines = text.split(/\r?\n/);
  var shares = [];
  var seen = Object.create(null);

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line.charAt(0) === "#") continue;

    var customTitle = "";
    var expr = line;
    var pipeIdx = line.indexOf("|");
    if (pipeIdx > 0 && line.indexOf("http", pipeIdx) > pipeIdx) {
      customTitle = line.slice(0, pipeIdx).trim();
      expr = line.slice(pipeIdx + 1).trim();
    } else {
      var commaMatch = /^([^,，]+)[,，]\s*(https?:\/\/.+)$/.exec(line);
      if (commaMatch) {
        customTitle = commaMatch[1].trim();
        expr = commaMatch[2].trim();
      }
    }

    var shareId = "";
    var passCode = "";
    var urlMatch = /\/s\/([A-Za-z0-9_\-]+)/.exec(expr);
    if (urlMatch) {
      shareId = urlMatch[1];
      var pwdQuery = /[?&](?:pwd|pass_code|password)=([^&\s]+)/i.exec(expr);
      if (pwdQuery) {
        try { passCode = decodeURIComponent(pwdQuery[1]).trim(); } catch (_) { passCode = pwdQuery[1].trim(); }
      } else {
        var pwdText = /(?:提取码|密码|pwd)\s*[:：=]?\s*([A-Za-z0-9]{4,12})/i.exec(expr);
        if (pwdText) passCode = pwdText[1].trim();
      }
    } else {
      var dollarParts = expr.split("$$$");
      var candId = dollarParts[0].trim();
      if (/^[A-Za-z0-9_\-]{6,64}$/.test(candId)) {
        shareId = candId;
        if (dollarParts.length > 1) passCode = dollarParts[1].trim();
      }
    }

    if (!shareId || seen[shareId]) continue;
    seen[shareId] = true;
    shares.push({
      shareId: shareId,
      passCode: passCode,
      title: customTitle || ("分享 " + (shares.length + 1) + " (" + shareId.slice(0, 8) + ")")
    });
  }
  return shares;
}

function saveAuthConfigFromParams(params) {
  if (!params || typeof params !== "object") return;
  if (
    params.accountUser === undefined &&
    params.accountPass === undefined &&
    params.refreshToken === undefined &&
    params.saveMode === undefined
  ) {
    return;
  }
  var nextCfg = {
    accountUser: String(params.accountUser || "").trim(),
    accountPass: String(params.accountPass || ""),
    refreshToken: String(params.refreshToken || "").trim().replace(/^['"]+|['"]+$/g, ""),
    saveMode: String(params.saveMode || "smart").trim() || "smart"
  };
  var prev = Widget.storage.get(PP_STORAGE_AUTH_CFG);
  var changed = !prev ||
    prev.accountUser !== nextCfg.accountUser ||
    prev.accountPass !== nextCfg.accountPass ||
    prev.refreshToken !== nextCfg.refreshToken ||
    prev.saveMode !== nextCfg.saveMode;
  Widget.storage.set(PP_STORAGE_AUTH_CFG, nextCfg);
  if (changed) {
    Widget.storage.remove(PP_STORAGE_AUTH_TOKEN);
    Widget.storage.remove(PP_STORAGE_DETAIL_CACHE);
  }
}

function readAuthConfig() {
  var cfg = Widget.storage.get(PP_STORAGE_AUTH_CFG);
  if (!cfg || typeof cfg !== "object") {
    return { accountUser: "", accountPass: "", refreshToken: "", saveMode: "smart" };
  }
  return {
    accountUser: String(cfg.accountUser || "").trim(),
    accountPass: String(cfg.accountPass || ""),
    refreshToken: String(cfg.refreshToken || "").trim().replace(/^['"]+|['"]+$/g, ""),
    saveMode: String(cfg.saveMode || "smart").trim() || "smart"
  };
}

function hasAuthCredentials(cfg) {
  return Boolean(cfg && (cfg.refreshToken || (cfg.accountUser && cfg.accountPass)));
}

function saveSharesFromParams(params) {
  saveAuthConfigFromParams(params);
  var shares = parseShareLinksText(params && params.shareLinks);
  if (shares.length) {
    Widget.storage.set(PP_STORAGE_SHARES, shares);
  }
  return shares;
}

function readStoredShares() {
  var shares = Widget.storage.get(PP_STORAGE_SHARES);
  return Array.isArray(shares) ? shares : [];
}

function findShareConfig(shareId) {
  var shares = readStoredShares();
  for (var i = 0; i < shares.length; i++) {
    if (shares[i] && shares[i].shareId === shareId) return shares[i];
  }
  return { shareId: shareId, passCode: "", title: "PikPak 分享" };
}

// ---------------- PikPak 会话、单设备复用与请求节流 ----------------
function sleep(ms) {
  if (!ms || ms <= 0 || typeof setTimeout !== "function") return Promise.resolve();
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

async function paceRequest() {
  if (_lastRequestAt > 0) {
    var targetGap = PP_PACE_MIN_MS + Math.floor(Math.random() * PP_PACE_JITTER_MS);
    var elapsed = Date.now() - _lastRequestAt;
    if (elapsed < targetGap) {
      await sleep(targetGap - elapsed);
    }
  }
  _lastRequestAt = Date.now();
}

function isRiskControlError(err) {
  var msg = String((err && err.message) || err || "");
  return /(?:HTTP\s*(?:429|403)|rate.?limit|too.?many|captcha|风控|人机|频繁)/i.test(msg);
}

function getCooldownRemainingSec() {
  var until = Number(Widget.storage.get(PP_STORAGE_COOLDOWN) || 0);
  if (until > Date.now()) {
    return Math.ceil((until - Date.now()) / 1000);
  }
  return 0;
}

function triggerCooldown() {
  Widget.storage.set(PP_STORAGE_COOLDOWN, Date.now() + PP_COOLDOWN_MS);
}

function getGlobalDeviceId() {
  var saved = Widget.storage.get(PP_STORAGE_DEVICE);
  if (saved && typeof saved === "string" && /^[a-f0-9]{32}$/.test(saved)) {
    return saved;
  }
  var seed = "wwplayer-pikpak-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  var id = md5Hex(seed);
  Widget.storage.set(PP_STORAGE_DEVICE, id);
  return id;
}

function buildPikPakUA(deviceId) {
  var sha = sha1Hex(deviceId + PP_PACKAGE + "1appkey");
  var sign = "div101." + deviceId + md5Hex(sha);
  return (
    "ANDROID-" + PP_PACKAGE + "/" + PP_VERSION +
    " protocolVersion/200 accesstype/ clientid/" + PP_CLIENT_ID +
    " clientversion/" + PP_VERSION +
    " action_type/ networktype/WIFI sessionid/ deviceid/" + deviceId +
    " providername/NONE devicesign/" + sign +
    " refresh_token/ sdkversion/2.0.6.206003 datetime/" + Date.now() +
    " usrno/ appname/android-" + PP_PACKAGE +
    " session_origin/ grant_type/ appid/ clientip/ devicename/Xiaomi_M2004j7ac" +
    " osversion/13 platformversion/10 accessmode/ devicemodel/M2004J7AC"
  );
}

function loadShareSession(shareId) {
  var deviceId = getGlobalDeviceId();
  var globalCap = Widget.storage.get(PP_STORAGE_CAPTCHA);
  var captchaToken = (globalCap && typeof globalCap === "object" && globalCap.token)
    ? String(globalCap.token)
    : "";
  var cached = Widget.storage.get(PP_STORAGE_SESSION_PREFIX + shareId);
  var passCodeToken = (cached && typeof cached === "object" && cached.passCodeToken)
    ? String(cached.passCodeToken)
    : "";
  return {
    shareId: shareId,
    deviceId: deviceId,
    captchaToken: captchaToken,
    passCodeToken: passCodeToken,
    savedAt: Number((cached && cached.savedAt) || 0)
  };
}

function saveShareSession(session) {
  session.savedAt = Date.now();
  if (session.captchaToken) {
    Widget.storage.set(PP_STORAGE_CAPTCHA, { token: session.captchaToken, savedAt: session.savedAt });
  }
  Widget.storage.set(PP_STORAGE_SESSION_PREFIX + session.shareId, {
    passCodeToken: session.passCodeToken || "",
    savedAt: session.savedAt
  });
  return session;
}

function buildQuery(paramsObj) {
  var sp = new URLSearchParams();
  var keys = Object.keys(paramsObj || {});
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var v = paramsObj[k];
    if (v === undefined || v === null || v === "") continue;
    sp.append(k, String(v));
  }
  return sp.toString();
}

async function ppRequest(session, url, method, bodyObj, allowRetry, customClientId) {
  await paceRequest();
  var httpMethod = String(method || "GET").toUpperCase();
  var isAuthTokenUrl = url.indexOf("/v1/auth/token") >= 0;
  var headers = {
    "Content-Type": "application/json"
  };

  if (isAuthTokenUrl) {
    // /v1/auth/token 换取 access_token 时使用对应 client_id 且不附带随机安卓 X-Device-ID / X-Captcha-Token
    headers["X-Client-ID"] = customClientId || PP_WEB_CLIENT_ID;
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  } else {
    // 所有 Drive API（含个人网盘 /drive/v1/files、/drive/v1/share/restore）统一使用一致的客户端指纹 + X-Captcha-Token，
    // 否则 PikPak 会返回 error_code=9 (captcha_invalid) 误触发风控提示
    headers["X-Client-ID"] = customClientId || PP_CLIENT_ID;
    headers["User-Agent"] = buildPikPakUA(session.deviceId);
    headers["X-Device-ID"] = session.deviceId;
    if (session.captchaToken) {
      headers["X-Captcha-Token"] = session.captchaToken;
    }
    if (session.accessToken && url.indexOf("/v1/auth/") < 0 && url.indexOf("/v1/shield/captcha/") < 0) {
      headers["Authorization"] = "Bearer " + session.accessToken;
    }
  }

  var rawBody = bodyObj !== undefined && bodyObj !== null
    ? (typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj))
    : "";

  var response = httpMethod === "POST"
    ? await Widget.http.post(url, rawBody, { headers: headers, timeout: 15000 })
    : await Widget.http.get(url, { headers: headers, timeout: 15000 });

  if (!response) throw new Error("PikPak 请求无响应。");
  var data;
  if (typeof response.data === "string") {
    data = response.data.trim() ? JSON.parse(response.data) : {};
  } else if (response.data && typeof response.data === "object") {
    data = response.data;
  } else {
    data = {};
  }

  if (data && Number(data.error_code) === 9) {
    if (allowRetry) {
      var pathName = new URL(url).pathname;
      await refreshCaptcha(session, httpMethod + ":" + pathName);
      return ppRequest(session, url, httpMethod, bodyObj, false, customClientId);
    }
    triggerCooldown();
    var reason9 = (data.error_description || data.error || "captcha_invalid");
    var pathTag = "";
    try { pathTag = new URL(url).pathname + " "; } catch (_) {}
    throw new Error("PikPak 验证拒绝(" + pathTag + reason9 + ")");
  }

  if (!response.ok) {
    if (response.status === 429 || response.status === 403) {
      triggerCooldown();
    }
    var detailMsg = (data && (data.error_description || data.error)) ? (" (" + (data.error_description || data.error) + ")") : "";
    throw new Error("PikPak 接口返回 HTTP " + response.status + detailMsg);
  }
  return data;
}

function parseJwtSub(jwt) {
  try {
    var parts = String(jwt || "").split(".");
    if (parts.length < 2) return "";
    var b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    var bin = atob(b64);
    var obj = JSON.parse(bin);
    return String((obj && (obj.sub || obj.user_id)) || "");
  } catch (_) {
    return "";
  }
}

async function refreshCaptcha(session, action, extraMeta) {
  var ts = String(Date.now());
  var s = PP_CLIENT_ID + PP_VERSION + PP_PACKAGE + session.deviceId + ts;
  for (var i = 0; i < PP_ALGOS.length; i++) {
    s = md5Hex(s + PP_ALGOS[i]);
  }
  var uid = String(session.userId || (session.accessToken ? parseJwtSub(session.accessToken) : "") || "");
  var meta = {
    client_version: PP_VERSION,
    package_name: PP_PACKAGE,
    user_id: uid,
    timestamp: ts,
    captcha_sign: "1." + s
  };
  if (extraMeta && typeof extraMeta === "object") {
    var keys = Object.keys(extraMeta);
    for (var k = 0; k < keys.length; k++) {
      if (extraMeta[keys[k]] !== undefined && extraMeta[keys[k]] !== null && extraMeta[keys[k]] !== "") {
        meta[keys[k]] = String(extraMeta[keys[k]]);
      }
    }
  }
  var body = {
    action: action,
    captcha_token: session.captchaToken || "",
    client_id: PP_CLIENT_ID,
    device_id: session.deviceId,
    meta: meta
  };
  var json = await ppRequest(session, PP_USER_ORIGIN + "/v1/shield/captcha/init", "POST", body, false, PP_CLIENT_ID);
  if (!json || !json.captcha_token) {
    triggerCooldown();
    throw new Error("PikPak 会话令牌初始化失败（可能触发风控或人机验证，已暂停 90 秒）。");
  }
  session.captchaToken = String(json.captcha_token);
  saveShareSession(session);
  return session.captchaToken;
}

async function fetchShareRoot(shareCfg, session) {
  if (!session.captchaToken) {
    await refreshCaptcha(session, "GET:/drive/v1/share");
  }
  var qs = buildQuery({
    share_id: shareCfg.shareId,
    pass_code: shareCfg.passCode || "",
    thumbnail_size: "SIZE_LARGE",
    limit: "100"
  });
  var json = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/share?" + qs, "GET", null, true);
  if (json && json.pass_code_token) {
    session.passCodeToken = String(json.pass_code_token);
    saveShareSession(session);
  }
  return Array.isArray(json && json.files) ? json.files : [];
}

async function fetchShareDir(shareCfg, session, parentId, maxPages) {
  if (!session.captchaToken) {
    await refreshCaptcha(session, "GET:/drive/v1/share/detail");
  }
  var files = [];
  var pageToken = "";
  var limitPages = maxPages || 5;
  var refreshedRoot = false;

  for (var p = 0; p < limitPages; p++) {
    var qs = buildQuery({
      parent_id: parentId,
      share_id: shareCfg.shareId,
      thumbnail_size: "SIZE_LARGE",
      with_audit: "true",
      limit: "100",
      filters: '{"phase":{"eq":"PHASE_TYPE_COMPLETE"},"trashed":{"eq":false}}',
      page_token: pageToken,
      pass_code_token: session.passCodeToken || ""
    });
    var json = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/share/detail?" + qs, "GET", null, true);
    if (json && json.share_status && json.share_status !== "OK" && !refreshedRoot) {
      refreshedRoot = true;
      await fetchShareRoot(shareCfg, session);
      p--;
      continue;
    }
    if (Array.isArray(json && json.files)) {
      files = files.concat(json.files);
    }
    pageToken = String((json && json.next_page_token) || "");
    if (!pageToken) break;
  }
  return files;
}

// ---------------- 任意层级深挖与断点续扫索引 ----------------
function isVideoFile(f) {
  if (!f || typeof f !== "object") return false;
  if (f.kind === "drive#folder") return false;
  var mime = String(f.mime_type || "").toLowerCase();
  if (mime.indexOf("video/") === 0) return true;
  if (String(f.file_category || "").toUpperCase() === "VIDEO") return true;
  return PP_VIDEO_EXT_RE.test(String(f.name || ""));
}

function formatFileSize(sizeBytes) {
  var n = Number(sizeBytes || 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1073741824) return (n / 1073741824).toFixed(1) + "GB";
  return Math.max(1, Math.round(n / 1048576)) + "MB";
}

function stripExt(name) {
  return String(name || "").replace(PP_VIDEO_EXT_RE, "").trim();
}

function naturalCompare(a, b) {
  var ax = String(a || "").match(/(\d+|\D+)/g) || [];
  var bx = String(b || "").match(/(\d+|\D+)/g) || [];
  var len = Math.min(ax.length, bx.length);
  for (var i = 0; i < len; i++) {
    var an = /^\d+$/.test(ax[i]) ? Number(ax[i]) : null;
    var bn = /^\d+$/.test(bx[i]) ? Number(bx[i]) : null;
    if (an !== null && bn !== null) {
      if (an !== bn) return an - bn;
    } else if (ax[i] !== bx[i]) {
      return ax[i].localeCompare(bx[i]);
    }
  }
  return ax.length - bx.length;
}

function loadShareIndex(shareId) {
  var st = Widget.storage.get(PP_STORAGE_INDEX_PREFIX + shareId);
  if (
    st &&
    typeof st === "object" &&
    Array.isArray(st.videos) &&
    Array.isArray(st.queue) &&
    Number(st.updatedAt || 0) + PP_INDEX_TTL_MS > Date.now()
  ) {
    return st;
  }
  return {
    rootInited: false,
    done: false,
    videos: [],
    queue: [],
    seenFiles: {},
    seenDirs: {},
    updatedAt: 0
  };
}

function saveShareIndex(shareId, idx) {
  idx.updatedAt = Date.now();
  Widget.storage.set(PP_STORAGE_INDEX_PREFIX + shareId, idx);
  return idx;
}

function pushFilesToIndex(idx, items, dirPath) {
  var sorted = (items || []).slice().sort(function(a, b) {
    return naturalCompare(a && a.name, b && b.name);
  });
  var subFolders = [];
  for (var i = 0; i < sorted.length; i++) {
    var f = sorted[i];
    if (!f || typeof f !== "object" || !f.id) continue;
    var fid = String(f.id);
    var name = String(f.name || "").trim();
    if (f.kind === "drive#folder") {
      if (!idx.seenDirs[fid]) {
        idx.seenDirs[fid] = 1;
        subFolders.push({
          id: fid,
          path: dirPath ? (dirPath + " / " + name) : name
        });
      }
    } else if (isVideoFile(f)) {
      if (!idx.seenFiles[fid]) {
        idx.seenFiles[fid] = 1;
        idx.videos.push({
          id: fid,
          name: name,
          size: Number(f.size || 0),
          thumb: String(f.thumbnail_link || "").trim(),
          path: dirPath || ""
        });
      }
    }
  }
  // DFS 深度优先（将当前目录的子文件夹插到队首），能以最少请求最快穿透任意深度直达视频文件
  if (subFolders.length) {
    idx.queue = subFolders.concat(idx.queue);
  }
}

async function digShareVideos(shareCfg, targetCount, maxDirCalls) {
  var idx = loadShareIndex(shareCfg.shareId);
  if (targetCount <= 0 || idx.videos.length >= targetCount || idx.done) {
    return idx;
  }
  if (getCooldownRemainingSec() > 0) {
    return idx;
  }

  var session = loadShareSession(shareCfg.shareId);
  var dirCalls = 0;
  var budget = maxDirCalls || 10;

  if (!idx.rootInited) {
    var rootItems = await fetchShareRoot(shareCfg, session);
    dirCalls++;
    idx.rootInited = true;
    pushFilesToIndex(idx, rootItems, "");
    if (!idx.queue.length) idx.done = true;
    saveShareIndex(shareCfg.shareId, idx);
  }

  while (!idx.done && idx.videos.length < targetCount && dirCalls < budget) {
    if (!idx.queue.length) {
      idx.done = true;
      break;
    }
    var nextDir = idx.queue.shift();
    dirCalls++;
    try {
      var children = await fetchShareDir(shareCfg, session, nextDir.id, 2);
      pushFilesToIndex(idx, children, nextDir.path);
    } catch (err) {
      if (isRiskControlError(err)) {
        // 遇到限流/风控立刻保留未扫目录并熔断，绝不继续连发请求
        idx.queue.unshift(nextDir);
        saveShareIndex(shareCfg.shareId, idx);
        break;
      }
      // 单个普通异常子目录跳过，继续深挖其余目录
    }
    if (!idx.queue.length) {
      idx.done = true;
    }
  }

  saveShareIndex(shareCfg.shareId, idx);
  return idx;
}

// ---------------- 画质匹配与播放地址解析 ----------------
function inferQualityFromText(text, width, height) {
  var maxSide = Math.max(Number(width || 0), Number(height || 0));
  if (maxSide >= 7680) return "8K";
  if (maxSide >= 3840) return "4K";
  if (maxSide >= 2560) return "2K";
  if (maxSide >= 1920) return "1080P";
  if (maxSide >= 1280) return "720P";
  if (maxSide >= 854) return "480P";

  var t = String(text || "");
  if (/(?:8k|4320p)/i.test(t)) return "8K";
  if (/(?:4k|2160p|uhd)/i.test(t)) return "4K";
  if (/(?:2k|1440p)/i.test(t)) return "2K";
  if (/(?:1080p|fhd|remux|bluray|蓝光|原画)/i.test(t)) return "1080P";
  if (/(?:720p|超清|高清)/i.test(t)) return "720P";
  if (/(?:480p|标清)/i.test(t)) return "480P";
  return "1080P";
}

function qualityScore(quality, isOriginal, videoType) {
  var q = String(quality || "").toUpperCase();
  var s = 20;
  if (q === "8K") s = 800;
  else if (q === "4K") s = 400;
  else if (q === "2K") s = 300;
  else if (q === "1080P") s = 200;
  else if (q === "720P") s = 150;
  else if (q === "480P") s = 100;
  // 原画直链（MP4/MKV 等原容器自带完整 seek 索引，且码率最高）必须永远优先于 PikPak 的 mpegts 转码流，
  // 避免选中低码率 mpegts 转码流导致频繁快进触发 HTTP 416
  if (isOriginal) s += 1000;
  if (String(videoType || "").toLowerCase().indexOf("mpegts") >= 0) s -= 30;
  return s;
}

// ---------------- PikPak 账号登录、专用临时目录与滚动自动清理 ----------------
async function ensureAuthToken(session) {
  var cfg = readAuthConfig();
  if (!hasAuthCredentials(cfg)) return "";

  var cached = Widget.storage.get(PP_STORAGE_AUTH_TOKEN);
  if (
    cached &&
    typeof cached === "object" &&
    cached.accessToken &&
    Number(cached.expiresAt || 0) > Date.now()
  ) {
    session.accessToken = String(cached.accessToken);
    session.userId = String(cached.userId || parseJwtSub(cached.accessToken) || "");
    if (cached.clientId) session.authClientId = String(cached.clientId);
    return session.accessToken;
  }

  var activeRefresh = (cached && cached.refreshToken) || cfg.refreshToken || "";
  var tokenJson = null;
  var matchedClientId = (cached && cached.clientId) || PP_CLIENT_ID;

  if (activeRefresh) {
    var clientCandidates = [PP_WEB_CLIENT_ID, PP_CLIENT_ID];
    for (var ci = 0; ci < clientCandidates.length; ci++) {
      var cid = clientCandidates[ci];
      try {
        var resTok = await ppRequest(session, PP_USER_ORIGIN + "/v1/auth/token", "POST", {
          client_id: cid,
          grant_type: "refresh_token",
          refresh_token: activeRefresh
        }, false, cid);
        if (resTok && resTok.access_token) {
          tokenJson = resTok;
          matchedClientId = cid;
          break;
        }
      } catch (_) {}
    }
  }

  if ((!tokenJson || !tokenJson.access_token) && cfg.accountUser && cfg.accountPass) {
    var capMeta = cfg.accountUser.indexOf("@") >= 0
      ? { email: cfg.accountUser, username: cfg.accountUser }
      : { phone_number: cfg.accountUser, username: cfg.accountUser };
    var cap = await refreshCaptcha(session, "POST:/v1/auth/signin", capMeta);
    tokenJson = await ppRequest(session, PP_USER_ORIGIN + "/v1/auth/signin", "POST", {
      client_id: PP_CLIENT_ID,
      username: cfg.accountUser,
      password: cfg.accountPass,
      captcha_token: cap
    }, false);
  }

  if (!tokenJson || !tokenJson.access_token) {
    return "";
  }

  var expiresIn = Math.max(300, Number(tokenJson.expires_in || 7200));
  var resolvedUid = String(tokenJson.sub || parseJwtSub(tokenJson.access_token) || "");
  var saved = {
    accessToken: String(tokenJson.access_token),
    refreshToken: String(tokenJson.refresh_token || activeRefresh || ""),
    userId: resolvedUid,
    clientId: matchedClientId,
    expiresAt: Date.now() + (expiresIn - 120) * 1000
  };
  Widget.storage.set(PP_STORAGE_AUTH_TOKEN, saved);
  session.accessToken = saved.accessToken;
  session.userId = resolvedUid;
  session.authClientId = matchedClientId;
  return session.accessToken;
}

function readTempState() {
  var st = Widget.storage.get(PP_STORAGE_TEMP_STATE);
  if (st && typeof st === "object") {
    return {
      folderId: String(st.folderId || ""),
      items: Array.isArray(st.items) ? st.items : []
    };
  }
  return { folderId: "", items: [] };
}

function writeTempState(st) {
  Widget.storage.set(PP_STORAGE_TEMP_STATE, {
    folderId: String((st && st.folderId) || ""),
    items: Array.isArray(st && st.items) ? st.items : []
  });
}

async function batchDeleteTempFiles(session, fileIds) {
  var ids = (fileIds || []).filter(function(x) { return Boolean(x); });
  if (!ids.length || !session.accessToken) return;
  try {
    await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/files:batchDelete", "POST", { ids: ids }, true);
  } catch (_) {}
}

async function cleanupTrackedTempFiles(session, keepShareKey) {
  var st = readTempState();
  if (!st.items.length) return;
  var toDelete = [];
  var kept = [];
  for (var i = 0; i < st.items.length; i++) {
    var it = st.items[i];
    if (!it || !it.tempFileId) continue;
    var key = it.shareId + ":" + it.fileId;
    if (keepShareKey && key === keepShareKey) {
      kept.push(it);
    } else {
      toDelete.push(it.tempFileId);
    }
  }
  if (toDelete.length) {
    await batchDeleteTempFiles(session, toDelete);
    st.items = kept;
    writeTempState(st);
  }
}

async function cleanupStaleTempFilesIfNeeded() {
  var cfg = readAuthConfig();
  if (!hasAuthCredentials(cfg) || cfg.saveMode === "none") return;
  var st = readTempState();
  if (!st.items.length) return;
  var now = Date.now();
  var staleIds = [];
  var fresh = [];
  for (var i = 0; i < st.items.length; i++) {
    var it = st.items[i];
    if (!it || !it.tempFileId) continue;
    if (Number(it.savedAt || 0) + PP_TEMP_STALE_MS < now) {
      staleIds.push(it.tempFileId);
    } else {
      fresh.push(it);
    }
  }
  if (!staleIds.length) return;
  try {
    var session = loadShareSession("__cleanup__");
    if (await ensureAuthToken(session)) {
      await batchDeleteTempFiles(session, staleIds);
      st.items = fresh;
      writeTempState(st);
    }
  } catch (_) {}
}

async function ensureTempFolder(session) {
  var st = readTempState();
  if (st.folderId) return st.folderId;

  var qs = buildQuery({
    parent_id: "",
    limit: "100",
    filters: '{"trashed":{"eq":false},"kind":{"eq":"drive#folder"}}'
  });
  var listJson = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/files?" + qs, "GET", null, true);
  var files = Array.isArray(listJson && listJson.files) ? listJson.files : [];
  for (var i = 0; i < files.length; i++) {
    if (files[i] && files[i].name === PP_TEMP_FOLDER_NAME && files[i].id) {
      st.folderId = String(files[i].id);
      writeTempState(st);
      return st.folderId;
    }
  }

  var created = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/files", "POST", {
    kind: "drive#folder",
    name: PP_TEMP_FOLDER_NAME,
    parent_id: ""
  }, true);
  var newId = String((created && ((created.file && created.file.id) || created.id)) || "");
  if (!newId) throw new Error("创建 PikPak 临时目录失败。");
  st.folderId = newId;
  writeTempState(st);
  return newId;
}

async function restoreAndFetchPersonalFile(shareCfg, session, fileId, expectedName) {
  var shareKey = shareCfg.shareId + ":" + fileId;
  // 先滚动清理上一次转存的临时文件，确保网盘最多只留 1 个临时文件
  await cleanupTrackedTempFiles(session, shareKey);

  var folderId = await ensureTempFolder(session);
  var existingIds = Object.create(null);
  var preQs = buildQuery({
    parent_id: folderId,
    limit: "50",
    filters: '{"trashed":{"eq":false}}'
  });
  var preList = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/files?" + preQs, "GET", null, true);
  var preFiles = Array.isArray(preList && preList.files) ? preList.files : [];
  for (var p = 0; p < preFiles.length; p++) {
    if (preFiles[p] && preFiles[p].id) existingIds[String(preFiles[p].id)] = true;
  }

  if (!session.passCodeToken) {
    await fetchShareRoot(shareCfg, session);
  }
  await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/share/restore", "POST", {
    share_id: shareCfg.shareId,
    pass_code_token: session.passCodeToken || "",
    ancestor_ids: [],
    file_ids: [fileId],
    parent_id: folderId
  }, true);

  var savedFile = null;
  for (var attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await sleep(900);
    var postList = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/files?" + preQs, "GET", null, true);
    var postFiles = Array.isArray(postList && postList.files) ? postList.files : [];
    for (var f = 0; f < postFiles.length; f++) {
      var cand = postFiles[f];
      if (!cand || !cand.id || cand.kind === "drive#folder") continue;
      if (!existingIds[String(cand.id)] || (expectedName && cand.name === expectedName)) {
        savedFile = cand;
        break;
      }
    }
    if (savedFile) break;
  }

  if (!savedFile || !savedFile.id) return null;

  var st = readTempState();
  st.folderId = folderId;
  st.items = st.items.filter(function(it) { return it && it.tempFileId !== String(savedFile.id); });
  st.items.push({
    shareId: shareCfg.shareId,
    fileId: fileId,
    tempFileId: String(savedFile.id),
    savedAt: Date.now()
  });
  writeTempState(st);

  var detailJson = await ppRequest(
    session,
    PP_DRIVE_ORIGIN + "/drive/v1/files/" + encodeURIComponent(String(savedFile.id)) + "?thumbnail_size=SIZE_LARGE",
    "GET",
    null,
    true
  );
  return detailJson || savedFile;
}

function extractDurationSec(info) {
  if (!info || typeof info !== "object") return 0;
  var meta = info.video_media_metadata || {};
  var dur = Number(meta.duration || 0);
  if (dur > 0) return dur;
  var medias = Array.isArray(info.medias) ? info.medias : [];
  for (var i = 0; i < medias.length; i++) {
    var d = Number((medias[i] && medias[i].video && medias[i].video.duration) || 0);
    if (d > 0) return d;
  }
  return 0;
}

function buildSourcesFromFileInfo(shareId, fileId, info, fallbackName, ua, tagPrefix) {
  var fileName = String((info && info.name) || fallbackName || "PikPak");
  var medias = Array.isArray(info && info.medias) ? info.medias : [];
  var origMeta = (info && info.video_media_metadata) || {};
  var origW = Number(origMeta.width || 0);
  var origH = Number(origMeta.height || 0);
  if (!origW || !origH) {
    for (var k = 0; k < medias.length; k++) {
      var mv = (medias[k] && medias[k].video) || {};
      var mw = Number(mv.width || 0);
      var mh = Number(mv.height || 0);
      if (Math.max(mw, mh) > Math.max(origW, origH)) {
        origW = mw;
        origH = mh;
      }
    }
  }

  var rawSources = [];
  var seenUrls = Object.create(null);
  var prefix = tagPrefix ? (tagPrefix + " · ") : "";
  var fileSizeText = formatFileSize(info && info.size);

  var origUrl = String((info && info.web_content_link) || "").trim();
  if (/^https?:\/\//i.test(origUrl)) {
    seenUrls[origUrl] = true;
    var origQuality = inferQualityFromText(fileName, origW, origH);
    rawSources.push({
      id: "pp-" + shareId + "-" + fileId + "-orig",
      name: prefix + "原画" + (fileSizeText ? " · " + fileSizeText : ""),
      url: origUrl,
      quality: origQuality,
      headers: { "User-Agent": ua },
      _rank: qualityScore(origQuality, true)
    });
  }

  for (var i = 0; i < medias.length; i++) {
    var m = medias[i];
    if (!m || typeof m !== "object") continue;
    var mUrl = String((m.link && m.link.url) || "").trim();
    if (!/^https?:\/\//i.test(mUrl) || seenUrls[mUrl]) continue;
    seenUrls[mUrl] = true;
    var mVideo = m.video || {};
    var label = String(m.media_name || m.resolution_name || ("线路" + (i + 1))).trim();
    var isOrigin = Boolean(m.is_origin) || /original/i.test(label);
    var mQuality = inferQualityFromText(label + " " + fileName, mVideo.width, mVideo.height);
    rawSources.push({
      id: "pp-" + shareId + "-" + fileId + "-m" + (i + 1),
      name: isOrigin ? (prefix + "原画" + (fileSizeText ? " · " + fileSizeText : "")) : (prefix + label),
      url: mUrl,
      quality: mQuality,
      headers: { "User-Agent": ua },
      _rank: qualityScore(mQuality, isOrigin, mVideo.video_type)
    });
  }

  rawSources.sort(function(a, b) { return b._rank - a._rank; });
  var deduped = [];
  var seenQuality = Object.create(null);
  for (var d = 0; d < rawSources.length; d++) {
    var qKey = String(rawSources[d].quality || "").toUpperCase();
    if (seenQuality[qKey]) continue;
    seenQuality[qKey] = true;
    deduped.push(rawSources[d]);
  }

  return deduped.map(function(item, idx) {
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

async function resolveFilePlaySources(shareCfg, session, fileId, fallbackName, statusOut) {
  var authCfg = readAuthConfig();
  var hasAuth = hasAuthCredentials(authCfg);
  var ua = buildPikPakUA(session.deviceId);
  var shareKey = shareCfg.shareId + ":" + fileId;

  // 若本视频正好已暂存在 WWPlayer_Temp，直接登录后复用（0 消耗每日转存配额）
  if (hasAuth && authCfg.saveMode !== "none") {
    var st = readTempState();
    for (var ti = 0; ti < st.items.length; ti++) {
      var cur = st.items[ti];
      if (cur && (cur.shareId + ":" + cur.fileId) === shareKey && cur.tempFileId) {
        try {
          if (await ensureAuthToken(session)) {
            var reusedInfo = await ppRequest(
              session,
              PP_DRIVE_ORIGIN + "/drive/v1/files/" + encodeURIComponent(cur.tempFileId) + "?thumbnail_size=SIZE_LARGE",
              "GET",
              null,
              true
            );
            var reusedSources = buildSourcesFromFileInfo(shareCfg.shareId, fileId, reusedInfo, fallbackName, ua, "网盘完整");
            if (reusedSources.length) {
              if (statusOut) statusOut.note = "已复用 WWPlayer_Temp 暂存 · 完整直链";
              return reusedSources;
            }
          }
        } catch (_) {}
      }
    }
  }

  // 仅在“仅带登录态直播(none)”模式时才提前登录查 share/file_info；
  // smart 模式下先以纯匿名游客查时长：≤38 分钟直接游客播放，完全不触发账号登录与转存！
  var loggedIn = false;
  if (hasAuth && authCfg.saveMode === "none") {
    try {
      loggedIn = Boolean(await ensureAuthToken(session));
    } catch (_) {
      loggedIn = false;
    }
  }

  if (!session.captchaToken) {
    await refreshCaptcha(session, "GET:/drive/v1/share/file_info");
  }
  var qs = buildQuery({
    share_id: shareCfg.shareId,
    file_id: fileId,
    pass_code_token: session.passCodeToken || ""
  });
  var json = await ppRequest(session, PP_DRIVE_ORIGIN + "/drive/v1/share/file_info?" + qs, "GET", null, true);
  var info = (json && json.file_info) || {};
  var shareSources = buildSourcesFromFileInfo(shareCfg.shareId, fileId, info, fallbackName, ua, "");

  if (hasAuth && authCfg.saveMode !== "none") {
    var durationSec = extractDurationSec(info);
    var sizeBytes = Number(info.size || 0);
    var willHitGuestCap = durationSec > PP_SMART_DURATION_SEC || (durationSec === 0 && sizeBytes > 400 * 1024 * 1024);
    var shouldSave = authCfg.saveMode === "always" || (authCfg.saveMode === "smart" && willHitGuestCap);

    if (shouldSave) {
      try {
        loggedIn = Boolean(await ensureAuthToken(session));
        if (!loggedIn) {
          if (statusOut) statusOut.note = "登录令牌无效或已过期，已降级游客直链";
        } else {
          var personalInfo = await restoreAndFetchPersonalFile(shareCfg, session, fileId, String(info.name || fallbackName || ""));
          var personalSources = buildSourcesFromFileInfo(shareCfg.shareId, fileId, personalInfo, fallbackName, ua, "网盘完整");
          if (personalSources.length) {
            if (statusOut) statusOut.note = "已转存至 WWPlayer_Temp · 完整直链";
            return personalSources;
          }
          if (statusOut) statusOut.note = "转存后未找到文件，已降级游客直链";
        }
      } catch (err) {
        // 若每日转存配额用尽或转存失败，自动优雅降级为分享直链播放，不阻塞起播
        if (statusOut) {
          statusOut.note = "转存失败(" + String((err && err.message) || err || "未知错误").slice(0, 60) + ")，已降级游客直链";
        }
      }
    } else if (statusOut && durationSec > 0) {
      statusOut.note = "短片(" + Math.round(durationSec / 60) + "分钟) · 纯游客直连省配额";
    }
  }

  return shareSources;
}

// ---------------- 纯视频卡片映射 ----------------
function buildVideoLink(shareId, fileId, name, dirPath) {
  var sp = new URLSearchParams();
  sp.set("kind", "file");
  sp.set("share_id", shareId);
  sp.set("file_id", fileId);
  if (name) sp.set("name", name);
  if (dirPath) sp.set("path", dirPath);
  return PP_DRIVE_ORIGIN + "/drive/v1/share/item?" + sp.toString();
}

function parseVideoLink(link) {
  var parsed = new URL(String(link || ""));
  if (parsed.origin !== PP_DRIVE_ORIGIN) {
    throw new Error("详情链接不属于 PikPak 分享来源。");
  }
  var shareId = String(parsed.searchParams.get("share_id") || "").trim();
  var fileId = String(parsed.searchParams.get("file_id") || "").trim();
  var name = String(parsed.searchParams.get("name") || "").trim();
  var dirPath = String(parsed.searchParams.get("path") || "").trim();
  if (!shareId || !fileId) throw new Error("详情链接缺少必要参数。");
  return { shareId: shareId, fileId: fileId, name: name, dirPath: dirPath };
}

function mapVideoEntryToCard(shareCfg, entry) {
  var sizeText = formatFileSize(entry.size);
  var descParts = [];
  if (entry.path) descParts.push(entry.path);
  if (sizeText) descParts.push(sizeText);
  descParts.push(shareCfg.title);
  return {
    id: "pp-" + shareCfg.shareId + "-v-" + entry.id,
    type: "link",
    mediaType: "movie",
    title: stripExt(entry.name) || entry.name || "PikPak 视频",
    posterUrl: entry.thumb || "",
    description: descParts.join(" · "),
    link: buildVideoLink(shareCfg.shareId, entry.id, entry.name, entry.path)
  };
}

// ---------------- WWPlayer 入口函数 ----------------
async function loadCategories(params) {
  var shares = saveSharesFromParams(params);
  if (!shares.length) shares = readStoredShares();
  var cats = [{ id: "all", name: "全部分享", params: { shareKey: "" } }];
  for (var i = 0; i < shares.length; i++) {
    cats.push({
      id: "share-" + shares[i].shareId,
      name: shares[i].title,
      params: { shareKey: shares[i].shareId }
    });
  }
  return cats;
}

function readCachedDetailSources(shareId, fileId) {
  var cache = Widget.storage.get(PP_STORAGE_DETAIL_CACHE);
  if (!cache || typeof cache !== "object" || !cache.items) return null;
  var key = shareId + ":" + fileId;
  var hit = cache.items[key];
  if (hit && Array.isArray(hit.sources) && Number(hit.savedAt || 0) + PP_DETAIL_CACHE_TTL_MS > Date.now()) {
    return hit.sources;
  }
  return null;
}

function writeCachedDetailSources(shareId, fileId, sources) {
  if (!Array.isArray(sources) || !sources.length) return;
  var cache = Widget.storage.get(PP_STORAGE_DETAIL_CACHE);
  if (!cache || typeof cache !== "object" || !Array.isArray(cache.order) || !cache.items) {
    cache = { order: [], items: {} };
  }
  var key = shareId + ":" + fileId;
  cache.items[key] = { sources: sources, savedAt: Date.now() };
  cache.order = cache.order.filter(function(k) { return k !== key; });
  cache.order.push(key);
  while (cache.order.length > 30) {
    var oldKey = cache.order.shift();
    delete cache.items[oldKey];
  }
  Widget.storage.set(PP_STORAGE_DETAIL_CACHE, cache);
}

async function loadCatalog(params) {
  var shares = saveSharesFromParams(params);
  if (!shares.length) {
    throw new Error("请先在模块设置中填写至少一条 PikPak 分享链接（每行一条）。");
  }
  await cleanupStaleTempFilesIfNeeded();
  var page = Number(params.page || 1);
  var count = Number(params.count || 20);
  if (!Number.isInteger(page) || page < 1) throw new Error("分页参数 page 必须是正整数。");
  if (!Number.isInteger(count) || count < 1 || count > 60) count = 20;

  var targetKey = String(params.shareKey || "").trim();
  var activeShares = targetKey
    ? shares.filter(function(s) { return s.shareId === targetKey; })
    : shares;
  if (!activeShares.length) return [];

  var needTotal = page * count;
  var remainingBudget = 12;
  var allCards = [];
  var errors = [];

  for (var i = 0; i < activeShares.length; i++) {
    var sh = activeShares[i];
    var needForThis = Math.max(0, needTotal - allCards.length);
    // 已凑够当前页所需视频数量时，不再触发后续未初始化分享的网络请求
    if (needForThis <= 0) break;
    try {
      var shareBudget = Math.max(3, Math.min(remainingBudget, 10));
      var idx = await digShareVideos(sh, needForThis, shareBudget);
      for (var j = 0; j < idx.videos.length; j++) {
        allCards.push(mapVideoEntryToCard(sh, idx.videos[j]));
      }
    } catch (err) {
      errors.push(sh.title + ": " + (err && err.message ? err.message : String(err)));
      if (isRiskControlError(err)) break;
    }
  }

  if (!allCards.length) {
    var cooldownSec = getCooldownRemainingSec();
    if (cooldownSec > 0) {
      throw new Error("PikPak 触发风控冷却中，请约 " + cooldownSec + " 秒后再试。");
    }
    if (errors.length) {
      throw new Error("PikPak 分享加载失败：" + errors.join("；"));
    }
  }

  var start = (page - 1) * count;
  return allCards.slice(start, start + count);
}

async function searchCatalog(params) {
  var shares = saveSharesFromParams(params);
  if (!shares.length) {
    throw new Error("请先在模块设置中填写至少一条 PikPak 分享链接。");
  }
  var keyword = String(params.keyword || "").trim().toLowerCase();
  if (!keyword) throw new Error("请输入搜索关键词。");
  var page = Number(params.page || 1);
  if (!Number.isInteger(page) || page < 1) throw new Error("分页参数 page 必须是正整数。");

  var needMatches = page * 20;
  var matched = [];
  var seenIds = Object.create(null);

  function collectMatches(sh, idx) {
    for (var j = 0; j < idx.videos.length; j++) {
      var v = idx.videos[j];
      var uid = sh.shareId + ":" + v.id;
      if (seenIds[uid]) continue;
      var hay = (v.name + " " + v.path + " " + sh.title).toLowerCase();
      if (hay.indexOf(keyword) >= 0) {
        seenIds[uid] = true;
        matched.push(mapVideoEntryToCard(sh, v));
      }
    }
  }

  // 第一阶段：0 网络请求，优先在所有分享已缓存的视频索引中检索
  for (var i = 0; i < shares.length; i++) {
    collectMatches(shares[i], loadShareIndex(shares[i].shareId));
  }

  // 第二阶段：仅当本地缓存命中不足且未在冷却期时，轻量增量补扫（每分享最多 3 次目录请求）
  if (matched.length < needMatches && getCooldownRemainingSec() <= 0) {
    for (var k = 0; k < shares.length && matched.length < needMatches; k++) {
      var sh2 = shares[k];
      var curIdx = loadShareIndex(sh2.shareId);
      if (curIdx.done) continue;
      try {
        var updated = await digShareVideos(sh2, curIdx.videos.length + 25, 3);
        collectMatches(sh2, updated);
      } catch (err) {
        if (isRiskControlError(err)) break;
      }
    }
  }

  var start = (page - 1) * 20;
  return matched.slice(start, start + 20);
}

async function loadDetail(link) {
  var parsed = parseVideoLink(link);
  var shareCfg = findShareConfig(parsed.shareId);
  var statusOut = { note: "" };
  var sources = readCachedDetailSources(parsed.shareId, parsed.fileId);
  if (!sources) {
    var session = loadShareSession(parsed.shareId);
    sources = await resolveFilePlaySources(shareCfg, session, parsed.fileId, parsed.name, statusOut);
    writeCachedDetailSources(parsed.shareId, parsed.fileId, sources);
  }
  var descParts = [];
  if (statusOut.note) descParts.push("[" + statusOut.note + "]");
  if (parsed.dirPath) descParts.push(parsed.dirPath);
  descParts.push(shareCfg.title);

  var detail = {
    id: "pp-" + parsed.shareId + "-v-" + parsed.fileId,
    type: "link",
    mediaType: "movie",
    title: stripExt(parsed.name) || parsed.name || "PikPak 视频",
    description: descParts.join(" · "),
    link: link
  };
  if (sources.length) {
    detail.playSources = sources;
    detail.videoUrl = sources[0].url;
    detail.customHeaders = sources[0].headers;
  }
  return detail;
}
