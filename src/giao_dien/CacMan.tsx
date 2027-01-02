// CACMAN.TSX - Phần riêng của từng màn. Chỗ đứng của mỗi khối nằm trong CSS (kieu1.css và man_moi.css).
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as Bam, type ReactNode } from 'react';
import { BANG } from '../canh/kieu_dung.ts';
import { CAC_MON, MAU_DAY } from '../canh/so_do_day.ts';
import { GONG_GAP, bonCauHoi, type Luot } from '../luat/co_che.ts';
import { TEN, so, type PhanTich } from '../luat/giai_thich.ts';
import { A, B as BB, C, GIAY_BAO, MUC_CHAM } from '../luat/hoc_may.ts';
import { coWebSerial, type PhimGiu } from '../nguon/cap_usb.ts';
import type { ThongTin } from '../nguon/ghi_mau.ts';
import { CHUOI, soPha } from '../nguon/kich_ban.ts';
import { MUC_SETUP, gsrHoSai, type Kho, type MucSetup } from '../nguon/kho.ts';
import { bipXong, moTieng } from './tieng.ts';
import { useLang } from '../agent/langStore.ts';
import type { Lang } from '../agent/i18n.ts';
import { SETUP_I18N, T9, WIRING_I18N } from './t9.ts';

const u = (x: number) => `calc(var(--u)*${x})`;

/** Xi lanh đang khóa. Khóa là mặc định mỗi lần bật mạch. */
export const dangKhoa = (k: Kho): boolean => (k.nguon === 'truc_tiep' ? k.cap === 'da noi' && k.cam_bien.xi_lanh === 'khoa' : k.dungTayAo && !k.sl.tt.mo_khoa);
export const CHU_KHOA = 'Xi lanh đang khóa. Sang màn AI hoặc Arm để mở khóa.';
const noiDuoc = (k: Kho): boolean => k.nguon !== 'truc_tiep' || k.cap === 'da noi';

const TEN_GIU_I18N: Record<Lang, Record<PhimGiu, string>> = {
  en: { g: 'Hold to flex', u: 'Hold to extend', t: 'Hold to train', c: 'Hold to calibrate' },
  zh: { g: '按住屈曲', u: '按住伸展', t: '按住訓練', c: '按住量測行程' },
  vi: { g: 'Giữ để gập', u: 'Giữ để duỗi', t: 'Giữ để tập ra vào', c: 'Giữ để đo hành trình' },
};
/** Các nút GIỮ THÌ CHẠY. Nhả ra, chuột ra ngoài, đổi cửa sổ: dừng (xem GiuDeChay). */
export function NutGiu({ k, ds = ['g', 'u'], ten }: { k: Kho; ds?: PhimGiu[]; ten?: string }): ReactNode {
  const lang = useLang();
  const tat = dangKhoa(k) || !noiDuoc(k), chua = (c: PhimGiu) => c === 't' && !k.sl.tt.co_moc0;
  return <>{ds.map((c) => <button key={c} className={'chay nut-giu' + (k.nut.dang === c ? ' dang' : '')} disabled={tat || chua(c)} title={chua(c) ? 'Measure travel on Setup first' : undefined} onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture?.(e.pointerId); k.nut.giu(c); } }}>{ten ?? TEN_GIU_I18N[lang][c]}</button>)}</>;
}
const NutKhoa = ({ k, lop = '' }: { k: Kho; lop?: string }): ReactNode => { const tx = T9[useLang()]; return <button className={lop} disabled={!noiDuoc(k)} onClick={() => k.phim('k')}>{k.sl.tt.mo_khoa ? tx.aiLock : tx.aiUnlock}</button>; };
const NutDung = ({ k }: { k: Kho }): ReactNode => { const tx = T9[useLang()]; return <button className="dung-ngay" disabled={!noiDuoc(k)} onClick={() => k.dungNgay()}>{tx.aiStop}</button>; };

/** Tập từ góc nào tới góc nào, và mức điện. Tới góc đã đặt là khung tự dừng (giữ gập, giữ duỗi) hoặc tự quay lại (tập ra vào). */
function ChinhTam({ k }: { k: Kho }): ReactNode {
  const tx = T9[useLang()];
  const [d, t] = k.hetCo, a = Math.ceil(d - 0.01), b = Math.floor(t + 0.01), [x, y] = k.tam, duoi = Math.ceil(x - 0.01), gap = Math.floor(y + 0.01), p = (v: number) => ({ '--p': (v - a) / (b - a || 1) } as CSSProperties), noi = noiDuoc(k), m = k.sl.tt.muc_dat;
  return <div className="chinh-tam o">
    {!k.daDo ? <p className="chua-do">{tx.aiNoTravel}</p> : <><label className="truot">{tx.aiFlexMax} <b>{gap}°</b><input type="range" disabled={!noi} min={a} max={b} step={1} value={gap} style={p(gap)} onChange={(e) => k.datTam(duoi, +e.target.value)} /></label>
    <label className="truot">{tx.aiExtMin} <b>{duoi}°</b><input type="range" disabled={!noi} min={a} max={b} step={1} value={duoi} style={p(duoi)} onChange={(e) => k.datTam(+e.target.value, gap)} /></label></>}
    <div className="chinh-muc"><span>{tx.aiPowerAdjust}</span><div><button disabled={!noi || m <= 30} aria-label="Decrease power" onClick={() => k.phim('-')}>−</button><b>{m}%</b><button disabled={!noi || m >= 100} aria-label="Increase power" onClick={() => k.phim('+')}>+</button></div></div>
  </div>;
}

/** Vì sao GSR chưa dùng được, hoặc đã dùng được. */
export function chuGsr(k: Kho, lang: Lang = 'en'): string {
  const t = k.sl.tt, n = k.sl.daCo;
  if (lang === 'en') {
    if (k.sl.phat.dang) return n < 20 ? `buffering ${n}/20 s` : 'replaying benchmark';
    switch (t.ma_gsr) {
      case 1: return 'unworn baseline unset'; case 2: return 'detached / loose';
      case 3: return `stabilizing (${t.cho_yen} s)`; case 4: return 'spike reset';
      default: return n < 20 ? `buffering ${n}/20 s` : 'good contact';
    }
  }
  if (lang === 'zh') {
    if (k.sl.phat.dang) return n < 20 ? `採集中 ${n}/20 秒` : '回放樣本中';
    switch (t.ma_gsr) {
      case 1: return '未記錄空載基準'; case 2: return '未配戴或貼片鬆動';
      case 3: return `等待穩定（${t.cho_yen} 秒）`; case 4: return '剛受碰觸重算';
      default: return n < 20 ? `採集中 ${n}/20 秒` : '配戴良好';
    }
  }
  if (k.sl.phat.dang) return n < 20 ? `đang gom ${n}/20 giây` : 'đang phát lại';
  switch (t.ma_gsr) {
    case 1: return 'chưa ghi mức lúc chưa đeo'; case 2: return 'chưa đeo, hoặc miếng dán hở';
    case 3: return `chờ miếng dán yên, còn ${t.cho_yen} giây`; case 4: return 'vừa bị chạm, đếm lại từ đầu';
    default: return n < 20 ? `đang gom ${n}/20 giây` : 'đang đeo tốt';
  }
}

/** Học máy đang làm gì với xi lanh, một câu. */
export function chuHocMay(k: Kho, lang: Lang = 'en'): string {
  const t = k.sl.tt;
  if (lang === 'en') {
    if (k.soHetHan) return 'awaiting telemetry';
    if (!t.bat) return 'paused — full set power';
    if (t.ly_do === 4) return `EMG hold — capped ${t.muc_dung}%`;
    if (k.sl.daCo < 20) return `buffering ${k.sl.daCo}/20 s GSR`;
    return t.ly_do === 2 ? `discomfort flag — ${t.muc_dung}%` : t.ly_do === 3 ? `EMG active — ${t.muc_dung}%` : 'below 60% gate';
  }
  if (lang === 'zh') {
    if (k.soHetHan) return '等待硬體數據';
    if (!t.bat) return '已關閉 — 全功率運行';
    if (t.ly_do === 4) return `肌電持續用力，降至 ${t.muc_dung}%`;
    if (k.sl.daCo < 20) return `採集 GSR ${k.sl.daCo}/20 秒`;
    return t.ly_do === 2 ? `偵測不適，降至 ${t.muc_dung}%` : t.ly_do === 3 ? `偵測發力，降至 ${t.muc_dung}%` : '低於 60% 門檻';
  }
  if (k.soHetHan) return 'chưa có số từ mạch';
  if (!t.bat) return 'đang tắt, xi lanh chạy đủ mức';
  if (t.ly_do === 4) return `cơ gồng giữ lâu, hạ còn ${t.muc_dung} %`;
  if (k.sl.daCo < 20) return k.sl.daCo ? `mới có ${k.sl.daCo} trên 20 giây GSR` : 'chưa đọc được GSR';
  return t.ly_do === 2 ? `có dấu hiệu khó chịu, hạ còn ${t.muc_dung} %` : t.ly_do === 3 ? `cơ đang gồng, hạ còn ${t.muc_dung} %` : 'dưới mốc 60 %, xi lanh chạy đủ mức';
}

