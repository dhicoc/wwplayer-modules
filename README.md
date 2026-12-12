# WWPlayer 影视内容模块集合

适用于 **WWPlayer（宿主契约 7）** 的纯标准 JS 影视内容模块，零外部依赖，支持分类浏览、筛选、搜索、多线路详情、精准画质匹配以及默认最高画质优先起播。

## 模块列表与导入直链

| 模块名称 | 模块 ID | 文件路径 | GitHub Raw 导入链接 |
| --- | --- | --- | --- |
| MiNO 秒播4K | `mino.4k.catalog` | [`modules/mino-4k.js`](modules/mino-4k.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/mino-4k.js` |
| 山楂4K | `shanzha.4k.catalog` | [`modules/shanzha-4k.js`](modules/shanzha-4k.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/shanzha-4k.js` |
| 片帝4K | `piandi.4k.catalog` | [`modules/piandi-4k.js`](modules/piandi-4k.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/piandi-4k.js` |
| PikPak 分享 | `pikpak.share.catalog` | [`modules/pikpak-share.js`](modules/pikpak-share.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/pikpak-share.js` |
| 多源字幕 (迅雷 + SubtitleCat) | `missavplus.multi.subtitle` | [`modules/multi-source-subtitle.js`](modules/multi-source-subtitle.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/multi-source-subtitle.js` |

## 主要特性

- **纯标准 JS（ES2020）**：内置 P-256 ECDH、HKDF-SHA256、HMAC-SHA256、AES-256-GCM、MD5，无需外部依赖或 Node 环境。
- **最高画质优先起播**：自动并发解析可用线路，过滤失效线路，按 `8K > 4K > 2K > 1080P > 720P > 480P > 标清` 严格降序排列，并将最优线路设为默认（`isDefault: true`）。
- **电影 / 剧集精准区分**：电影直接返回正片多线路（自动过滤特辑/花絮/彩蛋/预告，不产生冗余选集）；剧集支持完整选集目录、首集预填线路与单集独立解析。
- **跨 Worker 会话持久化**：通过 `Widget.storage` 持久化会话密钥 / Cookie，支持自动重握手。
- **PikPak 分享模块增强（v2.2.0）**：支持每行一条导入多条 PikPak 分享链接（可自定义分类名称与提取码），无限层级递归深挖任意格式视频、页面仅呈现纯视频、原画容器优先；内置单设备复用、请求节流、24 小时索引缓存与风控熔断保护；支持可选账号登录（账号密码 / Refresh Token）与智能省配额转存（≤38 分钟短片纯游客 0 登录 0 转存，仅长片才转存至专用目录 `WWPlayer_Temp` 并在切新片时永久滚动清理旧文件）。
- **多源字幕模块（v1.0.0）**：并发聚合迅雷字幕、SubtitleCat 与可选自定义 JSON 字幕源，自动提取番号与清洗片名，仅返回独立 SRT/ASS/VTT/SSA 文件直链，中文优先排序。

## 导入方式

在 WWPlayer 的 **模块管理** 中，直接粘贴上方任意模块的 **GitHub Raw 导入链接**，或下载对应的 `.js` 文件本地导入即可。影视站模块已内置默认参数无需填写；**PikPak 分享** 模块导入后，在模块设置中按每行一条粘贴你的 PikPak 分享链接即可使用。
