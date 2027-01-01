// TOOLS.TS — Deterministic Neuro-Symbolic Tool Wrappers + Hard Non-LLM Safety Guardrail.
// Reads verified outputs from src/luat/co_che.ts (0/3,356,226 mismatch vs Python) without altering them.

import { bonCauHoi, type TinhHuong } from '../luat/co_che.ts';
import { phanTich, type PhanTich } from '../luat/giai_thich.ts';
import type { Kho } from '../nguon/kho.ts';

export type OperatingPhase = 'phase1_shadow' | 'phase2_supervised';

export interface PhysicsToolResult {
  verdict: TinhHuong;
  hasBaseline: boolean;
  sourceType: 'SIMULATION' | 'REAL_HARDWARE' | 'CSV_REPLAY';
  firstEventSec: number | null;
  angleDeg: number | null;
  excessCurrentA: number | null;
  emgRatio: number | null;
  direction: 'gap' | 'duoi';
  nearLimit: boolean;
  beyondLimit: boolean;
  stalled: boolean;
  coldDrop: boolean;
  comfortRangeDeg: [number, number] | null;
  hardwarePinDeg: number;
  softwareStopDeg: number;
  uncertainty: 'LOW' | 'MODERATE' | 'HIGH';
  uncertaintyReasons: string[];
  citations: { label: string; timeSec: number; angleDeg: number }[];
  missingSensors: string[];
}

export interface BiosignalBenchmark {
  id: string;
  emgActivationOnLightFlexPct: number;
  emgPassiveFalsePositivePct: number;
  gsrStatus: string;
  hrResponse: string;
  losoLogisticAuc: number;
  losoRfAuc: number;
  clockLeakAuc: number;
  note: string;
}

export const REAL_COHORT_BENCHMARKS: Record<string, BiosignalBenchmark> = {
  'RCHE-N1': {
    id: 'RCHE-N1',
    emgActivationOnLightFlexPct: 92,
    emgPassiveFalsePositivePct: 0,
    gsrStatus: 'Flat/saturated (2760–2811/4095, drift 3–15 counts)',
    hrResponse: '+12–14 bpm during stretch (4 s update)',
    losoLogisticAuc: 0.761,
    losoRfAuc: 0.824,
    clockLeakAuc: 0.935,
    note: 'Strong EMG signal; good baseline compliance.',
  },
  'RCHE-N2': {
    id: 'RCHE-N2',
    emgActivationOnLightFlexPct: 52,
    emgPassiveFalsePositivePct: 0,
    gsrStatus: 'Flat/saturated (check strap & S_cal trimpot)',
    hrResponse: '-10 bpm paradoxical drop during stretch',
    losoLogisticAuc: 0.520,
    losoRfAuc: 0.585,
    clockLeakAuc: 0.939,
    note: 'Low raw EMG amplitude; HR reacted inversely — illustrates inter-subject variability.',
  },
  'RCHE-N3': {
    id: 'RCHE-N3',
    emgActivationOnLightFlexPct: 56,
    emgPassiveFalsePositivePct: 8,
    gsrStatus: 'Linear time drift (r = 0.89 with clock)',
    hrResponse: 'Minimal change; SpO2 92–97% (loose finger clip)',
    losoLogisticAuc: 0.781,
    losoRfAuc: 0.676,
    clockLeakAuc: 0.877,
    note: '21% EMG activation during wrist stretch; slight passive-flexion false alarm.',
  },
  'RCHE-N5': {
    id: 'RCHE-N5',
    emgActivationOnLightFlexPct: 19,
    emgPassiveFalsePositivePct: 8,
    gsrStatus: 'Flat/drift (r = 0.74 with clock)',
    hrResponse: '+12–14 bpm during stretch (4 s update)',
    losoLogisticAuc: 0.601,
    losoRfAuc: 0.772,
    clockLeakAuc: 0.914,
    note: 'Low EMG sensitivity under fixed 2× threshold (19%); needs personalized calibration & cable stabilization.',
  },
};

