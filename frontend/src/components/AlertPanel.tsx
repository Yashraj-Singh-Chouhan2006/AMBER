import { ShieldAlert } from 'lucide-react';
import type { AlertItem } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { StatusBadge } from './StatusBadge';

interface AlertPanelProps {
  alerts: AlertItem[];
}

export function AlertPanel({ alerts }: AlertPanelProps) {
  return (
    <div className="flex h-full flex-col rounded-md border border-[#253241] bg-[#141C26]">
      <div className="flex items-center justify-between border-b border-[#253241] px-4 py-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[#E7A93B]" />
          <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">
            Alert & Response Feed
          </h2>
        </div>
        <span className="font-mono text-[10px] text-[#8998A9]">Human approval required</span>
      </div>

      <div className="border-b border-[#253241] bg-[#2C200B]/60 px-4 py-2 text-[11px] text-[#F7D794]">
        Public emergency alerts require operator approval before dispatch.
      </div>

      {alerts.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#8998A9]">
          No alerts queued. Alerts generated for incidents appear here awaiting operator approval.
        </div>
      ) : (
        <div className="divide-y divide-[#253241]">
          {alerts.map((alert) => (
            <div key={alert.id} className="space-y-1.5 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge value={alert.alert_level} tone="severity" />
                <StatusBadge value={alert.approval_status} tone="status" />
              </div>
              <p className="text-[#EDF2F7]">{alert.message}</p>
              <div className="flex items-center justify-between font-mono text-[10px] text-[#8998A9]">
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
