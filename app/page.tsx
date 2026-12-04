'use client';

import { useEffect, useState } from 'react';
import { NAV_ITEMS } from '../lib/nav';
import './portal.css';

type Day = { date: string; impact: string | null };
type Incident = {
  name: string;
  impact: string;
  created_at: string;
  resolved_at: string | null;
  shortlink: string;
};
type Source = {
  id: string;
  name: string;
  kind: string;
  status: string;
  description: string;
  link: string;
  note: string;
  days: Day[];
  incidents: Incident[];
  error: string | null;
};
type Payload = { generatedAt: string; sources: Source[] };

const STATUS_TEXT: Record<string, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  outage: 'Major outage',
  maintenance: 'Maintenance',
  unknown: '读不到',
};

function fmt(iso: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(+d) ? '—' : d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export default function PortalPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/status', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((j: Payload) => alive && setData(j))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const raw: any[] = (data as any)?.sources || (data as any)?.services || [];
  const normLevel = (v: any): string | null =>
    v === 'major_outage' || v === 'partial_outage' ? 'outage' : (v ?? null);
  const sources: Source[] = raw.map((x: any) => ({
    id: x.id, name: x.name,
    kind: x.kind ?? (x.manual ? 'manual' : 'machine'),
    status: x.status === 'major_outage' || x.status === 'partial_outage' ? 'outage' : x.status,
    description: x.description ?? x.statusLabel ?? '',
    link: x.link ?? x.home ?? '',
    note: x.note ?? '',
    days: (x.days || []).map((d: any) => ({ date: d.date, impact: normLevel(d.impact ?? d.level) })),
    incidents: (x.incidents || []).map((it: any) => ({
      name: it.name, impact: it.impact, created_at: it.created_at,
      resolved_at: it.resolved_at ?? null, shortlink: it.shortlink ?? it.url ?? '',
    })),
    error: x.error ?? null,
  }));
  const allDown = data ? sources.filter((s) => s.kind === 'machine').every((s) => s.status === 'unknown') : false;
  const ok = sources.filter((s) => s.status === 'operational').length;
  const bad = sources.filter((s) => s.status === 'degraded' || s.status === 'outage' || s.status === 'maintenance').length;
  const unk = sources.filter((s) => s.status === 'unknown').length;

  return (
    <main className="pt-main">
      <header className="pt-head">
        <img
          className="pt-avatar"
          src="/avatar.jpg"
          alt="站点头像"
          width={64}
          height={64}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
        <div>
          <h1>入口</h1>
          <p className="pt-sub">只指路，不在这页干活。</p>
        </div>
      </header>

      <section className="pt-section">
        <h2 className="pt-h2">导引</h2>
        <nav className="pt-nav">
          {NAV_ITEMS.map((item) => {
            const empty = !item.href;
            const cls = `pt-card${empty ? ' pt-card--empty' : ''}`;
            const inner = (
              <>
                <span className="pt-card-label">{item.label}</span>
                {item.note && <span className="pt-card-note">{item.note}</span>}
                <span className="pt-card-kind">{item.kind === 'api' ? 'API · 返回 JSON 属正常' : item.kind}</span>
              </>
            );
            return empty ? (
              <span key={item.label} className={cls}>
                {inner}
                <span className="pt-card-badge">待填</span>
              </span>
            ) : (
              <a
                key={item.label}
                className={cls}
                href={item.href}
                {...(item.kind === 'external' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {inner}
              </a>
            );
          })}
        </nav>
      </section>

      <section className="pt-section">
        <h2 className="pt-h2">服务心跳</h2>

        {!data && !failed && <p className="pt-muted">读取中…</p>}
        {(failed || !data) && failed && (
          <p className="pt-alert">状态接口读不到。不显示绿点，也不沿用上次的快照。</p>
        )}
        {data && allDown && (
          <p className="pt-alert">状态源当前读不到（抓取失败）。灰点不是「正常」，点右侧外链看官方页。</p>
        )}

        {data && (
          <>
            <div className="pt-overview">
              <span>共 {sources.length} 项</span>
              <span className="pt-dot pt-dot--ok" /> {ok} operational
              <span className="pt-dot pt-dot--bad" /> {bad} 异常
              <span className="pt-dot pt-dot--unk" /> {unk} 读不到
              <span className="pt-time">快照 {fmt(data.generatedAt)}</span>
            </div>

            {sources.map((s) => (
              <article key={s.id} className="pt-src">
                <div className="pt-src-top">
                  <span className={`pt-dot pt-dot--${s.status === 'operational' ? 'ok' : s.status === 'unknown' ? 'unk' : 'bad'}`} />
                  <strong>{s.name}</strong>
                  <span className={`pt-tag pt-tag--${s.status}`}>{STATUS_TEXT[s.status] || s.status}</span>
                  {s.link && (
                    <a className="pt-ext" href={s.link} target="_blank" rel="noopener noreferrer">
                      官方页 ↗
                    </a>
                  )}
                </div>
                <p className="pt-desc">{s.description || s.note}</p>

                {s.kind === 'machine' ? (
                  <>
                    <div className="pt-days" aria-label={`${s.name} 近 90 天可见事件`}>
                      {s.days.map((d) => (
                        <i
                          key={d.date}
                          className={`pt-day pt-day--${d.impact || 'nodata'}`}
                          title={`${d.date} · ${d.impact ? `事件 ${d.impact}` : '无可见记录 / 未采集'}`}
                        />
                      ))}
                      <span className="pt-axis">90 天前</span>
                      <span className="pt-axis pt-axis--right">今天</span>
                    </div>
                    {s.incidents.length > 0 && (
                      <ul className="pt-incidents">
                        {s.incidents.map((x, i) => (
                          <li key={i}>
                            <span className={`pt-impact pt-impact--${x.impact}`}>{x.impact}</span>
                            <a href={x.shortlink} target="_blank" rel="noopener noreferrer">{x.name}</a>
                            <small>{fmt(x.created_at)}{x.resolved_at ? ` → ${fmt(x.resolved_at)}` : ' · 未解决'}</small>
                          </li>
                        ))}
                      </ul>
                    )}
                    {s.error && <p className="pt-err">采集告警：{s.error}（对应项标 unknown）</p>}
                  </>
                ) : (
                  <p className="pt-muted">无机器可读状态接口 → 灰点 + 外链，不标 Operational。</p>
                )}
              </article>
            ))}
          </>
        )}

        <p className="pt-foot">
          灰格 = 本次快照无可见事件或未采集，<b>不等于官方全绿</b>；抓取失败一律标 unknown。
          不 iframe、不自动跳、不加载外部字体与脚本。
        </p>
      </section>
    </main>
  );
}
