import type { SeverityLevel } from '../types/amber';

export function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

export function severityColorHex(severity: SeverityLevel): string {
  switch (severity) {
    case 'critical':
      return '#FF4D6D';
    case 'high':
      return '#FF6B5E';
    case 'medium':
      return '#E7A93B';
    case 'low':
    default:
      return '#A8B6FF';
  }
}

export function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
