import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  EmptyState,
  ErrorBanner,
  SkeletonBlock,
  SummaryCardsSkeleton,
} from '../components/Primitives';
import { StatusBadge } from '../components/StatusBadge';
import { amberApi } from '../services/api';
import type {
  AlertAuthorizeAction,
  AlertItem,
  AlertLevel,
  Incident,
  OperatorAuditLog,
} from '../types/amber';
import { formatLabel, formatUtcTimestamp } from '../utils/formatting';

const FILTER_LABEL_CLASSES = 'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';
const DT_LABEL_CLASSES = 'font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint';

export function AlertsResponsePage() {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchTick, setFetchTick] = useState<number>(0);

  // Server-supported pagination for GET /api/v1/alerts
  const [limit, setLimit] = useState<number>(50);
  const [offset, setOffset] = useState<number>(0);

  // Client-side filters on the fetched page
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [approvalFilter, setApprovalFilter] = useState<string>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('all');

  const [selectedAlert, setSelectedAlert] = useState<AlertItem | null>(null);
  const [alertAudit, setAlertAudit] = useState<OperatorAuditLog[]>([]);
  const [authOperatorId, setAuthOperatorId] = useState('');
  const [authNotes, setAuthNotes] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Create provisional alert modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [newIncidentId, setNewIncidentId] = useState('');
  const [newLevel, setNewLevel] = useState<AlertLevel>('level_1_watch');
  const [newTargetArea, setNewTargetArea] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newOperatorId, setNewOperatorId] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    const loadAlerts = async () => {
      try {
        const rows = await amberApi.getAlerts({ limit, offset });
        if (!active) return;
        setAlerts(Array.isArray(rows) ? rows : []);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load alerts');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAlerts();
    return () => {
      active = false;
    };
  }, [limit, offset, fetchTick]);

  useEffect(() => {
    if (!selectedAlert) {
      setAlertAudit([]);
      setAuthError(null);
      return;
    }
    let active = true;
    amberApi
      .getAlertAudit(selectedAlert.id)
      .then((logs) => {
        if (active) setAlertAudit(Array.isArray(logs) ? logs : []);
      })
      .catch(() => {
        if (active) setAlertAudit([]);
      });
    return () => {
      active = false;
    };
  }, [selectedAlert]);

  const handleOpenCreate = async () => {
    setCreateError(null);
    setCreateOpen(true);
    try {
      const incList = await amberApi.getIncidents({ limit: 50 });
      setIncidents(incList);
      if (incList.length > 0 && !newIncidentId) {
        setNewIncidentId(incList[0].id);
      }
    } catch {
      // Non-blocking if incident list fails
    }
  };

  const handleCreateAlert = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await amberApi.createAlert(
        {
          incident_id: newIncidentId,
          alert_level: newLevel,
          target_area: newTargetArea.trim() || undefined,
          message: newMessage.trim(),
          operator_id: newOperatorId.trim() || undefined,
        },
        newOperatorId.trim() || undefined,
      );
      setNewMessage('');
      setNewTargetArea('');
      setCreateOpen(false);
      setFetchTick((t) => t + 1);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create provisional alert');
    } finally {
      setCreating(false);
    }
  };

  const handleAuthorize = async (action: AlertAuthorizeAction) => {
    if (!selectedAlert) return;
    setAuthError(null);
    if (!authOperatorId.trim()) {
      setAuthError('Operator ID is required for alert authorization.');
      return;
    }
    setAuthBusy(true);
    try {
      const updated = await amberApi.authorizeAlert(
        selectedAlert.id,
        {
          action,
          operator_id: authOperatorId.trim(),
          notes: authNotes.trim() || undefined,
        },
        authOperatorId.trim(),
      );
      setSelectedAlert(updated);
      setAuthNotes('');
      setFetchTick((t) => t + 1);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authorization failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    setFetchTick((t) => t + 1);
  }, []);

  const handleReset = useCallback(() => {
    setLevelFilter('all');
    setApprovalFilter('all');
    setDeliveryFilter('all');
    if (limit !== 50 || offset !== 0) {
      setLoading(true);
      setLimit(50);
      setOffset(0);
    }
  }, [limit, offset]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((item) => {
      if (levelFilter !== 'all' && item.alert_level !== levelFilter) return false;
      if (approvalFilter !== 'all' && item.approval_status !== approvalFilter) return false;
      if (deliveryFilter !== 'all' && item.delivery_status !== deliveryFilter) return false;
      return true;
    });
  }, [alerts, levelFilter, approvalFilter, deliveryFilter]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let highUrgency = 0;
    for (const item of filteredAlerts) {
      if (item.approval_status === 'pending_approval') pending += 1;
      if (item.approval_status === 'approved') approved += 1;
      if (
        item.alert_level === 'level_2_verified' ||
        item.alert_level === 'level_3_emergency'
      ) {
        highUrgency += 1;
      }
    }
    return { pending, approved, highUrgency };
  }, [filteredAlerts]);

  if (loading && alerts.length === 0) {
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
      label: 'Matching Alerts',
      value: filteredAlerts.length,
      valueClass: 'text-ink',
      subtext: `Page offset ${offset} · limit ${limit}`,
      icon: ShieldAlert,
      tileClass: 'border-gold/30 bg-gold/10 text-gold',
      glowClass: 'bg-gold/20',
    },
    {
      label: 'Pending Approval',
      value: counts.pending,
      valueClass: 'text-sun',
      subtext: 'Awaiting operator',
      icon: Clock,
      tileClass: 'border-sun/30 bg-sun/10 text-sun',
      glowClass: 'bg-sun/15',
    },
    {
      label: 'Approved Alerts',
      value: counts.approved,
      valueClass: 'text-mint',
      subtext: 'Operator authorized',
      icon: ShieldCheck,
      tileClass: 'border-mint/30 bg-mint/10 text-mint',
      glowClass: 'bg-mint/15',
    },
    {
      label: 'Verified / Emergency',
      value: counts.highUrgency,
      valueClass: 'text-coral',
      subtext: 'Level 2 & Level 3',
      icon: AlertTriangle,
      tileClass: 'border-coral/30 bg-coral/10 text-coral',
      glowClass: 'bg-coral/20',
    },
  ];

  return (
    <div data-testid="alerts-response-page" className="space-y-4">
      <div className="amber-panel flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 text-xs leading-5 text-sun">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-gold/30 bg-gold/10 text-gold">
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <span>
            <strong className="font-semibold text-ink">Human-in-the-Loop Policy:</strong> Public
            emergency alerts require human/operator approval before dispatch. Alerts cannot be
            auto-approved.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-gold/25 bg-gold/[0.07] px-2.5 py-1 font-mono text-[10px] text-sun">
            Internal authorization workflow · No external dispatch
          </span>
          <button
            type="button"
            onClick={() => void handleOpenCreate()}
            className="btn-sheen btn-solar inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition-[translate,scale,box-shadow,filter] duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97]"
          >
            <Plus aria-hidden="true" className="h-3 w-3" />
            <span>New Provisional Alert</span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner title="Alerts Request Error" message={error} onRetry={handleRetry} />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="amber-panel amber-kpi amber-panel-interactive group !p-3.5"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -bottom-10 -right-8 h-24 w-24 rounded-full opacity-50 blur-2xl transition-opacity duration-500 group-hover:opacity-90 ${card.glowClass}`}
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-ink-faint">
                  {card.label}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-[translate,scale] duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:scale-105 ${card.tileClass}`}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
              </div>
              <div
                className={`relative mt-2 font-display text-[1.65rem] font-semibold leading-none tracking-[-0.02em] tabular-nums ${card.valueClass}`}
              >
                {card.value}
              </div>
              <div className="relative mt-1.5 font-mono text-[10px] text-ink-faint tabular-nums">
                {card.subtext}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters & Pagination */}
      <div className="amber-panel p-4">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold shadow-[inset_0_1px_0_rgba(255,236,200,0.12)]">
              <Filter aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Alert Filters (Client-side on fetched page) &amp; Pagination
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

        <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-xs sm:grid-cols-3 lg:grid-cols-5">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Alert Level</span>
            <select
              aria-label="Alert Level"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="w-full min-w-0"
            >
              <option value="all">All Levels</option>
              <option value="level_3_emergency">Level 3 Emergency</option>
              <option value="level_2_verified">Level 2 Verified</option>
              <option value="level_1_watch">Level 1 Watch</option>
              <option value="level_0_info">Level 0 Info</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Approval Status</span>
            <select
              aria-label="Approval Status"
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value)}
              className="w-full min-w-0"
            >
              <option value="all">All Statuses</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={FILTER_LABEL_CLASSES}>Delivery Status</span>
            <select
              aria-label="Delivery Status"
              value={deliveryFilter}
              onChange={(e) => setDeliveryFilter(e.target.value)}
              className="w-full min-w-0"
            >
              <option value="all">All</option>
              <option value="not_sent">Not Sent</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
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
                disabled={alerts.length < limit || loading}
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

      {/* Table + Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          {filteredAlerts.length === 0 ? (
            <EmptyState
              title="No alerts found"
              description="No alerts match the selected filters, or no provisional alerts have been generated yet."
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
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold">
                    <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </span>
                  <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    Alert Queue
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] text-ink-faint tabular-nums">
                  {filteredAlerts.length} shown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Severity</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Message</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Approval</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Delivery</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Incident</th>
                      <th className="whitespace-nowrap px-4 py-2.5 font-medium">Created (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/45 text-ink">
                    {filteredAlerts.map((alert) => {
                      const isSelected = selectedAlert?.id === alert.id;
                      return (
                        <tr
                          key={alert.id}
                          onClick={() => setSelectedAlert(alert)}
                          className={`cursor-pointer transition-colors duration-200 ${
                            isSelected
                              ? 'bg-gold/[0.08] shadow-[inset_2px_0_0_rgba(231,169,59,0.75)]'
                              : 'hover:bg-white/[0.035]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <StatusBadge
                              value={alert.alert_level ?? 'level_0_info'}
                              tone="severity"
                            />
                          </td>
                          <td className="max-w-xs truncate px-4 py-3 text-ink">
                            {alert.message ?? ''}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              value={alert.approval_status ?? 'pending_approval'}
                              tone="status"
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint">
                            {formatLabel(alert.delivery_status ?? 'not_sent')}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint">
                            {(alert.incident_id ?? '').slice(0, 8) || '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                            {formatUtcTimestamp(alert.created_at)}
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

        {/* Alert Detail Inspector */}
        <div className="min-w-0">
          {selectedAlert ? (
            <div className="amber-panel p-4 text-xs">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold">
                    <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </span>
                  <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    Alert Detail Inspector
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAlert(null)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line/60 bg-white/[0.03] text-ink-muted transition-[background-color,border-color,color,rotate] duration-300 hover:rotate-90 hover:border-sun/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                  aria-label="Close alert inspector"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3.5 flex flex-wrap gap-1.5">
                <StatusBadge value={selectedAlert.alert_level} tone="severity" />
                <StatusBadge value={selectedAlert.approval_status} tone="status" />
              </div>

              <div className="mb-3.5 rounded-xl border border-line/70 bg-[#100817] p-3 text-xs leading-relaxed text-ink">
                {selectedAlert.message}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[11px]">
                <div className="col-span-2">
                  <dt className={DT_LABEL_CLASSES}>Alert ID</dt>
                  <dd className="mt-0.5 truncate font-mono text-ink">{selectedAlert.id}</dd>
                </div>
                <div className="col-span-2">
                  <dt className={DT_LABEL_CLASSES}>Associated Incident ID</dt>
                  <dd className="mt-0.5 truncate font-mono text-sun">
                    {selectedAlert.incident_id}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Delivery Status</dt>
                  <dd className="mt-0.5 font-mono text-ink">
                    {formatLabel(selectedAlert.delivery_status)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Created (UTC)</dt>
                  <dd className="mt-0.5 font-mono text-ink tabular-nums">
                    {formatUtcTimestamp(selectedAlert.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Approved By</dt>
                  <dd className="mt-0.5 font-mono text-ink">
                    {selectedAlert.approved_by ?? 'Pending operator'}
                  </dd>
                </div>
                <div>
                  <dt className={DT_LABEL_CLASSES}>Approved At (UTC)</dt>
                  <dd className="mt-0.5 font-mono text-ink-faint tabular-nums">
                    {selectedAlert.approved_at
                      ? formatUtcTimestamp(selectedAlert.approved_at)
                      : '—'}
                  </dd>
                </div>
              </dl>

              <div className="mt-3.5 rounded-xl border border-gold/25 bg-gold/[0.08] p-3 text-[11px] leading-5 text-sun">
                Human approval is mandatory before public alert dispatch. This workflow records
                internal operator authorization only; external channels are not integrated.
              </div>

              <div className="mt-3.5 space-y-2.5 border-t border-line/60 pt-3.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                  Operator Authorization
                </div>
                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-crimson/40 bg-crimson/10 px-2.5 py-1.5 text-[11px] text-[#ffd0d5]"
                  >
                    {authError}
                  </div>
                )}
                <input
                  value={authOperatorId}
                  onChange={(e) => setAuthOperatorId(e.target.value)}
                  placeholder="Operator ID (e.g. op-supervisor)"
                  className="w-full"
                />
                <input
                  value={authNotes}
                  onChange={(e) => setAuthNotes(e.target.value)}
                  placeholder="Authorization / rejection notes (optional)"
                  className="w-full"
                />
                <div className="flex flex-wrap gap-2">
                  {selectedAlert.approval_status === 'pending_approval' && (
                    <>
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleAuthorize('approve')}
                        className="btn-sheen btn-solar inline-flex cursor-pointer items-center rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-[translate,scale,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50"
                      >
                        Authorize Approval
                      </button>
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleAuthorize('reject')}
                        className="inline-flex cursor-pointer items-center rounded-full border border-crimson/50 bg-crimson/15 px-3 py-1.5 text-[11px] font-semibold text-[#ffd0d5] transition-colors hover:bg-crimson/25 disabled:pointer-events-none disabled:opacity-50"
                      >
                        Reject Alert
                      </button>
                    </>
                  )}
                  {selectedAlert.approval_status === 'approved' &&
                    selectedAlert.delivery_status === 'not_sent' && (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleAuthorize('issue_internal')}
                        className="inline-flex cursor-pointer items-center rounded-full border border-mint/45 bg-mint/15 px-3 py-1.5 text-[11px] font-semibold text-mint transition-colors hover:bg-mint/25 disabled:pointer-events-none disabled:opacity-50"
                      >
                        Record Internal Issuance
                      </button>
                    )}
                </div>

                <div className="pt-2">
                  <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Audit Trail ({alertAudit.length})
                  </div>
                  {alertAudit.length === 0 ? (
                    <p className="text-[11px] text-ink-faint">No audit entries recorded.</p>
                  ) : (
                    <ul className="max-h-24 space-y-1 overflow-y-auto font-mono text-[10px] text-ink-muted">
                      {alertAudit.map((entry) => (
                        <li key={entry.id}>
                          {formatLabel(entry.action)} by {entry.operator_id} ·{' '}
                          {formatUtcTimestamp(entry.created_at)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="amber-panel p-4 text-xs text-ink-muted">
              <div className="flex items-center gap-2.5 font-display text-[15px] font-semibold text-ink">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold">
                  <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
                <span>Alert Detail Inspector</span>
              </div>
              <p className="mt-2.5 leading-relaxed">
                Select any alert in the queue to inspect its severity level, approval status,
                associated incident ID, delivery status, and timestamps.
              </p>
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#121110]/85 p-4">
          <div className="w-full max-w-md rounded border border-[#5D3827] bg-[#181311] p-5 text-xs shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#382B24] pb-2.5">
              <h3 className="font-display text-sm font-semibold text-[#EDE3DA]">
                Create Provisional Alert
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-[#B8A99D] hover:text-[#EDE3DA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {createError && (
              <div className="mb-3 rounded border border-[#EF6262]/40 bg-[#331216] px-3 py-2 text-[#FBCACA]">
                {createError}
              </div>
            )}
            <form onSubmit={handleCreateAlert} className="space-y-3">
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Incident
                </span>
                <select
                  required
                  value={newIncidentId}
                  onChange={(e) => setNewIncidentId(e.target.value)}
                  className="w-full rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA]"
                >
                  {incidents.map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      {inc.title} ({inc.incident_status})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                    Alert Level
                  </span>
                  <select
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value as AlertLevel)}
                    className="w-full rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA]"
                  >
                    <option value="level_0_info">Level 0 · Info</option>
                    <option value="level_1_watch">Level 1 · Watch</option>
                    <option value="level_2_verified">Level 2 · Verified</option>
                    <option value="level_3_emergency">Level 3 · Emergency</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                    Operator ID
                  </span>
                  <input
                    value={newOperatorId}
                    onChange={(e) => setNewOperatorId(e.target.value)}
                    placeholder="e.g. op-sharma"
                    className="w-full rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA]"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Target Area
                </span>
                <input
                  value={newTargetArea}
                  onChange={(e) => setNewTargetArea(e.target.value)}
                  placeholder="e.g. Provisional 5 km radius around Pithampur"
                  className="w-full rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#B8A99D]">
                  Alert Message
                </span>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Provisional advisory pending operator approval..."
                  className="w-full rounded border border-[#382B24] bg-[#121110] px-2.5 py-1.5 text-[#EDE3DA]"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded border border-[#5D3827] bg-[#1F1815] px-3 py-1.5 text-[#EDE3DA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newIncidentId}
                  className="rounded bg-[#C5794B] px-3 py-1.5 font-semibold text-[#121110] disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Provisional Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
