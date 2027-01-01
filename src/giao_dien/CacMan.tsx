// CACMAN.TSX - Phần riêng của 3 màn Replay, Baseline, Setup. Bố cục của từng kiểu nằm trong CSS.
import { useRef, type CSSProperties, type PointerEvent as Bam, type ReactNode } from 'react';
import { BANG } from '../canh/kieu_dung.ts';
import { GONG_GAP, bonCauHoi, type Luot } from '../luat/co_che.ts';
import { TEN, so, type PhanTich } from '../luat/giai_thich.ts';
import { coWebSerial } from '../nguon/cap_usb.ts';
import { TEN_KIEU, type Kho, type Kieu } from '../nguon/kho.ts';

const u = (x: number) => `calc(var(--u)*${x})`;

/** Mạch báo xi lanh đang bị khóa trong chương trình. */
export const dangKhoa = (k: Kho): boolean => k.cap === 'da noi' && k.cam_bien.xi_lanh === 'khoa';
export const CHU_KHOA = 'Xi lanh đang khóa trong chương trình của mạch. Cách mở khóa: HUONG_DAN, mục 3.';

/** Hai nút GIỮ THÌ CHẠY, dùng ở màn Live và lúc ghi đường mẫu. Nhả ra, chuột ra ngoài, đổi cửa sổ: dừng (xem GiuDeChay). */
export function NutGiu({ k }: { k: Kho }): ReactNode {
  return <>{(['g', 'u'] as const).map((c) => <button key={c} className={'chay nut-giu' + (k.nut.dang === c ? ' dang' : '')} disabled={k.cap !== 'da noi' || dangKhoa(k)} onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture?.(e.pointerId); k.nut.giu(c); } }}>{c === 'g' ? 'Giữ để gập' : 'Giữ để duỗi'}</button>)}</>;
}

// ===== REPLAY =====

/** Chuỗi lý lẽ của máy, theo đúng thứ tự thời gian. luc: giây mà máy biết điều đó. */
function cacBuoc(p: PhanTich, het: number): { luc: number; cau: string; phu?: string; la?: boolean }[] {
  if (p.dau < 0) return [{ luc: 0, cau: 'Khung không nặng hơn bình thường' }, { luc: 0, cau: 'Cơ không gồng' }, { luc: het, cau: 'Không có dấu hiệu nào', phu: 'Luật: bình thường', la: false }];
  const t = (x: number) => so(x, 1) + ' giây', ra: ReturnType<typeof cacBuoc> = [];
  const nangTruoc = p.nang_luc !== null && (p.gong_luc === null || p.nang_luc <= p.gong_luc);
  if (p.da_lanh && p.nang_luc !== p.luc_dau && p.gong_luc !== p.luc_dau) ra.push({ luc: p.luc_dau, cau: 'Da nguội đi hơn 2 °C', phu: 'dấu hiệu đầu tiên, ở ' + t(p.luc_dau), la: true });
  else if (p.vuot_bien && !p.nang && !p.gong) ra.push({ luc: p.luc_dau, cau: 'Góc ra ngoài vùng thoải mái', phu: 'dấu hiệu đầu tiên, ở ' + t(p.luc_dau), la: true });
  else ra.push({ luc: p.luc_dau, cau: nangTruoc ? (p.dung_im ? 'Có điện mà khung đứng im' : 'Khung nặng hơn bình thường') : 'Cơ gồng', phu: `đến trước, ở ${t(p.luc_dau)}, góc ${so(p.goc, 0)}°`, la: true });
  if (p.nang && p.gong) { const sau = nangTruoc ? p.gong_luc! : p.nang_luc!; ra.push({ luc: sau, cau: nangTruoc ? 'Cơ gồng' : 'Khung nặng hơn bình thường', phu: `đến sau ${t(Math.abs(p.nang_luc! - p.gong_luc!))}`, la: true }); }
  else ra.push({ luc: Math.min(p.het_xem, het), cau: p.nang ? 'Cơ không gồng' : p.gong ? 'Khung không nặng hơn' : 'Khung không nặng, cơ không gồng', phu: 'đã xem thêm 1,5 giây' });
  if (!p.da_lanh) ra.push({ luc: Math.min(p.het_xem, het), cau: p.vuot_bien ? 'Góc đã vượt vùng thoải mái' : p.gan_bien ? 'Đang gần giới hạn góc' : 'Còn xa giới hạn góc', la: p.gan_bien || p.vuot_bien });
  return ra;
}