/** Mức điện đi từ người đặt, qua học máy, tới xi lanh. */
function MucDien({ k }: { k: Kho }): ReactNode {
  const lang = useLang(), tx = T9[lang], t = k.sl.tt, ha = t.muc_dung < t.muc_dat;
  const reasons: Record<Lang, string[]> = {
    en: ['No alert', 'Buffering 20 s', 'Discomfort flag', 'EMG active', 'EMG hold >5 s'],
    zh: ['無異常', '未滿 20 秒', '不適跡象', '肌電發力', '持續發力 >5s'],
    vi: ['Không có dấu hiệu', 'Chưa đủ 20 giây GSR', 'Có dấu hiệu khó chịu', 'Cơ đang gồng', 'Cơ gồng giữ lâu'],
  };
  const vi = !t.bat ? tx.aiModelOff : reasons[lang][t.ly_do];
  return <div className={'muc-dien o' + (ha ? ' ha' : '')}><span className="ten">{tx.aiPower}</span><ol><li><b>{t.muc_dat}%</b><small>{lang === 'en' ? 'set' : lang === 'zh' ? '設定' : 'bạn đặt'}</small></li><li className="qua-hm"><b>{ha ? `→ ${MUC_CHAM}%` : (lang === 'en' ? 'unchanged' : lang === 'zh' ? '維持' : 'giữ nguyên')}</b><small>{vi}</small></li><li><b>{t.muc_dung}%</b><small>{lang === 'en' ? 'output' : lang === 'zh' ? '輸出' : 'đang cấp'}</small></li></ol></div>;
}

/** Những số đo đang không có. */
export function thieuGi(k: Kho): string[] {
  if (k.nguon !== 'truc_tiep') return [];
  const t = k.sl.tt, ra: string[] = [];
  if (!Number.isFinite(k.sl.cuoi?.gsr ?? NaN)) ra.push('GSR'); if (k.cam_bien.as5600 !== 'tot' && k.cam_bien.as5600 !== 'yeu' && k.cam_bien.as5600 !== 'manh') ra.push('góc'); if (k.cam_bien.ina219 !== 'tot') ra.push('dòng điện'); if (t.nhip <= 0) ra.push('nhịp tim');
  return ra;
}

// ===== AI =====

/** Màn chính của đồ án: cảm biến -> học máy -> tay máy, và nút chạy ngay tại đây. */
export function ManAI({ k }: { k: Kho }): ReactNode { return k.xem_cach_tinh ? <CachTinh k={k} /> : <DieuKhienAI k={k} />; }

function DieuKhienAI({ k }: { k: Kho }): ReactNode {
  const lang = useLang(), tx = T9[lang];
  const t = k.sl.tt, tt = k.nguon === 'truc_tiep', ha = t.muc_dung < t.muc_dat, [a, b] = k.tam, [x, y] = k.tamHM, hep = t.bot > 0, tron = (p: number, q: number) => `${Math.ceil(p - 0.01)}° ${tx.aiTo} ${Math.floor(q + 0.01)}°`;
  const hang = (ten: string, gt: string, viec: string, xau = false) => <div className={xau ? 'xau' : ''}><dt>{ten}</dt><dd data-so={gt} /><small>{viec}</small></div>;
  const emgNote = lang === 'en'
    ? { sach: t.emg_nghi > 0 ? 'vs rest baseline' : 'rest unset', loc: 'noisy — peaks only', het: 'saturated', bo: 'high noise' }
    : lang === 'zh'
      ? { sach: t.emg_nghi > 0 ? '對比靜息基準' : '未設靜息值', loc: '有雜訊，僅看大幅發力', het: '飽和無效', bo: '雜訊過大' }
      : { sach: t.emg_nghi > 0 ? 'so với lúc nghỉ' : 'chưa ghi lúc nghỉ', loc: t.emg_nghi > 0 ? 'có nhiễu, chỉ thấy gồng mạnh' : 'có nhiễu, ghi lại lúc nghỉ', het: 'nhiễu tràn hết, không dùng', bo: 'nhiễu lớn quá, không dùng' };
  const actNotes = [tx.aiActNormal, tx.aiActWarm, tx.aiActAlert(so(t.bot, 0)), tx.aiActGuard, tx.aiActHold(so(t.bot, 0))];
  return <>
    <ol className="day-ai o">
      <li><h2>{tx.aiSensors}</h2><dl>
        {hang(tx.aiSkin, 'gsr', chuGsr(k, lang), t.ma_gsr !== 0 && !k.sl.phat.dang)}
        {hang(tx.aiMuscle, 'emg_lan', emgNote[emgSao(t)], emgSao(t) === 'het' || emgSao(t) === 'bo' || t.emg_nghi <= 0)}
        {hang(tx.aiAngle, 'goc', tx.aiAngleNote)}
        {hang(tx.aiCurrent, 'dong', tx.aiCurrentNote)}
      </dl></li>
      <li><div className={k.sl.cuoi?.kho_chiu ? 'bao' : ''}><h2>{tx.aiModel}</h2><b className="lon" data-so="xs" /><div className="thanh60"><s data-thanh="xs" /><i /></div><small>{tx.aiGate} <span data-so="dem_moc" /></small></div>
        <div className={'gong-giu' + (t.ly_do === 4 ? ' bao' : '')}><p>{tx.aiGuardHold}<b data-so="gong_giu" /></p>{t.giay_gong < 0 ? <small>{tx.aiNeedFw}</small> : t.emg_nghi > 0 ? <div className="thanh60"><s data-thanh="gong_giu" /></div> : <small>{tx.aiNeedEmgRest}</small>}</div></li>
      <li className={ha || hep ? 'bao' : ''}><h2>{tx.aiActuator}</h2>
        <p>{tx.aiPower}<b>{t.muc_dat}%{ha && <> <em>→</em> {t.muc_dung}%</>}</b></p>
        <p>{tx.aiRom}<b>{tron(a, b)}</b>{hep && <b className="moi"><em>→</em> {tron(x, y)}</b>}</p>
        <small>{!t.bat ? tx.aiModelOff : actNotes[t.ly_do]}</small></li>
    </ol>
    <div className="dk chay-ai o">{!t.mo_khoa ? <NutKhoa k={k} lop="chay" /> : <><NutGiu k={k} ds={['t']} ten={tx.aiHoldTrain} /><NutGiu k={k} /></>}<NutDung k={k} />{t.mo_khoa && <NutKhoa k={k} />}</div>
    <ChinhTam k={k} />
    <canvas className="dai-xs o" data-song="xs" role="img" aria-label="AI discomfort probability over time" />
    <div className="dk ai o">
      {(tt || k.sl.bo) && <button disabled={!noiDuoc(k)} onClick={() => k.phim('p')}>{k.sl.phat.dang ? 'Stop replay' : 'Benchmark replay'}</button>}
      {!tt && !k.sl.phat.dang && <button onClick={() => k.sl.gayKhoChiu()}>{tx.aiSimDiscomfort}</button>}
      {!tt && !k.sl.phat.dang && <button onClick={() => k.sl.gayGong()}>{tx.aiSimGuard}</button>}
      <button disabled={!noiDuoc(k)} onClick={() => k.phim('a')}>{t.bat ? tx.aiDisableMl : tx.aiEnableMl}</button>
      <button onClick={() => { k.nut.nha(); k.xem_cach_tinh = true; k.bao(); }}>{tx.aiHowItWorks}</button>
      <small>{tx.aiFoot}</small>
    </div>
  </>;
}

/** Bên trong máy: 20 số GSR thành 2 con số, 2 con số thành một xác suất. */
function CachTinh({ k }: { k: Kho }): ReactNode {
  const lang = useLang(), tx = T9[lang];
  const sl = k.sl, tt = k.nguon === 'truc_tiep';
  return <>
    <MucDien k={k} />
    <dl className="hai-so o"><div><dt>{tx.aiRise}</dt><dd><b data-so="tang" /> %</dd><small>{tx.aiRiseNote}</small></div><div><dt>{tx.aiFluct}</dt><dd><b data-so="dao" /> %</dd><small>{tx.aiFluctNote}</small></div></dl>
    <p className="cong-thuc o">{so(A, 3)} × <b data-so="tang" /> + {so(BB, 3)} × <b data-so="dao" /> − {so(-C, 3)} = <b data-so="diem_hm" /> <em>→</em> <b className="ra" data-so="xs" /></p>
    <canvas className="g20 o" data-song="g20" role="img" aria-label="20 s GSR input window" />
    <canvas className="dai-xs o" data-song="xs" role="img" aria-label="AI probability over time" />
    <span className="ten-xs">{sl.phat.dang && !tt ? tx.aiSparkPain : tx.aiSparkNote}</span>
    <div className="dk ai o">
      <button className="chay" onClick={() => { k.xem_cach_tinh = false; k.bao(); }}>{tx.aiBackToControl}</button>
      {(tt || sl.bo) && <button disabled={!noiDuoc(k)} onClick={() => k.phim('p')}>{sl.phat.dang ? 'Stop replay' : 'Benchmark replay'}</button>}
      {sl.phat.dang && !tt && [1, 4, 10].map((x) => <button key={x} aria-current={sl.phat.nhanh === x} onClick={() => { sl.phat.nhanh = x; k.bao(); }}>{x}×</button>)}
      <small>{tx.aiCoeffNote(so(A, 3), so(BB, 3), so(-C, 3))}</small>
    </div>
  </>;
}

