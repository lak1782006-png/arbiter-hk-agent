// DOC_SO_DO.TS - ĐỌC DÒNG SỐ TỪ MẠCH HOẶC TỪ FILE CSV, ĐỔI SANG CÁC CỘT MÀ CO_CHE.TS CẦN
// Mạch 02d gửi 2 loại dòng: T (100 dòng mỗi giây) và H (1 dòng mỗi giây).
// File CSV của c7 thì mỗi dòng là: ms,goc,dong_mA,dien_ap_V,emg,muc,nhan

import type { Chieu, Luot } from './co_che.ts';

export const TEN_COT = 'ms,goc,dong_mA,dien_ap_V,emg,muc,nhan';

export interface DongSo {
  ms: number;
  goc: number;         // NaN: mất cảm biến góc hoặc mất nam châm
  dong_mA: number;     // NaN: không thấy INA219
  dien_ap_V: number;
  emg: number;
  muc: number;         // % điện cấp cho xi lanh: dương là gập, âm là duỗi, 0 là đứng yên
  nhan: number;        // tình huống người đo đánh dấu, 0 đến 5
}

/** Đọc một ô số. Ô trống hoặc chữ "nan" thì thành NaN. Chữ lạ thì trả về null (dòng hỏng). */
function docO(chu: string): number | null {
  const s = chu.trim();
  if (s === '' || /^-?nan$/i.test(s)) return NaN;
  return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) ? Number(s) : null;
}

/** Đọc một dòng. Trả về null nếu dòng thiếu cột, bị cắt ngang hoặc có chữ lạ. */
export function docDong(dong: string): DongSo | null {
  const o = dong.split(',');
  if (o.length !== 7) return null;
  const so = o.map(docO);
  if (so.some((x) => x === null)) return null;
  const [ms, goc, dong_mA, dien_ap_V, emg, muc, nhan] = so as number[];
  if (Number.isNaN(ms) || Number.isNaN(muc)) return null;          // không biết giờ hoặc không biết đang chạy chiều nào thì bỏ
  return { ms, goc, dong_mA, dien_ap_V, emg, muc, nhan: Number.isNaN(nhan) ? 0 : nhan };
}

// ===== HAI LOẠI DÒNG CỦA MẠCH 02d =====

/** Dòng T: số đổi nhanh. goc và muc còn theo cách tính của mạch: ty thò ra thì góc tăng, muc dương là ty thò ra. */
export interface DongT { ms: number; goc: number; dong_mA: number; dien_ap_V: number; emg: number; gsr_mV: number; muc: number }
export function docDongT(s: string): DongT | null {
  const o = s.split(','); if (o.length !== 8) return null;
  const so = o.slice(1).map(docO); if (so.some((x) => x === null)) return null;
  const [ms, goc, dong_mA, dien_ap_V, emg, gsr_mV, muc] = so as number[];
  return Number.isNaN(ms) || Number.isNaN(muc) ? null : { ms, goc, dong_mA, dien_ap_V, emg, gsr_mV, muc };
}

/** Dòng H: kết quả học máy và tình trạng của mạch. Thứ tự giống hàm guiTrangThai() trong main.cpp. */
const COT_H = ['ms', 'gsr', 'tang', 'dao', 'xs', 'kho_chiu', 'da_co', 'nhip', 'spo2', 'muc_dat', 'muc_dung', 'ly_do', 'mo_khoa', 'co_moc0', 'bat_hoc_may', 'phat_lai', 'diem', 'gsr_ho', 'emg_nghi', 'nam_cham', 'co_ina',
  'emg_rung', 'emg_nhieu', 'emg_kich', 'agc', 'ma_gsr', 'cho_yen', 'bot', 'do_ht', 'han_thap', 'han_cao', 'tim_tt', 'goc_hong', 'luc_tu', 'emg_dung', 'giay_gong'] as const;
