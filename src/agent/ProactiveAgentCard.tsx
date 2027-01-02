// PROACTIVEAGENTCARD.TSX — Proactive clinical interrupt, 1-question guided check-in,
// 1-click 3D evidence replay, shift handover, and next-session recall (ARBITER v4.0).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Kho } from '../nguon/kho.ts';
import type { Lang } from './i18n.ts';
import { MicIcon, StopIcon } from './Icons.tsx';
import type { ResidentProfile } from './memory.ts';
import type { OrchestratorReport, TriageInput } from './orchestrator.ts';
import { isRecordingActive } from './adapter.ts';
import { parseVoiceTriage, requestMicPermission, startSpeechRecognition } from './voice.ts';

export interface ActiveIncident {
  key: string;
  kind: 'gsr' | 'emg_hold' | 'stall' | 'overext' | 'uncertain' | 'sensor_fault';
}

export function detectActiveIncident(k: Kho): ActiveIncident | null {
  if (k.thieu) {
    return { key: `${k.nguon}|${k.luot.ma}|fault:${k.thieu}`, kind: 'sensor_fault' };
  }
  if (k.sl.cuoi?.kho_chiu) {
    return { key: `${k.nguon}|${k.luot.ma}|gsr`, kind: 'gsr' };
  }
  if (k.sl.tt.ly_do === 4) {
    return { key: `${k.nguon}|${k.luot.ma}|emg_hold`, kind: 'emg_hold' };
  }
  if ((k.man === 'live' || k.man === 'replay') && k.trang_thai === 'da chot') {
    if (k.ket_luan === 'KET CO KHI') return { key: `${k.nguon}|${k.luot.ma}|stall`, kind: 'stall' };
    if (k.ket_luan === 'KEO QUA MUC') return { key: `${k.nguon}|${k.luot.ma}|overext`, kind: 'overext' };
    if (k.ket_luan === 'CHUA RO') return { key: `${k.nguon}|${k.luot.ma}|uncertain`, kind: 'uncertain' };
  }
  return null;
}