function cauLuat(p: PhanTich): string {
  if (p.dau < 0) return 'Không có dấu hiệu nào';
  if (p.da_lanh) return 'Da lạnh đi';
  if (p.vuot_bien) return 'Góc vượt vùng thoải mái';
  if (p.gong && !p.nang) return p.gan_bien ? 'Chỉ cơ gồng, lại gần giới hạn' : 'Chỉ cơ gồng';
  if (p.nang && !p.gong) return p.gan_bien ? 'Chỉ khung nặng, lại gần giới hạn' : 'Chỉ khung nặng, xa giới hạn';
  if (p.gan_bien) return 'Cả hai, lại gần giới hạn';
  if (p.gong_luc! < p.nang_luc!) return 'Cả hai, cơ gồng trước';
  return p.dung_im ? 'Cả hai, khung đứng trước' : 'Cả hai, khung nặng trước';
}

export function ManReplay({ k, kieu }: { k: Kho; kieu: Kieu }): ReactNode {
  const p = k.pt_ca_luot, T = k.doDai || 1, B = BANG[kieu], khung = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const cho = (t: number) => `${(t / T) * 100}%`;
  const tua = (e: Bam) => { const r = khung.current!.getBoundingClientRect(); k.tua(((e.clientX - r.left) / r.width) * T); };
  const buocGiay = T > 40 ? 10 : T > 12 ? 2 : 1, vach: number[] = []; for (let t = 0; t <= T + 0.01; t += buocGiay) vach.push(t);
  const dau = p && p.dau >= 0;
  return <>
    {p && <ol className="buoc o">
      {cacBuoc(p, T).map((b, i) => <li key={i} data-luc={b.luc} className={b.la ? 'la' : ''}><b>{b.cau}</b>{b.phu && <span>{b.phu}</span>}</li>)}
      <li className="luat" data-luc={k.chot_luc ?? (dau ? p.het_xem : T)}><span>Luật đã dùng</span><b>{cauLuat(p)} <em>→</em> {TEN[p.ket_luan].toLowerCase()}</b></li>
    </ol>}
    <div className="truc" ref={khung} tabIndex={0} role="slider" aria-label="Thời gian trong lượt" aria-valuemin={0} aria-valuemax={+T.toFixed(1)} aria-valuenow={+k.thoiGian.toFixed(1)}
      style={{ left: u(B.trai), right: u(B.phai), bottom: u(B.emg - 2.4), height: u(B.day - B.emg + 2.4 + B.cao) } as CSSProperties}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); k.chay = false; k.bao(); tua(e); }} onPointerMove={(e) => { if (e.buttons & 1) tua(e); }}
      onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0; if (d) { e.preventDefault(); k.chay = false; k.tua(k.thoiGian + d); k.bao(); } }}>
      {vach.map((t) => <span className="giay" key={t} style={{ left: cho(t) }}>{t}</span>)}
      {dau && <div className="cua-so" style={{ left: cho(p.luc_dau), width: cho(Math.min(1.5, T - p.luc_dau)) }}><span>xem 1,5 giây</span></div>}
      {dau && p.nang_luc !== null && <div className={`moc nang ${p.gong_luc === null || p.nang_luc <= p.gong_luc ? 'truoc' : 'sau'}`} style={{ left: cho(p.nang_luc), bottom: u(B.day - B.emg + 2.4) }}><span>Khung nặng{p.gong_luc !== null ? (p.nang_luc <= p.gong_luc ? ', đến trước' : ', đến sau') : ''}</span></div>}
      {dau && p.gong_luc !== null && <div className={`moc gong ${p.nang_luc === null || p.gong_luc < p.nang_luc ? 'truoc' : 'sau'}`} style={{ left: cho(p.gong_luc), top: u(B.day + B.cao - B.emg - 2.5) }}><span>Cơ gồng{p.nang_luc !== null ? (p.gong_luc < p.nang_luc ? ', đến trước' : ', đến sau') : ''}</span></div>}
      {k.chot_luc !== null && <div className={`moc chot ${k.chot_luc / T > 0.93 ? 'phai' : ''}`} style={{ left: cho(k.chot_luc) }}><span>Kết luận</span></div>}
      <div className="dau-doc" data-dau-doc><b data-so="giay" /></div>
    </div>
    <span className="ten-hang" style={{ bottom: u(B.day + B.cao * 0.32) }}>Dòng điện</span><span className="ten-hang" style={{ bottom: u(B.emg - 0.8) }}>Cơ (EMG)</span>
    <div className="dk xem o">
      <button className="chay" onClick={() => k.batTat()}>{k.chay ? 'Dừng' : k.thoiGian >= T - 0.02 ? 'Xem lại' : 'Chạy'}</button>
      {[0.25, 0.5, 1].map((x) => <button key={x} aria-current={k.toc_do_phat === x} onClick={() => { k.toc_do_phat = x; k.bao(); }}>{x === 0.25 ? 'Chậm 4 lần' : x === 0.5 ? 'Chậm 2 lần' : 'Đúng tốc độ'}</button>)}
      <label>Lượt <select value={k.luot.ma} onChange={(e) => k.chonMa(e.target.value)}>{!k.cacLuot().includes(k.luot) && <option value={k.luot.ma}>{k.luot.ten}</option>}{k.cacLuot().map((l) => <option key={l.ma} value={l.ma}>{l.ten}</option>)}</select></label>
      {k.tho_da_ghi.has(k.luot.ma) && <label>Lưu thành <select value="" onChange={(e) => { if (e.target.value) k.luuCsv(e.target.value); }}><option value="">chọn loại lượt</option>{[['tha_long', 'thả lỏng'], ['binh_thuong', 'bình thường'], ['chong', 'có lực chống'], ['tu_gong', 'tự gồng'], ['keo', 'gần giới hạn'], ['ket', 'kẹt']].map(([m, t]) => <option key={m} value={m}>{t}</option>)}</select></label>}
      <button className="mo-file" onClick={() => file.current!.click()}>Mở file CSV</button>
      {k.nguon === 'phat_lai' && <button onClick={() => k.dungMoPhong()}>Về mô phỏng</button>}
      <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files); e.target.value = ''; }} />
      {k.loi_file && <span className="loi-file">{k.loi_file}</span>}
    </div>
  </>;
}

