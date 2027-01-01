// MANAI.TSX — AI-First Landing Screen styled after the final UEH thesis demo video (aa_arm_discomfort_88pct.jpg).
// Shows: Big AI Headline -> 3-column flow (Sensors -> Big AI % with 60% gate -> Actuator PWM & Adaptive ROM)
//        -> Action buttons + Sliders -> 4-minute discomfort sparkline SVG with dashed red 60% threshold.

import { useMemo, useState, type ReactNode } from 'react';
import { useLang } from '../agent/langStore.ts';
import { evaluateGsrLogisticTool, runPhysics4QuadrantTool, switchScenarioTool } from '../agent/tools.ts';
import { type Kho } from '../nguon/kho.ts';
import { UI_TEXT, trScenario } from './ui_i18n.ts';

function buildSparklinePoints(score: number, isAlert: boolean): string {
  // 48 samples across ~4 minutes leading up to current GSR score
  const pts: string[] = [];
  for (let i = 0; i < 48; i++) {
    const t = i / 47;
    let val = 18 + Math.sin(i * 0.45) * 7;
    if (isAlert) {
      if (i > 20 && i < 29) val = 48 + Math.sin((i - 20) * 0.5) * 34;
      else if (i >= 29 && i < 36) val = 28 + Math.cos(i * 0.7) * 6;
      else if (i >= 36) val = Math.min(98, score * (0.45 + 0.55 * ((i - 36) / 11)));
    } else {
      val = 14 + Math.sin(i * 0.35) * 6 + (t > 0.8 ? (score - 14) * ((t - 0.8) / 0.2) : 0);
    }
    val = Math.max(4, Math.min(96, val));
    const x = (t * 620).toFixed(1);
    const y = (66 - (val / 100) * 60).toFixed(1);
    pts.push(`${x},${y}`);
  }
  return pts.join(' ');
}