/** cu: mạch còn chạy bản 02d cũ, gửi ít cột hơn. Vẫn đọc phần nó có, để GSR, EMG và nhịp tim không bị mất hết như ngày 30/12. */
export type DongH = Record<(typeof COT_H)[number], number> & { cu: boolean };
/** 21 và 31 cột: bản cũ, thiếu nhiều thứ. 32 cột (sáng 30/12) và 34 cột (chiều, tối 30/12) chỉ thiếu mấy cột cuối nên không coi là cũ. 35 cột (chiều 31/12): chưa có luật gồng giữ. emg_dung = -1: mạch chưa có cách lọc EMG mới. giay_gong = -1: mạch chưa có luật gồng giữ. */
const SO_COT_CU = [21, 31], SO_COT_30 = 32, SO_COT_MOI = [34, 35], COT_THIEU: Partial<DongH> = { emg_rung: NaN, emg_nhieu: NaN, emg_kich: 0, agc: -1, cho_yen: 0, bot: 0, do_ht: 0, han_thap: NaN, han_cao: NaN, tim_tt: -1, goc_hong: -1, luc_tu: -1, emg_dung: -1, giay_gong: -1 };
export function docDongH(s: string): DongH | null {
  const o = s.split(','), n = o.length - 1; if (n !== COT_H.length && n !== SO_COT_30 && !SO_COT_MOI.includes(n) && !SO_COT_CU.includes(n)) return null;
  const so = o.slice(1).map(docO); if (so.some((x) => x === null)) return null;
  const h = { ...COT_THIEU, ...Object.fromEntries(so.map((x, i) => [COT_H[i], x as number])), cu: n < SO_COT_30 } as DongH;
  h.ma_gsr ??= !h.gsr_ho ? 1 : Number.isFinite(h.gsr) ? 0 : 2;                 // bản cũ không gửi mã này, suy ra từ số nó có
  return h;
}

/** Dòng P: những số ít khi đổi. Góc ở đây đều là góc của mạch: 0 là ty rút hết. diem: các cặp (góc mạch đọc, góc khuỷu thật do người đo). */
export interface DongP { ht: number; thap: number; cao: number; diem: [number, number][] }
export function docDongP(s: string): DongP | null {
  const so = s.split(',').slice(1).map(docO); if (so.length < 4 || so.some((x) => x === null || Number.isNaN(x))) return null;
  const [ht, thap, cao, n, ...d] = so as number[]; if (d.length !== n * 2) return null;
  return { ht, thap, cao, diem: Array.from({ length: n }, (_, i) => [d[i * 2], d[i * 2 + 1]] as [number, number]) };
}

/**
 * Chạy chậm bằng cách bật tắt điện thật nhanh (PWM). Bật 40 % thời gian thì INA219 đặt phía nguồn
 * chỉ thấy khoảng 40 % dòng của động cơ. Chia lại cho 0,4 thì ra dòng động cơ.
 */
export function dongDongCo(dong_mA: number, muc: number): number {
  const phanBat = (Math.abs(muc) || 100) / 100;
  return Math.abs(dong_mA) / 1000 / phanBat;
}

export const chieuCuaMuc = (muc: number): Chieu => (muc > 0 ? 'gap' : muc < 0 ? 'duoi' : 'giu');

export const luotTrong = (): Luot => ({ giay: [], chieu: [], goc: [], dong_A: [], emg: [] });

/** Thêm một dòng số vào lượt đang ghi. msDau là số ms của dòng đầu tiên trong lượt. */
export function themDong(l: Luot, d: DongSo, msDau: number): void {
  l.giay.push((d.ms - msDau) / 1000);
  l.chieu.push(chieuCuaMuc(d.muc));
  l.goc.push(d.goc);
  l.dong_A.push(dongDongCo(d.dong_mA, d.muc));
  l.emg.push(d.emg);
}

export interface KetQuaDocFile {
  luot: Luot | null;
  so_dong: number;
  so_dong_hong: number;
  loi: string | null;     // câu báo lỗi bằng tiếng Việt, null là đọc được
}

/** Đọc cả một file CSV do c7_ghi_so_do.py ghi. File sai thì nói rõ sai chỗ nào, không đoán bừa. */
export function docFileCsv(noiDung: string): KetQuaDocFile {
  const dong = noiDung.replace(/^\uFEFF/, '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  const hong = (loi: string, so_dong = 0, so_dong_hong = 0): KetQuaDocFile => ({ luot: null, so_dong, so_dong_hong, loi });
  if (!dong.length) return hong('File trống, không có dòng số nào.');
  const dau = dong[0].split(',').map((s) => s.trim());
  if (dau.join(',') !== TEN_COT) {
    const thieu = TEN_COT.split(',').filter((c) => !dau.includes(c));
    return hong(thieu.length ? `Đây không phải file của c7. Thiếu cột: ${thieu.join(', ')}.` : 'Các cột bị đảo thứ tự. File của c7 phải là: ' + TEN_COT);
  }
  const luot = luotTrong();
  let msDau = NaN, msCu = -Infinity, soHong = 0;
  for (const s of dong.slice(1)) {
    const d = docDong(s);
    if (!d || d.ms <= msCu) { soHong++; continue; }                // dòng hỏng, hoặc giờ chạy lùi (mạch khởi động lại)
    if (Number.isNaN(msDau)) msDau = d.ms;
    msCu = d.ms;
    themDong(luot, d, msDau);
  }
  if (luot.giay.length < 20) return hong(`Chỉ đọc được ${luot.giay.length} dòng số, quá ngắn để xem.`, luot.giay.length, soHong);
  return { luot, so_dong: luot.giay.length, so_dong_hong: soHong, loi: null };
}
