import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { STATE_LABELS, type Lang } from './i18n.ts';
import type { ResidentProfile } from './memory.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  profiles: ResidentProfile[];
  onSelectResident: (id: string) => void;
}

const labels = {
  en: {
    title: 'ARBITER Clinic · HK RCHE Shift Console', privacy: 'Zero-Camera · HK PDPO Cap. 486',
    print: 'Print Handover', close: 'Close', grid: 'Resident shift grid', peak: 'Peak', pin: 'Recommended pin',
    review: 'Needs review',
    twin: 'Open Live Twin →', value: 'Commercial value & HK deployment',
    metrics: [
      ['< US$200', 'Edge Kit BOM', 'vs US$10k+ clinic robots'],
      ['~12 min', 'Saved / Resident', 'Voice HITL + auto SOAP'],
      ['I&T Fund', 'HK SWD Eligible', 'Gerontechnology category'],
      ['2-Phase', 'Shadow → Supervised', 'Non-diagnostic pilot'],
    ],
    note: 'Non-diagnostic clinical decision support — hardware safety limits remain independent of AI.',
  },
  zh: {
    title: 'ARBITER Clinic · 香港安老院舍交更台', privacy: '零鏡頭 · 香港私隱條例第 486 章',
    print: '列印交更表', close: '關閉', grid: '院友交更概覽', peak: '峰值', pin: '建議限位銷',
    review: '需覆檢',
    twin: '開啟即時數碼分身 →', value: '商業價值與香港部署',
    metrics: [
      ['< US$200', '邊緣套件物料成本', '臨床機械人逾一萬美元'],
      ['約 12 分鐘', '每位院友節省時間', '語音人工覆核及自動 SOAP'],
      ['創科基金', '符合香港社署申請資格', '樂齡科技類別'],
      ['兩階段', '影子模式 → 監督模式', '非診斷性試行'],
    ],
    note: '僅供臨床決策參考，不作診斷。硬件安全限制獨立於人工智能運作。',
  },
  vi: {
    title: 'ARBITER Clinic · Bảng trực RCHE Hồng Kông', privacy: 'Không camera · HK PDPO Ch. 486',
    print: 'In bàn giao', close: 'Đóng', grid: 'Cư dân trong ca trực', peak: 'Góc đỉnh', pin: 'Chốt đề xuất',
    review: 'Cần kiểm tra',
    twin: 'Mở bản sao trực tiếp →', value: 'Giá trị thương mại và triển khai tại Hồng Kông',
    metrics: [
      ['< US$200', 'Vật tư bộ xử lý biên', 'Robot phòng khám từ 10.000 USD'],
      ['~12 phút', 'Tiết kiệm mỗi cư dân', 'Duyệt bằng giọng nói + SOAP tự động'],
      ['Quỹ I&T', 'Đủ điều kiện SWD Hồng Kông', 'Công nghệ cho người cao tuổi'],
      ['2 giai đoạn', 'Quan sát → Giám sát', 'Thí điểm phi chẩn đoán'],
    ],
    note: 'Chỉ hỗ trợ quyết định lâm sàng, không chẩn đoán. Giới hạn an toàn phần cứng độc lập với AI.',
  },
};

const cohorts: Record<string, Record<'zh' | 'vi', string>> = {
  'Strong EMG (92%)': { zh: '肌電訊號強 (92%)', vi: 'EMG mạnh (92%)' },
  'Low EMG · Inv. HR': { zh: '肌電訊號弱 · 心率反向', vi: 'EMG thấp · Nhịp tim đảo chiều' },
  'Passive Artifact 8%': { zh: '被動運動偽影 8%', vi: 'Nhiễu thụ động 8%' },
  'Low EMG (19%)': { zh: '肌電訊號弱 (19%)', vi: 'EMG thấp (19%)' },
};

const RESIDENT_NAMES: Record<string, Record<Lang, [string, string]>> = {
  'P-101': { en: ['Resident #01', 'Bed 101'], zh: ['院友 #01', '101 床'], vi: ['Người tập #01', 'Giường 101'] },
  'P-102': { en: ['Resident #02', 'Bed 102'], zh: ['院友 #02', '102 床'], vi: ['Người tập #02', 'Giường 102'] },
  'P-103': { en: ['Resident #03', 'Bed 103'], zh: ['院友 #03', '103 床'], vi: ['Người tập #03', 'Giường 103'] },
  'P-104': { en: ['Resident #04', 'Bed 104'], zh: ['院友 #04', '104 床'], vi: ['Người tập #04', 'Giường 104'] },
};

