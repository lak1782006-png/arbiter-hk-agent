// BAN_MACH.TS - Bàn mạch 3D của màn Wiring: ESP32 ở giữa, cảm biến bên trái, đường 12 V bên phải.
// Hình chỉ để xem dây nào cắm vào đâu, không đúng tỉ lệ thật. Bấm một món thì dây của món đó sáng lên.

import * as T from 'three';
import type { Kho } from '../nguon/kho.ts';
import type { Nhan } from './canh.ts';
import { LoXo, kep } from './loxo.ts';
import { CAC_MON, MAU_DAY, type LoaiDay, type MaMon } from './so_do_day.ts';

interface Khoi { x: number; y: number; w: number; h: number }
const CHO: Record<MaMon | 'esp', Khoi> = {
  tim: { x: -365, y: 178, w: 112, h: 64 }, gsr: { x: -365, y: 78, w: 112, h: 64 }, as: { x: -365, y: -22, w: 112, h: 64 }, emg: { x: -365, y: -122, w: 112, h: 64 },
  esp: { x: -70, y: 28, w: 130, h: 296 }, bts: { x: 200, y: 112, w: 130, h: 158 }, ina: { x: 152, y: -98, w: 92, h: 98 }, nguon: { x: 378, y: -205, w: 100, h: 62 },
};
/** Chân ESP32. T là hàng trái, P là hàng phải. */
const ESP: Record<string, [number, number]> = {};
['3V3', 'GND', '8', '9', '5', '5V', '1'].forEach((c, i) => { ESP['T' + c] = [-135, 142 - i * 34]; });
['3V3', 'GND', '8', '9', '42', '41', '40', '38'].forEach((c, i) => { ESP['P' + c] = [-5, 142 - i * 30]; });
const PHAI = new Set<MaMon>(['ina', 'bts']);

interface Day { mon: MaMon[]; vl: T.MeshStandardMaterial; mau: T.Color; mo: T.Color }
interface DauChan { mon: MaMon; chu: string; x: number; y: number; ben: 'trai' | 'phai' }

export class BanMach {
  nhom = new T.Group();
  dauChan: DauChan[] = [];
  private mon = new Map<MaMon, { nhom: T.Group; day: LoXo }>();
  private day: Day[] = [];
  private sang = new Map<MaMon, LoXo>();

  constructor() {
    const g = this.nhom, tam = khoi(920, 520, 8, '#e6e8e8', 0.62); tam.position.z = -12; g.add(tam);
    for (const m of CAC_MON) { this.sang.set(m.ma, new LoXo([0], 9)); const n = new T.Group(); n.position.set(CHO[m.ma].x, CHO[m.ma].y, 0); this.mon.set(m.ma, { nhom: n, day: new LoXo([0], 9, 0.8) }); g.add(n); }
    this.veEsp(); this.veMon();
    this.noiDay();
  }

  private veEsp(): void {
    const e = CHO.esp, n = new T.Group(); n.position.set(e.x, e.y, 0); this.nhom.add(n);
    dat(n, khoi(e.w, e.h, 7, '#1c2a33', 0.55), 0, 0, 0); dat(n, khoi(58, 74, 9, '#c6cbce', 0.28, 1), 0, 92, 7); dat(n, khoi(58, 20, 3, '#10181d', 0.6), 0, 134, 5);
    for (const x of [-22, 22]) dat(n, khoi(24, 16, 12, '#c6cbce', 0.3, 1), x, -142, 6);
    dat(n, khoi(20, 20, 4, '#0b0f12', 0.4), 0, 0, 5); for (const x of [-24, 24]) dat(n, khoi(12, 12, 7, '#d8dcde', 0.4), x, -119, 6);
    for (const c in ESP) { const [x, y] = ESP[c]; dat(n, khoi(16, 11, 12, '#0b0f12', 0.5), x - e.x + (x < e.x ? 8 : -8), y - e.y, 6); }
  }

