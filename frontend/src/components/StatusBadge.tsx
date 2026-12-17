import { formatLabel } from '../utils/formatting';

interface StatusBadgeProps {
  value: string;
  tone?: 'severity' | 'status' | 'simulated' | 'neutral';
}

export function StatusBadge({ value, tone = 'neutral' }: StatusBadgeProps) {
  let classes = 'bg-slate-800 text-slate-300 border-slate-700';

  if (tone === 'severity') {
    if (value === 'critical') classes = 'bg-red-500/15 text-red-400 border-red-500/30';
    else if (value === 'high') classes = 'bg-orange-500/15 text-orange-400 border-orange-500/30';
    else if (value === 'medium') classes = 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30';
    else classes = 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  } else if (tone === 'status') {
    if (value === 'verified' || value === 'approved') {
      classes = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    } else if (value === 'pending_approval' || value === 'pending' || value === 'monitoring') {
      classes = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    } else if (value === 'false_alarm' || value === 'closed') {
      classes = 'bg-slate-800 text-slate-400 border-slate-700';
    } else {
      classes = 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    }
  } else if (tone === 'simulated') {
    classes = 'bg-violet-500/15 text-violet-300 border-violet-500/30';
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${classes}`}
    >
      {formatLabel(value)}
    </span>
  );
}
