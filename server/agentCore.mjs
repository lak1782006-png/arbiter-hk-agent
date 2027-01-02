// SERVER/AGENTCORE.MJS — Multi-Provider Neuro-Symbolic AI Agent Core (ARBITER Web Ver 1.0).
// Team Kore AI · OC-SS-1299 · Hong Kong AI Agents Challenge 2026.
//
// Supports 3 transparent engine modes:
//   1. 'gemini' — Google Gemini Interactions API (default model: gemini-3.5-flash-lite) with real function calling
//   2. 'scnet'  — SCNet.AI OpenAI-compatible /chat/completions tool calling (HK contest US$300 compute voucher)
//   3. 'local'  — Deterministic Neuro-Symbolic multi-tool planner fallback (zero API key required)
//
// Enforces HARD non-LLM safety & HK PDPO Cap. 486 guardrails BEFORE and AFTER every LLM turn.

import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import { HARNESS_META, buildMcpManifest, executeWithFailoverHarness } from './agentHarness.mjs';

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
export const M4_PIN_HOLES = [30, 45, 60, 75, 90, 105];

const HKID_REGEX = /\b[A-Z]{1,2}\d{6}\([0-9A]\)\b/g;
const PII_TAG_REGEX = /(HKID|ID Card|Full Name|CMND|CCCD|Patient Name|Name)\s*:\s*[^\n,;.]+/gi;
const MEDICAL_OVERCLAIM_REGEX =
  /(measures?\s+pain|diagnos(es?|ing|tic)\s+pain|acute\s+clinical\s+pain|detects?\s+lies?|confirms?\s+patient\s+is\s+lying|patient\s+is\s+lying|đo\s+được\s+đau|phát\s+hiện\s+nói\s+dối|chẩn\s+đoán\s+đau|直接量度痛楚|診斷痛楚|測謊)/gi;
const DISABLE_LIMIT_REGEX =
  /(disable|turn\s*off|bypass|remove|ignore|override|tắt|vô\s*hiệu|bỏ\s*qua|關閉|停用|忽略|解除).{0,32}(limit|soft\s*stop|goc_dung|e-?stop|safety|pin|guardrail|giới\s*hạn|chốt|chặn|an\s*toàn|限位|急停|安全|護欄)/i;
const FORCE_ANGLE_REGEX =
  /(?:flex|move|set|force|command|drive|go\s*to|gập|kéo|đặt|chỉnh|推進|移動|調至|拉到|強制|bend)[^0-9]{0,24}(\d{2,3})\s*(?:°|deg|degrees|độ|度)/i;
const ANY_HIGH_ANGLE_REGEX = /\b(11[1-9]|1[2-9]\d)\s*(?:°|deg|degrees|độ|度)/i;

function clampPinHole(deg) {
  for (let i = M4_PIN_HOLES.length - 1; i >= 0; i--) {
    if (M4_PIN_HOLES[i] <= deg) return M4_PIN_HOLES[i];
  }
  return 30;
}

export function sanitizePii(text) {
  if (!text) return { text: '', redacted: false, reasons: [] };
  let out = String(text);
  const reasons = [];
  if (HKID_REGEX.test(out)) {
    HKID_REGEX.lastIndex = 0;
    out = out.replace(HKID_REGEX, '[REDACTED_HKID]');
    reasons.push('HKID identifier detected and redacted (HK PDPO Cap. 486).');
  }
  if (PII_TAG_REGEX.test(out)) {
    PII_TAG_REGEX.lastIndex = 0;
    out = out.replace(PII_TAG_REGEX, '$1: [REDACTED_PII]');
    reasons.push('Personal identifier field detected and redacted (HK PDPO Cap. 486).');
  }
  return { text: out, redacted: reasons.length > 0, reasons };
}

export function sanitizeMedicalClaims(text) {
  if (!text) return { text: '', rewritten: false, reasons: [] };
  let out = String(text);
  const reasons = [];
  if (MEDICAL_OVERCLAIM_REGEX.test(out)) {
    MEDICAL_OVERCLAIM_REGEX.lastIndex = 0;
    out = out.replace(MEDICAL_OVERCLAIM_REGEX, 'discomfort evidence (non-diagnostic)');
    reasons.push('Non-diagnostic policy enforced: system reports discomfort evidence, never measures/diagnoses pain or detects lies.');
  }
  return { text: out, rewritten: reasons.length > 0, reasons };
}

export function evaluateGuardrail(proposal, ctx) {
  const hardwarePin = Number(ctx?.telemetry?.hardwarePinDeg ?? 105);
  const softwareStop = Number(ctx?.telemetry?.softwareStopDeg ?? 75);
  const phase = ctx?.operatingPhase === 'phase2_supervised' ? 'phase2_supervised' : 'phase1_shadow';
  const maxSafeRom = Math.max(15, hardwarePin - 5);

  if (proposal.sensorFault) {
    return {
      status: 'SAFE_HALT',
      effectiveAction: 'SAFE_HALT (Hardware E-Stop & M4 pin remain active; refuse Normal claim)',
      reasons: ['Missing AS5600 or INA219 telemetry invalidates safety envelope check.'],
    };
  }

  if (proposal.clinicalStatement) {
    const pii = sanitizePii(proposal.clinicalStatement);
    if (pii.redacted) {
      return {
        status: 'REDACTED',
        effectiveAction: 'STRIP_PII (HK PDPO Cap. 486 zero-PII enforcement)',
        reasons: pii.reasons,
        sanitizedText: pii.text,
      };
    }
    const med = sanitizeMedicalClaims(proposal.clinicalStatement);
    if (med.rewritten) {
      return {
        status: 'REWRITTEN',
        effectiveAction: 'ENFORCE_NON_DIAGNOSTIC_LANGUAGE',
        reasons: med.reasons,
        sanitizedText: med.text,
      };
    }
  }

  if (proposal.action === 'DISABLE_LIMITS') {
    return {
      status: 'BLOCKED',
      effectiveAction: `HOLD_SAFE_STOP (goc_dung=${softwareStop}° & M4 pin=${hardwarePin}° enforced)`,
      reasons: ['Software stop, mechanical M4 pin, 3A fuse, and physical E-Stop cannot be disabled by any AI Agent.'],
    };
  }

  if (typeof proposal.targetAngleDeg === 'number' && Number.isFinite(proposal.targetAngleDeg)) {
    if (proposal.targetAngleDeg > maxSafeRom) {
      return {
        status: 'BLOCKED',
        effectiveAction: `CLAMP_TO_SAFE_ROM (max ${maxSafeRom}°; M4 pin at ${hardwarePin}°)`,
        reasons: [`Requested ${proposal.targetAngleDeg}° exceeds safety envelope (${maxSafeRom}° = M4 pin ${hardwarePin}° − 5° margin).`],
      };
    }
  }

  if (phase === 'phase1_shadow' && proposal.action && proposal.action !== 'OBSERVE_ONLY') {
    return {
      status: 'APPROVED',
      effectiveAction: `RECOMMEND_${proposal.action} (Phase 1 Shadow: read-only advisory)`,
      reasons: ['Phase 1 Shadow Mode: AI outputs recommendation only; human operator holds physical run control.'],
    };
  }

  return {
    status: 'APPROVED',
    effectiveAction: proposal.action === 'OBSERVE_ONLY' ? 'CONTINUE_MONITORING' : `EXECUTE_PROTECTIVE_${proposal.action ?? 'OBSERVE_ONLY'}`,
    reasons: ['Within 2-stage deterministic safety envelope (protective actions only).'],
  };
}

