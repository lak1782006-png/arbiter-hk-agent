// KHO.TS - NƠI GIỮ MỌI THỨ APP ĐANG BIẾT. Cả 3 kiểu giao diện cùng đọc từ đây.
// Hai loại thay đổi:
//   - đổi thưa (đổi màn, có kết luận mới, nối cáp): gọi bao() để React vẽ lại chữ
//   - đổi liên tục (góc, dòng điện): cất trong "nay", mỗi khung hình tự đọc, không qua React

import { useSyncExternalStore } from 'react';
import { type BangTraLoi, type BoiCanh, type Luot, type TinhHuong, bonCauHoi, lapBoiCanh, xemLucNay } from '../luat/co_che.ts';
import { TEN_COT, chieuCuaMuc, docFileCsv, dongDongCo, luotTrong, themDong, type DongSo } from '../luat/doc_so_do.ts';
import { type PhanTich, phanTich, viSao } from '../luat/giai_thich.ts';
import { CapUsb, GiuDeChay, type TinhTrangCap } from './cap_usb.ts';
import moPhong from './mo_phong.json';

export type Man = 'ai' | 'live' | 'replay' | 'baseline' | 'setup';
export type Kieu = 1 | 2 | 3;
export type Nguon = 'mo_phong' | 'truc_tiep' | 'phat_lai';
export const CAC_MAN: Man[] = ['ai', 'live', 'replay', 'baseline', 'setup'];
export const TEN_MAN: Record<Man, string> = { ai: 'AI', live: 'Live', replay: 'Replay', baseline: 'Baseline', setup: 'Setup' };
export const TEN_KIEU: Record<Kieu, string> = { 1: 'Bàn chụp', 2: 'Bản vẽ sống', 3: 'Mặt đồng hồ' };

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
  kieu: Kieu = (Number(nho('kieu', '1')) || 1) as Kieu;
  nguon: Nguon = 'mo_phong';
  cho_emg: 'bap_tay' | 'cang_tay' = nho('cho_emg', 'bap_tay') as 'bap_tay' | 'cang_tay';
  co_nhiet = true;                               // chỉ áp dụng cho mô phỏng. Mạch thật chưa có cảm biến nhiệt
  goc_dung = Number(nho('goc_dung', '75'));       // độ: gửi cho mạch bằng lệnh c<số>
  goc_chot = Number(nho('goc_chot', '105'));      // độ: chốt M4 đang cắm ở lỗ nào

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
  cam_bien = { as5600: null as null | 'tot' | 'khong thay' | 'mat nam cham' | 'yeu' | 'manh', ina219: null as null | 'tot' | 'khong thay', xi_lanh: null as null | 'khoa' | 'chay', goc_dung_mach: null as number | null };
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
    dongSo: (d) => this.nhanSo(d), loiBao: (s) => this.nhanLoiBao(s), dongHong: (s) => this.nhanDongLa(s),
    chonCong: (hang) => { this.hang_cong = hang; },
    doiTinhTrang: (t, loi) => { this.cap = t; this.loi_cap = loi ?? ''; if (t !== 'da noi') this.nut.nha(); this.bao(); },
  });
  nut = new GiuDeChay((c) => { void this.usb.gui(c); }, () => this.bao());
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

  constructor() { this.lapMau(); this.chonLuot(this.luot); }

  // ===== React nghe thay đổi =====
  dangKy = (f: () => void): (() => void) => { this.nghe.add(f); return () => this.nghe.delete(f); };
  layPhien = (): number => this.phien;
  bao(): void { this.phien++; this.nghe.forEach((f) => f()); }

  // ===== Đổi màn, đổi kiểu, cài đặt =====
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
    if (m === 'replay') { this.tinhCaLuot(); this.chay = true; } else if (m === 'live' || m === 'ai') this.chay = true;
    else if (m === 'baseline' && this.nguon === 'mo_phong') { this.luotLive = this.luot; this.batDauHinhThanh(); }
    this.tinhLai(); this.bao();
  }

  /** Baseline, mô phỏng: chạy lại 5 lượt thả lỏng, nhanh gấp 6 lần, để thấy đường mẫu hình thành dần. */
  batDauHinhThanh(): void { this.dang_hinh_thanh = true; this.mau_mo_phong = 0; this.lapMau(); this.t = 0; this.luot = { ma: 'mau', ten: 'Lượt thả lỏng 1', so_lieu: THA_LONG_MO_PHONG[0] }; this.bao(); }
  doiKieu(k: Kieu): void { if (k === this.kieu) return; this.kieu = k; cat('kieu', String(k)); this.bao(); }
  datChoEmg(c: 'bap_tay' | 'cang_tay'): void { this.cho_emg = c; cat('cho_emg', c); this.bao(); }
  datNhiet(co: boolean): void { this.co_nhiet = co; this.tinhLai(); this.bao(); }
  datChot(g: number): void { this.goc_chot = g; cat('goc_chot', String(g)); this.bao(); }
  /** Góc dừng: mạch chỉ nhận từ 25 tới 95 độ. */
  datGocDung(g: number, gui = true): void {
    this.goc_dung = Math.min(95, Math.max(25, Math.round(g)));
    if (!gui) { this.bao(); return; }                                      // đang kéo thanh trượt: chỉ đổi số trên màn hình
    cat('goc_dung', String(this.goc_dung)); this.nut.nha(); void this.usb.gui(`c${this.goc_dung}\n`); this.bao();
  }
  datGoc0(): void { this.nut.nha(); void this.usb.gui('z'); }
  daoChieu(): void { this.nut.nha(); void this.usb.gui('d'); }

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
    void this.usb.ngat(); this.nguon = 'mo_phong'; this.lapMau(); this.chonLuot(LUOT_MO_PHONG[0]);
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
      const kq = docFileCsv(await f.text());
      if (kq.luot) doc.push({ ma: f.name, ten: f.name.replace(/\.csv$/i, ''), so_lieu: kq.luot }); else loi.push(`${f.name}: ${kq.loi}`);
    }
    this.loi_file = loi.join(' ');
    if (doc.length) {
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
    if (this.nguon !== 'truc_tiep') { this.nguon = 'truc_tiep'; this.tha_long = []; this.luot_da_ghi = []; this.lapMau(); this.batDauLuotTrucTiep(); }
    this.loi_bao = []; this.cam_bien = { as5600: null, ina219: null, xi_lanh: null, goc_dung_mach: null }; this.lucReset = []; this.lucBoot = []; this.lucNhan = 0;
    await this.usb.noi(this.goc_dung);
    // Giống c7: mỗi giây hỏi lại một lần. 5 giây không trả lời thì nói rõ, nhưng vẫn mở cổng để chờ tiếp
    for (let lan = 1; lan <= 5 && this.usb.dangNoi && this.cap === 'dang noi'; lan++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (this.cap !== 'dang noi' || !this.usb.dangNoi) return;
      if (lan < 5) void this.usb.gui(`c${this.goc_dung}\n`);
      else if (!this.loi_cap) {
        this.loi_cap = this.hang_cong === HANG_ESPRESSIF ? 'Bạn đang cắm vào cổng USB gốc của ESP32-S3, số không đi ra cổng này. Chuyển cáp sang cổng USB kia trên mạch (cổng có chip CH343).'
          : this.hang_cong === undefined ? 'Cổng vừa chọn không phải cổng USB. Bấm Ngắt, thử lại, rồi chọn dòng có chữ CH343 hoặc USB.'
            : 'Mạch không trả lời. Bấm thử nút RESET trên mạch. Vẫn im thì xem đã nạp chương trình bàn thử và chọn đúng cổng chưa.';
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

  private nhanSo(d: DongSo): void {
    const gio = performance.now();
    this.lucNhan = gio;
    this.moDem.push(gio); while (this.moDem.length && gio - this.moDem[0] > 1000) this.moDem.shift();
    this.so_dong_giay = this.moDem.length;
    if (this.cap !== 'da noi') { this.cap = 'da noi'; this.loi_cap = ''; this.bao(); }
    const cu = this.so_cu; this.so_cu = d;
    // Đã báo "khởi động lại liên tục" mà 15 giây nay chạy ổn thì cất lời báo đi
    if (this.loi_cap && gio - Math.max(0, ...this.lucReset, ...this.lucBoot) > 15000) { this.loi_cap = ''; this.lucReset = []; this.lucBoot = []; this.bao(); }
    // Đèn báo cảm biến đi theo số thật: mất góc thì mạch ghi nan
    const mat = Number.isNaN(d.goc), matDong = Number.isNaN(d.dong_mA);
    if (cu && (mat !== Number.isNaN(cu.goc) || matDong !== Number.isNaN(cu.dong_mA))) {
      this.cam_bien.as5600 = mat ? 'mat nam cham' : 'tot'; this.cam_bien.ina219 = matDong ? 'khong thay' : 'tot'; this.bao();
    }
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
    themDong(this.luotDo.so_lieu, d, this.msDau); this.tho.push([d.ms, d.goc, d.dong_mA, d.dien_ap_V, d.emg, d.muc, d.nhan].join(',').replace(/NaN/g, 'nan'));
  }

  /** Dòng không đúng mẫu. Firmware chính (của web thu mẫu) in câu chào riêng lúc bật, nên nhận ra được. */
  private nhanDongLa(s: string): void {
    this.dong_hong++;
    if (this.cap === 'dang noi' && /BIO-STUDIO|SoftAP|WebSocket/.test(s)) { this.loi_cap = 'Mạch đang chứa firmware chính của web thu mẫu. Hãy nạp chương trình bàn thử rồi nối lại.'; this.bao(); }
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
    const c = this.cam_bien;
    if (s.startsWith('KHONG THAY AS5600')) c.as5600 = 'khong thay';
    if (s.startsWith('AS5600:')) c.as5600 = s.includes('KHONG CO') ? 'mat nam cham' : s.includes('QUA YEU') ? 'yeu' : s.includes('QUA MANH') ? 'manh' : 'tot';
    if (s.startsWith('KHONG THAY INA219')) c.ina219 = 'khong thay';
    if (s.startsWith('XI LANH:')) { c.xi_lanh = s.includes('KHOA') ? 'khoa' : 'chay'; c.ina219 ??= 'tot'; }
    const g = /^GOC DUNG = (\d+)/.exec(s); if (g) c.goc_dung_mach = Number(g[1]);
    // Chỉ lời báo của chương trình bàn thử mới tính là đã nối. Firmware chính cũng có dòng #, nhưng không gửi số cho app này
    if (/^(AS5600|KHONG THAY|XI LANH|GOC DUNG)/.test(s)) { this.cap = 'da noi'; this.loi_cap = ''; if (!this.lucNhan) this.lucNhan = performance.now(); }
    this.bao();
  }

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

  // ===== Mỗi khung hình =====
  get thoiGian(): number { return this.t; }
  get doDai(): number { const g = this.luot.so_lieu.giay; return g.length ? g[g.length - 1] : 0; }
  tua(t: number): void { this.t = Math.min(Math.max(t, 0), this.doDai); this.tinhLai(); }
  batTat(): void { if (!this.chay && this.t >= this.doDai) this.t = 0; this.chay = !this.chay; this.bao(); }

  buoc(dt: number): void {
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
    if (this.chay && this.man !== 'setup') {
      this.t += dt * (this.man === 'replay' ? this.toc_do_phat : 1);
      if (this.man === 'live' && this.t > this.doDai + GIU_CUOI) this.t = this.phatTu;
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
    if (i < 0) { if (cu) { nay.goc = cu.goc; nay.dung_yen = true; } nay.b = null; this.datTrangThai('dang doi', null); return; }
    i = Math.max(i, 0);
    const doan: Luot = { giay: l.giay.slice(0, i + 1), chieu: l.chieu.slice(0, i + 1), goc: l.goc.slice(0, i + 1), dong_A: l.dong_A.slice(0, i + 1), emg: l.emg.slice(0, i + 1), nhiet_do_da: this.co_nhiet ? l.nhiet_do_da?.slice(0, i + 1) : undefined };
    const matSo = (cot: number[]) => cot.slice(Math.max(0, i - 4), i + 1).every((x) => !Number.isFinite(x)), thieu = matSo(l.goc) ? 'goc' : matSo(l.dong_A) ? 'dong' : '';
    if (thieu !== this.thieu) { this.thieu = thieu; this.bao(); }
    nay.goc = l.goc[i];
    nay.dung_yen = l.chieu[i] === 'giu';
    if (l.chieu[i] !== 'giu') nay.chieu = l.chieu[i] as 'gap' | 'duoi';
    else { let k = i; while (k > 0 && l.chieu[k] === 'giu') k--; if (l.chieu[k] !== 'giu') nay.chieu = l.chieu[k] as 'gap' | 'duoi'; }
    if (!this.bc) { nay.b = null; nay.dong = l.dong_A[i]; nay.emg_lan = NaN; nay.nang = nay.gong = false; this.datTrangThai('chua co mau', null); return; }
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
export { chieuCuaMuc, dongDongCo };
