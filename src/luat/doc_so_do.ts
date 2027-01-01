// DOC_SO_DO.TS - ĐỌC DÒNG SỐ TỪ MẠCH HOẶC TỪ FILE CSV, ĐỔI SANG CÁC CỘT MÀ CO_CHE.TS CẦN
// Viết lại từ doc_so_do.py. Mỗi dòng: ms,goc,dong_mA,dien_ap_V,emg,muc,nhan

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
