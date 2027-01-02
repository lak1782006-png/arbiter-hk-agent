// SINH_LY.TS - Số đo trên người và học máy: vòng nhớ 30 giây để vẽ sóng, 20 số GSR, kết quả từng giây.
// Nối mạch thật thì kết quả học máy lấy từ mạch (dòng H). Mô phỏng hoặc phát lại thì web tự tính bằng cùng công thức.

import { GongGiu, HocMay, MUC_CHAM, PhanUng, haiConSo, xacSuat } from '../luat/hoc_may.ts';
import type { DongH } from '../luat/doc_so_do.ts';

export type Kenh = 'emg' | 'gsr' | 'goc' | 'dong';
export const DAI = 3000;                         // 30 giây, 100 số mỗi giây

/** Vòng nhớ: số mới đè lên số cũ nhất. */
export class Vong {
  t = new Float64Array(DAI).fill(NaN);
  kenh: Record<Kenh, Float32Array> = { emg: new Float32Array(DAI).fill(NaN), gsr: new Float32Array(DAI).fill(NaN), goc: new Float32Array(DAI).fill(NaN), dong: new Float32Array(DAI).fill(NaN) };
  dau = 0;                                       // ô sẽ ghi tiếp theo
  them(t: number, emg: number, gsr: number, goc: number, dong: number): void {
    const i = this.dau, k = this.kenh; this.t[i] = t; k.emg[i] = emg; k.gsr[i] = gsr; k.goc[i] = goc; k.dong[i] = dong; this.dau = (i + 1) % DAI;
  }
  xoa(): void { this.t.fill(NaN); Object.values(this.kenh).forEach((x) => x.fill(NaN)); this.dau = 0; }
  /** Trong mấy giây gần đây, số của một kênh đổi nhiều nhất bao nhiêu. */
  bienDo(ten: Kenh, giay: number): number {
    let a = Infinity, b = -Infinity; const cuoi = this.moi, k = this.kenh[ten];
    for (let n = 1; n <= DAI; n++) { const i = (this.dau + DAI - n) % DAI; if (!(cuoi - this.t[i] <= giay * 1000)) break; if (Number.isFinite(k[i])) { a = Math.min(a, k[i]); b = Math.max(b, k[i]); } }
    return b - a;
  }
  /** Phần trăm số bị mất trong mấy giây qua. */
  matSo(ten: Kenh, giay: number): number {
    let mat = 0, tong = 0; const cuoi = this.moi, k = this.kenh[ten];
    for (let n = 1; n <= DAI; n++) { const i = (this.dau + DAI - n) % DAI; if (!(cuoi - this.t[i] <= giay * 1000)) break; tong++; if (!Number.isFinite(k[i])) mat++; }
    return tong ? (mat / tong) * 100 : 0;
  }
  get moi(): number { return this.t[(this.dau + DAI - 1) % DAI]; }
}

export interface Giay { gsr: number; tang: number; dao: number; xs: number; kho_chiu: boolean; diem: number }
/** ly_do: 0 không chậm, 1 chưa đủ 20 giây, 2 học máy báo khó chịu (từ GSR), 3 cơ đang gồng, 4 cơ gồng giữ lâu (từ EMG). giay_gong: đã gồng mấy giây, -1 là mạch chưa có luật này. */
export interface TinhTrang { muc_dat: number; muc_dung: number; ly_do: number; bat: boolean; nhip: number; spo2: number; gsr_ho: number; emg_nghi: number; mo_khoa: boolean; co_moc0: boolean;
  emg_rung: number; emg_nhieu: number; emg_kich: number; emg_dung: number; giay_gong: number; agc: number;
  /** 0 tốt, 1 chưa ghi mức chưa đeo, 2 chưa đeo hoặc hở, 3 đang chờ yên, 4 vừa nhảy vọt */ ma_gsr: number; cho_yen: number;
  /** độ mà học máy đang bớt ở mỗi đầu tầm tập */ bot: number;
  /** đang đo hành trình: 1 rút vào, 2 thò ra */ do_ht: number; /** nam châm mạnh bao nhiêu, -1 là mạch không gửi */ luc_tu: number;
  /** cảm biến nhịp tim: 0 không thấy, 1 thấy nhưng chưa bắt được nhịp, 2 có số, -1 bản cũ không cho biết */ tim_tt: number }
