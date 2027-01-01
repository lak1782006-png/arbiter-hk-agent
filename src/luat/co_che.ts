// CO_CHE.TS - LUẬT NHẬN BIẾT: "ĐƯỜNG MẪU" + "BẢNG 4 Ô"
// Viết lại từ 04_AI_MachineLearning/co_che_nhan_biet/co_che.py. Giữ nguyên ngưỡng, tên hàm và tên tình huống.
// Kiểm bằng máy: npm run kiem-luat (so từng dòng với Python).
//
// Một LƯỢT là các cột số dài bằng nhau: giay, chieu, goc, dong_A, emg (nhiet_do_da: có thì dùng, không có thì thôi).
// chieu ghi "gap" khi khung đang gập, "duoi" khi đang duỗi, "giu" khi khung đứng yên và đã ngắt điện.
// Ô không có số thì ghi NaN. Mọi phép so sánh với NaN đều ra "sai", giống hệt Python.

export type Chieu = 'gap' | 'duoi' | 'giu';
export type TinhHuong = 'BINH THUONG' | 'TU GONG' | 'KEO QUA MUC' | 'KET CO KHI' | 'BI LANH' | 'CHUA RO';

export interface Luot {
  giay: number[];
  chieu: Chieu[];
  goc: number[];
  dong_A: number[];
  emg: number[];
  nhiet_do_da?: number[];
}

/** Đường mẫu: mỗi chiều là các cặp [góc, dòng điện bình thường], góc tăng dần. */
export interface DuongMau {
  gap?: [number, number][];
  duoi?: [number, number][];
}

/** Những thứ phải biết trước về người đang đeo. Tất cả lấy từ các lượt thả lỏng. */
export interface BoiCanh {
  mau: DuongMau;
  nguong: number;     // A: dòng cao hơn đường mẫu bao nhiêu thì gọi là "nặng hơn bình thường"
  emg_nghi: number;   // mức EMG lúc thả lỏng
  goc_duoi: number;   // độ: đầu dưới của vùng thoải mái
  goc_gap: number;    // độ: đầu trên của vùng thoải mái
}

// ===== CÁC NGƯỠNG (giống co_che.py) =====
export const BO_DAU = 0.5;      // giây: bỏ 0,5 giây đầu mỗi lần xi lanh khởi động, vì dòng khởi động vọt lên
export const GIU_DONG = 0.15;   // giây: dòng điện phải cao liên tục 0,15 giây mới tính
export const GIU_EMG = 1.0;     // giây: EMG phải cao liên tục 1 giây mới tính là gồng
export const GONG_GAP = 2.0;    // lần: EMG gấp 2 lần lúc nghỉ thì coi là đang gồng
export const GAN_BIEN = 15;     // độ: còn cách giới hạn vùng thoải mái dưới 15 độ thì coi là gần giới hạn
export const LANH_DI = 2.0;     // độ C: da nguội đi hơn 2 độ thì coi là bị lạnh
export const DOI_THEM = 1.5;    // giây: thấy dấu hiệu đầu tiên thì xem tiếp 1,5 giây rồi mới kết luận

// ===== MẤY HÀM NHỎ THAY CHO PANDAS =====