const COPY = {
  en: {
    interruptTag: 'Proactive check-in',
    titles: {
      gsr: 'Discomfort cue noticed',
      emg_hold: 'Sustained muscle tension',
      stall: 'Unexpected mechanical stall',
      overext: 'Past comfort angle limit',
      uncertain: 'Sensors need your input',
      sensor_fault: 'Sensor signal missing',
    },
    bodies: {
      gsr: 'Skin response rose above 60%. I need a quick check to confirm whether the resident is uncomfortable.',
      emg_hold: 'Muscle stayed tense for over 5 s. Is this intentional exercise or guarding against discomfort?',
      stall: 'Actuator drew high current without moving. Check frame clearance before continuing.',
      overext: 'Elbow moved past the relaxed comfort zone. Confirm comfort and ROM limit.',
      uncertain: 'Load and muscle rose near the boundary — sensors alone cannot tell the cause.',
      sensor_fault: 'A required sensor stopped reporting. I cannot safely declare Normal until restored.',
    },
    machineLabel: 'Actual state',
    machineSim: 'Simulation active · no hardware connected',
    machineSoft: (pwm: number, trim: number) => `PWM softened to ${pwm}% · ROM −${trim}°/end (no hard stop)`,
    machineLive: 'Hardware live · independent M4 pin & E-Stop active',
    checkTogether: 'Check together',
    showMoment: '▶ Show exact 3D moment',
    close: 'Close',
    stepOf: (n: number) => `Quick check · ${n} / 3`,
    q1: 'Is the strap pinching or rubbing skin?',
    q2: 'Is the resident tensing on purpose?',
    q3: 'How uncomfortable does it feel right now?',
    yes: 'Yes',
    no: 'No',
    unsure: 'Not sure',
    speak: 'Voice',
    stopVoice: 'Stop',
    nrsMin: '0 None',
    nrsMid: '4+ Review',
    nrsMax: '9 Severe',
    back: 'Back',
    handoverTag: 'Shift handover ready',
    handoverTitle: 'Summary saved for your review',
    bEvidence: 'Evidence',
    bReport: 'Resident report',
    bNext: 'Next step',
    saveHandover: 'Save handover',
    saved: 'Saved ✓',
    copyHandover: 'Copy for caregiver',
    copied: 'Copied ✓',
    done: 'Done',
    recallTag: 'Shift memory',
    recallTitle: (name: string) => `Welcome back · ${name}`,
    recallPrompt: 'Has this been checked today before starting?',
    recallChecked: 'Yes, checked',
    recallFlag: 'Needs review',
    evLabel: '3D Evidence frozen',
    evReturn: '← Return to check-in',
    simLabel: '[SIM]',
  },
  zh: {
    interruptTag: '主動介入提醒',
    titles: {
      gsr: '偵測到不適跡象',
      emg_hold: '肌肉持續繃緊',
      stall: '偵測到機械卡阻',
      overext: '已超出舒適角度範圍',
      uncertain: '感測器需要您的協助',
      sensor_fault: '感測訊號中斷',
    },
    bodies: {
      gsr: '皮電反應持續超過 60%，請花幾秒確認院友是否感到不適。',
      emg_hold: '肌肉持續用力超過 5 秒，請問是主動訓練還是不適保護？',
      stall: '推桿有電流但未移動，請先檢查支架是否卡住。',
      overext: '手肘已超過平常舒適範圍，請確認不適感與限位設定。',
      uncertain: '負載與肌電同時靠近邊界，單靠感測器無法判斷原因。',
      sensor_fault: '部分感測器暫無數據，在恢復前我不會判定為正常。',
    },
    machineLabel: '實際狀態',
    machineSim: '模擬模式運行中 · 未連接實體支架',
    machineSoft: (pwm: number, trim: number) => `已柔和降至 ${pwm}% PWM · 每端縮減 ${trim}°（未硬停）`,
    machineLive: '硬體連線中 · M4 限位銷與急停開關獨立保護',
    checkTogether: '一起檢查',
    showMoment: '▶ 查看 3D 異常時刻',
    close: '關閉',
    stepOf: (n: number) => `快速確認 · ${n} / 3`,
    q1: '綁帶有沒有壓迫或摩擦皮膚？',
    q2: '院友是不是主動用力繃緊？',
    q3: '現在的不適感大約是多少？',
    yes: '是',
    no: '否',
    unsure: '不確定',
    speak: '語音',
    stopVoice: '停止',
    nrsMin: '0 無不適',
    nrsMid: '4+ 需覆檢',
    nrsMax: '9 很不適',
    back: '上一步',
    handoverTag: '交更摘要已就緒',
    handoverTitle: '已完成快速確認',
    bEvidence: '感測證據',
    bReport: '照顧者回報',
    bNext: '下一步建議',
    saveHandover: '儲存交更',
    saved: '已儲存 ✓',
    copyHandover: '複製給下更',
    copied: '已複製 ✓',
    done: '完成',
    recallTag: '上更記憶提醒',
    recallTitle: (name: string) => `歡迎回來 · ${name}`,
    recallPrompt: '今天開始前，是否已檢查上述事項？',
    recallChecked: '已檢查',
    recallFlag: '需再覆檢',
    evLabel: '已定格 3D 證據',
    evReturn: '← 返回確認',
    simLabel: '[模擬]',
  },
  vi: {
    interruptTag: 'Chủ động kiểm tra',
    titles: {
      gsr: 'Phát hiện dấu hiệu khó chịu',
      emg_hold: 'Cơ đang gồng giữ lâu',
      stall: 'Phát hiện kẹt cơ khí',
      overext: 'Vượt tầm kéo thoải mái',
      uncertain: 'Cần bạn xác nhận nhanh',
      sensor_fault: 'Mất tín hiệu cảm biến',
    },
    bodies: {
      gsr: 'Tín hiệu da tay tăng vượt 60%. Bạn kiểm tra nhanh giúp xem người tập có khó chịu không.',
      emg_hold: 'Cơ gồng giữ trên 5 giây. Đây là chủ động tập hay đang gồng vì khó chịu?',
      stall: 'Xi lanh có dòng nhưng khung không nhích. Hãy kiểm tra xem có bị vướng kẹt không.',
      overext: 'Góc khuỷu đã vượt vùng thoải mái. Cần xác nhận mức chịu đựng và chốt giới hạn.',
      uncertain: 'Cả tải và cơ đều tăng gần biên — cảm biến đơn lẻ chưa chốt được nguyên nhân.',
      sensor_fault: 'Một cảm biến đang mất số đo. Tôi không báo Bình thường khi thiếu dữ liệu.',
    },
    machineLabel: 'Trạng thái máy',
    machineSim: 'Đang chạy mô phỏng · chưa nối phần cứng',
    machineSoft: (pwm: number, trim: number) => `Đã hạ mềm PWM còn ${pwm}% · thu ROM −${trim}°/đầu (không dừng cứng)`,
    machineLive: 'Đang nối mạch · chốt M4 và E-Stop luôn độc lập',
    checkTogether: 'Kiểm tra cùng AI',
    showMoment: '▶ Xem đúng khoảnh khắc 3D',
    close: 'Đóng',
    stepOf: (n: number) => `Hỏi nhanh · ${n} / 3`,
    q1: 'Dây đai có đang cấn hay siết da không?',
    q2: 'Người tập có đang chủ động gồng tay không?',
    q3: 'Hiện tại mức khó chịu khoảng bao nhiêu?',
    yes: 'Có',
    no: 'Không',
    unsure: 'Chưa rõ',
    speak: 'Nói',
    stopVoice: 'Dừng',
    nrsMin: '0 Ổn',
    nrsMid: '4+ Kiểm tra',
    nrsMax: '9 Rất khó chịu',
    back: 'Quay lại',
    handoverTag: 'Sẵn sàng bàn giao ca',
    handoverTitle: 'Đã cập nhật nhận định',
    bEvidence: 'Bằng chứng máy',
    bReport: 'Người chăm sóc',
    bNext: 'Gợi ý tiếp theo',
    saveHandover: 'Lưu bàn giao',
    saved: 'Đã lưu ✓',
    copyHandover: 'Chép cho ca sau',
    copied: 'Đã chép ✓',
    done: 'Xong',
    recallTag: 'Nhắc từ ca trước',
    recallTitle: (name: string) => `Chào mừng trở lại · ${name}`,
    recallPrompt: 'Hôm nay bạn đã kiểm tra lại mục này chưa?',
    recallChecked: 'Đã kiểm tra',
    recallFlag: 'Cần xem lại',
    evLabel: 'Đang dừng đúng khoảnh khắc 3D',
    evReturn: '← Quay lại kiểm tra',
    simLabel: '[MÔ PHỎNG]',
  },
} as const;

