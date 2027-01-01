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
  const [liveDayRange, setLiveDayRange] = useState<number>(2);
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
      { label: '< 5 MW', count: counts.low, color: 'bg-[#A8B6FF]' },
      { label: '5 – 20 MW', count: counts.moderate, color: 'bg-[#E7A93B]' },
      { label: '20 – 50 MW', count: counts.high, color: 'bg-[#FFB07C]' },
      { label: '>= 50 MW', count: counts.extreme, color: 'bg-[#FF4D6D]' },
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
          <SkeletonBlock className="h-44 rounded-2xl" />
          <SkeletonBlock className="h-44 rounded-2xl" />
          <SkeletonBlock className="h-44 rounded-2xl" />
        </div>
        <SkeletonBlock className="h-[420px] w-full rounded-2xl" />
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
      const res = await amberApi.ingestLiveFirmsConstellation(liveDayRange);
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

  const kpiCards = [
    {
      label: 'Total VIIRS Observations',
      value: totalObs.toLocaleString(),
      valueClass: 'text-ink',
      subtext: `IN ${indiaObs.toLocaleString()} · EXT ${outsideObs.toLocaleString()}`,
      icon: Satellite,
      tileClass: 'border-gold/30 bg-gold/10 text-gold',
      glowClass: 'bg-gold/20',
    },
    {
      label: 'India Polygon Share',
      value: `${indiaPct}%`,
      valueClass: 'text-mint',
      subtext: `${indiaObs.toLocaleString()} verified inside India boundary`,
      icon: Globe,
      tileClass: 'border-mint/30 bg-mint/10 text-mint',
      glowClass: 'bg-mint/15',
    },
    {
      label: 'Linked Detection Events',
      value: satelliteStats ? satelliteStats.linked_detection_events.toLocaleString() : '—',
      valueClass: 'text-ink',
      subtext: 'Promoted to DetectionEvent pipeline',
      icon: Database,
      tileClass: 'border-orchid/30 bg-orchid/10 text-orchid',
      glowClass: 'bg-orchid/15',
    },
    {
      label: 'Radiative Power (FRP)',
      value:
        satelliteStats && satelliteStats.avg_frp_mw !== null
          ? `${satelliteStats.avg_frp_mw.toFixed(2)} MW`
          : '—',
      valueClass: 'text-sun',
      subtext: `Avg FRP · Peak ${
        satelliteStats && satelliteStats.max_frp_mw !== null
          ? `${satelliteStats.max_frp_mw.toFixed(2)} MW`
          : '—'
      }`,
      icon: Flame,
      tileClass: 'border-coral/30 bg-coral/10 text-coral',
      glowClass: 'bg-coral/20',
    },
  ];

  const confidenceRows = [
    { label: 'High', count: confHigh, color: 'bg-mint', text: 'text-mint' },
    { label: 'Nominal', count: confNominal, color: 'bg-gold', text: 'text-sun' },
    { label: 'Low', count: confLow, color: 'bg-periwinkle', text: 'text-periwinkle' },
  ];

  return (
    <div className="space-y-4">
      <div className="amber-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs leading-5 text-sun">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-gold/30 bg-gold/10 text-gold">
            <Satellite aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span>
            <strong className="font-semibold text-ink">Scientific Provenance:</strong> VIIRS
            (NOAA-21, NOAA-20, Suomi-NPP) &amp; MODIS records represent satellite-observed thermal
            anomalies (elevated infrared radiance), not confirmed wildfires. Simulated incidents are
            excluded from this view.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Live FIRMS lookback window"
            value={liveDayRange}
            onChange={(e) => setLiveDayRange(Number(e.target.value))}
            disabled={liveIngesting}
            className="font-mono text-[11px]"
          >
            <option value={1}>Last 24h (1d)</option>
            <option value={2}>Last 48h (2d)</option>
            <option value={3}>Last 72h (3d)</option>
            <option value={5}>Last 5d</option>
          </select>
          <button
            type="button"
            disabled={liveIngesting}
            onClick={() => void handleLiveViirsFetch()}
            className="btn-sheen btn-solar inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-[11px] font-semibold transition-[translate,scale,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50"
          >
            {liveIngesting ? 'Fetching Live FIRMS...' : 'Fetch Live FIRMS (VIIRS + MODIS)'}
          </button>
        </div>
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

      {ingestError && (
        <ErrorBanner
          title="Live FIRMS Ingestion Failed"
          message={ingestError}
          onRetry={() => void handleLiveViirsFetch()}
        />
      )}

      {/* 1. Satellite Statistics KPIs */}
      {satelliteStats ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="amber-panel amber-kpi amber-panel-interactive group"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -bottom-10 -right-8 h-24 w-24 rounded-full opacity-50 blur-2xl transition-opacity duration-500 group-hover:opacity-90 ${card.glowClass}`}
                />
                <div className="relative flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-faint">
                    {card.label}
                  </span>
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-[translate,scale] duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:scale-105 ${card.tileClass}`}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                </div>
                <div
                  className={`relative mt-2.5 font-display text-[1.65rem] font-semibold leading-none tracking-[-0.02em] tabular-nums ${card.valueClass}`}
                >
                  {card.value}
                </div>
                <div className="relative mt-2 font-mono text-[10.5px] leading-4 text-ink-muted tabular-nums">
                  {card.subtext}
                </div>
              </div>
            );
          })}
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
        <div className="amber-panel p-4">
          <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              FIRMS Confidence Distribution
            </h2>
            <span className="rounded-md border border-line/70 bg-white/[0.03] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink-faint">
              Categorical
            </span>
          </div>
          {totalObs === 0 ? (
            <p className="py-8 text-center text-xs text-ink-faint">No observations ingested.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {confidenceRows.map((item) => {
                const pct = Math.round((item.count / confTotal) * 100);
                return (
                  <div key={item.label}>
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className={item.text}>{item.label}</span>
                      <span className="text-ink tabular-nums">
                        {item.count.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-700 ease-out-expo ${item.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="mt-4 border-t border-line/60 pt-3">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-ink-faint">Geographic Boundary Split</span>
                  <span className="text-ink tabular-nums">
                    {indiaPct}% IN / {100 - indiaPct}% EXT
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full bg-gradient-to-r from-mint to-sun"
                    style={{ width: `${indiaPct}%` }}
                  />
                  <div className="h-full bg-[#8E7397]" style={{ width: `${100 - indiaPct}%` }} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FRP Analytics */}
        <div className="amber-panel p-4">
          <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              FRP Analytics
            </h2>
            <span className="font-mono text-[10px] text-ink-faint">
              n={satelliteObservations.length} loaded
            </span>
          </div>
          {satelliteObservations.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-faint">
              No loaded observations for FRP breakdown.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {frpBuckets.map((bucket) => {
                const pct = Math.round((bucket.count / satelliteObservations.length) * 100);
                return (
                  <div key={bucket.label}>
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className="text-ink">{bucket.label}</span>
                      <span className="text-ink-faint tabular-nums">
                        {bucket.count.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-700 ease-out-expo ${bucket.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Observation Trends */}
        <div className="amber-panel p-4">
          <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp aria-hidden="true" className="h-4 w-4 text-gold" strokeWidth={1.9} />
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                Observation Trends (UTC)
              </h2>
            </div>
            <span className="font-mono text-[10px] text-ink-faint">
              {observationTrends.length} day(s)
            </span>
          </div>
          {observationTrends.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-faint">
              No timestamped observations available.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {observationTrends.map(([dateKey, info]) => {
                const widthPct = Math.round((info.total / maxTrendCount) * 100);
                return (
                  <div key={dateKey} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="text-ink">{dateKey}</span>
                      <span className="truncate text-ink-faint tabular-nums">
                        {info.total} (D {info.day} / N {info.night}) · Peak {info.maxFrp.toFixed(1)}{' '}
                        MW
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-gold via-peach to-coral transition-[width] duration-700 ease-out-expo"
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
        <div className="min-w-0 xl:col-span-2">
          <IncidentMap
            incidents={[]}
            detections={[]}
            satelliteObservations={satelliteObservations}
            selectedObservationId={selectedObservation?.id ?? null}
            onSelectObservation={(id) => void onSelectObservation(id)}
            heightClass="h-[420px]"
          />
        </div>
        <div className="min-w-0">
          <SatelliteObservationInspector
            observation={selectedObservation}
            loading={detailLoading}
            error={detailError}
            onClose={() => void onSelectObservation(null)}
          />
        </div>
      </div>

      {/* 4. Source-File Ingestion Workflow */}
      <div className="amber-panel p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]">
              <FileText aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              FIRMS Dataset Ingestion (Allowlisted Raw Files)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleRetryFiles}
            disabled={filesLoading}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong/70 bg-white/[0.03] px-3 text-[11px] font-medium text-ink transition-[background-color,border-color,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-sun/40 hover:bg-white/[0.06] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3 w-3 ${filesLoading ? 'animate-spin' : ''}`}
            />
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
          <SkeletonBlock className="h-12 w-full rounded-xl" />
        ) : files.length === 0 ? (
          <EmptyState
            title="No allowlisted FIRMS files found"
            description="Place NOAA-21 VIIRS .txt or .csv files in the backend RAW_DATA_DIR directory to ingest them."
          />
        ) : (
          <div className="flex flex-wrap items-end gap-3.5 text-xs">
            <label className="flex min-w-[240px] flex-1 flex-col gap-1.5">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                Source File
              </span>
              <select
                aria-label="Allowlisted FIRMS file"
                value={selectedFile}
                onChange={(e) => setSelectedFile(e.target.value)}
                className="w-full font-mono"
              >
                {files.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>

            <label className="amber-subpanel flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-ink transition-colors duration-300 hover:border-line-strong">
              <input
                type="checkbox"
                checked={createDetectionEvents}
                onChange={(e) => setCreateDetectionEvents(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              <span>Create DetectionEvents</span>
            </label>

            <label className="amber-subpanel flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-ink transition-colors duration-300 hover:border-line-strong">
              <input
                type="checkbox"
                checked={detectionIndiaOnly}
                disabled={!createDetectionEvents}
                onChange={(e) => setDetectionIndiaOnly(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              <span>India Boundary Only</span>
            </label>

            <button
              type="button"
              onClick={() => void handleIngest()}
              disabled={ingesting || !selectedFile}
              className="btn-sheen btn-solar inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-[translate,scale,box-shadow,filter] duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun disabled:pointer-events-none disabled:opacity-50"
            >
              <Play aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{ingesting ? 'Ingesting...' : 'Run Ingestion'}</span>
            </button>
          </div>
        )}

        {lastRun && (
          <div className="mt-4 rounded-xl border border-mint/30 bg-[linear-gradient(135deg,rgba(118,215,190,0.12),rgba(25,13,36,0.55))] p-3.5 text-xs">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold text-mint">
                Ingestion Run Completed: {lastRun.source_file}
              </span>
              <StatusBadge value={lastRun.status} tone="status" />
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-ink sm:grid-cols-4 lg:grid-cols-8">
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
      <div className="amber-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[#382B24] bg-[#181311]/90 px-4 py-3">
          <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
            Ingestion History
          </h2>
          <span className="font-mono text-[10.5px] text-ink-faint tabular-nums">
            {satelliteStats?.recent_ingestion_runs.length ?? 0} recent runs
          </span>
        </div>

        {!satelliteStats || satelliteStats.recent_ingestion_runs.length === 0 ? (
          <div className="p-6 text-center text-xs text-ink-faint">
            No ingestion runs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                <tr>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Source File</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Status</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Started (UTC)</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Total</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">India</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Outside</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Dup / Upd</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Malformed</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-medium">Detections</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/45 font-mono text-[11px] text-ink tabular-nums">
                {satelliteStats.recent_ingestion_runs.map((run) => (
                  <tr key={run.id} className="transition-colors duration-200 hover:bg-white/[0.035]">
                    <td className="px-4 py-3 text-ink">{run.source_file}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={run.status} tone="status" />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-faint">
                      {formatUtcTimestamp(run.started_at)}
                    </td>
                    <td className="px-4 py-3">{run.total_rows}</td>
                    <td className="px-4 py-3 text-mint">{run.india_rows}</td>
                    <td className="px-4 py-3 text-ink-faint">{run.outside_india_rows}</td>
                    <td className="px-4 py-3">
                      {run.duplicate_rows} / {run.updated_rows}
                    </td>
                    <td className="px-4 py-3 text-coral">{run.malformed_rows}</td>
                    <td className="px-4 py-3 text-sun">{run.created_detections}</td>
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
