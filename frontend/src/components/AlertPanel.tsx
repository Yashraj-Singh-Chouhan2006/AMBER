import { ShieldAlert } from 'lucide-react';
import type { AlertItem } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { StatusBadge } from './StatusBadge';

interface AlertPanelProps {
  alerts: AlertItem[];
}

export function AlertPanel({ alerts }: AlertPanelProps) {
  return (
    <div className="amber-panel flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line/60 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold">
            <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
            Alert & Response Feed
          </h2>
        </div>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink-faint">
          Human approval required
        </span>
      </div>

      <div className="border-b border-gold/20 bg-gold/[0.07] px-4 py-2 text-[11px] leading-4 text-sun">
        Public emergency alerts require operator approval before dispatch.
      </div>

      {alerts.length === 0 ? (
        <div className="px-6 py-8 text-center text-xs leading-5 text-ink-faint">
          No alerts queued. Alerts generated for incidents appear here awaiting operator approval.
        </div>
      ) : (
        <div className="divide-y divide-line/45">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="space-y-1.5 p-3.5 text-xs transition-colors duration-200 hover:bg-white/[0.025]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge value={alert.alert_level} tone="severity" />
                <StatusBadge value={alert.approval_status} tone="status" />
              </div>
              <p className="leading-5 text-ink">{alert.message}</p>
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-ink-faint">
                <span>Delivery: {alert.delivery_status}</span>
                <span className="tabular-nums">{formatUtcTimestamp(alert.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