  private veMon(): void {
    const M = (m: MaMon) => this.mon.get(m)!.nhom, pcb = (m: MaMon, mau: string) => { const c = CHO[m]; dat(M(m), khoi(c.w, c.h, 5, mau, 0.55), 0, 0, 0); };
    pcb('tim', '#20262b'); dat(M('tim'), khoi(34, 30, 9, '#0c0f11', 0.3), -14, 0, 6); dat(M('tim'), tru(4.5, 3, '#c4161c', 0.25), -20, 0, 11.5); dat(M('tim'), tru(4.5, 3, '#4b5358', 0.25), -7, 0, 11.5);
    pcb('gsr', '#1c5f94'); for (const y of [-14, 14]) dat(M('gsr'), tru(9, 8, '#c6cbce', 0.3, 1), -30, y, 5); dat(M('gsr'), khoi(18, 14, 5, '#0c0f11', 0.4), 6, 0, 5); dat(M('gsr'), khoi(13, 13, 9, '#2a6fd0', 0.4), 6, 21, 6);
    pcb('as', '#20262b'); dat(M('as'), khoi(16, 16, 4, '#0c0f11', 0.35), -14, 0, 4.5); dat(M('as'), tru(13, 7, '#c6cbce', 0.2, 1), -14, 0, 14);
    pcb('emg', '#20262b'); dat(M('emg'), khoi(26, 18, 5, '#0c0f11', 0.4), -8, 10, 5); dat(M('emg'), tru(7, 14, '#0c0f11', 0.4), -36, -12, 8); dat(M('emg'), tru(7, 14, '#0c0f11', 0.4), -14, -16, 8);
    pcb('ina', '#4b2f8a'); dat(M('ina'), khoi(20, 12, 5, '#d9dcdd', 0.5), 0, 14, 5); dat(M('ina'), khoi(13, 11, 4, '#0c0f11', 0.4), -4, -14, 5); dat(M('ina'), khoi(20, 58, 15, '#2f6fbf', 0.5), 33, 0, 8);
    pcb('bts', '#1c2a33'); dat(M('bts'), khoi(66, 112, 26, '#a9b0b4', 0.35, 0.9), -4, 0, 14); for (let i = 0; i < 6; i++) dat(M('bts'), khoi(5, 112, 14, '#c6cbce', 0.35, 0.9), -30 + i * 10.6, 0, 33); dat(M('bts'), khoi(20, 134, 18, '#2c8a4c', 0.5), 53, 0, 10);
    // Đường 12 V: adapter, cầu chì, nút dừng, xi lanh
    const n = M('nguon'); dat(n, khoi(100, 62, 34, '#22272a', 0.5), 0, 0, 14); dat(n, khoi(52, 26, 1, '#e8eaea', 0.7), 4, 0, 31.6);
    dat(n, khoi(74, 26, 15, '#eceeee', 0.35), 0, 82, 8); dat(n, tru(6.5, 46, '#c6cbce', 0.15, 0.7, 'x'), 0, 82, 17);
    dat(n, khoi(64, 58, 20, '#dfe2e2', 0.5), 0, 162, 8); dat(n, tru(24, 13, '#c4161c', 0.32), 0, 162, 26); dat(n, tru(15, 12, '#8d969a', 0.4), 0, 162, 18);
    const x = new T.Group(); x.position.set(372, 150, 6); this.nhom.add(x);
    dat(x, khoi(26, 52, 30, '#6d7478', 0.34, 0.6), -36, 0, 12); dat(x, tru(12, 96, '#c3c8cb', 0.36, 0.9, 'x'), 22, 12, 14); dat(x, tru(13, 52, '#6d7478', 0.34, 0.6, 'x'), 2, -14, 14); dat(x, tru(5, 26, '#d5d9db', 0.15, 1, 'x'), 78, 12, 14);
  }

