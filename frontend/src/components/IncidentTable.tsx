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
    <div className="amber-panel overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-[#382B24] bg-[#181311]/90 px-4 py-3">
        <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">
          Recent Incidents
        </h2>
        <span className="font-mono text-[10.5px] text-ink-faint tabular-nums">
          {incidents.length} shown
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line/60 bg-[#170c24]/70 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
            <tr>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Incident</th>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Coordinates</th>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Severity</th>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Status</th>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Confidence</th>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Provenance</th>
              <th className="whitespace-nowrap px-4 py-2.5 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/45 text-ink">
            {incidents.map((inc) => {
              const isSelected = selectedIncidentId === inc.id;
              return (
                <tr
                  key={inc.id}
                  onClick={() => onSelectIncident?.(inc)}
                  className={`transition-colors duration-200 ${
                    onSelectIncident ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'bg-gold/[0.08] shadow-[inset_2px_0_0_rgba(231,169,59,0.75)]'
                      : 'hover:bg-white/[0.035]'
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-ink">{inc.title}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
                    {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={inc.severity} tone="severity" />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={inc.incident_status} tone="status" />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-muted tabular-nums">
                    {Math.round(inc.confidence * 100)}%
                  </td>
                  <td className="px-4 py-3">
                    {inc.is_simulated ? (
                      <StatusBadge value="simulated" tone="simulated" />
                    ) : (
                      <StatusBadge value="observed" tone="neutral" />
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-faint tabular-nums">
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