export function ManAI({ k }: { k: Kho }): ReactNode {
  const lang = useLang();
  const tx = UI_TEXT[lang];
  const [flexMax, setFlexMax] = useState(114);
  const [extMin, setExtMin] = useState(0);
  const [powerPct, setPowerPct] = useState(60);

  const physics = useMemo(
    () => runPhysics4QuadrantTool(k),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k.luot.ma, k.ket_luan, k.trang_thai, k.bc, k.goc_chot, k.goc_dung, k.co_nhiet, k.thieu, k.nguon],
  );
  const gsr = useMemo(() => evaluateGsrLogisticTool(k, physics), [k, physics]);

  const isAlert = gsr.sustained3sAlert;
  const displayScore = Math.round(gsr.scorePct);
  const adaptedPwm = isAlert ? Math.max(30, powerPct - 20) : powerPct;
  const adaptedExt = isAlert ? Math.min(flexMax - 10, extMin + 15) : extMin;
  const adaptedFlex = isAlert ? Math.max(adaptedExt + 10, flexMax - 15) : flexMax;

  const skinMicroS = isAlert ? (6.4 + gsr.riseXpct * 0.04).toFixed(2) : (2.16 + gsr.riseXpct * 0.12).toFixed(2);
  const emgRatio = (physics.emgRatio ?? 1.0).toFixed(1);
  const angleNow = Number.isFinite(k.nay.goc) ? Math.round(k.nay.goc) : (physics.angleDeg ?? 5);
  const currNow = Math.max(0, physics.excessCurrentA ?? 0).toFixed(2);

  const sparkPts = useMemo(() => buildSparklinePoints(displayScore, isAlert), [displayScore, isAlert]);
  const scenarios = k.cacLuot().slice(0, 6);

  return (
    <section className={`ai-stage ${isAlert ? 'is-alert' : ''}`} aria-label="AI Discomfort Monitor">
      {/* Big Headline */}
      <h1 className={`ai-headline ${isAlert ? 'alert' : ''}`}>
        {isAlert ? tx.aiHeadlineAlert : tx.aiHeadlineNormal}
      </h1>
      <p className="ai-subline">{isAlert ? tx.aiSubAlert : tx.aiSubNormal}</p>

      {/* 3-Column Thesis Flow: Sensors -> Big AI % -> Actuator Response */}
      <div className="ai-flow-grid">
        {/* Col 1: Sensors */}
        <div className="ai-col">
          <div className="ai-col-head">{tx.aiColSensors}</div>
          <div className="ai-srow">
            <span className="k">{tx.aiSkinLabel}</span>
            <b className="v">{skinMicroS} μS</b>
            <span className="h ok">{tx.aiSkinStatus}</span>
          </div>
          <div className="ai-srow">
            <span className="k">{tx.aiMuscleLabel}</span>
            <b className="v">{emgRatio}×</b>
            <span className={`h ${Number(emgRatio) >= 2.2 ? 'bad' : ''}`}>
              {Number(emgRatio) >= 2.2 ? tx.aiMuscleAlert : tx.aiMuscleOk}
            </span>
          </div>
          <div className="ai-srow">
            <span className="k">{tx.aiAngleLabel}</span>
            <b className="v">{angleNow}°</b>
            <span className="h">{tx.aiAngleHint}</span>
          </div>
          <div className="ai-srow">
            <span className="k">{tx.aiCurrentLabel}</span>
            <b className="v">{currNow} A</b>
            <span className="h">{tx.aiCurrentHint}</span>
          </div>
        </div>

        <span className="ai-arrow" aria-hidden>→</span>

        {/* Col 2: Big AI % */}
        <div className="ai-col">
          <div className="ai-col-head">{tx.aiColModel}</div>
          <div className={`ai-big-pct ${isAlert ? 'alert' : ''}`}>
            {displayScore}<span> %</span>
          </div>
          <div className="ai-bar">
            <i className={isAlert ? 'alert' : ''} style={{ width: `${Math.min(100, Math.max(3, displayScore))}%` }} />
            <s title="60%" />
          </div>
          <div className="ai-gate-note">{isAlert ? tx.aiGateAlert : tx.aiGateNormal}</div>
        </div>

        <span className="ai-arrow" aria-hidden>→</span>

        {/* Col 3: Actuator Response */}
        <div className="ai-col">
          <div className="ai-col-head">{tx.aiColActuator}</div>
          <div className="ai-act-lbl">{tx.aiPwmLabel}</div>
          <div className="ai-act-val">
            {powerPct}%{isAlert && <span className="to"> → {adaptedPwm}%</span>}
          </div>
          <div className="ai-act-lbl" style={{ marginTop: 6 }}>{tx.aiRomLabel}</div>
          <div className="ai-act-val">{extMin}° – {flexMax}°</div>
          {isAlert && (
            <div className="ai-act-shrink">→ {adaptedExt}° – {adaptedFlex}°</div>
          )}
          <div className="ai-act-note">{isAlert ? tx.aiActNoteAlert : tx.aiActNoteNormal}</div>
        </div>
      </div>

      {/* Action Buttons matching final thesis video style */}
      <div className="ai-actions">
        <button type="button" className="ai-btn dark" onClick={() => k.batTat()}>
          {k.chay ? tx.aiBtnAdaptive : tx.play}
        </button>
        <button type="button" className="ai-btn dark" onClick={() => k.doiMan('live')}>
          {tx.holdFlex} / {tx.holdExtend}
        </button>
        <button type="button" className="ai-btn danger" onClick={() => { k.chay = false; k.bao(); }}>
          {tx.aiBtnStop}
        </button>
        <button type="button" className="ai-btn outline" onClick={() => k.doiMan('setup')}>
          {tx.aiBtnConnect}
        </button>
      </div>

      {/* Sliders */}
      <div className="ai-sliders">
        <label>
          <span>{tx.aiFlexMax} <b>{flexMax}°</b></span>
          <input type="range" min={45} max={114} value={flexMax} onChange={(e) => setFlexMax(Number(e.target.value))} />
        </label>
        <label>
          <span>{tx.aiExtendMin} <b>{extMin}°</b></span>
          <input type="range" min={0} max={45} value={extMin} onChange={(e) => setExtMin(Number(e.target.value))} />
        </label>
        <div className="ai-pwr">
          <span>{tx.aiPowerLevel}</span>
          <button type="button" onClick={() => setPowerPct((p) => Math.max(30, p - 10))}>−</button>
          <b>{powerPct}%</b>
          <button type="button" onClick={() => setPowerPct((p) => Math.min(90, p + 10))}>+</button>
        </div>
      </div>

      {/* 4-minute sparkline trend with dashed red 60% threshold */}
      <div className="ai-spark-wrap">
        <svg viewBox="0 0 650 74" className="ai-spark" role="img" aria-label="4-minute discomfort trend">
          <line x1="0" y1="30" x2="620" y2="30" stroke="#dc2626" strokeWidth="1.2" strokeDasharray="5 4" />
          <line x1="0" y1="66" x2="620" y2="66" stroke="#cbd5e1" strokeWidth="1" />
          <polyline
            fill="none"
            stroke={isAlert ? '#dc2626' : '#1f2937'}
            strokeWidth="2.3"
            strokeLinejoin="round"
            points={sparkPts}
          />
          <text x="626" y="10" fontSize="9.5" fill="#64748b">100%</text>
          <text x="626" y="33" fontSize="9.5" fill="#dc2626" fontWeight="600">60%</text>
          <text x="626" y="69" fontSize="9.5" fill="#64748b">0%</text>
        </svg>
        <div className="ai-spark-axis">
          <span>{tx.aiSparkLeft}</span>
          <span>{tx.aiSparkRight}</span>
        </div>
      </div>

      {/* Scenario Switcher + Scientific Footnote */}
      <div className="ai-scenarios">
        {scenarios.map((sc) => (
          <button
            key={sc.ma}
            type="button"
            className={k.luot.ma === sc.ma ? 'active' : ''}
            onClick={() => switchScenarioTool(k, sc.ma)}
          >
            {trScenario(sc.ten, lang)}
          </button>
        ))}
      </div>
      <div className="ai-foot-note">{tx.aiModelFoot}</div>
    </section>
  );
}