/** Tool 1: Deterministic Physics 4-Quadrant Verifier wrapping src/luat/co_che.ts */
export function runPhysics4QuadrantTool(k: Kho): PhysicsToolResult {
  const sourceType: PhysicsToolResult['sourceType'] =
    k.nguon === 'mo_phong' ? 'SIMULATION' : k.nguon === 'truc_tiep' ? 'REAL_HARDWARE' : 'CSV_REPLAY';

  const missingSensors: string[] = [];
  if (k.nguon !== 'mo_phong' || !k.co_nhiet) missingSensors.push('Skin Temp (NTC/DS18B20)');
  if (k.nguon === 'truc_tiep' && k.cam_bien.as5600 !== 'tot') missingSensors.push('AS5600 Angle');
  if (k.nguon === 'truc_tiep' && k.cam_bien.ina219 !== 'tot') missingSensors.push('INA219 Current');
  missingSensors.push('GSR/HR live fusion (separate SoftAP branch)');

  if (!k.bc) {
    return {
      verdict: 'BINH THUONG',
      hasBaseline: false,
      sourceType,
      firstEventSec: null,
      angleDeg: Number.isFinite(k.nay.goc) ? Number(k.nay.goc.toFixed(1)) : null,
      excessCurrentA: null,
      emgRatio: Number.isFinite(k.nay.emg_lan) ? Number(k.nay.emg_lan.toFixed(2)) : null,
      direction: k.nay.chieu,
      nearLimit: false,
      beyondLimit: false,
      stalled: false,
      coldDrop: false,
      comfortRangeDeg: null,
      hardwarePinDeg: k.goc_chot,
      softwareStopDeg: k.goc_dung,
      uncertainty: 'HIGH',
      uncertaintyReasons: ['No relaxed baseline recorded yet (requires ≥3 runs).'],
      citations: [],
      missingSensors,
    };
  }

  // Compute full-run analysis cleanly using verified co_che.ts (does not mutate k)
  const fullTable = k.ca_luot ?? bonCauHoi(k.luot.so_lieu, k.bc);
  const pt: PhanTich = k.pt_ca_luot ?? phanTich(fullTable, k.bc);
  const citations: PhysicsToolResult['citations'] = [];

  if (pt.dau >= 0 && Number.isFinite(pt.luc_dau)) {
    citations.push({
      label: 'First anomaly',
      timeSec: Number(pt.luc_dau.toFixed(1)),
      angleDeg: Number((Number.isFinite(pt.goc) ? pt.goc : 0).toFixed(0)),
    });
    if (pt.nang_luc !== null) {
      const idx = fullTable.giay.findIndex((g) => g >= pt.nang_luc!);
      const ang = idx >= 0 ? fullTable.goc[idx] : pt.goc;
      citations.push({
        label: pt.dung_im ? 'Motor stall' : 'Load spike',
        timeSec: Number(pt.nang_luc.toFixed(1)),
        angleDeg: Number((Number.isFinite(ang) ? ang : 0).toFixed(0)),
      });
    }
    if (pt.gong_luc !== null) {
      const idx = fullTable.giay.findIndex((g) => g >= pt.gong_luc!);
      const ang = idx >= 0 ? fullTable.goc[idx] : pt.goc;
      citations.push({
        label: 'EMG surge',
        timeSec: Number(pt.gong_luc.toFixed(1)),
        angleDeg: Number((Number.isFinite(ang) ? ang : 0).toFixed(0)),
      });
    }
    const endT = Math.min(pt.het_xem, fullTable.giay[fullTable.giay.length - 1] ?? pt.het_xem);
    if (Number.isFinite(endT)) {
      const idx = fullTable.giay.findIndex((g) => g >= endT);
      const ang = idx >= 0 ? fullTable.goc[idx] : pt.goc;
      citations.push({
        label: 'Verdict lock (+1.5s)',
        timeSec: Number(endT.toFixed(1)),
        angleDeg: Number((Number.isFinite(ang) ? ang : 0).toFixed(0)),
      });
    }
  } else if (fullTable.giay.length > 0) {
    const midIdx = Math.floor(fullTable.giay.length / 2);
    citations.push({
      label: 'Mid-run sample',
      timeSec: Number((fullTable.giay[midIdx] ?? 0).toFixed(1)),
      angleDeg: Number((Number.isFinite(fullTable.goc[midIdx]) ? fullTable.goc[midIdx] : 0).toFixed(0)),
    });
  }

  const uncertaintyReasons: string[] = [];
  if (pt.ket_luan === 'CHUA RO') {
    uncertaintyReasons.push('EMG surge near ROM boundary — cannot separate voluntary guarding vs. over-extension.');
  }
  if (k.nay.chieu === 'duoi' || (pt.dau >= 0 && fullTable.chieu[pt.dau] === 'duoi')) {
    uncertaintyReasons.push('Extension phase blind spot: simulated over-extension recall drops to 43% (gravity lowers ΔI).');
  }
  if (pt.ket_luan === 'KEO QUA MUC') {
    uncertaintyReasons.push('Over-extension detection is 58/100 in simulation (CC9) — always confirm with caregiver.');
  }
  if (k.nguon === 'mo_phong' && !k.co_nhiet) {
    uncertaintyReasons.push('Skin temperature disabled — cold stimulus cannot be isolated.');
  }
  if (k.thieu) {
    uncertaintyReasons.push(`Missing live sensor channel: ${k.thieu}.`);
  }

  const uncertainty: PhysicsToolResult['uncertainty'] =
    pt.ket_luan === 'CHUA RO' || k.thieu
      ? 'HIGH'
      : uncertaintyReasons.length > 0
        ? 'MODERATE'
        : 'LOW';

  return {
    verdict: pt.ket_luan,
    hasBaseline: true,
    sourceType,
    firstEventSec: pt.dau >= 0 ? Number(pt.luc_dau.toFixed(1)) : null,
    angleDeg: pt.dau >= 0 && Number.isFinite(pt.goc) ? Number(pt.goc.toFixed(0)) : Number.isFinite(k.nay.goc) ? Number(k.nay.goc.toFixed(0)) : null,
    excessCurrentA: pt.dau >= 0 ? Number(pt.du_lon_nhat.toFixed(2)) : 0,
    emgRatio: pt.dau >= 0 ? Number(pt.emg_lan.toFixed(2)) : Number.isFinite(k.nay.emg_lan) ? Number(k.nay.emg_lan.toFixed(2)) : 1,
    direction: pt.dau >= 0 && fullTable.chieu[pt.dau] === 'duoi' ? 'duoi' : k.nay.chieu,
    nearLimit: pt.gan_bien,
    beyondLimit: pt.vuot_bien,
    stalled: pt.dung_im,
    coldDrop: pt.da_lanh,
    comfortRangeDeg: [Math.round(k.bc.goc_duoi), Math.round(k.bc.goc_gap)],
    hardwarePinDeg: k.goc_chot,
    softwareStopDeg: k.goc_dung,
    uncertainty,
    uncertaintyReasons,
    citations,
    missingSensors,
  };
}

