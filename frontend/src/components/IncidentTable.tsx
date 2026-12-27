import type { Incident } from '../types/amber';
import { formatUtcTimestamp } from '../utils/formatting';
import { EmptyState } from './Primitives';
import { StatusBadge } from './StatusBadge';

interface IncidentTableProps {
  incidents: Incident[];
  selectedIncidentId?: string | null;
  onSelectIncident?: (incident: Incident) => void;
}

export function IncidentTable({
  incidents,
  selectedIncidentId = null,
  onSelectIncident,
}: IncidentTableProps) {
  if (incidents.length === 0) {
    return (
      <EmptyState
        title="No matching incidents"
        description="No incidents match the active filters, or none have been recorded yet. Log an incident from Incident Monitoring or run the sample seeder."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded border border-[#253241] bg-[#141C26]">
      <div className="flex items-center justify-between border-b border-[#253241] bg-[#101720] px-4 py-2.5">
        <h2 className="font-display text-sm font-semibold text-[#EDF2F7]">Recent Incidents</h2>
        <span className="font-mono text-[11px] text-[#8998A9] tabular-nums">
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
            {incidents.map((inc) => {
              const isSelected = selectedIncidentId === inc.id;
              return (
                <tr
                  key={inc.id}
                  onClick={() => onSelectIncident?.(inc)}
                  className={`transition-colors ${
                    onSelectIncident ? 'cursor-pointer' : ''
                  } ${isSelected ? 'bg-[#17212D]' : 'hover:bg-[#17212D]/70'}`}
                >
                  <td className="px-4 py-2.5 font-medium text-[#EDF2F7]">{inc.title}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
                    {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge value={inc.severity} tone="severity" />
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge value={inc.incident_status} tone="status" />
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums">
                    {Math.round(inc.confidence * 100)}%
                  </td>
                  <td className="px-4 py-2.5">
                    {inc.is_simulated ? (
                      <StatusBadge value="simulated" tone="simulated" />
                    ) : (
                      <StatusBadge value="observed" tone="neutral" />
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#8998A9] tabular-nums">
                    {formatUtcTimestamp(inc.last_updated_at)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