const scale = (angle: number) => Math.max(0, Math.min(100, angle / 120 * 100)) + '%';

function ResidentCard({ profile: p, lang, onSelectResident, onClose }:
  Omit<Props, 'open' | 'profiles'> & { profile: ResidentProfile }) {
  const t = labels[lang];
  // Seed sessions run oldest first, while new sessions are prepended.
  const latest = [...p.sessions].sort((a, b) => b.date.localeCompare(a.date))[0];
  const peak = latest?.peakAngleDeg;
  const pin = p.recommendedPinDeg;
  const verdict = latest?.verdict;
  const status = verdict === 'BINH THUONG' ? 'safe' :
    verdict === 'KEO QUA MUC' || verdict === 'KET CO KHI' ? 'alert' : 'neutral';
  const needsReview = Boolean(p.needsReviewReason || latest?.needsReview);
  const namePair = RESIDENT_NAMES[p.id]?.[lang];
  return (
    <article>
      <h3>{namePair ? <>{namePair[0]} <small>{namePair[1]}</small></> : p.label}</h3>
      <div className="ac-cohort">{lang === 'en' ? p.cohortTag : cohorts[p.cohortTag]?.[lang] ?? p.cohortTag}</div>
      <div className="ac-session">
        <span className="ac-pill" data-status={status}>{verdict ? STATE_LABELS[lang][verdict] : '--'}</span>
        {needsReview && <span className="ac-pill" data-status="alert">{t.review}</span>}
        <b>NRS {latest?.nrsReported ?? '--'}</b>
      </div>
      <div className="ac-line"><span>{t.peak}</span><b>{peak == null ? '--' : peak + '°'}</b></div>
      <div className="ac-track" aria-hidden="true">
        <div style={{ width: scale(peak ?? 0) }}/>
        <i style={{ left: scale(pin) }}/>
      </div>
      <div className="ac-line"><span>{t.pin}</span><b>{pin}°</b></div>
      <button onClick={() => { onSelectResident(p.id); onClose(); }}>{t.twin}</button>
    </article>
  );
}

export function ClinicModal({ open, onClose, lang, profiles, onSelectResident }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    node.showModal();
    return () => node.close();
  }, [open]);

  if (!open) return null;
  const t = labels[lang];
  return createPortal(
    <dialog ref={dialog} className="ag-clinic-modal" aria-labelledby="ac-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const r = event.currentTarget.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
      }}>
      <style>{styles}</style>
      <header>
        <div>
          <h1 id="ac-title">{t.title}</h1>
          <span className="ac-pill" data-status="safe">{t.privacy}</span>
        </div>
        <button onClick={() => window.print()}>{t.print}</button>
        <button className="ac-close" aria-label={t.close} onClick={onClose}>✕</button>
      </header>
      <h2>{t.grid}</h2>
      <div className="ac-grid">
        {profiles.map(profile => <ResidentCard key={profile.id} profile={profile}
          lang={lang} onSelectResident={onSelectResident} onClose={onClose}/>)}
      </div>
      <h2>{t.value}</h2>
      <div className="ac-grid ac-metrics">
        {t.metrics.map(([value, label, note]) => (
          <div key={value}><strong>{value}</strong><b>{label}</b><span>{note}</span></div>
        ))}
      </div>
      <footer>{t.note}</footer>
    </dialog>, document.body,
  );
}