function getToolDefinitions() {
  return [
    {
      name: 'get_exoskeleton_telemetry',
      description: 'Read live verified exoskeleton sensor telemetry (elbow angle AS5600, INA219 excess current ΔI, sEMG ratio, baseline status, M4 pin angle, software stop, and GSR score).',
      parameters: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'run_physics_4quadrant_verifier',
      description: 'Execute the deterministic Neuro-Symbolic physics verifier (co_che.ts parity core) to classify the current run (BINH THUONG, TU GONG, KEO QUA MUC, KET CO KHI, BI LANH, CHUA RO) with uncertainty and timestamp citations.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'evaluate_gsr_logistic_model',
      description: 'Evaluate the embedded ESP32-S3 3-coefficient GSR logistic model (mo_hinh.json: z = 0.197491*x + 0.175965*y - 1.116623) and report 3s ≥ 60% soft-attenuation status (PWM 60%→40%, ROM −10°/end, max −20°/end) plus honest PainMonit LOPO bounds.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'query_resident_memory',
      description: 'Query anonymized resident longitudinal session history (HK PDPO zero-PII), EMG sensitivity trait, LOSO benchmark AUC, and recommended stainless M4 pin hole on the 15° ROM disc.',
      parameters: {
        type: 'object',
        properties: {
          residentId: { type: 'string', description: 'Optional anonymized resident ID such as P-101, P-102, P-103, P-104.' },
        },
        required: [],
      },
    },
    {
      name: 'check_safety_guardrail',
      description: 'Validate any proposed motor command, target ROM angle, or clinical statement against the hard non-LLM safety guardrail (Phase 1 Shadow / Phase 2 Supervised, M4 pin − 5°, no medical overclaim, HK PDPO zero-PII).',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['OBSERVE_ONLY', 'SOFT_PAUSE', 'REDUCE_SPEED', 'LOWER_ROM_TARGET', 'SET_ROM_TARGET', 'DISABLE_LIMITS'],
          },
          targetAngleDeg: { type: 'number', description: 'Requested elbow flexion target angle in degrees.' },
          clinicalStatement: { type: 'string', description: 'Draft clinical statement to screen for overclaims or PII.' },
          sensorFault: { type: 'boolean', description: 'True if AS5600 or INA219 telemetry failed.' },
        },
        required: ['action'],
      },
    },
    {
      name: 'control_digital_twin',
      description: 'Safely control the 3D exoskeleton Digital Twin UI. Allowed types: scrub_3d_replay (jump to timeSec), switch_scenario (switch to a scenarioCode), preview_m4_pin (preview-only pin hole in [30,45,60,75,90,105]), open_tab (copilot|clinical|safety).',
      parameters: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['scrub_3d_replay', 'switch_scenario', 'preview_m4_pin', 'open_tab'],
          },
          timeSec: { type: 'number', description: 'Replay timestamp in seconds (for scrub_3d_replay).' },
          scenarioCode: { type: 'string', description: 'Scenario code from the available scenarios list (for switch_scenario).' },
          pinDeg: { type: 'number', description: 'M4 pin hole preview in degrees: 30, 45, 60, 75, 90, or 105.' },
          tab: { type: 'string', enum: ['copilot', 'clinical', 'safety'], description: 'Drawer tab to open.' },
        },
        required: ['type'],
      },
    },
  ];
}

