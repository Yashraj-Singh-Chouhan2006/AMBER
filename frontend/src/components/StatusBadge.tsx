import { formatLabel } from '../utils/formatting';

interface StatusBadgeProps {
  value: string;
  tone?: 'severity' | 'status' | 'simulated' | 'source' | 'neutral';
}

export function StatusBadge({ value, tone = 'neutral' }: StatusBadgeProps) {
  let classes = 'bg-white/[0.04] text-ink-muted border-line';

  if (tone === 'severity') {
    if (value === 'critical' || value === 'level_3_emergency') {
      classes = 'bg-crimson/15 text-[#ff9aa5] border-crimson/40';
    } else if (value === 'high' || value === 'level_2_verified') {
      classes = 'bg-coral/15 text-peach border-coral/40';
    } else if (
      value === 'medium' ||
      value === 'confidence_high' ||
      value === 'level_1_watch'
    ) {
      classes = 'bg-gold/15 text-sun border-gold/40';
    } else if (value === 'confidence_nominal') {
      classes = 'bg-gold/10 text-sun/90 border-gold/25';
    } else {
      classes = 'bg-periwinkle/10 text-periwinkle border-periwinkle/30';
    }
  } else if (tone === 'status') {
    if (value === 'verified' || value === 'approved' || value === 'inside_india') {
      classes = 'bg-mint/12 text-mint border-mint/35';
    } else if (
      value === 'pending_approval' ||
      value === 'pending' ||
      value === 'monitoring' ||
      value === 'open'
    ) {
      classes = 'bg-gold/12 text-sun border-gold/35';
    } else if (value === 'false_alarm' || value === 'closed') {
      classes = 'bg-white/[0.04] text-ink-faint border-line';
    } else if (value === 'contained') {
      classes = 'bg-orchid/12 text-orchid border-orchid/35';
    } else {
      classes = 'bg-white/[0.05] text-ink border-line-strong';
    }
  } else if (tone === 'simulated') {
    classes = 'bg-gold/12 text-sun border-gold/40';
  } else if (tone === 'source') {
    if (value === 'firms_viirs') {
      classes = 'bg-gold/12 text-sun border-gold/35';
    } else if (value === 'cv_camera') {
      classes = 'bg-mint/10 text-mint border-mint/35';
    } else if (value === 'iot_sensor') {
      classes = 'bg-orchid/10 text-orchid border-orchid/35';
    } else {
      classes = 'bg-white/[0.05] text-ink border-line-strong';
    }
  }

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium tracking-wide ${classes}`}
    >
      {formatLabel(value)}
    </span>
  );
}
