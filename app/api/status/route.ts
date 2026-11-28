import { HEARTBEATS } from '../../../lib/nav';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type Impact = 'none' | 'minor' | 'major' | 'critical';
type Day = { date: string; impact: Impact | null };

const WEIGHT: Record<Impact, number> = { none: 1, minor: 2, major: 3, critical: 4 };

async function getJSON(url: string): Promise<any> {
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function mapIndicator(ind: unknown): string {
  if (ind === 'none') return 'operational';
  if (ind === 'maintenance') return 'maintenance';
  if (ind === 'minor' || ind === 'major') return 'degraded';
  if (ind === 'critical') return 'outage';
  return 'unknown';
}

// 90 天格子：只给「本次快照里看得见的事件」着色；没有记录的日子 = 灰（no data），
// 绝不把「没采到」画成「官方全绿」。
function buildDays(incidents: any[]): Day[] {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const days: Day[] = [];
  for (let i = 89; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    days.push({ date: d.toISOString().slice(0, 10), impact: null });
  }
  const index = new Map(days.map((d, i) => [d.date, i]));

  for (const inc of incidents || []) {
    const start = new Date(inc?.created_at);
    if (Number.isNaN(+start)) continue;
    const end = inc?.resolved_at ? new Date(inc.resolved_at) : start;
    const impact: Impact = (['none', 'minor', 'major', 'critical'] as string[]).includes(inc?.impact)
      ? inc.impact
      : 'minor';

    let cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    let guard = 0;
    while (cur <= last && guard++ < 120) {
      const key = cur.toISOString().slice(0, 10);
      const i = index.get(key);
      if (i !== undefined) {
        const prev = days[i].impact;
        if (prev === null || WEIGHT[impact] > WEIGHT[prev]) days[i].impact = impact;
      }
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  }
  return days;
}

async function resolve(hb: (typeof HEARTBEATS)[number]) {
  if (hb.kind === 'manual') {
    return {
      id: hb.id,
      name: hb.name,
      kind: 'manual',
      status: 'unknown',
      description: '无机器可读状态，仅提供外链',
      link: hb.link,
      note: hb.note,
      days: [],
      incidents: [],
      error: null,
    };
  }

  const [sum, inc] = await Promise.allSettled([
    getJSON(hb.summaryUrl!),
    getJSON(hb.incidentsUrl!),
  ]);

  const summary = sum.status === 'fulfilled' ? sum.value : null;
  const allIncidents: any[] = inc.status === 'fulfilled' ? (inc.value?.incidents || []) : [];
  const failures: string[] = [];
  if (sum.status === 'rejected') failures.push(`summary: ${String(sum.reason?.message || sum.reason)}`);
  if (inc.status === 'rejected') failures.push(`incidents: ${String(inc.reason?.message || inc.reason)}`);

  if (!summary) {
    return {
      id: hb.id,
      name: hb.name,
      kind: 'machine',
      status: 'unknown',
      description: '状态源当前读不到',
      link: hb.link,
      note: hb.note,
      days: buildDays(allIncidents),
      incidents: [],
      error: failures.join('; ') || 'empty response',
    };
  }

  const recent = [...allIncidents]
    .sort((a, b) => +new Date(b?.created_at || 0) - +new Date(a?.created_at || 0))
    .slice(0, 6)
    .map((x) => ({
      name: String(x?.name || 'Incident'),
      impact: String(x?.impact || 'none'),
      created_at: String(x?.created_at || ''),
      resolved_at: x?.resolved_at || null,
      shortlink: x?.shortlink || hb.link,
    }));

  return {
    id: hb.id,
    name: hb.name,
    kind: 'machine',
    status: mapIndicator(summary?.status?.indicator),
    description: String(summary?.status?.description || ''),
    link: hb.link,
    note: hb.note,
    days: buildDays(allIncidents),
    incidents: recent,
    error: failures.length ? failures.join('; ') : null,
  };
}

export async function GET() {
  const sources = await Promise.all(HEARTBEATS.map(resolve));
  return new Response(
    JSON.stringify({ generatedAt: new Date().toISOString(), sources }),
    {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    },
  );
}
