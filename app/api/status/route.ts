import { SOURCES } from './sources'

export const dynamic = 'force-dynamic'

const DAY = 86_400_000
const RANK: Record<string, number> = {
  operational: 0,
  maintenance: 1,
  degraded: 2,
  partial_outage: 3,
  major_outage: 4,
}
type Level = keyof typeof RANK

type Day = { date: string; level: Level | 'unknown' }

async function getJSON(url: string, ms = 8000): Promise<any> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const text = await res.text()
    if (!text.trim().startsWith('{')) throw new Error('返回的不是 JSON')
    return JSON.parse(text)
  } finally {
    clearTimeout(timer)
  }
}

function fromIndicator(indicator: string): Level | 'unknown' {
  const i = (indicator || '').toLowerCase()
  if (i === 'none' || i === 'operational') return 'operational'
  if (i.includes('maintenance')) return 'maintenance'
  if (i.includes('minor') || i === 'degraded_performance') return 'degraded'
  if (i.includes('critical')) return 'major_outage'
  if (i.includes('major') || i.includes('partial')) return 'partial_outage'
  return 'unknown'
}

function fromImpact(impact: string): Level {
  switch ((impact || '').toLowerCase()) {
    case 'none': return 'operational'
    case 'minor': return 'degraded'
    case 'major': return 'partial_outage'
    case 'critical': return 'major_outage'
    case 'maintenance': return 'maintenance'
    default: return 'degraded'
  }
}

function buildDays(incidents: any[], maints: any[]): Day[] {
  const map = new Map<string, Level>()
  const now = Date.now()
  const dates: string[] = []
  for (let d = 89; d >= 0; d--) {
    dates.push(new Date(now - d * DAY).toISOString().slice(0, 10))
  }

  const put = (raw: string, lv: Level) => {
    const key = (raw || '').slice(0, 10)
    if (!key || !dates.includes(key)) return
    const prev = map.get(key)
    if (!prev || RANK[lv] > RANK[prev]) map.set(key, lv)
  }

  for (const it of incidents ?? []) put(it.created_at || it.updated_at, fromImpact(it.impact))
  for (const m of maints ?? []) put(m.scheduled_for || m.created_at, 'maintenance')

  // 没记录的日子是 no data，不是全绿
  return dates.map((date) => ({ date, level: map.get(date) ?? 'unknown' }))
}

async function probe(src: (typeof SOURCES)[number]) {
  if (src.manual || !src.summary) {
    return {
      id: src.id, name: src.name, home: src.home, manual: true,
      status: 'unknown', statusLabel: '仅公告', note: src.note,
      days: [], incidents: [],
    }
  }

  const base = src.summary.replace(/\/api\/v2\/summary\.json.*$/, '/api/v2')
  const [sum, inc, mt] = await Promise.allSettled([
    getJSON(src.summary),
    getJSON(`${base}/incidents.json`),
    getJSON(`${base}/scheduled-maintenances.json`),
  ])

  const errors: string[] = []
  if (sum.status === 'rejected') errors.push(`summary: ${sum.reason}`)
  if (inc.status === 'rejected') errors.push(`incidents: ${inc.reason}`)
  if (mt.status === 'rejected') errors.push(`maintenances: ${mt.reason}`)

  if (sum.status === 'rejected') {
    return {
      id: src.id, name: src.name, home: src.home, manual: false,
      status: 'unknown', statusLabel: '读不到',
      days: buildDays([], []), incidents: [], error: errors.join('; '),
    }
  }

  const s = sum.value
  const incidents = (inc.status === 'fulfilled' ? inc.value.incidents : []) ?? []
  const maints = (mt.status === 'fulfilled' ? mt.value.scheduled_maintenances : []) ?? []

  return {
    id: src.id, name: src.name, home: src.home, manual: false,
    status: fromIndicator(s?.status?.indicator),
    statusLabel: s?.status?.description || s?.status?.indicator || '未知',
    days: buildDays(incidents, maints),
    incidents: incidents.slice(0, 5).map((it: any) => ({
      name: it.name,
      status: it.status,
      impact: it.impact,
      created_at: it.created_at,
      url: it.shortlink,
    })),
    ...(errors.length ? { error: errors.join('; ') } : {}),
  }
}

export async function GET() {
  const settled = await Promise.allSettled(SOURCES.map(probe))
  const services = settled.map((r, i) =>
    r.status === 'fulfilled'
      ? r.value
      : {
          id: SOURCES[i].id, name: SOURCES[i].name, home: SOURCES[i].home,
          manual: !!SOURCES[i].manual, status: 'unknown', statusLabel: '读不到',
          days: [], incidents: [], error: String(r.reason),
        },
  )

  return Response.json(
    {
      generatedAt: new Date().toISOString(),
      services,
      note: '灰格 = 无数据 / 未采集，不等于官方全绿；聚合状态不代表每个组件都正常',
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' } },
  )
}
