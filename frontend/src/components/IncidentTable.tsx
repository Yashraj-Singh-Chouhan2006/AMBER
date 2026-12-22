import type { Incident } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { StatusBadge } from './StatusBadge';

interface IncidentTableProps {
  incidents: Incident[];
}

export function IncidentTable({ incidents }: IncidentTableProps) {
  if (incidents.length === 0) {
    return (
      <div className="rounded-md border border-[#253241] bg-[#141C26] p-6 text-center text-sm text-[#8998A9]">
        No incidents recorded yet. Create one from Incident Monitoring or run the sample seeder.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-[#253241] bg-[#141C26]">
      <div className="flex items-center justify-between border-b border-[#253241] px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">Recent Incidents</h2>
        <span className="font-mono text-[11px] text-[#8998A9]">
          {incidents.length} shown
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#253241] bg-[#101720] font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Incident</th>
              <th className="px-4 py-2.5 font-medium">Coordinates</th>
              <th className="px-4 py-2.5 font-medium">Severity</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Confidence</th>
              <th className="px-4 py-2.5 font-medium">Provenance</th>
              <th className="px-4 py-2.5 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#253241] text-[#EDF2F7]">
            {incidents.map((inc) => (
              <tr key={inc.id} className="transition-colors hover:bg-[#17212D]">
                <td className="px-4 py-3 font-medium text-[#EDF2F7]">{inc.title}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-[#8998A9] tabular-nums">
                  {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge value={inc.severity} tone="severity" />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge value={inc.incident_status} tone="status" />
                </td>
                <td className="px-4 py-3 font-mono tabular-nums">
                  {Math.round(inc.confidence * 100)}%
                </td>
                <td className="px-4 py-3">
                  {inc.is_simulated ? (
                    <StatusBadge value="simulated" tone="simulated" />
                  ) : (
                    <StatusBadge value="observed" tone="neutral" />
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-[#8998A9]">
                  {formatUtcTimestamp(inc.last_updated_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
