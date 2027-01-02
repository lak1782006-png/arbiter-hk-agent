// KHO.TS - NƠI GIỮ MỌI THỨ WEB ĐANG BIẾT. Mọi màn cùng đọc từ đây.
// Hai loại thay đổi:
//   - đổi thưa (đổi màn, có kết luận mới, nối cáp): gọi bao() để React vẽ lại chữ
//   - đổi liên tục (góc, dòng điện): cất trong "nay", mỗi khung hình tự đọc, không qua React

import { useSyncExternalStore } from 'react';
import { type BangTraLoi, type BoiCanh, type Luot, type TinhHuong, bonCauHoi, lapBoiCanh, xemLucNay } from '../luat/co_che.ts';
import { TEN_COT, docFileCsv, dongDongCo, luotTrong, themDong, type DongH, type DongP, type DongSo, type DongT } from '../luat/doc_so_do.ts';
import { DEM_CUOI, MOC, doDan, tinhHan } from '../luat/hoc_may.ts';
import { type PhanTich, phanTich, viSao } from '../luat/giai_thich.ts';
import { CapUsb, GiuDeChay, type PhimGiu, type TinhTrangCap } from './cap_usb.ts';
import { GhiMau, THONG_TIN_TRONG, docPhien, type PhienCu, type ThongTin } from './ghi_mau.ts';
import { SinhLy, TayAo } from './sinh_ly.ts';
import moPhong from './mo_phong.json';

export type Man = 'live' | 'ai' | 'signals' | 'arm' | 'record' | 'baseline' | 'replay' | 'wiring' | 'setup';
export type Nguon = 'mo_phong' | 'truc_tiep' | 'phat_lai';
/** Ba nhóm: lúc chạy, lúc lấy mẫu và xem lại, lúc lắp ráp. */
export const NHOM_MAN: Man[][] = [['live', 'ai', 'signals', 'arm'], ['record', 'baseline', 'replay'], ['wiring', 'setup']];
export const CAC_MAN: Man[] = NHOM_MAN.flat();
export const TEN_MAN: Record<Man, string> = { live: 'Live', ai: 'AI', signals: 'Signals', arm: 'Arm', record: 'Record', baseline: 'Baseline', replay: 'Replay', wiring: 'Wiring', setup: 'Setup' };
/** Màn Setup: thứ tự nên kiểm, việc trước cần cho việc sau. */
export const MUC_SETUP = ['nguon', 'xilanh', 'goc', 'gsr', 'emg', 'tim'] as const;
export type MucSetup = (typeof MUC_SETUP)[number];
/** Chưa đo hành trình thì tạm VẼ như vậy: ty rút hết là khuỷu gập 90 độ. Chỉ để vẽ, không phải giới hạn: lúc đó mạch cho chạy tới khi khung tự đứng. */
const HT_TAM = 90;
const TS_TRONG = (): DongP => ({ ht: 0, thap: 0, cao: 180, diem: [] });
const TS_AO = (): DongP => ({ ht: 90, thap: 0, cao: 90, diem: [[0, 90], [90, 0]] });

export interface LuotXem { ma: string; ten: string; so_lieu: Luot; su_that?: TinhHuong }

/** Trạng thái để hiện lên màn hình. "chua co mau" = chưa có đường mẫu nên máy không được kết luận. */
export type TrangThai = 'chua co mau' | 'dang doi' | 'chua thay gi' | 'dang xem them' | 'da chot';

export interface Nay {
  i: number;                 // đang ở dòng thứ mấy của lượt
  t: number;                 // giây
  goc: number;               // số đo thật, không làm mượt
  dong: number;              // A, trung bình 0,3 giây như luật dùng
  emg_lan: number;           // EMG gấp mấy lần lúc nghỉ
  chieu: 'gap' | 'duoi';     // chiều đang chạy, hoặc chiều vừa chạy xong
  dung_yen: boolean;
  nang: boolean;
  gong: boolean;
  b: BangTraLoi | null;
}

const LUOT_MO_PHONG: LuotXem[] = moPhong.luot.map((l) => ({ ma: l.ma, ten: l.ten, su_that: l.su_that as TinhHuong, so_lieu: l.so_lieu as Luot }));
const THA_LONG_MO_PHONG = moPhong.tha_long as Luot[];
const NGHI_HET_LUOT = 5;      // giây: khung đứng yên lâu chừng này thì coi như hết một lượt
const DAI_NHAT = 9000;         // dòng, khoảng 3 phút. Lượt dài hơn thì chốt lại rồi mở lượt mới, để số trên màn hình không đứng yên
const HANG_ESPRESSIF = 0x303a;  // mã USB của cổng gốc trên ESP32-S3. Cổng của chip CH343 mang mã khác (0x1a86)
const GIU_CUOI = 3.2;         // giây: mô phỏng chạy hết thì giữ hình chừng này rồi chạy lại

const nho = (khoa: string, macDinh: string): string => { try { return localStorage.getItem('nb_' + khoa) ?? macDinh; } catch { return macDinh; } };
const cat = (khoa: string, x: string): void => { try { localStorage.setItem('nb_' + khoa, x); } catch { /* chế độ ẩn danh */ } };

export class Kho {
  // ===== Thứ đổi thưa =====
  man: Man = 'ai';
  nguon: Nguon = 'mo_phong';
  cho_emg: 'bap_tay' | 'cang_tay' = nho('cho_emg', 'bap_tay') as 'bap_tay' | 'cang_tay';
  co_nhiet = true;                               // chỉ áp dụng cho mô phỏng. Mạch thật chưa có cảm biến nhiệt
  ts: DongP = TS_AO();                            // hành trình, tầm tập, góc thật. Mạch nhớ hộ, tắt điện không mất
  day = nho('day', 'ina');                        // màn Wiring: đang xem mạch nào
  tach = false;                                   // màn Arm: khung đang tách rời
  xem_cach_tinh = false;                          // màn AI: đang xem máy tính ra sao (quả đồi), thay vì điều khiển
  muc_setup: MucSetup | null = null;              // màn Setup: đang mở hướng dẫn của cảm biến nào. null: tự chọn món đầu tiên chưa đạt

  luot: LuotXem = LUOT_MO_PHONG[1];              // lượt đang XEM trên màn hình
  luotDo: LuotXem = { ma: 'truc_tiep', ten: 'Lượt đang đo', so_lieu: luotTrong() };   // lượt đang ĐO từ mạch. Tách riêng để xem lại không làm lẫn số
  trang_thai: TrangThai = 'chua thay gi';
  ket_luan: TinhHuong = 'BINH THUONG';
  phan_tich: PhanTich | null = null;
  vi_sao = '';
  thieu: '' | 'goc' | 'dong' = '';               // đang mất số góc hoặc số dòng điện: máy không đủ căn cứ để nói "bình thường"
  chay = true;                                   // đang phát hay tạm dừng
  toc_do_phat = 1;

  mau_mo_phong = 5;                              // Baseline: đang dùng mấy lượt thả lỏng mô phỏng
  tha_long: Luot[] = [];                         // lượt thả lỏng ghi thật hoặc mở từ file
  bc: BoiCanh | null = null;

  cap: TinhTrangCap = 'chua noi';
  loi_cap = '';
  loi_bao: string[] = [];                        // mấy dòng # gần nhất của mạch
  cam_bien = { as5600: null as null | 'tot' | 'khong thay' | 'mat nam cham' | 'yeu' | 'manh', ina219: null as null | 'tot' | 'khong thay', xi_lanh: null as null | 'khoa' | 'chay' };
  dien_ap = NaN;                                 // V: điện áp cấp cho BTS7960, INA219 đo
  gsr_mV = NaN;
  so_luot = 0;                                   // màn Arm: đã tập mấy lượt ra vào

