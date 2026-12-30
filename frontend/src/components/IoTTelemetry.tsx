import { useEffect, useState } from 'react';
import { Droplets, Radio, Thermometer, Wind } from 'lucide-react';

const metrics = [
  ['temperature_c', 'Temperature', '°C', '#ffb07c', Thermometer],
  ['humidity_percent', 'Humidity', '%', '#76d7be', Droplets],
  ['smoke_level', 'Smoke level', 'raw', '#d79bff', Wind],
  ['smoke_ppm', 'Calibrated smoke', 'ppm', '#a8b6ff', Wind],
] as const;

interface Sample {
  device_id: string;
  timestamp: string;
  measurements: Partial<Record<(typeof metrics)[number][0], number>>;
}

interface Feed {
  samples: Sample[];
  topic: string;
  count: number;
  state: 'waiting' | 'live' | 'stale' | 'offline';
}

function Trend({ values, color, title }: { values: number[]; color: string; title: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((value, index) => ({
    x: 5 + index * 110 / (values.length - 1),
    y: max === min ? 23 : 39 - 32 * (value - min) / (max - min),
  }));
  const last = points.at(-1)!;
  return (
    <svg viewBox="0 0 120 46" className="w-2/5 max-w-44" role="img" aria-label={title + ' trend'}>
      <polyline points={points.map(p => p.x + ',' + p.y).join(' ')}
        fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="3" fill={color} />
    </svg>
  );
}

export function IoTTelemetry() {
  const [feed, setFeed] = useState<Feed>();
  const [disconnected, setDisconnected] = useState(false);

  useEffect(() => {
    const lifetime = new AbortController();
    let timer: number;
    async function refresh() {
      try {
        const response = await fetch('/iot-preview/readings', {
          signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(4000)]),
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Feed unavailable');
        const snapshot: Feed = await response.json();
        setFeed(snapshot);
        setDisconnected(false);
      } catch {
        if (!lifetime.signal.aborted) setDisconnected(true);
      } finally {
        if (!lifetime.signal.aborted) timer = window.setTimeout(refresh, 1000);
      }
    }
    void refresh();
    return () => {
      lifetime.abort();
      window.clearTimeout(timer);
    };
  }, []);

  const samples = feed?.samples ?? [];
  const current = samples.at(-1);
  const state = disconnected ? 'disconnected' : feed?.state ?? 'waiting';
  return (
    <section aria-label="Synthetic IoT readings"
      className="amber-panel px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio size={18} className="text-[#C5794B]" />
          <h2 className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-[#EDE3DA]">IoT telemetry</h2>
          <span className="border border-[#5D3827] bg-[#1F1815] px-2 py-0.5 font-mono text-[10px] tracking-wider text-[#C5794B]">
            SYNTHETIC
          </span>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-xs">
          <span role="status" className={state === 'live' ? 'text-mint' : 'text-[#C5794B]'}>
            {state.toUpperCase()}
          </span>
          {current && <span className="text-[#B8A99D]">{current.device_id} · {new Date(current.timestamp).toLocaleTimeString(
            'en-GB', { timeZone: 'Asia/Kolkata' },
          )} IST</span>}
        </div>
      </div>
      {disconnected && <p className="mt-2 text-xs">Local feed unreachable. Retrying automatically.</p>}
      {state === 'waiting' && <p className="mt-2 text-xs">Waiting for the first synthetic MQTT reading.</p>}
      {current && (
        <>
          {state !== 'live' && <p className="mt-2 text-xs">Showing the last received values.</p>}
          <div className="mt-3 grid gap-2 md:grid-cols-3">
            {metrics.map(([key, title, unit, color, Icon]) => {
              const value = current.measurements[key];
              if (value == null) return null;
              const values = samples.flatMap(sample => {
                const v = sample.measurements[key];
                return v == null ? [] : [v];
              });
              return (
                <div key={key} className="amber-subpanel flex items-center justify-between px-3 py-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#B8A99D]"><Icon size={14} color={color} />{title}</div>
                    <div className="font-display mt-1 text-2xl font-semibold text-[#EDE3DA] tabular-nums">{value} <span className="font-mono text-xs font-normal text-[#847469]">{unit}</span></div>
                  </div>
                  {values.length > 1 && <Trend values={values} color={color} title={title} />}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs opacity-80">
            <span>{feed?.count} accepted · Last {samples.length} shown</span>
            <span>Preview only · No incidents or alerts created</span>
          </div>
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer font-mono text-[11px] text-[#C5794B]">Inspect latest validated MQTT message</summary>
            <pre className="amber-subpanel mt-2 overflow-auto p-3 text-[#EDE3DA]">{feed?.topic}{'\n'}{JSON.stringify(current, null, 2)}</pre>
          </details>
        </>
      )}
    </section>
  );
}
