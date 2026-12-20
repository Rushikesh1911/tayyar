import { Incident } from '@/types';
import { formatDateTime, formatEta } from './format';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildIncidentsCsv(incidents: Incident[]): string {
  const headers = [
    'Incident ID',
    'Created At',
    'Condition',
    'Severity',
    'Age Band',
    'Pickup Area',
    'Status',
    'Assigned Hospital',
    'ETA',
    'Crew ID',
    'Reroutes',
    'Created By',
  ];

  const rows = incidents.map((inc) =>
    [
      inc.id,
      formatDateTime(inc.createdAt),
      inc.condition,
      `S${inc.severity}`,
      inc.ageBand,
      inc.pickup.label,
      inc.status,
      inc.assignedHospitalName || inc.assignedHospitalId || 'Unassigned',
      formatEta(inc.etaSeconds),
      inc.crewId || 'Unassigned',
      inc.rerouteCount || 0,
      inc.createdBy,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadCsvWeb(filename: string, csvContent: string): boolean {
  if (typeof document === 'undefined') return false;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