const TT_THEM = { emg_rung: 5, emg_nhieu: 6, emg_kich: 0, emg_dung: 100, giay_gong: 0, agc: 72, ma_gsr: 0, cho_yen: 0, bot: 0, do_ht: 0, tim_tt: 2, luc_tu: -1 };

export interface BoPhatLai { nguon: string; gsr: number[]; diem: number[]; ket: Giay[] }

export class SinhLy {
  vong = new Vong();
  g20: number[] = [];
  giay: Giay[] = [];                             // nhiều nhất 240 giây gần đây
  tt: TinhTrang = { muc_dat: 60, muc_dung: 60, ly_do: 0, bat: true, nhip: 74, spo2: 98, gsr_ho: 0, emg_nghi: 0, mo_khoa: true, co_moc0: true, ...TT_THEM };
  phat: { dang: boolean; i: number; nhanh: number } = { dang: false, i: 0, nhanh: 4 };
  bo: BoPhatLai | null = null;                   // số liệu PainMonit, chỉ có trên máy này
  lech = false;                                  // web tính lại mà khác số của mạch
  private hm = new HocMay(); private pu = new PhanUng();
  private gia = new GsrGia();
  private le = 0;

  get cuoi(): Giay | null { return this.giay[this.giay.length - 1] ?? null; }
  get daCo(): number { return this.g20.length; }

  lamLai(): void { this.g20 = []; this.giay = []; this.hm.lamLai(); this.lech = false; this.le = 0; }
  /** Vào chế độ mô phỏng: cho sẵn 20 giây trước đó để khỏi phải chờ. */
  batMoPhong(): void {
    this.lamLai(); this.vong.xoa(); this.phat.dang = false; this.gia = new GsrGia();
    this.tt = { muc_dat: 60, muc_dung: 60, ly_do: 0, bat: true, nhip: 74, spo2: 98, gsr_ho: 1610, emg_nghi: 5, mo_khoa: true, co_moc0: true, ...TT_THEM }; this.pu = new PhanUng(); this.gg = new GongGiu(); this.gongGia = 0;
    for (let i = 0; i < 45; i++) this.themGiay(this.gia.buoc(1), -1);
  }
  batTrucTiep(): void { this.lamLai(); this.vong.xoa(); this.phat.dang = false; Object.assign(this.tt, { nhip: -1, spo2: -1, gsr_ho: 0, emg_nghi: 0, mo_khoa: false, co_moc0: false, ly_do: 1, ...TT_THEM, emg_rung: NaN, emg_nhieu: NaN, agc: -1, ma_gsr: 1, tim_tt: -1 }); }