  // ===== Số đo trên người, học máy, lấy mẫu =====
  sl = new SinhLy();
  ghi = new GhiMau(() => this.bao(), () => ({ mo_phong: this.nguon !== 'truc_tiep', thong_tin: this.thong_tin, emg_cho: this.cho_emg === 'bap_tay' ? 'bắp tay' : 'cẳng tay', gsr_ho: this.sl.tt.gsr_ho }));
  tay = new TayAo();
  thong_tin: ThongTin = { ...THONG_TIN_TRONG, ...docJson(nho('thong_tin', '')) };
  phien_cu: PhienCu | null = null;               // màn Replay: phiên 9 cột đang xem
  gio_phien = 0;                                 // giây đang xem trong phiên đó
  dang_ghi_mau = false;                          // Baseline: lượt tới sẽ được thêm vào đường mẫu
  loi_file = '';
  luot_da_ghi: LuotXem[] = [];                   // các lượt đo trực tiếp trong phiên này

  // ===== Thứ đổi liên tục =====
  nay: Nay = { i: 0, t: 0, goc: 20, dong: 0, emg_lan: 1, chieu: 'gap', dung_yen: true, nang: false, gong: false, b: null };
  so_dong_giay = 0;                              // mạch đang gửi mấy dòng mỗi giây
  ca_luot: BangTraLoi | null = null;             // cả lượt, dùng ở màn Replay
  pt_ca_luot: PhanTich | null = null;            // các mốc của cả lượt
  chot_luc: number | null = null;                // giây: khi chạy trực tiếp thì máy chốt kết luận lúc nào
  dang_hinh_thanh = false;                       // Baseline: đang chạy lại từng lượt thả lỏng để xem đường mẫu hình thành
  private luotLive: LuotXem | null = null;       // nhớ lượt đang xem trước khi vào Baseline

  private t = 0;
  private phatTu = 0;                            // màn Live: lượt mô phỏng phát từ giây này
  private nghe = new Set<() => void>();
  private phien = 0;
  private usb = new CapUsb({
    dongT: (d) => this.nhanT(d), dongH: (d, moi) => this.nhanH(d, moi), dongP: (d) => { this.ts = d; this.bao(); }, loiBao: (s) => this.nhanLoiBao(s), dongHong: (s) => this.nhanDongLa(s),
    chonCong: (hang) => { this.hang_cong = hang; },
    doiTinhTrang: (t, loi) => { this.cap = t; this.loi_cap = loi ?? ''; if (t !== 'da noi') this.nut.nha(); this.bao(); },
  });
  nut = new GiuDeChay((c) => { if (this.nguon === 'truc_tiep') void this.usb.gui(c); else this.tay.giu(c); }, () => { if (this.nut.dang) { this.dung_vi = null; this.vua_do = false; } this.bao(); });
  vua_do = false;                                // vừa đo xong hành trình
  dong_hong = 0;
  private hang_cong: number | undefined;         // mã hãng của cổng đang nối
  private lucBoot: number[] = [];                // những lần thấy câu chào lúc mạch bật nguồn
  private so_cu: DongSo | null = null;           // dòng số gần nhất từ mạch
  private lucNhan = 0;
  private lucReset: number[] = [];               // những lần mạch khởi động lại gần đây
  private imCu = false;
  private msDau = NaN;
  private lucNgungChay = 0;                      // ms của mạch: lần cuối thấy xi lanh có điện
  private daDong = 0;                            // lượt đang đo đã kết thúc ở dòng thứ mấy. 0 là chưa kết thúc
  private moDem: number[] = [];
  private tho: string[] = [];                    // các dòng thô của lượt đang ghi, để lưu file

  constructor() { this.lapMau(); this.batMoPhong(); this.chonLuot(this.luot); void this.sl.taiBoPhatLai().then(() => this.bao()); void this.ghi.timPhienDo(); }

  // ===== React nghe thay đổi =====
  dangKy = (f: () => void): (() => void) => { this.nghe.add(f); return () => this.nghe.delete(f); };
  layPhien = (): number => this.phien;
  bao(): void { this.phien++; this.nghe.forEach((f) => f()); }

  // ===== Đổi màn, cài đặt =====
  doiMan(m: Man): void {
    if (m === this.man) return;
    this.nut.nha();
    if (this.man === 'baseline' && this.nguon === 'mo_phong') {          // rời Baseline: trả lại đủ 5 lượt mẫu và lượt đang xem
      this.dang_hinh_thanh = false; this.mau_mo_phong = 5; this.lapMau();
      if (this.luotLive) { this.luot = this.luotLive; this.t = 0; }
    }
    this.man = m;
    if (this.nguon === 'truc_tiep') {                                    // Replay thì xem lượt đã đo xong gần nhất, các màn khác thì xem lượt đang đo
      if (m === 'replay') { this.luot = this.luot_da_ghi[this.luot_da_ghi.length - 1] ?? { ...this.luotDo, so_lieu: chepLuot(this.luotDo.so_lieu) }; this.t = 0; }
      else this.luot = this.luotDo;
    }
    if (m === 'replay') { this.tinhCaLuot(); this.chay = true; } else if (m !== 'baseline') this.chay = true;
    else if (m === 'baseline' && this.nguon === 'mo_phong') { this.luotLive = this.luot; this.batDauHinhThanh(); }
    this.iCu = -2;                                                       // rời màn Arm thì tính lại từ đầu
    this.tinhLai(); this.bao();
  }

  /** Baseline, mô phỏng: chạy lại 5 lượt thả lỏng, nhanh gấp 6 lần, để thấy đường mẫu hình thành dần. */
  batDauHinhThanh(): void { this.dang_hinh_thanh = true; this.mau_mo_phong = 0; this.lapMau(); this.t = 0; this.luot = { ma: 'mau', ten: 'Lượt thả lỏng 1', so_lieu: THA_LONG_MO_PHONG[0] }; this.bao(); }
  datChoEmg(c: 'bap_tay' | 'cang_tay'): void { this.cho_emg = c; cat('cho_emg', c); this.bao(); }
  datNhiet(co: boolean): void { this.co_nhiet = co; this.tinhLai(); this.bao(); }
  moSetup(m: MucSetup): void { this.nut.nha(); this.muc_setup = m; this.bao(); }
  chonDay(m: string): void { this.day = m; cat('day', m); this.bao(); }
  datThongTin(x: Partial<ThongTin>): void { this.thong_tin = { ...this.thong_tin, ...x }; cat('thong_tin', JSON.stringify(this.thong_tin)); this.bao(); }

