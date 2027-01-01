// NOI_CHU.TS - Nối lớp chữ (DOM) với cảnh 3D, chạy mỗi khung hình:
//   - nhãn gắn vào khung đi theo khung;  - số đo hiện ngay, không làm mượt
//   - đổi màn: chữ trượt từ chỗ cũ sang chỗ mới bằng lò xo;  - đổi kiểu: cắt lớp chữ đúng theo mép của cảnh chuyển
//   - ghim: đi từ chỗ bất thường trên khung, tới câu hỏi, tới ô trong bảng

import type { Canh } from '../canh/canh.ts';
import { LoXo, kep } from '../canh/loxo.ts';
import { so } from '../luat/giai_thich.ts';
import type { Kho } from '../nguon/kho.ts';

interface Truot { el: HTMLElement; lx: LoXo }
interface LopChu {
  id: number; kieu: number; ngoai: HTMLElement; trong: HTMLElement;
  nhan: [string, HTMLElement, HTMLElement | null][]; so: [string, HTMLElement][];
  dauDoc: HTMLElement | null; luc: HTMLElement[]; truot: Truot[]; ghim: HTMLElement | null; lxGhim: LoXo; ghimDaDat: boolean; bang: HTMLElement | null; oBang: DOMRect[]; oTraLoi: DOMRect[]; duoi: LoXo;
  /** Lúc kim quét (đổi sang kiểu 3): từng khối chữ và hai góc mà kim chạm vào, rời khỏi nó. */
  quet: [HTMLElement, number, number][] | null;
}

export class NoiChu {
  private lop = new Map<number, LopChu>();
  private cu = new Map<HTMLElement, DOMRect>();
  private choNhan = new WeakMap<HTMLElement, { x: number; y: number }>();     // chỗ đứng hiện tại của các nhãn gắn vào khung
  /** Ghim đang ở chặng nào: 0 = trong bảng, 1 = chỗ bất thường trên khung, 2 = câu hỏi */
  private chang = 0; private lucChang = 0; private ttCu = ''; private khoaCu = '';

  constructor(private canh: Canh, private kho: Kho) { canh.khiVe = (dt) => this.moiHinh(dt); addEventListener('resize', () => requestAnimationFrame(() => this.doLai())); }

  dangKy(id: number, kieu: number, ngoai: HTMLElement | null): void {
    // React gọi hàm này mỗi lần vẽ lại. Lớp đã đăng ký rồi thì giữ nguyên, để ghim và lò xo không bị quên giữa chừng
    if (!ngoai || this.lop.get(id)?.ngoai === ngoai) return;
    const trong = ngoai.firstElementChild as HTMLElement;
    this.lop.set(id, {
      id, kieu, ngoai, trong,
      nhan: Array.from(ngoai.querySelectorAll<HTMLElement>('[data-nhan]')).map((e) => [e.dataset.nhan!, e, e.querySelector('[data-chu]')]),
      so: Array.from(ngoai.querySelectorAll<HTMLElement>('[data-so]')).map((e) => [e.dataset.so!, e]),
      dauDoc: null, luc: [], truot: [], ghim: ngoai.querySelector('.ghim'), lxGhim: new LoXo([0, 0], 13, 0.72), duoi: new LoXo([1], 14, 0.6), ghimDaDat: false, bang: null, oBang: [], oTraLoi: [], quet: null,
    });
    this.doLai(); this.catMep();                 // cắt ngay khi vừa thêm lớp, để chữ không lóe lên một khung hình
  }

  /** Gọi TRƯỚC khi đổi màn: nhớ chỗ đứng hiện tại của từng khối chữ (kể cả đang trượt dở). */
  nhoCho(): void { this.cu.clear(); this.lop.forEach((l) => l.trong.querySelectorAll<HTMLElement>('.o').forEach((e) => this.cu.set(e, e.getBoundingClientRect()))); }

