// HINH.TS - Các vật trong cảnh: khung tay (từ CAD v2), vành chia độ có lỗ 15 độ, và các dải vẽ số liệu.
// Gốc toạ độ ở tâm khuỷu. x sang phải, y lên trên, z về phía người xem. Đơn vị mm.

import * as T from 'three';
import khung from './khung_v2.json';
import { chamDan, kep } from './loxo.ts';

export const rad = (d: number): number => (d * Math.PI) / 180;
export const CHOT_A = khung.chotA as [number, number], CHOT_B0 = khung.chotB0 as [number, number];

/** Vị trí trên cung: góc khuỷu g (0 là chĩa thẳng xuống), cách tâm r. */
export const cucTo = (g: number, r: number): [number, number] => [Math.sin(rad(g)) * r, -Math.cos(rad(g)) * r];

/** Chốt B của xi lanh khi khuỷu ở góc g. */
export function chotB(g: number): [number, number] {
  const a = rad(g), [x, y] = CHOT_B0;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}
export const daiXiLanh = (g: number): number => { const [x, y] = chotB(g); return Math.hypot(x - CHOT_A[0], y - CHOT_A[1]); };

export type VatLieu = 'nhua' | 'kim' | 'vo' | 'nhom' | 'vanh' | 'ghim' | 'kimchi';
/** nho: ốc, nẹp nhỏ. Kiểu 2 không vẽ, vì vẽ nét thì chỉ ra nét vụn. */
export interface ChiTiet { ten: string; khoi: string; vl: VatLieu; luoi: T.Mesh; bay: T.Vector3; ma: number; nho: boolean }

/** Khung tay: phần đứng yên (tren, gia), cẳng tay (duoi), vỏ và ty xi lanh. */
export class KhungTay {
  nhom = new T.Group();
  khoi: Record<string, T.Group> = {};
  chiTiet: ChiTiet[] = [];

  async tai(url: string): Promise<void> {
    const buf = await (await fetch(url)).arrayBuffer();
    for (const k of ['tren', 'gia', 'duoi', 'vo', 'ty']) { this.khoi[k] = new T.Group(); this.nhom.add(this.khoi[k]); }
    khung.chi_tiet.forEach((c, i) => {
      const h = new T.BufferGeometry();
      h.setAttribute('position', new T.BufferAttribute(new Float32Array(buf, c.vi_tri, c.diem * 3), 3));
      h.setAttribute('normal', new T.BufferAttribute(new Float32Array(buf, c.phap, c.diem * 3), 3));
      h.setIndex(new T.BufferAttribute(new Uint32Array(buf, c.chi_so, c.tam_giac * 3), 1));
      const luoi = new T.Mesh(h);
      luoi.castShadow = luoi.receiveShadow = true;
      this.khoi[c.khoi].add(luoi);
      this.chiTiet.push({ ten: c.ten, khoi: c.khoi, vl: c.vl as VatLieu, luoi, bay: new T.Vector3(...c.bay), ma: i + 1, nho: !!(c as { nho?: boolean }).nho });
    });
  }

  /** Gập khung tới góc g. Xi lanh tự xoay và dài ngắn theo hình học thật. */
  datGoc(g: number): void {
    const [bx, by] = chotB(g), huong = Math.atan2(by - CHOT_A[1], bx - CHOT_A[0]);
    this.khoi.duoi.rotation.z = rad(g);
    this.khoi.vo.position.set(CHOT_A[0], CHOT_A[1], 0); this.khoi.vo.rotation.z = huong;
    this.khoi.ty.position.set(bx, by, 0); this.khoi.ty.rotation.z = huong;
  }

  /** Ráp khung: k từ 0 (các chi tiết còn rời) tới 1 (đã ráp xong). Mỗi chi tiết vào theo hướng tháo lắp thật. */
  rap(k: number): void {
    const n = this.chiTiet.length;
    this.chiTiet.forEach((c, i) => {
      const thu = c.khoi === 'vo' ? this.chiTiet.findIndex((x) => x.khoi === 'vo') : i;      // xi lanh mua sẵn: các phần của nó bay vào cùng lúc
      const e = 1 - chamDan(kep((k - (thu / n) * 0.42) / 0.58));
      c.luoi.position.copy(c.bay).multiplyScalar(e);
    });
  }
}

// ===== VÀNH CHIA ĐỘ: phóng to từ đĩa chặn góc thật (16_DiaGioiHan_ROM), lỗ cách nhau 15 độ =====
export const VANH = { trong: 249, ngoai: 298, lo: 257.5, so: 276.5, G0: -4.5, G1: 109.5, LO: [0, 15, 30, 45, 60, 75, 90, 105] };
export const R0 = 305, KI = 62;

/** Dòng điện thành khoảng cách tới tâm. Tới 1,5 A thì đều. Trên đó thì ép dần, để 3,2 A vẫn nằm trong hình. */
export const banKinh = (I: number): number => {
  const x = Math.max(0, I);
  return R0 + KI * (x <= 1.5 ? x : 1.5 + (1 - Math.exp(-(x - 1.5) / 1.1)) * 1.1);
};

