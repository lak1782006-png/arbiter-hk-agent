// DOI_HOC_MAY.TS - Học máy vẽ thành một quả đồi (màn AI).
//   chiều ngang: GSR đã tăng bao nhiêu %    chiều sâu: GSR nhấp nhô bao nhiêu %
//   chiều cao: máy tin có dấu hiệu khó chịu tới mức nào (0 đến 100 %)
// Mặt đồi vẽ đúng theo công thức trong hoc_may.ts. Viên bi thép là số đang đo. Lăn qua vạch đỏ là vượt mốc 60 %.

import * as T from 'three';
import { MOC, xacSuat } from '../luat/hoc_may.ts';
import type { SinhLy } from '../nguon/sinh_ly.ts';
import type { Nhan } from './canh.ts';
import { MAU } from './kieu_dung.ts';
import { LoXo, kep } from './loxo.ts';

const TANG = [-10, 20], DAO = [0, 30], RONG = 330, SAU = 250, CAO = 205, DAY = -125;      // mm
const X = (tang: number) => -RONG / 2 + ((kep(tang, ...TANG as [number, number]) - TANG[0]) / (TANG[1] - TANG[0])) * RONG;
const Z = (dao: number) => SAU / 2 - (kep(dao, ...DAO as [number, number]) / DAO[1]) * SAU;
const Y = (xs: number) => DAY + 14 + xs * CAO;                                              // 14: đế
const tangO = (u: number) => TANG[0] + u * (TANG[1] - TANG[0]), daoO = (v: number) => v * DAO[1];
const VET = 45, BI = 10.5;

export class DoiHocMay {
  nhom = new T.Group();
  phu = new T.Group();             // vạch và vệt: không đổ bóng lên phông
  private bi: T.Mesh;
  private vet: T.InstancedMesh;
  private cho = new LoXo([0, 0], 7);
  private nCu = -1; private cuoiCu: unknown = null;
  private m4 = new T.Matrix4(); private mau = new T.Color();

  constructor() {
    const khoi = new T.Mesh(matDoi(), new T.MeshStandardMaterial({ color: '#d6d8d5', roughness: 0.8 })); khoi.castShadow = khoi.receiveShadow = true;
    this.bi = new T.Mesh(new T.SphereGeometry(BI, 40, 28), new T.MeshStandardMaterial({ color: '#8e9599', roughness: 0.18, metalness: 1 })); this.bi.castShadow = true;
    const nen = (c: string) => new T.MeshBasicMaterial({ color: c, toneMapped: false });
    this.phu.add(new T.Mesh(duongMuc(MOC, 2), nen(MAU.bao)));
    for (const p of [0.1, 0.2, 0.3, 0.4, 0.5, 0.7, 0.8, 0.9]) this.phu.add(new T.Mesh(duongMuc(p, 0.45), nen('#7f8a90')));      // như đường đồng mức trên bản đồ, cách nhau 10 %
    this.vet = new T.InstancedMesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ toneMapped: false }), VET); this.vet.count = 0; this.vet.frustumCulled = false;
    this.phu.add(this.vet); this.nhom.add(khoi, this.bi, this.phu);
  }

  capNhat(dt: number, sl: SinhLy): void {
    const c = sl.cuoi, co = !!c && Number.isFinite(c.xs); this.bi.visible = co; this.vet.visible = co;
    if (!co) { this.nCu = -1; return; }
    this.cho.toi([c.tang, c.dao]); if (this.nCu < 0) this.cho.nhay([c.tang, c.dao]);
    this.cho.buoc(dt);
    const [a, b] = this.cho.x, x = X(a), z = Z(b), p = xacSuat(kep(a, TANG[0], TANG[1]), kep(b, 0, DAO[1]));
    // Bi lăn: quay theo quãng đường vừa đi
    const dx = x - this.bi.position.x, dz = z - this.bi.position.z; this.bi.rotateOnWorldAxis(TRUC_Z, -dx / BI); this.bi.rotateOnWorldAxis(TRUC_X, dz / BI);
    this.bi.position.set(x, Y(p) + BI, z);
    if (c === this.cuoiCu) return;
    this.cuoiCu = c; this.nCu = 1;
    // Vệt: những giây vừa qua, càng cũ càng nhỏ
    const ds = sl.giay.slice(-VET - 1, -1).filter((g) => Number.isFinite(g.xs)); this.vet.count = ds.length;
    ds.forEach((g, i) => { const k = 0.9 + 1.7 * ((i + VET - ds.length) / VET), ta = kep(g.tang, TANG[0], TANG[1]), da = kep(g.dao, 0, DAO[1]); this.m4.makeScale(k, k, k).setPosition(X(ta), Y(xacSuat(ta, da)) + 1.2, Z(da)); this.vet.setMatrixAt(i, this.m4); this.vet.setColorAt(i, this.mau.set(g.xs >= MOC ? MAU.bao : MAU.song)); });
    this.vet.instanceMatrix.needsUpdate = true; if (this.vet.instanceColor) this.vet.instanceColor.needsUpdate = true;
  }

  nhan(ra: Record<string, Nhan>, tram: number, sl: SinhLy): void {
    for (const t of TICK_TANG) ra['ht' + t] = { x: tram + X(t) + (t === TICK_TANG[0] ? 9 : 0), y: DAY - 9, z: SAU / 2 + 8 };
    for (const d of TICK_DAO) ra['hd' + d] = { x: tram - RONG / 2 - (d === TICK_DAO[0] ? 20 : 12), y: DAY - 4, z: Z(d) };
    ra.h_tang = { x: tram + 26, y: DAY - 32, z: SAU / 2 + 14 }; ra.h_dao = { x: tram - RONG / 2 - 66, y: DAY - 14, z: -10 };
    // Tên của vạch 60 %: đứng ở đầu vạch phía trước
    const [t0, d0] = dauVach(MOC); ra.h_moc = { x: tram + X(t0) + 52, y: Y(MOC) + 4, z: Z(d0) + 4 };
    const c = sl.cuoi; ra.h_bi = { x: tram + this.bi.position.x, y: this.bi.position.y + 30, z: this.bi.position.z, mo: c && Number.isFinite(c.xs) ? 1 : 0, chu: c && Number.isFinite(c.xs) ? `${Math.round(c.xs * 100)} %` : '' };
  }
}
export const TICK_TANG = [-10, 0, 10, 20], TICK_DAO = [0, 10, 20, 30];
const TRUC_X = new T.Vector3(1, 0, 0), TRUC_Z = new T.Vector3(0, 0, 1);

