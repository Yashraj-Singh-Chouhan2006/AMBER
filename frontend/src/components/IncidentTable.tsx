import type { Incident } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { StatusBadge } from './StatusBadge';

interface IncidentTableProps {
  incidents: Incident[];
}

export function IncidentTable({ incidents }: IncidentTableProps) {
  if (incidents.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-6 text-center text-sm text-slate-400">
        No incidents recorded yet. Create one from Incident Monitoring or run the sample seeder.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/80">
      <div className="border-b border-slate-800 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-100">Recent Incidents</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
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
          <tbody className="divide-y divide-slate-800/80 text-slate-300">
            {incidents.map((inc) => (
              <tr key={inc.id} className="hover:bg-slate-800/40">
                <td className="px-4 py-3 font-medium text-slate-100">{inc.title}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                  {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge value={inc.severity} tone="severity" />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge value={inc.incident_status} tone="status" />
                </td>
                <td className="px-4 py-3">{Math.round(inc.confidence * 100)}%</td>
                <td className="px-4 py-3">
                  {inc.is_simulated ? (
                    <StatusBadge value="simulated" tone="simulated" />
                  ) : (
                    <StatusBadge value="observed" tone="neutral" />
                  )}
                </td>
                <td className="px-4 py-3 text-slate-400">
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
