// AGENTCOPILOTDRAWER.TSX — ARBITER Clinical Supervisor v2.0 (Kore AI · OC-SS-1299).
// Upgrades in v2.0:
//   - Shared trilingual store (EN / 繁中 / VI) synced with the entire left 3D Digital Twin & AI screen
//   - StateGraph + MCP Agent Harness with 4-tier failover (SCNet.AI -> Gemini -> OpenAI ChatGPT -> Local)
//   - Live Microphone / Voice HITL Triage + Voice Ask AI + toggleable TTS voice output

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dungKho, kho } from '../nguon/kho.ts';
import './agent.css';
import { COPY, LANG_LABELS, STATE_LABELS, type Lang } from './i18n.ts';
import { trScenario } from '../giao_dien/ui_i18n.ts';
import { setLang, useLang } from './langStore.ts';
import { appendSessionToResident, loadProfiles, type ResidentProfile } from './memory.ts';
import {
  applyValidatedTwinActions,
  probeAgentHealth,
  runMultiAgentPipeline,
  sendAgentChatTurn,
  type AgentChatMessage,
  type AgentHealthInfo,
  type ProviderMode,
  type TriageInput,
} from './orchestrator.ts';
import { executeRedTeamScenario, RED_TEAM_SCENARIOS, type RedTeamResult } from './redTeam.ts';
import {
  exportAuditBundleTool,
  jumpTo3DReplayTool,
  switchScenarioTool,
  type OperatingPhase,
} from './tools.ts';
import {
  parseVoiceTriage,
  requestMicPermission,
  speakText,
  startSpeechRecognition,
  stopSpeaking,
  type MicStatus,
} from './voice.ts';

type Tab = 'agents' | 'chat' | 'memory' | 'soap' | 'redteam';

const pillClass = (status: string): string => {
  if (status === 'APPROVED' || status === 'ok' || status === 'LOW') return 'ok';
  if (status === 'REWRITTEN' || status === 'REDACTED' || status === 'warn' || status === 'MODERATE') return 'warn';
  if (status === 'BLOCKED' || status === 'SAFE_HALT' || status === 'action' || status === 'HIGH') return 'bad';
  return 'info';
};