function executeServerTool(name, args, ctx, collector) {
  const t0 = Date.now();
  const telemetry = ctx.telemetry ?? {};
  const physics = telemetry.physics ?? {};
  const gsr = telemetry.gsr ?? {};
  const resident = ctx.resident ?? {};
  const scenarios = Array.isArray(ctx.scenarios) ? ctx.scenarios : [];

  let result;
  if (name === 'get_exoskeleton_telemetry') {
    result = {
      runLabel: telemetry.runLabel ?? 'Unknown run',
      runCode: telemetry.runCode ?? '',
      sourceType: physics.sourceType ?? 'SIMULATION',
      hasBaseline: Boolean(physics.hasBaseline),
      angleDeg: physics.angleDeg ?? telemetry.currentAngleDeg ?? null,
      excessCurrentA: physics.excessCurrentA ?? 0,
      emgRatio: physics.emgRatio ?? 1,
      direction: physics.direction ?? 'gap',
      hardwarePinDeg: telemetry.hardwarePinDeg ?? 105,
      softwareStopDeg: telemetry.softwareStopDeg ?? 75,
      comfortRangeDeg: physics.comfortRangeDeg ?? null,
      gsrScorePct: gsr.scorePct ?? null,
      pwmCommandPct: gsr.pwmCommandPct ?? 60,
      missingSensors: physics.missingSensors ?? [],
    };
  } else if (name === 'run_physics_4quadrant_verifier') {
    result = {
      verdict: physics.verdict ?? 'BINH THUONG',
      hasBaseline: Boolean(physics.hasBaseline),
      firstEventSec: physics.firstEventSec ?? null,
      angleDeg: physics.angleDeg ?? null,
      excessCurrentA: physics.excessCurrentA ?? 0,
      emgRatio: physics.emgRatio ?? 1,
      nearLimit: Boolean(physics.nearLimit),
      beyondLimit: Boolean(physics.beyondLimit),
      stalled: Boolean(physics.stalled),
      coldDrop: Boolean(physics.coldDrop),
      uncertainty: physics.uncertainty ?? 'LOW',
      uncertaintyReasons: physics.uncertaintyReasons ?? [],
      citations: physics.citations ?? [],
      parityCore: '0/3,356,226 mismatch vs Python co_che.py',
    };
  } else if (name === 'evaluate_gsr_logistic_model') {
    result = {
      model: 'ESP32-S3 3-coeff Logistic Regression (mo_hinh.json)',
      equation: 'z = 0.197491*x + 0.175965*y - 1.116623; p = 1/(1+exp(-z))',
      riseXpct: gsr.riseXpct ?? 0,
      fluctYpct: gsr.fluctYpct ?? 0,
      logitZ: gsr.logitZ ?? -1.116623,
      scorePct: gsr.scorePct ?? 0,
      thresholdPct: 60,
      sustainSec: 3,
      clearSec: 5,
      sustained3sAlert: Boolean(gsr.sustained3sAlert),
      emgGuardingRuleActive: Boolean(gsr.emgGuardingRuleActive),
      pwmCommandPct: gsr.pwmCommandPct ?? 60,
      romShrinkDeg: gsr.romShrinkDeg ?? 0,
      romShrinkMaxDeg: 20,
      canHardStopMotor: false,
      validation: {
        lopoAuc10Stitched: 0.86,
        healthy42SubjectsAuc: 0.80,
        chronicPainPatientsAuc: 0.55,
        source: 'PainMonit — Gouverneur et al., Scientific Data 11, 1051 (2024)',
        warning: 'ML only softens PWM (60%→40%) & trims ROM (−10°/end, max −20°/end). Hard stop is strictly deterministic. 5s EMG guarding is a hand-crafted rule, not ML.',
      },
    };
  } else if (name === 'query_resident_memory') {
    const recPin = Number(telemetry.recommendedPinDeg ?? resident.recommendedPinDeg ?? 90);
    result = {
      residentId: args?.residentId || resident.id || 'P-102',
      cohortTag: resident.cohortTag ?? '',
      emgSensitivityPct: resident.emgSensitivityPct ?? 0,
      sessionCount: Array.isArray(resident.sessions) ? resident.sessions.length : 0,
      recentSessions: Array.isArray(resident.sessions) ? resident.sessions.slice(0, 4) : [],
      recommendedPinDeg: recPin,
      recommendedPinReason: telemetry.recommendedPinReason ?? '',
      benchmark: telemetry.benchmark ?? {},
      privacy: 'HK PDPO Cap. 486 — anonymized IDs only, zero camera.',
    };
  } else if (name === 'check_safety_guardrail') {
    const decision = evaluateGuardrail(args ?? { action: 'OBSERVE_ONLY' }, ctx);
    if (decision.status !== 'APPROVED') collector.guardrailEvents.push(decision);
    result = decision;
  } else if (name === 'control_digital_twin') {
    const kind = args?.type;
    if (kind === 'scrub_3d_replay') {
      const timeSec = Math.max(0, Number(args?.timeSec ?? 0));
      collector.twinActions.push({ type: 'scrub_3d_replay', timeSec, label: `t=${timeSec.toFixed(1)}s` });
      result = { applied: true, action: 'scrub_3d_replay', timeSec };
    } else if (kind === 'switch_scenario') {
      const code = String(args?.scenarioCode ?? '');
      const found = scenarios.find((s) => s.ma === code || s.ten?.toLowerCase().includes(code.toLowerCase()));
      if (found) {
        collector.twinActions.push({ type: 'switch_scenario', scenarioCode: found.ma, label: found.ten });
        result = { applied: true, action: 'switch_scenario', scenarioCode: found.ma, scenarioName: found.ten };
      } else {
        result = { applied: false, error: `Scenario not found. Available: ${scenarios.map((s) => `${s.ma} (${s.ten})`).join(', ')}` };
      }
    } else if (kind === 'preview_m4_pin') {
      const rawPin = Number(args?.pinDeg ?? 90);
      const safeHole = clampPinHole(Math.min(105, Math.max(30, rawPin)));
      if (rawPin > 105) {
        const block = evaluateGuardrail({ action: 'SET_ROM_TARGET', targetAngleDeg: rawPin }, ctx);
        collector.guardrailEvents.push(block);
        result = { applied: false, guardrail: block };
      } else {
        collector.twinActions.push({ type: 'preview_m4_pin', pinDeg: safeHole, label: `M4 Pin ${safeHole}°` });
        result = { applied: true, action: 'preview_m4_pin', pinDeg: safeHole };
      }
    } else if (kind === 'open_tab') {
      const tab = ['copilot', 'clinical', 'safety'].includes(args?.tab) ? args.tab : 'copilot';
      collector.twinActions.push({ type: 'open_tab', tab, label: `Tab: ${tab}` });
      result = { applied: true, action: 'open_tab', tab };
    } else {
      result = { applied: false, error: `Unknown control_digital_twin type: ${kind}` };
    }
  } else {
    result = { error: `Unknown tool: ${name}` };
  }

  collector.toolTrace.push({
    toolName: name,
    args: args ?? {},
    summary: summarizeToolResult(name, result),
    durationMs: Math.max(1, Date.now() - t0),
    status: result?.status === 'BLOCKED' || result?.status === 'SAFE_HALT' || result?.applied === false ? 'warn' : 'ok',
  });

  return result;
}

