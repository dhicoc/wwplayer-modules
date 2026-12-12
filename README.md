# WWPlayer 影视内容模块集合

适用于 **WWPlayer（宿主契约 7）** 的纯标准 JS 影视内容模块，零外部依赖，支持分类浏览、筛选、搜索、多线路详情、精准画质匹配以及默认最高画质优先起播。

## 模块列表与导入直链

| 模块名称 | 模块 ID | 文件路径 | GitHub Raw 导入链接 |
| --- | --- | --- | --- |
| MiNO 秒播4K | `mino.4k.catalog` | [`modules/mino-4k.js`](modules/mino-4k.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/mino-4k.js` |
| 山楂4K | `shanzha.4k.catalog` | [`modules/shanzha-4k.js`](modules/shanzha-4k.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/shanzha-4k.js` |
| 片帝4K | `piandi.4k.catalog` | [`modules/piandi-4k.js`](modules/piandi-4k.js) | `https://raw.githubusercontent.com/dhicoc/wwplayer-modules/main/modules/piandi-4k.js` |

## 主要特性

- **纯标准 JS（ES2020）**：内置 P-256 ECDH、HKDF-SHA256、HMAC-SHA256、AES-256-GCM、MD5，无需外部依赖或 Node 环境。
- **最高画质优先起播**：自动并发解析可用线路，过滤失效线路，按 `8K > 4K > 2K > 1080P > 720P > 480P > 标清` 严格降序排列，并将最优线路设为默认（`isDefault: true`）。
- **电影 / 剧集精准区分**：电影直接返回正片多线路（自动过滤特辑/花絮/彩蛋/预告，不产生冗余选集）；剧集支持完整选集目录、首集预填线路与单集独立解析。
- **跨 Worker 会话持久化**：通过 `Widget.storage` 持久化会话密钥 / Cookie，支持自动重握手。

## 导入方式

在 WWPlayer 的 **模块管理** 中，直接粘贴上方任意模块的 **GitHub Raw 导入链接**，或下载对应的 `.js` 文件本地导入即可。所有全局参数均已提供可用默认值，无需额外填写。