/** Làm tròn như Python: số nằm chính giữa thì về số chẵn (2,5 thành 2; 3,5 thành 4). */
export function tronChan(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/** Trung bình, bỏ qua các ô trống. */
export function trungBinh(cot: number[]): number {
  let tong = 0, dem = 0;
  for (const x of cot) if (!Number.isNaN(x)) { tong += x; dem++; }
  return dem ? tong / dem : NaN;
}

/** Số đứng ở vị trí q (0 đến 1) sau khi xếp từ nhỏ tới lớn. q = 0,5 là số đứng giữa (trung vị). */
export function phanVi(cot: number[], q: number): number {
  const xep = cot.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
  if (!xep.length) return NaN;
  const cho = (xep.length - 1) * q, duoi = Math.floor(cho), du = cho - duoi;
  return du === 0 ? xep[duoi] : xep[duoi] + (xep[duoi + 1] - xep[duoi]) * du;
}

/** Lấy trung bình của mấy dòng gần nhất để bớt răng cưa. */
export function lamMuot(cot: number[], soDong: number): number[] {
  return cot.map((_, i) => trungBinh(cot.slice(Math.max(0, i - soDong + 1), i + 1)));
}

/** Chỉ giữ lại những đoạn "đúng" kéo dài đủ lâu. Đoạn ngắn hơn bị xoá thành "sai". */
export function keoDai(cot: boolean[], soDong: number): boolean[] {
  const ra = new Array<boolean>(cot.length).fill(false);
  for (let i = 0; i < cot.length;) {
    let j = i;
    while (j < cot.length && cot[j] === cot[i]) j++;               // đoạn từ i tới j-1 cùng một giá trị
    if (cot[i] && j - i >= soDong) ra.fill(true, i, j);
    i = j;
  }
  return ra;
}

/** Trong soGiay giây thì có bao nhiêu dòng số liệu. */
export function soDongTrong(giay: number[], soGiay: number): number {
  const buoc = giay.slice(1).map((t, i) => t - giay[i]);
  const giua = phanVi(buoc, 0.5);
  return giua > 0 ? Math.max(tronChan(soGiay / giua), 1) : 1;
}

// ===== LUẬT =====

export interface BangChuanBi extends Luot {
  dong_muot: number[];
  emg_muot: number[];
  toc_do: number[];        // độ mỗi giây
  tu_luc_chay: number[];   // giây kể từ lúc bắt đầu chạy chiều này
}

/** Thêm các cột: dòng điện và EMG đã làm mượt, tốc độ góc, chạy được mấy giây rồi. */
export function chuanBi(luot: Luot): BangChuanBi {
  const { giay, chieu, goc } = luot;
  const n = soDongTrong(giay, 0.3);
  let luc = 0;
  return {
    ...luot,
    dong_muot: lamMuot(luot.dong_A, n),
    emg_muot: lamMuot(luot.emg, n),
    toc_do: goc.map((g, i) => (i < n ? NaN : Math.abs((g - goc[i - n]) / (giay[i] - giay[i - n])))),
    tu_luc_chay: giay.map((t, i) => {
      if (i === 0 || chieu[i] !== chieu[i - 1]) luc = t;           // vừa đổi chiều: tính giờ lại
      return t - luc;
    }),
  };
}

/** Tra đường mẫu: ở góc này, chiều này thì dòng bình thường là bao nhiêu. */
export function traMau(chieu: Chieu, goc: number, mau: DuongMau): number {
  const m = chieu === 'giu' ? undefined : mau[chieu];
  if (!m || !m.length || Number.isNaN(goc)) return NaN;            // đứng yên thì không có dòng để so
  if (goc <= m[0][0]) return m[0][1];
  for (let i = 1; i < m.length; i++) {
    if (goc < m[i][0]) {
      const doDoc = (m[i][1] - m[i - 1][1]) / (m[i][0] - m[i - 1][0]);
      return doDoc * (goc - m[i - 1][0]) + m[i - 1][1];
    }
  }
  return m[m.length - 1][1];
}

/** Đưa vào vài lượt THẢ LỎNG. Trả về đường mẫu và ngưỡng "nặng hơn bình thường". */
export function lapDuongMau(cacLuot: Luot[]): { mau: DuongMau; nguong: number } {
  const o = { gap: new Map<number, number[]>(), duoi: new Map<number, number[]>() };
  const dung: { chieu: Chieu; goc: number; dong: number }[] = [];
  for (const luot of cacLuot) {
    const b = chuanBi(luot);
    b.giay.forEach((_, i) => {
      const chieu = b.chieu[i];
      if (chieu === 'giu' || !(b.tu_luc_chay[i] > BO_DAU)) return; // bỏ lúc đứng yên và 0,5 giây đầu
      dung.push({ chieu, goc: b.goc[i], dong: b.dong_muot[i] });
      if (Number.isNaN(b.goc[i])) return;
      const oGoc = tronChan(b.goc[i] / 5) * 5;                     // gom góc thành ô 5 độ
      o[chieu].set(oGoc, [...(o[chieu].get(oGoc) ?? []), b.dong_muot[i]]);
    });
  }
  const mau: DuongMau = {};
  for (const chieu of ['gap', 'duoi'] as const) {
    if (o[chieu].size) mau[chieu] = [...o[chieu]].map(([g, ds]) => [g, trungBinh(ds)] as [number, number]).sort((a, b) => a[0] - b[0]);
  }
  const lech = dung.map((d) => d.dong - traMau(d.chieu, d.goc, mau)).filter((x) => !Number.isNaN(x));
  const tb = trungBinh(lech);
  const doLech = Math.sqrt(lech.reduce((s, x) => s + (x - tb) ** 2, 0) / (lech.length - 1));
  return { mau, nguong: Math.max(4 * doLech, 0.08) };              // 4 lần độ dao động, ít nhất 0,08 A
}

/** Lấy mọi thứ cần biết từ các lượt thả lỏng, đúng cách c9_chay_so_do_that.py làm. */
export function lapBoiCanh(cacLuot: Luot[]): BoiCanh {
  const goc = cacLuot.flatMap((l) => l.goc);
  return {
    ...lapDuongMau(cacLuot),
    emg_nghi: phanVi(cacLuot.flatMap((l) => l.emg), 0.5),
    goc_duoi: phanVi(goc, 0.01),                                   // vùng thoải mái = vùng góc của các lượt thả lỏng
    goc_gap: phanVi(goc, 0.99),
  };
}

export interface BangTraLoi extends BangChuanBi {
  du_dong: number[];       // A: đang cao hơn đường mẫu bao nhiêu
  dung_im: boolean[];      // có điện mà khung đứng im
  khung_nang: boolean[];   // câu 1
  co_gong: boolean[];      // câu 2
  gan_bien: boolean[];     // câu 3
  vuot_bien: boolean[];
  da_lanh: boolean[];      // câu 4
  /** Giây bắt đầu của đoạn "đang cao nhưng chưa đủ lâu để tính", nếu có. Chỉ dùng khi chạy trực tiếp. */
  cho_tu: { dong: number | null; emg: number | null };
}

/** Đoạn "đúng" ở cuối bảng mà chưa đủ dài: bắt đầu từ giây nào? Không có thì trả về null. */
function doanChuaChac(cot: boolean[], giay: number[], soDong: number): number | null {
  let i = cot.length;
  while (i > 0 && cot[i - 1]) i--;
  return i < cot.length && cot.length - i < soDong ? giay[i] : null;
}

/** Trả lời 4 câu hỏi ở từng thời điểm. Mỗi câu trả lời là đúng hoặc sai. */
export function bonCauHoi(luot: Luot, bc: BoiCanh): BangTraLoi {
  const b = chuanBi(luot);
  const { giay, chieu, goc } = b;
  const nDong = soDongTrong(giay, GIU_DONG), nEmg = soDongTrong(giay, GIU_EMG);
  const dangChay = giay.map((_, i) => chieu[i] !== 'giu' && b.tu_luc_chay[i] > BO_DAU);

  // Câu 1: khung có NẶNG hơn bình thường không? (hoặc có điện mà đứng im)
  const du_dong = giay.map((_, i) => b.dong_muot[i] - traMau(chieu[i], goc[i], bc.mau));
  const caoDong = giay.map((_, i) => dangChay[i] && du_dong[i] > bc.nguong);
  const chamQua = giay.map((_, i) => dangChay[i] && b.toc_do[i] < 2);
  const dung_im = keoDai(chamQua, nDong);
  const khung_nang = keoDai(caoDong, nDong).map((x, i) => x || dung_im[i]);

  // Câu 2: cơ có GỒNG không?
  const caoEmg = b.emg_muot.map((e) => e > GONG_GAP * bc.emg_nghi);
  const co_gong = keoDai(caoEmg, nEmg);

  // Câu 3: góc có GẦN GIỚI HẠN không? (đang đi tới giới hạn, hoặc đã vượt)
  const gan_bien = goc.map((g, i) =>
    (g > bc.goc_gap - GAN_BIEN && chieu[i] !== 'duoi') || (g < bc.goc_duoi + GAN_BIEN && chieu[i] !== 'gap'));
  const vuot_bien = goc.map((g) => g > bc.goc_gap + 3 || g < bc.goc_duoi - 3);

  // Câu 4: da có LẠNH đi không? (không có cảm biến nhiệt thì luôn là "không")
  let da_lanh = goc.map(() => false);
  if (luot.nhiet_do_da) {
    const lucDau = trungBinh(luot.nhiet_do_da.slice(0, 20));
    da_lanh = lamMuot(luot.nhiet_do_da, soDongTrong(giay, 1)).map((x) => x < lucDau - LANH_DI);
  }

  const choDong = [doanChuaChac(caoDong, giay, nDong), doanChuaChac(chamQua, giay, nDong)].filter((x) => x !== null);
  return {
    ...b, du_dong, dung_im, khung_nang, co_gong, gan_bien, vuot_bien, da_lanh,
    cho_tu: { dong: choDong.length ? Math.min(...choDong) : null, emg: doanChuaChac(caoEmg, giay, nEmg) },
  };
}

/** Dấu hiệu đầu tiên nằm ở dòng nào? Không có thì trả về -1. */
export function dongDauTien(b: BangTraLoi): number {
  return b.giay.findIndex((_, i) => b.khung_nang[i] || b.co_gong[i] || b.vuot_bien[i] || b.da_lanh[i]);
}

/** BẢNG 4 Ô: từ câu trả lời đúng/sai suy ra tình huống. Trả về tên tình huống. */
export function ketLuan(b: BangTraLoi): TinhHuong {
  const dau = dongDauTien(b);
  if (dau < 0) return 'BINH THUONG';                               // ô 1: không có gì lạ
  const lucDau = b.giay[dau];
  const xem = b.giay.map((_, i) => i).filter((i) => b.giay[i] >= lucDau && b.giay[i] <= lucDau + DOI_THEM);
  const nang = xem.some((i) => b.khung_nang[i]), gong = xem.some((i) => b.co_gong[i]);
  const ganBien = b.gan_bien[xem[xem.length - 1]];

  if (xem.some((i) => b.da_lanh[i])) return 'BI LANH';
  if (xem.some((i) => b.vuot_bien[i])) return 'KEO QUA MUC';
  if (gong && !nang) return ganBien ? 'CHUA RO' : 'TU GONG';       // ô 2: gần giới hạn thì có thể là phản ứng, hỏi lại
  if (nang && !gong) return ganBien ? 'KEO QUA MUC' : 'KET CO KHI';// ô 3: khung nặng, cơ không gồng

  // ô 4: vừa nặng vừa gồng
  if (ganBien) return 'KEO QUA MUC';                               // gần giới hạn: nghi kéo quá mức trước, cho an toàn
  const gongLuc = b.giay[xem.find((i) => b.co_gong[i])!];          // cơ bắt đầu gồng lúc nào
  const nangLuc = b.giay[xem.find((i) => b.khung_nang[i])!];       // khung bắt đầu nặng lúc nào
  if (gongLuc < nangLuc) return 'TU GONG';                         // cơ gồng trước: người chủ động chống lại
  if (xem.some((i) => b.dung_im[i])) return 'KET CO KHI';          // khung đứng trước, người giật mình gồng sau
  return 'KEO QUA MUC';                                            // khung nặng trước, cơ phản ứng sau
}

// ===== KHI CHẠY TRỰC TIẾP: CHỈ DÙNG SỐ ĐÃ NHẬN =====

export type TinhTrang = 'chua thay gi' | 'dang xem them' | 'da chot';

/**
 * Với những số đã nhận tới lúc này thì nói được gì?
 * Chỉ chốt khi đã đủ 1,5 giây VÀ không còn đoạn nào "đang cao mà chưa đủ lâu" có thể làm đổi kết luận.
 * Nhờ vậy kết luận đã chốt luôn giống kết luận khi hết lượt (có bài kiểm).
 */
export function xemLucNay(b: BangTraLoi): { tinh_trang: TinhTrang; ket_luan: TinhHuong; dau: number } {
  const dau = dongDauTien(b);
  if (dau < 0) return { tinh_trang: 'chua thay gi', ket_luan: 'BINH THUONG', dau };
  const hetGio = b.giay[dau] + DOI_THEM;
  const conDoi = [b.cho_tu.dong, b.cho_tu.emg].some((t) => t !== null && t <= hetGio);
  const xong = b.giay[b.giay.length - 1] >= hetGio && !conDoi;
  return { tinh_trang: xong ? 'da chot' : 'dang xem them', ket_luan: ketLuan(b), dau };
}
