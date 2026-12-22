import { IncidentStatus } from '@/types';
import { colors } from '@/constants/theme';

export function formatEta(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const mins = Math.round(s / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatTimeHHMM(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatAge(ts: number, now: number = Date.now()): string {
  const diffSec = Math.max(0, Math.round((now - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

export function getStatusMeta(status: IncidentStatus): {
  label: string;
  color: string;
  bg: string;
  border: string;
} {
  switch (status) {
    case 'requested':
      return { label: 'Requested', color: colors.amberLight, bg: colors.amberBg, border: colors.amberBorder };
    case 'matching':
      return { label: 'Matching ER', color: colors.purple, bg: colors.purpleBg, border: 'rgba(167,139,250,0.4)' };
    case 'pre_alerted':
      return { label: 'Hospital Alerted', color: colors.blue, bg: colors.blueBg, border: colors.blueBorder };
    case 'assigned':
    case 'matched':
      return { label: 'Assigned', color: colors.tealLight, bg: colors.tealBg, border: colors.tealBorder };
    case 'acknowledged':
      return { label: 'Crew Accepted', color: colors.tealLight, bg: colors.tealBg, border: colors.tealBorder };
    case 'at_pickup':
      return { label: 'At Pickup', color: colors.amberLight, bg: colors.amberBg, border: colors.amberBorder };
    case 'onboard':
      return { label: 'Patient Onboard', color: colors.blue, bg: colors.blueBg, border: colors.blueBorder };
    case 'enroute':
    case 'enroute_hospital':
      return { label: 'En Route', color: colors.blue, bg: colors.blueBg, border: colors.blueBorder };
    case 'arrived':
      return { label: 'At Hospital', color: colors.emerald, bg: colors.emeraldBg, border: colors.emeraldBorder };
    case 'handover':
      return { label: 'Handover Done', color: colors.emerald, bg: colors.emeraldBg, border: colors.emeraldBorder };
    case 'declined':
      return { label: 'Declined', color: colors.redLight, bg: colors.redBg, border: colors.redBorder };
    case 'rerouted':
      return { label: 'Rerouted', color: colors.amberLight, bg: colors.amberBg, border: colors.amberBorder };
    case 'closed':
      return { label: 'Closed', color: colors.textMuted, bg: 'rgba(100,116,139,0.14)', border: 'rgba(100,116,139,0.3)' };
    case 'created':
    default:
      return { label: 'Created', color: colors.textSecondary, bg: 'rgba(148,163,184,0.14)', border: 'rgba(148,163,184,0.3)' };
  }
}

export const WORKFLOW_STEPS: Array<{
  step: number;
  key: IncidentStatus;
  title: string;
  actor: string;
  desc: string;
}> = [
  { step: 1, key: 'requested', title: 'Emergency Reported', actor: 'Patient / Dispatcher', desc: 'Pickup GPS, condition & severity logged.' },
  { step: 2, key: 'matching', title: 'Hospital Matching', actor: 'Tayyar Engine', desc: 'Checking beds, specialists, ETA & freshness.' },
  { step: 3, key: 'pre_alerted', title: 'Hospital Pre-Alert', actor: 'Hospital Web', desc: 'Shortlisted ER confirms readiness.' },
  { step: 4, key: 'assigned', title: 'Ambulance Assigned', actor: 'Dispatcher Web', desc: 'Nearest unit dispatched with route.' },
  { step: 5, key: 'acknowledged', title: 'Assignment Received', actor: 'Crew Mobile', desc: 'Crew reviewed & acknowledged dispatch.' },
  { step: 6, key: 'onboard', title: 'Patient Pickup', actor: 'Crew Mobile', desc: 'Arrived at pickup & patient onboard.' },
  { step: 7, key: 'enroute_hospital', title: 'Hospital Journey', actor: 'Crew + Dispatcher', desc: 'Live GPS & ETA synced across apps.' },
  { step: 8, key: 'handover', title: 'Patient Handover', actor: 'Hospital + Crew', desc: 'Arrival confirmed & care transferred.' },
  { step: 9, key: 'closed', title: 'Incident Closed', actor: 'All Apps', desc: 'Timeline, route & metrics archived.' },
];

export function getWorkflowStepIndex(status: IncidentStatus): number {
  switch (status) {
    case 'requested':
    case 'created':
      return 1;
    case 'matching':
      return 2;
    case 'pre_alerted':
      return 3;
    case 'assigned':
    case 'matched':
    case 'rerouted':
      return 4;
    case 'acknowledged':
      return 5;
    case 'at_pickup':
    case 'onboard':
      return 6;
    case 'enroute':
    case 'enroute_hospital':
      return 7;
    case 'arrived':
    case 'handover':
      return 8;
    case 'closed':
      return 9;
    case 'declined':
      return 3;
    default:
      return 1;
  }
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}-${ts}-${rand}`;
}

export function generateTrackToken(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 16; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const STALE_INCIDENT_MS = 2 * 60 * 60 * 1000; // 2 hours (matches Dispatcher Web)

export function isIncidentStale(
  incident: { status: string; createdAt: number },
  now: number = Date.now()
): boolean {
  return incident.status !== 'closed' && now - incident.createdAt > STALE_INCIDENT_MS;
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits.slice(-10);
}
