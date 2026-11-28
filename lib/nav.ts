// 唯一需要你编辑的文件：把 href / link 里留空的补成完整 https:// 地址。
// 留空的项会在页面上渲染成「待填」灰卡，不产生死链。

export type NavItem = {
  label: string;
  href: string;
  note?: string;
  kind: 'page' | 'api' | 'external';
};

export const NAV_ITEMS: NavItem[] = [
  { label: '原首页 / PV 展示', href: '/home', note: '原来的 /，已原样挪到 /home', kind: 'page' },
  { label: 'ascii-full 仓库', href: 'https://github.com/furnianchu/ascii-full', note: '本地工具链与 Release 包', kind: 'external' },
  { label: 'heir API', href: '', note: '填你的 API 域 + /api/heir；点开返回 JSON 属正常', kind: 'api' },
  { label: 'B站 成片', href: '', note: '填视频完整链接；按需替换或删掉这条', kind: 'external' },
  // 新增入口：复制一行，改 label / href / kind 即可。
];

export type Heartbeat = {
  id: string;
  name: string;
  kind: 'machine' | 'manual';
  summaryUrl?: string;
  incidentsUrl?: string;
  link: string;
  note: string;
};

// machine：有官方机器可读 JSON，服务端抓真状态。
// manual：没有可确认的公开状态 API，一律灰点 + 外链，绝不标 Operational。
export const HEARTBEATS: Heartbeat[] = [
  {
    id: 'github',
    name: 'GitHub',
    kind: 'machine',
    summaryUrl: 'https://www.githubstatus.com/api/v2/summary.json',
    incidentsUrl: 'https://www.githubstatus.com/api/v2/incidents.json',
    link: 'https://www.githubstatus.com',
    note: '官方 statuspage v2',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    kind: 'machine',
    summaryUrl: 'https://www.cloudflarestatus.com/api/v2/summary.json',
    incidentsUrl: 'https://www.cloudflarestatus.com/api/v2/incidents.json',
    link: 'https://www.cloudflarestatus.com',
    note: '官方 statuspage v2',
  },
  {
    id: 'x',
    name: 'X',
    kind: 'manual',
    link: '',
    note: '未核验到可确认的机器可读接口；常被引用的入口是 status.x.com，按需填入',
  },
  {
    id: 'pixiv',
    name: 'pixiv',
    kind: 'manual',
    link: 'https://www.pixiv.net/',
    note: '仅站内公告，无公开状态 API；具体公告页路径未核验，按需替换',
  },
];