const RESIDENT_SHORT: Record<string, Record<Lang, string>> = {
  'P-101': { en: 'Resident #01 (Bed 101)', zh: '院友 #01（101床）', vi: 'Người tập #01 (Giường 101)' },
  'P-102': { en: 'Resident #02 (Bed 102)', zh: '院友 #02（102床）', vi: 'Người tập #02 (Giường 102)' },
  'P-103': { en: 'Resident #03 (Bed 103)', zh: '院友 #03（103床）', vi: 'Người tập #03 (Giường 103)' },
  'P-104': { en: 'Resident #04 (Bed 104)', zh: '院友 #04（104床）', vi: 'Người tập #04 (Giường 104)' },
};

function parseShortYesNo(txt: string): 'yes' | 'no' | 'unsure' | null {
  const s = txt.trim().toLowerCase();
  if (/(^|\s)(no|not|nope|none|không|ko|chưa|唔|冇|否|不)($|\s|[.,!?])/i.test(s)) return 'no';
  if (/(^|\s)(yes|yeah|yep|có|đúng|bị|cấn|siết|係|是|有)($|\s|[.,!?])/i.test(s)) return 'yes';
  if (/(unsure|not sure|maybe|chưa rõ|không chắc|不確定|未知)/i.test(s)) return 'unsure';
  return null;
}

export function EvidenceReplayBanner({
  lang,
  timeSec,
  explanation,
  onReturn,
}: {
  lang: Lang;
  timeSec: number;
  explanation: string;
  onReturn: () => void;
}): ReactNode {
  const t = COPY[lang];
  return (
    <div className="ag-evidence-bar" role="status" aria-live="polite">
      <div className="ag-ev-copy">
        <span className="ag-ev-tag">{t.evLabel} · t={timeSec.toFixed(1)}s</span>
        <span className="ag-ev-desc">{explanation}</span>
      </div>
      <button type="button" className="ag-ev-btn" onClick={onReturn}>
        {t.evReturn}
      </button>
    </div>
  );
}

