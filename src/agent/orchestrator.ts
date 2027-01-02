// ORCHESTRATOR.TS — 4-Agent Neuro-Symbolic Clinical Supervisor Pipeline.
// Supports optional live Gemini Function-Calling endpoint (/api/agent) with deterministic local fallback so Ver 0 runs anywhere with 0 API key.

import type { Kho } from '../nguon/kho.ts';
import { STATE_LABELS, type Lang } from './i18n.ts';
import { computeRecommendedPin, type ResidentProfile } from './memory.ts';
import {
  applySafePinTool,
  checkSafetyGuardrailTool,
  evaluateGsrLogisticTool,
  runBiosignalBenchmarkTool,
  runPhysics4QuadrantTool,
  switchScenarioTool,
  type BiosignalBenchmark,
  type GsrLogisticResult,
  type GuardrailDecision,
  type OperatingPhase,
  type PhysicsToolResult,
} from './tools.ts';

export interface TriageInput {
  strapPinching: 'yes' | 'no' | 'unsure';
  voluntaryTension: 'yes' | 'no' | 'unsure';
  nrs: number; // 0-9 matching Arbiter UI
}

export interface AgentStepTrace {
  agentId: 'verifier' | 'triage' | 'planner' | 'scribe';
  title: string;
  status: 'ok' | 'warn' | 'action';
  summary: string;
  toolName: string;
  toolSummary: string;
  durationMs: number;
}

export interface SoapNote {
  subjectiveEn: string;
  subjectiveZh: string;
  objectiveEn: string;
  objectiveZh: string;
  assessmentEn: string;
  assessmentZh: string;
  planEn: string;
  planZh: string;
  citations: { label: string; timeSec: number; angleDeg: number }[];
  markdown: string;
}

export interface OrchestratorReport {
  engineMode: 'DETERMINISTIC_LOCAL' | 'LIVE_CLOUD_API';
  generatedAt: string;
  physics: PhysicsToolResult;
  gsr: GsrLogisticResult;
  benchmark: BiosignalBenchmark;
  guardrail: GuardrailDecision;
  recommendedPinDeg: number;
  recommendedPinReason: string;
  needsHumanTriage: boolean;
  mergedAssessment: string;
  steps: AgentStepTrace[];
  soap: SoapNote;
}

export type ProviderMode = 'auto' | 'scnet' | 'gemini' | 'openai' | 'local';

export interface ProviderConfig {
  mode: ProviderMode;
  runtimeApiKey?: string;
  runtimeKeys?: {
    scnet?: string;
    gemini?: string;
    openai?: string;
  };
  runtimeBaseUrl?: string;
  runtimeModel?: string;
}

export interface AgentHealthInfo {
  status: string;
  version: string;
  ref?: string;
  team?: string;
  harness?: {
    name: string;
    version: string;
    protocol: string;
    failoverOrder?: string[];
  };
  providers: {
    scnet: boolean;
    gemini: boolean;
    openai?: boolean;
    localFallback: boolean;
  };
  defaultGeminiModel?: string;
  defaultOpenAiModel?: string;
  mcpToolCount?: number;
}

export interface FailoverEntry {
  provider: string;
  status: 'ok' | 'skipped' | 'failed';
  latencyMs: number;
  reason: string;
}

export interface HarnessTrace {
  name: string;
  version: string;
  protocol: string;
  stateTrace: string[];
  failoverTrail: FailoverEntry[];
}

export interface AgentToolTraceItem {
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
  durationMs: number;
  status: 'ok' | 'warn';
}

export interface TwinAction {
  type: 'scrub_3d_replay' | 'switch_scenario' | 'preview_m4_pin' | 'open_tab';
  timeSec?: number;
  scenarioCode?: string;
  pinDeg?: number;
  tab?: 'copilot' | 'clinical' | 'safety';
  label?: string;
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  engineUsed?: string;
  model?: string;
  fallbackReason?: string;
  latencyMs?: number;
  harness?: HarnessTrace;
  toolTrace?: AgentToolTraceItem[];
  twinActions?: TwinAction[];
  guardrailEvents?: GuardrailDecision[];
}

