import { formatLabel } from '../utils/formatting';

interface StatusBadgeProps {
  value: string;
  tone?: 'severity' | 'status' | 'simulated' | 'source' | 'neutral';
}

export function StatusBadge({ value, tone = 'neutral' }: StatusBadgeProps) {
  let classes = 'bg-[#17212D] text-[#8998A9] border-[#253241]';

  if (tone === 'severity') {
    if (value === 'critical' || value === 'level_3_emergency') {
      classes = 'bg-[#331216] text-[#EF6262] border-[#EF6262]/35';
    } else if (value === 'high' || value === 'level_2_verified') {
      classes = 'bg-[#2E1A0D] text-[#F2994A] border-[#F2994A]/35';
    } else if (
      value === 'medium' ||
      value === 'confidence_high' ||
      value === 'level_1_watch'
    ) {
      classes = 'bg-[#2C200B] text-[#E7A93B] border-[#E7A93B]/35';
    } else if (value === 'confidence_nominal') {
      classes = 'bg-[#2C200B]/70 text-[#F7D794] border-[#E7A93B]/25';
    } else {
      classes = 'bg-[#0E2236] text-[#65A8E8] border-[#65A8E8]/35';
    }
  } else if (tone === 'status') {
    if (value === 'verified' || value === 'approved' || value === 'inside_india') {
      classes = 'bg-[#0B2920] text-[#45C99A] border-[#45C99A]/35';
    } else if (
      value === 'pending_approval' ||
      value === 'pending' ||
      value === 'monitoring' ||
      value === 'open'
    ) {
      classes = 'bg-[#2C200B] text-[#E7A93B] border-[#E7A93B]/35';
    } else if (value === 'false_alarm' || value === 'closed') {
      classes = 'bg-[#17212D] text-[#8998A9] border-[#253241]';
    } else if (value === 'contained') {
      classes = 'bg-[#0E2236] text-[#65A8E8] border-[#65A8E8]/35';
    } else {
      classes = 'bg-[#17212D] text-[#EDF2F7] border-[#334457]';
    }
  } else if (tone === 'simulated') {
    classes = 'bg-[#2C200B] text-[#F7D794] border-[#E7A93B]/40';
  } else if (tone === 'source') {
    if (value === 'firms_viirs') {
      classes = 'bg-[#2C200B] text-[#E7A93B] border-[#E7A93B]/35';
    } else if (value === 'cv_camera') {
      classes = 'bg-[#0B2920] text-[#45C99A] border-[#45C99A]/35';
    } else if (value === 'iot_sensor') {
      classes = 'bg-[#0E2236] text-[#65A8E8] border-[#65A8E8]/35';
    } else {
      classes = 'bg-[#17212D] text-[#EDF2F7] border-[#334457]';
    }
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-medium tracking-wide ${classes}`}
    >
      {formatLabel(value)}
    </span>
  );
}
