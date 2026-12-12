// 多源在线字幕 WWPlayer 字幕模块（迁移自 MissAV Plus 多源字幕引擎）
// 并发聚合迅雷字幕、SubtitleCat 及可选自定义 JSON 字幕源，自动提取番号或片名，
// 仅返回独立的 SRT/VTT/ASS/SSA 字幕文件直链（过滤网页与 ZIP），中文优先排序。
// 宿主契约：WWPlayer 契约 7；纯标准 JS 实现，无外部依赖。

var WidgetMetadata = {
  id: "missavplus.multi.subtitle",
  title: "多源字幕 (迅雷 + SubtitleCat)",
  description: "并发搜索迅雷字幕、SubtitleCat 与可选自定义 JSON 字幕源，自动识别番号与片名，中文优先排序，返回独立 SRT/ASS/VTT 字幕文件。",
  version: "1.0.0",
  author: "Migrated from MissAV Plus Subtitle Engine",
  globalParams: [
    {
      name: "enableXunlei",
      title: "启用迅雷字幕",
      type: "boolean",
      defaultValue: true
    },
    {
      name: "enableSubtitleCat",
      title: "启用 SubtitleCat",
      type: "boolean",
      defaultValue: true
    },
    {
      name: "customSourceUrl",
      title: "自定义 JSON 字幕源模板（可选，需含 {id}）",
      type: "string",
      defaultValue: ""
    },
    {
      name: "customSourceName",
      title: "自定义字幕源名称（可选）",
      type: "string",
      defaultValue: "自定义源"
    }
  ],
  modules: [
    {
      id: "subtitles",
      title: "多源在线字幕",
      type: "subtitle",
      functionName: "loadSubtitles",
      params: [
        { name: "language", title: "偏好语言", type: "language" }
      ]
    }
  ]
};