  // ===== Góc thật và tầm tập =====
  // Mạch đo góc từ lúc ty rút hết (0) và ty thò ra thì tăng. Người thì nói góc khuỷu: 0 là duỗi thẳng, gập vào thì tăng.
  // Có số đo thật ở hai đầu thì nối thẳng giữa hai số đó. Chưa có thì coi như ty thò hết là tay duỗi thẳng.
  private get cap2(): [number, number][] { const d = this.ts.diem, ht = this.ts.ht || HT_TAM; return d.length >= 2 ? d : [[0, ht], [ht, 0]]; }
  /** góc của mạch -> góc khuỷu */
  doiGoc(m: number): number { const [[a, x], [b, y]] = this.cap2; return x + ((m - a) * (y - x)) / (b - a || 1); }
  /** góc khuỷu -> góc của mạch */
  veGocMach(k: number): number { const [[a, x], [b, y]] = this.cap2; return a + ((k - x) * (b - a)) / (y - x || 1); }
  private khoang(a: number, b: number): [number, number] { const x = this.doiGoc(a), y = this.doiGoc(b); return x < y ? [x, y] : [y, x]; }
  /** Đã đo hành trình chưa. Chưa đo thì mạch không biết đâu là cuối đường. */
  get daDo(): boolean { return this.ts.ht > 0; }
  /** Hai đầu thật của xi lanh, tính theo góc khuỷu: [duỗi hết, gập hết]. */
  get hetCo(): [number, number] { return this.khoang(DEM_CUOI, (this.ts.ht || HT_TAM) - DEM_CUOI); }
  /** Tầm tập đang đặt. */
  get tam(): [number, number] { const [a, b] = tinhHan(this.ts.ht || HT_TAM, this.ts.thap, this.ts.cao, 0); return this.khoang(a, b); }
  /** Tầm tập sau khi học máy thu lại. */
  get tamHM(): [number, number] { const [a, b] = tinhHan(this.ts.ht || HT_TAM, this.ts.thap, this.ts.cao, this.sl.tt.bot); return this.khoang(a, b); }
  /** Đặt tầm tập: duỗi tới đâu, gập tới đâu. Kéo thanh trượt thì hình đổi ngay, mạch nhận sau 0,15 giây. */
  datTam(duoi: number, gap: number): void {
    const [d, t] = this.hetCo; duoi = Math.max(d, Math.min(duoi, t - 10)); gap = Math.min(t, Math.max(gap, duoi + 10));
    const x = this.veGocMach(duoi), y = this.veGocMach(gap); let [a, b] = x < y ? [x, y] : [y, x];
    if (a <= DEM_CUOI + 1.05) a = 0; if (b >= (this.ts.ht || HT_TAM) - DEM_CUOI - 1.05) b = this.ts.ht || 180;            // kéo sát mép là muốn đi hết hành trình
    this.ts = { ...this.ts, thap: a, cao: b }; this.bao(); if (this.henTam) clearTimeout(this.henTam);
    this.henTam = setTimeout(() => this.lenhSo(`tap,${a.toFixed(1)},${b.toFixed(1)}`), 150);
  }
  private henTam: ReturnType<typeof setTimeout> | null = null;
  /** Góc khuỷu đo bằng thước ở hai đầu hành trình. */
  datGocThat(gapHet: number, duoiHet: number): void { const ht = this.ts.ht; if (!ht || Math.abs(gapHet - duoiHet) < 20) return; this.ts = { ...this.ts, diem: [[0, gapHet], [ht, duoiHet]] }; this.lenhSo(`diem,0,${gapHet},${ht.toFixed(1)},${duoiHet}`); this.bao(); }
  /** Góc thật chia cho góc cảm biến đọc. Nam châm gắn đúng trục thì phải gần bằng 1. */
  get tiLeGoc(): number { const [[a, x], [b, y]] = this.cap2; return Math.abs((y - x) / (b - a || 1)); }
  private lenhSo(s: string): void { if (this.nguon === 'truc_tiep') void this.usb.gui(`<${s}>`); }

  /** DỪNG NGAY: nhả nút giữ và bảo mạch cắt điện xi lanh, không chờ 0,2 giây. */
  dungNgay(): void { this.nut.nha(); this.tay.nha(); if (this.nguon === 'truc_tiep') void this.usb.gui('0'); this.bao(); }
  /** Dừng ghi mẫu: khung đứng lại, phần đã ghi vẫn còn để tải về. */
  dungGhi(): void { this.dungNgay(); this.ghi.dung(); }

  /**
   * Gửi một phím cho mạch, giống gõ trong Serial Monitor: k khóa, + và - mức điện, z đặt mốc 0, m d đảo chiều, h GSR chưa đeo, n cơ nghỉ, a học máy, p phát lại.
   * Đang mô phỏng thì làm y như vậy trên cánh tay ảo.
   */
  phim(c: 'k' | '+' | '-' | 'z' | 'm' | 'd' | 'h' | 'n' | 'a' | 'p'): void {
    this.nut.nha(); if (c === 'h' || c === 'n') this.batGhiMuc(c);
    if (this.nguon === 'truc_tiep') { void this.usb.gui(c); return; }
    const t = this.sl.tt; this.tay.nha();
    if (c === 'k') t.mo_khoa = !t.mo_khoa; if (c === 'a') t.bat = !t.bat; if (c === 'p') this.sl.batPhat(!this.sl.phat.dang);
    if (c === '+' || c === '-') t.muc_dat = Math.min(100, Math.max(30, t.muc_dat + (c === '+' ? 10 : -10)));
    this.bao();
  }

  // ===== Ghi mức GSR lúc chưa đeo (h) và mức cơ lúc nghỉ (n): phải nói rõ đang ghi, đã ghi xong, hay chưa ghi được =====
  ghi_muc: Record<'h' | 'n', { tt: 'chua' | 'dang' | 'xong' | 'loi'; so: number; gio: string }> = { h: { tt: 'chua', so: 0, gio: '' }, n: { tt: 'chua', so: 0, gio: '' } };
  /** Câu báo to ở màn Setup, hiện 7 giây. */
  vua_xong: { luc: number; to: string; nho: string } | null = null;
  private henGhi: ReturnType<typeof setTimeout> | null = null; private henBao: ReturnType<typeof setTimeout> | null = null;
  private batGhiMuc(c: 'h' | 'n'): void {
    this.ghi_muc[c] = { tt: 'dang', so: 0, gio: '' }; this.vua_xong = null; if (this.henGhi) clearTimeout(this.henGhi);
    this.henGhi = setTimeout(() => { if (this.ghi_muc[c].tt !== 'dang') return; if (this.nguon !== 'truc_tiep') { this.xongGhiMuc(c, c === 'h' ? 1610 : 5); return; } this.ghi_muc[c].tt = 'loi'; this.bao(); }, this.nguon === 'truc_tiep' ? 2000 : 400);
    this.bao();
  }
  private xongGhiMuc(c: 'h' | 'n', so: number): void {
    if (c === 'h') this.sl.tt.gsr_ho = so; else this.sl.tt.emg_nghi = so;
    this.ghi_muc[c] = { tt: 'xong', so, gio: new Date().toLocaleTimeString('vi-VN', { hour12: false }) };
    if (c === 'h') this.baoXong('Đã ghi xong GSR', gsrHoSai(so) ? `Nhưng ${Math.round(so)} mV là sai, phải từ 1500 tới 1800. Tháo hẳn 2 miếng ra, xem lại dây rồi ghi lại.` : 'Đeo vào 2 ngón tay, để yên 30 giây.');
    else this.baoXong('Đã ghi xong EMG', `Lúc cơ nghỉ là ${Math.round(so)}. Giờ gồng thử, số phải lên từ 2 lần.`);
  }
  private baoXong(to: string, nho: string): void {
    this.vua_xong = { luc: performance.now(), to, nho }; if (this.henBao) clearTimeout(this.henBao);
    this.henBao = setTimeout(() => { this.vua_xong = null; this.bao(); }, 7000); this.bao();
  }

  // ===== Có điện mà khung đứng yên =====
  // Ngày 30/12: xi lanh chạy mà AS5600 đứng im ở 32°, web vẫn ghi "Khung đi được 106°" của lần đo trước. Bản mạch mới tự báo (cột goc_hong), bản 30/12 thì web tự xét ở đây.
  // Tối 30/12 người dùng chốt luật: có điện mà khung đứng yên ĐỦ 3 giây mới dừng và kết luận. Nam châm yếu mà vẫn đọc tốt thì không báo lỗi.
  /** Lần chạy vừa rồi có điện mà góc không đổi: khung kẹt, điện yếu, hoặc (ít gặp hơn) cảm biến góc sai. */
  goc_im = false;
  /** Lần đo hành trình vừa rồi không xong. Số đang nhớ là của lần trước. */
  do_hong = false; private dangDo = false;
  private lanChay = { dang: 0, ms: 0, a: 0, b: 0, dong: 0 };
  /** Phần trăm số góc bị mất trong 5 giây qua. Nam châm yếu mà số này gần 0 thì cảm biến vẫn đọc tốt. */
  get matGoc(): number { return this.sl.vong.matSo('goc', 5); }
  private xemGocSong(d: DongT): void {
    const l = this.lanChay, h = Math.sign(d.muc); if (h === 0) { l.dang = 0; return; }
    if (h !== l.dang) this.lanChay = { dang: h, ms: d.ms, a: d.goc, b: d.goc, dong: 0 };
    const m = this.lanChay; if (Number.isFinite(d.goc)) { m.a = Math.min(m.a, d.goc); m.b = Math.max(m.b, d.goc); } if (Number.isFinite(d.dong_mA)) m.dong += (Math.abs(d.dong_mA) - m.dong) * 0.1;
    if (this.goc_im && m.b - m.a >= 10) { this.goc_im = this.do_hong = false; this.bao(); }
  }

