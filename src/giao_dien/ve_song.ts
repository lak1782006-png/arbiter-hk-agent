// VE_SONG.TS - Vẽ các đường sóng 2D (canvas). Mỗi khung hình vẽ lại, lấy thẳng số trong kho, không làm mượt.
//   emg, gsr, goc, dong : 30 giây gần nhất, 100 số mỗi giây
//   g20                 : 20 số GSR mà học máy đang nhìn
//   xs                  : kết quả học máy từng giây, nhiều nhất 240 giây
//   p_emg, p_gsr...     : cả phiên đã lưu (màn Replay)

import { MAU } from '../canh/kieu_dung.ts';
import { MOC } from '../luat/hoc_may.ts';
import { so } from '../luat/giai_thich.ts';
import type { Kho } from '../nguon/kho.ts';
import { DAI, type Kenh } from '../nguon/sinh_ly.ts';
import { getLang } from '../agent/langStore.ts';

export interface Tam { el: HTMLCanvasElement; loai: string; w: number; h: number; lo: number; hi: number }
const CUA_SO = 30000;            // ms
const PHONG = '"Be Vietnam Pro", "Segoe UI", sans-serif';

/** nhỏ nhất, lớn nhất, khoảng hẹp nhất được phép vẽ. Khoảng hẹp nhất để lúc đứng yên thì nhiễu nhỏ không bị phóng to thành sóng lớn. */
const TAM_DO: Record<string, { day?: number; dinh?: number; hep: number; le: number }> = {
  emg: { day: 0, hep: 24, le: 0 }, gsr: { hep: 1.2, le: 2 }, goc: { day: 0, dinh: 120, hep: 120, le: 0 }, dong: { day: 0, hep: 1.2, le: 1 },
  p_emg: { day: 0, hep: 24, le: 0 }, p_gsr: { hep: 60, le: 0 }, p_nhip: { hep: 30, le: 0 }, p_goc: { day: 0, dinh: 120, hep: 120, le: 0 }, p_diem: { day: 0, dinh: 9, hep: 9, le: 0 },
};

export function doTam(t: Tam): void { t.w = t.el.clientWidth; t.h = t.el.clientHeight; }

export function veSong(t: Tam, k: Kho, u: number): void {
  if (t.w < 4 || t.h < 4) return;
  const ti = Math.min(devicePixelRatio, 2), W = Math.round(t.w * ti), H = Math.round(t.h * ti); if (t.el.width !== W || t.el.height !== H) { t.el.width = W; t.el.height = H; }
  const c = t.el.getContext('2d')!; c.setTransform(ti, 0, 0, ti, 0, 0); c.clearRect(0, 0, t.w, t.h); c.lineJoin = 'round'; c.lineCap = 'round'; c.font = `500 ${u * 0.95}px ${PHONG}`;
  if (t.loai === 'g20') veG20(t, c, k, u); else if (t.loai === 'xs') veXs(t, c, k, u); else if (t.loai.startsWith('p_')) vePhien(t, c, k, u); else veSong30(t, c, k, u);
}

function thuoc(t: Tam, a: number, b: number): void {
  const d = TAM_DO[t.loai]; if (!Number.isFinite(a)) { a = d.day ?? 0; b = a + d.hep; }
  if (b - a < d.hep) { const g = (a + b) / 2; a = g - d.hep / 2; b = g + d.hep / 2; } else { const l = (b - a) * 0.08; a -= l; b += l; }
  if (d.day !== undefined) { b = Math.max(b, d.day + d.hep); a = d.day; } if (d.dinh !== undefined) b = d.dinh;
  const m = Number.isFinite(t.lo) ? 0.14 : 1; t.lo = Number.isFinite(t.lo) ? t.lo + (a - t.lo) * m : a; t.hi = Number.isFinite(t.hi) ? t.hi + (b - t.hi) * m : b;
}

