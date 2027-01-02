// LOPCHU.TSX - Toàn bộ chữ và nút. Phần chung của mọi màn nằm ở đây, phần riêng của từng màn nằm trong CacMan.tsx.
import { Fragment, memo, type ReactNode } from 'react';
import { CHAN_ESP } from '../canh/ban_mach.ts';
import { TICK_DAO, TICK_TANG } from '../canh/doi_hoc_may.ts';
import { CHI_TIET, VANH } from '../canh/hinh.ts';
import { CAC_MON } from '../canh/so_do_day.ts';
import { CAC_MAN, NHOM_MAN, dungKho, type Kho } from '../nguon/kho.ts';
import { trScenario } from './ui_i18n.ts';
import { GIAY_BAO, MOC } from '../luat/hoc_may.ts';
import { TONG } from '../nguon/kich_ban.ts';
import { useLang, setLang } from '../agent/langStore.ts';
import type { Lang } from '../agent/i18n.ts';
import { CONNECT_BANNER, MAN9_LABEL, T9, VERDICT9, WIRING_I18N } from './t9.ts';

/** Đang mất một cảm biến mà chưa có kết luận nào: không được nói "bình thường". */
const thieuSo = (k: Kho): boolean => !!k.thieu && k.trang_thai !== 'da chot' && k.trang_thai !== 'chua co mau' && (k.man === 'live' || k.man === 'replay');
/** Màn đang cần số sống từ mạch mà mạch chưa nối hoặc đang im. Trả về [câu to, câu nhỏ]. */
function matMach(k: Kho): [string, string] | null {
  if (k.nguon !== 'truc_tiep' || k.man === 'replay' || k.man === 'baseline' || k.man === 'wiring' || k.man === 'setup') return null;
  if (k.cap !== 'da noi') return [k.cap === 'mat ket noi' ? 'Mất kết nối' : 'Chưa nối mạch', k.loi_cap || 'Sang màn Setup để nối cáp USB.'];
  return k.machIm ? ['Mạch im lặng', CHU_IM] : null;
}
const CHU_IM = 'Cổng vẫn mở nhưng không có số nào tới. Xem lại cáp, hoặc bấm nút RESET trên mạch.';

import { CHU_KHOA, ManAI, ManArm, ManBaseline, ManPhien, ManRecord, ManReplay, ManSetup, ManSignals, ManWiring, NutGiu, OGhi, chuGsr, chuHocMay, dangKhoa, thieuGi } from './CacMan.tsx';