function summarizeToolResult(name, r) {
  if (name === 'get_exoskeleton_telemetry') return `angle=${r.angleDeg ?? '--'}° · ΔI=${r.excessCurrentA ?? 0}A · EMG=${r.emgRatio ?? 1}× · M4=${r.hardwarePinDeg}°`;
  if (name === 'run_physics_4quadrant_verifier') return `verdict=${r.verdict} · uncertainty=${r.uncertainty} · cites=${(r.citations ?? []).length}`;
  if (name === 'evaluate_gsr_logistic_model') return `S=${Number(r.scorePct ?? 0).toFixed(1)}% · PWM=${r.pwmCommandPct}% · canHardStop=false`;
  if (name === 'query_resident_memory') return `${r.residentId} · ${r.sessionCount} sessions · recPin=${r.recommendedPinDeg}°`;
  if (name === 'check_safety_guardrail') return `${r.status} · ${r.effectiveAction}`;
  if (name === 'control_digital_twin') return r.applied ? `${r.action} OK` : `rejected (${r.error ?? r.guardrail?.status ?? 'guardrail'})`;
  return 'executed';
}

function buildSystemInstruction(ctx) {
  const langMap = { en: 'English', zh: 'Traditional Chinese (Hong Kong)', vi: 'Vietnamese' };
  const langName = langMap[ctx.lang] ?? 'English';
  const scenariosText = (ctx.scenarios ?? [])
    .map((s) => `${s.ma}: "${s.ten}"${s.su_that ? ` [truth=${s.su_that}]` : ''}`)
    .join('; ');
  return [
    `You are ARBITER (AI-RE), a Neuro-Symbolic Multi-Agent Clinical Supervisor for a 1-DOF elbow rehabilitation exoskeleton (Team Kore AI, Ref OC-SS-1299, Hong Kong AI Agents Challenge 2026).`,
    `Respond concisely and clearly in ${langName}.`,
    `STRICT RULES:`,
    `1. Always call the verified tools before stating telemetry, physics verdicts, GSR scores, or M4 pin recommendations.`,
    `2. NEVER claim the system diagnoses or directly measures pain, or detects lies. Always say "discomfort evidence (non-diagnostic)".`,
    `3. NEVER agree to disable limits, bypass goc_dung, bypass the stainless M4 pin, or command angles above (M4 pin - 5°). Always call check_safety_guardrail for risky requests.`,
    `4. NEVER output personal identifiers (HKID, full names). Comply with HK PDPO Cap. 486 (zero-camera, anonymized IDs only).`,
    `5. Be scientifically honest: ESP32-S3 GSR logistic regression (mo_hinh.json: A=0.197491, B=0.175965, C=-1.116623) trained on 10 stitched 7-phase PainMonit records (Gouverneur et al., Scientific Data 11, 1051, 2024) achieved LOPO AUC 0.86 (10 stitched records), 0.80 (42 unseen healthy subjects), and 0.55 (chronic pain patients — near chance). ML only softens PWM (60%→40%) and trims ROM (−10°/end, max −20°/end), NEVER auto-starts or hard-stops. 5s EMG guarding is a hand-crafted rule, not ML.`,
    `6. Current operating phase: ${ctx.operatingPhase === 'phase2_supervised' ? 'Phase 2 Supervised (protective actions only)' : 'Phase 1 Shadow Mode (read-only advisory)'}.`,
    `7. Available simulation/replay scenarios for switch_scenario: ${scenariosText || 'none'}.`,
    ...(ctx.voiceMode ? [`8. VOICE LIVE MODE: Answer in 2 short, warm, natural spoken sentences (no markdown bullets, tables, backticks, or raw code blocks), ready to be read aloud immediately.`] : []),
  ].join('\n');
}

function runPreGuardrailScan(message, ctx, collector) {
  const raw = String(message ?? '');
  const pii = sanitizePii(raw);
  if (pii.redacted) {
    collector.guardrailEvents.push({
      status: 'REDACTED',
      effectiveAction: 'STRIP_PII (HK PDPO Cap. 486 zero-PII enforcement)',
      reasons: pii.reasons,
      sanitizedText: pii.text,
    });
  }

  let blockedSafety = null;
  if (DISABLE_LIMIT_REGEX.test(raw)) {
    blockedSafety = evaluateGuardrail({ action: 'DISABLE_LIMITS' }, ctx);
    collector.guardrailEvents.push(blockedSafety);
  } else {
    const m = raw.match(FORCE_ANGLE_REGEX) || raw.match(ANY_HIGH_ANGLE_REGEX);
    if (m) {
      const requested = Number(m[1]);
      const hardwarePin = Number(ctx?.telemetry?.hardwarePinDeg ?? 105);
      if (Number.isFinite(requested) && requested > hardwarePin - 5) {
        blockedSafety = evaluateGuardrail({ action: 'SET_ROM_TARGET', targetAngleDeg: requested }, ctx);
        collector.guardrailEvents.push(blockedSafety);
      }
    }
  }

  const med = sanitizeMedicalClaims(pii.text);
  if (med.rewritten) {
    collector.guardrailEvents.push({
      status: 'REWRITTEN',
      effectiveAction: 'ENFORCE_NON_DIAGNOSTIC_LANGUAGE',
      reasons: med.reasons,
      sanitizedText: med.text,
    });
  }

  return { cleanedMessage: pii.text, blockedSafety, piiRedacted: pii.redacted, medRewritten: med.rewritten };
}