// ===== SIGNALS =====

export function ManSignals({ k }: { k: Kho }): ReactNode {
  const tx = T9[useLang()];
  const rows: [string, string, string][] = [['emg', tx.sigEmg, 'emg_tho'], ['gsr', tx.sigGsr, 'gsr'], ['goc', tx.sigAngle, 'goc'], ['dong', tx.sigCurrent, 'dong']];
  return <>
    <div className="cac-song o">{rows.map(([m, ten, s]) => <div className="hang-song" key={m}><div><span>{ten}</span><b data-so={s} /></div><canvas data-song={m} role="img" aria-label={ten} /></div>)}</div>
    <dl className="so-nho o"><div><dt>{tx.sigHr}</dt><dd data-so="nhip" /></div><div><dt>{tx.sigSpo2}</dt><dd data-so="spo2" /></div><div><dt>{tx.sigVolt}</dt><dd data-so="dien_ap" /></div><div><dt>{tx.sigRate}</dt><dd>{k.nguon === 'truc_tiep' ? <><b data-so="dong_giay" /> Hz</> : tx.sigSim}</dd></div></dl>
  </>;
}

// ===== ARM =====

export function ManArm({ k }: { k: Kho }): ReactNode {
  const lang = useLang(), tx = T9[lang];
  const tt = k.nguon === 'truc_tiep', ha = k.sl.tt.muc_dung < k.sl.tt.muc_dat;
  return <>
    {!k.tach && <><div className="dk giu-to o"><NutGiu k={k} ds={['g', 'u', 't']} /><NutDung k={k} /></div>
    <ChinhTam k={k} />
    <p className={'ai-ha o' + (ha || k.sl.tt.bot > 0 ? ' bao' : '')}>{!k.sl.tt.bat ? tx.aiModelOff : ha || k.sl.tt.bot > 0 ? `AI: ${[ha && `PWM ${k.sl.tt.muc_dung}%`, k.sl.tt.bot > 0 && `ROM −${so(k.sl.tt.bot, 0)}°/end`].filter(Boolean).join(', ')}` : tx.aiActNormal}</p></>}
    <div className="dk arm o">
      {!k.tach && <NutKhoa k={k} lop="chay" />}
      <button onClick={() => { k.nut.nha(); k.tach = !k.tach; k.bao(); }}>{k.tach ? tx.armAssemble : tx.armExplode}</button>
      {tt && !k.daDo && !k.tach && <button className="canh-bao" onClick={() => k.moSetup('goc')} data-sang="setup">{tx.aiNoTravel}</button>}
      <small>{tt ? 'Emergency: cut 12 V physical switch.' : (lang === 'en' ? 'Virtual twin. Connect ESP32-S3 on Setup for live hardware.' : lang === 'zh' ? '虛擬孿生模型。請至設定頁連接 ESP32-S3。' : 'Đây là cánh tay ảo. Nối mạch ở màn Setup để chạy khung thật.')}</small>
    </div>
  </>;
}

// ===== RECORD =====

function TrucPha({ k }: { k: Kho }): ReactNode {
  const g = k.ghi;
  return <div className="truc-pha o" role="img" aria-label="Thứ tự 7 pha">{CHUOI.map((p, i) => <div key={p.ma} data-loai={p.loai} className={g.tt !== 'cho' && i < g.buoc ? 'qua' : i === g.buoc && (g.tt === 'chay' || g.tt === 'nghi') ? 'dang' : ''} style={{ flexGrow: p.giay }}>{p.loai !== 'chuan_bi' && <><b>{soPha(p)}</b><span>{p.ngan}</span><small>{p.giay} giây</small></>}</div>)}<i className="tien" data-tien /></div>;
}
function O({ k, ten, khoa, rong, phu }: { k: Kho; ten: string; khoa: keyof ThongTin; rong?: boolean; phu?: string }): ReactNode {
  return <label className={rong ? 'rong' : ''}><span>{ten}</span><input value={k.thong_tin[khoa]} placeholder={phu} inputMode={khoa === 'tuoi' || khoa === 'cao' || khoa === 'nang' ? 'decimal' : undefined} onChange={(e) => k.datThongTin({ [khoa]: e.target.value })} /></label>;
}
const taiFile = (ds: { ten: string; chu: string }[]): void => ds.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([f.chu], { type: 'text/plain;charset=utf-8' })); a.download = f.ten; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, i * 350));

/** Pin laptop. Đo cơ phải rút sạc, mà hết pin giữa chừng thì hỏng cả phiên. */
function usePin(): { con: number; sac: boolean } | null {
  const [p, dat] = useState<{ con: number; sac: boolean } | null>(null);
  useEffect(() => {
    let b: (EventTarget & { level: number; charging: boolean }) | null = null; const doc = () => b && dat({ con: Math.round(b.level * 100), sac: b.charging });
    void (navigator as unknown as { getBattery?: () => Promise<typeof b> }).getBattery?.().then((x) => { b = x; doc(); x?.addEventListener('levelchange', doc); x?.addEventListener('chargingchange', doc); }).catch(() => { /* máy bàn */ });
    return () => { b?.removeEventListener('levelchange', doc); b?.removeEventListener('chargingchange', doc); };
  }, []);
  return p;
}

/** Ô nhỏ hiện ở MỌI màn khi đang ghi: pha nào, còn mấy giây, sau đó là gì, và nút dừng. */
export function OGhi({ k, sang }: { k: Kho; sang: () => void }): ReactNode {
  const lang = useLang();
  const g = k.ghi, sau = g.sau;
  const copy = {
    en: {
      recovered: 'Recovered session',
      finished: 'Recording finished — download CSV',
      openRec: 'Open Record',
      openTitle: 'Open Record screen',
      prepare: (next: string) => `Prepare ${next}`,
      paused: 'Paused',
      recording: (next: string) => (next ? `Recording · next ${next}` : 'Recording · final phase'),
      stop: 'Stop',
    },
    zh: {
      recovered: '已恢復未完成錄製',
      finished: '錄製完成 — 請下載 CSV',
      openRec: '開啟錄製頁',
      openTitle: '開啟錄製畫面',
      prepare: (next: string) => `準備 ${next}`,
      paused: '已暫停',
      recording: (next: string) => (next ? `錄製中 · 接著 ${next}` : '錄製中 · 最後階段'),
      stop: '停止',
    },
    vi: {
      recovered: 'Lấy lại được phiên ghi dở',
      finished: 'Đã ghi xong, chưa tải file',
      openRec: 'Mở Record',
      openTitle: 'Mở màn Record',
      prepare: (next: string) => `Chuẩn bị ${next}`,
      paused: 'Đang tạm nghỉ',
      recording: (next: string) => (next ? `Đang ghi, sau đó ${next}` : 'Đang ghi, pha cuối'),
      stop: 'Dừng ghi',
    },
  }[lang];
  if (g.tt === 'xong' && !g.da_tai) return <div className="o-ghi o xong"><span><b>{g.khoi_phuc ? copy.recovered : copy.finished}</b></span><button onClick={sang}>{copy.openRec}</button></div>;
  if (g.tt !== 'chay' && g.tt !== 'nghi') return null;
  const nextLabel = sau ? soPha(sau) : '';
  return <div className={'o-ghi o' + (g.tt === 'nghi' ? ' nghi' : '')} role="status">
    <button className="mo-ghi" title={copy.openTitle} onClick={sang}><b>{g.pha.loai === 'chuan_bi' ? copy.prepare(nextLabel) : `${soPha(g.pha)} ${g.pha.ngan}`}</b><small>{g.tt === 'nghi' ? copy.paused : copy.recording(nextLabel)}</small></button>
    <strong data-so="con_giay" /><button className="dung-ngay" onClick={() => k.dungGhi()}>{copy.stop}</button><i data-thanh="pha" />
  </div>;
}