/** Câu to nhất trên màn hình, và câu nhỏ bên dưới. */
function cau(k: Kho, lang: Lang): [string, string] {
  const mat = matMach(k), sl = k.sl, g = k.ghi, tx = T9[lang];
  if (mat && !(k.man === 'record' && g.tt !== 'cho')) return mat;
  switch (k.man) {
    case 'ai':
      if (k.xem_cach_tinh) return [sl.daCo < 20 ? (lang === 'en' ? 'Buffering data' : lang === 'zh' ? '採集數據中' : 'Đang gom số') : sl.cuoi!.kho_chiu ? (lang === 'en' ? 'Discomfort evidence' : lang === 'zh' ? '偵測到不適跡象' : 'Có dấu hiệu khó chịu') : sl.cuoi!.xs >= MOC ? (lang === 'en' ? 'Monitoring spike' : lang === 'zh' ? '正在觀察' : 'Đang xem thêm') : VERDICT9[lang]['BINH THUONG'], tx.aiHillSub];
      if (!k.nut.dang && k.dung_vi && !k.dung_vi.toi) return [lang === 'en' ? 'Auto-stopped' : lang === 'zh' ? '已自動停止' : 'Đã tự dừng', k.dung_vi.chu];
      if (!sl.tt.bat) return [lang === 'en' ? 'AI model paused' : lang === 'zh' ? 'AI 模型已關閉' : 'Học máy đang tắt', sl.cuoi?.kho_chiu ? (lang === 'en' ? 'Model flags discomfort, but actuator runs at set speed.' : lang === 'zh' ? '模型偵測到不適，但支架維持設定速度。' : 'Máy vẫn thấy dấu hiệu khó chịu, nhưng tay máy không chậm lại.') : (lang === 'en' ? 'Actuator runs as configured.' : lang === 'zh' ? '支架按設定參數運行。' : 'Tay máy chạy đúng như bạn đặt.')];
      if (sl.tt.ly_do === 4) return [lang === 'en' ? 'Discomfort evidence' : lang === 'zh' ? '偵測到不適跡象' : 'Có dấu hiệu khó chịu', lang === 'en' ? 'Sustained EMG guarding >5 s. AI slows motor & narrows ROM — never hard-stops.' : lang === 'zh' ? '肌電持續用力超過 5 秒，AI 自動降速並縮窄範圍，不強制硬停。' : 'Cơ gồng giữ quá 5 giây. AI cho tay máy chậm lại và tập nhẹ hơn, không bắt dừng.'];
      if (sl.daCo < 20) return [lang === 'en' ? 'Buffering 20 s' : lang === 'zh' ? '採集 20 秒緩衝' : 'Đang gom số', sl.tt.ma_gsr === 1 || sl.tt.ma_gsr === 2 ? `GSR: ${chuGsr(k, lang)}. ${tx.toSetup}.` : `GSR: ${chuGsr(k, lang)}.`];
      if (sl.cuoi!.kho_chiu) return [lang === 'en' ? 'Discomfort evidence' : lang === 'zh' ? '偵測到不適跡象' : 'Có dấu hiệu khó chịu', lang === 'en' ? 'Skin conductance rose fast. AI slows motor & trims ROM — never hard-stops.' : lang === 'zh' ? '皮電導上升加快，AI 降速並收窄角度範圍，絕不硬停。' : 'Da tay ra mồ hôi nhanh hơn. AI cho tay máy chậm lại và tập nhẹ hơn, không bắt dừng.'];
      if (sl.cuoi!.xs >= MOC) return [lang === 'en' ? 'Checking spike' : lang === 'zh' ? '正在觀察' : 'Đang xem thêm', lang === 'en' ? `Above 60% gate. Must sustain ${GIAY_BAO} s continuously to trigger adaptation.` : lang === 'zh' ? `已超過 60% 門檻，需持續 ${GIAY_BAO} 秒才會啟動保護。` : `Đã vượt mốc 60 %. Phải vượt ${GIAY_BAO} giây liền thì AI mới chỉnh tay máy.`];
      return [VERDICT9[lang]['BINH THUONG'], sl.tt.bot > 0 ? (lang === 'en' ? 'Cleared. AI is gradually restoring your ROM range.' : lang === 'zh' ? '已恢復平穩，AI 正逐步還原訓練範圍。' : 'Đã hết khó chịu. AI đang trả lại tầm tập từng chút một.') : (lang === 'en' ? 'Skin conductance steady. AI lets actuator run as configured.' : lang === 'zh' ? '皮電平穩，AI 讓支架按設定範圍運行。' : 'Da tay chưa có thay đổi đáng kể. AI để tay máy chạy như bạn đặt.')];
    case 'signals': { const t = thieuGi(k); return [!t.length ? tx.sigTitle : t.length > 1 ? (lang === 'en' ? `Missing ${t.length} signals` : lang === 'zh' ? `缺少 ${t.length} 項訊號` : `Thiếu ${t.length} số đo`) : (lang === 'en' ? `Missing ${t[0]}` : lang === 'zh' ? `缺少 ${t[0]}` : `Thiếu ${t[0]}`), t.length ? `${t.join(', ')}.` : tx.sigSub]; }
    case 'arm': {
      const d = k.nut.dang;
      if (k.tach) return [tx.armExplodedTitle, tx.armExplodedSub];
      if (!d && k.dung_vi) return [k.dung_vi.toi ? (lang === 'en' ? 'Target reached' : lang === 'zh' ? '已到達目標' : 'Đã tới nơi') : (lang === 'en' ? 'Auto-stopped' : lang === 'zh' ? '已自動停止' : 'Đã tự dừng'), k.dung_vi.chu];
      if (dangKhoa(k)) return [tx.armLockedTitle, tx.armLockedSub];
      return d ? [{ g: lang === 'en' ? 'Flexing' : lang === 'zh' ? '屈曲中' : 'Đang gập', u: lang === 'en' ? 'Extending' : lang === 'zh' ? '伸展中' : 'Đang duỗi', t: lang === 'en' ? 'Training' : lang === 'zh' ? '訓練中' : 'Đang tập', c: lang === 'en' ? 'Calibrating' : lang === 'zh' ? '量測中' : 'Đang đo' }[d], lang === 'en' ? 'Release button to stop.' : lang === 'zh' ? '放開即停。' : 'Nhả tay ra là dừng.'] : [tx.armIdle, tx.armIdleSub];
    }
    case 'record':
      if (g.tt === 'cho') return [tx.recordTitle, tx.recordSub];
      if (g.tt === 'xong') return [g.khoi_phuc ? (lang === 'en' ? 'Session recovered' : lang === 'zh' ? '已恢復未完成錄製' : 'Lấy lại được phiên dở') : g.tongDaQua < TONG - 1 ? (lang === 'en' ? 'Recording stopped' : lang === 'zh' ? '已停止錄製' : 'Đã dừng ghi') : (lang === 'en' ? 'Recording complete' : lang === 'zh' ? '錄製完成' : 'Đã ghi xong'), g.da_tai ? (lang === 'en' ? 'File saved locally.' : lang === 'zh' ? '檔案已下載。' : 'Đã tải file về máy.') : (lang === 'en' ? 'Download CSV to save.' : lang === 'zh' ? '請下載檔案儲存。' : 'Hãy tải file về máy.')];
      if (mat) return [mat[0], lang === 'en' ? 'Timer paused waiting for USB reconnect.' : lang === 'zh' ? '計時已暫停，等待重新連線。' : 'Đồng hồ đang đứng lại chờ mạch. Nối lại thì ghi tiếp, không mất phần đã có.'];
      return [g.tt === 'nghi' ? (lang === 'en' ? 'Paused' : lang === 'zh' ? '已暫停' : 'Đang tạm nghỉ') : g.pha.loai === 'chuan_bi' ? (lang === 'en' ? 'Prepare' : lang === 'zh' ? '準備' : 'Chuẩn bị') : `${g.pha.ma.slice(0, 2)}: ${g.pha.ngan}`, ''];
    case 'wiring': { const m = CAC_MON.find((x) => x.ma === k.day) ?? CAC_MON[0]; const lm = WIRING_I18N[lang].modules[m.ma]; return [lm.name, lm.desc]; }
    case 'baseline': { const n = k.cacLuotMau().length;
      return [k.dang_hinh_thanh ? (lang === 'en' ? `Relaxed run ${n + 1}` : lang === 'zh' ? `放鬆回合 ${n + 1}` : `Lượt thả lỏng ${n + 1}`) : k.bc ? (lang === 'en' ? 'Baseline ready' : lang === 'zh' ? '基線已建立' : 'Đã có đường mẫu') : n ? (lang === 'en' ? `${n} runs recorded` : lang === 'zh' ? `已錄製 ${n} 次` : `Mới có ${n} lượt`) : (lang === 'en' ? 'No baseline' : lang === 'zh' ? '尚無基線' : 'Chưa có đường mẫu'),
        lang === 'en' ? 'Shaded band shows relaxed current across angles. Out-of-band spikes flag load.' : lang === 'zh' ? '陰影帶為放鬆時的正常電流範圍，超出即判定負載偏高。' : (k.dang_hinh_thanh ? 'Mỗi lượt để lại một nét mảnh. Các nét chồng lên nhau thành dải bình thường.' : 'Dải mờ là dòng điện bình thường ở từng góc. Nét đo ra khỏi dải là khung đang nặng hơn.')]; }
    case 'setup': if (k.vua_xong && !k.machIm) return [k.vua_xong.to, k.vua_xong.nho]; return [k.machIm ? (lang === 'en' ? 'Board silent' : lang === 'zh' ? '裝置無回應' : 'Mạch im lặng') : k.cap === 'da noi' ? (lang === 'en' ? 'Connected' : lang === 'zh' ? '已連接硬體' : 'Mạch đã nối') : k.cap === 'dang noi' ? (lang === 'en' ? 'Connecting…' : lang === 'zh' ? '連線中…' : 'Đang nối mạch') : k.cap === 'mat ket noi' ? (lang === 'en' ? 'Disconnected' : lang === 'zh' ? '連線中斷' : 'Mất kết nối') : tx.setupTitle, k.machIm ? CHU_IM : k.loi_cap || tx.setupSub];
    case 'replay': if (!k.phien_cu && k.nguon === 'truc_tiep' && !k.luot_da_ghi.length) return [lang === 'en' ? 'No runs yet' : lang === 'zh' ? '尚無回合' : 'Chưa có lượt nào', lang === 'en' ? 'Run a session on Arm or open a recorded CSV file.' : lang === 'zh' ? '請於手臂頁執行一次，或開啟 CSV 檔案。' : 'Cho khung chạy một lượt ở màn Arm, hoặc mở file CSV đã ghi.'];
      if (k.phien_cu) return [k.phien_cu.mo_phong ? (lang === 'en' ? 'Simulated session' : lang === 'zh' ? '模擬回合' : 'Phiên mô phỏng') : (lang === 'en' ? 'Recorded session' : lang === 'zh' ? '已錄製回合' : 'Phiên đã ghi'), k.phien_cu.ten];
  }
  if (thieuSo(k)) return [lang === 'en' ? 'Missing sensor' : lang === 'zh' ? '缺少感測數據' : 'Thiếu số đo', k.thieu === 'goc' ? (lang === 'en' ? 'Cannot read AS5600 angle.' : lang === 'zh' ? '無法讀取 AS5600 角度。' : 'Không đọc được góc. Máy không biết khung đang ở đâu.') : (lang === 'en' ? 'Cannot read INA219 current.' : lang === 'zh' ? '無法讀取 INA219 電流。' : 'Không đọc được dòng điện. Máy không biết khung có nặng hay không.')];
  switch (k.trang_thai) {
    case 'chua co mau': return [lang === 'en' ? 'No baseline' : lang === 'zh' ? '尚無基線' : 'Chưa có đường mẫu', lang === 'en' ? 'Record 3 relaxed runs on Baseline.' : lang === 'zh' ? '請於基線頁錄製 3 次放鬆動作。' : 'Hãy ghi 3 lượt thả lỏng ở màn Baseline.'];
    case 'dang doi': return [lang === 'en' ? 'Waiting for motion' : lang === 'zh' ? '等待動作' : 'Đang chờ khung chạy', lang === 'en' ? 'Telemetry received. Run begins on movement.' : lang === 'zh' ? '已收到數據，移動時開始計算。' : 'Có số từ mạch rồi. Lượt đo bắt đầu khi khung chạy.'];
    case 'dang xem them': return [lang === 'en' ? 'Verifying…' : lang === 'zh' ? '正在確認…' : 'Đang xem thêm', lang === 'en' ? 'Anomaly spotted. Confirming over 1.5 s window.' : lang === 'zh' ? '偵測到異常，觀察 1.5 秒再下結論。' : 'Có dấu hiệu lạ. Máy xem thêm 1,5 giây rồi mới kết luận.'];
    case 'da chot': return [VERDICT9[lang][k.ket_luan], lang === 'vi' ? k.vi_sao : `${VERDICT9[lang][k.ket_luan]} — deterministic 4-quadrant physics rules (co_che.ts).`];
    default: return [VERDICT9[lang]['BINH THUONG'], lang === 'en' ? 'Current inside relaxed band. Muscle relaxed.' : lang === 'zh' ? '電流位於正常範圍，肌肉放鬆。' : 'Dòng điện nằm trong dải bình thường. Cơ thả lỏng.'];
  }
}

