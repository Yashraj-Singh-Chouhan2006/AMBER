import { ShieldAlert } from 'lucide-react';
import type { AlertItem } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { StatusBadge } from './StatusBadge';

interface AlertPanelProps {
  alerts: AlertItem[];
}

export function AlertPanel({ alerts }: AlertPanelProps) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/80">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-100">Alert Workflow Status</h2>
        </div>
        <span className="text-[11px] text-slate-400">Human approval required</span>
      </div>

      {alerts.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400">
          No alerts queued. Alerts generated for incidents appear here awaiting operator approval.
        </div>
      ) : (
        <div className="divide-y divide-slate-800">
          {alerts.map((alert) => (
            <div key={alert.id} className="space-y-1.5 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge value={alert.alert_level} tone="severity" />
                <StatusBadge value={alert.approval_status} tone="status" />
              </div>
              <p className="text-slate-200">{alert.message}</p>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Delivery: {alert.delivery_status}</span>
                <span>{formatUtcTimestamp(alert.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