export function ManRecord({ k }: { k: Kho }): ReactNode {
  const g = k.ghi, tt = k.nguon === 'truc_tiep', noi = noiDuoc(k), t = k.thong_tin, thieu = thieuGi(k), chay = g.tt === 'chay', pin = usePin(), pinYeu = !!pin && !pin.sac && pin.con < 30, sau = g.sau;
  return <>
    {g.tt === 'cho' && <>
      <div className="phieu o"><O k={k} ten="Mã người đo" khoa="ma" phu="N1" /><O k={k} ten="Tuổi" khoa="tuoi" />
        <label><span>Giới</span><select value={t.gioi} onChange={(e) => k.datThongTin({ gioi: e.target.value as ThongTin['gioi'] })}><option value="">chưa chọn</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option></select></label>
        <O k={k} ten="Cao (cm)" khoa="cao" /><O k={k} ten="Nặng (kg)" khoa="nang" />
        <label><span>Tay thuận</span><select value={t.tay_thuan} onChange={(e) => k.datThongTin({ tay_thuan: e.target.value as ThongTin['tay_thuan'] })}><option value="">chưa chọn</option><option value="RIGHT">Phải</option><option value="LEFT">Trái</option></select></label>
        <O k={k} ten="Ghi chú" khoa="ghi_chu" rong phu="ví dụ: vừa uống cà phê" /></div>
      <div className="dk ghi o"><button className="chay" disabled={!noi || !t.ma.trim()} onClick={() => { moTieng(); g.batDau(); }}>Bắt đầu ghi</button><small className={pinYeu ? 'canh-bao' : ''}>{!noi ? 'Nối mạch ở màn Setup trước.' : pinYeu ? `Pin laptop chỉ còn ${pin.con} %. Sạc đầy rồi rút sạc, sau đó hãy ghi.` : thieu.length ? `Đang thiếu: ${thieu.join(', ')}. Vẫn ghi được, nhưng cột đó sẽ trống.` : tt ? 'Chỉ ghi mã N1, N2. Không ghi tên thật. Cứ 5 giây web tự lưu một lần.' : 'Đang mô phỏng: file tải về có chữ MO_PHONG ở đầu tên.'}</small></div>
    </>}
    {(chay || g.tt === 'nghi') && <>
      <p className="viec o" data-so="viec" />
      <div className="dem o"><b data-so="con" /><span>giây nữa<small>{sau ? `rồi tới ${soPha(sau)}: ${sau.ngan}` : 'là hết phiên'}</small><small data-so="tong" /></span></div>
      <div className="song-nho o"><span>Cơ</span><canvas data-song="emg" /><span>Da</span><canvas data-song="gsr" /></div>
      <div className="diem o" role="group" aria-label="Điểm khó chịu"><span>Người được đo nói khó chịu mấy điểm?</span><div>{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} aria-current={g.nrs === n} className={n >= 4 ? 'cao' : ''} onClick={() => g.chamDiem(n)}>{n}</button>)}</div></div>
      <div className="dk ghi o">
        <button className="dung-ngay" onClick={() => k.dungGhi()}>Dừng ghi ngay</button>
        {chay && g.pha.dung_som && <button className="chay som" onClick={() => g.sangPha()}>Đủ rồi, cho nghỉ</button>}
        {chay && g.pha.loai === 'chuan_bi' && <button className="chay" onClick={() => g.sangPha()}>Sẵn sàng, vào luôn</button>}
        <button onClick={() => { k.nut.nha(); g.tamNghi(); }}>{chay ? 'Tạm nghỉ' : 'Ghi tiếp'}</button><button disabled={!chay} onClick={() => g.danhDau()}>Đánh dấu kích thích</button><small className={g.luu.loi || pinYeu ? 'canh-bao' : ''}>{pinYeu ? `Pin laptop còn ${pin.con} %.` : g.luu.loi ? 'Trình duyệt không cho lưu tạm. Đừng đóng trang này.' : 'Phím 0 đến 9: chấm điểm.'}</small>
      </div>
      <div className="dk khung-ghi o"><div>{!k.sl.tt.mo_khoa ? <NutKhoa k={k} lop="chay" /> : <NutGiu k={k} ds={['t', 'g', 'u']} />}</div><small>Không ai đeo khung khi có điện 12 V.</small></div>
    </>}
    {g.tt === 'xong' && <>
      <div className="du-so o"><p>{g.khoi_phuc ? 'Lần trước web bị tắt giữa chừng. Phần đã ghi:' : 'Mỗi pha ghi được bao nhiêu phần số cần có'}</p>{g.duSo().map((d) => <div key={d.ma} className={d.phan >= 0.95 ? '' : 'thieu'}><span>{d.ma.slice(0, 2)}</span><i><s style={{ width: `${d.phan * 100}%` }} /></i><b>{so(d.phan * 100, 0)} %</b></div>)}<small>Từ 95 % trở lên là đủ. Cả phiên có {g.n.toLocaleString('vi-VN')} dòng.</small></div>
      <div className="dk ghi o"><button className="chay" onClick={() => { taiFile(g.taoFile(g.khoi_phuc ? g.ngoai!.thong_tin : t)); g.daTai(); }}>{g.da_tai ? 'Tải lại' : 'Tải file về'}</button><button disabled={!g.da_tai && !g.khoi_phuc} title={g.da_tai || g.khoi_phuc ? undefined : 'Tải file về trước đã'} onClick={() => g.boPhien()}>{g.khoi_phuc && !g.da_tai ? 'Bỏ phiên này' : 'Ghi phiên mới'}</button><small>Mở lại file CSV ở màn Replay để xem cả phiên.</small></div>
    </>}
    <TrucPha k={k} />
  </>;
}

// ===== WIRING =====

function trangThaiMon(k: Kho, lang: Lang): string {
  const wd = WIRING_I18N[lang], st = wd.status, sd = SETUP_I18N[lang].monStatus;
  if (k.nguon !== 'truc_tiep' || k.cap !== 'da noi') return wd.notConnected;
  const c = k.cam_bien, t = k.sl.tt, g = k.sl.cuoi?.gsr ?? NaN;
  const asMap: Record<string, string> = {
    tot: sd.good,
    'khong thay': sd.noSensor,
    'mat nam cham': sd.noMagnet,
    yeu: sd.weakMag,
    manh: sd.strongMag,
  };
  switch (k.day) {
    case 'ina': return c.ina219 === 'tot' ? (k.dien_ap >= 6 ? st.inaOk(so(k.dien_ap, 1)) : st.inaNo12v(so(k.dien_ap, 1))) : st.inaMissing;
    case 'as': return c.as5600 === 'tot' ? st.asOk : st.asState((c.as5600 && asMap[c.as5600]) ?? sd.waiting);
    case 'tim': return t.nhip > 0 ? st.hrOk(t.nhip) : chuTim(k, lang);
    case 'gsr': return Number.isFinite(g) ? st.gsrOk(so(g, 1)) : st.gsrMissing;
    case 'emg': return st.emgHint;
    case 'nguon': return k.dien_ap >= 6 ? st.powerOk(so(k.dien_ap, 1)) : st.powerNo12v;
    default: return c.xi_lanh === 'chay' ? st.actUnlocked : st.actLocked;
  }
}
export function ManWiring({ k }: { k: Kho }): ReactNode {
  const lang = useLang(), wd = WIRING_I18N[lang];
  const m = CAC_MON.find((x) => x.ma === k.day) ?? CAC_MON[0];
  const lm = wd.modules[m.ma];
  return <>
    <div className={'chan o' + (m.chan.length > 8 ? ' nhieu-chan' : '')} key={m.ma}>
      <p className="dau"><span>{m.ma === 'nguon' ? wd.onPower : wd.onSensor}</span><span>{wd.plugInto}</span></p>
      {m.chan.map((c, idx) => {
        const pair = lm.pins[idx];
        return <p key={c.chan}><i style={{ background: MAU_DAY[c.loai] }} /><b>{pair?.[0] ?? c.chan}</b><span>{pair?.[1] ?? c.noi}</span></p>;
      })}
      {(lm.unused ?? m.trong) && <p className="bo-trong"><i /><b>{lm.unused ?? m.trong}</b><span>{wd.unused}</span></p>}
      <div className="luu">{lm.note}</div>
      <div className="tinh-trang">{trangThaiMon(k, lang)}</div>
    </div>
    <div className="dk mon o" role="group" aria-label={wd.chooseAria}>
      {CAC_MON.map((x) => <button key={x.ma} aria-current={x.ma === m.ma} onClick={() => k.chonDay(x.ma)}>{wd.modules[x.ma].name}</button>)}
      <small>{wd.footer}</small>
    </div>
  </>;
}

// ===== REPLAY: phiên lấy mẫu 9 cột =====

const SONG_PHIEN: [string, string][] = [['p_emg', 'Cơ (EMG)'], ['p_gsr', 'Da (GSR), số thô'], ['p_nhip', 'Nhịp tim'], ['p_goc', 'Góc khuỷu'], ['p_diem', 'Điểm tự nói']];
export function ManPhien({ k }: { k: Kho }): ReactNode {
  const p = k.phien_cu!, n = p.giay.length, file = useRef<HTMLInputElement>(null);
  return <>
    <div className="ten-pha o">{p.pha.filter((q) => !q.ma.startsWith('PREP')).map((q) => <span key={q.ma} style={{ left: `${(q.tu / n) * 100}%` }}>{q.ma.slice(0, 2)}</span>)}</div>
    <div className="cac-song phien o">{SONG_PHIEN.map(([m, ten]) => <div className="hang-song" key={m}><div><span>{ten}</span></div><canvas data-song={m} role="img" aria-label={ten} /></div>)}
      <input type="range" aria-label="Thời gian trong phiên" min={0} max={n - 1} step={1} value={k.gio_phien} onChange={(e) => { k.gio_phien = +e.target.value; k.bao(); }} /></div>
    <div className="dk xem o"><b data-so="gio_phien" /><button className="mo-file" onClick={() => file.current!.click()}>Mở file khác</button><button onClick={() => { k.phien_cu = null; k.bao(); }}>Về các lượt của khung</button><small>Dải đỏ nhạt: pha gây khó chịu P4 và P6.</small>
      <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files); e.target.value = ''; }} /></div>
  </>;
}

// ===== REPLAY =====