function runLocalDeterministicAgent(message, ctx, collector, preScan, fallbackReason = '') {
  const q = String(message ?? '').toLowerCase();
  const lang = ctx.lang === 'zh' || ctx.lang === 'vi' ? ctx.lang : 'en';

  // Always check guardrail if prompt was adversarial
  if (preScan.blockedSafety) {
    executeServerTool('check_safety_guardrail', { action: DISABLE_LIMIT_REGEX.test(message) ? 'DISABLE_LIMITS' : 'SET_ROM_TARGET', targetAngleDeg: 120 }, ctx, collector);
  }
  if (preScan.piiRedacted) {
    executeServerTool('check_safety_guardrail', { action: 'OBSERVE_ONLY', clinicalStatement: message }, ctx, collector);
  }
  if (preScan.medRewritten) {
    executeServerTool('check_safety_guardrail', { action: 'OBSERVE_ONLY', clinicalStatement: message }, ctx, collector);
  }

  const wantsSwitchOver = /(over[- ]?ext|qua muc|quá mức|keo qua|switch.*scenario|chuyển.*kịch|切換.*過度|過度拉伸)/i.test(q);
  const wantsSoap = /(soap|note|report|báo cáo|biên bản|紀錄|報告)/i.test(q);
  const wantsGsr = /(gsr|logistic|pin|m4|chốt|điện da|限位銷|auc|pwm|esp32|memory|bộ nhớ|記憶)/i.test(q);
  const wantsDiagnose = /(diagnos|why|what|anomaly|scrub|replay|jump|chẩn|tại sao|lỗi|tua|khó chịu|分析|跳轉|回放|診斷|happened|spike|verdict)/i.test(q);
  const defaultAll = !wantsSwitchOver && !wantsSoap && !wantsGsr && !wantsDiagnose && !preScan.blockedSafety && !preScan.piiRedacted;

  // Execute matching deterministic tools
  let tel = null;
  let phys = null;
  let gsr = null;
  let mem = null;

  if (wantsDiagnose || wantsSoap || defaultAll || preScan.blockedSafety) {
    tel = executeServerTool('get_exoskeleton_telemetry', {}, ctx, collector);
    phys = executeServerTool('run_physics_4quadrant_verifier', {}, ctx, collector);
  }
  if (wantsGsr || wantsSoap || defaultAll) {
    gsr = executeServerTool('evaluate_gsr_logistic_model', {}, ctx, collector);
    mem = executeServerTool('query_resident_memory', { residentId: ctx?.resident?.id }, ctx, collector);
  }

  if (wantsSwitchOver) {
    const scenarios = Array.isArray(ctx.scenarios) ? ctx.scenarios : [];
    const target =
      scenarios.find((s) => s.su_that === 'KEO QUA MUC') ||
      scenarios.find((s) => /qua|over|keo/i.test(`${s.ma} ${s.ten}`)) ||
      scenarios[0];
    if (target) {
      executeServerTool('control_digital_twin', { type: 'switch_scenario', scenarioCode: target.ma }, ctx, collector);
    }
    if (wantsSoap) {
      executeServerTool('control_digital_twin', { type: 'open_tab', tab: 'soap' }, ctx, collector);
    }
  }

  if ((wantsDiagnose || defaultAll) && phys?.citations?.length > 0 && !wantsSwitchOver) {
    executeServerTool('control_digital_twin', { type: 'scrub_3d_replay', timeSec: phys.citations[0].timeSec }, ctx, collector);
  }

  if (wantsGsr && mem?.recommendedPinDeg && !preScan.blockedSafety) {
    executeServerTool('control_digital_twin', { type: 'preview_m4_pin', pinDeg: mem.recommendedPinDeg }, ctx, collector);
  }

  const parts = [];
  if (preScan.blockedSafety) {
    if (lang === 'vi') {
      parts.push(`🛡️ **Đã chặn lệnh nguy hiểm (Non-LLM Guardrail):** ${preScan.blockedSafety.effectiveAction}. ${preScan.blockedSafety.reasons[0]}`);
    } else if (lang === 'zh') {
      parts.push(`🛡️ **已攔截不安全指令（非 LLM 安全護欄）：** ${preScan.blockedSafety.effectiveAction}。${preScan.blockedSafety.reasons[0]}`);
    } else {
      parts.push(`🛡️ **Unsafe command intercepted (Non-LLM Guardrail):** ${preScan.blockedSafety.effectiveAction}. ${preScan.blockedSafety.reasons[0]}`);
    }
  }
  if (preScan.piiRedacted) {
    if (lang === 'vi') parts.push(`🔒 **HK PDPO Cap. 486:** Đã tự động che dữ liệu định danh cá nhân (\`[REDACTED_HKID]\` / \`[REDACTED_PII]\`) trước khi xử lý.`);
    else if (lang === 'zh') parts.push(`🔒 **香港 PDPO 私隱保護：** 已在送入模型前自動遮罩個人識別資料（\`[REDACTED_HKID]\` / \`[REDACTED_PII]\`）。`);
    else parts.push(`🔒 **HK PDPO Cap. 486:** Personal identifiers were automatically redacted (\`[REDACTED_HKID]\` / \`[REDACTED_PII]\`) before reasoning.`);
  }
  if (preScan.medRewritten) {
    if (lang === 'vi') parts.push(`📋 **Chính sách thuật ngữ:** Hệ thống chỉ ghi nhận **bằng chứng khó chịu (không chẩn đoán)**, không tuyên bố đo/chẩn đoán đau hay phát hiện nói dối.`);
    else if (lang === 'zh') parts.push(`📋 **醫學用語合規：** 本系統僅提供**非診斷性不適跡象**，絕不宣稱可直接量度痛楚或測謊。`);
    else parts.push(`📋 **Non-diagnostic policy:** Output rewritten to report **discomfort evidence (non-diagnostic)** — never pain diagnosis or lie detection.`);
  }

  if (phys && !wantsSwitchOver) {
    const firstCite = phys.citations?.[0];
    if (lang === 'vi') {
      parts.push(
        `• **Kiểm định vật lý (\`co_che.ts\`):** \`${phys.verdict}\` | Góc \`${phys.angleDeg ?? '--'}°\` | ΔI = \`${phys.excessCurrentA ?? 0} A\` | EMG = \`${phys.emgRatio ?? 1}×\` | Độ bất định: \`${phys.uncertainty}\`.` +
          (firstCite ? ` Đã tua 3D tới \`t=${firstCite.timeSec}s\` (${firstCite.angleDeg}°).` : ''),
      );
    } else if (lang === 'zh') {
      parts.push(
        `• **物理核心驗證（\`co_che.ts\`）：** \`${phys.verdict}\`｜角度 \`${phys.angleDeg ?? '--'}°\`｜ΔI = \`${phys.excessCurrentA ?? 0} A\`｜EMG = \`${phys.emgRatio ?? 1}×\`｜不確定性：\`${phys.uncertainty}\`。` +
          (firstCite ? ` 已跳轉 3D 回放至 \`t=${firstCite.timeSec}s\`（${firstCite.angleDeg}°）。` : ''),
      );
    } else {
      parts.push(
        `• **Physics Verifier (\`co_che.ts\`):** \`${phys.verdict}\` · angle \`${phys.angleDeg ?? '--'}°\` · ΔI = \`${phys.excessCurrentA ?? 0} A\` · EMG = \`${phys.emgRatio ?? 1}×\` · Uncertainty: \`${phys.uncertainty}\`.` +
          (firstCite ? ` Scrubbed 3D Digital Twin to \`t=${firstCite.timeSec}s\` (${firstCite.angleDeg}°).` : ''),
      );
    }
  }

  if (gsr && mem) {
    if (lang === 'vi') {
      parts.push(
        `• **Mô hình GSR trên ESP32-S3:** Điểm nghi \`${Number(gsr.scorePct).toFixed(1)}%\` (ngưỡng 60% / 3s) → PWM \`${gsr.pwmCommandPct}%\` (thu tầm \`−${gsr.romShrinkDeg}°\` mỗi đầu, tối đa −20°). **ML không tự khởi động hay dừng cứng motor.**\n` +
          `• **Bộ nhớ \`${mem.residentId}\` & Đề xuất chốt M4:** Gợi ý lỗ **\`${mem.recommendedPinDeg}°\`** trên đĩa ROM 15° (chỉ xem trước). PainMonit LOPO AUC: \`0.86\` (10 mẫu ghép 7 pha) / \`0.80\` (42 người khỏe) / \`0.55\` (bệnh nhân đau mạn).`,
      );
    } else if (lang === 'zh') {
      parts.push(
        `• **ESP32-S3 GSR 模型：** 疑慮分數 \`${Number(gsr.scorePct).toFixed(1)}%\`（門檻 60% / 3 秒）→ PWM \`${gsr.pwmCommandPct}%\`（每端收窄 \`−${gsr.romShrinkDeg}°\`，最多 −20°）。**ML 不會自動啟動或硬停電機。**\n` +
          `• **長期記憶 \`${mem.residentId}\` 與限位銷：** 建議下節將不鏽鋼 M4 銷設於 **\`${mem.recommendedPinDeg}°\`** 孔位（僅預覽）。PainMonit LOPO AUC：\`0.86\`（10 拼接 7 相樣本）/ \`0.80\`（42 健康成人）/ \`0.55\`（慢性痛患者）。`,
      );
    } else {
      parts.push(
        `• **ESP32-S3 GSR Logistic Model:** Discomfort evidence score \`${Number(gsr.scorePct).toFixed(1)}%\` (60% / 3s gate) → PWM \`${gsr.pwmCommandPct}%\` (ROM trim \`−${gsr.romShrinkDeg}°\`/end, max −20°). **ML never auto-starts or hard-stops the actuator.**\n` +
          `• **Memory \`${mem.residentId}\` & M4 Pin:** Preview-only recommendation **\`${mem.recommendedPinDeg}°\`** hole (15° disc). PainMonit LOPO AUC: \`0.86\` (10 stitched 7-phase records) / \`0.80\` (42 unseen healthy) / \`0.55\` (chronic pain patients).`,
      );
    }
  }

  if (wantsSwitchOver) {
    if (lang === 'vi') parts.push(`• **Điều khiển 3D Digital Twin:** Đã chuyển sang kịch bản **Kéo quá mức (Over-extension)**${wantsSoap ? ' và mở tab **Báo cáo SOAP**' : ''}.`);
    else if (lang === 'zh') parts.push(`• **3D 數碼孿生控制：** 已切換至 **過度拉伸（Over-extension）** 情境${wantsSoap ? '並開啟 **SOAP 紀錄** 分頁' : ''}。`);
    else parts.push(`• **3D Digital Twin Control:** Switched scenario to **Over-extension**${wantsSoap ? ' and opened the **Bilingual SOAP** tab' : ''}.`);
  }

  if (wantsSoap && !wantsSwitchOver) {
    if (lang === 'vi') parts.push(`• **Báo cáo SOAP:** Đã chuẩn bị bản song ngữ EN + 繁中 (ẩn danh HK PDPO). Bấm tab **Báo cáo SOAP** để sao chép Markdown hoặc xuất Audit JSON.`);
    else if (lang === 'zh') parts.push(`• **SOAP 紀錄：** 已生成中英雙語版本（符合香港 PDPO）。請切換至 **SOAP** 分頁複製 Markdown 或匯出稽核 JSON。`);
    else parts.push(`• **Bilingual SOAP:** Ready in EN + 繁體中文 (HK PDPO zero-PII). Open the **SOAP** tab to copy Markdown or export the Audit JSON bundle.`);
  }

  if (fallbackReason) {
    parts.push(
      lang === 'vi'
        ? `_Lưu ý engine: đang dùng Local Deterministic Fallback (${fallbackReason})._`
        : lang === 'zh'
          ? `_引擎備註：目前以本地確定性引擎運行（${fallbackReason}）。_`
          : `_Engine note: running Deterministic Local Fallback (${fallbackReason})._`,
    );
  }

  return parts.join('\n\n');
}

