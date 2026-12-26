import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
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
import type { AlertItem } from '../types/amber';
import { formatLabel, formatUtcTimestamp } from '../utils/formatting';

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
        <SkeletonBlock className="h-16 w-full rounded" />
        <SkeletonBlock className="h-80 w-full rounded" />
      </div>
    );
  }

  return (
    <div data-testid="alerts-response-page" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E7A93B]/35 bg-[#2C200B]/70 px-4 py-2.5 text-xs text-[#F7D794]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#E7A93B]" />
          <span>
            <strong>Human-in-the-Loop Policy:</strong> Public emergency alerts require
            human/operator approval before dispatch. Alerts cannot be auto-approved.
          </span>
        </div>
        <span className="font-mono text-[10px] text-[#E7A93B]">
          Read-only view · Approval mutation API pending
        </span>
      </div>

      {error && (
        <ErrorBanner title="Alerts Request Error" message={error} onRetry={handleRetry} />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Matching Alerts
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#EDF2F7] tabular-nums">
            {filteredAlerts.length}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9] tabular-nums">
            Page offset {offset} · limit {limit}
          </div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Pending Approval
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#E7A93B] tabular-nums">
            {counts.pending}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">Awaiting operator</div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Approved Alerts
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#45C99A] tabular-nums">
            {counts.approved}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">Operator authorized</div>
        </div>

        <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            Verified / Emergency
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#EF6262] tabular-nums">
            {counts.highUrgency}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#8998A9]">Level 2 &amp; Level 3</div>
        </div>
      </div>

      {/* Filters & Pagination */}
      <div className="rounded border border-[#253241] bg-[#141C26] p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253241] pb-2">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#EDF2F7]">
            <Filter className="h-3.5 w-3.5 text-[#E7A93B]" />
            <span>Alert Filters (Client-side on fetched page) &amp; Pagination</span>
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

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-5">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Alert Level
            </span>
            <select
              aria-label="Alert Level"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All Levels</option>
              <option value="level_3_emergency">Level 3 Emergency</option>
              <option value="level_2_verified">Level 2 Verified</option>
              <option value="level_1_watch">Level 1 Watch</option>
              <option value="level_0_info">Level 0 Info</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Approval Status
            </span>
            <select
              aria-label="Approval Status"
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
              Delivery Status
            </span>
            <select
              aria-label="Delivery Status"
              value={deliveryFilter}
              onChange={(e) => setDeliveryFilter(e.target.value)}
              className="rounded border border-[#253241] bg-[#090D13] px-2 py-1.5 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
            >
              <option value="all">All</option>
              <option value="not_sent">Not Sent</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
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
                disabled={alerts.length < limit || loading}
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

      {/* Table + Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          {filteredAlerts.length === 0 ? (
            <EmptyState
              title="No alerts found"
              description="No alerts match the selected filters, or no provisional alerts have been generated yet."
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
                  <ShieldAlert className="h-4 w-4 text-[#E7A93B]" />
                  <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
                    Alert Queue
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-[#8998A9] tabular-nums">
                  {filteredAlerts.length} shown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Severity</th>
                      <th className="px-4 py-2.5 font-medium">Message</th>
                      <th className="px-4 py-2.5 font-medium">Approval</th>
                      <th className="px-4 py-2.5 font-medium">Delivery</th>
                      <th className="px-4 py-2.5 font-medium">Incident</th>
                      <th className="px-4 py-2.5 font-medium">Created (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#253241] text-[#EDF2F7]">
                    {filteredAlerts.map((alert) => {
                      const isSelected = selectedAlert?.id === alert.id;
                      return (
                        <tr
                          key={alert.id}
                          onClick={() => setSelectedAlert(alert)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#17212D]' : 'hover:bg-[#17212D]/70'
                          }`}
                        >
                          <td className="px-4 py-2.5">
                            <StatusBadge
                              value={alert.alert_level ?? 'level_0_info'}
                              tone="severity"
                            />
                          </td>
                          <td className="max-w-xs truncate px-4 py-2.5 text-[#EDF2F7]">
                            {alert.message ?? ''}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge
                              value={alert.approval_status ?? 'pending_approval'}
                              tone="status"
                            />
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9]">
                            {formatLabel(alert.delivery_status ?? 'not_sent')}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9]">
                            {(alert.incident_id ?? '').slice(0, 8) || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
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
        <div>
          {selectedAlert ? (
            <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs">
              <div className="mb-3 flex items-center justify-between border-b border-[#253241] pb-2.5">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#E7A93B]" />
                  <span className="font-display text-sm font-semibold text-[#EDF2F7]">
                    Alert Detail Inspector
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAlert(null)}
                  className="text-[#8998A9] hover:text-[#EDF2F7]"
                  aria-label="Close alert inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                <StatusBadge value={selectedAlert.alert_level} tone="severity" />
                <StatusBadge value={selectedAlert.approval_status} tone="status" />
              </div>

              <div className="mb-3 rounded border border-[#253241] bg-[#090D13] p-3 text-xs leading-relaxed text-[#EDF2F7]">
                {selectedAlert.message}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11px]">
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Alert ID
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-[#EDF2F7]">{selectedAlert.id}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Associated Incident ID
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-[#E7A93B]">
                    {selectedAlert.incident_id}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Delivery Status
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7]">
                    {formatLabel(selectedAlert.delivery_status)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Created (UTC)
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7] tabular-nums">
                    {formatUtcTimestamp(selectedAlert.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Approved By
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#EDF2F7]">
                    {selectedAlert.approved_by ?? 'Pending operator'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Approved At (UTC)
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#8998A9] tabular-nums">
                    {selectedAlert.approved_at
                      ? formatUtcTimestamp(selectedAlert.approved_at)
                      : '—'}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 rounded border border-[#E7A93B]/25 bg-[#2C200B]/60 p-2.5 text-[11px] text-[#F7D794]">
                Human approval is mandatory before public alert dispatch. Approval/dispatch
                mutation actions are disabled until backend approval endpoints are implemented.
              </div>
            </div>
          ) : (
            <div className="rounded border border-[#253241] bg-[#141C26] p-4 text-xs text-[#8998A9]">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#EDF2F7]">
                <ShieldAlert className="h-4 w-4 text-[#E7A93B]" />
                <span>Alert Detail Inspector</span>
              </div>
              <p className="mt-2 leading-relaxed">
                Select any alert in the queue to inspect its severity level, approval status,
                associated incident ID, delivery status, and timestamps.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