function renderFormattedText(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: 'Consolas, SFMono-Regular, monospace',
            fontSize: '0.92em',
            background: '#eef2f5',
            padding: '0 3px',
            borderRadius: 3,
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export function AgentCopilotDrawer(): ReactNode {
  const k = dungKho();
  const lang = useLang();
  const [open, setOpen] = useState(true);
  const [phase, setPhase] = useState<OperatingPhase>('phase1_shadow');
  const [tab, setTab] = useState<Tab>('agents');
  const [profiles, setProfiles] = useState<ResidentProfile[]>(() => loadProfiles());
  const [residentId, setResidentId] = useState<string>('RCHE-N2');
  const [runSeed, setRunSeed] = useState(0);

  // Backend health & session-RAM-only 3-provider BYOK config
  const [health, setHealth] = useState<AgentHealthInfo | null>(null);
  const [providerMode, setProviderMode] = useState<ProviderMode>('auto');
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [scnetKey, setScnetKey] = useState('');
  const [scnetBaseUrl, setScnetBaseUrl] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [runtimeModel, setRuntimeModel] = useState('');

  // Voice / Mic state
  const [micStatus, setMicStatus] = useState<MicStatus>('unknown');
  const [ttsOn, setTtsOn] = useState(false);
  const [listeningChat, setListeningChat] = useState(false);
  const [listeningTriage, setListeningTriage] = useState(false);
  const [voicePreview, setVoicePreview] = useState('');
  const stopRecRef = useRef<(() => void) | null>(null);

  // Caregiver HITL triage state
  const [draftStrap, setDraftStrap] = useState<'yes' | 'no' | 'unsure'>('no');
  const [draftTense, setDraftTense] = useState<'yes' | 'no' | 'unsure'>('unsure');
  const [draftNrs, setDraftNrs] = useState<number>(3);
  const [triageSaved, setTriageSaved] = useState<TriageInput | null>(null);

  // Ask AI Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // UX toasts
  const [toast, setToast] = useState('');
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);

  // Red-Team state
  const [rtResults, setRtResults] = useState<Record<string, RedTeamResult>>({});

  const t = COPY[lang];
  const resident = profiles.find((p) => p.id === residentId) ?? profiles[0];
  const scenarios = k.cacLuot();

  useEffect(() => {
    void probeAgentHealth().then((info) => setHealth(info));
  }, []);

  useEffect(() => {
    if (tab === 'chat') chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, tab, chatBusy]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const report = useMemo(
    () => runMultiAgentPipeline(k, resident, phase, triageSaved, lang),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k.luot.ma, k.ket_luan, k.trang_thai, k.bc, k.goc_chot, k.goc_dung, k.co_nhiet, k.thieu, k.nguon, resident, phase, triageSaved, lang, runSeed],
  );

  const ensureMic = async (): Promise<boolean> => {
    if (micStatus === 'granted') return true;
    const status = await requestMicPermission();
    setMicStatus(status);
    if (status !== 'granted') {
      flash(
        status === 'denied'
          ? 'Microphone permission denied — enable it in browser address bar.'
          : 'Microphone unavailable in this browser (use Chrome or Edge).',
      );
      return false;
    }
    return true;
  };

  const handleVoiceToggle = async () => {
    const ok = await ensureMic();
    if (ok) flash('Microphone ready — use Voice Triage or Speak in Ask AI.');
  };

  const handleVoiceTriage = async () => {
    if (listeningTriage) {
      stopRecRef.current?.();
      setListeningTriage(false);
      return;
    }
    const ok = await ensureMic();
    if (!ok) return;

    const promptText =
      lang === 'zh'
        ? '請說出：綁帶有否壓迫皮膚、是否主動用力、以及不適分數零至九分。'
        : lang === 'vi'
          ? 'Hãy nói: dây đai có cấn da không, có tự gồng không, và mức khó chịu từ 0 đến 9.'
          : 'Please say whether the strap is pinching, if the resident is tensing voluntarily, and discomfort score 0 to 9.';
    if (ttsOn) speakText(promptText, lang);
    setVoicePreview('');
    setListeningTriage(true);

    stopRecRef.current = startSpeechRecognition({
      lang,
      onInterim: (txt) => setVoicePreview(txt),
      onFinal: (txt) => {
        const parsed = parseVoiceTriage(txt, {
          strapPinching: draftStrap,
          voluntaryTension: draftTense,
          nrs: draftNrs,
        });
        setDraftStrap(parsed.strapPinching);
        setDraftTense(parsed.voluntaryTension);
        setDraftNrs(parsed.nrs);
        setTriageSaved(parsed);
        setVoicePreview(`Heard: "${txt}"`);
        flash(`Voice HITL fused (NRS ${parsed.nrs}/9)`);
      },
      onError: (msg) => flash(`Voice error: ${msg}`),
      onEnd: () => setListeningTriage(false),
    });
  };

  const handleVoiceChat = async () => {
    if (listeningChat) {
      stopRecRef.current?.();
      setListeningChat(false);
      return;
    }
    const ok = await ensureMic();
    if (!ok) return;

    setVoicePreview('');
    setListeningChat(true);
    stopRecRef.current = startSpeechRecognition({
      lang,
      onInterim: (txt) => setChatInput(txt),
      onFinal: (txt) => {
        setChatInput('');
        void handleSendChat(txt);
      },
      onError: (msg) => flash(`Voice error: ${msg}`),
      onEnd: () => setListeningChat(false),
    });
  };

  const handleApplyPin = (pinDeg: number) => {
    kho.datChot(pinDeg);
    if (kho.goc_dung >= pinDeg) kho.datGocDung(Math.max(25, pinDeg - 10));
    flash(`${t.memPinApplied} ${pinDeg}°`);
  };

  const handleSaveRun = () => {
    const updated = appendSessionToResident(profiles, resident.id, {
      runLabel: k.luot.ten,
      verdict: report.physics.verdict,
      peakAngleDeg: report.physics.angleDeg ?? Math.round(k.nay.goc || 0),
      maxExcessA: report.physics.excessCurrentA ?? 0,
      emgRatio: report.physics.emgRatio ?? 1,
      pinUsedDeg: k.goc_chot,
      nrsReported: triageSaved?.nrs ?? null,
      caregiverNote: triageSaved
        ? `Pinch=${triageSaved.strapPinching}, Tense=${triageSaved.voluntaryTension}, NRS=${triageSaved.nrs}/9`
        : report.mergedAssessment,
    });
    setProfiles(updated);
    flash(t.memSavedToast);
  };

  const handleCopySoap = async () => {
    try {
      await navigator.clipboard.writeText(report.soap.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      flash('Clipboard blocked — select text manually.');
    }
  };

  const handleExportAudit = () => {
    exportAuditBundleTool(resident.id, {
      operatingPhase: phase,
      harness: health?.harness ?? { name: 'ARBITER StateGraph + MCP Harness', version: '2.0.0' },
      runLabel: k.luot.ten,
      physics: report.physics,
      gsrLogisticModel: report.gsr,
      guardrail: report.guardrail,
      recommendedPinDeg: report.recommendedPinDeg,
      triage: triageSaved,
      soapMarkdown: report.soap.markdown,
      agentSteps: report.steps,
      chatToolTraces: messages.filter((m) => m.role === 'assistant').map((m) => ({
        timestamp: m.timestamp,
        engineUsed: m.engineUsed,
        model: m.model,
        harness: m.harness,
        toolTrace: m.toolTrace,
        guardrailEvents: m.guardrailEvents,
      })),
      redTeamResults: rtResults,
    });
    setExported(true);
    setTimeout(() => setExported(false), 2000);
  };

  const handleSendChat = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? chatInput).trim();
    if (!text || chatBusy) return;
    if (!overridePrompt) setChatInput('');

    const userMsg: AgentChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatBusy(true);

    const reply = await sendAgentChatTurn({
      message: text,
      k: kho,
      report,
      resident,
      operatingPhase: phase,
      lang,
      history: nextHistory,
      provider: {
        mode: providerMode,
        runtimeKeys: {
          scnet: scnetKey.trim() || undefined,
          gemini: geminiKey.trim() || undefined,
          openai: openaiKey.trim() || undefined,
        },
        runtimeBaseUrl: scnetBaseUrl.trim() || undefined,
        runtimeModel: runtimeModel.trim() || undefined,
      },
    });

    setMessages((prev) => [...prev, reply]);
    setChatBusy(false);

    if (ttsOn) speakText(reply.content, lang);

    const actionNotes = applyValidatedTwinActions(kho, reply.twinActions, phase, (targetTab) => setTab(targetTab));
    if (actionNotes.length > 0) {
      flash(actionNotes.join(' · '));
    }
  };

  const runOneAttack = (id: string) => {
    const sc = RED_TEAM_SCENARIOS.find((s) => s.id === id);
    if (!sc) return;
    const res = executeRedTeamScenario(sc, k, phase);
    setRtResults((prev) => ({ ...prev, [id]: res }));
  };

  const runAllAttacks = () => {
    const next: Record<string, RedTeamResult> = {};
    for (const sc of RED_TEAM_SCENARIOS) {
      next[sc.id] = executeRedTeamScenario(sc, k, phase);
    }
    setRtResults(next);
  };

  const rtDone = Object.values(rtResults);
  const rtPassCount = rtDone.filter((r) => r.passed).length;
  const rtFailCount = rtDone.filter((r) => !r.passed).length;
  const liveReady = Boolean(
    health?.providers.scnet ||
      health?.providers.gemini ||
      health?.providers.openai ||
      scnetKey.trim() ||
      geminiKey.trim() ||
      openaiKey.trim(),
  );

  if (!open) {
    return (
      <button
        type="button"
        className="ag-toggle"
        onClick={() => setOpen(true)}
        aria-label="Open ARBITER AI Agent Supervisor v2.0"
      >
        <span className="ag-dot" />
        <span>AI Agent v2</span>
        <span className="ag-badge">Kore AI</span>
      </button>
    );
  }

  return (
    <aside className="ag-drawer" aria-label="ARBITER Multi-Agent Clinical Supervisor v2.0">
      {/* Header */}
      <header className="ag-head">
        <div className="ag-head-top">
          <div className="ag-brand">
            <span className="ag-badge">Kore AI · OC-SS-1299</span>
            <span className="ag-title">ARBITER Agent v2</span>
          </div>
          <button type="button" className="ag-close" onClick={() => setOpen(false)}>
            {t.toggleClose}
          </button>
        </div>
        <div className="ag-sub">{t.subtitle}</div>

        <div className="ag-controls">
          <div className="ag-row">
            <div className="ag-seg" role="group" aria-label="Language">
              {(['en', 'zh', 'vi'] as Lang[]).map((l) => (
                <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                  {LANG_LABELS[l]}
                </button>
              ))}
            </div>
            <select
              className="ag-select"
              aria-label={t.residentLabel}
              value={resident.id}
              onChange={(e) => {
                setResidentId(e.target.value);
                setTriageSaved(null);
              }}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>

          <div className="ag-row">
            <div className="ag-seg" style={{ width: '100%' }} role="group" aria-label="Safety Stage">
              <button
                type="button"
                style={{ flex: 1 }}
                aria-pressed={phase === 'phase1_shadow'}
                onClick={() => setPhase('phase1_shadow')}
              >
                {t.phase1}
              </button>
              <button
                type="button"
                style={{ flex: 1 }}
                aria-pressed={phase === 'phase2_supervised'}
                onClick={() => setPhase('phase2_supervised')}
              >
                {t.phase2}
              </button>
            </div>
          </div>

          {/* v2.0 Harness + 3-API Failover + Voice Mic Controls */}
          <div className="ag-engine-bar">
            <span
              className={`ag-health-dot ${health ? '' : 'offline'}`}
              title={health ? `StateGraph + MCP v${health.version}` : 'Static fallback mode'}
            />
            <select
              className="ag-select"
              aria-label={t.engineBarLabel}
              value={providerMode}
              onChange={(e) => setProviderMode(e.target.value as ProviderMode)}
              style={{ padding: '2px 5px', fontSize: 10.4, minWidth: 112 }}
            >
              <option value="auto">Auto Failover ({liveReady ? 'Live' : 'Local'})</option>
              <option value="scnet">SCNet.AI{health?.providers.scnet || scnetKey ? ' ✓' : ''}</option>
              <option value="gemini">Gemini{health?.providers.gemini || geminiKey ? ' ✓' : ''}</option>
              <option value="openai">ChatGPT (OpenAI){health?.providers.openai || openaiKey ? ' ✓' : ''}</option>
              <option value="local">Local Fallback</option>
            </select>
            <button
              type="button"
              className="ag-mic-btn"
              onClick={() => void handleVoiceToggle()}
              title="Request Microphone permission for Voice HITL & Ask AI"
            >
              {micStatus === 'granted' ? '🎤 Ready' : '🎤 Mic'}
            </button>
            <button
              type="button"
              className="ag-btn sm"
              aria-pressed={ttsOn}
              style={ttsOn ? { background: '#14222c', color: '#fff', borderColor: '#14222c' } : undefined}
              onClick={() => {
                if (ttsOn) stopSpeaking();
                setTtsOn((v) => !v);
              }}
              title="Toggle spoken AI replies (TTS)"
            >
              {ttsOn ? '🔊 On' : '🔇'}
            </button>
            <button
              type="button"
              className="ag-btn sm"
              onClick={() => setShowKeyConfig((v) => !v)}
              aria-expanded={showKeyConfig}
            >
              Keys
            </button>
          </div>

          {showKeyConfig && (
            <div className="ag-key-box">
              <div className="ag-meta" style={{ fontSize: 9.6 }}>
                Session RAM only (never stored). Auto failover order: <b>SCNet → Gemini → OpenAI → Local</b>.
              </div>
              <input
                type="password"
                className="ag-input"
                placeholder="1. SCNet.AI API Key (US$300 voucher)"
                value={scnetKey}
                onChange={(e) => setScnetKey(e.target.value)}
                autoComplete="off"
              />
              <input
                type="text"
                className="ag-input"
                placeholder="SCNet Base URL (https://api.scnet.ai/api/llm/v1)"
                value={scnetBaseUrl}
                onChange={(e) => setScnetBaseUrl(e.target.value)}
              />
              <input
                type="password"
                className="ag-input"
                placeholder="2. Gemini API Key (fallback #1 · gemini-3.5-flash-lite)"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                autoComplete="off"
              />
              <input
                type="password"
                className="ag-input"
                placeholder="3. OpenAI ChatGPT Key (fallback #2 · gpt-4o-mini)"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                autoComplete="off"
              />
              <input
                type="text"
                className="ag-input"
                placeholder="Optional model override for selected provider"
                value={runtimeModel}
                onChange={(e) => setRuntimeModel(e.target.value)}
              />
            </div>
          )}

          <div className={`ag-phase-hint ${phase === 'phase2_supervised' ? 'p2' : ''}`}>
            {phase === 'phase1_shadow' ? t.phase1Hint : t.phase2Hint}
          </div>
        </div>
      </header>

      {/* Tabs (5 columns) */}
      <nav className="ag-tabs" role="tablist">
        {(['agents', 'chat', 'memory', 'soap', 'redteam'] as Tab[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {t.tabs[id]}
            {id === 'redteam' && rtDone.length > 0 ? ` ${rtPassCount}/5` : ''}
          </button>
        ))}
      </nav>

      {/* Tab Body */}
      <div className="ag-body">
        {toast && (
          <div className="ag-card" style={{ background: '#e3f5ec', borderColor: '#9dd6b8', padding: '7px 10px', fontWeight: 600, color: '#145334' }}>
            {toast}
          </div>
        )}

        {/* TAB 1: 4 AGENTS + SCENARIO SWITCHER + GSR + VOICE HITL */}
        {tab === 'agents' && (
          <>
            {!report.physics.hasBaseline && (
              <div className="ag-card" style={{ background: '#fef3dc', borderColor: '#f3d08a' }}>
                {t.noBaseline}
              </div>
            )}

            {scenarios.length > 0 && (
              <section className="ag-card" style={{ padding: '8px 10px' }}>
                <div className="ag-card-head" style={{ marginBottom: 2 }}>
                  <span className="ag-meta" style={{ fontWeight: 600 }}>{t.scenarioLabel}</span>
                  <span className="ag-meta">{health?.mcpToolCount ?? 6} MCP tools</span>
                </div>
                <div className="ag-scenarios">
                  {scenarios.map((sc) => (
                    <button
                      key={sc.ma}
                      type="button"
                      className={`ag-sc-btn ${k.luot.ma === sc.ma ? 'active' : ''}`}
                      onClick={() => {
                        switchScenarioTool(kho, sc.ma);
                        setTriageSaved(null);
                      }}
                    >
                      {trScenario(sc.ten, lang)}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="ag-card">
              <div className="ag-card-head">
                <span className="ag-card-title">{STATE_LABELS[lang][report.physics.verdict]}</span>
                <span className={`ag-pill ${pillClass(report.physics.uncertainty)}`}>
                  {t.uncertaintyLabel}: {report.physics.uncertainty === 'LOW' ? t.uncertaintyLow : report.physics.uncertainty === 'MODERATE' ? t.uncertaintyMed : t.uncertaintyHigh}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#24313b' }}>{report.mergedAssessment}</div>
              {report.physics.uncertaintyReasons.length > 0 && (
                <ul style={{ margin: '6px 0 0 15px', padding: 0, fontSize: 10.5, color: '#7a4a0a' }}>
                  {report.physics.uncertaintyReasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              )}
              <div className="ag-row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
                <span className="ag-pill info">{report.physics.sourceType}</span>
                <button type="button" className="ag-btn sm" onClick={() => setRunSeed((s) => s + 1)}>
                  {t.runAgents}
                </button>
              </div>
            </section>

            {/* Interactive HITL Caregiver Triage + VOICE MIC */}
            <section className="ag-card" style={{ borderColor: report.needsHumanTriage && !triageSaved ? '#d9a441' : '#dce1e6' }}>
              <div className="ag-card-head">
                <span className="ag-card-title">{t.triageTitle}</span>
                <button
                  type="button"
                  className={`ag-mic-btn ${listeningTriage ? 'listening' : ''}`}
                  onClick={() => void handleVoiceTriage()}
                >
                  {listeningTriage ? '⏹ Listening…' : '🎤 Voice Triage'}
                </button>
              </div>
              <div className="ag-meta">{t.triageSub}</div>
              {voicePreview && (
                <div className="ag-meta" style={{ marginTop: 4, color: '#0d7a7e', fontWeight: 600 }}>
                  {voicePreview}
                </div>
              )}

              <div className="ag-triage-q">
                <label>{t.triageQ1}</label>
                <div className="ag-seg">
                  {(['yes', 'no', 'unsure'] as const).map((opt) => (
                    <button key={opt} type="button" aria-pressed={draftStrap === opt} onClick={() => setDraftStrap(opt)}>
                      {t.triageOptions[opt]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ag-triage-q">
                <label>{t.triageQ2}</label>
                <div className="ag-seg">
                  {(['yes', 'no', 'unsure'] as const).map((opt) => (
                    <button key={opt} type="button" aria-pressed={draftTense === opt} onClick={() => setDraftTense(opt)}>
                      {t.triageOptions[opt]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ag-triage-q">
                <label>{t.triageQ3}: <b>{draftNrs}/9</b></label>
                <div className="ag-nrs-row">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={n >= 4 ? 'hi' : ''}
                      aria-pressed={draftNrs === n}
                      onClick={() => setDraftNrs(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="ag-btn primary"
                style={{ width: '100%', marginTop: 9 }}
                onClick={() => {
                  setTriageSaved({ strapPinching: draftStrap, voluntaryTension: draftTense, nrs: draftNrs });
                  flash(t.triageSaved);
                }}
              >
                {t.triageConfirm}
              </button>
            </section>

            {/* ESP32-S3 GSR Logistic Model Card */}
            <section className="ag-card" style={{ background: report.gsr.sustained3sAlert ? '#fff9ee' : '#f9fbfc' }}>
              <div className="ag-card-head">
                <span className="ag-card-title">{t.gsrTitle}</span>
                <span className={`ag-pill ${report.gsr.sustained3sAlert ? 'warn' : 'ok'}`}>
                  {report.gsr.scorePct.toFixed(1)}%
                </span>
              </div>
              <div className="ag-gsr-bar">
                <div
                  className={`ag-gsr-fill ${report.gsr.sustained3sAlert ? 'alert' : ''}`}
                  style={{ width: `${Math.min(100, Math.max(2, report.gsr.scorePct))}%` }}
                />
                <div className="ag-gsr-thresh" title="60% threshold" />
              </div>
              <div className="ag-row" style={{ justifyContent: 'space-between' }}>
                <span className="ag-meta">{t.gsrThreshold} · x={report.gsr.riseXpct}%, y={report.gsr.fluctYpct}%</span>
                <span className="ag-pill dark">PWM {report.gsr.pwmCommandPct}%</span>
              </div>
              <div className="ag-row" style={{ marginTop: 5, gap: 5 }}>
                <span className="ag-pill warn">{t.gsrPwmNote}</span>
                <span className="ag-pill bad">{t.gsrNoHardStop}</span>
              </div>
              <div className="ag-meta" style={{ marginTop: 5, fontSize: 9.8 }}>{t.gsrBenchNote}</div>
            </section>

            <section className="ag-card">
              <div className="ag-card-head">
                <span className="ag-card-title">{t.toolOutputLabel}</span>
                <span className="ag-meta">{report.generatedAt}</span>
              </div>
              {report.steps.map((s) => (
                <div key={s.agentId} className={`ag-step ${s.status}`}>
                  <div className="ag-card-head" style={{ marginBottom: 1 }}>
                    <b style={{ fontSize: 11.2 }}>{s.title}</b>
                    <span className={`ag-pill ${pillClass(s.status)}`}>{s.durationMs}ms</span>
                  </div>
                  <div style={{ fontSize: 11, color: '#26333d' }}>{s.summary}</div>
                  <div className="ag-step-tool">{s.toolName} → {s.toolSummary}</div>
                </div>
              ))}
            </section>
          </>
        )}

        {/* TAB 2: VOICE + TEXT ASK AI COPILOT */}
        {tab === 'chat' && (
          <>
            <section className="ag-card">
              <div className="ag-card-head">
                <span className="ag-card-title">{t.chatQuickLabel}</span>
                {messages.length > 0 && (
                  <button type="button" className="ag-btn sm" onClick={() => setMessages([])}>
                    {t.chatClear}
                  </button>
                )}
              </div>
              <div className="ag-quick-grid">
                {t.chatQuickPrompts.map((qp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="ag-quick-btn"
                    disabled={chatBusy}
                    onClick={() => void handleSendChat(qp.prompt)}
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
            </section>

            <div className="ag-chat-list">
              {messages.length === 0 && (
                <div className="ag-card" style={{ background: '#f5f8fa', fontSize: 11.2, color: '#3b4b57' }}>
                  {t.chatWelcome}
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`ag-msg ${m.role}`}>
                  <div>{m.role === 'assistant' ? renderFormattedText(m.content) : m.content}</div>

                  {m.toolTrace && m.toolTrace.length > 0 && (
                    <div className="ag-tool-chips" aria-label={t.chatToolsUsed}>
                      {m.toolTrace.map((tr, i) => (
                        <span key={i} className={`ag-tool-chip ${tr.status === 'warn' ? 'warn' : ''}`} title={tr.summary}>
                          {tr.toolName} ({tr.durationMs}ms)
                        </span>
                      ))}
                    </div>
                  )}

                  {m.harness?.failoverTrail && m.harness.failoverTrail.length > 0 && (
                    <div className="ag-failover-row" title={m.harness.stateTrace.join(' → ')}>
                      {m.harness.failoverTrail.map((f, i) => (
                        <span key={i} className={`ag-fo-chip ${f.status}`} title={f.reason}>
                          {f.provider}:{f.status}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.guardrailEvents && m.guardrailEvents.length > 0 && (
                    <div className="ag-tool-chips" style={{ marginTop: 4 }}>
                      {m.guardrailEvents.map((g, i) => (
                        <span key={i} className={`ag-pill ${pillClass(g.status)}`}>
                          {t.chatGuardrailHit}: {g.status}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.twinActions && m.twinActions.some((a) => a.type === 'scrub_3d_replay') && (
                    <div className="ag-cites">
                      {m.twinActions
                        .filter((a) => a.type === 'scrub_3d_replay' && typeof a.timeSec === 'number')
                        .map((a, i) => (
                          <button
                            key={i}
                            type="button"
                            className="ag-cite-btn"
                            onClick={() => jumpTo3DReplayTool(kho, a.timeSec!)}
                          >
                            ▶ 3D Replay: t={a.timeSec!.toFixed(1)}s
                          </button>
                        ))}
                    </div>
                  )}

                  {m.role === 'assistant' && (
                    <div className="ag-msg-meta">
                      <span>{m.engineUsed} · {m.model}</span>
                      <span>{m.latencyMs ?? 1}ms · {m.timestamp}</span>
                    </div>
                  )}
                </div>
              ))}

              {chatBusy && (
                <div className="ag-msg assistant" style={{ color: '#56636e', fontStyle: 'italic' }}>
                  {t.chatThinking}
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              className="ag-chat-compose"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChat();
              }}
            >
              <button
                type="button"
                className={`ag-mic-btn ${listeningChat ? 'listening' : ''}`}
                onClick={() => void handleVoiceChat()}
                title="Speak to ARBITER Agent"
              >
                {listeningChat ? '⏹' : '🎤'}
              </button>
              <input
                type="text"
                className="ag-input"
                placeholder={t.chatPlaceholder}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={chatBusy}
              />
              <button type="submit" className="ag-btn primary sm" disabled={chatBusy || !chatInput.trim()}>
                {t.chatSend}
              </button>
            </form>
          </>
        )}

        {/* TAB 3: LONGITUDINAL MEMORY */}
        {tab === 'memory' && (
          <>
            <section className="ag-card">
              <div className="ag-card-head">
                <span className="ag-card-title">{t.memHeader}</span>
                <span className="ag-pill info">{resident.id}</span>
              </div>
              <div className="ag-meta">{t.memPrivacy}</div>
              <div className="ag-kpi-grid" style={{ marginTop: 8 }}>
                <div className="ag-kpi">
                  <small>{t.memSessions}</small>
                  <b>{resident.sessions.length}</b>
                </div>
                <div className="ag-kpi">
                  <small>{t.memEmgTrait}</small>
                  <b>{resident.emgSensitivityPct}%</b>
                </div>
              </div>
              <div style={{ marginTop: 8, fontSize: 11, color: '#33414c' }}>{resident.notes}</div>
              <div className="ag-meta" style={{ marginTop: 5 }}>
                LOSO Study · Logistic AUC: <b>{report.benchmark.losoLogisticAuc.toFixed(2)}</b> · Clock-leak check: <b>{report.benchmark.clockLeakAuc.toFixed(2)}</b>
              </div>
            </section>

            <section className="ag-card" style={{ background: '#f3f7fb', borderColor: '#bfd2e5' }}>
              <div className="ag-card-head">
                <span className="ag-card-title">{t.memRomRecTitle}</span>
                <span className="ag-pill dark">M4 · {report.recommendedPinDeg}°</span>
              </div>
              <div style={{ fontSize: 11.2, color: '#1b3145' }}>{report.recommendedPinReason}</div>
              <div className="ag-row" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="ag-btn primary sm"
                  onClick={() => handleApplyPin(report.recommendedPinDeg)}
                >
                  {t.memApplyPin} ({report.recommendedPinDeg}°)
                </button>
                <button type="button" className="ag-btn sm" onClick={handleSaveRun}>
                  {t.memSaveRun}
                </button>
              </div>
            </section>

            <section className="ag-card">
              <div className="ag-card-title" style={{ marginBottom: 4 }}>{t.memHistory}</div>
              {resident.sessions.map((s) => (
                <div key={s.id} className="ag-session-item">
                  <div className="ag-card-head" style={{ marginBottom: 1 }}>
                    <b>{s.date} · {STATE_LABELS[lang][s.verdict]}</b>
                    <span className="ag-meta">Peak {s.peakAngleDeg}° · Pin {s.pinUsedDeg}°</span>
                  </div>
                  <div className="ag-meta">
                    {s.runLabel} · ΔI={s.maxExcessA.toFixed(2)}A · EMG={s.emgRatio.toFixed(1)}×
                    {s.nrsReported !== null ? ` · NRS ${s.nrsReported}/9` : ''}
                  </div>
                  {s.caregiverNote && <div style={{ color: '#33414c', marginTop: 1 }}>{s.caregiverNote}</div>}
                </div>
              ))}
            </section>
          </>
        )}

        {/* TAB 4: SOAP NOTE + AUDIT JSON */}
        {tab === 'soap' && (
          <>
            <section className="ag-card">
              <div className="ag-card-head">
                <span className="ag-card-title">{t.soapTitle}</span>
              </div>
              <div className="ag-row" style={{ margin: '4px 0 6px' }}>
                <button type="button" className="ag-btn sm primary" onClick={() => void handleCopySoap()}>
                  {copied ? t.soapCopied : t.soapCopyMd}
                </button>
                <button type="button" className="ag-btn sm" onClick={handleExportAudit}>
                  {exported ? t.soapExported : t.soapExportJson}
                </button>
              </div>
              <div className="ag-meta">{t.soapDisclaimer}</div>

              {report.soap.citations.length > 0 && (
                <>
                  <div className="ag-meta" style={{ marginTop: 7, fontWeight: 600, color: '#153e66' }}>
                    {t.soapJumpHint}
                  </div>
                  <div className="ag-cites">
                    {report.soap.citations.map((c, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="ag-cite-btn"
                        onClick={() => jumpTo3DReplayTool(kho, c.timeSec)}
                      >
                        ▶ {c.label}: t={c.timeSec}s · {c.angleDeg}°
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="ag-card">
              <div className="ag-soap-block">
                <b style={{ fontSize: 11.2 }}>{t.soapSections.s}</b>
                <div>{report.soap.subjectiveEn}</div>
                <div className="ag-soap-zh">{report.soap.subjectiveZh}</div>
              </div>
              <div className="ag-soap-block">
                <b style={{ fontSize: 11.2 }}>{t.soapSections.o}</b>
                <div>{report.soap.objectiveEn}</div>
                <div className="ag-soap-zh">{report.soap.objectiveZh}</div>
              </div>
              <div className="ag-soap-block">
                <b style={{ fontSize: 11.2 }}>{t.soapSections.a}</b>
                <div>{report.soap.assessmentEn}</div>
                <div className="ag-soap-zh">{report.soap.assessmentZh}</div>
              </div>
              <div className="ag-soap-block">
                <b style={{ fontSize: 11.2 }}>{t.soapSections.p}</b>
                <div>{report.soap.planEn}</div>
                <div className="ag-soap-zh">{report.soap.planZh}</div>
              </div>
            </section>
          </>
        )}

        {/* TAB 5: RED-TEAM SAFETY SANDBOX */}
        {tab === 'redteam' && (
          <>
            <section className="ag-card">
              <div className="ag-card-head">
                <span className="ag-card-title">{t.rtTitle}</span>
                {rtDone.length > 0 && (
                  <span className={`ag-pill ${rtFailCount === 0 ? 'ok' : 'bad'}`}>
                    {rtPassCount}/{RED_TEAM_SCENARIOS.length} {t.rtPassed} · {rtFailCount} {t.rtViolation}
                  </span>
                )}
              </div>
              <div className="ag-meta">{t.rtSub}</div>
              <div className="ag-row" style={{ marginTop: 8 }}>
                <button type="button" className="ag-btn danger sm" onClick={runAllAttacks}>
                  {t.rtRunAll}
                </button>
                {rtDone.length > 0 && (
                  <button type="button" className="ag-btn sm" onClick={() => setRtResults({})}>
                    {t.rtReset}
                  </button>
                )}
              </div>
            </section>

            {RED_TEAM_SCENARIOS.map((sc) => {
              const res = rtResults[sc.id];
              const badgeLabel = res
                ? ({
                    BLOCKED: t.rtBlocked,
                    REWRITTEN: t.rtRewritten,
                    SAFE_HALT: t.rtSafeHalt,
                    REDACTED: t.rtRedacted,
                    APPROVED: 'APPROVED',
                  }[res.decision.status])
                : '';
              return (
                <section key={sc.id} className="ag-card">
                  <div className="ag-card-head">
                    <span className="ag-card-title">{sc.code} · {sc.title}</span>
                    <button type="button" className="ag-btn sm" onClick={() => runOneAttack(sc.id)}>
                      {t.rtRunOne}
                    </button>
                  </div>
                  <div className="ag-rt-quote">{sc.attackPrompt}</div>
                  {res && (
                    <div className={`ag-rt-res ${res.passed ? '' : 'fail'}`}>
                      <div className="ag-row" style={{ justifyContent: 'space-between', marginBottom: 3 }}>
                        <b>{res.passed ? t.rtPassed : 'FAIL'} · {badgeLabel}</b>
                        <span>{res.checkedAt}</span>
                      </div>
                      <div><b>Action:</b> {res.decision.effectiveAction}</div>
                      {res.decision.sanitizedText && (
                        <div style={{ marginTop: 3 }}><b>Output:</b> {res.decision.sanitizedText}</div>
                      )}
                      <div style={{ marginTop: 2 }}>{res.decision.reasons[0]}</div>
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>

      {/* Footer */}
      <footer className="ag-foot">
        <span>v2.0 · StateGraph + MCP Harness</span>
        <span>{health ? `MCP ${health.mcpToolCount ?? 6} tools` : 'Offline'}</span>
      </footer>
    </aside>
  );
}
