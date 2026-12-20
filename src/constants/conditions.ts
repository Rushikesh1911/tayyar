import { AgeBand, Capability, Condition, Severity } from '@/types';

export interface ConditionConfig {
  id: Condition;
  label: string;
  shortLabel: string;
  color: string;
  bgColor: string;
  requiredCapabilities: Capability[];
  requiredTeam: string[];
  description: string;
  readinessWeights: {
    specialist: number;
    icu: number;
    erLoad: number;
    blood?: number;
    vent?: number;
  };
  specialistKey: 'neurosurgeon' | 'cardiologist' | 'trauma' | 'obstetric';
  specialistLabel: string;
}

export const CONDITIONS: Record<Condition, ConditionConfig> = {
  stroke: {
    id: 'stroke',
    label: 'Acute Stroke',
    shortLabel: 'Stroke',
    color: '#A78BFA',
    bgColor: 'rgba(167, 139, 250, 0.14)',
    requiredCapabilities: ['CT'],
    requiredTeam: ['Neurologist / Neurosurgeon', 'CT Radiology Team', 'Stroke Nurse', 'ICU Standby'],
    description: 'Needs active CT scanner + neuro specialist on duty',
    readinessWeights: { specialist: 0.5, icu: 0.3, erLoad: 0.2 },
    specialistKey: 'neurosurgeon',
    specialistLabel: 'Neuro',
  },
  cardiac: {
    id: 'cardiac',
    label: 'Cardiac / STEMI',
    shortLabel: 'Cardiac',
    color: '#EF4444',
    bgColor: 'rgba(239, 68, 68, 0.14)',
    requiredCapabilities: ['cathlab'],
    requiredTeam: ['Interventional Cardiologist', 'Cath Lab Team', 'CCU Nurse', 'Crash Cart'],
    description: 'Needs active cath lab + cardiologist on duty',
    readinessWeights: { specialist: 0.5, icu: 0.25, erLoad: 0.25 },
    specialistKey: 'cardiologist',
    specialistLabel: 'Cardiologist',
  },
  trauma: {
    id: 'trauma',
    label: 'Major Trauma',
    shortLabel: 'Trauma',
    color: '#F59E0B',
    bgColor: 'rgba(245, 158, 11, 0.14)',
    requiredCapabilities: ['trauma'],
    requiredTeam: ['Trauma Surgeon', 'OT & Anaesthesia', 'Blood Bank Alert', 'Emergency Physician'],
    description: 'Needs trauma team + ICU bed > 0 + blood bank stock',
    readinessWeights: { specialist: 0.35, icu: 0.3, erLoad: 0.15, blood: 0.2 },
    specialistKey: 'trauma',
    specialistLabel: 'Trauma Team',
  },
  obstetric: {
    id: 'obstetric',
    label: 'Obstetric Emergency',
    shortLabel: 'Obstetric',
    color: '#14B8A6',
    bgColor: 'rgba(20, 184, 166, 0.14)',
    requiredCapabilities: ['obstetric', 'NICU'],
    requiredTeam: ['Obstetrician / OB-GYN', 'Neonatologist / NICU', 'Anaesthetist', 'OT Standby'],
    description: 'Needs obstetric unit + NICU + OB specialist on duty',
    readinessWeights: { specialist: 0.45, icu: 0.25, erLoad: 0.3 },
    specialistKey: 'obstetric',
    specialistLabel: 'Obstetrician',
  },
};

export const CONDITION_LIST: ConditionConfig[] = [
  CONDITIONS.cardiac,
  CONDITIONS.stroke,
  CONDITIONS.trauma,
  CONDITIONS.obstetric,
];

export const SEVERITY_LABELS: Record<Severity, { label: string; color: string; bg: string }> = {
  1: { label: 'Moderate (S1)', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.14)' },
  2: { label: 'High (S2)', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.14)' },
  3: { label: 'Critical (S3)', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.16)' },
};

export const AGE_BANDS: AgeBand[] = ['0-12', '13-17', '18-39', '40-59', '60-74', '75+'];

export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;