// ===== BASELINE =====

/** Lượt mẫu này người đeo có lỡ gồng không? Nếu có thì nên bỏ. */
function coGong(l: Luot, k: Kho): boolean { return !!k.bc && bonCauHoi(l, k.bc).co_gong.some(Boolean); }

export function ManBaseline({ k }: { k: Kho }): ReactNode {
  const ds = k.cacLuotMau(), bc = k.bc, file = useRef<HTMLInputElement>(null), mp = k.nguon === 'mo_phong', ghi = k.nguon === 'truc_tiep' && k.dang_ghi_mau;
  return <>
    <div className="lo-mau o" role="img" aria-label={`Đã có ${ds.length} trên 5 lượt`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={`${i < ds.length ? 'co' : ''} ${i === ds.length && (k.dang_hinh_thanh || k.dang_ghi_mau) ? 'dang' : ''} ${ds[i] && !mp && coGong(ds[i], k) ? 'hong' : ''}`}><s /><i>{i + 1}</i></span>)}<small>{ds.length < 3 ? 'Cần ít nhất 3 lượt' : `${ds.length} lượt thả lỏng`}</small></div>
    <dl className="so-mau o">
      <div><dt>Gọi là nặng hơn khi vượt dải</dt><dd>{bc ? so(bc.nguong, 2) + ' A' : '--'}</dd></div>
      <div><dt>Gọi là gồng khi EMG vượt</dt><dd>{bc ? so(bc.emg_nghi * GONG_GAP, 1) : '--'}</dd></div>
      <div><dt>Vùng góc thoải mái</dt><dd>{bc ? `${so(bc.goc_duoi, 0)}° đến ${so(bc.goc_gap, 0)}°` : '--'}</dd></div>
    </dl>
    <div className="dk mau o">
      {mp ? <button className="chay" disabled={k.dang_hinh_thanh} onClick={() => k.batDauHinhThanh()}>{k.dang_hinh_thanh ? 'Đang ghép từng lượt' : 'Xem hình thành lại'}</button>
        : ghi ? <><NutGiu k={k} /><button onClick={() => k.batGhiMau(false)}>Dừng ghi</button></> : k.nguon === 'truc_tiep' && <button className="chay" onClick={() => k.batGhiMau(true)}>Ghi lượt thả lỏng</button>}
      {!mp && !ghi && ds.length > 0 && <button onClick={() => k.xoaMau()}>Xóa, ghi lại từ đầu</button>}
      {!ghi && <button onClick={() => file.current!.click()}>Mở file tha_long_*.csv</button>}
      <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files, true); e.target.value = ''; }} />
      {ghi ? dangKhoa(k) ? <small>{CHU_KHOA}</small> : <small data-so="nghi" key="nghi" /> : <small key="thuong">Mỗi người, mỗi lần đeo phải ghi lại.</small>}
      {k.loi_file && <span className="loi-file">{k.loi_file}</span>}
    </div>
  </>;
}

