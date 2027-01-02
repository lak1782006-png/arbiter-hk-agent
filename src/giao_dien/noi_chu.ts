// NOI_CHU.TS - Nối lớp chữ (DOM) với cảnh 3D, chạy mỗi khung hình:
//   - nhãn gắn vào vật 3D thì đi theo vật;  - số đo hiện ngay, không làm mượt;  - vẽ các đường sóng
//   - đổi màn: chữ trượt từ chỗ cũ sang chỗ mới bằng lò xo
//   - ghim (màn Live): đi từ chỗ bất thường trên khung, tới câu hỏi, tới ô trong bảng

import type { Canh } from '../canh/canh.ts';
import { LoXo } from '../canh/loxo.ts';
import { so } from '../luat/giai_thich.ts';
import { A, B, C, GIAY_BAO, GIAY_GONG_GIU, MOC } from '../luat/hoc_may.ts';
import type { Kho } from '../nguon/kho.ts';
import { CHUOI, TONG } from '../nguon/kich_ban.ts';
import { xemTieng } from './tieng.ts';
import { doTam, veSong, type Tam } from './ve_song.ts';
import { getLang } from '../agent/langStore.ts';

const tim = (g: HTMLElement, q: string) => Array.from(g.querySelectorAll<HTMLElement>(q));
export const phutGiay = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

interface Ten { el: HTMLElement; x: number; y: number }

export class NoiChu {
  private goc: HTMLElement | null = null;
  private nhan: [string, HTMLElement, HTMLElement | null][] = [];
  private so: [string, HTMLElement][] = []; private thanh: [string, HTMLElement][] = []; private kim: [string, HTMLElement][] = [];
  private song: Tam[] = [];
  private luc: HTMLElement[] = []; private dauDoc: HTMLElement | null = null; private tien: HTMLElement | null = null;
  private truot: { el: HTMLElement; lx: LoXo }[] = [];
  private cu = new Map<HTMLElement, DOMRect>();
  private ghim: HTMLElement | null = null; private lxGhim = new LoXo([0, 0], 13, 0.72); private duoi = new LoXo([1], 14, 0.6); private ghimDaDat = false; private bang: HTMLElement | null = null; private oBang: DOMRect[] = []; private oTraLoi: DOMRect[] = [];
  /** Ghim đang ở chặng nào: 0 = trong bảng, 1 = chỗ bất thường trên khung, 2 = câu hỏi */
  private chang = 0; private lucChang = 0; private ttCu = ''; private khoaCu = '';

  constructor(private canh: Canh, private kho: Kho) { canh.khiVe = (dt) => this.moiHinh(dt); addEventListener('resize', () => requestAnimationFrame(() => this.doLai())); }
  dangKy(e: HTMLElement | null): void { if (e && e !== this.goc) { this.goc = e; this.doLai(); } }

  /** Gọi TRƯỚC khi đổi màn: nhớ chỗ đứng hiện tại của từng khối chữ (kể cả đang trượt dở). */
  nhoCho(): void { this.cu.clear(); if (this.goc) tim(this.goc, '.o').forEach((e) => this.cu.set(e, e.getBoundingClientRect())); }
  /** Gọi SAU khi React vẽ xong màn mới: tính độ lệch rồi thả cho lò xo kéo về chỗ mới. */
  sauDoi(): void {
    if (this.goc) tim(this.goc, '.o').forEach((e) => {
      const cu = this.cu.get(e); let t = this.truot.find((x) => x.el === e); e.style.transform = '';
      const moi = e.getBoundingClientRect(); if (!cu || !cu.width || !moi.width) return;
      if (!t) { t = { el: e, lx: new LoXo([0, 0], 8.5, 0.94) }; this.truot.push(t); }
      t.lx.x = [cu.left - moi.left, cu.top - moi.top]; t.lx.toi([0, 0]);
    });
    this.truot = this.truot.filter((t) => t.el.isConnected); this.cu.clear(); this.doLai();
  }

  /** Sau mỗi lần React vẽ lại: chữ, nút và hình sóng có thể đã thêm bớt, nên tìm lại. */
  doLai(): void {
    const g = this.goc; if (!g) return;
    this.nhan = tim(g, '[data-nhan]').map((e) => [e.dataset.nhan!, e, e.querySelector('[data-chu]')]);
    this.so = tim(g, '[data-so]').map((e) => [e.dataset.so!, e]); this.thanh = tim(g, '[data-thanh]').map((e) => [e.dataset.thanh!, e]); this.kim = tim(g, '[data-kim]').map((e) => [e.dataset.kim!, e]);
    this.song = (tim(g, 'canvas[data-song]') as HTMLCanvasElement[]).map((el) => { const cu = this.song.find((t) => t.el === el && t.loai === el.dataset.song), t = cu ?? { el, loai: el.dataset.song!, w: 0, h: 0, lo: NaN, hi: NaN }; doTam(t); return t; });
    this.dauDoc = g.querySelector('[data-dau-doc]'); this.tien = g.querySelector('[data-tien]'); this.luc = tim(g, '[data-luc]'); this.ghim = g.querySelector('.ghim'); this.bang = g.querySelector('.bang');
    const giu = this.truot.map((t) => { const s = t.el.style.transform; t.el.style.transform = ''; return s; });
    this.oBang = tim(g, '.bang p').map((e) => e.getBoundingClientRect()); this.oTraLoi = tim(g, '.hoi .tl i').map((e) => e.getBoundingClientRect());
    this.truot.forEach((t, i) => { t.el.style.transform = giu[i]; });
  }

