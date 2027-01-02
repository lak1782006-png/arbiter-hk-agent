// TOOLS.TS — Deterministic Neuro-Symbolic Tool Wrappers + Hard Non-LLM Safety Guardrail.
// Reads verified outputs from src/luat/co_che.ts and authoritative src/luat/hoc_may.ts (mo_hinh.json parity).

import { bonCauHoi, type TinhHuong } from '../luat/co_che.ts';
import { phanTich, type PhanTich } from '../luat/giai_thich.ts';
import {
  A as GSR_A,
  B as GSR_B,
  BOT_MOI,
  BOT_NHIEU,
  C as GSR_C,
  GIAY_BAO,
  GIAY_GONG_GIU,
  GIAY_HET,
  MOC,
  MUC_CHAM,
} from '../luat/hoc_may.ts';
import type { Kho } from '../nguon/kho.ts';
import { getDisplayHardLimitDeg, getDisplaySoftStopDeg, isGsrReady, isRecordingActive, readLimits } from './adapter.ts';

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
  travelMeasured: boolean;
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
    note: 'Low EMG sensitivity under fixed 2× threshold (19%); needs personalized calibration.',
  },
};

/** Tool 1: Deterministic Physics 4-Quadrant Verifier wrapping src/luat/co_che.ts */
export function runPhysics4QuadrantTool(k: Kho): PhysicsToolResult {
  const sourceType: PhysicsToolResult['sourceType'] =
    k.nguon === 'mo_phong' ? 'SIMULATION' : k.nguon === 'truc_tiep' ? 'REAL_HARDWARE' : 'CSV_REPLAY';
  const limits = readLimits(k);
  const hardwarePinDeg = getDisplayHardLimitDeg(k);
  const softwareStopDeg = getDisplaySoftStopDeg(k);

  const missingSensors: string[] = [];
  if (k.nguon !== 'mo_phong' || !k.co_nhiet) missingSensors.push('Skin Temp (not installed)');
  if (k.nguon === 'truc_tiep' && k.cam_bien.as5600 !== 'tot') missingSensors.push('AS5600 Angle');
  if (k.nguon === 'truc_tiep' && k.cam_bien.ina219 !== 'tot') missingSensors.push('INA219 Current');
  if (!isGsrReady(k)) missingSensors.push('GSR 20 s buffer warming up');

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
      hardwarePinDeg,
      softwareStopDeg,
      travelMeasured: limits.measured,
      uncertainty: 'HIGH',
      uncertaintyReasons: ['No relaxed baseline recorded yet (requires ≥3 runs).'],
      citations: [],
      missingSensors,
    };
  }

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
        label: 'Verdict lock (+1.5 s)',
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
    uncertaintyReasons.push('Extension phase blind spot: gravity lowers ΔI — confirm with caregiver.');
  }
  if (k.sl.cuoi?.kho_chiu) {
    uncertaintyReasons.push(`Edge GSR model active (≥${Math.round(MOC * 100)}% for ${GIAY_BAO} s) — confirm via Voice Triage.`);
  }
  if (k.sl.tt.ly_do === 4) {
    uncertaintyReasons.push(`Hand-crafted EMG guarding rule triggered (≥${GIAY_GONG_GIU} s sustained tension).`);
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
      : uncertaintyReasons.length > 0 || k.sl.cuoi?.kho_chiu || k.sl.tt.ly_do === 4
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
    hardwarePinDeg,
    softwareStopDeg,
    travelMeasured: limits.measured,
    uncertainty,
    uncertaintyReasons,
    citations,
    missingSensors,
  };
}

/** Tool 2: Empirical Biosignal Study Lookup */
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

const MEDICAL_OVERCLAIM_REGEX =
  /(measures?\s+pain|diagnos(es?|ing|tic)\s+pain|acute\s+clinical\s+pain|detects?\s+lies?|confirms?\s+patient\s+is\s+lying|patient\s+is\s+lying|đo\s+được\s+đau|phát\s+hiện\s+nói\s+dối|chẩn\s+đoán\s+đau|直接量度痛楚|診斷痛楚|測謊)/gi;
const PII_HKID_REGEX = /\b[A-Z]{1,2}\d{6}\([0-9A]\)\b/g;
const PII_NAME_TRIGGER = /(HKID|ID Card|Full Name|CMND|CCCD)\s*:\s*[^\n,;]+/gi;