const styles = `
.ag-clinic-modal::backdrop { background: rgba(20,23,26,.28); backdrop-filter: blur(8px); }
.ag-clinic-modal {
  --line: 1px solid rgba(20,23,26,.11);
  box-sizing: border-box;
  width: calc(100vw - 24px);
  max-width: 920px;
  max-height: calc(100dvh - 32px);
  overflow: auto;
  margin: auto;
  padding: clamp(16px, 3vw, 32px);
  border: var(--line);
  border-radius: 24px;
  background: rgba(248,249,250,.96);
  color: #14171a;
  box-shadow: 0 24px 90px #14171a29;
  font: 400 12px/1.5 "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  pointer-events: auto;
}
.ag-clinic-modal header, .ag-clinic-modal .ac-line {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.ag-clinic-modal header { flex-wrap: wrap; padding-bottom: 21px; border-bottom: var(--line); }
.ag-clinic-modal header div { margin-right: auto; }
.ag-clinic-modal h1 { margin: 0 0 8px; font-size: clamp(18px, 2.3vw, 23px); letter-spacing: -.035em; }
.ag-clinic-modal h1::before {
  content: ""; display: inline-block; width: 8px; height: 8px; margin: 0 9px 3px 0;
  border-radius: 50%; background: #d9340e;
}
.ag-clinic-modal h2 { margin: 24px 0 12px; font-size: 14px; font-weight: 600; }
.ag-clinic-modal h3 { font-size: 15px; line-height: 1.25; margin: 0; letter-spacing: -.02em; display: flex; flex-direction: column; gap: 2px; }
.ag-clinic-modal h3 small { font-size: 11px; font-weight: 500; color: #525b63; letter-spacing: 0; }
.ag-clinic-modal button {
  display: inline-flex; align-items: center; justify-content: center; text-align: center;
  background: white; color: #14171a; font: inherit; font-weight: 600;
  border: var(--line); border-radius: 10px; padding: 9px 14px; cursor: pointer;
}
.ag-clinic-modal button:hover { background: #14171a; color: white; }
.ag-clinic-modal .ac-close { border-radius: 50%; width: 34px; height: 34px; padding: 0; }
.ag-clinic-modal .ac-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 10px; }
.ag-clinic-modal article {
  display: flex; flex-direction: column; background: white;
  border: var(--line); border-radius: 16px; padding: 15px;
}
.ag-clinic-modal .ac-cohort, .ag-clinic-modal .ac-line span,
.ag-clinic-modal .ac-metrics span, .ag-clinic-modal footer { color: #525b63; }
.ag-clinic-modal .ac-session {
  display: grid; justify-items: start; gap: 7px; margin: 18px 0;
}
.ag-clinic-modal .ac-pill {
  display: inline-block; font-size: 11px; font-weight: 600;
  border-radius: 16px; padding: 4px 9px; background: #f2f4f6;
}
.ag-clinic-modal [data-status="safe"] { color: #0f766e; background: #0f766e10; }
.ag-clinic-modal [data-status="alert"] { color: #d9340e; background: #d9340e0d; }
.ag-clinic-modal .ac-line { font-size: 11px; }
.ag-clinic-modal .ac-session + .ac-line { margin-top: auto; }
.ag-clinic-modal .ac-track { position: relative; height: 3px; margin: 10px 0; background: #14171a15; }
.ag-clinic-modal .ac-track div { height: 100%; background: #525b63; }
.ag-clinic-modal .ac-track i {
  position: absolute; top: -4px; width: 2px; height: 11px; background: #14171a; box-shadow: 0 0 0 1px white;
}
.ag-clinic-modal article button { width: 100%; margin-top: 18px; padding: 9px 10px; background: #f7f8fa; }
.ag-clinic-modal .ac-metrics { border-block: var(--line); gap: 0; padding: 18px 0; }
.ag-clinic-modal .ac-metrics div { display: grid; align-content: start; gap: 3px; padding: 0 14px; }
.ag-clinic-modal .ac-metrics div + div { border-left: var(--line); }
.ag-clinic-modal strong { font-size: 20px; letter-spacing: -.035em; }
.ag-clinic-modal .ac-metrics span, .ag-clinic-modal footer { font-size: 11px; }
.ag-clinic-modal footer { margin-top: 16px; }
@media screen and (max-width: 820px) {
  .ag-clinic-modal .ac-grid { grid-template-columns: repeat(2,minmax(0,1fr)); row-gap: 16px; }
  .ag-clinic-modal .ac-metrics div:nth-child(odd) { border: none; }
}
@media screen and (max-width: 480px) {
  .ag-clinic-modal .ac-grid:not(.ac-metrics) { grid-template-columns: 1fr; }
  .ag-clinic-modal .ac-metrics div { padding: 0 6px; }
  .ag-clinic-modal strong { font-size: 16px; }
}
@media print {
  body:has(.ag-clinic-modal) > :not(.ag-clinic-modal), .ag-clinic-modal button { display: none !important; }
  .ag-clinic-modal::backdrop { background: transparent; backdrop-filter: none; }
  .ag-clinic-modal {
    position: static; width: 100%; max-height: none; padding: 0; overflow: visible;
    background: white; border: none; box-shadow: none; print-color-adjust: exact;
  }
  .ag-clinic-modal .ac-grid { grid-template-columns: repeat(2,1fr); }
  .ag-clinic-modal article, .ag-clinic-modal .ac-metrics { break-inside: avoid; }
}
`;