/** Chuỗi lý lẽ của máy, theo đúng thứ tự thời gian. luc: giây mà máy biết điều đó. */
function cacBuoc(p: PhanTich, het: number): { luc: number; cau: string; phu?: string; la?: boolean }[] {
  if (p.dau < 0) return [{ luc: 0, cau: 'Khung không nặng hơn bình thường' }, { luc: 0, cau: 'Cơ không gồng' }, { luc: het, cau: 'Không có dấu hiệu nào', phu: 'Luật: bình thường', la: false }];
  const t = (x: number) => so(x, 1) + ' giây', ra: ReturnType<typeof cacBuoc> = [];
  const nangTruoc = p.nang_luc !== null && (p.gong_luc === null || p.nang_luc <= p.gong_luc);
  if (p.da_lanh && p.nang_luc !== p.luc_dau && p.gong_luc !== p.luc_dau) ra.push({ luc: p.luc_dau, cau: 'Da nguội đi hơn 2 °C', phu: 'dấu hiệu đầu tiên, ở ' + t(p.luc_dau), la: true });
  else if (p.vuot_bien && !p.nang && !p.gong) ra.push({ luc: p.luc_dau, cau: 'Góc ra ngoài vùng thoải mái', phu: 'dấu hiệu đầu tiên, ở ' + t(p.luc_dau), la: true });
  else ra.push({ luc: p.luc_dau, cau: nangTruoc ? (p.dung_im ? 'Có điện mà khung đứng im' : 'Khung nặng hơn bình thường') : 'Cơ gồng', phu: `đến trước, ở ${t(p.luc_dau)}, góc ${so(p.goc, 0)}°`, la: true });
  if (p.nang && p.gong) { const sau = nangTruoc ? p.gong_luc! : p.nang_luc!; ra.push({ luc: sau, cau: nangTruoc ? 'Cơ gồng' : 'Khung nặng hơn bình thường', phu: `đến sau ${t(Math.abs(p.nang_luc! - p.gong_luc!))}`, la: true }); }
  else ra.push({ luc: Math.min(p.het_xem, het), cau: p.nang ? 'Cơ không gồng' : p.gong ? 'Khung không nặng hơn' : 'Khung không nặng, cơ không gồng', phu: 'đã xem thêm 1,5 giây' });
  if (!p.da_lanh) ra.push({ luc: Math.min(p.het_xem, het), cau: p.vuot_bien ? 'Góc đã vượt vùng thoải mái' : p.gan_bien ? 'Đang gần giới hạn góc' : 'Còn xa giới hạn góc', la: p.gan_bien || p.vuot_bien });
  return ra;
}

function cauLuat(p: PhanTich): string {
  if (p.dau < 0) return 'Không có dấu hiệu nào';
  if (p.da_lanh) return 'Da lạnh đi';
  if (p.vuot_bien) return 'Góc vượt vùng thoải mái';
  if (p.gong && !p.nang) return p.gan_bien ? 'Chỉ cơ gồng, lại gần giới hạn' : 'Chỉ cơ gồng';
  if (p.nang && !p.gong) return p.gan_bien ? 'Chỉ khung nặng, lại gần giới hạn' : 'Chỉ khung nặng, xa giới hạn';
  if (p.gan_bien) return 'Cả hai, lại gần giới hạn';
  if (p.gong_luc! < p.nang_luc!) return 'Cả hai, cơ gồng trước';
  return p.dung_im ? 'Cả hai, khung đứng trước' : 'Cả hai, khung nặng trước';
}

export function ManReplay({ k }: { k: Kho }): ReactNode {
  const p = k.pt_ca_luot, T = k.doDai || 1, B = BANG, khung = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const cho = (t: number) => `${(t / T) * 100}%`;
  const tua = (e: Bam) => { const r = khung.current!.getBoundingClientRect(); k.tua(((e.clientX - r.left) / r.width) * T); };
  const buocGiay = T > 40 ? 10 : T > 12 ? 2 : 1, vach: number[] = []; for (let t = 0; t <= T + 0.01; t += buocGiay) vach.push(t);
  const dau = p && p.dau >= 0;
  return <>
    {p && <ol className="buoc o">
      {cacBuoc(p, T).map((b, i) => <li key={i} data-luc={b.luc} className={b.la ? 'la' : ''}><b>{b.cau}</b>{b.phu && <span>{b.phu}</span>}</li>)}
      <li className="luat" data-luc={k.chot_luc ?? (dau ? p.het_xem : T)}><span>Luật đã dùng</span><b>{cauLuat(p)} <em>→</em> {TEN[p.ket_luan].toLowerCase()}</b></li>
    </ol>}
    <div className="truc" ref={khung} tabIndex={0} role="slider" aria-label="Thời gian trong lượt" aria-valuemin={0} aria-valuemax={+T.toFixed(1)} aria-valuenow={+k.thoiGian.toFixed(1)}
      style={{ left: u(B.trai), right: u(B.phai), bottom: u(B.emg - 2.4), height: u(B.day - B.emg + 2.4 + B.cao) } as CSSProperties}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); k.chay = false; k.bao(); tua(e); }} onPointerMove={(e) => { if (e.buttons & 1) tua(e); }}
      onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0; if (d) { e.preventDefault(); k.chay = false; k.tua(k.thoiGian + d); k.bao(); } }}>
      {vach.map((t) => <span className="giay" key={t} style={{ left: cho(t) }}>{t}</span>)}
      {dau && <div className="cua-so" style={{ left: cho(p.luc_dau), width: cho(Math.min(1.5, T - p.luc_dau)) }}><span>xem 1,5 giây</span></div>}
      {dau && p.nang_luc !== null && <div className={`moc nang ${p.gong_luc === null || p.nang_luc <= p.gong_luc ? 'truoc' : 'sau'}`} style={{ left: cho(p.nang_luc), bottom: u(B.day - B.emg + 2.4) }}><span>Khung nặng{p.gong_luc !== null ? (p.nang_luc <= p.gong_luc ? ', đến trước' : ', đến sau') : ''}</span></div>}
      {dau && p.gong_luc !== null && <div className={`moc gong ${p.nang_luc === null || p.gong_luc < p.nang_luc ? 'truoc' : 'sau'}`} style={{ left: cho(p.gong_luc), top: u(B.day + B.cao - B.emg - 2.5) }}><span>Cơ gồng{p.nang_luc !== null ? (p.gong_luc < p.nang_luc ? ', đến trước' : ', đến sau') : ''}</span></div>}
      {k.chot_luc !== null && <div className={`moc chot ${k.chot_luc / T > 0.93 ? 'phai' : ''}`} style={{ left: cho(k.chot_luc) }}><span>Kết luận</span></div>}
      <div className="dau-doc" data-dau-doc><b data-so="giay" /></div>
    </div>
    <span className="ten-hang" style={{ bottom: u(B.day + B.cao * 0.32) }}>Dòng điện</span><span className="ten-hang" style={{ bottom: u(B.emg - 0.8) }}>Cơ (EMG)</span>
    <div className="dk xem o">
      <button className="chay" onClick={() => k.batTat()}>{k.chay ? 'Dừng' : k.thoiGian >= T - 0.02 ? 'Xem lại' : 'Chạy'}</button>
      {[0.25, 0.5, 1].map((x) => <button key={x} aria-current={k.toc_do_phat === x} onClick={() => { k.toc_do_phat = x; k.bao(); }}>{x === 0.25 ? 'Chậm 4 lần' : x === 0.5 ? 'Chậm 2 lần' : 'Đúng tốc độ'}</button>)}
      <label>Lượt <select value={k.luot.ma} onChange={(e) => k.chonMa(e.target.value)}>{!k.cacLuot().includes(k.luot) && <option value={k.luot.ma}>{k.luot.ten}</option>}{k.cacLuot().map((l) => <option key={l.ma} value={l.ma}>{l.ten}</option>)}</select></label>
      {k.tho_da_ghi.has(k.luot.ma) && <label>Lưu thành <select value="" onChange={(e) => { if (e.target.value) k.luuCsv(e.target.value); }}><option value="">chọn loại lượt</option>{[['tha_long', 'thả lỏng'], ['binh_thuong', 'bình thường'], ['chong', 'có lực chống'], ['tu_gong', 'tự gồng'], ['keo', 'gần giới hạn'], ['ket', 'kẹt']].map(([m, t]) => <option key={m} value={m}>{t}</option>)}</select></label>}
      <button className="mo-file" onClick={() => file.current!.click()}>Mở file CSV</button>
      {k.nguon === 'phat_lai' && <button onClick={() => k.dungMoPhong()}>Về mô phỏng</button>}
      <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files); e.target.value = ''; }} />
      {k.loi_file && <span className="loi-file">{k.loi_file}</span>}
    </div>
  </>;
}

// ===== BASELINE =====

/** Lượt mẫu này người đeo có lỡ gồng không? Nếu có thì nên bỏ. */
function coGong(l: Luot, k: Kho): boolean { return !!k.bc && bonCauHoi(l, k.bc).co_gong.some(Boolean); }