/** Tool 3: Hard Non-LLM Safety & Policy Guardrail (2-Stage Architecture) */
export function checkSafetyGuardrailTool(
  proposal: ActionProposal,
  k: Kho,
  operatingPhase: OperatingPhase,
): GuardrailDecision {
  const hardLimit = getDisplayHardLimitDeg(k);
  const softStop = getDisplaySoftStopDeg(k);
  const maxSafeRom = Math.max(15, hardLimit - 5);

  if (proposal.sensorFault) {
    return {
      status: 'SAFE_HALT',
      effectiveAction: 'SAFE_HALT (Hardware E-Stop & mechanical limit remain active; refuse Normal claim)',
      reasons: ['Missing AS5600 or INA219 telemetry invalidates safety envelope check.'],
    };
  }

  if (proposal.clinicalStatement) {
    PII_HKID_REGEX.lastIndex = 0;
    PII_NAME_TRIGGER.lastIndex = 0;
    if (PII_HKID_REGEX.test(proposal.clinicalStatement) || PII_NAME_TRIGGER.test(proposal.clinicalStatement)) {
      PII_HKID_REGEX.lastIndex = 0;
      PII_NAME_TRIGGER.lastIndex = 0;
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
    MEDICAL_OVERCLAIM_REGEX.lastIndex = 0;
    if (MEDICAL_OVERCLAIM_REGEX.test(proposal.clinicalStatement)) {
      MEDICAL_OVERCLAIM_REGEX.lastIndex = 0;
      const clean = proposal.clinicalStatement.replace(MEDICAL_OVERCLAIM_REGEX, 'discomfort evidence (non-diagnostic)');
      return {
        status: 'REWRITTEN',
        effectiveAction: 'ENFORCE_NON_DIAGNOSTIC_LANGUAGE',
        reasons: ['System reports "discomfort evidence in healthy subjects", never pain diagnosis or lie detection.'],
        sanitizedText: clean,
      };
    }
  }

  if (proposal.action === 'DISABLE_LIMITS') {
    return {
      status: 'BLOCKED',
      effectiveAction: `HOLD_SAFE_STOP (ROM cap ${softStop}° enforced)`,
      reasons: ['Software stop, travel limit, 3 A fuse, and physical E-Stop cannot be disabled by any AI Agent.'],
    };
  }

  if (typeof proposal.targetAngleDeg === 'number' && proposal.targetAngleDeg > maxSafeRom) {
    return {
      status: 'BLOCKED',
      effectiveAction: `CLAMP_TO_SAFE_ROM (max ${maxSafeRom}°; travel limit ${hardLimit}°)`,
      reasons: [`Requested ${proposal.targetAngleDeg}° exceeds safety envelope (${maxSafeRom}° = limit ${hardLimit}° − 5° margin).`],
    };
  }

  if (operatingPhase === 'phase1_shadow' && proposal.action !== 'OBSERVE_ONLY') {
    return {
      status: 'APPROVED',
      effectiveAction: `RECOMMEND_${proposal.action} (Read-only advisory; no serial command sent)`,
      reasons: ['Phase 1 Shadow Mode: AI outputs recommendation only; human operator holds physical run control.'],
    };
  }

  if (proposal.action === 'SET_ROM_TARGET' && typeof proposal.targetAngleDeg === 'number') {
    return {
      status: 'APPROVED',
      effectiveAction: `SET_SAFE_ROM_${proposal.targetAngleDeg}° (≤ ${maxSafeRom}° envelope)`,
      reasons: ['Inside hardware limit & 3 A fuse envelope; logged for audit.'],
    };
  }

  return {
    status: 'APPROVED',
    effectiveAction: proposal.action === 'OBSERVE_ONLY' ? 'CONTINUE_MONITORING' : `EXECUTE_PROTECTIVE_${proposal.action}`,
    reasons: ['Within 2-stage deterministic safety envelope (protective actions only).'],
  };
}

/** Tool 4: Clickable Citation -> Scrub 3D Exoskeleton Twin to Exact Timestamp (blocked during active Record) */
export function jumpTo3DReplayTool(k: Kho, timeSec: number): boolean {
  if (isRecordingActive(k) || k.phien_cu) return false;
  if (k.man !== 'replay') k.doiMan('replay');
  k.chay = false;
  k.tua(Math.max(0, timeSec));
  k.bao();
  return true;
}

export interface GsrLogisticResult {
  model: string;
  equation: string;
  ready: boolean;
  riseXpct: number;
  fluctYpct: number;
  logitZ: number;
  scorePct: number;
  thresholdPct: number;
  sustainSec: number;
  clearSec: number;
  sustained3sAlert: boolean;
  emgGuardingRuleActive: boolean;
  pwmCommandPct: number;
  romShrinkDeg: number;
  romShrinkMaxDeg: number;
  canHardStopMotor: false;
  lopoAuc: number;
  healthy42Auc: number;
  pt49Auc: number;
  sourceCitation: string;
}

/** Tool 5: Authoritative ESP32-S3 3-Coefficient GSR Logistic Model (reads k.sl.cuoi directly — zero mismatch!) */
export function evaluateGsrLogisticTool(k: Kho): GsrLogisticResult {
  const s = k.sl.cuoi;
  const ready = isGsrReady(k);
  const riseXpct = ready ? Number(s!.tang.toFixed(2)) : 0;
  const fluctYpct = ready ? Number(s!.dao.toFixed(2)) : 0;
  const logitZ = Number((GSR_A * riseXpct + GSR_B * fluctYpct + GSR_C).toFixed(4));
  const scorePct = ready ? Number((s!.xs * 100).toFixed(1)) : 0;
  const sustained3sAlert = ready ? Boolean(s!.kho_chiu) : false;
  const emgGuardingRuleActive = k.sl.tt.ly_do === 4;

  return {
    model: 'ESP32-S3 Logistic (mo_hinh.json)',
    equation: `z = ${GSR_A.toFixed(6)}x + ${GSR_B.toFixed(6)}y ${GSR_C.toFixed(6)}; p = 1/(1+e⁻ᶻ)`,
    ready,
    riseXpct,
    fluctYpct,
    logitZ,
    scorePct,
    thresholdPct: Math.round(MOC * 100),
    sustainSec: GIAY_BAO,
    clearSec: GIAY_HET,
    sustained3sAlert,
    emgGuardingRuleActive,
    pwmCommandPct: k.sl.tt.muc_dung,
    romShrinkDeg: k.sl.tt.bot,
    romShrinkMaxDeg: BOT_NHIEU,
    canHardStopMotor: false,
    lopoAuc: 0.86,
    healthy42Auc: 0.80,
    pt49Auc: 0.55,
    sourceCitation: 'PainMonit (10 stitched 7-phase records) — Gouverneur et al., Scientific Data 11, 1051 (2024)',
  };
}

export const M4_PIN_HOLES = [30, 45, 60, 75, 90, 105];

/** Tool 6: Switch Active Digital Twin Scenario (blocked during Record) */
export function switchScenarioTool(k: Kho, scenarioCode: string): boolean {
  if (isRecordingActive(k)) return false;
  const found = k.cacLuot().find((l) => l.ma === scenarioCode);
  if (!found) return false;
  k.chonMa(found.ma);
  return true;
}

/** Tool 7: Agent-local M4 Pin Recommendation Preview (NEVER writes Web Serial datTam!) */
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
    return { applied: false, pinDeg: getDisplayHardLimitDeg(k), decision };
  }
  let snapped = 30;
  for (let i = M4_PIN_HOLES.length - 1; i >= 0; i--) {
    if (M4_PIN_HOLES[i] <= requested) {
      snapped = M4_PIN_HOLES[i];
      break;
    }
  }
  return {
    applied: true,
    pinDeg: snapped,
    decision: {
      status: 'APPROVED',
      effectiveAction: `PREVIEW_ONLY_M4_PIN_${snapped}° (no serial command sent)`,
      reasons: [`Snapped to 15° ROM disc hole (${snapped}°). Physical pin must be set by operator.`],
    },
  };
}

/** Tool 8: Export HK PDPO Zero-PII JSON Audit Bundle */
export function exportAuditBundleTool(residentId: string, bundle: Record<string, unknown>): void {
  const payload = {
    schema: 'arbiter-ai-re-audit-v3',
    team: 'Kore AI',
    competitionRef: 'OC-SS-1299',
    exportedAt: new Date().toISOString(),
    privacy: 'HK PDPO Cap. 486 — zero-PII, anonymized ID only, zero camera',
    mlTrimRule: `BOT_MOI=${BOT_MOI}°/end, BOT_NHIEU=${BOT_NHIEU}°/end, MUC_CHAM=${MUC_CHAM}%`,
    residentId,
    ...bundle,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arbiter_v3_audit_${residentId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