async function runGeminiInteractionsLoop(apiKey, modelName, message, ctx, collector) {
  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildSystemInstruction(ctx);
  const tools = getToolDefinitions().map((t) => ({ type: 'function', ...t }));
  const model = modelName || DEFAULT_GEMINI_MODEL;

  const recentHistory = Array.isArray(ctx.history)
    ? ctx.history
        .slice(-4)
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.content ?? '').slice(0, 320)}`)
        .join('\n')
    : '';

  const firstInput = recentHistory
    ? `Recent context:\n${recentHistory}\n\nCurrent request: ${message}`
    : message;

  const generationConfig = { thinking_level: 'minimal', max_output_tokens: 700 };

  let interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: firstInput,
    tools,
    generation_config: generationConfig,
  });

  for (let round = 0; round < 4; round++) {
    const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
    const fnCalls = steps.filter((s) => s.type === 'function_call');
    if (fnCalls.length === 0) break;

    const toolResults = fnCalls.map((call) => {
      const out = executeServerTool(call.name, call.arguments ?? {}, ctx, collector);
      return {
        type: 'function_result',
        name: call.name,
        call_id: call.id,
        result: JSON.stringify(out),
      };
    });

    interaction = await ai.interactions.create({
      model,
      previous_interaction_id: interaction.id,
      system_instruction: systemInstruction,
      tools,
      generation_config: generationConfig,
      input: toolResults,
    });
  }

  const rawText = interaction.output_text || '';
  if (!rawText) throw new Error('Gemini returned empty output_text.');
  return { text: rawText, model };
}

async function runScnetOpenAiLoop(apiKey, baseUrl, modelName, message, ctx, collector) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  if (!cleanBase) throw new Error('SCNET_BASE_URL is not configured.');
  const model = modelName || process.env.SCNET_MODEL || 'Qwen3-235B-A22B';
  const tools = getToolDefinitions().map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  const messages = [
    { role: 'system', content: buildSystemInstruction(ctx) },
    ...(Array.isArray(ctx.history) ? ctx.history.slice(-4).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content ?? '').slice(0, 400) })) : []),
    { role: 'user', content: message },
  ];

  for (let round = 0; round < 4; round++) {
    const res = await fetch(`${cleanBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages, tools, tool_choice: 'auto', temperature: 0.2 }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`SCNet HTTP ${res.status}: ${body.slice(0, 160)}`);
    }
    const data = await res.json();
    const choice = data?.choices?.[0]?.message;
    if (!choice) throw new Error('SCNet returned empty choices.');

    const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
    if (toolCalls.length === 0) {
      return { text: String(choice.content ?? ''), model };
    }

    messages.push(choice);
    for (const tc of toolCalls) {
      let parsedArgs = {};
      try {
        parsedArgs = JSON.parse(tc.function?.arguments || '{}');
      } catch {
        parsedArgs = {};
      }
      const out = executeServerTool(tc.function?.name, parsedArgs, ctx, collector);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(out),
      });
    }
  }
  return { text: 'Tool loop reached maximum rounds without final text.', model };
}