  /** Gọi SAU khi React vẽ xong màn mới: tính độ lệch rồi thả cho lò xo kéo về chỗ mới. */
  sauDoi(): void {
    this.lop.forEach((l) => {
      l.trong.querySelectorAll<HTMLElement>('.o').forEach((e) => {
        const cu = this.cu.get(e); let t = l.truot.find((x) => x.el === e);
        e.style.transform = '';
        const moi = e.getBoundingClientRect();
        if (!cu || !cu.width || !moi.width) return;
        const ti = Math.min(3, Math.max(0.33, cu.height / moi.height)) || 1;
        if (!t) { t = { el: e, lx: new LoXo([0, 0, 1], 8.5, 0.94) }; l.truot.push(t); }
        t.lx.x = [cu.left - moi.left, cu.top - moi.top, e.dataset.co ? ti : 1]; t.lx.toi([0, 0, 1]);
      });
    });
    this.cu.clear(); this.doLai();
  }

  /** Sau mỗi lần React vẽ lại: chữ và nút có thể đã thêm bớt, nên tìm lại. */
  doLai(): void {
    this.lop.forEach((l) => {
      l.nhan = Array.from(l.ngoai.querySelectorAll<HTMLElement>('[data-nhan]')).map((e) => [e.dataset.nhan!, e, e.querySelector('[data-chu]')]);
      l.so = Array.from(l.ngoai.querySelectorAll<HTMLElement>('[data-so]')).map((e) => [e.dataset.so!, e]);
      l.dauDoc = l.ngoai.querySelector('[data-dau-doc]'); l.luc = Array.from(l.ngoai.querySelectorAll<HTMLElement>('[data-luc]'));
      const giu = l.truot.map((t) => { const s = t.el.style.transform; t.el.style.transform = ''; return s; });
      l.bang = l.ngoai.querySelector('.bang');
      l.oBang = Array.from(l.ngoai.querySelectorAll('.bang p')).map((e) => e.getBoundingClientRect());
      l.oTraLoi = Array.from(l.ngoai.querySelectorAll('.hoi .tl i')).map((e) => e.getBoundingClientRect());
      l.truot.forEach((t, i) => { t.el.style.transform = giu[i]; });
    });
  }