export function ProactiveAgentCard({
  k,
  lang,
  resident,
  report,
  incident,
  recallActive,
  openRequest,
  suppressed,
  onResolveRecall,
  onConfirmTriage,
  onSaveHandover,
  onShow3DEvidence,
}: {
  k: Kho;
  lang: Lang;
  resident: ResidentProfile;
  report: OrchestratorReport;
  incident: ActiveIncident | null;
  recallActive: boolean;
  openRequest: number;
  suppressed: boolean;
  onResolveRecall: (keepFlag: boolean) => void;
  onConfirmTriage: (triage: TriageInput) => void;
  onSaveHandover: (summary: { note: string; needsReview: boolean; isSimulated: boolean; reviewReason: string }) => void;
  onShow3DEvidence: (timeSec: number, explanation: string) => void;
}): ReactNode {
  const t = COPY[lang];
  const [mode, setMode] = useState<'none' | 'interrupt' | 'checkin' | 'handover' | 'recall'>('none');
  const [dismissedKey, setDismissedKey] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  // ALWAYS start unanswered — never prefill NRS 3/9!
  const [strap, setStrap] = useState<'yes' | 'no' | 'unsure' | null>(null);
  const [tense, setTense] = useState<'yes' | 'no' | 'unsure' | null>(null);
  const [nrs, setNrs] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceHeard, setVoiceHeard] = useState('');
  const stopRecRef = useRef<(() => void) | null>(null);

  const canReplay = report.physics.firstEventSec !== null && !isRecordingActive(k) && !k.phien_cu;

  // Reset unanswered check-in when resident changes
  useEffect(() => {
    setStrap(null);
    setTense(null);
    setNrs(null);
    setStep(1);
    setSaved(false);
    setCopied(false);
    setVoiceHeard('');
  }, [resident.id]);

  // Auto-surface Mode A (interrupt) once per distinct incident key
  useEffect(() => {
    if (suppressed) return;
    if (incident && incident.key !== dismissedKey) {
      setMode((cur) => (cur === 'checkin' || cur === 'handover' ? cur : 'interrupt'));
      setSaved(false);
      return;
    }
    if (!incident && recallActive && mode === 'none') {
      setMode('recall');
    } else if (!incident && !recallActive && (mode === 'interrupt' || mode === 'recall')) {
      setMode('none');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incident?.key, dismissedKey, recallActive, suppressed]);

  // Allow explicit return-to-check-in button from 3D Evidence banner
  useEffect(() => {
    if (openRequest > 0) {
      setMode(nrs !== null && strap !== null && tense !== null ? 'handover' : 'checkin');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  useEffect(() => () => { stopRecRef.current?.(); }, []);

  if (suppressed || mode === 'none') return null;

  const isSim = k.nguon === 'mo_phong' || k.sl.phat.dang;
  const machineLine = report.gsr.sustained3sAlert || report.gsr.emgGuardingRuleActive
    ? t.machineSoft(report.gsr.pwmCommandPct, report.gsr.romShrinkDeg)
    : isSim
      ? t.machineSim
      : t.machineLive;

  const buildExplanation = (): string => {
    const timeS = report.physics.firstEventSec ?? 0;
    const ang = report.physics.angleDeg ?? Math.round(k.nay.goc || 0);
    const di = report.physics.excessCurrentA ?? 0;
    const emg = report.physics.emgRatio ?? 1;
    if (lang === 'vi') return `t=${timeS.toFixed(1)}s · Góc ${ang}° · ΔI ${di} A · EMG ${emg}× nền.`;
    if (lang === 'zh') return `t=${timeS.toFixed(1)}s · 角度 ${ang}° · ΔI ${di} A · EMG ${emg}× 基線。`;
    return `t=${timeS.toFixed(1)}s · Angle ${ang}° · ΔI ${di} A · EMG ${emg}× rest.`;
  };

  const triggerReplay = () => {
    if (report.physics.firstEventSec === null) return;
    onShow3DEvidence(report.physics.firstEventSec, buildExplanation());
  };

  const startVoiceAnswer = async () => {
    if (listening) {
      stopRecRef.current?.();
      setListening(false);
      return;
    }
    const perm = await requestMicPermission();
    if (perm !== 'granted') {
      setVoiceHeard(lang === 'vi' ? 'Không có quyền micro — hãy bấm chọn.' : lang === 'zh' ? '無法使用麥克風，請直接點擊。' : 'Mic unavailable — please tap an option.');
      return;
    }
    setVoiceHeard('');
    setListening(true);
    stopRecRef.current = startSpeechRecognition({
      lang,
      onInterim: (txt) => setVoiceHeard(txt),
      onFinal: (txt) => {
        setVoiceHeard(`"${txt}"`);
        const shortYn = parseShortYesNo(txt);
        const parsed = parseVoiceTriage(txt, {
          strapPinching: strap ?? 'unsure',
          voluntaryTension: tense ?? 'unsure',
          nrs: nrs ?? -1,
        });
        if (step === 1) {
          const val = shortYn ?? (parsed.strapPinching !== 'unsure' ? parsed.strapPinching : null);
          if (val) {
            setStrap(val);
            setStep(2);
          }
        } else if (step === 2) {
          const val = shortYn ?? (parsed.voluntaryTension !== 'unsure' ? parsed.voluntaryTension : null);
          if (val) {
            setTense(val);
            setStep(3);
          }
        } else {
          if (parsed.nrs >= 0 && parsed.nrs <= 9) {
            const finalTriage: TriageInput = {
              strapPinching: strap ?? 'unsure',
              voluntaryTension: tense ?? 'unsure',
              nrs: parsed.nrs,
            };
            setNrs(parsed.nrs);
            onConfirmTriage(finalTriage);
            setMode('handover');
          }
        }
      },
      onError: () => setListening(false),
      onEnd: () => setListening(false),
    });
  };

  const selectStrap = (val: 'yes' | 'no' | 'unsure') => {
    setStrap(val);
    setVoiceHeard('');
    setStep(2);
  };

  const selectTense = (val: 'yes' | 'no' | 'unsure') => {
    setTense(val);
    setVoiceHeard('');
    setStep(3);
  };

  const selectNrs = (val: number) => {
    const finalTriage: TriageInput = {
      strapPinching: strap ?? 'unsure',
      voluntaryTension: tense ?? 'unsure',
      nrs: val,
    };
    setNrs(val);
    setVoiceHeard('');
    onConfirmTriage(finalTriage);
    setMode('handover');
  };

  const closeCard = () => {
    stopRecRef.current?.();
    if (incident) setDismissedKey(incident.key);
    if (mode === 'recall') onResolveRecall(true);
    setMode('none');
  };

  const needsReviewNext =
    (strap === 'yes') ||
    (nrs !== null && nrs >= 4) ||
    report.physics.verdict === 'KEO QUA MUC' ||
    report.physics.verdict === 'KET CO KHI';

  const handoverText = [
    `${isSim ? t.simLabel + ' ' : ''}${RESIDENT_SHORT[resident.id]?.[lang] ?? resident.label}`,
    `• ${t.bEvidence}: ${buildExplanation()} (${report.physics.verdict})`,
    `• ${t.bReport}: strap=${strap ?? '--'}, tense=${tense ?? '--'}, NRS=${nrs ?? '--'}/9`,
    `• ${t.bNext}: ${report.mergedAssessment}`,
  ].join('\n');

  const handleSave = () => {
    if (saved) return;
    const reviewReason = strap === 'yes'
      ? (lang === 'vi' ? 'Ca trước dây đai cấn da — kiểm tra lại vị trí Velcro.' : lang === 'zh' ? '上一節綁帶壓迫皮膚，請先檢查鬆緊。' : 'Last session reported strap pinching — check Velcro cuff fit before starting.')
      : report.mergedAssessment;
    onSaveHandover({
      note: `${isSim ? '[SIM] ' : ''}strap=${strap ?? 'unsure'}, tense=${tense ?? 'unsure'}, NRS=${nrs ?? 0}/9 — ${report.mergedAssessment}`,
      needsReview: needsReviewNext,
      isSimulated: isSim,
      reviewReason,
    });
    setSaved(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(handoverText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard refusal */
    }
  };

  const resName = RESIDENT_SHORT[resident.id]?.[lang] ?? resident.label;

  return (
    <section
      className={`ag-proactive-card ${mode === 'interrupt' ? 'alert' : ''}`}
      role="dialog"
      aria-live="polite"
      aria-label="ARBITER Proactive Check-in"
    >
      <button type="button" className="ag-pc-close" aria-label={t.close} onClick={closeCard}>×</button>

      {/* MODE D: Shift Recall on Resident Selection */}
      {mode === 'recall' && (
        <>
          <div className="ag-pc-tag">{t.recallTag}</div>
          <h3 className="ag-pc-title">{t.recallTitle(resName)}</h3>
          <p className="ag-pc-body">{resident.needsReviewReason}</p>
          <p className="ag-pc-sub">{t.recallPrompt}</p>
          <div className="ag-pc-actions">
            <button type="button" className="ag-pc-btn primary" onClick={() => { onResolveRecall(false); setMode('none'); }}>
              {t.recallChecked}
            </button>
            <button type="button" className="ag-pc-btn" onClick={() => { onResolveRecall(true); setMode('none'); }}>
              {t.recallFlag}
            </button>
          </div>
        </>
      )}

      {/* MODE A: Proactive Interrupt */}
      {mode === 'interrupt' && incident && (
        <>
          <div className="ag-pc-tag alert">{t.interruptTag}</div>
          <h3 className="ag-pc-title">{t.titles[incident.kind]}</h3>
          <p className="ag-pc-body">{t.bodies[incident.kind]}</p>
          <div className="ag-pc-state">
            <b>{t.machineLabel}:</b> {machineLine}
          </div>
          <div className="ag-pc-actions">
            <button type="button" className="ag-pc-btn primary" onClick={() => { setStep(1); setMode('checkin'); }}>
              {t.checkTogether}
            </button>
            {canReplay && (
              <button type="button" className="ag-pc-btn" onClick={triggerReplay}>
                {t.showMoment}
              </button>
            )}
          </div>
        </>
      )}

      {/* MODE B: Guided 1-Question-at-a-Time Check-in */}
      {mode === 'checkin' && (
        <>
          <div className="ag-pc-head-row">
            <span className="ag-pc-tag">{t.stepOf(step)}</span>
            <button type="button" className={`ag-pc-mic ${listening ? 'listening' : ''}`} onClick={() => void startVoiceAnswer()}>
              {listening ? <><StopIcon size={11} /> {t.stopVoice}</> : <><MicIcon size={12} /> {t.speak}</>}
            </button>
          </div>

          {step === 1 && (
            <>
              <h3 className="ag-pc-q">{t.q1}</h3>
              <div className="ag-pc-yn">
                <button type="button" aria-pressed={strap === 'yes'} onClick={() => selectStrap('yes')}>{t.yes}</button>
                <button type="button" aria-pressed={strap === 'no'} onClick={() => selectStrap('no')}>{t.no}</button>
                <button type="button" aria-pressed={strap === 'unsure'} onClick={() => selectStrap('unsure')}>{t.unsure}</button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h3 className="ag-pc-q">{t.q2}</h3>
              <div className="ag-pc-yn">
                <button type="button" aria-pressed={tense === 'yes'} onClick={() => selectTense('yes')}>{t.yes}</button>
                <button type="button" aria-pressed={tense === 'no'} onClick={() => selectTense('no')}>{t.no}</button>
                <button type="button" aria-pressed={tense === 'unsure'} onClick={() => selectTense('unsure')}>{t.unsure}</button>
              </div>
              <button type="button" className="ag-pc-back" onClick={() => setStep(1)}>← {t.back}</button>
            </>
          )}

          {step === 3 && (
            <>
              <h3 className="ag-pc-q">{t.q3}</h3>
              <div className="ag-pc-nrs">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => (
                  <button key={v} type="button" className={v >= 4 ? 'hi' : ''} aria-pressed={nrs === v} onClick={() => selectNrs(v)}>
                    {v}
                  </button>
                ))}
              </div>
              <div className="ag-pc-nrs-lbl">
                <span>{t.nrsMin}</span>
                <span>{t.nrsMid}</span>
                <span>{t.nrsMax}</span>
              </div>
              <button type="button" className="ag-pc-back" onClick={() => setStep(2)}>← {t.back}</button>
            </>
          )}

          {voiceHeard && <div className="ag-pc-heard">{voiceHeard}</div>}
        </>
      )}

      {/* MODE C: Shift Handover Ready */}
      {mode === 'handover' && (
        <>
          <div className="ag-pc-tag ok">{t.handoverTag} {isSim ? t.simLabel : ''}</div>
          <h3 className="ag-pc-title">{t.handoverTitle}</h3>
          <ul className="ag-pc-list">
            <li><b>{t.bEvidence}:</b> {buildExplanation()}</li>
            <li><b>{t.bReport}:</b> strap={strap ?? '--'}, tense={tense ?? '--'}, NRS {nrs ?? '--'}/9</li>
            <li><b>{t.bNext}:</b> {report.mergedAssessment}</li>
          </ul>
          <div className="ag-pc-actions">
            <button type="button" className="ag-pc-btn primary" onClick={handleSave}>
              {saved ? t.saved : t.saveHandover}
            </button>
            <button type="button" className="ag-pc-btn" onClick={() => void handleCopy()}>
              {copied ? t.copied : t.copyHandover}
            </button>
          </div>
          <div className="ag-pc-foot-row">
            {canReplay && (
              <button type="button" className="ag-pc-back" onClick={triggerReplay}>{t.showMoment}</button>
            )}
            <button type="button" className="ag-pc-back" onClick={closeCard}>{t.done}</button>
          </div>
        </>
      )}
    </section>
  );
}
