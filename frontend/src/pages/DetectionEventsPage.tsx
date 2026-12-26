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
    setLoading(true);
    setSourceTypeFilter('');
    setLimit(50);
    setOffset(0);
    setStatusFilter('all');
    setProvenanceFilter('all');
    setMinConfidence('0');
  }, []);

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
        <SkeletonBlock className="h-16 w-full rounded" />
        <SkeletonBlock className="h-80 w-full rounded" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded border border-[#253241] bg-[#141C26] px-4 py-2.5 text-xs text-[#8998A9]">
        <strong className="text-[#EDF2F7]">Multi-Source Provenance:</strong> Detection events
        preserve source distinctions across{' '}
        <span className="font-mono text-[#E7A93B]">firms_viirs</span> (satellite thermal
        anomalies), <span className="font-mono text-[#45C99A]">cv_camera</span> (computer vision),{' '}
        <span className="font-mono text-[#65A8E8]">iot_sensor</span> (ESP32 telemetry), and{' '}
        <span className="font-mono text-[#EDF2F7]">manual</span> entries. Simulated records are
        explicitly flagged.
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
        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Matching Events
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#EDF2F7] tabular-nums">
            {filteredDetections.length}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9] tabular-nums">
            {sourceCounts.simulated} simulated · offset {offset}
          </div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            VIIRS Satellite
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#E7A93B] tabular-nums">
            {sourceCounts.firms_viirs}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">firms_viirs</div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            CV Camera
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#45C99A] tabular-nums">
            {sourceCounts.cv_camera}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">cv_camera</div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            IoT Sensors
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#65A8E8] tabular-nums">
            {sourceCounts.iot_sensor}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">iot_sensor</div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Manual Entries
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#EDF2F7] tabular-nums">
            {sourceCounts.manual}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">manual</div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-2">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#EDF2F7]">
            <Filter className="h-3.5 w-3.5 text-[#E7A93B]" />
            <span>Detection Filters</span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded border border-[#334457] bg-[#17212D] px-2.5 py-1 text-[11px] text-[#8998A9] hover:text-[#EDF2F7]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Source Type
            </span>
            <select
              aria-label="Source Type"
              value={sourceTypeFilter}
              onChange={(e) => {
                setLoading(true);
                setOffset(0);
                setSourceTypeFilter(e.target.value);
              }}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="">All Sources</option>
              <option value="firms_viirs">VIIRS Satellite</option>
              <option value="cv_camera">CV Camera</option>
              <option value="iot_sensor">IoT Sensor</option>
              <option value="manual">Manual</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Processing Status
            </span>
            <select
              aria-label="Processing Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="received">Received</option>
              <option value="validated">Validated</option>
              <option value="correlated">Correlated</option>
              <option value="ignored">Ignored</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Provenance
            </span>
            <select
              aria-label="Provenance"
              value={provenanceFilter}
              onChange={(e) =>
                setProvenanceFilter(e.target.value as 'all' | 'observed' | 'simulated')
              }
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All Records</option>
              <option value="observed">Observed Only</option>
              <option value="simulated">Simulated Only</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Min Confidence
            </span>
            <select
              aria-label="Min Confidence"
              value={minConfidence}
              onChange={(e) => setMinConfidence(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="0">All (&ge; 0%)</option>
              <option value="0.3">&ge; 30%</option>
              <option value="0.6">&ge; 60%</option>
              <option value="0.8">&ge; 80%</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Page Size
            </span>
            <select
              aria-label="Page Size"
              value={limit}
              onChange={(e) => {
                setLoading(true);
                setOffset(0);
                setLimit(Number(e.target.value));
              }}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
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
                className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#334457] bg-[#17212D] px-2 py-1.5 font-mono text-[11px] text-[#EDF2F7] hover:border-[#E7A93B]/50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={detections.length < limit || loading}
                onClick={() => {
                  setLoading(true);
                  setOffset((o) => o + limit);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#334457] bg-[#17212D] px-2 py-1.5 font-mono text-[11px] text-[#EDF2F7] hover:border-[#E7A93B]/50 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table + Detail Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          {filteredDetections.length === 0 ? (
            <EmptyState
              title="No detection events found"
              description="No detection events match the selected filters, or none have been ingested yet."
              action={
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded border border-[#334457] bg-[#17212D] px-3 py-1.5 text-xs text-[#EDF2F7] hover:border-[#E7A93B]"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <div className="overflow-hidden rounded border border-[#253241] bg-[#141C26]">
              <div className="flex items-center justify-between border-b border-[#253241] bg-[#101720] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-[#65A8E8]" />
                  <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
                    Detection Event Stream
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-[#8998A9] tabular-nums">
                  {filteredDetections.length} shown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Source</th>
                      <th className="px-4 py-2.5 font-medium">Location</th>
                      <th className="px-4 py-2.5 font-medium">Confidence</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Incident</th>
                      <th className="px-4 py-2.5 font-medium">Provenance</th>
                      <th className="px-4 py-2.5 font-medium">Detected (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#253241] text-[#EDF2F7]">
                    {filteredDetections.map((det) => {
                      const incidentId = getAssociatedIncidentId(det);
                      const isSelected = selectedDetection?.id === det.id;
                      return (
                        <tr
                          key={det.id}
                          onClick={() => setSelectedDetection(det)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#17212D]' : 'hover:bg-[#17212D]/70'
                          }`}
                        >
                          <td className="px-4 py-2.5">
                            <StatusBadge value={det.source_type} tone="source" />
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
                            {det.latitude.toFixed(4)}, {det.longitude.toFixed(4)}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">
                            {Math.round(det.confidence * 100)}%
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge value={det.processing_status} tone="status" />
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9]">
                            {incidentId ? incidentId.slice(0, 8) : 'Unlinked'}
                          </td>
                          <td className="px-4 py-2.5">
                            {det.is_simulated ? (
                              <StatusBadge value="simulated" tone="simulated" />
                            ) : (
                              <StatusBadge value="observed" tone="neutral" />
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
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
        <div>
          {selectedDetection ? (
            <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
              <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2.5">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-[#65A8E8]" />
                  <span className="font-display text-sm font-semibold text-[#EDF2F7]">
                    Detection Event Detail
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetection(null)}
                  className="text-[#8998A9] hover:text-[#EDF2F7]"
                  aria-label="Close detection detail"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                <StatusBadge value={selectedDetection.source_type} tone="source" />
                <StatusBadge value={selectedDetection.processing_status} tone="status" />
                {selectedDetection.is_simulated ? (
                  <StatusBadge value="simulated" tone="simulated" />
                ) : (
                  <StatusBadge value="observed" tone="neutral" />
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11px]">
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Detection ID
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-[#EDF2F7]">
                    {selectedDetection.id}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Location
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
                    {selectedDetection.latitude.toFixed(5)},{' '}
                    {selectedDetection.longitude.toFixed(5)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Confidence
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#E7A93B] tabular-nums">
                    {Math.round(selectedDetection.confidence * 100)}%
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Detected (UTC)
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
                    {formatUtcTimestamp(selectedDetection.detected_at)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Received (UTC)
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#8998A9] tabular-nums">
                    {formatUtcTimestamp(selectedDetection.received_at)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Associated Incident
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7]">
                    {getAssociatedIncidentId(selectedDetection) ?? 'Not linked (uncorrelated)'}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 border-t border-[#253241] pt-2.5">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                  Evidence Payload
                </div>
                <pre className="max-h-36 overflow-auto rounded border border-[#253241] bg-[#090D13] p-2.5 font-mono text-[10px] text-[#EDF2F7]">
                  {JSON.stringify(selectedDetection.evidence, null, 2)}
                </pre>
              </div>

              <div className="mt-3 border-t border-[#253241] pt-2.5">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                  Metadata
                </div>
                <pre className="max-h-36 overflow-auto rounded border border-[#253241] bg-[#090D13] p-2.5 font-mono text-[10px] text-[#8998A9]">
                  {JSON.stringify(selectedDetection.metadata, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs text-[#8998A9]">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#EDF2F7]">
                <Radio className="h-4 w-4 text-[#65A8E8]" />
                <span>Detection Event Inspector</span>
              </div>
              <p className="mt-2 leading-relaxed">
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
