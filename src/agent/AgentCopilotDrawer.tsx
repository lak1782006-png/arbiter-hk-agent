// AGENTCOPILOTDRAWER.TSX — Collapsible Right-Side Clinical Supervisor Drawer v1.0 (Kore AI · OC-SS-1299).
// Mounted as a fixed overlay outside #canh / .vo-lop so 3D Digital Twin measurements remain untouched.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dungKho, kho } from '../nguon/kho.ts';
import './agent.css';
import { COPY, LANG_LABELS, STATE_LABELS, type Lang } from './i18n.ts';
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
  const [open, setOpen] = useState(true);
  const [lang, setLang] = useState<Lang>('en');
  const [phase, setPhase] = useState<OperatingPhase>('phase1_shadow');
  const [tab, setTab] = useState<Tab>('agents');
  const [profiles, setProfiles] = useState<ResidentProfile[]>(() => loadProfiles());
  const [residentId, setResidentId] = useState<string>('RCHE-N2');
  const [runSeed, setRunSeed] = useState(0);

  // Backend health & session-RAM-only provider config
  const [health, setHealth] = useState<AgentHealthInfo | null>(null);
  const [providerMode, setProviderMode] = useState<ProviderMode>('auto');
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [runtimeApiKey, setRuntimeApiKey] = useState('');
  const [runtimeBaseUrl, setRuntimeBaseUrl] = useState('');
  const [runtimeModel, setRuntimeModel] = useState('');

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

  // Re-run 4-agent pipeline deterministically when scenario/baseline/phase/triage/resident changes
  const report = useMemo(
    () => runMultiAgentPipeline(k, resident, phase, triageSaved, lang),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k.luot.ma, k.ket_luan, k.trang_thai, k.bc, k.goc_chot, k.goc_dung, k.co_nhiet, k.thieu, k.nguon, resident, phase, triageSaved, lang, runSeed],
  );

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
        runtimeApiKey: runtimeApiKey.trim() || undefined,
        runtimeBaseUrl: runtimeBaseUrl.trim() || undefined,
        runtimeModel: runtimeModel.trim() || undefined,
      },
    });

    setMessages((prev) => [...prev, reply]);
    setChatBusy(false);

    // Apply validated Digital Twin actions emitted by the tool loop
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
  const liveReady = Boolean(health?.providers.gemini || health?.providers.scnet || runtimeApiKey.trim());

  if (!open) {
    return (
      <button
        type="button"
        className="ag-toggle"
        onClick={() => setOpen(true)}
        aria-label="Open ARBITER AI Agent Supervisor v1.0"
      >
        <span className="ag-dot" />
        <span>{t.toggleOpen}</span>
        <span className="ag-badge">Kore AI</span>
      </button>
    );
  }

  return (
    <aside className="ag-drawer" aria-label="ARBITER Multi-Agent Clinical Supervisor v1.0">
      {/* Header */}
      <header className="ag-head">
        <div className="ag-head-top">
          <div className="ag-brand">
            <span className="ag-badge">Kore AI · OC-SS-1299</span>
            <span className="ag-title">ARBITER Agent v1</span>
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

          {/* v1.0 Engine Status Bar */}
          <div className="ag-engine-bar">
            <span
              className={`ag-health-dot ${health ? '' : 'offline'}`}
              title={health ? `API v${health.version} online` : 'Static fallback mode'}
            />
            <span className="ag-meta" style={{ fontWeight: 600 }}>{t.engineBarLabel}:</span>
            <select
              className="ag-select"
              aria-label={t.engineBarLabel}
              value={providerMode}
              onChange={(e) => setProviderMode(e.target.value as ProviderMode)}
              style={{ padding: '2px 6px', fontSize: 10.6 }}
            >
              <option value="auto">{t.engineModes.auto} ({liveReady ? 'Live' : 'Local'})</option>
              <option value="gemini">{t.engineModes.gemini}{health?.providers.gemini ? ' ✓' : ''}</option>
              <option value="scnet">{t.engineModes.scnet}{health?.providers.scnet ? ' ✓' : ''}</option>
              <option value="local">{t.engineModes.local}</option>
            </select>
            <button
              type="button"
              className="ag-btn sm"
              onClick={() => setShowKeyConfig((v) => !v)}
              aria-expanded={showKeyConfig}
            >
              {t.engineConfigBtn}
            </button>
          </div>

          {showKeyConfig && (
            <div className="ag-key-box">
              <div className="ag-meta" style={{ fontSize: 9.8 }}>{t.engineKeyHint}</div>
              <input
                type="password"
                className="ag-input"
                placeholder={t.engineKeyPlaceholder}
                value={runtimeApiKey}
                onChange={(e) => setRuntimeApiKey(e.target.value)}
                autoComplete="off"
              />
              {providerMode === 'scnet' && (
                <input
                  type="text"
                  className="ag-input"
                  placeholder={t.engineBasePlaceholder}
                  value={runtimeBaseUrl}
                  onChange={(e) => setRuntimeBaseUrl(e.target.value)}
                />
              )}
              <input
                type="text"
                className="ag-input"
                placeholder={t.engineModelPlaceholder}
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

      {/* Tabs (5 columns in v1.0) */}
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

        {/* TAB 1: 4 AGENTS + SCENARIO SWITCHER + GSR LOGISTIC MODEL */}
        {tab === 'agents' && (
          <>
            {!report.physics.hasBaseline && (
              <div className="ag-card" style={{ background: '#fef3dc', borderColor: '#f3d08a' }}>
                {t.noBaseline}
              </div>
            )}

            {/* Quick Scenario Switcher */}
            {scenarios.length > 0 && (
              <section className="ag-card" style={{ padding: '8px 10px' }}>
                <div className="ag-card-head" style={{ marginBottom: 2 }}>
                  <span className="ag-meta" style={{ fontWeight: 600 }}>{t.scenarioLabel}</span>
                  <span className="ag-meta">{k.luot.ten}</span>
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
                      {sc.ten}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Verdict Summary */}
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

            {/* v1.0 Embedded ESP32-S3 GSR Logistic Model Card */}
            <section className="ag-card" style={{ background: report.gsr.sustained3sAlert ? '#fff9ee' : '#f9fbfc' }}>
              <div className="ag-card-head">
                <span className="ag-card-title">{t.gsrTitle}</span>
                <span className={`ag-pill ${report.gsr.sustained3sAlert ? 'warn' : 'ok'}`}>
                  {report.gsr.scorePct.toFixed(1)}%
                </span>
              </div>
              <div className="ag-gsr-bar" aria-label="GSR discomfort evidence score">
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

            {/* 4-Step Agent Reasoning Trace */}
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

            {/* Interactive HITL Caregiver Triage */}
            <section className="ag-card" style={{ borderColor: report.needsHumanTriage && !triageSaved ? '#d9a441' : '#dce1e6' }}>
              <div className="ag-card-head">
                <span className="ag-card-title">{t.triageTitle}</span>
                {triageSaved && <span className="ag-pill ok">MERGED</span>}
              </div>
              <div className="ag-meta">{t.triageSub}</div>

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
          </>
        )}

        {/* TAB 2: CONVERSATIONAL AI AGENT COPILOT (v1.0) */}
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

        {/* TAB 4: SOAP NOTE + CLICKABLE 3D CITATIONS + AUDIT JSON EXPORT */}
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
        <span>{t.engineBadge}</span>
        <span>{health ? `API v${health.version}` : 'Offline'}</span>
      </footer>
    </aside>
  );
}