/** Cả khối: mặt đồi, bốn vách. Vách có đỉnh riêng để cạnh sắc. */
function matDoi(): T.BufferGeometry {
  const nx = 96, nz = 72, v: number[] = [], ix: number[] = [], cao = (i: number, j: number) => Y(xacSuat(tangO(i / nx), daoO(j / nz)));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) v.push(-RONG / 2 + (i / nx) * RONG, cao(i, j), SAU / 2 - (j / nz) * SAU);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; ix.push(a, b, c, b, c + 1, c); }
  const vach = (n: number, p: (k: number) => [number, number, number]) => { const o = v.length / 3; for (let k = 0; k <= n; k++) { const [x, y, z] = p(k); v.push(x, y, z, x, DAY, z); } for (let k = 0; k < n; k++) { const a = o + 2 * k; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
  const [x0, x1, z0, z1] = [-RONG / 2, RONG / 2, SAU / 2, -SAU / 2];
  vach(nx, (k) => [x0 + (k / nx) * RONG, cao(k, 0), z0]); vach(nz, (k) => [x1, cao(nx, k), z0 - (k / nz) * SAU]);
  vach(nx, (k) => [x1 - (k / nx) * RONG, cao(nx - k, nz), z1]); vach(nz, (k) => [x0, cao(0, nz - k), z1 + (k / nz) * SAU]);
  const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(v, 3)); h.setIndex(ix); h.computeVertexNormals(); return h;
}

/** Nơi vạch cùng mức p chạm mép trước hoặc mép phải của đồi. */
function dauVach(p: number): [number, number] { let t = TANG[1]; for (let x = TANG[0]; x <= TANG[1]; x += 0.05) if (xacSuat(x, 0) >= p) { t = x; break; } return [t, 0]; }
/** Đường nối mọi chỗ có cùng mức p. */
function duongMuc(p: number, r: number): T.TubeGeometry {
  const d: T.Vector3[] = [];
  for (let k = 0; k <= 60; k++) { const dao = (k / 60) * DAO[1]; let a = TANG[0] - 40, b = TANG[1] + 40; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (xacSuat(m, dao) < p) a = m; else b = m; } if (a >= TANG[0] && a <= TANG[1]) d.push(new T.Vector3(X(a), Y(p) + r * 0.35, Z(dao))); }
  return new T.TubeGeometry(new T.CatmullRomCurve3(d), 90, r, 8);
}
