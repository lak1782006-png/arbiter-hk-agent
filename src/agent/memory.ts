// MEMORY.TS — Longitudinal Episodic Memory for anonymized HK RCHE residents (HK PDPO compliant: 0 PII, 0 camera).
import type { TinhHuong } from '../luat/co_che.ts';

export interface SessionEntry {
  id: string;
  date: string;
  runLabel: string;
  verdict: TinhHuong;
  peakAngleDeg: number;
  maxExcessA: number;
  emgRatio: number;
  pinUsedDeg: number;
  nrsReported: number | null;
  caregiverNote: string;
}

export interface ResidentProfile {
  id: string;
  label: string;
  cohortTag: string;
  emgSensitivityPct: number;
  notes: string;
  recommendedPinDeg: number;
  sessions: SessionEntry[];
}

const STORAGE_KEY = 'arbiter_hk_memory_v0';

const M4_PIN_HOLES = [30, 45, 60, 75, 90, 105];

function clampToPinHole(deg: number): number {
  for (let i = M4_PIN_HOLES.length - 1; i >= 0; i--) {
    if (M4_PIN_HOLES[i] <= deg) return M4_PIN_HOLES[i];
  }
  return 30;
}

const SEED_PROFILES: ResidentProfile[] = [
  {
    id: 'RCHE-N1',
    label: 'RCHE-N1 (Real Study · N1)',
    cohortTag: 'Strong EMG (92%)',
    emgSensitivityPct: 92,
    notes: 'Consistent voluntary guarding detection. GSR flat in 10/12 baseline test.',
    recommendedPinDeg: 105,
    sessions: [
      { id: 'n1-s1', date: '2026-12-10', runLabel: '7-Phase Real Pilot', verdict: 'BINH THUONG', peakAngleDeg: 95, maxExcessA: 0.05, emgRatio: 1.2, pinUsedDeg: 105, nrsReported: 1, caregiverNote: 'Tolerated full passive arc well.' },
      { id: 'n1-s2', date: '2026-12-18', runLabel: 'Flexion Check', verdict: 'TU GONG', peakAngleDeg: 92, maxExcessA: 0.14, emgRatio: 2.8, pinUsedDeg: 105, nrsReported: 2, caregiverNote: 'Voluntary effort during ascent; no discomfort.' },
    ],
  },
  {
    id: 'RCHE-N2',
    label: 'RCHE-N2 (Real Study · N2)',
    cohortTag: 'Low EMG · Inv. HR',
    emgSensitivityPct: 52,
    notes: 'HR dropped -10 bpm during stretch; rely primarily on torque-angle curve + caregiver check.',
    recommendedPinDeg: 90,
    sessions: [
      { id: 'n2-s1', date: '2026-12-10', runLabel: '7-Phase Real Pilot', verdict: 'KEO QUA MUC', peakAngleDeg: 96, maxExcessA: 0.24, emgRatio: 1.7, pinUsedDeg: 105, nrsReported: 5, caregiverNote: 'Stiffness felt past 92°.' },
      { id: 'n2-s2', date: '2026-12-20', runLabel: 'Assisted Extension', verdict: 'CHUA RO', peakAngleDeg: 94, maxExcessA: 0.19, emgRatio: 2.1, pinUsedDeg: 105, nrsReported: 4, caregiverNote: 'Ambiguous near limit; pause recommended.' },
    ],
  },
  {
    id: 'RCHE-N3',
    label: 'RCHE-N3 (Real Study · N3)',
    cohortTag: 'Passive Artifact 8%',
    emgSensitivityPct: 56,
    notes: 'Mild EMG spike during passive flexion (8%); SpO2 dipped to 92% when finger clip loosened.',
    recommendedPinDeg: 90,
    sessions: [
      { id: 'n3-s1', date: '2026-12-10', runLabel: '7-Phase Real Pilot', verdict: 'KEO QUA MUC', peakAngleDeg: 98, maxExcessA: 0.27, emgRatio: 2.3, pinUsedDeg: 105, nrsReported: 4, caregiverNote: 'Check wrist strap tension before starting.' },
    ],
  },
  {
    id: 'RCHE-N5',
    label: 'RCHE-N5 (Real Study · N5)',
    cohortTag: 'Low EMG (19%)',
    emgSensitivityPct: 19,
    notes: 'Fixed 2× EMG threshold missed light flexing (19%). Cable-tug spikes observed — secure wire tightly.',
    recommendedPinDeg: 75,
    sessions: [
      { id: 'n5-s1', date: '2026-12-10', runLabel: '7-Phase Real Pilot', verdict: 'KET CO KHI', peakAngleDeg: 82, maxExcessA: 0.31, emgRatio: 1.4, pinUsedDeg: 90, nrsReported: 4, caregiverNote: 'Unexpected resistance around 80°.' },
      { id: 'n5-s2', date: '2026-12-22', runLabel: 'ROM Re-check', verdict: 'KEO QUA MUC', peakAngleDeg: 84, maxExcessA: 0.22, emgRatio: 1.9, pinUsedDeg: 90, nrsReported: 5, caregiverNote: 'Discomfort cues repeated above 78°.' },
    ],
  },
];

export function computeRecommendedPin(sessions: SessionEntry[], fallbackPin: number): { pinDeg: number; reason: string } {
  const overloadAngles = sessions
    .filter((s) => s.verdict === 'KEO QUA MUC' || s.verdict === 'KET CO KHI' || (s.nrsReported !== null && s.nrsReported >= 4))
    .map((s) => s.peakAngleDeg)
    .filter((a) => Number.isFinite(a) && a > 0);

  if (overloadAngles.length >= 2) {
    const lowest = Math.min(...overloadAngles);
    const targetPin = clampToPinHole(lowest - 6);
    return {
      pinDeg: targetPin,
      reason: `${overloadAngles.length} recent overload/high-NRS events starting near ${Math.round(lowest)}°. Move stainless M4 pin to ${targetPin}° hole (15° ROM disc).`,
    };
  }
  if (overloadAngles.length === 1) {
    const targetPin = clampToPinHole(overloadAngles[0] - 5);
    return {
      pinDeg: targetPin,
      reason: `1 prior overload near ${Math.round(overloadAngles[0])}°. Conservative M4 pin suggestion: ${targetPin}°.`,
    };
  }
  return {
    pinDeg: Math.min(105, fallbackPin),
    reason: `No repeated overload events in memory. Maintain current M4 pin at ${Math.min(105, fallbackPin)}°.`,
  };
}

export function loadProfiles(): ResidentProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_PROFILES.map((p) => ({ ...p, sessions: [...p.sessions] }));
    const parsed = JSON.parse(raw) as ResidentProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('bad');
    return parsed;
  } catch {
    return SEED_PROFILES.map((p) => ({ ...p, sessions: [...p.sessions] }));
  }
}

export function saveProfiles(profiles: ResidentProfile[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    /* ignore storage quota errors */
  }
}

export function appendSessionToResident(
  profiles: ResidentProfile[],
  residentId: string,
  entry: Omit<SessionEntry, 'id' | 'date'>,
): ResidentProfile[] {
  const today = new Date().toISOString().slice(0, 10);
  const next = profiles.map((p) => {
    if (p.id !== residentId) return p;
    const updatedSessions: SessionEntry[] = [
      { ...entry, id: `${residentId}-${Date.now()}`, date: today },
      ...p.sessions,
    ].slice(0, 12);
    const rec = computeRecommendedPin(updatedSessions, p.recommendedPinDeg);
    return { ...p, sessions: updatedSessions, recommendedPinDeg: rec.pinDeg };
  });
  saveProfiles(next);
  return next;
}