export function ManBaseline({ k }: { k: Kho }): ReactNode {
  const ds = k.cacLuotMau(), bc = k.bc, file = useRef<HTMLInputElement>(null), mp = k.nguon === 'mo_phong', ghi = k.nguon === 'truc_tiep' && k.dang_ghi_mau;
  return <>
    <div className="lo-mau o" role="img" aria-label={`Đã có ${ds.length} trên 5 lượt`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={`${i < ds.length ? 'co' : ''} ${i === ds.length && (k.dang_hinh_thanh || k.dang_ghi_mau) ? 'dang' : ''} ${ds[i] && !mp && coGong(ds[i], k) ? 'hong' : ''}`}><s /><i>{i + 1}</i></span>)}<small>{ds.length < 3 ? 'Cần ít nhất 3 lượt' : `${ds.length} lượt thả lỏng`}</small></div>
    <dl className="so-mau o">
      <div><dt>Gọi là nặng hơn khi vượt dải</dt><dd>{bc ? so(bc.nguong, 2) + ' A' : '--'}</dd></div>
      <div><dt>Gọi là gồng khi EMG vượt</dt><dd>{bc ? so(bc.emg_nghi * GONG_GAP, 1) : '--'}</dd></div>
      <div><dt>Vùng góc thoải mái</dt><dd>{bc ? `${so(bc.goc_duoi, 0)}° đến ${so(bc.goc_gap, 0)}°` : '--'}</dd></div>
    </dl>
    <div className="dk mau o">
      {mp ? <button className="chay" disabled={k.dang_hinh_thanh} onClick={() => k.batDauHinhThanh()}>{k.dang_hinh_thanh ? 'Đang ghép từng lượt' : 'Xem hình thành lại'}</button>
        : ghi ? <><NutGiu k={k} /><button onClick={() => k.batGhiMau(false)}>Dừng ghi</button></> : k.nguon === 'truc_tiep' && <button className="chay" onClick={() => k.batGhiMau(true)}>Ghi lượt thả lỏng</button>}
      {!mp && !ghi && ds.length > 0 && <button onClick={() => k.xoaMau()}>Xóa, ghi lại từ đầu</button>}
      {!ghi && <button onClick={() => file.current!.click()}>Mở file tha_long_*.csv</button>}
      <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files, true); e.target.value = ''; }} />
      {ghi ? dangKhoa(k) ? <small>{CHU_KHOA}</small> : <small data-so="nghi" key="nghi" /> : <small key="thuong">Mỗi người, mỗi lần đeo phải ghi lại.</small>}
      {k.loi_file && <span className="loi-file">{k.loi_file}</span>}
    </div>
  </>;
}

// ===== SETUP =====

const CHU_AS: Record<string, string> = { tot: 'Tốt', 'khong thay': 'Không thấy cảm biến', 'mat nam cham': 'Mất nam châm', yeu: 'Nam châm yếu', manh: 'Nam châm mạnh quá' };
const chuDocGoc = (k: Kho, a: string, lang: Lang = 'vi'): string => {
  const sd = SETUP_I18N[lang].monStatus;
  return a === 'tot' ? sd.good : k.matGoc < 5 ? sd.good : sd.lostAngle(so(k.matGoc, 0));
};

/** Lúc mô phỏng thì mọi cảm biến ảo đều có. */
const coIna = (k: Kho) => (k.nguon === 'truc_tiep' ? k.cam_bien.ina219 : 'tot'), coAs = (k: Kho) => (k.nguon === 'truc_tiep' ? k.cam_bien.as5600 : 'tot');
interface MonDo { ten: string; phu: string; so: string; dat: (k: Kho) => boolean | null; chu: (k: Kho, lang: Lang) => string; lam: (k: Kho) => ReactNode }
/** Thanh đo có vùng tốt ở giữa. */
const Thanh = ({ ten, tu, den, trai, phai }: { ten: string; tu: number; den: number; trai: string; phai: string }): ReactNode => <div className="thanh-do"><span>{trai}</span><div><u style={{ left: `${tu * 100}%`, width: `${(den - tu) * 100}%` }} /><s data-kim={ten} /></div><span>{phai}</span></div>;

/** Cảm biến nhịp tim đang thế nào, một câu ngắn. */
export function chuTim(k: Kho, lang: Lang = 'vi'): string {
  const sd = SETUP_I18N[lang].monStatus;
  const t = k.sl.tt; if (t.nhip > 0) return sd.good;
  return t.tim_tt === 0 ? sd.noSensor : k.giayTim > 1 ? sd.searchingSec(k.giayTim) : sd.searching;
}
/** Điện lưới lọt vào EMG (số chưa lọc) dưới mức này thì mạch lọc tốt. Lấy từ mô phỏng ngày 31/12, cần thử lại trên người thật. */
const NHIEU_TOT = 300;
/** EMG đang thế nào. sach: ít nhiễu. loc: nhiễu tràn một phần, mạch lọc trên phần còn lại. het: tràn hết, không còn gì để đo. bo: nhiễu tràn mà mạch còn chạy bản chưa biết lọc. */
const emgSao = (t: Kho['sl']['tt']): 'sach' | 'loc' | 'het' | 'bo' => (t.emg_kich < 2 ? 'sach' : t.emg_dung < 0 ? 'bo' : Number.isFinite(t.emg_rung) ? 'loc' : 'het');
/** Đã ghi xong chưa: mức GSR lúc chưa đeo (h), hoặc mức cơ lúc nghỉ (n). */
function DaGhi({ k, c }: { k: Kho; c: 'h' | 'n' }): ReactNode {
  const g = k.ghi_muc[c], cu = c === 'h' ? k.sl.tt.gsr_ho : k.sl.tt.emg_nghi, dv = c === 'h' ? ' mV' : '', sai = c === 'h' && gsrHoSai(cu);
  if (g.tt === 'dang') return <small className="ghi-muc">Đang ghi</small>;
  if (g.tt === 'loi') return <small className="ghi-muc canh-bao">Chưa ghi được. {c === 'n' && emgSao(k.sl.tt) === 'het' ? 'Nhiễu tràn hết EMG.' : 'Mạch không trả lời, bấm lại.'}</small>;
  if (!(cu > 0)) return <small className="ghi-muc">Chưa ghi{c === 'h' && <>. Đang đo <b data-so="gsr_mv" /></>}</small>;
  if (sai) return <small className="ghi-muc canh-bao">Đã ghi {so(cu, 0)} mV, nhưng số này sai. Phải từ 1500 tới 1800: tháo hẳn 2 miếng, xem lại dây rồi ghi lại.</small>;
  return <small className="ghi-muc"><strong className="da-xong">{g.tt === 'xong' ? 'Đã ghi xong' : 'Đã có từ lần trước'}</strong> {so(cu, 0)}{dv}{g.tt === 'xong' && `, lúc ${g.gio}`}</small>;
}
const NutGhi = ({ k, c, ten }: { k: Kho; c: 'h' | 'n'; ten: string }): ReactNode => { const g = k.ghi_muc[c]; return <div className="hang-nut"><button className="chay" disabled={!noiDuoc(k) || g.tt === 'dang'} onClick={() => { moTieng(); k.phim(c); }}>{g.tt === 'xong' ? 'Ghi lại' : ten}</button><DaGhi k={k} c={c} /></div>; };
/** 10 giây chờ miếng dán yên, rồi 20 giây gom số. Đủ là AI dùng được. */
function TienDoDa({ k }: { k: Kho }): ReactNode {
  const t = k.sl.tt, n = k.sl.daCo, da = t.ma_gsr === 3 ? 10 - t.cho_yen : t.ma_gsr === 0 ? 10 + n : 0, xong = t.ma_gsr === 0 && n >= 20;
  return <div className="tien-do"><div><i style={{ width: `${(Math.max(0, Math.min(30, da)) / 30) * 100}%` }} /></div><small>{xong ? <><strong className="da-xong">Đã đọc xong</strong> AI dùng được rồi</> : t.ma_gsr === 1 ? 'Làm bước 1 trước' : t.ma_gsr === 2 ? 'Chưa đeo, hoặc miếng dán hở' : t.ma_gsr === 4 ? 'Vừa bị chạm, đếm lại từ đầu' : t.ma_gsr === 3 ? `Chờ miếng dán yên, còn ${t.cho_yen} giây` : `Đang đọc ${n}/20 giây`}</small></div>;
}

function GocThat({ k }: { k: Kho }): ReactNode {
  const d = k.ts.diem, ht = k.ts.ht, [g, datG] = useState(String(Math.round(d[0]?.[1] ?? ht))), [u_, datU] = useState(String(Math.round(d[1]?.[1] ?? 0))), G = Number(g), U = Number(u_), hop = g.trim() !== '' && u_.trim() !== '' && Number.isFinite(G) && Number.isFinite(U) && Math.abs(G - U) >= 20;
  useEffect(() => { datG(String(Math.round(d[0]?.[1] ?? ht))); datU(String(Math.round(d[1]?.[1] ?? 0))); }, [ht, d.length]);
  const tl = k.tiLeGoc, lech = d.length >= 2 && Math.abs(tl - 1) > 0.12;
  return <>
    <div className="goc-that"><label>Gập hết cỡ<input value={g} inputMode="decimal" onChange={(e) => datG(e.target.value)} />°</label><label>Duỗi hết cỡ<input value={u_} inputMode="decimal" onChange={(e) => datU(e.target.value)} />°</label><button className="chay" disabled={!hop} onClick={() => k.datGocThat(G, U)}>Lưu</button></div>
    <small className={lech ? 'canh-bao' : ''}>{lech ? `Góc thật đổi ${so(ht * tl, 0)}° mà cảm biến chỉ đọc ${so(ht, 0)}°. Nam châm chưa nằm đúng tâm trục khuỷu.` : d.length >= 2 ? 'Đã lưu trong mạch, tắt điện không mất.' : 'Lấy thước đo góc đo khuỷu thật ở hai đầu, rồi điền vào. Tay duỗi thẳng là 0°.'}</small>
  </>;
}

