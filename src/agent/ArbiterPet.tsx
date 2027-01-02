import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { dungKho, kho } from '../nguon/kho.ts';
import { T9 } from '../giao_dien/t9.ts';
import type { Lang } from './i18n.ts';
import './pet.css';

interface Props {
  onOpenLiveVoice: () => void;
  onOpenClinic: () => void;
  onOpenAgent: () => void;
  lang: Lang;
  hidden?: boolean;
  onHide?: () => void;
}

const copy = {
  en: {
    guide: 'Guide', simDiscomfort: 'Try a discomfort event', tour: 'Start 30s Tour', voice: 'Talk Live (Voice)', clinic: 'Open Clinic View',
    hide: 'Hide Pet', close: 'Close', try: 'Try it', next: 'Next →', done: 'Done',
    steps: [
      ['Simulate discomfort', 'The 3-coefficient edge GSR model lowers PWM 60% → 40% and trims ROM by 10° at each end.'],
      ['How the model decides', 'Rotate the 3D surface to explore the logistic decision boundary.'],
      ['9-Screen Digital Twin', 'Trace Signals, check Wiring or explore the exploded Arm view.'],
      ['Commercial Clinic View', 'Review multiple residents in the Hong Kong RCHE shift console.'],
      ['Live Voice Mode', 'Talk hands-free with the supervisor in a real-time voice conversation.'],
    ],
  },
  zh: {
    guide: '導覽', simDiscomfort: '試試不適情境', tour: '開始導覽', voice: '語音即時對話', clinic: '院舍班表視圖',
    hide: '隱藏助手', close: '關閉', try: '試一試', next: '下一步 →', done: '完成',
    steps: [
      ['模擬不適', '邊緣端三係數 GSR 模型將 PWM 由 60% 降至 40%，活動範圍兩端各縮減 10°。'],
      ['模型如何判斷', '旋轉互動三維曲面，探索邏輯迴歸的決策邊界。'],
      ['九個數碼分身畫面', '查看訊號、檢查接線，或探索機械臂分解圖。'],
      ['商用院舍視圖', '在香港安老院舍交更台查看多位院友的記錄。'],
      ['即時語音模式', '毋須動手，即可與監督助手即時對話。'],
    ],
  },
  vi: {
    guide: 'Hướng dẫn', simDiscomfort: 'Thử tình huống khó chịu', tour: 'Hướng dẫn nhanh', voice: 'Trò chuyện giọng nói', clinic: 'Giao diện phòng khám',
    hide: 'Ẩn trợ lý', close: 'Đóng', try: 'Thử ngay', next: 'Tiếp →', done: 'Xong',
    steps: [
      ['Giả lập khó chịu', 'Mô hình GSR 3 hệ số trên thiết bị giảm PWM 60% → 40% và thu ROM mỗi đầu 10°.'],
      ['Cách mô hình quyết định', 'Xoay bề mặt 3D để khám phá ranh giới quyết định của hồi quy logistic.'],
      ['Bản sao số 9 màn hình', 'Xem tín hiệu, sơ đồ đấu dây và hình tách rời của cánh tay.'],
      ['Giao diện phòng khám', 'Theo dõi nhiều cư dân trên bảng trực của cơ sở RCHE Hồng Kông.'],
      ['Đối thoại trực tiếp', 'Trò chuyện rảnh tay với trợ lý giám sát theo thời gian thực.'],
    ],
  },
};

const selectors = ['.dk.ai button', '.dk.ai button:last-of-type', '.man button', '.ag-clinic-btn', '.ag-dock-mic'];

function findTarget(step: number) {
  return Array.from(document.querySelectorAll<HTMLButtonElement>(selectors[step])).find(button => {
    const r = button.getBoundingClientRect();
    if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight ||
        button.closest('.xep-san, [hidden], [aria-hidden="true"]') ||
        button.checkVisibility?.({ checkOpacity: true }) === false || getComputedStyle(button).visibility !== 'visible' ||
        getComputedStyle(button).opacity === '0') return false;
    if (step > 1) return true;
    const key = step === 0 ? 'aiSimDiscomfort' : 'aiHowItWorks';
    return Object.values(T9).some(t => t[key] === button.textContent?.trim());
  });
}

function Companion({ alert, glance }: { alert: boolean; glance: number }) {
  const id = useId();
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0.2" y2="1">
          <stop stopColor="#fff"/><stop offset=".65" stopColor="#f7f8fa"/><stop offset="1" stopColor="#ccd1d5"/>
        </linearGradient>
      </defs>
      <path d="M26 6v8" stroke="#525b63" strokeWidth="2"/>
      <circle className="ag-pet-light" cx="26" cy="5" r="3"/>
      <rect x="3" y="23" width="46" height="13" rx="6" fill="#525b63"/>
      <rect x="15" y="38" width="22" height="11" rx="5.5" fill={`url(#${id})`} stroke="#14171a26"/>
      <rect x="6" y="11" width="40" height="33" rx="15" fill={`url(#${id})`} stroke="#14171a26"/>
      <rect x="10" y="17" width="32" height="21" rx="10" fill="#14171a"/>
      <path d="M14 22q4-5 21-3" stroke="#ffffff40" fill="none" strokeLinecap="round"/>
      <g transform={`translate(0 ${glance})`}>
        <g className="ag-pet-eyes" fill="white">
          {[20,32].map(x => <ellipse key={x} cx={x} cy="27" rx={alert ? 3 : 2} ry={alert ? 5 : 3.6}/>)}
        </g>
        {!alert && <path className="ag-pet-smile" d="M17 28q3-6 6 0m6 0q3-6 6 0" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round"/>}
      </g>
    </svg>
  );
}