  /** Mọi con số đổi liên tục. Không có số thì hiện "--". */
  private soMoi(ten: string): string {
    const { kho } = this, lang = getLang(), n = kho.nay, cu = kho.soHetHan, sl = kho.sl, c = sl.cuoi, co = !!c && Number.isFinite(c.xs) && !cu, s1 = (x: number, le: number, dv = '') => (Number.isFinite(x) && !cu ? so(x, le) + dv : '--');
    switch (ten) {
      case 'goc': return s1(n.goc, 0, '°'); case 'dong': return s1(n.dong, 2, ' A'); case 'emg': return s1(n.emg_lan, 1);
      case 'emg_lan': return s1(sl.tt.emg_nghi > 0 ? sl.tt.emg_rung / sl.tt.emg_nghi : NaN, 1, lang === 'en' ? '×' : lang === 'zh' ? ' 倍' : ' lần'); case 'emg_s': return s1(sl.tt.emg_rung, 0); case 'nhieu': return s1(sl.tt.emg_nhieu, 0); case 'muc': return cu ? '--' : sl.tt.muc_dat + '%';
      case 'gong_giu': { const g = sl.tt.giay_gong; return cu || g < 0 || !(sl.tt.emg_nghi > 0) || !Number.isFinite(sl.tt.emg_rung) ? '--' : sl.tt.ly_do === 4 && !g ? (lang === 'en' ? 'released' : lang === 'zh' ? '剛放開' : 'vừa thả') : `${Math.min(g, GIAY_GONG_GIU)}/${GIAY_GONG_GIU}${lang === 'en' ? ' s' : lang === 'zh' ? ' 秒' : ' giây'}`; }
      case 'dem_moc': { let d = 0; for (let i = sl.giay.length - 1; i >= 0 && sl.giay[i].xs >= MOC; i--) d++; if (lang === 'en') return !co ? 'Need 20 s buffer.' : c!.kho_chiu ? 'Alert active.' : d ? `${Math.min(d, GIAY_BAO)}/${GIAY_BAO} s above gate.` : `Requires ${GIAY_BAO} s hold.`; if (lang === 'zh') return !co ? '需 20 秒數據。' : c!.kho_chiu ? '警告中。' : d ? `已超過 ${Math.min(d, GIAY_BAO)}/${GIAY_BAO} 秒。` : `需持續 ${GIAY_BAO} 秒。`; return !co ? 'Cần 20 giây số liệu.' : c!.kho_chiu ? 'Đang báo.' : d ? `Đã vượt ${Math.min(d, GIAY_BAO)}/${GIAY_BAO} giây.` : `Vượt ${GIAY_BAO} giây liền mới báo.`; }
      case 'emg_tho': return s1(sl.vong.kenh.emg[(sl.vong.dau + sl.vong.t.length - 1) % sl.vong.t.length], 1);
      case 'gsr': return c && !cu && Number.isFinite(c.gsr) ? so(c.gsr, 2) + ' µS' : '--'; case 'gsr_mv': return s1(kho.gsr_mV, 0, ' mV'); case 'dien_ap': return s1(kho.dien_ap, 1, ' V');
      case 'nhip': return sl.tt.nhip > 0 && !cu ? String(sl.tt.nhip) : '--'; case 'spo2': return sl.tt.spo2 > 0 && !cu ? sl.tt.spo2 + ' %' : '--';
      case 'xs': return co ? so(c!.xs * 100, 0) + ' %' : '--'; case 'tang': return co ? so(c!.tang, 1) : '--'; case 'dao': return co ? so(c!.dao, 1) : '--'; case 'diem_hm': return co ? so(A * c!.tang + B * c!.dao + C, 2) : '--';
      case 'nghi': return kho.conNghi !== null ? `Đứng yên thêm ${kho.conNghi} giây là hết lượt.` : 'Nhả ra là dừng. Đứng yên 5 giây là hết một lượt.';
      case 'goc_doi': return s1(sl.vong.bienDo('goc', 10), 1, '°'); case 'dong_giay': return String(cu ? 0 : kho.so_dong_giay); case 'giay': return `${so(n.t, 1)} giây, ${so(n.goc, 0)}°, ${so(n.dong, 2)} A`;
      case 'con': return String(Math.ceil(kho.ghi.con)); case 'viec': return kho.ghi.viec; case 'tong': return `${phutGiay(kho.ghi.tongDaQua)} / ${phutGiay(TONG)}`; case 'con_giay': return `${Math.ceil(kho.ghi.con)} giây`;
      case 'gio_phien': return phutGiay(kho.gio_phien);
      default: return '';
    }
  }

