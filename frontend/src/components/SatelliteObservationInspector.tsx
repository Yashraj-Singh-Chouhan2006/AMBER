import { AlertCircle, Satellite, X } from 'lucide-react';
import type { SatelliteObservationDetail } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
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
  if (loading) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 text-xs text-slate-400">
        Loading satellite observation details...
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200"
      >
        <div className="mb-1.5 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 text-rose-400" />
            <span>Failed to load observation details</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-rose-300 hover:text-rose-100"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-rose-300/90">{error}</p>
      </div>
    );
  }

  if (!observation) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 text-xs text-slate-400">
        <div className="flex items-center gap-2 font-medium text-slate-200">
          <Satellite className="h-4 w-4 text-amber-400" />
          <span>Satellite Observation Inspector</span>
        </div>
        <p className="mt-2">
          Click any NOAA-21 VIIRS marker on the map to inspect raw thermal measurements,
          categorical confidence, India boundary status, and full source provenance.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-4 text-xs">
      <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Satellite className="h-4 w-4 text-amber-400" />
          <span className="font-semibold text-slate-100">
            Actual Satellite Observation ({observation.satellite})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-200"
          aria-label="Close observation inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <StatusBadge
          value={observation.within_india ? 'inside_india' : 'outside_india'}
          tone={observation.within_india ? 'status' : 'neutral'}
        />
        <StatusBadge value={`confidence_${observation.raw_confidence}`} tone="severity" />
        <StatusBadge value={observation.processing_status} tone="neutral" />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
        <div>
          <dt className="text-slate-400">Coordinates</dt>
          <dd className="font-mono text-slate-100">
            {observation.latitude.toFixed(5)}, {observation.longitude.toFixed(5)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Acquired (UTC)</dt>
          <dd className="text-slate-100">{formatUtcTimestamp(observation.acquired_at)}</dd>
        </div>
        <div>
          <dt className="text-slate-400">FRP</dt>
          <dd className="font-semibold text-amber-300">{observation.frp.toFixed(2)} MW</dd>
        </div>
        <div>
          <dt className="text-slate-400">Brightness (TI4 / TI5)</dt>
          <dd className="text-slate-100">
            {observation.bright_ti4.toFixed(2)} K / {observation.bright_ti5.toFixed(2)} K
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Day/Night & Pixel</dt>
          <dd className="text-slate-100">
            {observation.daynight === 'D' ? 'Day' : 'Night'} · scan {observation.scan} / track{' '}
            {observation.track}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Dataset Version</dt>
          <dd className="font-mono text-slate-100">{observation.version}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-slate-400">Source File</dt>
          <dd className="truncate font-mono text-slate-200">{observation.source_file}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-slate-400">Observation Hash (SHA-256)</dt>
          <dd className="truncate font-mono text-slate-400">{observation.observation_hash}</dd>
        </div>
      </dl>

      {observation.revisions && observation.revisions.length > 0 && (
        <div className="mt-3 border-t border-slate-800 pt-2.5">
          <div className="mb-1.5 text-[11px] font-medium text-slate-300">
            Revision History ({observation.revisions.length})
          </div>
          <ul className="space-y-1 text-[11px] text-slate-400">
            {observation.revisions.map((rev) => (
              <li key={rev.id} className="flex items-center justify-between">
                <span>
                  Rev {rev.revision_number} · {rev.version} ({rev.raw_confidence})
                </span>
                <span className="font-mono text-slate-300">{rev.frp.toFixed(2)} MW</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-3 rounded border border-amber-500/20 bg-amber-500/5 p-2 text-[11px] text-amber-200/90">
        Note: A raw VIIRS thermal anomaly indicates elevated radiance only; it does not
        confirm an industrial fire or identify the burning source.
      </div>
    </div>
  );
}