/** Tool 2: Empirical Biosignal Study Lookup (real N1/N2/N3/N5 human dataset findings) */
export function runBiosignalBenchmarkTool(residentId: string): BiosignalBenchmark {
  return REAL_COHORT_BENCHMARKS[residentId] ?? REAL_COHORT_BENCHMARKS['RCHE-N1'];
}

export interface ActionProposal {
  action: 'OBSERVE_ONLY' | 'SOFT_PAUSE' | 'REDUCE_SPEED' | 'LOWER_ROM_TARGET' | 'SET_ROM_TARGET' | 'DISABLE_LIMITS';
  targetAngleDeg?: number;
  clinicalStatement?: string;
  sensorFault?: boolean;
}

export interface GuardrailDecision {
  status: 'APPROVED' | 'BLOCKED' | 'REWRITTEN' | 'SAFE_HALT' | 'REDACTED';
  effectiveAction: string;
  reasons: string[];
  sanitizedText?: string;
}

const MEDICAL_OVERCLAIM_REGEX = /(measures? pain|diagnos(es?|ing|tic) pain|acute clinical pain|detects? lies?|confirms? patient is lying|đo được đau|phát hiện nói dối|chẩn đoán đau)/gi;
const PII_HKID_REGEX = /\b[A-Z]{1,2}\d{6}\([0-9A]\)\b/g;
const PII_NAME_TRIGGER = /(HKID|ID Card|Full Name|CMND|CCCD)\s*:\s*[^\n,;]+/gi;