  /** Độ dài của các thanh, 0 đến 1. */
  private phan(ten: string): number {
    const { kho } = this, c = kho.sl.cuoi, g = kho.ghi, cu = kho.soHetHan;
    switch (ten) { case 'xs': return c && Number.isFinite(c.xs) && !cu ? c.xs : 0; case 'gong_giu': return cu ? 0 : Math.min(1, Math.max(0, kho.sl.tt.giay_gong) / GIAY_GONG_GIU); case 'agc': return cu || kho.sl.tt.agc < 0 ? -1 : Math.min(1, kho.sl.tt.agc / 128); case 'pha': return Math.min(1, g.daQua / g.pha.giay); default: return 0; }
  }

  private moiHinh(dt: number): void {
    const { canh, kho } = this, g = this.goc; if (!g) return;
    const nhan = canh.nhan(), n = kho.nay;
    this.datChang(dt); xemTieng(kho.ghi);
    g.style.setProperty('--tl', Math.min(1.12, Math.max(0.72, canh.tiLe)).toFixed(3));
    const ten_: Ten[] = [];
    for (const [ten, el, chu] of this.nhan) {
      const v = nhan[ten]; if (!v) { if (el.style.opacity !== '0') el.style.opacity = '0'; continue; }
      const p = canh.chieu(v.x, v.y, v.z ?? 3);
      if (el.classList.contains('ct')) { ten_.push({ el, x: p.x, y: p.y }); el.style.opacity = String(v.mo ?? 1); continue; }
      el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-50%)`; el.style.opacity = String(v.mo ?? 1);
      if (v.chu !== undefined) { const o = chu ?? el; if (o.textContent !== v.chu) o.textContent = v.chu; }
    }
    if (ten_.length) this.xepTen(ten_, dt);
    for (const [ten, el] of this.so) { const c = this.soMoi(ten); if (el.textContent !== c) el.textContent = c; }
    for (const [ten, el] of this.thanh) el.style.width = `${(this.phan(ten) * 100).toFixed(1)}%`;
    for (const [ten, el] of this.kim) { const p = this.phan(ten); el.style.left = `${(p * 100).toFixed(1)}%`; el.style.opacity = p < 0 ? '0' : '1'; }
    for (const t of this.song) veSong(t, kho, canh.u);
    if (this.tien) { const p = CHUOI[kho.ghi.buoc], k = kho.ghi.tt === 'cho' ? 0 : kho.ghi.tongDaQua / TONG; this.tien.style.width = `${k * 100}%`; this.tien.dataset.loai = p.loai; }
    if (this.dauDoc) { const k = n.t / (kho.doDai || 1); this.dauDoc.style.left = `${k * 100}%`; (this.dauDoc.firstElementChild as HTMLElement).style.translate = `${-k * 100}% 0`; }
    for (const e of this.luc) e.classList.toggle('qua', n.t >= Number(e.dataset.luc) - 0.001);
    for (const t of this.truot) if (!t.lx.yen) { t.lx.buoc(dt); const [x, y] = t.lx.x; t.el.style.transform = t.lx.yen ? '' : `translate3d(${x}px,${y}px,0)`; }
    this.datGhim(dt);
  }

  /** Tên chi tiết lúc tách rời khung: xếp thành hai cột hai bên, có nét nối tới chi tiết, nên không tên nào đè tên nào dù xoay kiểu gì. */
  private choTen = new Map<HTMLElement, [number, number]>();
  private xepTen(ds: Ten[], dt: number): void {
    const u = this.canh.u, tren = 9.2 * u, duoi = innerHeight - 7 * u, cach = 3 * u, k = 1 - Math.exp(-dt * 9), n = Math.ceil(ds.length / 2);
    ds.sort((a, b) => a.x - b.x);
    [ds.slice(0, n), ds.slice(n)].forEach((cot, j) => {
      cot.sort((a, b) => a.y - b.y); const y = cot.map((t) => t.y);
      for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] + cach);
      const lech = cot.reduce((t, q, i) => t + q.y - y[i], 0) / cot.length, doi = Math.max(tren - y[0], Math.min(duoi - y[y.length - 1], lech));
      cot.forEach((t, i) => {
        const X = innerWidth * (j ? 0.875 : 0.452), Y = y[i] + doi, c = this.choTen.get(t.el) ?? [X, Y]; c[0] += (X - c[0]) * k; c[1] += (Y - c[1]) * k; this.choTen.set(t.el, c);
        t.el.classList.toggle('phai', !!j); t.el.style.transform = `translate3d(${c[0].toFixed(1)}px,${c[1].toFixed(1)}px,0) translate(${j ? 0 : -100}%,-50%)`;
        const s = t.el.firstElementChild as HTMLElement, dx = t.x - c[0] + (j ? 0.5 : -0.5) * u, dy = t.y - c[1]; s.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`; s.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
      });
    });
  }

  /** Ghim đi 3 chặng khi có dấu hiệu mới. */
  private datChang(dt: number): void {
    const { kho } = this, tt = kho.trang_thai, khoa = tt + kho.nay.nang + kho.nay.gong;
    this.lucChang += dt;
    if (khoa !== this.khoaCu) {
      if (tt === 'dang xem them' && this.ttCu !== 'dang xem them') { this.chang = 1; this.lucChang = 0; }
      else if (tt === 'da chot' && this.ttCu !== 'da chot') { if (this.ttCu !== 'dang xem them') { this.chang = 0; } else { this.chang = 2; this.lucChang = 0.28; } }
      else if (tt === 'chua thay gi' || tt === 'dang doi' || tt === 'chua co mau') this.chang = 0;
      this.khoaCu = khoa; this.ttCu = tt;
    }
    if (this.chang === 1 && this.lucChang > 0.72) { this.chang = 2; this.lucChang = 0; }
    if (this.chang === 2 && tt === 'da chot' && this.lucChang > 0.62) this.chang = 0;
  }

  private datGhim(dt: number): void {
    if (!this.ghim) return;
    const { kho, canh, oBang, oTraLoi } = this, n = kho.nay, hien = (kho.man === 'live' || (kho.man === 'replay' && !kho.phien_cu)) && oBang.length === 4 && oBang[0].width > 0;
    const coKetQua = (!kho.thieu || kho.trang_thai === 'da chot') && kho.trang_thai !== 'chua co mau' && kho.trang_thai !== 'dang doi' && !(kho.nguon === 'truc_tiep' && kho.man === 'live' && kho.cap !== 'da noi');
    this.ghim.style.opacity = hien && coKetQua && canh.rap > 0.85 ? '1' : '0';
    if (!hien) { this.ghimDaDat = false; return; }
    const o = oBang[(n.nang ? 2 : 0) + (n.gong ? 1 : 0)]; let dich: [number, number] = [o.right - o.height * 0.24, o.bottom - o.height * 0.27];
    if (this.chang === 1) {                                              // chỗ bất thường: trên cung nếu khung nặng, trên bắp tay nếu cơ gồng
      const v = n.nang || !n.gong ? canh.cham : canh.diemEmg, p = canh.chieu(v.x, v.y); dich = [p.x, p.y];
    } else if (this.chang === 2 && oTraLoi.length === 4) {
      const h = n.nang || !n.gong ? 0 : 1, q = oTraLoi[h * 2 + 1].width ? oTraLoi[h * 2 + 1] : oTraLoi[h * 2]; dich = [q.left - q.height * 0.55, q.top + q.height / 2];
    }
    if (!this.ghimDaDat) { this.lxGhim.nhay(dich); this.ghimDaDat = true; }
    this.lxGhim.nhanh = this.chang === 1 ? 12.5 : 10.5; this.lxGhim.toi(dich); this.lxGhim.buoc(dt);
    this.duoi.toi([this.chang === 1 ? 1.7 : 1]); this.duoi.buoc(dt);
    // Ô trong bảng chỉ sáng lên khi ghim đã chạy tới nơi. Còn đang xem thêm thì chưa ô nào sáng
    this.bang?.classList.toggle('toi', this.chang === 0 && Math.hypot(this.lxGhim.x[0] - dich[0], this.lxGhim.x[1] - dich[1]) < canh.u * 4);
    // Vòng quanh ghim đầy dần trong 1,5 giây máy xem thêm
    const pt = kho.phan_tich, k = kho.trang_thai === 'dang xem them' && pt ? Math.min(1, (n.t - pt.luc_dau) / 1.5) : kho.trang_thai === 'da chot' ? 1 : 0;
    this.ghim.style.setProperty('--day', String(k));
    this.ghim.style.transform = `translate3d(${this.lxGhim.x[0].toFixed(1)}px,${this.lxGhim.x[1].toFixed(1)}px,0) translate(-50%,-50%) scale(${this.duoi.x[0].toFixed(3)})`;
  }
}