const clamp = (value: number, max: number) => Math.max(10, Math.min(value, max - 10));

export function ArbiterPet({ onOpenLiveVoice, onOpenClinic, lang, hidden = false, onHide }: Props) {
  const k = dungKho();
  const alert = !!k.sl.cuoi?.kho_chiu || k.sl.tt.ly_do >= 2;
  const t = copy[lang];
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [step, setStep] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const touring = step >= 0;
  const [position, setPosition] = useState({ left: 20, top: 0, dx: 0, dy: 0, ring: null as DOMRect | null });

  useEffect(() => {
    if (hidden) { setStep(-1); setMenu(false); setCollapsed(false); }
  }, [hidden]);

  useEffect(() => {
    if (!menu && !touring) return;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('.ag-clinic-modal')) {
        setMenu(false);
        setStep(-1);
      }
    }
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setMenu(false);
    }
    window.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', outside);
    };
  }, [menu, touring]);

  useLayoutEffect(() => {
    if (!touring || hidden) return;
    if (step < 2) {
      kho.xem_cach_tinh = false;
      kho.doiMan('ai');
      kho.bao();
    }
  }, [step, touring, hidden]);

  useLayoutEffect(() => {
    if (!touring || hidden) return;
    function place() {
      const ring = findTarget(step)?.getBoundingClientRect() ?? null;
      const w = bubble.current?.offsetWidth ?? 320;
      const h = bubble.current?.offsetHeight ?? 180;
      const x = ring ? ring.left + ring.width / 2 : innerWidth * .18;
      const below = !ring || ring.bottom + h + 88 < innerHeight || ring.top < innerHeight / 2;
      const y = ring ? (below ? ring.bottom + 16 : ring.top - 68) : innerHeight / 2 - 26;
      const left = clamp(x - 26, innerWidth - 52);
      const top = clamp(y, innerHeight - 52);
      const dx = clamp(left + (x > innerWidth / 2 ? 52 - w : 0), innerWidth - w) - left;
      const dy = clamp(top + (below ? 60 : -h - 8), innerHeight - h) - top;
      setPosition({ left, top, dx, dy, ring });
    }
    place();
    const frame = requestAnimationFrame(place);
    const observer = new ResizeObserver(place);
    if (bubble.current) observer.observe(bubble.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [step, touring, hidden, lang, k.man, k.xem_cach_tinh, k.sl.phat.dang]);

  function tryStep() {
    if (step === 0) {
      const button = findTarget(0);
      if (button) button.click();
      else if (k.nguon !== 'truc_tiep' && !k.sl.phat.dang) kho.sl.gayKhoChiu();
    } else if (step === 1) {
      findTarget(1)?.click();
    } else if (step === 2) kho.doiMan('signals');
    else if (step === 3) onOpenClinic();
    else { setStep(-1); onOpenLiveVoice(); }
  }

  if (hidden) return null;
  const { left, top, dx, dy, ring } = position;
  return (
    <div ref={root} className="ag-pet-wrap" data-alert={alert} style={touring ? { left, top, right: 'auto', bottom: 'auto' } : undefined}>
      {touring && ring && <div className="ag-pet-spotlight" style={{
        left: ring.left - 6, top: ring.top - 6, width: ring.width + 12, height: ring.height + 12,
      }}/>}
      {collapsed ? <button className="ag-pet-restore" aria-label={t.guide} onClick={() => setCollapsed(false)}/> :
        <button className="ag-pet-bot" aria-label={t.guide} aria-expanded={menu || touring}
          onClick={() => touring ? setStep(-1) : setMenu(!menu)}>
          <Companion alert={alert} glance={touring && ring ? (dy > 0 ? -2 : 2) : 0}/>
          {!menu && !touring && <span>{t.guide}</span>}
        </button>}
      {menu && <div className="ag-pet-panel ag-pet-menu" onClick={() => setMenu(false)}>
        <button onClick={() => {
          kho.xem_cach_tinh = false;
          kho.doiMan('ai');
          if (k.nguon !== 'truc_tiep') kho.sl.gayKhoChiu();
          kho.bao();
        }}>{t.simDiscomfort} <span>!</span></button>
        <button onClick={() => setStep(0)}>{t.tour} <span>→</span></button>
        <button onClick={onOpenLiveVoice}>{t.voice}</button>
        <button onClick={onOpenClinic}>{t.clinic}</button>
        <button onClick={() => { setCollapsed(true); onHide?.(); }}>{t.hide}</button>
      </div>}
      {touring && <div ref={bubble} className="ag-pet-panel ag-pet-tour" style={{ left: dx, top: dy }}>
        <button className="ag-pet-close" aria-label={t.close} onClick={() => setStep(-1)}>×</button>
        <div aria-live="polite">
          <small>{step + 1} / 5</small>
          <strong>{t.steps[step][0]}</strong>
          <p>{t.steps[step][1]}</p>
        </div>
        <button onClick={tryStep}>{t.try}</button>
        <button onClick={() => setStep(step === 4 ? -1 : step + 1)}>{step === 4 ? t.done : t.next}</button>
      </div>}
    </div>
  );
}
