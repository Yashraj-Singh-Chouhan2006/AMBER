import type { SeverityLevel } from '../types/amber';

export function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

export function severityColorHex(severity: SeverityLevel): string {
  switch (severity) {
    case 'critical':
      return '#ef4444';
    case 'high':
      return '#f97316';
    case 'medium':
      return '#eab308';
    case 'low':
    default:
      return '#38bdf8';
  }
}

export function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