/** Số trên màn hình từ đâu ra. Luôn hiện, ở mọi màn. */
export function nguonChu(k: Kho, lang: Lang = 'en'): string {
  if (k.sl.phat.dang) return lang === 'en' ? 'Replaying PainMonit GSR benchmark record' : lang === 'zh' ? '回放 PainMonit 基準皮電樣本' : `PHÁT LẠI GSR của PainMonit`;
  if (k.nguon === 'mo_phong') return CONNECT_BANNER[lang];
  if (k.nguon === 'phat_lai') return `Replay: ${k.luot.ten}`;
  if (k.man === 'replay') return `Replay: ${k.phien_cu?.ten ?? k.luot.ten}`;
  return k.cap === 'da noi' ? (lang === 'en' ? 'Live from ESP32-S3' : lang === 'zh' ? 'ESP32-S3 即時連線' : 'Trực tiếp từ mạch') : CONNECT_BANNER[lang];
}

/** Chữ hiện ra từng từ, trồi lên từ sau một mép che. */
export const ChuHien = memo(function ChuHien({ chu, lop }: { chu: string; lop: string }) {
  return <h1 className={lop + (chu.length > 11 ? ' dai' : '')} aria-live="polite" aria-label={chu}><span key={chu} className="dong">{chu.split(' ').map((w, i) => <Fragment key={i}><span className="tu" style={{ '--i': i } as React.CSSProperties}><i>{w}</i></span>{' '}</Fragment>)}</span></h1>;
});