  /** Mạch còn chạy bản 02d cũ: số vẫn xem được, nhưng không đo được hành trình. */
  ban_cu = false; private thayMoi = false;
  /** Từ lúc nào cảm biến nhịp tim chưa ra số. */
  private timTu = NaN;
  get giayTim(): number { return Number.isNaN(this.timTu) ? 0 : Math.floor((performance.now() - this.timTu) / 1000); }

  // ===== Đường mẫu =====
  /** Lập lại đường mẫu từ các lượt thả lỏng đang có. Chưa đủ 3 lượt thật thì chưa có đường mẫu. */
  private lapMau(): void {
    const ds = this.nguon === 'mo_phong' ? THA_LONG_MO_PHONG.slice(0, this.mau_mo_phong) : this.tha_long;
    this.bc = ds.length >= (this.nguon === 'mo_phong' && this.man === 'baseline' ? 1 : 3) ? lapBoiCanh(ds) : null;
  }
  cacLuotMau(): Luot[] { return this.nguon === 'mo_phong' ? THA_LONG_MO_PHONG.slice(0, this.mau_mo_phong) : this.tha_long; }
  themMau(l: Luot): void { this.tha_long = [...this.tha_long, l].slice(-5); this.lapMau(); this.tinhLai(); this.bao(); }
  xoaMau(): void { this.tha_long = []; this.lapMau(); this.tinhLai(); this.bao(); }
  batGhiMau(co: boolean): void {
    if (co === this.dang_ghi_mau) return;
    // Bắt đầu ghi: lượt đang dở từ trước không phải lượt thả lỏng, nên chốt riêng nó rồi mở lượt mới
    if (co) { this.ketThucLuot(); this.batDauLuotTrucTiep(); }
    // Dừng ghi: lượt vừa làm đủ cả gập và duỗi, khung đang đứng yên thì tính luôn, khỏi chờ hết 5 giây. Đang dở thì bỏ
    else { const c = this.luotDo.so_lieu.chieu; if (this.so_cu?.muc === 0 && c.includes('gap') && c.includes('duoi')) this.ketThucLuot(); }
    this.dang_ghi_mau = co; this.bao();
  }

  // ===== Chọn nguồn và lượt =====
  cacLuot(): LuotXem[] { return this.nguon === 'mo_phong' ? LUOT_MO_PHONG : this.luot_da_ghi; }
  dungMoPhong(): void {                          // chỉ chuyển khi người dùng tự bấm
    void this.usb.ngat(); this.nguon = 'mo_phong'; this.goc_im = this.do_hong = false; this.ts = TS_AO(); this.dung_vi = null; this.phien_cu = null; this.batMoPhong(); this.lapMau(); this.chonLuot(LUOT_MO_PHONG[0]);
  }
  chonLuot(l: LuotXem): void {
    this.luot = l; this.t = this.phatTu = 0; this.chay = true; this.ca_luot = null;
    this.trang_thai = 'chua thay gi'; this.phan_tich = null;
    if (this.man === 'replay') this.tinhCaLuot();
    this.tinhLai(); this.bao();
  }
  chonMa(ma: string): void {
    const l = this.cacLuot().find((x) => x.ma === ma); if (!l) return;
    this.chonLuot(l);
    // Có lượt mô phỏng tới giây 15 mới có dấu hiệu. Màn Live thì phát từ 5 giây trước đó, để người xem khỏi chờ. Màn Replay vẫn xem đủ cả lượt
    if (this.man === 'live' && this.nguon === 'mo_phong' && this.bc) { const d = phanTich(bonCauHoi(this.boNhiet(l.so_lieu), this.bc), this.bc).luc_dau; if (d > 8) { this.phatTu = d - 5; this.tua(this.phatTu); } }
  }

  async moFile(ds: FileList | File[], laMau = false): Promise<void> {
    this.loi_file = '';
    const doc: LuotXem[] = [], loi: string[] = [];
    for (const f of Array.from(ds)) {
      const chu = await f.text(), phien = laMau ? null : docPhien(f.name, chu);
      if (phien) { this.phien_cu = phien; this.gio_phien = 0; this.bao(); return; }           // file của màn Record: xem theo kiểu khác
      const kq = docFileCsv(chu);
      if (kq.luot) doc.push({ ma: f.name, ten: f.name.replace(/\.csv$/i, ''), so_lieu: kq.luot }); else loi.push(`${f.name}: ${kq.loi}`);
    }
    this.loi_file = loi.join(' ');
    if (doc.length) {
      this.phien_cu = null;
      if (this.nguon === 'mo_phong') { this.nguon = 'phat_lai'; this.luot_da_ghi = []; }
      // File thả lỏng nhận ra qua tên (tha_long_01.csv), giống c9
      const mau = doc.filter((l) => laMau || /^tha_long/i.test(l.ten)), xem = doc.filter((l) => !mau.includes(l));
      // Mở từ 3 file thả lỏng trở lên là một bộ mới: thay hẳn bộ cũ, để không lẫn đường mẫu của người khác hay buổi khác
      if (mau.length) this.tha_long = [...(mau.length >= 3 ? [] : this.tha_long), ...mau.map((l) => l.so_lieu)].slice(-5);
      this.luot_da_ghi = [...this.luot_da_ghi.filter((l) => !doc.some((d) => d.ma === l.ma)), ...doc];      // mở lại cùng tên thì thay file cũ
      this.lapMau();
      this.chonLuot(xem[0] ?? doc[0]);
    }
    this.bao();
  }

  // ===== Mạch thật (hoặc mạch giả lúc thử) =====
  async noiMach(): Promise<void> {
    if (this.nguon !== 'truc_tiep') { this.nguon = 'truc_tiep'; this.ts = TS_TRONG(); this.dung_vi = null; this.tha_long = []; this.luot_da_ghi = []; this.phien_cu = null; this.sl.batTrucTiep(); this.lapMau(); this.batDauLuotTrucTiep(); }
    this.ban_cu = this.thayMoi = this.goc_im = this.do_hong = this.dangDo = false; this.timTu = NaN; this.vua_xong = null; this.ghi_muc = { h: { tt: 'chua', so: 0, gio: '' }, n: { tt: 'chua', so: 0, gio: '' } };
    this.loi_bao = []; this.so_luot = 0; this.cam_bien = { as5600: null, ina219: null, xi_lanh: null }; this.lucReset = []; this.lucBoot = []; this.lucNhan = 0;
    await this.usb.noi();
    // Mỗi giây web gọi mạch một lần. 5 giây không trả lời thì nói rõ, nhưng vẫn mở cổng để chờ tiếp
    for (let lan = 1; lan <= 5 && this.usb.dangNoi && this.cap === 'dang noi'; lan++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (this.cap !== 'dang noi' || !this.usb.dangNoi) return;
      if (lan === 5 && !this.loi_cap) {
        this.loi_cap = this.hang_cong === HANG_ESPRESSIF ? 'Bạn đang cắm vào cổng USB gốc của ESP32-S3, số không đi ra cổng này. Chuyển cáp sang cổng USB kia trên mạch (cổng có chip CH343).'
          : this.hang_cong === undefined ? 'Cổng vừa chọn không phải cổng USB. Bấm Ngắt, thử lại, rồi chọn dòng có chữ CH343 hoặc USB.'
            : 'Mạch không trả lời. Bấm thử nút RESET trên mạch. Vẫn im thì xem đã nạp bản 02d và chọn đúng cổng chưa.';
        this.bao();
      }
    }
  }
  async ngatMach(): Promise<void> { this.nut.nha(); await this.usb.ngat(); }

