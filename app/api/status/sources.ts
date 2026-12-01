export type Source = {
  id: string
  name: string
  home: string
  summary?: string
  manual?: boolean
  note?: string
}

// 仅收录已实测返回 JSON 的官方 Statuspage 端点。
// Replicate（跳 cloudflarestatus 人读页）、Cursor（301 落 status.x.ai 且空 body）、
// Docker（000 且路径无官方背书）暂不收录。
// Hugging Face 本机 000 不算数，保留给 Worker 自行判定，失败即 unknown。
export const SOURCES: Source[] = [
  { id: 'github',  name: 'GitHub',       home: 'https://github.com',     summary: 'https://www.githubstatus.com/api/v2/summary.json' },
  { id: 'cf',      name: 'Cloudflare',   home: 'https://cloudflare.com', summary: 'https://www.cloudflarestatus.com/api/v2/summary.json' },
  { id: 'vercel',  name: 'Vercel',       home: 'https://vercel.com',     summary: 'https://www.vercel-status.com/api/v2/summary.json' },
  { id: 'openai',  name: 'OpenAI',       home: 'https://openai.com',     summary: 'https://status.openai.com/api/v2/summary.json' },
  { id: 'claude',  name: 'Claude',       home: 'https://claude.ai',      summary: 'https://status.claude.com/api/v2/summary.json' },
  { id: 'discord', name: 'Discord',      home: 'https://discord.com',    summary: 'https://discordstatus.com/api/v2/summary.json' },
  { id: 'npm',     name: 'npm',          home: 'https://npmjs.com',      summary: 'https://status.npmjs.org/api/v2/summary.json' },
  { id: 'hf',      name: 'Hugging Face', home: 'https://huggingface.co', summary: 'https://status.huggingface.co/api/v2/summary.json' },

  // 只有人读公告，没有官方机器可读探针：灰点 + 外链，绝不标 Operational
  { id: 'x',     name: 'X',     home: 'https://x.com',               manual: true, note: '官方状态经帮助中心 / 官方 X 发布，无公开 JSON' },
  { id: 'pixiv', name: 'pixiv', home: 'https://help.pixiv.digital/', manual: true, note: '维护 / 障害公告为人读页面，无实时探针' },
]