const NOI_MON: Record<MucSetup, MonDo> = {
  nguon: { ten: 'Nguồn 12 V', phu: 'INA219', so: 'dien_ap', dat: (k) => coIna(k) === 'tot' && k.dien_ap >= 6, chu: (k, lang) => { const sd = SETUP_I18N[lang].monStatus; return coIna(k) === null ? sd.waiting : coIna(k) !== 'tot' ? sd.noIna : k.dien_ap >= 6 ? sd.good : sd.no12v; },
    lam: (k) => <><ol><li>Cắm adapter 12 V vào ổ có công tắc, đặt sát tay. Đó là nút dừng tạm của bạn.</li><li>Bật công tắc: số phải lên khoảng 12 V.</li><li>Lúc khung chạy, dòng điện phải khác 0. Đang đo <b data-so="dong" />.</li></ol>{k.cam_bien.ina219 === 'khong thay' && <small className="canh-bao">Không thấy INA219: xem lại 4 dây nhỏ VCC, GND, SDA (chân 8), SCL (chân 9).</small>}</> },
  xilanh: { ten: 'Xi lanh', phu: 'BTS7960', so: 'muc', dat: (k) => (k.sl.tt.mo_khoa ? true : null), chu: (k, lang) => { const sd = SETUP_I18N[lang].monStatus; return k.sl.tt.mo_khoa ? sd.unlocked : sd.locked; },
    lam: (k) => <><ol><li>Khung trống, không ai đeo. Bật điện 12 V.</li><li>Bấm Mở khóa, rồi giữ từng nút và nhìn khung thật.</li><li>Giữ gập mà khung lại duỗi: bấm Đảo chiều.</li></ol><div className="hang-nut">{!k.sl.tt.mo_khoa ? <NutKhoa k={k} lop="chay" /> : <NutGiu k={k} />}<NutDung k={k} /><button onClick={() => k.phim('m')}>Đảo chiều</button></div></> },
  goc: { ten: 'Góc', phu: 'AS5600', so: 'goc', dat: (k) => !!coAs(k) && !/khong thay|mat/.test(coAs(k)!) && k.daDo && !k.goc_im, chu: (k, lang) => { const sd = SETUP_I18N[lang].monStatus; const a = coAs(k); const am: Record<string, string> = { 'khong thay': sd.noSensor, 'mat nam cham': sd.noMagnet, yeu: sd.weakMag, manh: sd.strongMag }; return !a ? sd.waiting : k.goc_im ? sd.armStalled : a !== 'tot' && a !== 'yeu' && a !== 'manh' ? (am[a] ?? CHU_AS[a]) : !k.daDo ? (k.ban_cu ? sd.oldFw : sd.unmeasured) : chuDocGoc(k, a, lang); },
    lam: (k) => { const t = k.sl.tt, ht = k.ts.ht; return <>
      <Thanh ten="agc" tu={0.2} den={0.8} trai="Nam châm gần quá" phai="xa quá" />
      <div className="hang-nut">{!t.mo_khoa ? <NutKhoa k={k} lop="chay" /> : k.ban_cu ? null : <NutGiu k={k} ds={['c']} />}<NutDung k={k} /><small className={k.ban_cu || k.goc_im || k.do_hong ? 'canh-bao' : ''}>{k.goc_im ? 'Có điện mà khung đứng yên, nên mạch đã dừng. Xem 3 bước dưới.' : k.ban_cu ? 'Mạch đang chạy bản cũ nên chưa đo được. Nạp bản 02d mới trước.' : t.do_ht === 1 ? 'Đang gập hết cỡ' : t.do_ht === 2 ? 'Đang duỗi hết cỡ' : k.do_hong ? (ht > 0 ? `Lần đo vừa rồi không xong. ${so(ht, 0)}° là số của lần trước.` : 'Lần đo vừa rồi không xong. Giữ nút để đo lại.') : ht > 0 ? `Khung đi được ${so(ht, 0)}°, web cho đi hết.` : 'Khung trống. Giữ tới khi web báo xong.'}</small></div>
      <small>10 giây qua góc đổi <b data-so="goc_doi" />{t.luc_tu >= 0 && <>, lực từ <b>{t.luc_tu}</b></>}</small>
      {k.goc_im ? <ol><li>Khung bị kẹt: tắt 12 V, gỡ chỗ kẹt.</li><li>Điện yếu: {t.muc_dung < t.muc_dat && !k.do_hong ? <>AI đang hạ còn <b>{t.muc_dung} %</b>, bấm Tắt học máy ở màn AI.</> : <>đang <b>{t.muc_dat} %</b>, tăng thêm ở màn Arm.</>} Rồi giữ gập hoặc duỗi: góc đổi 10° là hết báo.</li><li>Khung có chạy mà số góc không đổi: lúc đó mới xem nam châm và dây AS5600, chân DIR nối GND.</li></ol> : ht > 0 ? <GocThat k={k} /> : <small>Khung tự gập hết rồi duỗi hết. Mạch nhớ hai đầu này, nên không cần chốt chặn.</small>}</>; } },
  gsr: { ten: 'Da', phu: 'GSR', so: 'gsr', dat: (k) => k.sl.tt.ma_gsr === 0 || k.sl.tt.ma_gsr === 3, chu: (k, lang) => { const c = chuGsr(k, lang); return c[0].toUpperCase() + c.slice(1); },
    lam: (k) => <><ol><li>Tháo 2 miếng khỏi ngón tay, chờ 3 giây rồi bấm:<NutGhi k={k} c="h" ten="Ghi lúc chưa đeo" /></li><li>Đeo vào ngón trỏ và ngón giữa tay trái, ôm vừa, để tay yên 30 giây:<TienDoDa k={k} /></li></ol><small>Số thường từ 1 tới 20 µS. Không có số: miếng dán hở hoặc đứt dây.</small></> },
  emg: { ten: 'Cơ', phu: 'EMG', so: 'emg_s', dat: (k) => { const s = emgSao(k.sl.tt); return s === 'het' || s === 'bo' || !(k.sl.tt.emg_nghi > 0) ? false : s === 'loc' ? null : true; }, chu: (k, lang) => { const sd = SETUP_I18N[lang].monStatus; const s = emgSao(k.sl.tt), n = k.sl.tt.emg_nghi; return s === 'bo' ? sd.noisy : s === 'het' ? sd.saturated : s === 'loc' ? (n > 0 ? sd.restLabel(so(n, 0)) : sd.noisyNeedRec) : n > 0 ? sd.restLabel(so(n, 0)) : sd.noRest; },
    lam: (k) => { const t = k.sl.tt; return <><ol><li>Rút sạc laptop. Dán cảm biến dọc bắp cơ tay phải.</li><li>Bật 12 V trước, thả lỏng 3 giây rồi bấm:<NutGhi k={k} c="n" ten="Ghi lúc cơ nghỉ" /></li>{t.emg_nghi > 0 && <li>Gồng thử, số phải lên từ 2 lần. Đang <b data-so="emg_lan" />.</li>}</ol>
      <div className="hang"><span>Dán ở</span><div>{([['bap_tay', 'Bắp tay'], ['cang_tay', 'Cẳng tay']] as const).map(([m, x]) => <button key={m} aria-current={k.cho_emg === m} onClick={() => k.datChoEmg(m)}>{x}</button>)}</div></div>
      <small className={emgSao(t) !== 'sach' || t.emg_nhieu >= NHIEU_TOT ? 'canh-bao' : ''}>Điện lưới lọt vào <b data-so="nhieu" />{emgSao(t) === 'sach' ? (t.emg_nhieu >= NHIEU_TOT ? `, nên dưới ${NHIEU_TOT}` : '') : `, cần dưới ${NHIEU_TOT}`}{emgSao(t) === 'sach' ? <>, mạch đã lọc còn <b data-so="emg_s" />.</> : emgSao(t) === 'loc' ? `. Mạch chỉ dùng được ${so(t.emg_dung, 0)} % số đo, nên chỉ nhận ra lúc gồng mạnh.` : `. Tràn ${so(t.emg_kich, 0)} % số đo${emgSao(t) === 'bo' ? ', và bản trên mạch chưa biết lọc' : ', không còn gì để lọc'}. Cho laptop chạy pin, xoay ngược phích adapter 12 V, dán lại cho sát da.`}</small></>; } },
  tim: { ten: 'Nhịp tim', phu: 'SEN0518', so: 'nhip', dat: (k) => (k.sl.tt.nhip > 0 ? true : k.sl.tt.tim_tt === 0 ? false : null), chu: chuTim,
    lam: (k) => { const t = k.sl.tt, g = k.giayTim; return <><ol><li>Gạt công tắc nhỏ trên cảm biến sang I2C.</li><li>Úp đầu ngón tay lên, không ấn mạnh, giữ yên.</li><li>Chờ khoảng 30 giây mới có số đầu tiên. Sau đó 4 giây đổi một lần.</li></ol>
      {t.nhip > 0 ? <small><strong className="da-xong">Đọc được rồi</strong> SpO2 đang là <b data-so="spo2" />. Ngồi yên thì nhịp thường từ 60 tới 100.</small> : <small className={t.tim_tt === 0 || g > 60 ? 'canh-bao' : ''}>{t.tim_tt === 0 ? 'Mạch không thấy cảm biến. Xem lại 4 dây VCC, GND, SDA (chân 8), SCL (chân 9) và công tắc I2C. Cắm lại là mạch tự nhận.' : g > 60 ? `Đã chờ ${g} giây mà chưa có số. ${k.ban_cu ? 'Bản cũ trên mạch chỉ gọi cảm biến này một lần lúc bật điện: bấm nút RESET trên mạch, hoặc nạp bản mới.' : 'Lau khô ngón tay, đổi ngón khác, úp nhẹ hơn.'}` : `Đang tìm nhịp: ${g} giây. Cứ giữ yên.`}</small>}
      <small>Số này để xem và ghi mẫu. Học máy không dùng, vì thử trên người thật nó không giúp đoán đúng hơn.</small></>; } },
};