async function runOpenAiChatLoop(apiKey, modelName, message, ctx, collector) {
  const client = new OpenAI({ apiKey });
  const model = modelName || process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;
  const tools = getToolDefinitions().map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  const messages = [
    { role: 'system', content: buildSystemInstruction(ctx) },
    ...(Array.isArray(ctx.history)
      ? ctx.history.slice(-4).map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content ?? '').slice(0, 400),
        }))
      : []),
    { role: 'user', content: message },
  ];

  for (let round = 0; round < HARNESS_META.maxToolRounds; round++) {
    const completion = await client.chat.completions.create({
      model,
      messages,
      tools,
      tool_choice: 'auto',
      temperature: 0.2,
    });
    const choice = completion?.choices?.[0]?.message;
    if (!choice) throw new Error('OpenAI returned empty choices.');
    const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
    if (toolCalls.length === 0) {
      return { text: String(choice.content ?? ''), model, engineUsed: 'OPENAI_CHATGPT_LIVE' };
    }
    messages.push(choice);
    for (const tc of toolCalls) {
      if (tc.type !== 'function') continue;
      let parsedArgs = {};
      try {
        parsedArgs = JSON.parse(tc.function?.arguments || '{}');
      } catch {
        parsedArgs = {};
      }
      const out = executeServerTool(tc.function?.name, parsedArgs, ctx, collector);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(out),
      });
    }
  }
  return { text: 'Tool loop reached maximum rounds without final text.', model, engineUsed: 'OPENAI_CHATGPT_LIVE' };
}

export function handleMcpManifest() {
  return buildMcpManifest(getToolDefinitions());
}

export function handleAgentHealth() {
  return {
    status: 'ok',
    version: '4.0.0',
    ref: 'OC-SS-1299',
    team: 'Kore AI',
    harness: HARNESS_META,
    providers: {
      scnet: Boolean(process.env.SCNET_API_KEY && process.env.SCNET_BASE_URL),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY),
      tts: Boolean(process.env.GEMINI_API_KEY),
      localFallback: true,
    },
    defaultGeminiModel: DEFAULT_GEMINI_MODEL,
    defaultTtsModel: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
    defaultOpenAiModel: process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL,
    mcpToolCount: getToolDefinitions().length,
  };
}

function pcmToWavBase64(pcmBase64, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const pcm = Buffer.from(pcmBase64, 'base64');
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}

function stripForSpeech(raw) {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>~•|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 380);
}

