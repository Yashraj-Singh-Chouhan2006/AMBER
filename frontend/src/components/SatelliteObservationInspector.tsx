import { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, MapPinned, Satellite, X } from 'lucide-react';
import { amberApi } from '../services/api';
import type { SatelliteObservationDetail } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { SkeletonBlock } from './Primitives';
import { StatusBadge } from './StatusBadge';

interface CoordinateContext {
  within_india: boolean;
  india_region: string;
  nearest_reference_hub: { name: string; state: string; distance_km: number };
  worldcover_tile: { filename: string; present_locally: boolean };
}

interface SatelliteObservationInspectorProps {
  observation: SatelliteObservationDetail | null;
  loading?: boolean;
  error?: string | null;
  onClose: () => void;
}

const DT_LABEL_CLASSES =
  'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

export function SatelliteObservationInspector({
  observation,
  loading = false,
  error = null,
  onClose,
}: SatelliteObservationInspectorProps) {
  const [showRawRecord, setShowRawRecord] = useState(false);
  const [geoContext, setGeoContext] = useState<CoordinateContext | null>(null);

  useEffect(() => {
    if (!observation) {
      setGeoContext(null);
      return;
    }
    let active = true;
    amberApi
      .getCoordinateContext(observation.latitude, observation.longitude)
      .then((ctx) => {
        if (active) setGeoContext(ctx);
      })
      .catch(() => {
        if (active) setGeoContext(null);
      });
    return () => {
      active = false;
    };
  }, [observation]);

  if (loading) {
    return (
      <div className="amber-panel space-y-3 p-4">
        <div className="flex items-center gap-2">
          <Satellite aria-hidden="true" className="h-4 w-4 text-gold" />
          <SkeletonBlock className="h-4 w-44" />
        </div>
        <SkeletonBlock className="h-3 w-32" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <SkeletonBlock className="h-8 w-full" />
          <SkeletonBlock className="h-8 w-full" />
          <SkeletonBlock className="h-8 w-full" />
          <SkeletonBlock className="h-8 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-crimson/40 bg-crimson/[0.09] p-4 text-xs text-[#ffd0d5]"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <AlertCircle aria-hidden="true" className="h-4 w-4 text-crimson" />
            <span>Failed to load observation details</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#ffd0d5] transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
            aria-label="Dismiss error"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <p className="leading-5 text-[#ffd0d5]/90">{error}</p>
      </div>
    );
  }

  if (!observation) {
    return (
      <div className="amber-panel p-4 text-xs">
        <div className="flex items-center gap-2 font-display text-[15px] font-semibold text-ink">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/25 bg-gold/10 text-gold">
            <Satellite aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span>Satellite Observation Inspector</span>
        </div>
        <p className="mt-2.5 leading-relaxed text-ink-muted">
          Click any NOAA-21 VIIRS marker on the map to inspect raw thermal measurements,
          brightness temperatures, FRP, categorical confidence, India boundary status, raw
          source record, and revision history.
        </p>
      </div>
    );
  }

  return (
    <div className="amber-panel p-4 text-xs">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/25 bg-gold/10 text-gold">
            <Satellite aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
            VIIRS Observation ({observation.satellite})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line/60 bg-white/[0.03] text-ink-muted transition-[background-color,border-color,color] duration-300 hover:border-sun/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
          aria-label="Close observation inspector"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-3.5 flex flex-wrap gap-1.5">
        <StatusBadge
          value={observation.within_india ? 'inside_india' : 'outside_india'}
          tone={observation.within_india ? 'status' : 'neutral'}
        />
        <StatusBadge value={`confidence_${observation.raw_confidence}`} tone="severity" />
        <StatusBadge value={observation.processing_status} tone="neutral" />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[11px]">
        <div>
          <dt className={DT_LABEL_CLASSES}>Coordinates</dt>
          <dd className="mt-0.5 font-mono text-ink tabular-nums">
            {observation.latitude.toFixed(5)}, {observation.longitude.toFixed(5)}
          </dd>
        </div>
        <div>
          <dt className={DT_LABEL_CLASSES}>Acquired (UTC)</dt>
          <dd className="mt-0.5 font-mono text-ink tabular-nums">
            {formatUtcTimestamp(observation.acquired_at)}
          </dd>
        </div>
        <div>
          <dt className={DT_LABEL_CLASSES}>FRP</dt>
          <dd className="mt-0.5 font-mono font-semibold text-sun tabular-nums">
            {observation.frp.toFixed(2)} MW
          </dd>
        </div>
        <div>
          <dt className={DT_LABEL_CLASSES}>Brightness (TI4 / TI5)</dt>
          <dd className="mt-0.5 font-mono text-ink tabular-nums">
            {observation.bright_ti4.toFixed(2)} K / {observation.bright_ti5.toFixed(2)} K
          </dd>
        </div>
        <div>
          <dt className={DT_LABEL_CLASSES}>Day/Night & Pixel</dt>
          <dd className="mt-0.5 font-mono text-ink">
            {observation.daynight === 'D' ? 'Day' : 'Night'} · scan {observation.scan} / track{' '}
            {observation.track}
          </dd>
        </div>
        <div>
          <dt className={DT_LABEL_CLASSES}>Dataset Version</dt>
          <dd className="mt-0.5 font-mono text-ink">{observation.version}</dd>
        </div>
        <div className="col-span-2">
          <dt className={DT_LABEL_CLASSES}>Source File</dt>
          <dd className="mt-0.5 truncate font-mono text-ink">{observation.source_file}</dd>
        </div>
        <div className="col-span-2">
          <dt className={DT_LABEL_CLASSES}>Observation Hash (SHA-256)</dt>
          <dd className="mt-0.5 truncate font-mono text-ink-faint">
            {observation.observation_hash}
          </dd>
        </div>
      </dl>

      {geoContext && (
        <div className="mt-3.5 border-t border-line/60 pt-3">
          <div className={`mb-1.5 flex items-center gap-1.5 ${DT_LABEL_CLASSES}`}>
            <MapPinned aria-hidden="true" className="h-3 w-3 text-gold" />
            <span>India Geospatial Context</span>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-line/60 bg-[#170c24]/70 p-2.5 font-mono text-[10.5px] text-ink">
            <div>
              <span className="text-ink-faint">Region: </span>
              <span>{geoContext.india_region}</span>
            </div>
            <div>
              <span className="text-ink-faint">Nearest Hub: </span>
              <span>
                {geoContext.nearest_reference_hub.distance_km.toFixed(1)} km ·{' '}
                {geoContext.nearest_reference_hub.name}
              </span>
            </div>
            <div className="col-span-2 truncate text-[10px] text-ink-muted">
              WorldCover: {geoContext.worldcover_tile.filename} (
              {geoContext.worldcover_tile.present_locally ? 'local' : 'not local'})
            </div>
          </div>
        </div>
      )}

      <div className="mt-3.5 border-t border-line/60 pt-3">
        <button
          type="button"
          onClick={() => setShowRawRecord((prev) => !prev)}
          className="flex w-full items-center justify-between rounded-lg text-left font-mono text-[11px] font-medium text-ink-muted transition-colors hover:text-sun focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
        >
          <span>Raw FIRMS Record</span>
          {showRawRecord ? (
            <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-ink-faint" />
          ) : (
            <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 text-ink-faint" />
          )}
        </button>
        {showRawRecord && (
          <pre className="mt-2 max-h-44 overflow-auto rounded-xl border border-line/70 bg-[#100817] p-3 font-mono text-[10px] leading-relaxed text-ink-muted">
            {JSON.stringify(observation.raw_record, null, 2)}
          </pre>
        )}
      </div>

      <div className="mt-3.5 border-t border-line/60 pt-3">
        <div className={`mb-1.5 ${DT_LABEL_CLASSES}`}>
          Revision History ({observation.revisions?.length ?? 0})
        </div>
        {observation.revisions && observation.revisions.length > 0 ? (
          <ul className="space-y-1 text-[11px] text-ink-muted">
            {observation.revisions.map((rev) => (
              <li
                key={rev.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line/60 bg-[#170c24]/70 px-2.5 py-1.5"
              >
                <span className="font-mono text-ink">
                  Rev {rev.revision_number} · {rev.version} ({rev.raw_confidence})
                </span>
                <span className="shrink-0 font-mono text-sun tabular-nums">
                  {rev.frp.toFixed(2)} MW
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="font-mono text-[11px] text-ink-faint">
            Initial ingestion (no subsequent revisions).
          </div>
        )}
      </div>

      <div className="mt-3.5 rounded-xl border border-gold/25 bg-gold/[0.08] p-3 text-[11px] leading-5 text-sun">
        Scientific note: A raw VIIRS thermal anomaly indicates elevated radiance only; it does not
        confirm a wildfire or identify the burning source.
      </div>
    </div>
  );
}