function veSong30(t: Tam, c: CanvasRenderingContext2D, k: Kho, u: number): void {
  const v = k.sl.vong, x = v.kenh[t.loai as Kenh], moi = v.moi, le = u * 0.4, r = t.w - u * 3.4, cao = t.h - le * 2;
  let a = Infinity, b = -Infinity; if (Number.isFinite(moi)) for (let i = 0; i < DAI; i++) { const y = x[i]; if (y === y && moi - v.t[i] <= CUA_SO) { if (y < a) a = y; if (y > b) b = y; } }
  thuoc(t, a, b); const Y = (y: number) => le + (1 - (y - t.lo) / (t.hi - t.lo)) * cao, cu = k.soHetHan;
  c.strokeStyle = MAU.song + '24'; c.lineWidth = 1; c.beginPath(); for (let s = 0; s <= 30; s += 5) { const q = r - (s / 30) * r; c.moveTo(q + 0.5, 0); c.lineTo(q + 0.5, t.h); } c.stroke();
  c.fillStyle = MAU.mo; c.textAlign = 'left'; c.textBaseline = 'middle'; const le_ = TAM_DO[t.loai].le; c.fillText(so(t.hi, le_), r + u * 0.6, Math.max(u * 0.6, le)); c.fillText(so(t.lo, le_), r + u * 0.6, t.h - Math.max(u * 0.6, le));
  if (!Number.isFinite(moi)) return;
  // Mỗi cột điểm ảnh vẽ một vạch từ số nhỏ nhất tới số lớn nhất, nên không mất đỉnh nào
  c.strokeStyle = MAU.song + (cu ? '40' : ''); c.lineWidth = Math.max(1.4, u * 0.13); c.beginPath();
  let cot = -1, mn = 0, mx = 0, dau = 0, cuoi = 0, tCu = -1e9, mo = false; const dat = () => { if (cot < 0) return; if (!mo) { c.moveTo(cot, Y(dau)); mo = true; } else c.lineTo(cot, Y(dau)); if (mx > mn) { c.lineTo(cot, Y(mn)); c.lineTo(cot, Y(mx)); } c.lineTo(cot, Y(cuoi)); };
  for (let n = 0; n < DAI; n++) {
    const i = (v.dau + n) % DAI, y = x[i], q = v.t[i]; if (q !== q || moi - q > CUA_SO) continue;
    if (y !== y || q - tCu > 250) { dat(); cot = -1; mo = false; if (y !== y) { tCu = q; continue; } }
    tCu = q; const p = Math.round(r - ((moi - q) / CUA_SO) * r); if (p !== cot) { dat(); cot = p; mn = mx = dau = y; } if (y < mn) mn = y; if (y > mx) mx = y; cuoi = y;
  }
  dat(); c.stroke();
}

function veG20(t: Tam, c: CanvasRenderingContext2D, k: Kho, u: number): void {
  const g = k.sl.g20, n = g.length, l = u * 0.8, r = t.w - u * 0.8, X = (i: number) => l + (i / 19) * (r - l), tren = u * 2.1, day = t.h - u * 1.9;
  c.fillStyle = MAU.song + '10'; c.fillRect(X(-0.45), tren - u * 0.5, X(9.45) - X(-0.45), day - tren + u); c.fillRect(X(14.55), tren - u * 0.5, X(19.45) - X(14.55), day - tren + u);
  const lang = getLang();
  const lFirst = lang === 'en' ? 'first 10 s' : lang === 'zh' ? '前 10 秒' : '10 giây đầu';
  const lLast = lang === 'en' ? 'last 5 s' : lang === 'zh' ? '後 5 秒' : '5 giây cuối';
  const lAvg = lang === 'en' ? 'avg' : lang === 'zh' ? '平均' : 'trung bình';
  c.fillStyle = MAU.mo; c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.fillText(lFirst, X(4.5), t.h - u * 0.25); c.fillText(lLast, X(17), t.h - u * 0.25);
  if (!n) return;
  let a = Math.min(...g), b = Math.max(...g); const hep = Math.max(b - a, a * 0.05); const m = (a + b) / 2; a = m - hep * 0.62; b = m + hep * 0.62; const Y = (y: number) => tren + (1 - (y - a) / (b - a)) * (day - tren);
  const tb = (i: number, j: number) => g.slice(i, j).reduce((s, x) => s + x, 0) / (j - i);
  c.strokeStyle = MAU.song + '66'; c.lineWidth = u * 0.12; c.beginPath(); g.forEach((y, i) => (i ? c.lineTo(X(i), Y(y)) : c.moveTo(X(i), Y(y)))); c.stroke();
  c.fillStyle = MAU.song; g.forEach((y, i) => { c.beginPath(); c.arc(X(i), Y(y), u * 0.27, 0, 7); c.fill(); });
  if (n < 20) return;
  const cao = k.sl.cuoi && k.sl.cuoi.xs >= MOC, vach = (i: number, j: number, y: number, chu: string) => { c.lineWidth = u * 0.3; c.beginPath(); c.moveTo(X(i - 0.3), Y(y)); c.lineTo(X(j + 0.3), Y(y)); c.stroke(); c.textAlign = 'center'; c.font = `600 ${u * 1.1}px ${PHONG}`; c.fillText(chu, X((i + j) / 2), u * 1.2); };
  c.strokeStyle = MAU.song; c.fillStyle = MAU.song; vach(0, 9, tb(0, 10), `${lAvg} ${so(tb(0, 10), 2)}`);
  c.strokeStyle = c.fillStyle = cao ? MAU.bao : MAU.song; vach(15, 19, tb(15, 20), so(tb(15, 20), 2));
}