  private batDauLuotTrucTiep(): void {
    this.luotDo = { ma: 'truc_tiep', ten: 'Lượt đang đo', so_lieu: luotTrong() };
    this.msDau = NaN; this.tho = []; this.daDong = 0;
    if (this.man === 'replay') return;                                   // đang xem lại lượt khác thì để yên màn hình
    this.luot = this.luotDo; this.t = 0; this.ca_luot = null; this.phan_tich = null; this.trang_thai = 'dang doi'; this.nay.b = null;
  }
  luotMoi(): void { this.ketThucLuot(); this.batDauLuotTrucTiep(); this.bao(); }

  private ketThucLuot(): void {
    const l = this.luotDo.so_lieu;
    if (this.daDong || this.nguon !== 'truc_tiep' || l.giay.length < 50 || !l.chieu.some((c) => c !== 'giu')) return;
    const stt = this.luot_da_ghi.length + 1;
    this.luot_da_ghi = [...this.luot_da_ghi, { ma: `do_${stt}`, ten: `Lượt ${stt}`, so_lieu: chepLuot(l) }];
    this.daDong = l.giay.length;
    this.tho_da_ghi.set(`do_${stt}`, [TEN_COT, ...this.tho].join('\n') + '\n');
    if (this.dang_ghi_mau) this.themMau(chepLuot(l));
  }
  tho_da_ghi = new Map<string, string>();        // nội dung CSV đúng mẫu của c7, để tải về
  /** Tải lượt đang xem thành file CSV. Tên file theo c7 và c9: tha_long_01.csv, ket_02.csv... */
  luuCsv(loai: string): void {
    const s = this.tho_da_ghi.get(this.luot.ma); if (!s) return;
    const n = (this.demLoai.get(loai) ?? 0) + 1; this.demLoai.set(loai, n);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' })); a.download = `${loai}_${String(n).padStart(2, '0')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  private demLoai = new Map<string, number>();

  /** 100 dòng mỗi giây. Đổi sang góc khuỷu, cất vào vòng nhớ và phiên lấy mẫu, rồi cứ 2 dòng đưa 1 dòng cho luật (luật dùng 50 dòng mỗi giây). */
  private nhanT(d: DongT): void {
    const gio = performance.now();
    this.lucNhan = gio;
    this.moDem.push(gio); while (this.moDem.length && gio - this.moDem[0] > 1000) this.moDem.shift();
    this.so_dong_giay = this.moDem.length;
    if (this.cap !== 'da noi') { this.cap = 'da noi'; if (this.loi_cap !== CHU_02D_CU) this.loi_cap = ''; this.bao(); }
    const goc = this.doiGoc(d.goc), muc = -d.muc, coDien = d.dien_ap_V >= 6;
    if (Number.isFinite(d.dien_ap_V) && coDien !== this.dien_ap >= 6) { this.dien_ap = d.dien_ap_V; this.bao(); }
    this.dien_ap = d.dien_ap_V; this.gsr_mV = d.gsr_mV; this.xemGocSong(d);
    if (this.sl.vong.moi > d.ms) this.sl.vong.xoa();                         // mạch vừa khởi động lại
    this.sl.vong.them(d.ms, d.emg, doDan(d.gsr_mV, this.sl.tt.gsr_ho), goc, dongDongCo(d.dong_mA, d.muc));
    this.ghi.them({ ms: d.ms, emg: d.emg, gsr_mV: d.gsr_mV, nhip: this.sl.tt.nhip, spo2: this.sl.tt.spo2, goc });
    if (!this.nuaT) { this.nuaT = d; return; }
    const emg = Math.sqrt((this.nuaT.emg ** 2 + d.emg ** 2) / 2); this.nuaT = null;
    this.nhanSo({ ms: d.ms, goc, dong_mA: d.dong_mA, dien_ap_V: d.dien_ap_V, emg, muc, nhan: 0 }, gio);
  }
  private nuaT: DongT | null = null;

  /** Kết quả học máy và tình trạng mạch. moi: dòng đều đặn mỗi giây. */
  private nhanH(h: DongH, moi: boolean): void {
    this.lucNhan = performance.now();
    if (h.cu && this.thayMoi) return;                                       // mạch bản mới mà dòng thiếu cột: dòng bị cắt ngang, bỏ
    this.thayMoi = !h.cu; this.ban_cu = h.cu; if (h.goc_hong >= 0) this.goc_im = h.goc_hong === 1;
    if (this.cap !== 'da noi') { this.cap = 'da noi'; this.loi_cap = ''; }
    if (h.cu) {
      this.loi_cap = CHU_02D_CU;
      if (Number.isNaN(h.emg_rung)) { const v = this.sl.vong, n = v.t.length; let t = 0, d = 0; for (let i = 1; i <= 100; i++) { const x = v.kenh.emg[(v.dau - i + n) % n]; if (Number.isFinite(x)) { t += x; d++; } } h.emg_rung = d ? t / d : NaN; }
    }
    if (h.nhip > 0 || h.tim_tt === 0) this.timTu = NaN; else if (Number.isNaN(this.timTu)) this.timTu = performance.now();
    const daCo = this.sl.daCo;
    if (moi) this.sl.nhanH(h); else this.sl.nhanTinhTrang(h);
    if (moi && this.man === 'setup' && daCo < 20 && this.sl.daCo === 20 && !h.phat_lai) this.baoXong('Đã đọc xong da', 'Đủ 20 giây. Sang màn AI được rồi.');
    const n = h.nam_cham, c = this.cam_bien;
    c.as5600 = n < 0 ? 'khong thay' : !(n & 0x20) ? 'mat nam cham' : n & 0x10 ? 'yeu' : n & 0x08 ? 'manh' : 'tot';
    c.ina219 = h.co_ina ? 'tot' : 'khong thay'; c.xi_lanh = h.mo_khoa ? 'chay' : 'khoa';
    this.bao();
  }

  private nhanSo(d: DongSo, gio: number): void {
    const cu = this.so_cu; this.so_cu = d;
    // Đã báo "khởi động lại liên tục" mà 15 giây nay chạy ổn thì cất lời báo đi
    if (this.loi_cap && this.loi_cap !== CHU_02D_CU && gio - Math.max(0, ...this.lucReset, ...this.lucBoot) > 15000) { this.loi_cap = ''; this.lucReset = []; this.lucBoot = []; this.bao(); }
    const l = this.luotDo.so_lieu, dangChay = d.muc !== 0;
    if (cu && d.ms < cu.ms) {                                               // giờ của mạch chạy lùi: mạch vừa khởi động lại
      this.ketThucLuot(); this.batDauLuotTrucTiep(); this.loi_bao = [...this.loi_bao, 'Mạch vừa khởi động lại'].slice(-6);
      this.lucReset = [...this.lucReset.filter((t) => gio - t < 15000), gio];
      if (this.lucReset.length >= 3) this.loi_cap = 'Mạch khởi động lại liên tục. Thử cáp và cổng USB khác, rút hết dây xi lanh.';
      this.bao(); return;
    }
    if (dangChay) {
      if (this.daDong) { this.batDauLuotTrucTiep(); this.bao(); }              // khung chạy lại sau khi đã nghỉ: lượt mới
      this.lucNgungChay = d.ms;
    } else if (!this.daDong && l.chieu.some((c) => c !== 'giu') && d.ms - this.lucNgungChay > NGHI_HET_LUOT * 1000) {
      this.ketThucLuot(); this.bao();                                        // đứng yên đủ 5 giây: chốt lượt ngay, kết quả vẫn nằm trên màn hình
    }
    const s = this.luotDo.so_lieu;
    if (Number.isNaN(this.msDau)) this.msDau = d.ms;
    // Chưa chạy lần nào: chỉ giữ 1 giây gần nhất làm phần đầu của lượt
    if (!dangChay && !s.chieu.some((c) => c !== 'giu') && s.giay.length > 50) { this.batDauLuotTrucTiep(); this.msDau = d.ms; }
    // Lượt đã xong mà khung vẫn đứng yên: bỏ bớt các dòng cũ ở giữa, để số mới vẫn hiện mãi mà bộ nhớ không phình ra
    if (this.daDong && s.giay.length > this.daDong + 600) { for (const cot of [s.giay, s.chieu, s.goc, s.dong_A, s.emg]) cot.splice(this.daDong, 200); this.tho.splice(this.daDong, 200); }
    if (!this.daDong && s.giay.length >= DAI_NHAT) { this.ketThucLuot(); this.batDauLuotTrucTiep(); this.msDau = d.ms; this.bao(); }
    const dong = [d.ms, +d.goc.toFixed(2), d.dong_mA, d.dien_ap_V, +d.emg.toFixed(1), d.muc, d.nhan].join(',').replace(/NaN/g, 'nan');
    themDong(this.luotDo.so_lieu, d, this.msDau); this.tho.push(dong); this.ghi.themKhung(dong);
  }

  /** Dòng không đúng mẫu. Firmware chính (của web thu mẫu) in câu chào riêng lúc bật, nên nhận ra được. */
  private nhanDongLa(s: string): void {
    this.dong_hong++;
    if (this.cap === 'dang noi' && /BIO-STUDIO|SoftAP|WebSocket/.test(s)) { this.loi_cap = 'Mạch đang chứa bản 02 của web lấy mẫu cũ. Hãy nạp bản 02d rồi nối lại.'; this.bao(); }
    if (this.cap === 'dang noi' && /^GSR |\| hoc may|\| CHAM:/.test(s)) { this.loi_cap = CHU_02C; this.bao(); }
    // Mạch lặp khởi động từ rất sớm thì chưa kịp gửi dòng số nào, chỉ thấy câu chào của chip lặp đi lặp lại
    const gio = performance.now();
    if (/XMC flash startup fail/.test(s)) { this.loi_cap = 'Mạch khởi động lại liên tục vì lỗi chip nhớ (XMC flash startup fail), giống mạch từng ở cổng COM9. Hãy dùng mạch khác.'; this.bao(); }
    else if (/^ESP-ROM:/.test(s)) {
      this.lucBoot = [...this.lucBoot.filter((t) => gio - t < 15000), gio];
      if (this.lucBoot.length >= 3 && !/XMC/.test(this.loi_cap)) { this.loi_cap = 'Mạch khởi động lại liên tục. Thử cáp và cổng USB khác, rút hết dây xi lanh.'; this.bao(); }
    }
  }

  private nhanLoiBao(s: string): void {
    this.loi_bao = [...this.loi_bao, s].slice(-6);
    if (/TAY MAY CO HOC MAY/.test(s)) this.loi_cap = CHU_02C;
    if (/^XONG 1 LUOT/.test(s)) this.so_luot++;
    const g = /^Da ghi (GSR|EMG)[^=]*= *(-?[\d.]+|nan)/.exec(s); if (g) this.xongGhiMuc(g[1] === 'GSR' ? 'h' : 'n', Number(g[2]));
    if (/^CHUA ghi duoc EMG/.test(s)) { if (this.henGhi) clearTimeout(this.henGhi); this.ghi_muc.n.tt = 'loi'; }
    if (/^DO HANH TRINH/.test(s)) this.dangDo = true;
    if (/^(XONG DO HANH TRINH|DUNG:)/.test(s)) this.sl.tt.do_ht = 0;          // dòng H tới sau có khi gần 1 giây, đừng để màn hình còn ghi đang đo
    if (/^XONG DO HANH TRINH/.test(s)) { this.nut.nha(); this.vua_do = true; this.dangDo = this.do_hong = false; }
    const d = /^DUNG: (.+)/.exec(s); if (d) { const l = this.lanChay, im = /goc khong doi|hanh trinh ngan|dung yen \d giay/.test(d[1]) && l.b - l.a < 3 && l.dong >= 60, yeu = this.sl.tt.muc_dung < this.sl.tt.muc_dat, lau = /(\d) giay/.exec(d[1])?.[1] ?? ''; if (im) this.goc_im = true; this.do_hong = this.dangDo && this.nut.dang === 'c' || (this.do_hong && !this.vua_do); this.dangDo = false; this.nut.nha(); const toi = /gioi han (tren|duoi)/.test(d[1]); this.dung_vi = { luc: performance.now(), chu: im || /goc khong doi|ma khung dung yen/.test(d[1]) ? (yeu ? CHU_YEU(this.sl.tt.muc_dung, lau) : CHU_DUNG_YEN(lau)) : toi && this.ban_cu ? CHU_CHAN_CU : DICH_DUNG.find(([m]) => d[1].includes(m))?.[1] ?? d[1], toi: toi && !this.ban_cu }; }
    this.bao();
  }

  /** Lần gần nhất mạch tự dừng xi lanh, và vì sao. Còn hiện cho tới lần bấm chạy sau. toi: đi tới góc đã đặt rồi dừng, không phải lỗi. */
  dung_vi: { luc: number; chu: string; toi: boolean } | null = null;

  /** Đang nối mà quá 1 giây không có số nào: mạch im lặng. */
  get machIm(): boolean { return this.nguon === 'truc_tiep' && this.cap === 'da noi' && performance.now() - this.lucNhan > 1000; }

  /** Mất kết nối hoặc mạch im: con số cuối cùng không còn là số đang đo, nên màn hình phải hiện "--", không để người xem tưởng là số sống. */
  get soHetHan(): boolean { return this.nguon === 'truc_tiep' && this.man !== 'replay' && (this.cap !== 'da noi' || this.machIm); }

  /** Khung đang đứng yên giữa một lượt: còn mấy giây nữa thì coi như hết lượt. Không phải lúc đó thì null. */
  get conNghi(): number | null {
    const d = this.so_cu;
    if (this.nguon !== 'truc_tiep' || this.cap !== 'da noi' || this.daDong || !d || d.muc !== 0 || !this.luotDo.so_lieu.chieu.some((c) => c !== 'giu')) return null;
    return Math.max(1, Math.ceil(NGHI_HET_LUOT - (d.ms - this.lucNgungChay) / 1000));
  }

  /** Lấy số nào làm mức cơ nghỉ khi VẼ. Có đường mẫu thì dùng đường mẫu, rồi tới mức ghi ở Setup, rồi tới mức thấp thường gặp nhất của lượt đang xem. */
  get emgNghiVe(): number {
    if (this.bc?.emg_nghi) return this.bc.emg_nghi; const e = this.luot.so_lieu.emg;
    if (this.nguon === 'truc_tiep' && this.man !== 'replay' && this.sl.tt.emg_nghi > 0) return this.sl.tt.emg_nghi;
    if (e !== this.emgCu.cot || Math.abs(e.length - this.emgCu.n) > 100) { const b = Math.max(1, Math.floor(e.length / 400)), x = e.filter((v, i) => i % b === 0 && Number.isFinite(v)).sort((p, q) => p - q); this.emgCu = { cot: e, n: e.length, nghi: Math.max(5, x[Math.floor(x.length * 0.3)] ?? 5) }; }
    return this.emgCu.nghi;
  }
  private emgCu: { cot: number[] | null; n: number; nghi: number } = { cot: null, n: 0, nghi: 5 };

  // ===== Mỗi khung hình =====
  get thoiGian(): number { return this.t; }
  get doDai(): number { const g = this.luot.so_lieu.giay; return g.length ? g[g.length - 1] : 0; }
  tua(t: number): void { this.t = Math.min(Math.max(t, 0), this.doDai); this.tinhLai(); }
  batTat(): void { if (!this.chay && this.t >= this.doDai) this.t = 0; this.chay = !this.chay; this.bao(); }

  /** Các màn có nút giữ để chạy, lúc mô phỏng: khung đi theo cánh tay ảo, không theo lượt có sẵn. */
  get dungTayAo(): boolean { return this.nguon !== 'truc_tiep' && (this.man === 'arm' || this.man === 'ai' || this.man === 'record' || this.man === 'setup'); }

  /** Mô phỏng số đo trên người, 100 số mỗi giây như mạch thật. */
  private buocSinhLy(dt: number): void {
    const l = this.luot.so_lieu, n = this.nay, i = Math.max(0, n.i), t = this.sl.tt, p = this.ghi.tt === 'chay' ? this.ghi.pha : null;
    if (p?.loai === 'kho_chiu' && this.ghi.daQua > 8 && !this.sl.cuoi?.kho_chiu && performance.now() - this.lucGay > 9000) { this.lucGay = performance.now(); this.sl.gayKhoChiu(); }
    const dau = () => { const c = this.sl.cuoi; return `${t.ly_do}|${t.muc_dung}|${t.bot}|${this.sl.daCo}|${c?.kho_chiu}|${(c?.xs ?? 0) >= MOC}`; };
    const truoc = dau(), gsr = this.sl.buocMoPhong(dt, !this.dungTayAo && n.gong); if (truoc !== dau()) this.bao();
    this.dien_ap = 12.1; this.gsr_mV = (161000 - 3300 * gsr) / (100 + 2 * gsr);      // ngược lại của doDan() với lúc chưa đeo 1610 mV
    t.emg_rung = this.sl.gongGia > 0 ? 19 : this.dungTayAo ? 5.2 : l.emg[i] ?? 5; t.emg_nhieu = t.emg_rung + 1; t.do_ht = this.tay.do_ht;
    for (this.duMs += dt * 1000; this.duMs >= 10; this.duMs -= 10) {
      this.msAo += 10;
      const emg = this.sl.gongGia > 0 ? 15 + Math.random() * 8 : this.dungTayAo ? 4.8 + Math.random() * 1.4 : (l.emg[i] ?? 5) * (0.9 + Math.random() * 0.2), dong = this.dungTayAo ? n.dong : l.dong_A[i];
      this.sl.vong.them(this.msAo, emg, gsr, n.goc, dong);
      this.ghi.them({ ms: this.msAo, emg, gsr_mV: this.gsr_mV, nhip: t.nhip, spo2: t.spo2, goc: n.goc });
    }
  }
  private msAo = 0; private duMs = 0; private lucGay = 0;
  /** Bật mô phỏng: cho sẵn 30 giây sóng phía trước, để màn Signals không trống lúc mới mở. */
  private batMoPhong(): void {
    this.sl.batMoPhong(); const l = this.luot.so_lieu, T = l.giay[l.giay.length - 1] || 1, g = this.sl.giay;
    for (let n = 0; n < 3000; n++) { const s = n / 100 - 30, i = timDong(l.giay, ((s % T) + T) % T); this.sl.vong.them(this.msAo + s * 1000, l.emg[i] * (0.9 + Math.random() * 0.2), g[Math.max(0, g.length + Math.floor(s))]?.gsr ?? NaN, l.goc[i], l.dong_A[i]); }
  }

  buoc(dt: number): void {
    if (this.nguon !== 'truc_tiep') this.buocSinhLy(dt);
    if (this.dungTayAo) {
      const a = this.tay, n = this.nay, luot = a.so_luot; const t = this.sl.tt;
      if (a.buoc(dt, t.mo_khoa ? (a.do_ht ? t.muc_dat : t.muc_dung) : 0, this.tam, this.tamHM, this.hetCo)) { this.nut.nha(); this.vua_do = true; this.bao(); }
      if (a.so_luot !== luot) { this.so_luot++; this.bao(); }
      n.goc = a.goc; n.dung_yen = a.huong === 0; if (a.huong) n.chieu = a.huong > 0 ? 'gap' : 'duoi';
      n.dong = a.huong ? (a.huong > 0 ? 0.5 + a.goc * 0.004 : 0.55 - a.goc * 0.001) : 0; n.i = -1; n.b = null; n.nang = n.gong = false; n.emg_lan = t.emg_rung / (t.emg_nghi || 5); n.t = 0; this.thieu = '';
      return;
    }
    if (this.machIm !== this.imCu) { this.imCu = this.machIm; if (this.machIm) this.nut.nha(); this.bao(); }
    if (this.nguon === 'truc_tiep' && this.man !== 'replay') { this.t = this.doDai; this.tinhLai(); return; }
    if (this.man === 'baseline') {
      if (this.dang_hinh_thanh) {
        this.t += dt * 6;
        if (this.t >= this.doDai) {                                        // xong một lượt: thêm vào đường mẫu, sang lượt sau
          this.mau_mo_phong++; this.lapMau();
          if (this.mau_mo_phong >= 5) this.dang_hinh_thanh = false;
          else { this.t = 0; this.luot = { ma: 'mau', ten: `Lượt thả lỏng ${this.mau_mo_phong + 1}`, so_lieu: THA_LONG_MO_PHONG[this.mau_mo_phong] }; }
          this.bao();
        }
      }
      this.tinhLai(); return;
    }
    if (this.chay) {
      this.t += dt * (this.man === 'replay' ? this.toc_do_phat : 1);
      if (this.man !== 'replay' && this.t > this.doDai + GIU_CUOI) this.t = this.man === 'live' ? this.phatTu : 0;
      if (this.man === 'replay' && this.t >= this.doDai) { this.t = this.doDai; this.chay = false; this.bao(); }
    }
    this.tinhLai();
  }

  tinhCaLuot(): void {
    const l = this.boNhiet(this.luot.so_lieu), bc = this.bc;
    this.ca_luot = null; this.pt_ca_luot = null; this.chot_luc = null;
    if (!bc || l.giay.length < 6) return;
    const b = this.ca_luot = bonCauHoi(l, bc), pt = this.pt_ca_luot = phanTich(b, bc);
    // Máy chốt lúc nào? Đưa số vào dần như lúc chạy thật, từ khi có dấu hiệu
    for (let n = pt.dau < 0 ? Infinity : pt.dau + 1; n <= l.giay.length; n++) {
      if (l.giay[n - 1] < pt.het_xem) continue;
      const doan = { ...l, giay: l.giay.slice(0, n), chieu: l.chieu.slice(0, n), goc: l.goc.slice(0, n), dong_A: l.dong_A.slice(0, n), emg: l.emg.slice(0, n), nhiet_do_da: l.nhiet_do_da?.slice(0, n) };
      if (xemLucNay(bonCauHoi(doan, bc)).tinh_trang === 'da chot') { this.chot_luc = l.giay[n - 1]; break; }
    }
    if (pt.dau >= 0 && this.chot_luc === null) this.chot_luc = this.doDai;      // hết lượt trước khi đủ 1,5 giây
  }
  private boNhiet(l: Luot): Luot { return this.co_nhiet ? l : { ...l, nhiet_do_da: undefined }; }

  private iCu = -2; private luotCu: Luot | null = null; private bcCu: BoiCanh | null = null; private nhietCu = true;
  /** Tính lại câu trả lời, CHỈ dùng các dòng từ đầu lượt tới lúc này. */
  private tinhLai(): void {
    const l = this.luot.so_lieu, n = l.giay.length;
    let i = this.nguon === 'truc_tiep' && this.man !== 'replay' ? n - 1 : timDong(l.giay, this.t);
    if (i === this.iCu && l === this.luotCu && this.bc === this.bcCu && this.co_nhiet === this.nhietCu) { this.nay.t = this.t; return; }
    this.iCu = i; this.luotCu = l; this.bcCu = this.bc; this.nhietCu = this.co_nhiet;
    const nay = this.nay;
    nay.i = i; nay.t = this.t;
    const cu = this.nguon === 'truc_tiep' && this.man !== 'replay' ? this.so_cu : null;
    const nghi = this.sl.tt.emg_nghi, lanTho = (x: number) => (nghi > 0 ? x / nghi : NaN);      // chưa có đường mẫu thì so với mức nghỉ ghi ở màn Setup
    if (i < 0) { if (cu) { nay.goc = cu.goc; nay.dung_yen = true; nay.emg_lan = lanTho(cu.emg); } nay.b = null; this.datTrangThai('dang doi', null); return; }
    i = Math.max(i, 0);
    const doan: Luot = { giay: l.giay.slice(0, i + 1), chieu: l.chieu.slice(0, i + 1), goc: l.goc.slice(0, i + 1), dong_A: l.dong_A.slice(0, i + 1), emg: l.emg.slice(0, i + 1), nhiet_do_da: this.co_nhiet ? l.nhiet_do_da?.slice(0, i + 1) : undefined };
    const matSo = (cot: number[]) => cot.slice(Math.max(0, i - 4), i + 1).every((x) => !Number.isFinite(x)), thieu = matSo(l.goc) ? 'goc' : matSo(l.dong_A) ? 'dong' : '';
    if (thieu !== this.thieu) { this.thieu = thieu; this.bao(); }
    nay.goc = l.goc[i];
    nay.dung_yen = l.chieu[i] === 'giu';
    if (l.chieu[i] !== 'giu') nay.chieu = l.chieu[i] as 'gap' | 'duoi';
    else { let k = i; while (k > 0 && l.chieu[k] === 'giu') k--; if (l.chieu[k] !== 'giu') nay.chieu = l.chieu[k] as 'gap' | 'duoi'; }
    if (!this.bc) { nay.b = null; nay.dong = l.dong_A[i]; nay.emg_lan = lanTho(l.emg[i]); nay.nang = nay.gong = false; this.datTrangThai('chua co mau', null); return; }
    const b = bonCauHoi(doan, this.bc), x = xemLucNay(b), pt = x.dau >= 0 ? phanTich(b, this.bc) : null;
    // Lượt có sẵn mà đã hết số: không còn gì để chờ, kết luận luôn như Python làm khi hết lượt
    if (!cu && i === n - 1 && x.tinh_trang === 'dang xem them') x.tinh_trang = 'da chot';
    nay.b = b; nay.dong = b.dong_muot[i]; nay.emg_lan = b.emg_muot[i] / this.bc.emg_nghi;
    nay.nang = pt ? pt.nang : b.khung_nang[i]; nay.gong = pt ? pt.gong : b.co_gong[i];
    this.datTrangThai(x.tinh_trang, pt, x.ket_luan);
  }

  private datTrangThai(t: TrangThai, pt: PhanTich | null, kl: TinhHuong = 'BINH THUONG'): void {
    const doi = t !== this.trang_thai || (t === 'da chot' && kl !== this.ket_luan) || (pt?.nang !== this.phan_tich?.nang) || (pt?.gong !== this.phan_tich?.gong);
    this.trang_thai = t; this.ket_luan = t === 'da chot' ? kl : 'BINH THUONG'; this.phan_tich = pt;
    if (doi) { this.vi_sao = pt && t === 'da chot' && this.bc ? viSao(pt, this.bc) : ''; this.bao(); }
  }
}

function docJson(s: string): Partial<ThongTin> { try { return s ? (JSON.parse(s) as Partial<ThongTin>) : {}; } catch { return {}; } }
const CHU_02C = 'Mạch đang chạy bản 02c, bản này chỉ in chữ. Hãy nạp bản 02d rồi nối lại.';
export const CHU_02D_CU = 'Mạch đang chạy bản 02d cũ: số vẫn xem được, nhưng góc còn bị chặn ở 3° và 95°. Hãy nạp bản 02d mới rồi nối lại.';
/** Chưa đeo GSR hoặc AI báo khó chịu thì mức điện bị hạ, có khi không đủ đẩy khung. */
const YEN = (lau: string): string => (lau ? `Có điện mà khung đứng yên ${lau} giây` : 'Có điện mà khung đứng yên');
const CHU_YEU = (m: number, lau: string): string => `${YEN(lau)}. AI đang hạ điện còn ${m} %, có thể không đủ đẩy: bấm Tắt học máy ở màn AI.`;
const CHU_DUNG_YEN = (lau: string): string => `${YEN(lau)}. Khung bị kẹt, hoặc mức điện thấp quá không đẩy nổi.`;
const CHU_CHAN_CU = 'Bản 02d cũ trong mạch chặn cứng ở góc này. Nạp bản 02d mới thì khung mới gập hết và duỗi hết.';
/** GSR lúc chưa đeo phải khoảng 1610 mV. */
export const gsrHoSai = (mV: number): boolean => !(mV >= 1500 && mV <= 1800);
/** Lý do mạch tự dừng, viết lại cho có dấu. */
const DICH_DUNG: [string, string][] = [
  ['dang khoa', 'Xi lanh đang khóa. Bấm Mở khóa trước.'], ['khong doc duoc goc', 'Không đọc được góc. Xem lại dây AS5600 và nam châm.'], ['khong co dien 12 V', 'Không có điện 12 V. Xem lại adapter và công tắc ổ điện.'],
  ['qua 3 A', 'Dòng điện quá 3 A. Khung bị kẹt hoặc tải quá nặng.'], ['goc vo ly', 'Góc vô lý, nam châm bị lệch. Đo lại hành trình ở màn Setup, mục Góc.'], ['gioi han tren', 'Đã duỗi tới góc đã đặt. Muốn duỗi thêm thì kéo thanh Duỗi tới.'], ['gioi han duoi', 'Đã gập tới góc đã đặt. Muốn gập thêm thì kéo thanh Gập tới.'],
  ['Het hanh trinh', 'Khung đã đứng yên: hết cỡ rồi, hoặc bị kẹt. Đo hành trình ở màn Setup, mục Góc, thì mạch mới biết chắc.'],
  ['nhay lung tung', 'Số góc nhảy lung tung. Xem lại nam châm và dây.'], ['nguoc chieu', 'Khung đi ngược chiều nút bấm. Sang màn Setup, mục Xi lanh.'], ['ma goc chua toi cuoi', 'Xi lanh không ăn điện. Đã hết cỡ: đo lại hành trình. Chưa hết: xem dây M+ M-.'], ['xi lanh khong an dien', 'Xi lanh không ăn điện. Xem lại 2 dây M+ M- và mức điện.'], ['goc dang dung im', 'Lần trước khung đứng yên nên mạch chưa cho tập. Giữ gập hoặc duỗi cho góc đổi 10° rồi tập lại.'],
  ['moi lan bam chi chay', 'Chưa đo hành trình nên mỗi lần giữ chỉ chạy 1,5 giây. Hãy đo ở màn Setup, mục Góc.'], ['chua dat moc 0', 'Chưa đo hành trình. Hãy đo ở màn Setup, mục Góc.'], ['60 giay', 'Đã chạy liền 60 giây. Nhả ra rồi giữ lại.'],
  ['hanh trinh ngan qua', 'Hành trình đo được ngắn quá. Khung bị kẹt, mức điện thấp quá, hoặc chưa có điện 12 V.'],
];
const chepLuot = (l: Luot): Luot => ({ giay: [...l.giay], chieu: [...l.chieu], goc: [...l.goc], dong_A: [...l.dong_A], emg: [...l.emg] });

/** Dòng cuối cùng có giay <= t. */
function timDong(giay: number[], t: number): number {
  let a = 0, b = giay.length - 1;
  if (b < 0) return -1;
  while (a < b) { const m = (a + b + 1) >> 1; if (giay[m] <= t + 1e-9) a = m; else b = m - 1; }
  return a;
}

export const kho = new Kho();
export const dungKho = (): Kho => { useSyncExternalStore(kho.dangKy, kho.layPhien); return kho; };