// ===== SETUP =====

const CHU_AS: Record<string, string> = { tot: 'Tốt', 'khong thay': 'Không thấy cảm biến', 'mat nam cham': 'Mất nam châm', yeu: 'Nam châm yếu quá', manh: 'Nam châm mạnh quá' };

export function ManSetup({ k }: { k: Kho }): ReactNode {
  const noi = k.cap === 'da noi', c = k.cam_bien, tt = k.nguon === 'truc_tiep';
  const hang = (ten: string, viec: string, gt: string, tot: string | null, lop: string) => <div className={`cb ${lop} ${noi && lop !== 'emg' ? (tot === 'Tốt' ? 'tot' : tot ? 'hong' : '') : ''}`}><dt>{ten}<small>{viec}</small></dt><dd data-so={noi || !tt ? gt : undefined}>--</dd><span>{noi ? tot ?? 'Đang chờ' : tt ? 'Chưa nối' : 'Số mô phỏng'}</span></div>;
  return <>
    <div className="noi o">
      <button className="chinh" disabled={(k.cap === 'dang noi' && !k.loi_cap) || !coWebSerial()} onClick={() => void (noi || k.cap === 'dang noi' ? k.ngatMach() : k.noiMach())}>{noi ? 'Ngắt mạch' : k.cap === 'dang noi' ? (k.loi_cap ? 'Ngắt, thử lại' : 'Đang nối') : k.cap === 'mat ket noi' ? 'Nối lại' : 'Nối mạch'}</button>
      {tt && <button onClick={() => k.dungMoPhong()}>Dùng mô phỏng</button>}
      {!coWebSerial() && <small>Trình duyệt này không đọc được cáp USB. Hãy mở bằng Chrome hoặc Edge.</small>}
      {noi ? <>{!k.loi_cap && !k.machIm && <ol className="huong-dan"><li>Xoay khung, xem số góc có đổi theo không.</li><li>Khung duỗi thẳng: bấm Đặt góc 0.</li><li>Gập mà số góc giảm: bấm Đảo chiều góc.</li><li>Sang Baseline ghi 3 lượt thả lỏng.</li></ol>}<div className="mach-bao">Đang nhận <b data-so="dong_giay">0</b> dòng mỗi giây. Mạch báo:{k.loi_bao.slice(-4).map((s, i) => <span key={i}>{s}</span>)}</div></> : <ol className="huong-dan"><li>Rút sạc laptop nếu đang dán EMG lên da.</li><li>Đóng Serial Monitor và file c7.</li><li>Cắm cáp USB vào ESP32-S3 đã nạp chương trình bàn thử.</li><li>Bấm Nối mạch, chọn dòng có chữ USB hoặc COM.</li><li>Xoay khung mà số góc đổi theo là được.</li></ol>}
    </div>
    <dl className="cam-bien o">
      {hang('Góc', 'AS5600', 'goc', c.as5600 && CHU_AS[c.as5600], 'as')}
      {hang('Dòng điện', 'INA219', 'dong', c.ina219 === 'tot' ? 'Tốt' : c.ina219 ? 'Không thấy cảm biến' : null, 'ina')}
      {hang('Cơ', 'EMG, số thô', 'emg_tho', noi ? 'Gồng thử, số phải tăng' : null, 'emg')}
      <div className={`cb xl ${noi ? (c.xi_lanh === 'chay' ? 'tot' : 'hong') : ''}`}><dt>Xi lanh<small>BTS7960</small></dt><dd>{noi && k.so_dong_giay ? '' : ''}</dd><span>{noi ? (c.xi_lanh === 'chay' ? 'Được phép chạy' : c.xi_lanh === 'khoa' ? 'Đang khóa' : 'Đang chờ') : tt ? 'Chưa nối' : 'Số mô phỏng'}</span></div>
      <div className="cb nhiet"><dt>Nhiệt độ da<small>{tt ? 'để nhận ra bị lạnh' : k.co_nhiet ? 'chỉ có trong mô phỏng' : 'không nhận ra bị lạnh'}</small></dt><dd /><span>{tt ? 'Chưa có cảm biến' : <button onClick={() => k.datNhiet(!k.co_nhiet)}>{k.co_nhiet ? 'Tắt cảm biến' : 'Bật cảm biến'}</button>}</span></div>
    </dl>
    <div className="chinh-goc o">
      <div className="hai-nut"><button disabled={!noi} onClick={() => k.datGoc0()}>Đặt góc 0 <small>lúc khung duỗi thẳng</small></button><button disabled={!noi} onClick={() => k.daoChieu()}>Đảo chiều góc <small>khi gập mà số giảm</small></button></div>
      <label className="truot">Góc dừng <b>{k.goc_dung}°</b><input type="range" min={25} max={95} step={1} value={k.goc_dung} style={{ '--p': (k.goc_dung - 25) / 70 } as CSSProperties} onChange={(e) => k.datGocDung(+e.target.value, false)} onPointerUp={() => k.datGocDung(k.goc_dung)} onKeyUp={() => k.datGocDung(k.goc_dung)} /><small>Gập tới góc này thì mạch tự ngắt. Phải nhỏ hơn góc cắm chốt.</small></label>
      <div className="hang"><span>Chốt M4 cắm ở lỗ</span><div>{[30, 45, 60, 75, 90, 105].map((g) => <button key={g} aria-current={k.goc_chot === g} onClick={() => k.datChot(g)}>{g}</button>)}</div></div>{k.goc_dung >= k.goc_chot && <small className="canh-bao">Góc dừng {k.goc_dung}° không nhỏ hơn chốt {k.goc_chot}°. Hãy giảm góc dừng.</small>}
      <div className="hang"><span>EMG dán ở</span><div>{([['bap_tay', 'Bắp tay'], ['cang_tay', 'Cẳng tay']] as const).map(([m, t]) => <button key={m} aria-current={k.cho_emg === m} onClick={() => k.datChoEmg(m)}>{t}</button>)}</div></div>
      <div className="hang"><span>Kiểu</span><div>{([1, 2, 3] as Kieu[]).map((x) => <button key={x} aria-current={k.kieu === x} onClick={() => k.doiKieu(x)}>{TEN_KIEU[x]}</button>)}</div></div>
    </div>
  </>;
}
