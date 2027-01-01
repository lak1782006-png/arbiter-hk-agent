// LOXO.TS - Chuyển động kiểu lò xo. Đổi đích lúc nào cũng được: vận tốc nối tiếp nên không giật.
// Chỉ dùng cho hình ảnh (máy quay, chữ, ghim). Số đo không bao giờ đi qua đây.

export const itChuyenDong = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Một nhóm số cùng chạy về đích. nhanh: càng lớn càng nhanh. can: 1 là vừa khít, nhỏ hơn 1 thì nảy nhẹ. */
export class LoXo {
  v: number[];
  dich: number[];
  constructor(public x: number[], public nhanh = 6, public can = 1) { this.v = x.map(() => 0); this.dich = [...x]; }

  toi(dich: number[]): void { this.dich = dich; }
  nhay(x: number[]): void { this.x = [...x]; this.dich = [...x]; this.v = x.map(() => 0); }

  buoc(dt: number): void {
    if (itChuyenDong()) { this.nhay(this.dich); return; }
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, w = this.nhanh;
    for (let k = 0; k < n; k++) for (let i = 0; i < this.x.length; i++) {
      this.v[i] += (w * w * (this.dich[i] - this.x[i]) - 2 * this.can * w * this.v[i]) * h;
      this.x[i] += this.v[i] * h;
    }
  }
  get yen(): boolean { return this.x.every((x, i) => Math.abs(x - this.dich[i]) < 1e-3 && Math.abs(this.v[i]) < 1e-3); }
}

export const kep = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const tron = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Chậm dần về cuối. */
export const chamDan = (x: number): number => 1 - (1 - kep(x)) ** 4;
/** Chậm ở hai đầu. */
export const haiDau = (x: number): number => { const k = kep(x); return k * k * k * (k * (6 * k - 15) + 10); };
