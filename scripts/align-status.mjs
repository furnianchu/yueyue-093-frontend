import fs from 'node:fs';
const p = 'app/api/status/route.ts';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('sources: services.map')) { console.log('already aligned'); process.exit(0); }
const anchor = '      services,\n';
const block = `      sources: services.map((x: any, i: number) => ({
        id: x.id,
        name: x.name,
        kind: x.manual ? 'manual' : 'machine',
        status: x.status === 'major_outage' || x.status === 'partial_outage' ? 'outage' : x.status,
        description: x.statusLabel || '',
        link: (SOURCES[i]?.summary || '').split('/api/v2/')[0] || x.home,
        note: '',
        days: (x.days || []).map((d: any) => ({ date: d.date, impact: d.level, level: d.level })),
        incidents: (x.incidents || []).map((it: any) => ({
          name: it.name, impact: it.impact, created_at: it.created_at,
          resolved_at: null, shortlink: it.url || it.shortlink || '', status: it.status,
        })),
        error: x.error ?? null,
      })),
`;
if (!s.includes(anchor)) { console.log('ANCHOR MISS — 贴 collect() 末尾'); process.exit(1); }
fs.writeFileSync(p, s.replace(anchor, block + anchor, 1));
console.log('aligned');