function veXs(t: Tam, c: CanvasRenderingContext2D, k: Kho, u: number): void {
  const phat = k.sl.phat.dang && k.sl.bo && k.nguon !== 'truc_tiep' ? k.sl.bo : null, ds = phat ? phat.ket : k.sl.giay, n = phat ? phat.ket.length : 240, toi = phat ? k.sl.phat.i : ds.length, tren = u * 1.7, day = t.h - u * 1.9, r = t.w - u * 4.6, X = (i: number) => (i / (n - 1)) * r, Y = (p: number) => tren + (1 - p) * (day - tren);
  // Điểm người đó tự chấm lúc bị làm nóng (chỉ có khi phát lại)
  if (ds.some((g) => g.diem >= 0)) { c.fillStyle = MAU.song + '30'; c.beginPath(); c.moveTo(0, day); ds.forEach((g, i) => c.lineTo(X(i), Y(Math.max(0, g.diem) / 10))); c.lineTo(X(ds.length - 1), day); c.fill(); }
  c.strokeStyle = MAU.song + '40'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, day + 0.5); c.lineTo(r, day + 0.5); c.stroke();
  c.strokeStyle = MAU.bao; c.setLineDash([u * 0.5, u * 0.4]); c.lineWidth = u * 0.1; c.beginPath(); c.moveTo(0, Y(MOC)); c.lineTo(r, Y(MOC)); c.stroke(); c.setLineDash([]);
  c.fillStyle = MAU.bao; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('60 %', r + u * 0.6, Y(MOC)); c.fillStyle = MAU.mo; c.fillText('100 %', r + u * 0.6, Y(1)); c.fillText('0 %', r + u * 0.6, Y(0));
  const lang = getLang();
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  for (let i = 0; i <= n; i += 60) {
    c.textAlign = i === 0 ? 'left' : i >= n ? 'right' : 'center';
    const lbl = phat
      ? (lang === 'en' ? `${i} s` : lang === 'zh' ? `${i} 秒` : `${i} giây`)
      : i === 0
        ? (lang === 'en' ? '4 min ago' : lang === 'zh' ? '4 分鐘前' : '4 phút trước')
        : i >= n
          ? (lang === 'en' ? 'now' : lang === 'zh' ? '現在' : 'bây giờ')
          : (lang === 'en' ? `${4 - i / 60} min` : lang === 'zh' ? `${4 - i / 60} 分鐘` : `${4 - i / 60} phút`);
    c.fillText(lbl, X(Math.min(i, n - 1)), t.h - u * 0.25);
  }
  const lech = phat ? 0 : n - ds.length;       // số đo trực tiếp thì dồn về bên phải: mép phải là bây giờ
  const ve = (tu: number, den: number, mo: boolean) => { for (let i = Math.max(1, tu); i < den; i++) { const a = ds[i - 1], b = ds[i]; if (!Number.isFinite(a.xs) || !Number.isFinite(b.xs)) continue; c.strokeStyle = (b.kho_chiu ? MAU.bao : MAU.song) + (mo ? '38' : ''); c.lineWidth = u * (b.kho_chiu ? 0.32 : 0.2); c.beginPath(); c.moveTo(X(i - 1 + lech), Y(a.xs)); c.lineTo(X(i + lech), Y(b.xs)); c.stroke(); } };
  ve(0, toi, false); if (phat) { ve(toi, n, true); c.strokeStyle = MAU.song; c.lineWidth = u * 0.14; c.beginPath(); c.moveTo(X(toi - 1), tren - u * 0.4); c.lineTo(X(toi - 1), day); c.stroke(); }
}

function vePhien(t: Tam, c: CanvasRenderingContext2D, k: Kho, u: number): void {
  const p = k.phien_cu; if (!p) return;
  const x = p[t.loai.slice(2) as 'emg'].map((y) => (t.loai === 'p_nhip' && y < 0 ? NaN : y)), n = x.length, r = t.w - u * 3.4, le = u * 0.4, cao = t.h - le * 2, X = (i: number) => (i / Math.max(1, n - 1)) * r;
  let a = Infinity, b = -Infinity; for (const y of x) if (y === y) { a = Math.min(a, y); b = Math.max(b, y); } t.lo = t.hi = NaN; thuoc(t, a, b);
  const Y = (y: number) => le + (1 - (y - t.lo) / (t.hi - t.lo)) * cao;
  for (const q of p.pha) { if (/^P[46]/.test(q.ma)) { c.fillStyle = MAU.bao + '1c'; c.fillRect(X(q.tu), 0, X(q.den) - X(q.tu), t.h); } c.fillStyle = MAU.song + '30'; c.fillRect(X(q.tu), 0, 1, t.h); }
  c.fillStyle = MAU.mo; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(so(t.hi, 0), r + u * 0.6, u * 0.6); c.fillText(so(t.lo, 0), r + u * 0.6, t.h - u * 0.6);
  c.strokeStyle = MAU.song; c.lineWidth = Math.max(1.4, u * 0.14); c.beginPath(); let mo = false; x.forEach((y, i) => { if (y !== y) { mo = false; return; } if (mo) c.lineTo(X(i), Y(y)); else c.moveTo(X(i), Y(y)); mo = true; }); c.stroke();
  c.fillStyle = MAU.song; c.fillRect(X(k.gio_phien) - u * 0.07, 0, u * 0.14, t.h);
}