  /** Chân thứ i của một món, ở cạnh hướng về phía ESP32. */
  private chanMon(m: MaMon, i: number, n: number): [number, number] { const c = CHO[m], b = m === 'bts' ? 22 : m === 'ina' ? 21 : 14.5; return [c.x + (PHAI.has(m) ? -c.w / 2 : c.w / 2), c.y + ((n - 1) / 2 - i) * b]; }

  private noiDay(): void {
    let lanT = 0, lanP = 0;
    for (const m of CAC_MON) {
      const co = m.chan.filter((c) => c.den);
      co.forEach((c, i) => {
        const [x1, y1] = this.chanMon(m.ma, i, co.length), [x2, y2] = ESP[c.den!], phai = PHAI.has(m.ma), lan = phai ? 90 - lanP++ * 9.2 : -297 + lanT++ * 10.6;
        this.them([m.ma], c.loai, 1.9, vuong([[x1, y1], [lan, y1], [lan, y2], [x2, y2]], 7, 13));
        dat(this.mon.get(m.ma)!.nhom, khoi(12, 9, 9, '#0b0f12', 0.5), x1 - CHO[m.ma].x + (phai ? 6 : -6), y1 - CHO[m.ma].y, 5);
        this.dauChan.push({ mon: m.ma, chu: c.chan.split(' ')[0], x: x1, y: y1, ben: phai ? 'phai' : 'trai' });
      });
    }
    // Đường điện lớn. Toạ độ: đầu ra của từng món
    const [ip, im] = [[198, -118], [198, -78]], [mp, mm, bp, bm] = [[266, 166], [266, 134], [266, 90], [266, 58]], nap: [MaMon[], LoaiDay, [number, number][]][] = [
      [['nguon'], '12v', [[378, -174], [378, -137]]], [['nguon'], '12v', [[378, -109], [378, -72]]],
      [['nguon', 'ina'], '12v', [[346, -43], [318, -43], [318, -118], ip as [number, number]]], [['ina', 'bts'], '12v', [im as [number, number], [284, -78], [284, 90], bp as [number, number]]],
      [['nguon', 'bts'], 'am', [[328, -205], [301, -205], [301, 58], bm as [number, number]]], [['bts'], '12v', [mp as [number, number], [324, 166]]], [['bts'], 'am', [mm as [number, number], [324, 134]]],
    ];
    for (const [mon, loai, d] of nap) this.them(mon, loai, 3.3, vuong(d, 10, 21));
    for (const [chu, p, mon] of [['VIN+', ip, 'ina'], ['VIN−', im, 'ina'], ['M+', mp, 'bts'], ['M−', mm, 'bts'], ['B+', bp, 'bts'], ['B−', bm, 'bts']] as [string, number[], MaMon][]) this.dauChan.push({ mon, chu, x: p[0], y: p[1], ben: 'trai' });
  }

  private them(mon: MaMon[], loai: LoaiDay, r: number, d: T.Vector3[]): void {
    const mau = new T.Color(MAU_DAY[loai]), vl = new T.MeshStandardMaterial({ color: mau, roughness: 0.5 }), day = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(d, false, 'centripetal'), d.length * 4, r, 9), vl);
    day.castShadow = day.receiveShadow = true; this.nhom.add(day); this.day.push({ mon, vl, mau, mo: mau.clone().lerp(new T.Color('#c3c9cc'), 0.8) });
  }

  capNhat(dt: number, k: Kho): void {
    const chon = k.day as MaMon;
    this.sang.forEach((s, m) => { s.toi([m === chon ? 1 : 0]); s.buoc(dt); this.mon.get(m)!.nhom.position.z = kep(s.x[0]) * 7; });
    for (const d of this.day) d.vl.color.copy(d.mo).lerp(d.mau, kep(Math.max(...d.mon.map((m) => this.sang.get(m)!.x[0]))));
  }

  nhan(ra: Record<string, Nhan>, tram: number, k: Kho): void {
    for (const m of CAC_MON) { const c = CHO[m.ma]; ra['m_' + m.ma] = { x: tram + c.x, y: c.y + (m.ma === 'nguon' ? -c.h / 2 - 15 : c.h / 2 + 15), z: 12 }; }
    ra.m_esp = { x: tram + CHO.esp.x, y: CHO.esp.y + CHO.esp.h / 2 + 15, z: 12 }; ra.m_xi = { x: tram + 378, y: 196, z: 20 }; ra.m_chi = { x: tram + 378, y: -91, z: 24 }; ra.m_dung = { x: tram + 378, y: 0, z: 14 };
    this.dauChan.forEach((d, i) => { ra['c' + i] = { x: tram + d.x + (d.ben === 'phai' ? 16 : -16), y: d.y, z: 24, mo: d.mon === k.day ? 1 : 0 }; });
    const dung = new Set(CAC_MON.find((m) => m.ma === k.day)?.chan.map((c) => c.den));
    for (const c in ESP) ra['e' + c] = { x: tram + ESP[c][0] + (c[0] === 'T' ? 26 : -26), y: ESP[c][1], z: 14, mo: dung.has(c) ? 1 : 0.42 };
  }
}
export const CHAN_ESP = Object.keys(ESP);

