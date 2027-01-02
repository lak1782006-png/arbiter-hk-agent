// TIENG.TS - Tiếng bíp của màn Record: 3 giây cuối mỗi pha bíp nhỏ, sang pha mới bíp cao, lúc hồi phục thì cứ 15 giây nhắc hỏi điểm.
import type { GhiMau } from '../nguon/ghi_mau.ts';

let ac: AudioContext | null = null;
/** Trình duyệt chỉ cho kêu sau khi người dùng bấm chuột, nên gọi hàm này trong lúc bấm nút Bắt đầu. */
export function moTieng(): void { try { ac ??= new AudioContext(); void ac.resume(); } catch { /* máy không có loa */ } }
function bip(hz: number, giay: number): void {
  if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + giay); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + giay + 0.02);
}
/** Ghi xong một mức ở màn Setup. */
export const bipXong = (): void => { bip(880, 0.14); setTimeout(() => bip(1320, 0.3), 150); };
let buocCu = -1, conCu = -1, nhacCu = 0;
export function xemTieng(g: GhiMau): void {
  if (g.tt !== 'chay') { if (g.tt === 'xong' && buocCu >= 0) bip(1320, 0.6); buocCu = conCu = -1; return; }
  if (g.buoc !== buocCu) { if (buocCu >= 0) bip(1180, 0.35); buocCu = g.buoc; nhacCu = 0; }
  const con = Math.ceil(g.con); if (con !== conCu) { conCu = con; if (con >= 1 && con <= 3) bip(660, 0.12); }
  const nhac = g.pha.loai === 'hoi_phuc' ? Math.floor(g.daQua / 15) : 0; if (nhac > nhacCu) { nhacCu = nhac; bip(880, 0.2); }
}