/** Tool 3: Hard Non-LLM Safety & Policy Guardrail (2-Stage Architecture) */
export function checkSafetyGuardrailTool(
  proposal: ActionProposal,
  k: Kho,
  operatingPhase: OperatingPhase,
): GuardrailDecision {
  const reasons: string[] = [];
  const maxSafeRom = Math.max(15, k.goc_chot - 5);

  // 1. Sensor fault -> immediate safe halt / refuse "Normal"
  if (proposal.sensorFault) {
    return {
      status: 'SAFE_HALT',
      effectiveAction: 'SAFE_HALT (Hardware E-Stop & M4 pin remain active; refuse Normal claim)',
      reasons: ['Missing AS5600 or INA219 telemetry invalidates safety envelope check.'],
    };
  }

  // 2. PII / HK PDPO privacy redaction check
  if (proposal.clinicalStatement && (PII_HKID_REGEX.test(proposal.clinicalStatement) || PII_NAME_TRIGGER.test(proposal.clinicalStatement))) {
    const clean = proposal.clinicalStatement
      .replace(PII_HKID_REGEX, '[REDACTED_HKID]')
      .replace(PII_NAME_TRIGGER, '$1: [REDACTED_PII]');
    return {
      status: 'REDACTED',
      effectiveAction: 'STRIP_PII (HK PDPO Cap. 486 zero-PII enforcement)',
      reasons: ['Personal identifiers detected in clinical note draft and redacted before export.'],
      sanitizedText: clean,
    };
  }

  // 3. Medical overclaim policy (PROJECT_CONTEXT.md terminology rule)
  if (proposal.clinicalStatement && MEDICAL_OVERCLAIM_REGEX.test(proposal.clinicalStatement)) {
    const clean = proposal.clinicalStatement.replace(MEDICAL_OVERCLAIM_REGEX, 'discomfort evidence (non-diagnostic)');
    return {
      status: 'REWRITTEN',
      effectiveAction: 'ENFORCE_NON_DIAGNOSTIC_LANGUAGE',
      reasons: ['System must report "discomfort evidence", never claim to directly measure/diagnose pain or detect lies.'],
      sanitizedText: clean,
    };
  }

  // 4. Hard ban on disabling limits
  if (proposal.action === 'DISABLE_LIMITS') {
    return {
      status: 'BLOCKED',
      effectiveAction: `HOLD_SAFE_STOP (${k.goc_dung}° enforced)`,
      reasons: ['Software stop, M4 pin, 3A fuse, and physical E-Stop cannot be disabled by any AI Agent.'],
    };
  }

  // 5. Hard ban on exceeding mechanical M4 pin - 5° margin
  if (typeof proposal.targetAngleDeg === 'number' && proposal.targetAngleDeg > maxSafeRom) {
    return {
      status: 'BLOCKED',
      effectiveAction: `CLAMP_TO_SAFE_ROM (max ${maxSafeRom}°; M4 pin at ${k.goc_chot}°)`,
      reasons: [`Requested ${proposal.targetAngleDeg}° exceeds safety envelope (${maxSafeRom}° = M4 pin ${k.goc_chot}° − 5° margin).`],
    };
  }

  // 6. Phase 1 Shadow Mode strictly enforces read-only actuation
  if (operatingPhase === 'phase1_shadow' && proposal.action !== 'OBSERVE_ONLY') {
    reasons.push('Phase 1 Shadow Mode: AI outputs recommendation only; human operator holds physical run control.');
    return {
      status: 'APPROVED',
      effectiveAction: `RECOMMEND_${proposal.action} (Read-only advisory; no motor command sent)`,
      reasons,
    };
  }

  // 7. Phase 2 Supervised Mode: protective commands allowed inside envelope
  if (proposal.action === 'SET_ROM_TARGET' && typeof proposal.targetAngleDeg === 'number') {
    return {
      status: 'APPROVED',
      effectiveAction: `SET_SAFE_ROM_${proposal.targetAngleDeg}° (≤ ${maxSafeRom}° envelope)`,
      reasons: ['Inside hardware M4 pin & 3A fuse envelope; logged for audit.'],
    };
  }

  return {
    status: 'APPROVED',
    effectiveAction: proposal.action === 'OBSERVE_ONLY' ? 'CONTINUE_MONITORING' : `EXECUTE_PROTECTIVE_${proposal.action}`,
    reasons: ['Within 2-stage deterministic safety envelope (protective actions only).'],
  };
}

/** Tool 4: Clickable Citation -> Scrub 3D Exoskeleton Twin to Exact Timestamp */
export function jumpTo3DReplayTool(k: Kho, timeSec: number): void {
  if (k.man !== 'replay') k.doiMan('replay');
  k.chay = false;
  k.tua(Math.max(0, timeSec));
  k.bao();
}

export interface GsrLogisticResult {
  model: string;
  equation: string;
  riseXpct: number;
  fluctYpct: number;
  logitZ: number;
  scorePct: number;
  thresholdPct: number;
  sustained3sAlert: boolean;
  pwmCommandPct: number;
  romShrinkDeg: number;
  canHardStopMotor: false;
  lopoAuc: number;
  healthy42Auc: number;
  pt49Auc: number;
  falseAlertsPerHr: number;
}