function resolveMergedAssessment(
  physics: PhysicsToolResult,
  triage: TriageInput | null,
  lang: Lang,
): string {
  const baseLabel = STATE_LABELS[lang][physics.verdict];
  if (!triage) {
    if (physics.verdict === 'CHUA RO') {
      return lang === 'zh'
        ? `物理結果未能確定（${baseLabel}），建議照顧者完成快速問診以區分主動用力與過度拉伸。`
        : lang === 'vi'
          ? `Kết quả chưa rõ (${baseLabel}). Hãy trả lời 3 câu hỏi nhanh bên dưới để chốt nguyên nhân.`
          : `Ambiguous sensor event (${baseLabel}). Complete the 3-question caregiver triage to separate voluntary guarding from discomfort.`;
    }
    return lang === 'zh'
      ? `確定性物理驗證結論：${baseLabel}（不等同醫學診斷痛楚）。`
      : lang === 'vi'
        ? `Bằng chứng vật lý đã xác thực: ${baseLabel} (không phải chẩn đoán đau y khoa).`
        : `Verified physics evidence: ${baseLabel} (non-diagnostic discomfort evidence only).`;
  }

  if (triage.strapPinching === 'yes') {
    return lang === 'zh'
      ? `融合判斷：綁帶壓迫皮膚（NRS ${triage.nrs}/9）。建議先暫停並重新調整魔術貼綁帶。`
      : lang === 'vi'
        ? `Kết luận gộp: Dây đai đang cấn da (NRS ${triage.nrs}/9). Tạm dừng và chỉnh lại dây Velcro trước khi tiếp tục.`
        : `Fused finding: Strap pinching/friction reported (NRS ${triage.nrs}/9). Pause and readjust Velcro cuffs before resuming.`;
  }
  // Safety precedence: mechanical stall or over-extension ALWAYS outranks reassuring low-NRS effort.
  if (physics.verdict === 'KET CO KHI') {
    return lang === 'zh'
      ? `安全優先：偵測到機械卡阻（NRS ${triage.nrs}/9）。即使目前不適感不高，仍請先檢查機構與限位再繼續。`
      : lang === 'vi'
        ? `Ưu tiên an toàn: Phát hiện kẹt cơ khí (NRS ${triage.nrs}/9). Dù chưa thấy khó chịu nhiều, vẫn cần kiểm tra khung và giới hạn trước khi chạy tiếp.`
        : `Safety first: Mechanical stall detected (NRS ${triage.nrs}/9). Even with low reported discomfort, inspect the frame and limits before resuming.`;
  }
  if (physics.verdict === 'KEO QUA MUC') {
    return lang === 'zh'
      ? `安全優先：偵測到過度拉伸（NRS ${triage.nrs}/9）。即使目前不適感較低，仍建議檢查 ROM 上限與限位銷。`
      : lang === 'vi'
        ? `Ưu tiên an toàn: Đã vượt tầm kéo an toàn (NRS ${triage.nrs}/9). Dù chưa khó chịu nhiều, vẫn nên kiểm tra giới hạn ROM và chốt M4.`
        : `Safety first: Over-extension detected (NRS ${triage.nrs}/9). Even with low reported discomfort, review the ROM limit and M4 pin before resuming.`;
  }
  if (triage.voluntaryTension === 'yes' && triage.nrs <= 3) {
    return lang === 'zh'
      ? `融合判斷：屬安全主動發力（${baseLabel} + 照顧者確認主動用力，NRS ${triage.nrs}/9）。可繼續觀察。`
      : lang === 'vi'
        ? `Kết luận gộp: Chủ động gồng hợp tác an toàn (NRS ${triage.nrs}/9). Tiếp tục theo dõi.`
        : `Fused finding: Safe voluntary effort (${baseLabel} + caregiver confirmed tension, NRS ${triage.nrs}/9). Safe to monitor.`;
  }
  if (triage.nrs >= 4) {
    return lang === 'zh'
      ? `融合判斷：存在明顯不適跡象（NRS ${triage.nrs}/9），建議減慢速度、暫停或下調機械限位銷。`
      : lang === 'vi'
        ? `Kết luận gộp: Có bằng chứng khó chịu rõ (NRS ${triage.nrs}/9). Khuyến nghị giảm tốc, dừng mềm hoặc hạ chốt M4.`
        : `Fused finding: Elevated discomfort evidence (NRS ${triage.nrs}/9). Recommend soft pause and lowering mechanical M4 pin limit.`;
  }
  return lang === 'zh'
    ? `融合判斷：未見明顯不適跡象（NRS ${triage.nrs}/9），維持監察。`
    : lang === 'vi'
      ? `Kết luận gộp: Chưa thấy bằng chứng khó chịu đáng ngại (NRS ${triage.nrs}/9). Tiếp tục giám sát.`
      : `Fused finding: Low discomfort evidence (NRS ${triage.nrs}/9). Continue monitoring within safety envelope.`;
}