  private moiHinh(dt: number): void {
    const { canh, kho } = this, nhan = canh.nhan(), n = kho.nay, cu = kho.soHetHan;
    this.datChang(dt);
    for (const id of this.lop.keys()) if (!canh.lop.some((x) => x.id === id)) this.lop.delete(id);
    const dsLop = canh.lop, cuLop = (id: number) => dsLop.length > 1 && dsLop[0].id === id;
    this.lop.forEach((l) => {
      l.trong.style.setProperty('--tl', Math.min(1.12, canh.tiLe(l.kieu as 1 | 2 | 3)).toFixed(3));
      for (const [ten, el, chu] of l.nhan) {
        const v = nhan[ten]; if (!v) continue;
        const p = canh.chieu(v.x, v.y, v.z ?? 3);
        this.choNhan.set(el, p);
        el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-50%)`;
        el.style.opacity = String(ten.startsWith('do') || !cuLop(l.id) ? v.mo ?? 1 : 0);        // kiểu đang bị phủ thì cất nhãn cho khỏi đè chữ
        if (v.chu !== undefined) { const o = chu ?? el; if (o.textContent !== v.chu) o.textContent = v.chu; }
      }
      for (const [ten, el] of l.so) {
        const c = ten === 'goc' ? (Number.isFinite(n.goc) && !cu ? so(n.goc, 0) + '°' : '--') : ten === 'dong' ? so(cu ? NaN : n.dong, 2) + ' A' : ten === 'emg' ? (Number.isFinite(n.emg_lan) ? so(n.emg_lan, 1) : '--') : ten === 'nghi' ? (kho.conNghi !== null ? `Đứng yên thêm ${kho.conNghi} giây là hết lượt.` : 'Nhả ra là dừng. Đứng yên 5 giây là hết một lượt.') : ten === 'dong_giay' ? String(cu ? 0 : kho.so_dong_giay) : ten === 'emg_tho' ? so(cu ? NaN : kho.luot.so_lieu.emg[n.i] ?? NaN, 1) : ten === 'giay' ? `${so(n.t, 1)} giây, ${so(n.goc, 0)}°, ${so(n.dong, 2)} A` : '';
        if (el.textContent !== c) el.textContent = c;
      }
      if (l.dauDoc) { const k = n.t / (kho.doDai || 1); l.dauDoc.style.left = `${k * 100}%`; (l.dauDoc.firstElementChild as HTMLElement).style.translate = `${-k * 100}% 0`; }
      for (const e of l.luc) e.classList.toggle('qua', n.t >= Number(e.dataset.luc) - 0.001);
      for (const t of l.truot) if (!t.lx.yen) { t.lx.buoc(dt); const [x, y, s] = t.lx.x; t.el.style.transform = t.lx.yen ? '' : `translate3d(${x}px,${y}px,0) scale(${s})`; }
      this.datGhim(l, dt);
    });
    this.catMep();
  }

  /** Mép cắt của lớp chữ trùng với mép của cảnh chuyển, nên chữ hai kiểu không bao giờ đè lên nhau. */
  private catMep(): void {
    const { canh } = this, ds = canh.lop, p = canh.phuDuoc, goc = canh.chieu(0, 0, 0);
    ds.forEach((x, i) => {
      const l = this.lop.get(x.id); if (!l) return;
      const la = ds[ds.length - 1], tren = i === ds.length - 1;
      const quet = ds.length > 1 && la.kieu === 3;
      const s = ds.length < 2 || quet ? '' : catLop(la.kieu, p, tren, canh.W, canh.H);
      this.quetChu(l, quet ? p * 360 : -1, tren, goc);
      if (l.ngoai.style.clipPath !== s) l.ngoai.style.clipPath = s;
      l.ngoai.style.pointerEvents = tren ? '' : 'none';
      // Chữ của kiểu cũ rút đi sớm, để khung đang dời chỗ không chạy ngang qua chữ
      const mo = ds.length < 2 || tren ? '' : String(1 - kep(p / 0.32));
      if (l.trong.style.opacity !== mo) l.trong.style.opacity = mo;
    });
  }

  /**
   * Kiểu 3: kim quét quanh khuỷu. Khối chữ cũ biến đi ngay trước khi kim chạm tới, khối chữ mới hiện ra khi kim vừa đi qua hết.
   * Hai khối nằm chồng chỗ nhau thì có chung một hướng nhìn từ khuỷu, nên không bao giờ hiện cùng lúc.
   */
  private quetChu(l: LopChu, kim: number, tren: boolean, goc: { x: number; y: number }): void {
    if (kim < 0) { if (l.quet) { l.quet.forEach(([e]) => { e.style.visibility = ''; }); l.quet = null; } return; }
    l.quet ??= Array.from(l.trong.querySelector('.nen-chu')!.children as HTMLCollectionOf<HTMLElement>).map((e) => {
      const r = e.getBoundingClientRect(), g = [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom], [(r.left + r.right) / 2, r.top], [(r.left + r.right) / 2, r.bottom]].map(([x, y]) => (Math.atan2(x - goc.x, y - goc.y) * 180 / Math.PI + 360) % 360);
      let a = Math.min(...g), z = Math.max(...g); if (z - a > 180) { a = 0; z = (r.left + r.right) / 2 > goc.x ? 100 : 360; }      // khối nằm vắt qua hướng 0 độ
      return [e, a, z] as [HTMLElement, number, number];
    });
    for (let [e, a, z] of l.quet) {
      if (e.classList.contains('nhan')) { const c = this.choNhan.get(e); if (c) { const g = (Math.atan2(c.x - goc.x, c.y - goc.y) * 180 / Math.PI + 360) % 360; a = g - 3; z = Math.min(g + 3, 359); } }
      const v = (tren ? kim >= z : kim <= a) ? '' : 'hidden'; if (e.style.visibility !== v) e.style.visibility = v;
    }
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

  private datGhim(l: LopChu, dt: number): void {
    if (!l.ghim) return;
    const { kho, canh } = this, n = kho.nay, hien = (kho.man === 'live' || kho.man === 'replay') && l.oBang.length === 4 && l.oBang[0].width > 0;
    const coKetQua = (!kho.thieu || kho.trang_thai === 'da chot') && kho.trang_thai !== 'chua co mau' && kho.trang_thai !== 'dang doi' && !(kho.nguon === 'truc_tiep' && kho.man === 'live' && kho.cap !== 'da noi');
    l.ghim.style.opacity = hien && coKetQua && canh.rap > 0.85 ? '1' : '0';
    if (!hien) { l.ghimDaDat = false; return; }
    const o = l.oBang[(n.nang ? 2 : 0) + (n.gong ? 1 : 0)];
    let dich: [number, number] = l.kieu === 3 ? [o.left + o.height * 0.1, o.top + o.height * 0.5] : l.kieu === 2 ? [o.right - Math.max(o.height * 0.3, canh.u * 2.2), o.bottom - o.height * 0.33] : [o.right - o.height * 0.24, o.bottom - o.height * 0.27];
    if (this.chang === 1) {                                              // chỗ bất thường: trên cung nếu khung nặng, trên bắp tay nếu cơ gồng
      const v = n.nang || !n.gong ? canh.cham : canh.diemEmg, p = canh.chieu(v.x, v.y); dich = [p.x, p.y];
    } else if (this.chang === 2 && l.oTraLoi.length === 4) {
      const h = n.nang || !n.gong ? 0 : 1, q = l.oTraLoi[h * 2 + 1].width ? l.oTraLoi[h * 2 + 1] : l.oTraLoi[h * 2]; dich = [q.left - q.height * 0.55, q.top + q.height / 2];
    }
    if (!l.ghimDaDat) { l.lxGhim.nhay(dich); l.ghimDaDat = true; }
    l.lxGhim.nhanh = this.chang === 1 ? 12.5 : 10.5; l.lxGhim.toi(dich); l.lxGhim.buoc(dt);
    l.duoi.toi([this.chang === 1 ? 1.7 : 1]); l.duoi.buoc(dt);
    // Ô trong bảng chỉ sáng lên khi ghim đã chạy tới nơi. Còn đang xem thêm thì chưa ô nào sáng
    l.bang?.classList.toggle('toi', this.chang === 0 && Math.hypot(l.lxGhim.x[0] - dich[0], l.lxGhim.x[1] - dich[1]) < canh.u * 4);
    // Vòng quanh ghim đầy dần trong 1,5 giây máy xem thêm
    const pt = kho.phan_tich, k = kho.trang_thai === 'dang xem them' && pt ? Math.min(1, (n.t - pt.luc_dau) / 1.5) : kho.trang_thai === 'da chot' ? 1 : 0;
    l.ghim.style.setProperty('--day', String(k));
    l.ghim.style.transform = `translate3d(${l.lxGhim.x[0].toFixed(1)}px,${l.lxGhim.x[1].toFixed(1)}px,0) translate(-50%,-50%) scale(${l.duoi.x[0].toFixed(3)})`;
  }
}

/** Hình cắt của lớp chữ, khớp với shader VL_GHEP (kiểu 1 kéo từ trên xuống, kiểu 2 chạy ngang). */
function catLop(kieu: number, p: number, tren: boolean, _W: number, _H: number): string {
  if (kieu === 1) { const c = Math.min(1, p * 1.09) * 100; return tren ? `inset(0 0 ${100 - c}% 0)` : `inset(${c}% 0 0 0)`; }
  const c = Math.min(1, p * 1.004) * 100; return tren ? `inset(0 ${100 - c}% 0 0)` : `inset(0 0 0 ${c}%)`;
}
