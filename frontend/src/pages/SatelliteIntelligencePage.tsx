import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Database,
  FileText,
  Flame,
  Globe,
  Play,
  RefreshCw,
  Satellite,
  TrendingUp,
} from 'lucide-react';
import { IncidentMap } from '../components/IncidentMap';
import {
  EmptyState,
  ErrorBanner,
  SkeletonBlock,
  SummaryCardsSkeleton,
} from '../components/Primitives';
import { SatelliteObservationInspector } from '../components/SatelliteObservationInspector';
import { StatusBadge } from '../components/StatusBadge';
import type { PartialErrors } from '../hooks/useAmberDashboard';
import { amberApi } from '../services/api';
import type {
  IngestionRun,
  SatelliteObservation,
  SatelliteObservationDetail,
  SatelliteStats,
} from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';

interface SatelliteIntelligencePageProps {
  satelliteStats: SatelliteStats | null;
  satelliteObservations: SatelliteObservation[];
  selectedObservation: SatelliteObservationDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  partialErrors: PartialErrors;
  loading: boolean;
  onSelectObservation: (id: string | null) => Promise<void>;
  onRefreshDashboard: () => Promise<void>;
}

export function SatelliteIntelligencePage({
  satelliteStats,
  satelliteObservations,
  selectedObservation,
  detailLoading,
  detailError,
  partialErrors,
  loading,
  onSelectObservation,
  onRefreshDashboard,
}: SatelliteIntelligencePageProps) {
  const [files, setFiles] = useState<string[]>([]);
  const [filesLoading, setFilesLoading] = useState<boolean>(true);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [filesTick, setFilesTick] = useState<number>(0);

  const [selectedFile, setSelectedFile] = useState<string>('');
  const [createDetectionEvents, setCreateDetectionEvents] = useState<boolean>(true);
  const [detectionIndiaOnly, setDetectionIndiaOnly] = useState<boolean>(true);
  const [ingesting, setIngesting] = useState<boolean>(false);
  const [liveIngesting, setLiveIngesting] = useState<boolean>(false);
  const [ingestFeedback, setIngestFeedback] = useState<string | null>(null);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<IngestionRun | null>(null);

  useEffect(() => {
    let active = true;
    const loadFiles = async () => {
      try {
        const list = await amberApi.getSatelliteFiles();
        if (!active) return;
        setFiles(list);
        setFilesError(null);
        setSelectedFile((prev) => (prev && list.includes(prev) ? prev : list[0] ?? ''));
      } catch (err) {
        if (!active) return;
        setFilesError(err instanceof Error ? err.message : 'Failed to list allowlisted files');
      } finally {
        if (active) setFilesLoading(false);
      }
    };
    void loadFiles();
    return () => {
      active = false;
    };
  }, [filesTick]);

  const handleRetryFiles = useCallback(() => {
    setFilesLoading(true);
    setFilesError(null);
    setFilesTick((t) => t + 1);
  }, []);

  const handleIngest = async () => {
    if (!selectedFile) return;
    setIngesting(true);
    setIngestError(null);
    try {
      const run = await amberApi.ingestSatelliteFile({
        filename: selectedFile,
        create_detection_events: createDetectionEvents,
        detection_india_only: detectionIndiaOnly,
      });
      setLastRun(run);
      await onRefreshDashboard();
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : 'Satellite ingestion failed');
    } finally {
      setIngesting(false);
    }
  };

  // FRP bucket analytics computed strictly from loaded observations
  const frpBuckets = useMemo(() => {
    const counts = { low: 0, moderate: 0, high: 0, extreme: 0 };
    for (const obs of satelliteObservations) {
      if (obs.frp < 5) counts.low += 1;
      else if (obs.frp < 20) counts.moderate += 1;
      else if (obs.frp < 50) counts.high += 1;
      else counts.extreme += 1;
    }
    return [
      { label: '< 5 MW', count: counts.low, color: 'bg-[#65A8E8]' },
      { label: '5 – 20 MW', count: counts.moderate, color: 'bg-[#E7A93B]' },
      { label: '20 – 50 MW', count: counts.high, color: 'bg-[#F2994A]' },
      { label: '>= 50 MW', count: counts.extreme, color: 'bg-[#EF6262]' },
    ];
  }, [satelliteObservations]);

  // Daily UTC observation counts & Day/Night split computed from loaded observations
  const observationTrends = useMemo(() => {
    const byDate = new Map<string, { total: number; day: number; night: number; maxFrp: number }>();
    for (const obs of satelliteObservations) {
      const dateKey = obs.acquired_at.slice(0, 10);
      const entry = byDate.get(dateKey) ?? { total: 0, day: 0, night: 0, maxFrp: 0 };
      entry.total += 1;
      if (obs.daynight === 'D') entry.day += 1;
      else entry.night += 1;
      if (obs.frp > entry.maxFrp) entry.maxFrp = obs.frp;
      byDate.set(dateKey, entry);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10);
  }, [satelliteObservations]);

  const maxTrendCount = useMemo(
    () => Math.max(1, ...observationTrends.map(([, v]) => v.total)),
    [observationTrends],
  );

  if (loading && !satelliteStats) {
    return (
      <div className="space-y-4">
        <SummaryCardsSkeleton />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SkeletonBlock className="h-44 rounded" />
          <SkeletonBlock className="h-44 rounded" />
          <SkeletonBlock className="h-44 rounded" />
        </div>
        <SkeletonBlock className="h-[420px] w-full rounded" />
      </div>
    );
  }

  const totalObs = satelliteStats?.total_observations ?? 0;
  const indiaObs = satelliteStats?.india_observations ?? 0;
  const outsideObs = satelliteStats?.outside_india_observations ?? 0;
  const indiaPct = totalObs > 0 ? Math.round((indiaObs / totalObs) * 100) : 0;

  const confHigh = satelliteStats?.confidence_breakdown.high ?? 0;
  const confNominal = satelliteStats?.confidence_breakdown.nominal ?? 0;
  const confLow = satelliteStats?.confidence_breakdown.low ?? 0;
  const confTotal = Math.max(1, confHigh + confNominal + confLow);

  const handleLiveViirsFetch = async () => {
    setLiveIngesting(true);
    setIngestFeedback(null);
    setIngestError(null);
    try {
      const res = await amberApi.ingestLiveFirmsConstellation(1);
      setIngestFeedback(
        `Live FIRMS (NOAA-21/20/SNPP/MODIS): downloaded ${res.total_downloaded}, ingested ${res.total_ingested} new (${res.total_india} India, ${res.total_duplicates} duplicates).`,
      );
      await onRefreshDashboard();
    } catch (err) {
      setIngestError(
        err instanceof Error ? err.message : 'Live NASA FIRMS fetch failed.',
      );
    } finally {
      setLiveIngesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E7A93B]/25 bg-[#2C200B]/50 px-4 py-2 text-xs text-[#F7D794]">
        <span>
          <strong>Scientific Provenance:</strong> VIIRS (NOAA-21, NOAA-20, Suomi-NPP) records
          represent satellite-observed thermal anomalies (elevated infrared radiance), not
          confirmed wildfires. Simulated incidents are excluded from this view.
        </span>
        <button
          type="button"
          disabled={liveIngesting}
          onClick={() => void handleLiveViirsFetch()}
          className="rounded bg-[#E7A93B] px-2.5 py-1 font-semibold text-[#090D13] hover:bg-[#F7D794] disabled:opacity-50"
        >
          {liveIngesting ? 'Fetching Live FIRMS...' : 'Fetch Live FIRMS (VIIRS + MODIS)'}
        </button>
      </div>

      {(partialErrors.satelliteStats || partialErrors.satelliteObservations) && (
        <ErrorBanner
          title="Satellite Telemetry Error"
          message={
            partialErrors.satelliteStats ??
            partialErrors.satelliteObservations ??
            'Failed to load satellite intelligence data.'
          }
          onRetry={() => void onRefreshDashboard()}
        />
      )}

      {ingestFeedback && (
        <div className="rounded border border-[#2DD4BF]/40 bg-[#0D2E2A] px-4 py-2 text-xs text-[#99F6E4]">
          {ingestFeedback}
        </div>
      )}

      {/* 1. Satellite Statistics KPIs */}
      {satelliteStats ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded border border-[#253241] bg-[#141C26] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                Total VIIRS Observations
              </span>
              <Satellite className="h-3.5 w-3.5 text-[#E7A93B]" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-[#EDF2F7] tabular-nums">
              {totalObs.toLocaleString()}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#8998A9] tabular-nums">
              IN {indiaObs.toLocaleString()} · EXT {outsideObs.toLocaleString()}
            </div>
          </div>

          <div className="rounded border border-[#253241] bg-[#141C26] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                India Polygon Share
              </span>
              <Globe className="h-3.5 w-3.5 text-[#45C99A]" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-[#45C99A] tabular-nums">
              {indiaPct}%
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#8998A9] tabular-nums">
              {indiaObs.toLocaleString()} verified inside India boundary
            </div>
          </div>

          <div className="rounded border border-[#253241] bg-[#141C26] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                Linked Detection Events
              </span>
              <Database className="h-3.5 w-3.5 text-[#65A8E8]" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-[#EDF2F7] tabular-nums">
              {satelliteStats.linked_detection_events.toLocaleString()}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#8998A9]">
              Promoted to DetectionEvent pipeline
            </div>
          </div>

          <div className="rounded border border-[#253241] bg-[#141C26] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                Radiative Power (FRP)
              </span>
              <Flame className="h-3.5 w-3.5 text-[#EF6262]" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-[#E7A93B] tabular-nums">
              {satelliteStats.avg_frp_mw !== null
                ? `${satelliteStats.avg_frp_mw.toFixed(2)} MW`
                : '—'}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#8998A9] tabular-nums">
              Avg FRP · Peak{' '}
              {satelliteStats.max_frp_mw !== null
                ? `${satelliteStats.max_frp_mw.toFixed(2)} MW`
                : '—'}
            </div>
          </div>
        </div>
      ) : (
        <EmptyState
          title="No satellite statistics available"
          description="Ingest a NASA FIRMS dataset file below to populate satellite statistics."
        />
      )}

      {/* 2. Confidence, FRP & Observation Trends Analytics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Confidence Distribution */}
        <div className="rounded border border-[#253241] bg-[#141C26] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2">
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              FIRMS Confidence Distribution
            </h2>
            <span className="font-mono text-[10px] text-[#8998A9]">Categorical</span>
          </div>
          {totalObs === 0 ? (
            <p className="py-6 text-center text-xs text-[#8998A9]">No observations ingested.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {[
                { label: 'High', count: confHigh, color: 'bg-[#45C99A]', text: 'text-[#45C99A]' },
                {
                  label: 'Nominal',
                  count: confNominal,
                  color: 'bg-[#E7A93B]',
                  text: 'text-[#E7A93B]',
                },
                { label: 'Low', count: confLow, color: 'bg-[#65A8E8]', text: 'text-[#65A8E8]' },
              ].map((item) => {
                const pct = Math.round((item.count / confTotal) * 100);
                return (
                  <div key={item.label}>
                    <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                      <span className={item.text}>{item.label}</span>
                      <span className="text-[#EDF2F7] tabular-nums">
                        {item.count.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-[#090D13]">
                      <div className={`h-full ${item.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}

              <div className="mt-3 border-t border-[#253241] pt-2.5">
                <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[#8998A9]">Geographic Boundary Split</span>
                  <span className="text-[#EDF2F7] tabular-nums">
                    {indiaPct}% IN / {100 - indiaPct}% EXT
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-sm bg-[#090D13]">
                  <div className="h-full bg-[#45C99A]" style={{ width: `${indiaPct}%` }} />
                  <div
                    className="h-full bg-[#64748B]"
                    style={{ width: `${100 - indiaPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FRP Analytics */}
        <div className="rounded border border-[#253241] bg-[#141C26] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2">
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">FRP Analytics</h2>
            <span className="font-mono text-[10px] text-[#8998A9]">
              n={satelliteObservations.length} loaded
            </span>
          </div>
          {satelliteObservations.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#8998A9]">
              No loaded observations for FRP breakdown.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {frpBuckets.map((bucket) => {
                const pct = Math.round((bucket.count / satelliteObservations.length) * 100);
                return (
                  <div key={bucket.label}>
                    <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                      <span className="text-[#EDF2F7]">{bucket.label}</span>
                      <span className="text-[#8998A9] tabular-nums">
                        {bucket.count.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-[#090D13]">
                      <div className={`h-full ${bucket.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Observation Trends */}
        <div className="rounded border border-[#253241] bg-[#141C26] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2">
            <div className="flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-[#E7A93B]" />
              <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
                Observation Trends (UTC)
              </h2>
            </div>
            <span className="font-mono text-[10px] text-[#8998A9]">
              {observationTrends.length} day(s)
            </span>
          </div>
          {observationTrends.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#8998A9]">
              No timestamped observations available.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {observationTrends.map(([dateKey, info]) => {
                const widthPct = Math.round((info.total / maxTrendCount) * 100);
                return (
                  <div key={dateKey} className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-[#EDF2F7]">{dateKey}</span>
                      <span className="text-[#8998A9] tabular-nums">
                        {info.total} (D {info.day} / N {info.night}) · Peak {info.maxFrp.toFixed(1)}{' '}
                        MW
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#090D13]">
                      <div
                        className="h-full bg-[#E7A93B]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 3. Geographic Distribution Map + Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IncidentMap
            incidents={[]}
            detections={[]}
            satelliteObservations={satelliteObservations}
            selectedObservationId={selectedObservation?.id ?? null}
            onSelectObservation={(id) => void onSelectObservation(id)}
            heightClass="h-[420px]"
          />
        </div>
        <div>
          <SatelliteObservationInspector
            observation={selectedObservation}
            loading={detailLoading}
            error={detailError}
            onClose={() => void onSelectObservation(null)}
          />
        </div>
      </div>

      {/* 4. Source-File Ingestion Workflow */}
      <div className="rounded border border-[#253241] bg-[#141C26] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-2.5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#E7A93B]" />
            <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
              FIRMS Dataset Ingestion (Allowlisted Raw Files)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleRetryFiles}
            disabled={filesLoading}
            className="inline-flex items-center gap-1.5 rounded border border-[#334457] bg-[#17212D] px-2.5 py-1 text-[11px] text-[#EDF2F7] hover:border-[#E7A93B]/50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${filesLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Files</span>
          </button>
        </div>

        {filesError && (
          <div className="mb-3">
            <ErrorBanner
              title="File Listing Failed"
              message={filesError}
              onRetry={handleRetryFiles}
            />
          </div>
        )}

        {ingestError && (
          <div className="mb-3">
            <ErrorBanner title="Ingestion Failed" message={ingestError} />
          </div>
        )}

        {filesLoading ? (
          <SkeletonBlock className="h-12 w-full" />
        ) : files.length === 0 ? (
          <EmptyState
            title="No allowlisted FIRMS files found"
            description="Place NOAA-21 VIIRS .txt or .csv files in the backend RAW_DATA_DIR directory to ingest them."
          />
        ) : (
          <div className="flex flex-wrap items-end gap-4 text-xs">
            <label className="flex min-w-[260px] flex-1 flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                Source File
              </span>
              <select
                aria-label="Allowlisted FIRMS file"
                value={selectedFile}
                onChange={(e) => setSelectedFile(e.target.value)}
                className="rounded border border-[#253241] bg-[#090D13] px-3 py-2 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
              >
                {files.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 rounded border border-[#253241] bg-[#101720] px-3 py-2 text-[#EDF2F7]">
              <input
                type="checkbox"
                checked={createDetectionEvents}
                onChange={(e) => setCreateDetectionEvents(e.target.checked)}
                className="accent-[#E7A93B]"
              />
              <span>Create DetectionEvents</span>
            </label>

            <label className="flex items-center gap-2 rounded border border-[#253241] bg-[#101720] px-3 py-2 text-[#EDF2F7]">
              <input
                type="checkbox"
                checked={detectionIndiaOnly}
                disabled={!createDetectionEvents}
                onChange={(e) => setDetectionIndiaOnly(e.target.checked)}
                className="accent-[#E7A93B]"
              />
              <span>India Boundary Only</span>
            </label>

            <button
              type="button"
              onClick={() => void handleIngest()}
              disabled={ingesting || !selectedFile}
              className="inline-flex items-center gap-1.5 rounded bg-[#E7A93B] px-4 py-2 font-semibold text-[#090D13] transition-colors hover:bg-[#F7D794] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{ingesting ? 'Ingesting...' : 'Run Ingestion'}</span>
            </button>
          </div>
        )}

        {lastRun && (
          <div className="mt-4 rounded border border-[#45C99A]/35 bg-[#0B2920]/40 p-3 text-xs">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold text-[#45C99A]">
                Ingestion Run Completed: {lastRun.source_file}
              </span>
              <StatusBadge value={lastRun.status} tone="status" />
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-[#EDF2F7] sm:grid-cols-4 lg:grid-cols-8">
              <div>Total: {lastRun.total_rows}</div>
              <div>Valid: {lastRun.valid_rows}</div>
              <div>India: {lastRun.india_rows}</div>
              <div>Outside: {lastRun.outside_india_rows}</div>
              <div>Duplicates: {lastRun.duplicate_rows}</div>
              <div>Updated: {lastRun.updated_rows}</div>
              <div>Malformed: {lastRun.malformed_rows}</div>
              <div>Detections: {lastRun.created_detections}</div>
            </div>
          </div>
        )}
      </div>

      {/* 5. Ingestion History Table */}
      <div className="overflow-hidden rounded border border-[#253241] bg-[#141C26]">
        <div className="flex items-center justify-between border-b border-[#253241] bg-[#101720] px-4 py-2.5">
          <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">Ingestion History</h2>
          <span className="font-mono text-[11px] text-[#8998A9]">
            {satelliteStats?.recent_ingestion_runs.length ?? 0} recent runs
          </span>
        </div>

        {!satelliteStats || satelliteStats.recent_ingestion_runs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#8998A9]">
            No ingestion runs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Source File</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Started (UTC)</th>
                  <th className="px-4 py-2.5 font-medium">Total</th>
                  <th className="px-4 py-2.5 font-medium">India</th>
                  <th className="px-4 py-2.5 font-medium">Outside</th>
                  <th className="px-4 py-2.5 font-medium">Dup / Upd</th>
                  <th className="px-4 py-2.5 font-medium">Malformed</th>
                  <th className="px-4 py-2.5 font-medium">Detections</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#253241] font-mono text-[11px] text-[#EDF2F7] tabular-nums">
                {satelliteStats.recent_ingestion_runs.map((run) => (
                  <tr key={run.id} className="hover:bg-[#17212D]/70">
                    <td className="px-4 py-2.5 text-[#EDF2F7]">{run.source_file}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge value={run.status} tone="status" />
                    </td>
                    <td className="px-4 py-2.5 text-[#8998A9]">
                      {formatUtcTimestamp(run.started_at)}
                    </td>
                    <td className="px-4 py-2.5">{run.total_rows}</td>
                    <td className="px-4 py-2.5 text-[#45C99A]">{run.india_rows}</td>
                    <td className="px-4 py-2.5 text-[#8998A9]">{run.outside_india_rows}</td>
                    <td className="px-4 py-2.5">
                      {run.duplicate_rows} / {run.updated_rows}
                    </td>
                    <td className="px-4 py-2.5 text-[#EF6262]">{run.malformed_rows}</td>
                    <td className="px-4 py-2.5 text-[#E7A93B]">{run.created_detections}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