/** Mấy câu lớn sẽ hiện về sau (câu dài, câu đỏ, câu rỗng ruột). Chỉ dùng để vẽ thử lúc đang tải, xem main.tsx. */
export function CauVeThu(): ReactNode {
  return <>{([['', 'Đang xem thêm'], ['la', 'Bị kéo quá mức'], ['la', 'Bị kẹt'], ['chuaro', 'Chưa rõ']] as const).map(([la, c]) => <div className="lop" data-kieu="1" data-man="live" data-la={la} key={c}><div className="loi o"><ChuHien lop="kq" chu={c} /><p className="ly"><span>Có dấu hiệu lạ.</span></p></div></div>)}</>;
}

function CauHoi({ lop, cau, co, tat, yes, no }: { lop: string; cau: string; co: boolean; tat: boolean; yes: string; no: string }) {
  return <div className={`hoi ${lop} o ${co ? 'co' : ''} ${tat ? 'tat' : ''}`}><span className="q">{cau}</span><span className="tl"><i className={!tat && !co ? 'dung' : ''}>{no}</i><i className={!tat && co ? 'dung' : ''}>{yes}</i></span></div>;
}

/** Chữ gắn vào vật trong cảnh 3D. Chỗ đứng do canh.ts tính mỗi khung hình. */
function NhanCanh({ k, lang }: { k: Kho; lang: Lang }) {
  const man = k.man, tx = T9[lang];
  if (man === 'ai' && k.xem_cach_tinh) return <>
    {TICK_TANG.map((t) => <span className="nhan am" data-nhan={'ht' + t} key={'t' + t}>{t > 0 ? '+' + t : t < 0 ? '−' + -t : 0}</span>)}{TICK_DAO.map((t) => <span className="nhan am" data-nhan={'hd' + t} key={'d' + t}>{t}</span>)}
    <span className="nhan truc-ten" data-nhan="h_tang">{tx.aiAxisRise}</span><span className="nhan truc-ten" data-nhan="h_dao">{tx.aiAxisFluct}</span><span className="nhan moc60" data-nhan="h_moc">{tx.aiRedLine}</span><span className="nhan bi" data-nhan="h_bi" />
  </>;
  if (man === 'wiring') {
    const wd = WIRING_I18N[lang];
    return <>
      {CAC_MON.map((m) => <button className="nhan mon" data-nhan={'m_' + m.ma} key={m.ma} aria-current={k.day === m.ma} onClick={() => k.chonDay(m.ma)}>{m.ma === 'nguon' ? wd.pcb.adapter : wd.modules[m.ma].name}</button>)}
      <span className="nhan mon-phu" data-nhan="m_esp">{wd.pcb.esp}</span><span className="nhan mon-phu" data-nhan="m_xi">{wd.pcb.actuator}</span><button className="nhan mon-phu" data-nhan="m_chi" onClick={() => k.chonDay('nguon')}>{wd.pcb.fuse}</button><button className="nhan mon-phu" data-nhan="m_dung" onClick={() => k.chonDay('nguon')}>{wd.pcb.estop}</button>
      {CHAN_ESP.map((c) => <span className="nhan chan-esp" data-nhan={'e' + c} key={c}>{c.slice(1)}</span>)}
      {CHAN_MON.map((c, i) => <span className="nhan chan-mon" data-nhan={'c' + i} key={i}>{c}</span>)}
    </>;
  }
  return <>
    {VANH.LO.map((g) => <span className="nhan do" data-nhan={'do' + g} key={g}>{g}</span>)}
    {[0, 1, 2, 3].map((g) => <span className="nhan am" data-nhan={'A' + g} key={g}>{g} A</span>)}
    {man === 'baseline' && <><span className="nhan am" data-nhan="b_gap">gập</span><span className="nhan am" data-nhan="b_duoi">duỗi</span></>}
    <span className="nhan emg" data-nhan="emg"><em>{tx.emgTimes[0]}</em><b data-chu /> {tx.emgTimes[1]}</span>
    {(man === 'setup' || man === 'signals') && ([['s_as', 'AS5600'], ['s_emg', 'EMG'], ['s_xi', 'INA219']] as const).map(([m, t]) => <span className={'nhan cho ' + m + (m === 's_emg' && k.cho_emg === 'cang_tay' ? ' duoi' : '')} data-nhan={m} key={m}><s /><em>{t}</em></span>)}
    {k.daDo && ((man === 'arm' && !k.tach) || man === 'ai') && <><span className={'nhan gh' + (k.sl.tt.bot > 0 ? ' hep' : '')} data-nhan="s_duoi">{tx.aiExtMin} {Math.ceil(k.tamHM[0] - 0.01)}°</span><span className={'nhan gh' + (k.sl.tt.bot > 0 ? ' hep' : '')} data-nhan="s_tren">{tx.aiFlexMax} {Math.floor(k.tamHM[1] + 0.01)}°</span></>}
    {man === 'arm' && k.tach && CHI_TIET.map((t, i) => t && <span className="nhan ct" data-nhan={'ct' + i} key={i}><s />{t}</span>)}
  </>;
}
/** Phải cùng thứ tự với dauChan trong ban_mach.ts: các chân nhỏ của từng món trước, rồi tới 6 cọc điện lớn. */
const CHAN_MON = [...CAC_MON.flatMap((m) => m.chan.filter((c) => c.den).map((c) => c.chan.split(' ')[0])), 'VIN+', 'VIN−', 'M+', 'M−', 'B+', 'B−'];