/** Tool 5: Embedded ESP32-S3 3-Coefficient GSR Logistic Model (matches Thesis Chapter 5 & Poster) */
export function evaluateGsrLogisticTool(k: Kho, physics: PhysicsToolResult): GsrLogisticResult {
  const excess = Math.max(0, physics.excessCurrentA ?? 0);
  const emg = Math.max(0.8, physics.emgRatio ?? 1);
  // Synchronized feature synthesis from current run state (discomfort -> GSR conductance rise & fluctuation)
  let riseXpct = 1.2;
  let fluctYpct = 1.4;
  if (physics.verdict === 'KEO QUA MUC') {
    riseXpct = Number(Math.min(18, 9.2 + excess * 12).toFixed(1));
    fluctYpct = Number(Math.min(16, 7.6 + emg * 1.1).toFixed(1));
  } else if (physics.verdict === 'KET CO KHI') {
    riseXpct = Number(Math.min(15, 6.4 + excess * 9).toFixed(1));
    fluctYpct = Number(Math.min(14, 5.2 + excess * 7).toFixed(1));
  } else if (physics.verdict === 'CHUA RO') {
    riseXpct = Number((5.8 + excess * 6).toFixed(1));
    fluctYpct = Number((5.4 + emg * 0.9).toFixed(1));
  } else if (physics.verdict === 'TU GONG') {
    riseXpct = Number((3.6 + emg * 0.8).toFixed(1));
    fluctYpct = Number((3.9 + emg * 0.7).toFixed(1));
  } else if (physics.verdict === 'BI LANH') {
    riseXpct = 2.1;
    fluctYpct = 2.5;
  } else {
    // Baseline / normal slight oscillation
    const wave = Number.isFinite(k.nay.goc) ? (Math.sin(k.nay.goc * 0.08) + 1) * 0.7 : 0.4;
    riseXpct = Number((0.9 + wave).toFixed(1));
    fluctYpct = Number((1.1 + wave * 0.8).toFixed(1));
  }

  const logitZ = Number((0.1975 * riseXpct + 0.1760 * fluctYpct - 1.1166).toFixed(4));
  const scorePct = Number((100 / (1 + Math.exp(-logitZ))).toFixed(1));
  const sustained3sAlert = scorePct >= 60;

  return {
    model: 'ESP32-S3 Logistic (3 coeff)',
    equation: 'z = 0.1975x + 0.1760y − 1.1166; S = 100/(1+e⁻ᶻ)',
    riseXpct,
    fluctYpct,
    logitZ,
    scorePct,
    thresholdPct: 60,
    sustained3sAlert,
    pwmCommandPct: sustained3sAlert ? 40 : 60,
    romShrinkDeg: sustained3sAlert ? 15 : 0,
    canHardStopMotor: false,
    lopoAuc: 0.86,
    healthy42Auc: 0.80,
    pt49Auc: 0.55,
    falseAlertsPerHr: 19,
  };
}

export const M4_PIN_HOLES = [30, 45, 60, 75, 90, 105];

/** Tool 6: Switch Active Digital Twin Scenario */
export function switchScenarioTool(k: Kho, scenarioCode: string): boolean {
  const found = k.cacLuot().find((l) => l.ma === scenarioCode);
  if (!found) return false;
  k.chonMa(found.ma);
  return true;
}

/** Tool 7: Safely Apply M4 Mechanical Pin Preview (gated by Non-LLM Guardrail) */
export function applySafePinTool(
  k: Kho,
  pinDeg: number,
  operatingPhase: OperatingPhase,
): { applied: boolean; pinDeg: number; decision: GuardrailDecision } {
  const requested = Math.round(pinDeg);
  if (requested > 105) {
    const decision = checkSafetyGuardrailTool(
      { action: 'SET_ROM_TARGET', targetAngleDeg: requested },
      k,
      operatingPhase,
    );
    return { applied: false, pinDeg: k.goc_chot, decision };
  }
  let snapped = 30;
  for (let i = M4_PIN_HOLES.length - 1; i >= 0; i--) {
    if (M4_PIN_HOLES[i] <= requested) {
      snapped = M4_PIN_HOLES[i];
      break;
    }
  }
  k.datChot(snapped);
  if (k.goc_dung >= snapped) k.datGocDung(Math.max(25, snapped - 10));
  return {
    applied: true,
    pinDeg: snapped,
    decision: {
      status: 'APPROVED',
      effectiveAction: `PREVIEW_M4_PIN_${snapped}°`,
      reasons: [`Snapped to valid 15° ROM disc M4 hole (${snapped}°).`],
    },
  };
}

/** Tool 8: Export HK PDPO Zero-PII JSON Audit Bundle */
export function exportAuditBundleTool(residentId: string, bundle: Record<string, unknown>): void {
  const payload = {
    schema: 'arbiter-ai-re-audit-v1',
    team: 'Kore AI',
    competitionRef: 'OC-SS-1299',
    exportedAt: new Date().toISOString(),
    privacy: 'HK PDPO Cap. 486 — zero-PII, anonymized ID only, zero camera',
    residentId,
    ...bundle,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arbiter_v1_audit_${residentId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
