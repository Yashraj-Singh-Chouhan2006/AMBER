import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Filter, Radio, RotateCcw, X } from 'lucide-react';
import {
  EmptyState,
  ErrorBanner,
  SkeletonBlock,
  SummaryCardsSkeleton,
} from '../components/Primitives';
import { StatusBadge } from '../components/StatusBadge';
import { amberApi } from '../services/api';
import type { DetectionEvent } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

function getAssociatedIncidentId(det: DetectionEvent): string | null {
  const fromMeta = det.metadata?.incident_id;
  if (typeof fromMeta === 'string' && fromMeta.trim() !== '') return fromMeta;
  const fromEvidence = det.evidence?.incident_id;
  if (typeof fromEvidence === 'string' && fromEvidence.trim() !== '') return fromEvidence;
  return null;
}

const FILTER_LABEL_CLASSES = 'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';
const DT_LABEL_CLASSES = 'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

export function DetectionEventsPage() {
  const [detections, setDetections] = useState<DetectionEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchTick, setFetchTick] = useState<number>(0);

  // Server-supported query parameters for GET /api/v1/detections
  const [sourceTypeFilter, setSourceTypeFilter] = useState<string>('');
  const [limit, setLimit] = useState<number>(50);
  const [offset, setOffset] = useState<number>(0);

  // Client-side refinements on the fetched slice
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | 'observed' | 'simulated'>('all');
  const [minConfidence, setMinConfidence] = useState<string>('0');

  const [selectedDetection, setSelectedDetection] = useState<DetectionEvent | null>(null);

  useEffect(() => {
    let active = true;
    const loadDetections = async () => {
      try {
        const rows = await amberApi.getDetections({
          source_type: sourceTypeFilter || undefined,
          limit,
          offset,
        });
        if (!active) return;
        setDetections(rows);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load detection events');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadDetections();
    return () => {
      active = false;
    };
  }, [sourceTypeFilter, limit, offset, fetchTick]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    setFetchTick((t) => t + 1);
  }, []);

  const handleReset = useCallback(() => {
    if (sourceTypeFilter !== '' || limit !== 50 || offset !== 0) {
      setLoading(true);
    }
    setSourceTypeFilter('');
    setLimit(50);
    setOffset(0);
    setStatusFilter('all');
    setProvenanceFilter('all');
    setMinConfidence('0');
  }, [sourceTypeFilter, limit, offset]);

  const filteredDetections = useMemo(() => {
    const minConf = Number(minConfidence) || 0;
    return detections.filter((det) => {
      if (statusFilter !== 'all' && det.processing_status !== statusFilter) return false;
      if (provenanceFilter === 'observed' && det.is_simulated) return false;
      if (provenanceFilter === 'simulated' && !det.is_simulated) return false;
      if (det.confidence < minConf) return false;
      return true;
    });
  }, [detections, statusFilter, provenanceFilter, minConfidence]);

  const sourceCounts = useMemo(() => {
    const counts = { firms_viirs: 0, cv_camera: 0, iot_sensor: 0, manual: 0, simulated: 0 };
    for (const det of filteredDetections) {
      if (det.source_type === 'firms_viirs') counts.firms_viirs += 1;
      else if (det.source_type === 'cv_camera') counts.cv_camera += 1;
      else if (det.source_type === 'iot_sensor') counts.iot_sensor += 1;
      else counts.manual += 1;
      if (det.is_simulated) counts.simulated += 1;
    }
    return counts;
  }, [filteredDetections]);

  if (loading && detections.length === 0) {
    return (
      <div className="space-y-4">
        <SummaryCardsSkeleton />
        <SkeletonBlock className="h-16 w-full rounded-2xl" />
        <SkeletonBlock className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const summaryCards = [
    {
      label: 'Matching Events',
      value: filteredDetections.length,
      valueClass: 'text-ink',
      subtext: `${sourceCounts.simulated} simulated · offset ${offset}`,
      chipClass: 'bg-gradient-to-r from-sun via-peach to-coral',
    },
    {
      label: 'VIIRS Satellite',
      value: sourceCounts.firms_viirs,
      valueClass: 'text-sun',
      subtext: 'firms_viirs',
      chipClass: 'bg-gold',
    },
    {
      label: 'CV Camera',
      value: sourceCounts.cv_camera,
      valueClass: 'text-mint',
      subtext: 'cv_camera',
      chipClass: 'bg-mint',
    },
    {
      label: 'IoT Sensors',
      value: sourceCounts.iot_sensor,
      valueClass: 'text-periwinkle',
      subtext: 'iot_sensor',
      chipClass: 'bg-periwinkle',
    },
    {
      label: 'Manual Entries',
      value: sourceCounts.manual,
      valueClass: 'text-ink',
      subtext: 'manual',
      chipClass: 'bg-orchid',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="amber-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs leading-5 text-ink-muted">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-orchid/30 bg-orchid/10 text-orchid">
            <Radio aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span>
            <strong className="font-semibold text-ink">Multi-Source Provenance:</strong> Detection
            events preserve source distinctions across{' '}
            <span className="font-mono text-sun">firms_viirs</span> (satellite thermal anomalies),{' '}
            <span className="font-mono text-mint">cv_camera</span> (computer vision),{' '}
            <span className="font-mono text-periwinkle">iot_sensor</span> (ESP32 telemetry), and{' '}
            <span className="font-mono text-ink">manual</span> entries. Simulated records are
            explicitly flagged.
          </span>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Detection Events Request Error"
          message={error}
          onRetry={handleRetry}
        />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="amber-panel amber-kpi amber-panel-interactive group !p-3.5"
          >
            <span
              aria-hidden="true"
              className={`absolute inset-x-4 top-0 h-[2px] rounded-full opacity-70 ${card.chipClass}`}
            />
            <div className="font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-ink-faint">
              {card.label}
            </div>
            <div
              className={`mt-2 font-display text-[1.65rem] font-semibold leading-none tracking-[-0.02em] tabular-nums ${card.valueClass}`}
            >
              {card.value}
            </div>
            <div className="mt-1.5 truncate font-mono text-[10px] text-ink-faint tabular-nums">
              {card.subtext}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="amber-panel p-4">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]">
              <Filter aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Detection Filters
            </span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong/70 bg-white/[0.03] px-3 text-[11px] font-medium text-ink-muted transition-[background-color,border-color,color,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-sun/40 hover:bg-white/[0.06] hover:text-ink active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
          >
            <RotateCcw aria-hidden="true" className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Source Type</span>
            <select
              aria-label="Source Type"
              value={sourceTypeFilter}
              onChange={(e) => {
                setLoading(true);
                setOffset(0);
                setSourceTypeFilter(e.target.value);
              }}
              className="w-full min-w-0"
            >
              <option value="">All Sources</option>
              <option value="firms_viirs">VIIRS Satellite</option>
              <option value="cv_camera">CV Camera</option>
              <option value="iot_sensor">IoT Sensor</option>
              <option value="manual">Manual</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Processing Status</span>
            <select
              aria-label="Processing Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-w-0"
            >
              <option value="all">All Statuses</option>
              <option value="received">Received</option>
              <option value="validated">Validated</option>
              <option value="correlated">Correlated</option>
              <option value="ignored">Ignored</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Provenance</span>
            <select
              aria-label="Provenance"
              value={provenanceFilter}
              onChange={(e) =>
                setProvenanceFilter(e.target.value as 'all' | 'observed' | 'simulated')
              }
              className="w-full min-w-0"
            >
              <option value="all">All Records</option>
              <option value="observed">Observed Only</option>
              <option value="simulated">Simulated Only</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Min Confidence</span>
            <select
              aria-label="Min Confidence"
              value={minConfidence}
              onChange={(e) => setMinConfidence(e.target.value)}
              className="w-full min-w-0 font-mono tabular-nums"
            >
              <option value="0">All (&ge; 0%)</option>
              <option value="0.3">&ge; 30%</option>
              <option value="0.6">&ge; 60%</option>
              <option value="0.8">&ge; 80%</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Page Size</span>
            <select
              aria-label="Page Size"
              value={limit}
              onChange={(e) => {
                setLoading(true);
                setOffset(0);
                setLimit(Number(e.target.value));
              }}
              className="w-full min-w-0 font-mono tabular-nums"
            >
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
          </label>

          <div className="flex flex-col justify-end">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => {
                  setLoading(true);
                  setOffset((o) => Math.max(0, o - limit));
                }}
                className="inline-flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-line-strong/70 bg-white/[0.03] px-2 font-mono text-[11px] text-ink transition-[background-color,border-color,color] duration-300 hover:border-sun/40 hover:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-40"
              >
                <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={detections.length < limit || loading}
                onClick={() => {
                  setLoading(true);
                  setOffset((o) => o + limit);
                }}
                className="inline-flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-line-strong/70 bg-white/[0.03] px-2 font-mono text-[11px] text-ink transition-[background-color,border-color,color] duration-300 hover:border-sun/40 hover:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table + Detail Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          {filteredDetections.length === 0 ? (
            <EmptyState
              title="No detection events found"
              description="No detection events match the selected filters, or none have been ingested yet."
              action={
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex h-9 cursor-pointer items-center rounded-full border border-sun/30 bg-sun/[0.08] px-4 text-xs font-medium text-sun transition-[background-color,border-color,translate] duration-300 hover:-translate-y-0.5 hover:border-sun/50 hover:bg-sun/[0.14]"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <div className="amber-panel overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-[#382B24] bg-[#181311]/90 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-orchid/30 bg-orchid/10 text-orchid">
                    <Radio aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </span>
                  <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    Detection Event Stream
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] text-ink-faint tabular-nums">
                  {filteredDetections.length} shown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Source</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Location</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Confidence</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Status</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Incident</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Provenance</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Detected (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/45 text-ink">
                    {filteredDetections.map((det) => {
                      const incidentId = getAssociatedIncidentId(det);
                      const isSelected = selectedDetection?.id === det.id;
                      return (
                        <tr
                          key={det.id}
                          onClick={() => setSelectedDetection(det)}
                          className={`cursor-pointer transition-colors duration-200 ${
                            isSelected
                              ? 'bg-gold/[0.08] shadow-[inset_2px_0_0_rgba(231,169,59,0.75)]'
                              : 'hover:bg-white/[0.035]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <StatusBadge value={det.source_type} tone="source" />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                            {det.latitude.toFixed(4)}, {det.longitude.toFixed(4)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums">
                            {Math.round(det.confidence * 100)}%
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={det.processing_status} tone="status" />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint">
                            {incidentId ? incidentId.slice(0, 8) : 'Unlinked'}
                          </td>
                          <td className="px-4 py-3">
                            {det.is_simulated ? (
                              <StatusBadge value="simulated" tone="simulated" />
                            ) : (
                              <StatusBadge value="observed" tone="neutral" />
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                            {formatUtcTimestamp(det.detected_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Detection Detail Panel */}
        <div className="min-w-0">
          {selectedDetection ? (
            <div className="amber-panel p-4 text-xs">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-orchid/30 bg-orchid/10 text-orchid">
                    <Radio aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </span>
                  <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    Detection Event Detail
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetection(null)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line/60 bg-white/[0.03] text-ink-muted transition-[background-color,border-color,color,rotate] duration-300 hover:rotate-90 hover:border-sun/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                  aria-label="Close detection detail"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3.5 flex flex-wrap gap-1.5">
                <StatusBadge value={selectedDetection.source_type} tone="source" />
                <StatusBadge value={selectedDetection.processing_status} tone="status" />
                {selectedDetection.is_simulated ? (
                  <StatusBadge value="simulated" tone="simulated" />
                ) : (
                  <StatusBadge value="observed" tone="neutral" />
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[11px]">
                <div className="col-span-2">
                  <dt className={DT_LABEL_CLASSES}>Detection ID</dt>
                  <dd className="mt-0.5 truncate font-mono text-ink">{selectedDetection.id}</dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Location</dt>
                  <dd className="mt-0.5 font-mono text-ink tabular-nums">
                    {selectedDetection.latitude.toFixed(5)},{' '}
                    {selectedDetection.longitude.toFixed(5)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Confidence</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-sun tabular-nums">
                    {Math.round(selectedDetection.confidence * 100)}%
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Detected (UTC)</dt>
                  <dd className="mt-0.5 font-mono text-ink tabular-nums">
                    {formatUtcTimestamp(selectedDetection.detected_at)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Received (UTC)</dt>
                  <dd className="mt-0.5 font-mono text-ink-faint tabular-nums">
                    {formatUtcTimestamp(selectedDetection.received_at)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className={DT_LABEL_CLASSES}>Associated Incident</dt>
                  <dd className="mt-0.5 font-mono text-ink">
                    {getAssociatedIncidentId(selectedDetection) ?? 'Not linked (uncorrelated)'}
                  </dd>
                </div>
              </dl>

              <div className="mt-3.5 border-t border-line/60 pt-3">
                <div className={`mb-1.5 ${DT_LABEL_CLASSES}`}>Evidence Payload</div>
                <pre className="max-h-36 overflow-auto rounded-xl border border-line/70 bg-[#100817] p-3 font-mono text-[10px] leading-relaxed text-ink">
                  {JSON.stringify(selectedDetection.evidence, null, 2)}
                </pre>
              </div>

              <div className="mt-3.5 border-t border-line/60 pt-3">
                <div className={`mb-1.5 ${DT_LABEL_CLASSES}`}>Metadata</div>
                <pre className="max-h-36 overflow-auto rounded-xl border border-line/70 bg-[#100817] p-3 font-mono text-[10px] leading-relaxed text-ink-muted">
                  {JSON.stringify(selectedDetection.metadata, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="amber-panel p-4 text-xs text-ink-muted">
              <div className="flex items-center gap-2.5 font-display text-[15px] font-semibold text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-orchid/30 bg-orchid/10 text-orchid">
                  <Radio aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
                <span>Detection Event Inspector</span>
              </div>
              <p className="mt-2.5 leading-relaxed">
                Select any row in the Detection Event Stream to inspect its coordinates,
                confidence, evidence payload, metadata, and incident correlation status.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
