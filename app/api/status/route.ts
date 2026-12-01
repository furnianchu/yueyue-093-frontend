import { SOURCES } from './sources'

export const dynamic = 'force-dynamic'

const DAY = 86_400_000
const WINDOW_MS = 5 * 60_000   // 定时档：5 分钟内复用同一份快照
const FRESH_MIN_MS = 60_000    // 实时档：每实例 60 秒最多真抓一次
const TIMEOUT_MS = 8_000

const RANK: Record<string, number> = {
  operational: 0,
  maintenance: 1,
  degraded: 2,
  partial_outage: 3,
  major_outage: 4,
}
type Level = keyof typeof RANK
type Day = { date: string; level: Level | 'unknown' }

// —— 模块级缓存：每个 Worker isolate 各自一份，不跨实例共享 ——
type Result = { body: string; tag: string }
let snapshot: { at: number; body: string } | null = null
let inflight: Promise<Result> | null = null
let lastFreshAt = 0

async function getJSON(url: string, ms = TIMEOUT_MS): Promise<any> {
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
  if (mt.status === 'rejected' && !/404/.test(String(mt.reason))) errors.push(`maintenances: ${mt.reason}`)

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
      name: it.name, status: it.status, impact: it.impact,
      created_at: it.created_at, url: it.shortlink,
    })),
    ...(errors.length ? { error: errors.join('; ') } : {}),
  }
}

async function collect(): Promise<string> {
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
  return JSON.stringify({
    generatedAt: new Date().toISOString(),
    services,
    note: '灰格 = 无数据 / 未采集，不等于官方全绿；聚合状态不代表每个组件都正常',
  })
}

// 并发锁：窗口过期的那一刻只放一个真抓，其余复用同一个 Promise，防惊群
function refresh(tagOnOk: string): Promise<Result> {
  if (!inflight) {
    inflight = collect()
      .then((body): Result => {
        const svc = JSON.parse(body).services as Array<{ status?: string }>
        const allUnknown = svc.length === 0 || svc.every(s => s.status === 'unknown')
        if (!allUnknown) snapshot = { at: Date.now(), body }
        return { body, tag: allUnknown ? 'PROBE-FAILED' : tagOnOk }
      })
      .catch((): Result => {
        // 抓失败不清缓存，用旧快照顶着并标 STALE，不把整页打成「读不到」
        if (snapshot) return { body: snapshot.body, tag: 'STALE' }
        return {
          body: JSON.stringify({
            generatedAt: new Date().toISOString(), services: [],
            note: '采集失败且无历史快照',
          }),
          tag: 'ERROR',
        }
      })
      .finally(() => { inflight = null })
  }
  return inflight
}

function current(force: boolean): Promise<Result> {
  const now = Date.now()
  const age = snapshot ? now - snapshot.at : Infinity

  // 定时档：窗口内一律 HIT，零出网
  if (!force && snapshot && age < WINDOW_MS) {
    return Promise.resolve({ body: snapshot.body, tag: 'HIT' })
  }
  // 实时档：60 秒内的重复 ?fresh=1 直接回快照，挡住循环 curl
  if (force && snapshot && now - lastFreshAt < FRESH_MIN_MS) {
    return Promise.resolve({ body: snapshot.body, tag: 'FRESH-RATE-LIMITED' })
  }
  if (force) lastFreshAt = now
  return refresh(force ? 'FRESH' : 'MISS')
}

export async function GET(req: Request) {
  const force = new URL(req.url).searchParams.has('fresh')
  const { body, tag } = await current(force)
  return new Response(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // 浏览器永远不吃旧快照；节流做在 Worker 内存里，不靠 Cache-Control
      'cache-control': 'no-store, max-age=0',
      'x-status-mode': tag,
      'x-content-type-options': 'nosniff',
    },
  })
}
