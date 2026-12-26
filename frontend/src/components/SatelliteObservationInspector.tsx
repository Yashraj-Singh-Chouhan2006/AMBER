import { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, Satellite, X } from 'lucide-react';
import type { SatelliteObservationDetail } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { SkeletonBlock } from './Primitives';
import { StatusBadge } from './StatusBadge';

interface SatelliteObservationInspectorProps {
  observation: SatelliteObservationDetail | null;
  loading?: boolean;
  error?: string | null;
  onClose: () => void;
}

export function SatelliteObservationInspector({
  observation,
  loading = false,
  error = null,
  onClose,
}: SatelliteObservationInspectorProps) {
  const [showRawRecord, setShowRawRecord] = useState(false);

  if (loading) {
    return (
      <div className="space-y-3 rounded border border-[#253241] bg-[#141C26] p-4">
        <div className="flex items-center gap-2">
          <Satellite className="h-4 w-4 text-[#E7A93B]" />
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
        className="rounded border border-[#EF6262]/40 bg-[#331216] p-4 text-xs text-[#FBCACA]"
      >
        <div className="mb-1.5 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-[#EDF2F7]">
            <AlertCircle className="h-4 w-4 text-[#EF6262]" />
            <span>Failed to load observation details</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#FBCACA] hover:text-[#EDF2F7]"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[#FBCACA]/90">{error}</p>
      </div>
    );
  }

  if (!observation) {
    return (
      <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs text-[#8998A9]">
        <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#EDF2F7]">
          <Satellite className="h-4 w-4 text-[#E7A93B]" />
          <span>Satellite Observation Inspector</span>
        </div>
        <p className="mt-2 leading-relaxed">
          Click any NOAA-21 VIIRS marker on the map to inspect raw thermal measurements,
          brightness temperatures, FRP, categorical confidence, India boundary status, raw
          source record, and revision history.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
      <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2.5">
        <div className="flex items-center gap-2">
          <Satellite className="h-4 w-4 text-[#E7A93B]" />
          <span className="font-display text-sm font-semibold text-[#EDF2F7]">
            VIIRS Observation ({observation.satellite})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[#8998A9] hover:text-[#EDF2F7]"
          aria-label="Close observation inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        <StatusBadge
          value={observation.within_india ? 'inside_india' : 'outside_india'}
          tone={observation.within_india ? 'status' : 'neutral'}
        />
        <StatusBadge value={`confidence_${observation.raw_confidence}`} tone="severity" />
        <StatusBadge value={observation.processing_status} tone="neutral" />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11px]">
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Coordinates
          </dt>
          <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
            {observation.latitude.toFixed(5)}, {observation.longitude.toFixed(5)}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Acquired (UTC)
          </dt>
          <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
            {formatUtcTimestamp(observation.acquired_at)}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            FRP
          </dt>
          <dd className="mt-0.5 font-mono font-semibold text-[#E7A93B] tabular-nums">
            {observation.frp.toFixed(2)} MW
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Brightness (TI4 / TI5)
          </dt>
          <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
            {observation.bright_ti4.toFixed(2)} K / {observation.bright_ti5.toFixed(2)} K
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Day/Night & Pixel
          </dt>
          <dd className="mt-0.5 font-mono text-[#EDF2F7]">
            {observation.daynight === 'D' ? 'Day' : 'Night'} · scan {observation.scan} / track{' '}
            {observation.track}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Dataset Version
          </dt>
          <dd className="mt-0.5 font-mono text-[#EDF2F7]">{observation.version}</dd>
        </div>
        <div className="col-span-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Source File
          </dt>
          <dd className="mt-0.5 truncate font-mono text-[#EDF2F7]">{observation.source_file}</dd>
        </div>
        <div className="col-span-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Observation Hash (SHA-256)
          </dt>
          <dd className="mt-0.5 truncate font-mono text-[#8998A9]">
            {observation.observation_hash}
          </dd>
        </div>
      </dl>

      <div className="mt-3 border-t border-[#253241] pt-2.5">
        <button
          type="button"
          onClick={() => setShowRawRecord((prev) => !prev)}
          className="flex w-full items-center justify-between text-left font-mono text-[11px] font-medium text-[#EDF2F7] hover:text-[#E7A93B]"
        >
          <span>Raw FIRMS Record</span>
          {showRawRecord ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#8998A9]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#8998A9]" />
          )}
        </button>
        {showRawRecord && (
          <pre className="mt-2 max-h-44 overflow-auto rounded border border-[#253241] bg-[#090D13] p-2.5 font-mono text-[10px] leading-relaxed text-[#EDF2F7]">
            {JSON.stringify(observation.raw_record, null, 2)}
          </pre>
        )}
      </div>

      <div className="mt-3 border-t border-[#253241] pt-2.5">
        <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
          Revision History ({observation.revisions?.length ?? 0})
        </div>
        {observation.revisions && observation.revisions.length > 0 ? (
          <ul className="space-y-1 text-[11px] text-[#8998A9]">
            {observation.revisions.map((rev) => (
              <li
                key={rev.id}
                className="flex items-center justify-between rounded border border-[#253241] bg-[#101720] px-2.5 py-1.5"
              >
                <span className="font-mono text-[#EDF2F7]">
                  Rev {rev.revision_number} · {rev.version} ({rev.raw_confidence})
                </span>
                <span className="font-mono text-[#E7A93B]">{rev.frp.toFixed(2)} MW</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="font-mono text-[11px] text-[#8998A9]">
            Initial ingestion (no subsequent revisions).
          </div>
        )}
      </div>

      <div className="mt-3 rounded border border-[#E7A93B]/25 bg-[#2C200B]/60 p-2.5 text-[11px] text-[#F7D794]">
        Scientific note: A raw VIIRS thermal anomaly indicates elevated radiance only; it does not
        confirm a wildfire or identify the burning source.
      </div>
    </div>
  );
}