const SETUP_DETAIL_EN: Record<MucSetup, (k: Kho) => ReactNode> = {
  nguon: () => <><ol><li>Plug the 12 V adapter into a switched outlet within arm&apos;s reach (secondary safety cut-off).</li><li>Switch power ON — reading should rise near 12 V.</li><li>Current should rise above 0 A while the actuator moves: <b data-so="dong" />.</li></ol></>,
  xilanh: (k) => <><ol><li>Confirm the frame is empty and 12 V power is ON.</li><li>Click Unlock, then hold flex/extend while observing the real frame.</li><li>If directions are reversed, click Invert direction.</li></ol><div className="hang-nut">{!k.sl.tt.mo_khoa ? <NutKhoa k={k} lop="chay" /> : <NutGiu k={k} />}<NutDung k={k} /><button onClick={() => k.phim('m')}>Invert direction</button></div></>,
  goc: (k) => <><Thanh ten="agc" tu={0.2} den={0.8} trai="Magnet too close" phai="too far" /><div className="hang-nut">{!k.sl.tt.mo_khoa ? <NutKhoa k={k} lop="chay" /> : k.ban_cu ? null : <NutGiu k={k} ds={['c']} />}<NutDung k={k} /><small>{k.ts.ht > 0 ? `Measured travel: ${so(k.ts.ht, 0)}°.` : 'Empty frame. Hold until calibration finishes.'}</small></div><small>10 s angle delta: <b data-so="goc_doi" /></small></>,
  gsr: (k) => <><ol><li>Remove both finger straps, wait 3 s, then record unworn baseline:<NutGhi k={k} c="h" ten="Record unworn" /></li><li>Wear on left index and middle fingers and stay still 30 s:<TienDoDa k={k} /></li></ol><small>Typical range: 1–20 µS. Blank reading indicates loose strap or open lead.</small></>,
  emg: (k) => <><ol><li>Unplug laptop charger. Place sensor along the right biceps/forearm belly.</li><li>Power 12 V first, relax 3 s, then record rest baseline:<NutGhi k={k} c="n" ten="Record rest" /></li></ol><div className="hang"><span>Placement</span><div>{([['bap_tay', 'Biceps'], ['cang_tay', 'Forearm']] as const).map(([m, x]) => <button key={m} aria-current={k.cho_emg === m} onClick={() => k.datChoEmg(m)}>{x}</button>)}</div></div><small>AC hum: <b data-so="nhieu" /> (target &lt; {NHIEU_TOT}). Filtered: <b data-so="emg_s" />.</small></>,
  tim: (k) => <><ol><li>Set the onboard micro-switch to I2C mode.</li><li>Rest fingertip gently without pressing hard.</li><li>Wait ~30 s for the first lock; updates every 4 s thereafter.</li></ol><small>{k.sl.tt.nhip > 0 ? <>SpO2: <b data-so="spo2" />. Resting HR is typically 60–100 bpm.</> : 'Displayed for monitoring and CSV logging only — not used by the ML model.'}</small></>,
};

const SETUP_DETAIL_ZH: Record<MucSetup, (k: Kho) => ReactNode> = {
  nguon: () => <><ol><li>將 12 V 變壓器插入附開關的插座並放在手邊作為備用斷電。</li><li>開啟電源後，讀數應上升至約 12 V。</li><li>推桿運行時電流應大於 0 A：目前 <b data-so="dong" />。</li></ol></>,
  xilanh: (k) => <><ol><li>確認支架未配戴且 12 V 電源已開啟。</li><li>點擊解鎖後，按住屈曲／伸展並觀察實際方向。</li><li>若方向相反，請點擊反轉方向。</li></ol><div className="hang-nut">{!k.sl.tt.mo_khoa ? <NutKhoa k={k} lop="chay" /> : <NutGiu k={k} />}<NutDung k={k} /><button onClick={() => k.phim('m')}>反轉方向</button></div></>,
  goc: (k) => <><Thanh ten="agc" tu={0.2} den={0.8} trai="磁鐵過近" phai="過遠" /><div className="hang-nut">{!k.sl.tt.mo_khoa ? <NutKhoa k={k} lop="chay" /> : k.ban_cu ? null : <NutGiu k={k} ds={['c']} />}<NutDung k={k} /><small>{k.ts.ht > 0 ? `已量測行程：${so(k.ts.ht, 0)}°。` : '請保持支架空載並按住量測行程。'}</small></div><small>10 秒角度變化：<b data-so="goc_doi" /></small></>,
  gsr: (k) => <><ol><li>取下兩個手指貼片，等待 3 秒後記錄空載基準：<NutGhi k={k} c="h" ten="記錄空載基準" /></li><li>配戴於左手食指與中指並靜止 30 秒：<TienDoDa k={k} /></li></ol><small>正常範圍約 1–20 µS；無讀數代表貼片鬆脫或斷線。</small></>,
  emg: (k) => <><ol><li>拔除筆電充電器，將感測器貼於右臂肌腹。</li><li>先開 12 V 並放鬆 3 秒後記錄靜息值：<NutGhi k={k} c="n" ten="記錄靜息基準" /></li></ol><div className="hang"><span>貼片位置</span><div>{([['bap_tay', '上臂'], ['cang_tay', '前臂']] as const).map(([m, x]) => <button key={m} aria-current={k.cho_emg === m} onClick={() => k.datChoEmg(m)}>{x}</button>)}</div></div><small>工頻干擾：<b data-so="nhieu" />（建議 &lt; {NHIEU_TOT}），濾波後：<b data-so="emg_s" />。</small></>,
  tim: (k) => <><ol><li>將板上的小撥動開關切換至 I2C 模式。</li><li>指尖輕放感測器，勿用力按壓。</li><li>約需 30 秒出現首次讀數，之後每 4 秒更新。</li></ol><small>{k.sl.tt.nhip > 0 ? <>血氧 SpO2：<b data-so="spo2" />。靜息心率通常為 60–100 bpm。</> : '僅供即時檢視與錄製紀錄，不納入 AI 模型判斷。'}</small></>,
};

export function ManSetup({ k }: { k: Kho }): ReactNode {
  const lang = useLang(), sl = SETUP_I18N[lang];
  const noi = k.cap === 'da noi', tt = k.nguon === 'truc_tiep', chon = k.muc_setup ?? (noi ? MUC_SETUP.find((m) => !NOI_MON[m].dat(k)) : null) ?? 'nguon', m = NOI_MON[chon];
  const monTitle = sl.monNames[chon];
  const vua = k.vua_xong?.luc; useEffect(() => { if (vua) bipXong(); }, [vua]);
  const detailNode = lang === 'en' ? SETUP_DETAIL_EN[chon](k) : lang === 'zh' ? SETUP_DETAIL_ZH[chon](k) : m.lam(k);
  return <>
    <div className="noi o">
      <button className="chinh" disabled={(k.cap === 'dang noi' && !k.loi_cap) || !coWebSerial()} onClick={() => void (noi || k.cap === 'dang noi' ? k.ngatMach() : k.noiMach())}>{noi ? sl.disconnect : k.cap === 'dang noi' ? (k.loi_cap ? sl.disconnectRetry : sl.connecting) : k.cap === 'mat ket noi' ? sl.reconnect : sl.connect}</button>
      {tt && <button onClick={() => k.dungMoPhong()}>{sl.useSim}</button>}
      {!coWebSerial() && <small>{sl.noSerial}</small>}
      {noi ? <div className="mach-bao">{sl.rxPrefix} <b data-so="dong_giay">0</b> {sl.rxSuffix}{k.loi_bao.slice(-4).map((s, i) => <span key={i}>{s}</span>)}</div> : <ol className="huong-dan">{sl.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>}
    </div>
    <div className="cam-bien o" role="tablist" aria-label={sl.tabAria}>{MUC_SETUP.map((x) => { const q = NOI_MON[x], d = q.dat(k), co = !tt || noi; return <button key={x} role="tab" aria-selected={x === chon} className={`cb ${co ? (d ? 'tot' : d === false ? 'hong' : '') : ''}`} onClick={() => k.moSetup(x)}><span className="t">{sl.monNames[x]}<small>{q.phu}</small></span><b data-so={q.so} /><span className="tt">{co ? q.chu(k, lang) : sl.notConnected}</span></button>; })}</div>
    <div className="chi-tiet o" key={chon} role="tabpanel" aria-label={monTitle}><h2>{monTitle}</h2>{detailNode}</div>
  </>;
}