  private themGiay(gsr: number, diem: number): void {
    this.hm.nhan(gsr); this.g20 = [...this.hm.g];
    this.giay.push({ gsr, tang: this.hm.tang, dao: this.hm.dao, xs: this.daCo < 20 ? NaN : this.hm.xs, kho_chiu: this.hm.khoChiu, diem }); if (this.giay.length > 240) this.giay.shift();
  }
  /** Mạch thật: mỗi giây một dòng H. Mạch đã tính xong, ở đây chỉ cất lại và kiểm lại. */
  nhanH(h: DongH): void {
    if (h.da_co < this.g20.length && h.da_co <= 1) this.g20 = [];                                              // mạch vừa bắt đầu lại từ đầu
    if (Number.isFinite(h.gsr) && h.da_co > 0) { this.g20.push(h.gsr); if (this.g20.length > h.da_co) this.g20 = this.g20.slice(-h.da_co); } else this.g20 = [];
    this.giay.push({ gsr: h.gsr, tang: h.tang, dao: h.dao, xs: h.da_co < 20 ? NaN : h.xs, kho_chiu: !!h.kho_chiu, diem: h.diem }); if (this.giay.length > 240) this.giay.shift();
    if (this.g20.length === 20 && h.da_co === 20) { const [a, b] = haiConSo(this.g20); this.lech = Math.abs(xacSuat(a, b) - h.xs) > 0.03; }
    this.phat.dang = !!h.phat_lai;
    this.nhanTinhTrang(h);
  }
  nhanTinhTrang(h: DongH): void { this.tt = { muc_dat: h.muc_dat, muc_dung: h.muc_dung, ly_do: h.ly_do, bat: !!h.bat_hoc_may, nhip: h.nhip, spo2: h.spo2, gsr_ho: h.gsr_ho, emg_nghi: h.emg_nghi, mo_khoa: !!h.mo_khoa, co_moc0: !!h.co_moc0,
    emg_rung: h.emg_rung, emg_nhieu: h.emg_nhieu, emg_kich: h.emg_kich, emg_dung: h.emg_dung, giay_gong: h.giay_gong, agc: h.agc, ma_gsr: h.ma_gsr, cho_yen: h.cho_yen, bot: h.bot, do_ht: h.do_ht, tim_tt: h.tim_tt, luc_tu: h.luc_tu }; }

  // ===== Mô phỏng và phát lại =====
  gayKhoChiu(): void { this.gia.gay(); }
  /** Giả lập người đeo gồng giữ 12 giây. */
  gongGia = 0; private gg = new GongGiu(); private doGong = false;
  gayGong(): void { this.gongGia = 12; }
  batPhat(co: boolean): void { if (!this.bo && co) return; this.phat.dang = co; this.phat.i = 0; this.lamLai(); if (!co) this.batMoPhong(); }
  /** Gọi mỗi khung hình khi mô phỏng. Trả về số GSR ngay lúc này. gong: cơ có đang gồng không. */
  buocMoPhong(dt: number, gong: boolean): number {
    const nhanh = this.phat.dang ? this.phat.nhanh : 1; let gsr = this.phat.dang ? (this.bo!.gsr[Math.min(this.phat.i, this.bo!.gsr.length - 1)]) : this.gia.buoc(dt);
    this.le += dt * nhanh;
    while (this.le >= 1) {
      this.le -= 1;
      if (this.phat.dang) { const b = this.bo!; if (this.phat.i >= b.gsr.length) { this.phat.i = 0; this.lamLai(); } gsr = b.gsr[this.phat.i]; this.themGiay(gsr, b.diem[this.phat.i]); this.phat.i++; } else this.themGiay(gsr, -1);
      const da = this.cuoi?.kho_chiu ?? false; this.gg.nhan(gong || this.gongGia > 0); this.gongGia = Math.max(0, this.gongGia - 1); this.tt.giay_gong = this.gg.giay; if (da || this.gg.giu) this.doGong = !da;
      this.pu.nhan(da || this.gg.giu, this.tt.bat, this.daCo === 20 || this.doGong); this.tt.bot = this.pu.bot;
      this.tt.nhip = Math.round(74 + (this.cuoi?.kho_chiu ? 9 : 0) + Math.sin(this.giay.length / 7) * 2);
    }
    const t = this.tt, kc = this.cuoi?.kho_chiu ?? false;
    t.ly_do = !t.bat ? 0 : kc ? 2 : this.gg.giu ? 4 : this.daCo < 20 ? 1 : this.gg.giay > 0 ? 3 : 0;
    t.muc_dung = t.ly_do && t.muc_dat > MUC_CHAM ? MUC_CHAM : t.muc_dat;
    return gsr;
  }