function khoi(w: number, h: number, d: number, mau: string, nham: number, kim = 0): T.Mesh { return bong(new T.BoxGeometry(w, h, d), mau, nham, kim); }
function tru(r: number, dai: number, mau: string, nham: number, kim = 0, huong: 'x' | 'z' = 'z'): T.Mesh { const h = new T.CylinderGeometry(r, r, dai, 36); return bong(huong === 'x' ? h.rotateZ(Math.PI / 2) : h.rotateX(Math.PI / 2), mau, nham, kim); }
function bong(h: T.BufferGeometry, mau: string, roughness: number, metalness: number): T.Mesh { const m = new T.Mesh(h, new T.MeshStandardMaterial({ color: mau, roughness, metalness })); m.castShadow = m.receiveShadow = true; return m; }
function dat(n: T.Object3D, m: T.Mesh, x: number, y: number, z: number): void { m.position.set(x, y, z); n.add(m); }

/** Dây đi vuông góc, góc bo tròn. Đoạn ngang nằm thấp (z0), đoạn dọc nằm cao (z1), nên hai dây bắt chéo không cắt vào nhau. */
function vuong(d: [number, number][], z0: number, z1: number): T.Vector3[] {
  const r = 7, ra: T.Vector3[] = [], cao = (a: [number, number], b: [number, number]) => (Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? z0 : z1);
  if (d.length === 2) { const z = cao(d[0], d[1]); return [0, 0.33, 0.67, 1].map((k) => new T.Vector3(d[0][0] + (d[1][0] - d[0][0]) * k, d[0][1] + (d[1][1] - d[0][1]) * k, z)); }
  ra.push(new T.Vector3(...d[0], cao(d[0], d[1])));
  for (let i = 1; i < d.length - 1; i++) {
    const [a, b, c] = [d[i - 1], d[i], d[i + 1]], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, l1 / 2, l2 / 2);
    const p = [b[0] - ((b[0] - a[0]) / (l1 || 1)) * q, b[1] - ((b[1] - a[1]) / (l1 || 1)) * q], s = [b[0] + ((c[0] - b[0]) / (l2 || 1)) * q, b[1] + ((c[1] - b[1]) / (l2 || 1)) * q], za = cao(a, b), zb = cao(b, c);
    for (const k of [0, 0.33, 0.67, 1]) { const u = 1 - k; ra.push(new T.Vector3(u * u * p[0] + 2 * u * k * b[0] + k * k * s[0], u * u * p[1] + 2 * u * k * b[1] + k * k * s[1], za + (zb - za) * k)); }
  }
  ra.push(new T.Vector3(...d[d.length - 1], cao(d[d.length - 2], d[d.length - 1])));
  return ra.filter((p, i) => !i || p.distanceTo(ra[i - 1]) > 0.05);
}