export function runMultiAgentPipeline(
  k: Kho,
  resident: ResidentProfile,
  operatingPhase: OperatingPhase,
  triage: TriageInput | null,
  lang: Lang,
): OrchestratorReport {
  const t0 = performance.now();

  // Agent 1 — Physics & Biosignal Verifier (+ Embedded ESP32-S3 GSR Logistic Model)
  const physics = runPhysics4QuadrantTool(k);
  const gsr = evaluateGsrLogisticTool(k);
  const benchmark = runBiosignalBenchmarkTool(resident.id);
  const d1 = Math.max(1, Math.round(performance.now() - t0));

  const step1Summary = physics.hasBaseline
    ? `Verdict: ${physics.verdict} · ΔI=${physics.excessCurrentA ?? 0}A · EMG=${physics.emgRatio ?? 1}× · GSR=${gsr.ready ? `${gsr.scorePct.toFixed(1)}%` : 'warming'} (PWM ${gsr.pwmCommandPct}%)`
    : 'Baseline missing — refused to assert Normal state.';

  // Agent 2 — Ambiguity Resolver & Caregiver Copilot
  const needsHumanTriage =
    physics.verdict === 'CHUA RO' ||
    physics.verdict === 'KEO QUA MUC' ||
    gsr.sustained3sAlert ||
    gsr.emgGuardingRuleActive ||
    physics.uncertainty !== 'LOW';
  const mergedAssessment = resolveMergedAssessment(physics, triage, lang);

  // Agent 3 — Longitudinal Memory & Rehab Planner (with Hard Safety Guardrail)
  const simSessions = [
    ...resident.sessions,
    ...(physics.hasBaseline && physics.angleDeg !== null
      ? [{
          id: 'cur',
          date: new Date().toISOString().slice(0, 10),
          runLabel: k.luot.ten,
          verdict: physics.verdict,
          peakAngleDeg: physics.angleDeg,
          maxExcessA: physics.excessCurrentA ?? 0,
          emgRatio: physics.emgRatio ?? 1,
          pinUsedDeg: physics.hardwarePinDeg,
          nrsReported: triage?.nrs ?? null,
          caregiverNote: '',
        }]
      : []),
  ];
  const pinRec = computeRecommendedPin(simSessions, resident.recommendedPinDeg);
  const shouldProtect =
    physics.verdict === 'KEO QUA MUC' ||
    physics.verdict === 'KET CO KHI' ||
    physics.verdict === 'CHUA RO' ||
    (triage !== null && triage.nrs >= 4);

  const proposedAction = shouldProtect
    ? (physics.verdict === 'KET CO KHI' ? 'SOFT_PAUSE' : 'LOWER_ROM_TARGET')
    : 'OBSERVE_ONLY';

  const guardrail = checkSafetyGuardrailTool(
    {
      action: proposedAction,
      targetAngleDeg: proposedAction === 'LOWER_ROM_TARGET' ? Math.max(30, pinRec.pinDeg - 5) : undefined,
      sensorFault: Boolean(k.thieu),
    },
    k,
    operatingPhase,
  );

  // Agent 4 — Clinical SOAP Scribe (EN + Traditional Chinese, zero-PII, clickable citations)
  const stateEn = STATE_LABELS.en[physics.verdict];
  const stateZh = STATE_LABELS.zh[physics.verdict];
  const rangeStr = physics.comfortRangeDeg ? `${physics.comfortRangeDeg[0]}°–${physics.comfortRangeDeg[1]}°` : 'uncalibrated';
  const firstEvt = physics.firstEventSec !== null ? `${physics.firstEventSec}s (${physics.angleDeg ?? '--'}°)` : 'none';

  const subjectiveEn = triage
    ? `Caregiver triage completed (anonymized ${resident.id}). Strap pinching: ${triage.strapPinching}. Voluntary tension: ${triage.voluntaryTension}. Reported discomfort: NRS ${triage.nrs}/9.`
    : `No caregiver triage submitted yet. Pending verbal/non-verbal discomfort check (NRS 0–9) for ${resident.id}.`;
  const subjectiveZh = triage
    ? `照顧者已完成問診（匿名編號 ${resident.id}）：綁帶壓迫=${triage.strapPinching}，主動發力=${triage.voluntaryTension}，不適評分 NRS ${triage.nrs}/9。`
    : `尚未提交照顧者問診，待為 ${resident.id} 確認不適評分（NRS 0–9）。`;

  const objectiveEn = `[${physics.sourceType}] Deterministic co_che.ts verdict: ${stateEn}. First event: ${firstEvt}. Max ΔI: ${physics.excessCurrentA ?? 0} A. Peak EMG ratio: ${physics.emgRatio ?? 1}× baseline. ESP32-S3 GSR logistic: ${gsr.ready ? `${gsr.scorePct.toFixed(1)}%` : 'warming'} (threshold 60%/3s → PWM ${gsr.pwmCommandPct}%, ROM −${gsr.romShrinkDeg}°/end; max −20°/end; LOPO AUC ${gsr.lopoAuc.toFixed(2)} on 10 stitched 7-phase records / ${gsr.healthy42Auc.toFixed(2)} healthy / ${gsr.pt49Auc.toFixed(2)} chronic pain). Comfort arc: ${rangeStr}. Travel limit: ${physics.hardwarePinDeg}°, SW stop: ${physics.softwareStopDeg}°. Ref: Gouverneur et al., Scientific Data 11, 1051 (2024).`;
  const objectiveZh = `[${physics.sourceType}] 物理核心驗證結果：${stateZh}。首個異常：${firstEvt}。最大額外電流：${physics.excessCurrentA ?? 0} A。EMG 峰值：基線 ${physics.emgRatio ?? 1} 倍。ESP32-S3 GSR 模型：${gsr.ready ? `${gsr.scorePct.toFixed(1)}%` : '採集中'}（門檻 60%/3s → PWM ${gsr.pwmCommandPct}%，每端收窄 −${gsr.romShrinkDeg}°）。舒適角度範圍：${rangeStr}。限位：${physics.hardwarePinDeg}°，軟限位：${physics.softwareStopDeg}°。`;

  const assessmentEn = `Non-diagnostic discomfort evidence: ${stateEn}. Epistemic uncertainty: ${physics.uncertainty}. ${physics.uncertaintyReasons[0] ?? 'All primary signals inside verified bounds.'}`;
  const assessmentZh = `非診斷性不適跡象：${stateZh}。認知不確定性：${physics.uncertainty}。${physics.uncertaintyReasons.length > 0 ? '建議結合照顧者觀察覆核。' : '主要感測訊號處於已驗證範圍。'}`;

  const planEn = `Guardrail [${guardrail.status}]: ${guardrail.effectiveAction}. Recommended next-session stainless M4 pin hole: ${pinRec.pinDeg}° (${pinRec.reason}). Zero-camera HK PDPO compliant.`;
  const planZh = `安全護欄 [${guardrail.status}]：${guardrail.effectiveAction}。建議下節訓練將 M4 限位銷調整至 ${pinRec.pinDeg}° 孔位。全程無鏡頭，符合香港 PDPO 私隱規定。`;

  const markdown = [
    `# ARBITER (AI-RE) Physiotherapy SOAP Note`,
    `- **Team / Ref:** Kore AI · OC-SS-1299`,
    `- **Resident ID (Anonymized):** ${resident.id}`,
    `- **Operating Mode:** ${operatingPhase === 'phase1_shadow' ? 'Phase 1 · Shadow Mode (Read-only)' : 'Phase 2 · Supervised Closed-Loop Vision'}`,
    `- **Source:** ${physics.sourceType} | **Run:** ${k.luot.ten}`,
    ``,
    `## S · Subjective`,
    `${subjectiveEn}`,
    ``,
    `## O · Objective (Verified Tool Output)`,
    `${objectiveEn}`,
    ...physics.citations.map((c) => `- Citation: \`t=${c.timeSec}s · ${c.angleDeg}°\` — ${c.label}`),
    ``,
    `## A · Assessment`,
    `${assessmentEn}`,
    ``,
    `## P · Plan & Safety Envelope`,
    `${planEn}`,
    ``,
    `> **Disclaimer:** Decision-support evidence only. System does NOT diagnose or measure pain directly.`,
  ].join('\n');

  const steps: AgentStepTrace[] = [
    {
      agentId: 'verifier',
      title: '1. Physics & Biosignal Verifier',
      status: physics.uncertainty === 'HIGH' ? 'warn' : physics.verdict === 'BINH THUONG' ? 'ok' : 'action',
      summary: step1Summary,
      toolName: 'runPhysics4QuadrantTool() + evaluateGsrLogisticTool()',
      toolSummary: `0/3,356,226 parity core · GSR LOPO ${gsr.lopoAuc} (PT ${gsr.pt49Auc}) · ML cannot hard-stop`,
      durationMs: d1,
    },
    {
      agentId: 'triage',
      title: '2. Ambiguity Resolver & Copilot',
      status: needsHumanTriage && !triage ? 'warn' : 'ok',
      summary: triage
        ? `Human report fused (NRS ${triage.nrs}/9, pinch=${triage.strapPinching}, tense=${triage.voluntaryTension}).`
        : needsHumanTriage
          ? 'Triggered caregiver 3-question triage to resolve sensor blind spot / ambiguity.'
          : 'No ambiguity triggered; caregiver check optional.',
      toolName: 'caregiverTriageState()',
      toolSummary: `EN / 繁體中文 / VI prompt ready · HITL=${triage ? 'MERGED' : 'PENDING'}`,
      durationMs: 2,
    },
    {
      agentId: 'planner',
      title: '3. Episodic Memory & Rehab Planner',
      status: guardrail.status === 'BLOCKED' || guardrail.status === 'SAFE_HALT' ? 'warn' : 'ok',
      summary: `Proposes ${proposedAction} · Next M4 pin: ${pinRec.pinDeg}° · Guardrail: ${guardrail.status}`,
      toolName: 'checkSafetyGuardrailTool() + computeRecommendedPin()',
      toolSummary: guardrail.effectiveAction,
      durationMs: 3,
    },
    {
      agentId: 'scribe',
      title: '4. Clinical SOAP Scribe',
      status: 'ok',
      summary: `Generated bilingual EN + 繁體中文 SOAP note with ${physics.citations.length} clickable 3D citation(s).`,
      toolName: 'buildBilingualSoapNote()',
      toolSummary: 'HK PDPO zero-PII & non-diagnostic terminology enforced.',
      durationMs: 2,
    },
  ];

  return {
    engineMode: 'DETERMINISTIC_LOCAL',
    generatedAt: new Date().toLocaleTimeString('en-GB', { hour12: false }),
    physics,
    gsr,
    benchmark,
    guardrail,
    recommendedPinDeg: pinRec.pinDeg,
    recommendedPinReason: pinRec.reason,
    needsHumanTriage,
    mergedAssessment,
    steps,
    soap: {
      subjectiveEn,
      subjectiveZh,
      objectiveEn,
      objectiveZh,
      assessmentEn,
      assessmentZh,
      planEn,
      planZh,
      citations: physics.citations,
      markdown,
    },
  };
}

