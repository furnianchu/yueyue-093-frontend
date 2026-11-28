# 导引 + 状态看板（Next.js / Cloudflare Workers 版）

适用仓库：`furnianchu/yueyue-093-frontend`
形态：`app/page.tsx` + `wrangler.toml` + `open-next.config.ts` → Next.js App Router，OpenNext 部署到 Cloudflare Workers。

## 这套为什么不用 workflow

`app/api/status/route.ts` 是同域服务端代理：浏览器只请求 `/api/status`，由 Worker 去抓官方 statuspage JSON。
服务端 fetch 不受 CORS 限制，也不吃浏览器缓存，所以：

- 不需要 `status.json` 快照文件
- 不需要 `.github/workflows/status.yml` 定时抓取
- 不需要 status-bot 自动 commit
- 不需要 `_headers` / `vercel.json`（Response 自己带 `Cache-Control: no-store`）

**真·一次 push，之后每次访问都是实时抓。**

## 上一个纯静态包请全部丢弃

`index.html`、`status.json`、`scripts/fetch-status.mjs`、`_headers`、`vercel.json`、
`.github/workflows/status.yml` —— 一个都不要传进这个仓库。
根目录塞 `index.html` 不会接管 Next.js 的 `/`。

## 顺序（备份必须在解压之前）

> Termux 自带的是 Info-ZIP UnZip 6.00，**不支持 `-O`**（那是 Debian 补丁版才有的参数）。
> 本包内所有文件名均为 ASCII，直接 `unzip -o` 即可，不需要任何编码参数。

```sh
cd ~ && git clone https://github.com/furnianchu/yueyue-093-frontend.git site && cd site
```
```sh
cp app/page.tsx app/home-view.tsx     # ① 原首页原地备份（已做过可跳过）
```
```sh
unzip -o ~/storage/downloads/portal-next.zip
```
```sh
git add -A && git commit -m "feat: / 导引栏 + 服务心跳" && git push
```

推完 Cloudflare 自动拉起部署。想立刻看状态数据，打开 `/` 即可；若平台有构建缓存，等一次部署完成再刷。

### 为什么 /home 不会断

`app/home/page.tsx` 只有一行 `export { default } from '../home-view'`。
真正的组件仍在 `app/home-view.tsx`，物理目录和原来的 `app/page.tsx` 完全一样，
所以它内部 `../components/...`、`../lib/...` 之类相对导入一层都不用改。
若原页面另有 `export const metadata`，`/home` 不会继承，需要的话在 `app/home/page.tsx` 补一行具名导出。

## 唯一要填的文件：`lib/nav.ts`

- `NAV_ITEMS`：把 `href: ''` 的两项补成完整 `https://` 地址；留空会渲染成「待填」灰卡，不产生死链。
  跨项目一律写绝对 URL，别写 `/api/heir` 这种相对路径，否则会拼到当前域。
- `HEARTBEATS`：X 与 pixiv 没有可确认的机器可读状态 API，保持 `kind: 'manual'`（灰点 + 外链）。
  若你找到并核验了官方接口，再改成 `machine` 并补 `summaryUrl` / `incidentsUrl`。

新增导引入口 = 复制一行改 `label` / `href` / `kind`；新增心跳 = 复制一个 HEARTBEATS 项。

## 数据源与诚实口径

| 源 | 方式 | 说明 |
|---|---|---|
| GitHub | 官方 statuspage v2 `summary.json` + `incidents.json` | 当前状态 + 90 天可见事件 |
| Cloudflare | 同上 | 同上 |
| X | manual | 无核验过的公开状态 API，灰点 + 外链 |
| pixiv | manual | 仅站内公告，灰点 + 外链 |

- **灰格 = 本次快照无可见事件或未采集，不等于官方全绿。** 没数据的日子绝不画绿。
- 任一 fetch 失败 → 该项 `unknown` + 页面显示采集告警，不沿用上次结果、不假装正常。
- `dynamic = 'force-dynamic'` + `revalidate = 0` + `cache-control: no-store`，防的是这一路踩过的 304 / 旧快照装实时。
- 总览只统计你自己这 4 项，**不抄 Cloudflare 那个 132 / 130 / 2 / 0**。
- 不 iframe 官方状态页、不自动跳、不加载任何外部字体与脚本（避开「隐藏了部分内容」那串）。

## 验收

1. 打开 `/` → 导引卡片 + 4 个心跳源都在，灰点源不应显示 Operational。
2. 打开 `/home` → 原首页照常渲染，控制台无 404 / 模块找不到。
3. 临时把 `lib/nav.ts` 里 GitHub 的 `summaryUrl` 改成一个不存在的地址并推一次：
   GitHub 那项应变成「读不到」+ 采集告警，**而不是一排绿格**。
4. 手机窄屏下 90 格应能折行，不横向溢出。

## 边界

- Worker 能否出网到 `*.statuspage.io` / `githubstatus.com` 我这边出口被 403 挡了，没验到；
  失败路径已经写好（unknown），不是超时白屏。
- `app/layout.tsx`、`app/globals.css`、`next.config.ts`、`wrangler.toml` 全部不动。
  样式全在 `app/portal.css` 且统一 `pt-` 前缀，不污染现有全局样式。
  若构建报「global CSS 只能在 layout 引入」，把 `app/page.tsx` 里的 `import './portal.css'`
  挪到 `app/layout.tsx` 即可，其余不用改。
- **ascii-full 仓库一个字节不碰**：Release / tag / 四平台包 / mp4 都不动。