var SUB_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var SUB_EXT_RE = /\.(?:srt|vtt|ass|ssa)(?:$|[?#])/i;
var XUNLEI_API = "https://api-shoulei-ssl.xunlei.com/oracle/subtitle";
var SUBTITLECAT_ORIGIN = "https://www.subtitlecat.com";

// ---------------- 番号与片名标准化 ----------------
function normalizeVideoCode(raw) {
  var text = String(raw || "").trim();
  if (!text) return "";

  // FC2-PPV-1234567 / FC2 PPV 1234567
  var fc2 = /fc2[\s\-_]*(?:ppv[\s\-_]*)?(\d{5,8})/i.exec(text);
  if (fc2) return "FC2-PPV-" + fc2[1];

  // 标准字母-数字番号（如 SSIS-001, IPX-811, 259LUXU-1234, SONE-248, T28-123）
  var std = /(?:^|[^A-Za-z0-9])([A-Za-z]{2,6}|[0-9]{2,3}[A-Za-z]{2,5}|[A-Za-z][0-9]{2})[\-_ ]?(\d{3,5})(?![0-9])/i.exec(text);
  if (std) {
    var prefix = std[1].toUpperCase();
    // 排除分辨率/编码误判（如 H264, H265, X264, MP4, AV1, 1080P, 2160P）
    if (!/^(?:H264|H265|X264|X265|HEVC|AVC|MP4|MKV|WEB|HDR|DTS|AAC|DDP|FHD|UHD|HD|SD)$/i.test(prefix)) {
      return prefix + "-" + std[2];
    }
  }

  return "";
}

function cleanMediaTitle(raw) {
  var text = String(raw || "").trim();
  if (!text) return "";
  return text
    .replace(/\.(?:mp4|mkv|avi|mov|ts|wmv|flv|rmvb|webm|m4v)$/i, "")
    .replace(/\[[^\]]*\]|【[^】]*】/g, " ")
    .replace(/\b(?:2160p|1080p|720p|480p|4k|8k|remux|bluray|web-?dl|webrip|h\.?264|h\.?265|x264|x265|hevc|aac|flac|dts)\b/gi, " ")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractQueryInfo(params) {
  var rawKeyword = String((params && (params.keyword || params.query)) || "").trim();
  var rawTitle = String((params && (params.title || params.seriesName || params.episodeName)) || "").trim();
  var primaryRaw = rawKeyword || rawTitle;
  var code = normalizeVideoCode(primaryRaw) || (!rawKeyword ? normalizeVideoCode(rawTitle) : "");
  var cleaned = cleanMediaTitle(primaryRaw);

  var season = Number(params && (params.seasonNumber || params.season) || 0);
  var episode = Number(params && (params.episodeNumber || params.episode) || 0);
  var query = code || cleaned || primaryRaw;
  var tvTag = (!code && season > 0 && episode > 0)
    ? ("S" + (season < 10 ? "0" : "") + season + "E" + (episode < 10 ? "0" : "") + episode)
    : "";

  return {
    query: query,
    code: code,
    tvTag: tvTag,
    isCode: Boolean(code)
  };
}

function compactCode(str) {
  return String(str || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
}

function matchesTarget(text, target) {
  var a = compactCode(text);
  var b = compactCode(target);
  if (!a || !b) return false;
  return a.indexOf(b) >= 0;
}

// ---------------- 语言识别与排序 ----------------
function normalizeLangCode(rawLang, nameHint) {
  var raw = String(rawLang || "").trim().toLowerCase();
  var hint = String(nameHint || "").trim().replace(/\.(?:srt|vtt|ass|ssa)$/i, "");

  // 优先匹配文件名末尾的目标语言后缀（如 SubtitleCat 的 ssis-001-zhTW-en / -zh-CN / -ja）
  if (!raw && hint) {
    var suffix = /(?:[-_.])(zh[-_]?cn|zh[-_]?tw|zh[-_]?hk|zh|chs|cht|ja|jp|jpn|en|eng|ko|kor)$/i.exec(hint);
    if (suffix) {
      var s = suffix[1].toLowerCase();
      if (/^zh[-_]?cn$|^chs$/.test(s)) return "zh-CN";
      if (/^zh[-_]?tw$|^zh[-_]?hk$|^cht$/.test(s)) return "zh-TW";
      if (s === "zh") return "zh";
      if (/^ja$|^jp$|^jpn$/.test(s)) return "ja";
      if (/^en$|^eng$/.test(s)) return "en";
      if (/^ko$|^kor$/.test(s)) return "ko";
    }
  }

  var combined = (raw + " " + hint).toLowerCase();
  if (/(?:zh[-_]?cn|chs|gb|简体|简中|简繁|\bsc\b|chinese\s*\(simplified\))/i.test(combined)) return "zh-CN";
  if (/(?:zh[-_]?tw|zh[-_]?hk|cht|big5|繁体|繁中|\btc\b|chinese\s*\(traditional\))/i.test(combined)) return "zh-TW";
  if (/(?:\bzh\b|chinese|中文|中字|双语|雙語|字幕组|漢化|汉化)/i.test(combined)) return "zh";
  if (/(?:\bja\b|\bjp\b|\bjpn\b|japanese|日文|日语|日本語)/i.test(combined)) return "ja";
  if (/(?:\ben\b|\beng\b|english|英文|英语)/i.test(combined)) return "en";
  if (/(?:\bko\b|\bkor\b|korean|韩文|韩语|한국어)/i.test(combined)) return "ko";
  return String(rawLang || "und").trim() || "und";
}

function langDisplayName(lang) {
  if (lang === "zh-CN") return "简体中文";
  if (lang === "zh-TW") return "繁体中文";
  if (lang === "zh") return "中文";
  if (lang === "ja") return "日文";
  if (lang === "en") return "英文";
  if (lang === "ko") return "韩文";
  return lang || "未知";
}

function scoreSubtitle(item, targetQuery, preferredLang) {
  var score = 0;
  var pref = normalizeLangCode(preferredLang || "zh-CN", "");
  var lang = item.lang || "und";

  // 1. 语言偏好匹配
  if (lang === pref) score += 120;
  else if (pref.indexOf("zh") === 0 && lang.indexOf("zh") === 0) score += 100;
  else if (lang === "zh-CN") score += 90;
  else if (lang === "zh-TW") score += 82;
  else if (lang === "zh") score += 78;
  else if (lang === "en") score += 30;
  else if (lang === "ja") score += 25;

  // 2. 精确番号/标题命中
  if (item._exactMatch || matchesTarget(item.name, targetQuery)) score += 60;

  // 3. 来源与格式偏好（SRT/ASS 兼容性最好）
  if (/\.srt(?:$|[?#])/i.test(item.url)) score += 15;
  else if (/\.ass(?:$|[?#])/i.test(item.url)) score += 12;
  else if (/\.vtt(?:$|[?#])/i.test(item.url)) score += 10;

  if (item._source === "SubtitleCat") score += 5;
  return score;
}

function isSafeHttpUrl(rawUrl) {
  try {
    var u = new URL(String(rawUrl || ""));
    return (u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password;
  } catch (_) {
    return false;
  }
}

// ---------------- 字幕源 1：迅雷字幕 ----------------
async function searchXunlei(queryInfo) {
  var q = queryInfo.tvTag ? (queryInfo.query + " " + queryInfo.tvTag) : queryInfo.query;
  var url = XUNLEI_API + "?name=" + encodeURIComponent(q);
  var res = await Widget.http.get(url, {
    headers: { "User-Agent": SUB_UA },
    timeout: 12000
  });
  if (!res || !res.ok) {
    throw new Error("迅雷字幕返回 HTTP " + (res ? res.status : "无响应"));
  }
  var payload = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  if (!payload || Number(payload.code) !== 0 || !Array.isArray(payload.data)) {
    throw new Error("迅雷字幕响应异常：code=" + (payload ? payload.code : "invalid"));
  }

  var out = [];
  for (var i = 0; i < payload.data.length; i++) {
    var row = payload.data[i];
    if (!row || typeof row !== "object") continue;
    var subUrl = String(row.url || "").trim();
    if (!isSafeHttpUrl(subUrl) || !SUB_EXT_RE.test(subUrl)) continue;

    var rawName = String(row.name || row.extra_name || ("迅雷字幕 " + (i + 1))).trim();
    var lang = normalizeLangCode(row.language, rawName + " " + String(row.extra_name || ""));
    // 迅雷对中文资源常省略 language 字段，若文件名含中文则识别为中文
    if (lang === "und" && /[\u4e00-\u9fff]/.test(rawName)) lang = "zh";

    out.push({
      id: "xl-" + i + "-" + compactCode(rawName).slice(0, 24),
      name: "[迅雷] " + rawName + " (" + langDisplayName(lang) + ")",
      lang: lang,
      url: subUrl,
      headers: { "User-Agent": SUB_UA },
      _source: "迅雷字幕",
      _exactMatch: matchesTarget(rawName, queryInfo.query)
    });
  }
  return out;
}

// ---------------- 字幕源 2：SubtitleCat ----------------
function safeDecode(str) {
  try { return decodeURIComponent(str); } catch (_) { return str; }
}

async function searchSubtitleCat(queryInfo) {
  var searchUrl = SUBTITLECAT_ORIGIN + "/index.php?search=" + encodeURIComponent(queryInfo.query);
  var res = await Widget.http.get(searchUrl, {
    headers: { "User-Agent": SUB_UA },
    timeout: 12000
  });
  if (!res || !res.ok) {
    throw new Error("SubtitleCat 返回 HTTP " + (res ? res.status : "无响应"));
  }
  var html = String(res.data || "");
  if (/Attention Required!|Just a moment\.\.\.|cf-chl-|cf-turnstile/i.test(html)) {
    throw new Error("SubtitleCat 触发 Cloudflare 验证拦截");
  }

  var pageMatches = [];
  var seenPages = Object.create(null);
  var pageRe = /href="([^"]*subs\/[^"]+\.html)"/gi;
  var pm;
  while ((pm = pageRe.exec(html)) !== null) {
    var rel = pm[1];
    if (!seenPages[rel]) {
      seenPages[rel] = true;
      pageMatches.push(rel);
    }
  }
  if (!pageMatches.length) return [];

  var exactPages = pageMatches.filter(function(p) { return matchesTarget(safeDecode(p), queryInfo.query); });
  var picked = (exactPages.length ? exactPages : pageMatches).slice().sort(function(a, b) {
    var aZh = /zh|chs|cht|chinese|%e4%b8%ad%e6%96%87|%e7%ae%80|%e7%b9%81/i.test(a) ? 1 : 0;
    var bZh = /zh|chs|cht|chinese|%e4%b8%ad%e6%96%87|%e7%ae%80|%e7%b9%81/i.test(b) ? 1 : 0;
    return bZh - aZh;
  }).slice(0, 2);

  var tasks = picked.map(async function(pageRel) {
    var pageUrl = new URL(pageRel, SUBTITLECAT_ORIGIN + "/").href;
    var pr = await Widget.http.get(pageUrl, {
      headers: { "User-Agent": SUB_UA },
      timeout: 12000
    });
    if (!pr || !pr.ok) return [];
    var pHtml = String(pr.data || "");
    var items = [];
    var srtRe = /href="(\/subs\/\d+\/([^"]+)\.(?:srt|vtt|ass|ssa))"/gi;
    var sm;
    while ((sm = srtRe.exec(pHtml)) !== null) {
      var relPath = sm[1];
      var fileBase = safeDecode(sm[2]);
      var fullUrl = new URL(relPath, SUBTITLECAT_ORIGIN + "/").href;
      if (!isSafeHttpUrl(fullUrl)) continue;
      var lang = normalizeLangCode("", fileBase);
      items.push({
        id: "sc-" + compactCode(relPath).slice(-28),
        name: "[SubtitleCat] " + fileBase + " (" + langDisplayName(lang) + ")",
        lang: lang,
        url: fullUrl,
        headers: { "User-Agent": SUB_UA },
        _source: "SubtitleCat",
        _exactMatch: matchesTarget(safeDecode(pageRel), queryInfo.query)
      });
    }
    return items;
  });

  var settled = await Promise.allSettled(tasks);
  var out = [];
  for (var i = 0; i < settled.length; i++) {
    if (settled[i].status === "fulfilled" && Array.isArray(settled[i].value)) {
      out = out.concat(settled[i].value);
    }
  }
  return out;
}

// ---------------- 字幕源 3：可选自定义 JSON 接口 ----------------
async function searchCustomSource(queryInfo, urlTemplate, sourceName) {
  var tpl = String(urlTemplate || "").trim();
  if (!tpl) return [];
  if (!/^https?:\/\//i.test(tpl) || !/\{id\}/i.test(tpl)) {
    throw new Error("自定义字幕源模板必须为 HTTP(S) 地址且包含 {id} 占位符。");
  }
  var reqUrl = tpl.replace(/\{id\}/gi, encodeURIComponent(queryInfo.query));
  if (!isSafeHttpUrl(reqUrl)) {
    throw new Error("自定义字幕源地址格式不合法或包含内嵌凭据。");
  }
  var res = await Widget.http.get(reqUrl, {
    headers: { "User-Agent": SUB_UA },
    timeout: 10000
  });
  if (!res || !res.ok) {
    throw new Error((sourceName || "自定义源") + " 返回 HTTP " + (res ? res.status : "无响应"));
  }
  var data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  var rows = Array.isArray(data)
    ? data
    : (data && (data.subtitles || data.data || data.results || data.items)) || [];
  if (!Array.isArray(rows)) return [];

  var tag = String(sourceName || "自定义源").trim() || "自定义源";
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var rawUrl = typeof row === "string" ? row : (row && (row.url || row.download_url || row.src));
    if (!rawUrl) continue;
    var resolved;
    try {
      resolved = new URL(String(rawUrl).trim(), reqUrl).href;
    } catch (_) {
      continue;
    }
    if (!isSafeHttpUrl(resolved) || !SUB_EXT_RE.test(resolved)) continue;
    var name = (row && typeof row === "object" && (row.name || row.title))
      ? String(row.name || row.title).trim()
      : ("字幕 " + (i + 1));
    var lang = normalizeLangCode(row && typeof row === "object" ? (row.lang || row.language) : "", name);
    out.push({
      id: "custom-" + i + "-" + compactCode(name).slice(0, 20),
      name: "[" + tag + "] " + name + " (" + langDisplayName(lang) + ")",
      lang: lang,
      url: resolved,
      headers: { "User-Agent": SUB_UA },
      _source: tag,
      _exactMatch: matchesTarget(name, queryInfo.query)
    });
  }
  return out;
}

// ---------------- WWPlayer 字幕入口 ----------------
async function loadSubtitles(params) {
  var p = params || {};
  var queryInfo = extractQueryInfo(p);
  if (!queryInfo.query) {
    throw new Error("缺少可用于检索字幕的影片标题或番号关键词。");
  }

  var useXunlei = p.enableXunlei !== false;
  var useSubtitleCat = p.enableSubtitleCat !== false;
  var customUrl = String(p.customSourceUrl || "").trim();
  var customName = String(p.customSourceName || "自定义源").trim();

  var tasks = [];
  if (useXunlei) tasks.push(searchXunlei(queryInfo));
  if (useSubtitleCat) tasks.push(searchSubtitleCat(queryInfo));
  if (customUrl) tasks.push(searchCustomSource(queryInfo, customUrl, customName));

  if (!tasks.length) {
    throw new Error("请至少启用一个字幕来源（迅雷字幕、SubtitleCat 或自定义源）。");
  }

  var settled = await Promise.allSettled(tasks);
  var rawResults = [];
  var errors = [];
  for (var i = 0; i < settled.length; i++) {
    if (settled[i].status === "fulfilled" && Array.isArray(settled[i].value)) {
      rawResults = rawResults.concat(settled[i].value);
    } else if (settled[i].status === "rejected") {
      var reason = settled[i].reason;
      errors.push(reason && reason.message ? reason.message : String(reason));
    }
  }

  if (!rawResults.length && errors.length === tasks.length) {
    throw new Error("所有字幕源均请求失败：" + errors.join("；"));
  }

  // 按 URL 去重并按偏好语言 + 精确匹配排序
  var dedup = [];
  var seen = Object.create(null);
  for (var j = 0; j < rawResults.length; j++) {
    var item = rawResults[j];
    var key = String(item.url || "").toLowerCase();
    if (!key || seen[key]) continue;
    seen[key] = true;
    item._score = scoreSubtitle(item, queryInfo.query, p.language);
    dedup.push(item);
  }

  dedup.sort(function(a, b) { return b._score - a._score; });

  return dedup.slice(0, 40).map(function(it) {
    return {
      id: it.id,
      name: it.name,
      lang: it.lang,
      url: it.url,
      headers: it.headers
    };
  });
}