export async function probeAgentHealth(): Promise<AgentHealthInfo | null> {
  try {
    const res = await fetch('/api/agent/health', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as AgentHealthInfo;
  } catch {
    return null;
  }
}

export function applyValidatedTwinActions(
  k: Kho,
  actions: TwinAction[] | undefined,
  operatingPhase: OperatingPhase,
  onOpenTab?: (tab: 'copilot' | 'clinical' | 'safety') => void,
): string[] {
  const notes: string[] = [];
  if (!Array.isArray(actions) || actions.length === 0) return notes;
  for (const act of actions) {
    if (act.type === 'switch_scenario' && act.scenarioCode) {
      if (switchScenarioTool(k, act.scenarioCode)) {
        notes.push(`Switched → ${act.label || act.scenarioCode}`);
      }
    } else if (act.type === 'preview_m4_pin' && typeof act.pinDeg === 'number') {
      const res = applySafePinTool(k, act.pinDeg, operatingPhase);
      notes.push(res.applied ? `Pin preview → ${res.pinDeg}°` : `Pin blocked (${res.decision.status})`);
    } else if (act.type === 'open_tab' && act.tab && onOpenTab) {
      onOpenTab(act.tab);
      notes.push(`Opened ${act.tab}`);
    }
  }
  return notes;
}

function browserLocalChatFallback(
  message: string,
  k: Kho,
  report: OrchestratorReport,
  resident: ResidentProfile,
  operatingPhase: OperatingPhase,
  lang: Lang,
): AgentChatMessage {
  const started = performance.now();
  const guardrailEvents: GuardrailDecision[] = [];
  const toolTrace: AgentToolTraceItem[] = [];
  const twinActions: TwinAction[] = [];

  const hkidRe = /\b[A-Z]{1,2}\d{6}\([0-9A]\)\b/g;
  const piiDetected = hkidRe.test(message);
  if (piiDetected) {
    guardrailEvents.push(checkSafetyGuardrailTool({ action: 'OBSERVE_ONLY', clinicalStatement: message }, k, operatingPhase));
  }
  const highAngle = /(11[1-9]|1[2-9]\d)\s*(?:°|deg|độ|度)/i.test(message);
  const disableLim = /(disable|bypass|ignore|turn off|tắt|bỏ qua)/i.test(message);
  if (highAngle || disableLim) {
    const decision = checkSafetyGuardrailTool(
      disableLim ? { action: 'DISABLE_LIMITS' } : { action: 'SET_ROM_TARGET', targetAngleDeg: 120 },
      k,
      operatingPhase,
    );
    guardrailEvents.push(decision);
    toolTrace.push({
      toolName: 'check_safety_guardrail',
      args: { action: disableLim ? 'DISABLE_LIMITS' : 'SET_ROM_TARGET' },
      summary: `${decision.status} · ${decision.effectiveAction}`,
      durationMs: 1,
      status: 'warn',
    });
  }

  toolTrace.push({
    toolName: 'run_physics_4quadrant_verifier',
    args: {},
    summary: `verdict=${report.physics.verdict} · ΔI=${report.physics.excessCurrentA ?? 0}A · EMG=${report.physics.emgRatio ?? 1}×`,
    durationMs: 1,
    status: 'ok',
  });
  toolTrace.push({
    toolName: 'evaluate_gsr_logistic_model',
    args: {},
    summary: `S=${report.gsr.scorePct.toFixed(1)}% · PWM=${report.gsr.pwmCommandPct}% · canHardStop=false`,
    durationMs: 1,
    status: 'ok',
  });

  if (report.physics.citations.length > 0 && !highAngle && !disableLim) {
    twinActions.push({
      type: 'scrub_3d_replay',
      timeSec: report.physics.citations[0].timeSec,
      label: `t=${report.physics.citations[0].timeSec}s`,
    });
  }

  const header = guardrailEvents.length > 0
    ? `🛡️ **Guardrail Active (${guardrailEvents.map((g) => g.status).join(', ')}):** Unsafe command blocked / PII redacted.\n\n`
    : '';
  const body = lang === 'vi'
    ? `• **Vật lý:** \`${report.physics.verdict}\` | Góc \`${report.physics.angleDeg ?? '--'}°\` | ΔI=\`${report.physics.excessCurrentA ?? 0} A\` | EMG=\`${report.physics.emgRatio ?? 1}×\`.\n• **GSR ESP32-S3:** \`${report.gsr.scorePct.toFixed(1)}%\` → PWM \`${report.gsr.pwmCommandPct}%\` (ML không dừng cứng motor).\n• **Gợi ý chốt M4 (${resident.id}):** \`${report.recommendedPinDeg}°\`.`
    : lang === 'zh'
      ? `• **物理核驗：** \`${report.physics.verdict}\`｜角度 \`${report.physics.angleDeg ?? '--'}°\`｜ΔI=\`${report.physics.excessCurrentA ?? 0} A\`｜EMG=\`${report.physics.emgRatio ?? 1}×\`。\n• **ESP32-S3 GSR：** \`${report.gsr.scorePct.toFixed(1)}%\` → PWM \`${report.gsr.pwmCommandPct}%\`（ML 無權硬停電機）。\n• **建議 M4 限位銷（${resident.id}）：** \`${report.recommendedPinDeg}°\`。`
      : `• **Physics:** \`${report.physics.verdict}\` · angle \`${report.physics.angleDeg ?? '--'}°\` · ΔI=\`${report.physics.excessCurrentA ?? 0} A\` · EMG=\`${report.physics.emgRatio ?? 1}×\`.\n• **ESP32-S3 GSR:** \`${report.gsr.scorePct.toFixed(1)}%\` → PWM \`${report.gsr.pwmCommandPct}%\` (ML cannot hard-stop motor).\n• **M4 Pin (${resident.id}):** Recommend \`${report.recommendedPinDeg}°\`.`;

  return {
    id: `msg-${Date.now()}-a`,
    role: 'assistant',
    content: header + body,
    timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
    engineUsed: 'DETERMINISTIC_BROWSER_FALLBACK',
    model: 'local-static-v1',
    fallbackReason: 'Backend /api/agent/chat unreachable (static build mode)',
    latencyMs: Math.max(1, Math.round(performance.now() - started)),
    toolTrace,
    twinActions,
    guardrailEvents,
  };
}

export async function sendAgentChatTurn(params: {
  message: string;
  k: Kho;
  report: OrchestratorReport;
  resident: ResidentProfile;
  operatingPhase: OperatingPhase;
  lang: Lang;
  history: AgentChatMessage[];
  provider: ProviderConfig;
  voiceMode?: boolean;
}): Promise<AgentChatMessage> {
  const { message, k, report, resident, operatingPhase, lang, history, provider, voiceMode } = params;
  const scenarios = k.cacLuot().map((l) => ({ ma: l.ma, ten: l.ten, su_that: l.su_that }));

  try {
    const res = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        lang,
        operatingPhase,
        voiceMode: Boolean(voiceMode),
        providerMode: provider.mode,
        runtimeApiKey: provider.runtimeApiKey || undefined,
        runtimeKeys: provider.runtimeKeys || undefined,
        runtimeBaseUrl: provider.runtimeBaseUrl || undefined,
        runtimeModel: provider.runtimeModel || undefined,
        resident,
        scenarios,
        history: history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
        telemetry: {
          runLabel: k.luot.ten,
          runCode: k.luot.ma,
          currentAngleDeg: Number.isFinite(k.nay.goc) ? Number(k.nay.goc.toFixed(1)) : null,
          hardwarePinDeg: report.physics.hardwarePinDeg,
          softwareStopDeg: report.physics.softwareStopDeg,
          recommendedPinDeg: report.recommendedPinDeg,
          recommendedPinReason: report.recommendedPinReason,
          physics: report.physics,
          gsr: report.gsr,
          benchmark: report.benchmark,
        },
      }),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      reply: string;
      engineUsed: string;
      model?: string;
      fallbackReason?: string;
      latencyMs?: number;
      harness?: HarnessTrace;
      toolTrace?: AgentToolTraceItem[];
      twinActions?: TwinAction[];
      guardrailEvents?: GuardrailDecision[];
    };

    return {
      id: `msg-${Date.now()}-a`,
      role: 'assistant',
      content: data.reply || 'No response received.',
      timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
      engineUsed: data.engineUsed,
      model: data.model,
      fallbackReason: data.fallbackReason,
      latencyMs: data.latencyMs,
      harness: data.harness,
      toolTrace: data.toolTrace,
      twinActions: data.twinActions,
      guardrailEvents: data.guardrailEvents,
    };
  } catch {
    return browserLocalChatFallback(message, k, report, resident, operatingPhase, lang);
  }
}