export function taoVanh(): T.Mesh {
  const s = new T.Shape(), n = 150, d = (i: number) => VANH.G0 + ((VANH.G1 - VANH.G0) * i) / n;
  for (let i = 0; i <= n; i++) { const [x, y] = cucTo(d(i), VANH.ngoai); if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  for (let i = n; i >= 0; i--) s.lineTo(...cucTo(d(i), VANH.trong));
  s.closePath();
  for (const g of VANH.LO) { const p = new T.Path(); p.absarc(...cucTo(g, VANH.lo), 3.7, 0, Math.PI * 2, true); s.holes.push(p); }
  const h = new T.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 2, curveSegments: 20 });
  h.translate(0, 0, -1.7);
  const m = new T.Mesh(h);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Vạch chia trên vành: 15 độ dài, 5 độ vừa, 2,5 độ ngắn. */
export function taoVach(vl: T.Material): T.Mesh {
  const v: number[] = [], ix: number[] = [];
  for (let g = 0; g <= 105.01; g += 2.5) {
    const l = g % 15 === 0 ? 8 : g % 5 === 0 ? 5.5 : 3.2, w = g % 15 === 0 ? 0.75 : 0.42, [tx, ty] = [Math.cos(rad(g)), Math.sin(rad(g))], o = v.length / 3;
    for (const [r, s] of [[VANH.ngoai - 1, -1], [VANH.ngoai - 1, 1], [VANH.ngoai - 1 - l, -1], [VANH.ngoai - 1 - l, 1]]) { const [x, y] = cucTo(g, r); v.push(x + tx * w * s, y + ty * w * s, 2.6); }
    ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(v, 3)); h.setIndex(ix);
  return new T.Mesh(h, vl);
}

/** Ghim chốt M4: thân tròn, mũ có lỗ lục giác. Cắm vào lỗ trên vành để chặn góc. */
export function taoGhim(): T.Mesh {
  const mu = new T.Shape(); mu.absarc(0, 0, 5.1, 0, Math.PI * 2, false);
  const lg = new T.Path(); for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 3; if (i) lg.lineTo(Math.cos(a) * 2.4, Math.sin(a) * 2.4); else lg.moveTo(2.4, 0); } mu.holes.push(lg);
  const h = new T.ExtrudeGeometry(mu, { depth: 5.5, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 2, curveSegments: 28 });
  h.translate(0, 0, 3.6);
  const m = new T.Mesh(h);
  const day = new T.Mesh(new T.CylinderGeometry(3.5, 3.5, 17, 24).rotateX(Math.PI / 2).translate(0, 0, -3.5));
  m.add(day); m.castShadow = day.castShadow = true;
  return m;
}

// ===== DẢI VẼ SỐ LIỆU =====

/** Một dải phẳng, mỗi điểm có 2 mép. Đổi hình mỗi khung hình mà không tạo lại bộ nhớ. */
export class Dai {
  luoi: T.Mesh;
  private vt: Float32Array;
  constructor(private toiDa: number, vl: T.Material, z = 0) {
    this.vt = new Float32Array((toiDa + 1) * 6);
    const h = new T.BufferGeometry(), ix = new Uint32Array(toiDa * 6);
    for (let i = 0; i < toiDa; i++) ix.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2], i * 6);
    h.setAttribute('position', new T.BufferAttribute(this.vt, 3).setUsage(T.DynamicDrawUsage));
    h.setIndex(new T.BufferAttribute(ix, 1)); h.setDrawRange(0, 0);
    this.luoi = new T.Mesh(h, vl); this.luoi.position.z = z; this.luoi.frustumCulled = false;
  }
  private xong(n: number): void { const h = this.luoi.geometry; h.attributes.position.needsUpdate = true; h.setDrawRange(0, Math.max(0, n - 1) * 6); }

  /** Cho sẵn hai mép của từng điểm: x1, y1, x2, y2. */
  haiMep(p: number[]): void {
    const n = Math.min(this.toiDa + 1, p.length / 4);
    for (let i = 0; i < n; i++) { this.vt[6 * i] = p[4 * i]; this.vt[6 * i + 1] = p[4 * i + 1]; this.vt[6 * i + 3] = p[4 * i + 2]; this.vt[6 * i + 4] = p[4 * i + 3]; }
    this.xong(n);
  }

  /** Cho sẵn đường giữa (x, y, x, y...). Tự tính hai mép để nét dày đều, kể cả lúc nét dựng đứng. Gặp NaN thì ngắt nét. */
  net(p: number[], day: number): void {
    const m = p.length / 2, d = day / 2, v = this.vt;
    let nx = 0, ny = 1, k = 0, dut = true;
    const dat = (x: number, y: number, r: number) => { if (k > this.toiDa) return; const o = 6 * k++; v[o] = x + nx * r; v[o + 1] = y + ny * r; v[o + 3] = x - nx * r; v[o + 4] = y - ny * r; };
    for (let i = 0; i < m; i++) {
      const x = p[2 * i], y = p[2 * i + 1];
      if (Number.isNaN(x)) { if (!dut && i) dat(p[2 * i - 2], p[2 * i - 1], 0); dut = true; continue; }
      const a = i && !Number.isNaN(p[2 * i - 2]) ? i - 1 : i, b = i + 1 < m && !Number.isNaN(p[2 * i + 2]) ? i + 1 : i;
      const dx = p[2 * b] - p[2 * a], dy = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dy);
      if (l > 1e-4) { nx = -dy / l; ny = dx / l; }
      if (dut) { dat(x, y, 0); dut = false; }
      dat(x, y, d);
    }
    this.xong(k);
  }
}

/** Thêm một đoạn dải mới mà không nối với đoạn trước: chèn các điểm dẹt vào giữa. */
export function ngatDai(p: number[], x: number, y: number): void {
  const n = p.length;
  if (n) p.push(p[n - 4], p[n - 3], p[n - 4], p[n - 3], x, y, x, y);
}
