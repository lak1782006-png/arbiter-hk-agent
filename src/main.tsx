// MAIN.TSX - Chỗ bắt đầu: dựng cảnh 3D một lần, rồi đặt lớp chữ lên trên.
import { Fragment, StrictMode, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css'; import '@fontsource/be-vietnam-pro/500.css'; import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/saira-semi-condensed/400.css'; import '@fontsource/saira-semi-condensed/500.css'; import '@fontsource/saira-semi-condensed/600.css';
import '@fontsource/barlow-condensed/400.css'; import '@fontsource/barlow-condensed/500.css'; import '@fontsource/barlow-condensed/600.css';
import './giao_dien/chung.css'; import './giao_dien/kieu1.css'; import './giao_dien/kieu2.css'; import './giao_dien/kieu3.css';
import { Canh } from './canh/canh.ts';
import { CauVeThu, LopChu } from './giao_dien/LopChu.tsx';
import { NoiChu } from './giao_dien/noi_chu.ts';
import { CAC_MAN, dungKho, kho, type Kieu } from './nguon/kho.ts';
import { AgentCopilotDrawer } from './agent/AgentCopilotDrawer.tsx';

const canvas = document.createElement('canvas'); canvas.id = 'canh'; document.body.prepend(canvas);
const canh = new Canh(canvas, kho), noi = new NoiChu(canh, kho);

// Nạp sẵn phông của cả 3 kiểu, đổi kiểu khỏi chờ
const phong = Promise.all(['Be Vietnam Pro', 'Saira Semi Condensed', 'Barlow Condensed'].flatMap((f) => [400, 500, 600].map((w) => document.fonts.load(`${w} 40px "${f}"`, 'Ưỡn khuỷu, ngẫm nghĩ, quấy rỗi, Ẵm 0123')))).catch(() => { /* thiếu phông thì dùng phông của máy */ });
/**
 * Lần đầu vẽ một kiểu chữ hay một hiệu ứng, card đồ họa phải dịch chương trình vẽ, mỗi lần khựng hơn 100 ms.
 * Nên lúc đang tải thì vẽ thử chữ của cả 3 kiểu, mờ 1 % nên mắt không thấy. Chờ tới khi các khung hình đều trở lại (nhiều nhất 1,5 giây) rồi mới cho khung ráp.
 */
const veThuXong = (): Promise<void> => new Promise((xong) => {
  const dau = performance.now(); let cu = dau, deu = 0;
  const xem = (t: number): void => { deu = t - cu < 34 ? deu + 1 : 0; cu = t; if (deu >= 6 || t - dau > 1500) xong(); else requestAnimationFrame(xem); };
  requestAnimationFrame(xem); setTimeout(xong, 2500);          // tab đang ẩn thì không có khung hình nào, vẫn phải chạy tiếp
});
const sanSang = Promise.all([canh.tai(), phong]).then(veThuXong);

function UngDung() {
  const k = dungKho(), [, ve] = useReducer((x: number) => x + 1, 0), manCu = useRef(k.man), [xepSan, datXepSan] = useState(true);
  useLayoutEffect(() => { void sanSang.then(() => { datXepSan(false); canh.batDau(); document.documentElement.classList.add('san'); }); }, []);
  useLayoutEffect(() => { canh.khiDoiLop = () => flushSync(ve); }, []);      // thêm bớt lớp chữ ngay trong khung hình này
  useLayoutEffect(() => { if (manCu.current !== k.man) { manCu.current = k.man; noi.sauDoi(); } }, [k.man]);
  useLayoutEffect(() => { noi.doLai(); });
  const doiMan = (f: () => void) => { noi.nhoCho(); f(); };
  return <>{canh.lop.map((l) => <div className="vo-lop" key={l.id} ref={(e) => noi.dangKy(l.id, l.kieu, e)}><LopChu kieu={l.kieu} doiMan={doiMan} /></div>)}
    {xepSan && <div className="xep-san" aria-hidden>{([1, 2, 3] as Kieu[]).map((x) => <Fragment key={x}>{x !== k.kieu && <LopChu kieu={x} doiMan={doiMan} />}<LopChu kieu={x} doiMan={doiMan} veThu="setup" /><CauVeThu kieu={x} /></Fragment>)}</div>}
    <AgentCopilotDrawer /></>;
}

// Phím tắt: 1 2 3 đổi kiểu, F1 tới F4 đổi màn, phím cách để dừng hoặc chạy, mũi tên để tua (Replay) hoặc giữ để chạy khung (Live trực tiếp)
addEventListener('keydown', (e) => {
  canh.boQuaRap();
  const target = e.target as HTMLElement | null;
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || target?.closest?.('input, textarea, select, [contenteditable="true"], .ag-drawer')) return;
  if ('123'.includes(e.key)) kho.doiKieu(Number(e.key) as Kieu);
  const f = ['F1', 'F2', 'F3', 'F4', 'F5'].indexOf(e.key);
  if (f >= 0) { e.preventDefault(); noi.nhoCho(); kho.doiMan(CAC_MAN[f]); }
  if (e.key === ' ' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); if (kho.nguon !== 'truc_tiep' || kho.man === 'replay') kho.batTat(); }
  if (kho.nguon === 'truc_tiep' && (kho.man === 'live' || (kho.man === 'baseline' && kho.dang_ghi_mau)) && kho.cap === 'da noi' && kho.cam_bien.xi_lanh !== 'khoa') { if (e.key === 'ArrowUp') kho.nut.giu('g'); if (e.key === 'ArrowDown') kho.nut.giu('u'); }
});
addEventListener('keyup', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') kho.nut.nha(); });
addEventListener('pointerdown', () => canh.boQuaRap());

// Lượt đo từ mạch chỉ nằm trong trang này. Lỡ bấm F5 hay đóng tab thì trình duyệt hỏi lại trước
addEventListener('beforeunload', (e) => { if (kho.tho_da_ghi.size) e.preventDefault(); });

// Đang mở app thì màn hình không tự tắt, để lúc trình bày khỏi bị tối giữa chừng. Đổi tab thì trình duyệt tự nhả, quay lại thì xin lại
const giuSang = (): void => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => { /* máy không cho thì thôi */ }); };
giuSang(); document.addEventListener('visibilitychange', giuSang);
createRoot(document.getElementById('goc')!).render(<StrictMode><UngDung /></StrictMode>);
// Cửa để bài kiểm tự động đọc trạng thái. App không dùng tới.
(window as unknown as { __nb: unknown }).__nb = { kho, canh, noi };