export function LopChu({ doiMan, onOpenClinic }: { doiMan: (f: () => void) => void; onOpenClinic?: () => void }): ReactNode {
  const k = dungKho(), lang = useLang(), tx = T9[lang], man = k.man, phien = man === 'replay' && !!k.phien_cu, tat = k.trang_thai === 'chua co mau' || k.trang_thai === 'dang doi' || (k.nguon === 'truc_tiep' && man === 'live' && k.cap !== 'da noi'), [chinh, phu] = cau(k, lang), matCau = matMach(k);
  const laLa = (man === 'live' || (man === 'replay' && !phien)) && !matCau && k.trang_thai === 'da chot' && k.ket_luan !== 'BINH THUONG', aiLa = man === 'ai' && !matCau && ((k.sl.daCo === 20 && !!k.sl.cuoi?.kho_chiu) || (!k.xem_cach_tinh && k.sl.tt.ly_do === 4));
  const o = (k.nay.nang ? 2 : 0) + (k.nay.gong ? 1 : 0), g = k.ghi, coOGhi = man !== 'record' && (g.tt === 'chay' || g.tt === 'nghi' || (g.tt === 'xong' && !g.da_tai)), cach = man === 'ai' && k.xem_cach_tinh;
  return (
    <div className="lop" data-kieu="1" data-man={phien ? 'phien' : cach ? 'cachtinh' : man} data-la={aiLa ? 'la' : !laLa ? '' : k.ket_luan === 'CHUA RO' ? 'chuaro' : k.ket_luan === 'BI LANH' || k.phan_tich?.vuot_bien ? 'ngoai' : 'la'}>
      <div className="nen-chu">
        <NhanCanh k={k} lang={lang} />
        <nav className="man o" aria-label="Screens">{NHOM_MAN.map((n, i) => <div key={i}>{n.map((m) => <button key={m} title={`F${CAC_MAN.indexOf(m) + 1}`} aria-current={man === m} onClick={() => doiMan(() => k.doiMan(m))}><s />{MAN9_LABEL[lang][m]}</button>)}</div>)}</nav>
        <p className={`nguon o ${k.sl.phat.dang || k.nguon !== 'truc_tiep' ? 'mo_phong' : ''}`}>{nguonChu(k, lang)}</p>
        {man !== 'record' && <OGhi k={k} sang={() => doiMan(() => k.doiMan('record'))} />}
        <div className="ag-top-tools">
          {onOpenClinic && (
            <button type="button" className="ag-clinic-btn" onClick={onOpenClinic}>
              {lang === 'zh' ? '院舍視圖' : lang === 'vi' ? 'Phòng khám' : 'Clinic'}
            </button>
          )}
          <div className="ag-lang-top" role="group" aria-label="Language">
            {([['en', 'EN'], ['zh', '繁中'], ['vi', 'VI']] as const).map(([code, lbl]) => (
              <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>{lbl}</button>
            ))}
          </div>
        </div>
        {man !== 'replay' && !coOGhi && <p className="goi-y">{tx.dragHint}</p>}

        <div className={'loi o' + (phu.length > 72 && (chinh.length > 11 || man === 'setup') ? ' nhieu' : '')}><ChuHien lop="kq" chu={chinh} />{phu && <p className="ly" key={phu}>{phu.split(/(?<=\.) /).map((c, i) => <Fragment key={i}><span>{c}</span>{' '}</Fragment>)}</p>}</div>
        <CauHoi lop="nang" cau={tx.qLoad} co={k.nay.nang} tat={tat || thieuSo(k)} yes={tx.yes} no={tx.no} />
        <CauHoi lop="gong" cau={tx.qEmg} co={k.nay.gong} tat={tat} yes={tx.yes} no={tx.no} />
        <div className="bang o" role="img" aria-label={`Matrix ${o + 1}`}>
          {tx.matrix.map((c, i) => <p key={c} className={!tat && !thieuSo(k) && i === o ? 'day' : ''}><span>{c}</span></p>)}
        </div>
        {(man === 'live' || (man === 'arm' && !k.tach) || man === 'baseline') && <dl className="so o"><div><dt>{tx.angle}</dt><dd data-so="goc" /></div><div><dt>{tx.current}</dt><dd data-so="dong" /></div>{man === 'arm' && <div><dt>{tx.doneRuns}</dt><dd>{k.so_luot} {tx.runsUnit}</dd></div>}</dl>}

        {man === 'live' && <><DieuKhienLive k={k} /><button className="hocmay o" onClick={() => doiMan(() => k.doiMan('ai'))}><span>{tx.mlPrefix} <b data-so="xs" /></span><small>{chuHocMay(k, lang)}</small></button></>}
        {man === 'ai' && <ManAI k={k} />}
        {man === 'signals' && <ManSignals k={k} />}
        {man === 'arm' && <div style={{ display: 'contents' }} onClick={(e) => { if ((e.target as HTMLElement).dataset.sang) doiMan(() => k.doiMan('setup')); }}><ManArm k={k} /></div>}
        {man === 'record' && <ManRecord k={k} />}
        {man === 'replay' && (phien ? <ManPhien k={k} /> : <ManReplay k={k} />)}
        {man === 'baseline' && <ManBaseline k={k} />}
        {man === 'wiring' && <ManWiring k={k} />}
        {man === 'setup' && <ManSetup k={k} />}
        <span className="ghim" aria-hidden />
      </div>
    </div>
  );
}

function DieuKhienLive({ k }: { k: Kho }) {
  const lang = useLang();
  if (k.nguon !== 'truc_tiep') return <div className="dk chon o" role="group" aria-label="Scenarios">{k.cacLuot().filter((_, i) => i < 6).map((l) => <button key={l.ma} aria-current={k.luot.ma === l.ma} onClick={() => k.chonMa(l.ma)}>{trScenario(l.ten, lang)}</button>)}</div>;
  return (
    <div className="dk giu o">
      <NutGiu k={k} />
      <button onClick={() => k.luotMoi()}>Lượt mới</button>
      <small>{dangKhoa(k) ? CHU_KHOA : 'Nhả ra là dừng. Khẩn cấp: tắt công tắc ổ điện 12 V.'}</small>
    </div>
  );
}