  /** Số liệu PainMonit nằm trong một file riêng, không đưa lên mạng. Không có file thì nút phát lại bị ẩn. */
  async taiBoPhatLai(): Promise<void> {
    try {
      const r = await fetch(new URL('phat_lai_painmonit.json', document.baseURI)); if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) return;
      const d = (await r.json()) as { nguon: string; gsr: number[]; diem: number[] }, m = new HocMay();
      this.bo = { ...d, ket: d.gsr.map((g, i) => { m.nhan(g); return { gsr: g, tang: m.tang, dao: m.dao, xs: m.g.length < 20 ? NaN : m.xs, kho_chiu: m.khoChiu, diem: d.diem[i] }; }) };
    } catch { /* không có file thì thôi */ }
  }
}

/** GSR mô phỏng: nền trôi chậm, thỉnh thoảng nhấp nhô nhẹ. Có khó chịu thì thêm vài đợt tăng rồi giảm dần. */
class GsrGia {
  private t = 0; private dot: { luc: number; cao: number }[] = []; private ke = 48; private r = 7;
  private ngau(): number { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647; }
  gay(): void { for (let i = 0; i < 4; i++) this.dot.push({ luc: this.t + i * 3.2, cao: 0.75 + this.ngau() * 0.35 }); this.ke = this.t + 70; }
  buoc(dt: number): number {
    this.t += dt; if (this.t > this.ke) { this.dot.push({ luc: this.t, cao: 0.12 + this.ngau() * 0.1 }); this.ke = this.t + 14 + this.ngau() * 10; }
    this.dot = this.dot.filter((d) => this.t - d.luc < 90);
    let g = 8.4 + Math.sin(this.t / 47) * 0.12 + (this.ngau() - 0.5) * 0.03;
    for (const d of this.dot) { const x = this.t - d.luc; if (x > 0) g += d.cao * (1 - Math.exp(-x / 1.1)) * Math.exp(-x / 14); }
    return g;
  }
}

/** Cánh tay ảo cho màn Arm khi chưa nối mạch. Tốc độ đi theo mức điện, giống xi lanh thật. */
export class TayAo {
  goc = 60; huong: -1 | 0 | 1 = 0; so_luot = 0;  // góc khuỷu. huong 1 là gập
  do_ht = 0;                                     // đang đo hành trình: 1 gập hết, 2 duỗi hết
  private phim: string | null = null; private luc = -1e9; private ve: 1 | -1 = -1;
  giu(c: string): void { if (c !== this.phim) { this.ve = this.goc > 45 ? -1 : 1; if (c === 'c') this.do_ht = 1; } this.phim = c; this.luc = performance.now(); }
  nha(): void { this.phim = null; this.huong = 0; this.do_ht = 0; }
  /** tam: hai đầu người dùng đặt. hep: hai đầu sau khi học máy thu lại, chỉ dùng lúc tập ra vào. het: hai đầu thật của xi lanh. Trả về true lúc vừa đo xong hành trình. */
  buoc(dt: number, muc: number, tam: [number, number], hep: [number, number], het: [number, number]): boolean {
    if (performance.now() - this.luc > 200) this.nha();
    let xong = false, han = het;
    if (this.phim === 't') { han = hep; if (this.goc >= hep[1]) this.ve = -1; if (this.goc <= hep[0]) { if (this.ve === -1) this.so_luot++; this.ve = 1; } this.huong = this.ve; }
    else if (this.phim === 'c') { if (this.do_ht === 1 && this.goc >= het[1]) this.do_ht = 2; else if (this.do_ht === 2 && this.goc <= het[0]) { this.do_ht = 0; xong = true; } this.huong = this.do_ht === 1 ? 1 : this.do_ht === 2 ? -1 : 0; }
    else this.huong = this.phim === 'g' && this.goc < tam[1] ? 1 : this.phim === 'u' && this.goc > tam[0] ? -1 : 0;
    const moi = this.goc + this.huong * dt * 0.3 * muc; this.goc = Math.min(Math.max(han[1], this.goc), Math.max(Math.min(han[0], this.goc), moi));
    return xong;
  }
}