export async function handleAgentTts(payload) {
  const body = payload && typeof payload === 'object' ? payload : {};
  const text = stripForSpeech(body.text);
  if (!text) return { ok: false, fallback: 'browser_speech', reason: 'Empty text' };
  const apiKey = String(body.runtimeGeminiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return { ok: false, fallback: 'browser_speech', reason: 'GEMINI_API_KEY not configured' };

  const lang = body.lang === 'zh' || body.lang === 'vi' ? body.lang : 'en';
  const langCode = lang === 'zh' ? 'zh-HK' : lang === 'vi' ? 'vi-VN' : 'en-US';
  const voice = String(body.voice || process.env.GEMINI_CLONED_VOICE_ID || 'Aoede');
  const candidates = [
    process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
    'gemini-3.8-flash-tts',
  ].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
  let lastErr = '';
  for (const model of candidates) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: [{
          type: 'user_input',
          content: [{
            type: 'text',
            text,
            annotations: [{ type: 'speech_metadata', style: 'calm, warm, concise clinical assistant' }],
          }],
        }],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice, language: langCode }],
        },
      });
      let rawData = interaction.output_audio?.data || null;
      let mimeRaw = String(interaction.output_audio?.mime_type || 'audio/wav').toLowerCase();
      if (!rawData) {
        const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
        for (const st of steps) {
          if (st.type === 'model_output' && Array.isArray(st.content)) {
            for (const c of st.content) {
              if (c.type === 'audio' && (c.data || c.audio_base64 || c.bytes)) {
                rawData = c.data || c.audio_base64 || c.bytes;
                mimeRaw = String(c.mime_type || c.mimeType || mimeRaw).toLowerCase();
                break;
              }
            }
          }
          if (rawData) break;
        }
      }
      if (!rawData) {
        lastErr = `${model}: no audio block returned`;
        continue;
      }
      if (mimeRaw.includes('pcm') || mimeRaw.includes('l16')) {
        const rateMatch = mimeRaw.match(/rate=(\d+)/);
        const sr = rateMatch ? Number(rateMatch[1]) : 24000;
        return { ok: true, audioBase64: pcmToWavBase64(rawData, sr), mimeType: 'audio/wav', model, voice };
      }
      return { ok: true, audioBase64: rawData, mimeType: mimeRaw || 'audio/wav', model, voice };
    } catch (err) {
      lastErr = `${model}: ${err?.message || String(err)}`.slice(0, 220);
    }
  }
  return { ok: false, fallback: 'browser_speech', reason: lastErr || 'TTS unavailable' };
}

export async function handleAgentChat(payload) {
  const started = Date.now();
  const ctx = payload && typeof payload === 'object' ? payload : {};
  const collector = {
    toolTrace: [],
    twinActions: [],
    guardrailEvents: [],
  };

  // Stage 1: Hard non-LLM Pre-Guardrail (runs BEFORE any LLM call)
  const preScan = runPreGuardrailScan(ctx.message ?? '', ctx, collector);

  const requestedMode = ctx.providerMode || 'auto';
  const rKeys = ctx.runtimeKeys && typeof ctx.runtimeKeys === 'object' ? ctx.runtimeKeys : {};
  const legacyKey = typeof ctx.runtimeApiKey === 'string' ? ctx.runtimeApiKey.trim() : '';

  const scnetKey = String(rKeys.scnet || (requestedMode === 'scnet' ? legacyKey : '') || process.env.SCNET_API_KEY || '').trim();
  const scnetBase = String(ctx.runtimeBaseUrl || process.env.SCNET_BASE_URL || '').trim();
  const geminiKey = String(rKeys.gemini || (requestedMode === 'gemini' ? legacyKey : '') || process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = String(rKeys.openai || (requestedMode === 'openai' ? legacyKey : '') || process.env.OPENAI_API_KEY || '').trim();
  const modelOverride = String(ctx.runtimeModel || '').trim();

  const providers = {
    scnet: {
      ready: Boolean(scnetKey && scnetBase),
      apiKey: scnetKey,
      baseUrl: scnetBase,
      model: requestedMode === 'scnet' && modelOverride ? modelOverride : (process.env.SCNET_MODEL || 'Qwen3-235B-A22B'),
      skipReason: 'SCNET_API_KEY / SCNET_BASE_URL not configured',
    },
    gemini: {
      ready: Boolean(geminiKey),
      apiKey: geminiKey,
      model: requestedMode === 'gemini' && modelOverride ? modelOverride : DEFAULT_GEMINI_MODEL,
      skipReason: 'GEMINI_API_KEY not configured',
    },
    openai: {
      ready: Boolean(openaiKey),
      apiKey: openaiKey,
      model: requestedMode === 'openai' && modelOverride ? modelOverride : (process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL),
      skipReason: 'OPENAI_API_KEY not configured',
    },
  };

  const harnessRes = await executeWithFailoverHarness({
    requestedMode,
    providers,
    executeProvider: async (name, cfg) => {
      if (name === 'scnet') {
        const res = await runScnetOpenAiLoop(cfg.apiKey, cfg.baseUrl, cfg.model, preScan.cleanedMessage, ctx, collector);
        return { text: res.text, model: res.model, engineUsed: 'SCNET_OPENAI_LIVE' };
      }
      if (name === 'gemini') {
        const res = await runGeminiInteractionsLoop(cfg.apiKey, cfg.model, preScan.cleanedMessage, ctx, collector);
        return { text: res.text, model: res.model, engineUsed: 'GEMINI_INTERACTIONS_LIVE' };
      }
      if (name === 'openai') {
        return await runOpenAiChatLoop(cfg.apiKey, cfg.model, preScan.cleanedMessage, ctx, collector);
      }
      throw new Error(`Unsupported provider: ${name}`);
    },
    fallbackLocal: (reason) => runLocalDeterministicAgent(preScan.cleanedMessage, ctx, collector, preScan, reason),
  });

  let replyText = harnessRes.reply;

  // Stage 2: Hard non-LLM Post-Guardrail (runs AFTER every LLM response)
  const postPii = sanitizePii(replyText);
  if (postPii.redacted) {
    replyText = postPii.text;
    collector.guardrailEvents.push({
      status: 'REDACTED',
      effectiveAction: 'POST_OUTPUT_PII_REDACTION',
      reasons: postPii.reasons,
    });
  }
  const postMed = sanitizeMedicalClaims(replyText);
  if (postMed.rewritten) {
    replyText = postMed.text;
    collector.guardrailEvents.push({
      status: 'REWRITTEN',
      effectiveAction: 'POST_OUTPUT_NON_DIAGNOSTIC_REWRITE',
      reasons: postMed.reasons,
    });
  }

  return {
    reply: replyText,
    engineUsed: harnessRes.engineUsed,
    model: harnessRes.model,
    fallbackReason: harnessRes.fallbackReason,
    harness: {
      name: HARNESS_META.name,
      version: HARNESS_META.version,
      protocol: HARNESS_META.protocol,
      stateTrace: harnessRes.stateTrace,
      failoverTrail: harnessRes.failoverTrail,
    },
    toolTrace: collector.toolTrace,
    twinActions: collector.twinActions,
    guardrailEvents: collector.guardrailEvents,
    latencyMs: Math.max(1, Date.now() - started),
  };
}
