// LOPCHU.TSX - Toàn bộ chữ và nút của MỘT kiểu. Cùng một cấu trúc cho cả 3 kiểu, còn bố cục nằm trong kieu1/2/3.css.
import { Fragment, memo, type ReactNode } from 'react';
import { TEN } from '../luat/giai_thich.ts';
import { CAC_MAN, TEN_KIEU, TEN_MAN, dungKho, type Kho, type Kieu, type Man } from '../nguon/kho.ts';
import { CHU_KHOA, ManBaseline, ManReplay, ManSetup, NutGiu, dangKhoa } from './CacMan.tsx';

const LO = [0, 15, 30, 45, 60, 75, 90, 105];

/** Đang mất một cảm biến mà chưa có kết luận nào: không được nói "bình thường". */
const thieuSo = (k: Kho): boolean => !!k.thieu && k.trang_thai !== 'da chot' && k.trang_thai !== 'chua co mau' && (k.man === 'live' || k.man === 'replay');

/** Câu to nhất trên màn hình. */
function cauChinh(k: Kho): string {
  if (k.man === 'baseline') { const n = k.cacLuotMau().length; if (k.dang_hinh_thanh) return `Lượt thả lỏng ${n + 1}`; return k.bc ? 'Đã có đường mẫu' : n ? `Mới có ${n} lượt` : 'Chưa có đường mẫu'; }
  if (k.man === 'setup') return k.machIm ? 'Mạch im lặng' : k.cap === 'da noi' ? 'Mạch đã nối' : k.cap === 'dang noi' ? 'Đang nối mạch' : k.cap === 'mat ket noi' ? 'Mất kết nối' : 'Nối mạch';
  if (k.nguon === 'truc_tiep' && k.man === 'live' && k.cap !== 'da noi') return k.cap === 'mat ket noi' ? 'Mất kết nối' : 'Chưa nối mạch';
  if (k.machIm && k.man === 'live') return 'Mạch im lặng';
  if (thieuSo(k)) return 'Thiếu số đo';
  return { 'chua co mau': 'Chưa có đường mẫu', 'dang doi': 'Đang chờ khung chạy', 'chua thay gi': 'Bình thường', 'dang xem them': 'Đang xem thêm', 'da chot': TEN[k.ket_luan] }[k.trang_thai];
}
function cauPhu(k: Kho): string {
  if (k.man === 'baseline') return k.dang_hinh_thanh ? 'Mỗi lượt để lại một nét mảnh. Các nét chồng lên nhau thành dải bình thường.' : k.bc ? 'Dải mờ là dòng điện bình thường ở từng góc. Nét đo ra khỏi dải là khung đang nặng hơn.' : k.dang_ghi_mau ? 'Đang ghi. Người đeo thả lỏng tay. Giữ nút cho khung gập hết rồi duỗi về.' : 'Người đeo thả lỏng. Cho khung chạy lên xuống 3 đến 5 lượt.';
  if (k.machIm && (k.man === 'setup' || k.man === 'live')) return 'Cổng vẫn mở nhưng không có số nào tới. Xem lại cáp, hoặc bấm nút RESET trên mạch.';
  if (k.man === 'setup') return k.loi_cap || (k.cap === 'da noi' ? 'Kiểm từng cảm biến ở bên cạnh. Sau đó đặt góc 0.' : 'Cắm cáp USB vào ESP32-S3, rồi bấm nút Nối mạch.');
  if (k.nguon === 'truc_tiep' && k.man === 'live' && k.cap !== 'da noi') return k.loi_cap || 'Sang màn Setup để nối cáp USB.';
  if (thieuSo(k)) return k.thieu === 'goc' ? 'Không đọc được góc. Máy không biết khung đang ở đâu.' : 'Không đọc được dòng điện. Máy không biết khung có nặng hay không.';
  switch (k.trang_thai) {
    case 'chua co mau': return 'Hãy ghi 3 lượt thả lỏng ở màn Baseline. Máy lấy đó làm mức bình thường.';
    case 'dang doi': return 'Có số từ mạch rồi. Lượt đo bắt đầu khi khung chạy.';
    case 'dang xem them': return 'Có dấu hiệu lạ. Máy xem thêm 1,5 giây rồi mới kết luận.';
    case 'da chot': return k.vi_sao;
    default: return 'Dòng điện nằm trong dải bình thường. Cơ thả lỏng.';
  }
}

export function nguonChu(k: Kho): string {
  return k.nguon === 'mo_phong' ? 'MÔ PHỎNG, không phải số đo thật' : k.nguon === 'phat_lai' || k.man === 'replay' ? `Phát lại: ${k.luot.ten}` : k.cap === 'da noi' ? 'Trực tiếp từ mạch' : 'Trực tiếp: chưa có mạch';
}

/** Chữ hiện ra từng từ, trồi lên từ sau một mép che. Mỗi kiểu có cách hiện riêng trong CSS. */
export const ChuHien = memo(function ChuHien({ chu, lop }: { chu: string; lop: string }) {
  return <h1 className={lop + (chu.length > 11 ? ' dai' : '')} aria-live="polite" aria-label={chu}><span key={chu} className="dong">{chu.split(' ').map((w, i) => <Fragment key={i}><span className="tu" style={{ '--i': i } as React.CSSProperties}><i>{w}</i></span>{' '}</Fragment>)}</span></h1>;
});

/** Mấy câu lớn sẽ hiện về sau (câu dài, câu đỏ, câu rỗng ruột). Chỉ dùng để vẽ thử lúc đang tải, xem main.tsx. */
export function CauVeThu({ kieu }: { kieu: Kieu }): ReactNode {
  return <>{([['', 'Đang xem thêm'], ['la', 'Bị kéo quá mức'], ['la', 'Bị kẹt'], ['chuaro', 'Chưa rõ']] as const).map(([la, c]) => <div className="lop" data-kieu={kieu} data-man="live" data-la={la} key={c}><div className="loi o"><ChuHien lop="kq" chu={c} /><p className="ly"><span>Có dấu hiệu lạ.</span></p></div></div>)}</>;
}

function CauHoi({ lop, cau, co, tat }: { lop: string; cau: string; co: boolean; tat: boolean }) {
  return <div className={`hoi ${lop} o ${co ? 'co' : ''} ${tat ? 'tat' : ''}`}><span className="q">{cau}</span><span className="tl"><i className={!tat && !co ? 'dung' : ''}>Không</i><i className={!tat && co ? 'dung' : ''}>Có</i></span></div>;
}

/** veThu: chỉ dùng lúc đang tải, để vẽ thử một màn khác màn đang mở (xem main.tsx). */
export function LopChu({ kieu, doiMan, veThu }: { kieu: Kieu; doiMan: (f: () => void) => void; veThu?: Man }): ReactNode {
  const k = dungKho(), man = veThu ?? k.man, tat = k.trang_thai === 'chua co mau' || k.trang_thai === 'dang doi' || (k.nguon === 'truc_tiep' && k.man === 'live' && k.cap !== 'da noi'), chinh = cauChinh(k), phu = cauPhu(k);
  const laLa = (k.man === 'live' || k.man === 'replay') && k.trang_thai === 'da chot' && k.ket_luan !== 'BINH THUONG';
  const o = (k.nay.nang ? 2 : 0) + (k.nay.gong ? 1 : 0);
  return (
    <div className="lop" data-kieu={kieu} data-man={man} data-la={!laLa ? '' : k.ket_luan === 'CHUA RO' ? 'chuaro' : k.ket_luan === 'BI LANH' || k.phan_tich?.vuot_bien ? 'ngoai' : 'la'}>
      <div className="nen-chu">
        {kieu === 2 && <><i className="vien v1" /><i className="vien v2" /></>}
        {LO.map((g) => <span className="nhan do" data-nhan={'do' + g} key={g}>{g}</span>)}
        {[0, 1, 2, 3].map((g) => <span className="nhan am" data-nhan={'A' + g} key={g}>{g} A</span>)}
        {k.man === 'baseline' && <><span className="nhan am" data-nhan="b_gap">gập</span><span className="nhan am" data-nhan="b_duoi">duỗi</span></>}
        <span className="nhan emg" data-nhan="emg"><em>Cơ gấp</em><b data-chu /> lần<br />lúc nghỉ</span>
        <span className="nhan xi" data-nhan="xi" /><span className="nhan goc" data-nhan="goc" />{kieu === 2 && <span className="nhan phu">Hình chiếu trục đo</span>}

        {([['s_as', 'Góc: AS5600'], ['s_emg', 'Cơ: EMG'], ['s_chot', 'Chốt M4'], ['s_xi', 'Dòng xi lanh: INA219'], ['s_dung', 'Góc dừng']] as const).map(([m, t]) => <span className={'nhan cho ' + m + (m === 's_emg' && k.cho_emg === 'cang_tay' ? ' duoi' : '')} data-nhan={m} key={m}><s /><em>{t}</em></span>)}

        <nav className="man o" aria-label="Các màn">{CAC_MAN.map((m) => <button key={m} aria-current={k.man === m} onClick={() => doiMan(() => k.doiMan(m))}><s />{TEN_MAN[m]}</button>)}</nav>
        <nav className="kieu o" aria-label="Kiểu giao diện">{([1, 2, 3] as Kieu[]).map((x) => <button key={x} aria-current={k.kieu === x} onClick={() => k.doiKieu(x)}><b>{x}</b> {TEN_KIEU[x]}</button>)}</nav>
        <p className={`nguon o ${k.nguon}`}>{nguonChu(k)}</p>

        <div className={'loi o' + (phu.length > 72 && (chinh.length > 11 || man === 'setup') ? ' nhieu' : '')}><ChuHien lop="kq" chu={chinh} /><p className="ly" key={phu}>{phu.split(/(?<=\.) /).map((c, i) => <Fragment key={i}><span>{c}</span>{' '}</Fragment>)}</p></div>
        <CauHoi lop="nang" cau="Khung có nặng hơn bình thường không?" co={k.nay.nang} tat={tat || thieuSo(k)} />
        <CauHoi lop="gong" cau="Cơ có gồng không?" co={k.nay.gong} tat={tat} />
        <div className="bang o" role="img" aria-label={`Bảng 4 ô, đang ở ô ${o + 1}`}>
          {['Bình thường', 'Tự gồng', 'Kẹt, hoặc kéo quá mức', 'Xem cái nào tới trước'].map((c, i) => <p key={c} className={!tat && !thieuSo(k) && i === o ? 'day' : ''}><span>{c}</span></p>)}
        </div>
        <dl className="so o"><div><dt>Góc khuỷu</dt><dd data-so="goc" /></div><div><dt>Dòng điện</dt><dd data-so="dong" /></div></dl>

        {man === 'live' && <DieuKhienLive k={k} />}
        {man === 'replay' && <ManReplay k={k} kieu={kieu} />}
        {man === 'baseline' && <ManBaseline k={k} />}
        {man === 'setup' && <ManSetup k={k} />}
        <p className="hocmay o"><span>{k.man === 'replay' && k.nguon !== 'mo_phong' ? <>Nhịp tim, GSR: <b>chưa có dữ liệu</b></> : k.nguon !== 'mo_phong' || !k.co_nhiet ? <>Nhịp tim, GSR: <b>chưa có dữ liệu</b>. Bị lạnh: <b>chưa có cảm biến</b></> : <>Dấu hiệu khó chịu (nhịp tim, GSR): <b>chưa có dữ liệu</b></>}</span></p>
        <span className="ghim" aria-hidden />
      </div>
    </div>
  );
}

function DieuKhienLive({ k }: { k: Kho }) {
  if (k.nguon !== 'truc_tiep') return <div className="dk chon o" role="group" aria-label="Chọn tình huống">{k.cacLuot().filter((_, i) => i < 6).map((l) => <button key={l.ma} aria-current={k.luot.ma === l.ma} onClick={() => k.chonMa(l.ma)}>{l.ten}</button>)}</div>;
  return (
    <div className="dk giu o">
      <NutGiu k={k} />
      <button onClick={() => k.luotMoi()}>Lượt mới</button>
      <small>{dangKhoa(k) ? CHU_KHOA : 'Nhả ra là dừng. Dừng khẩn cấp: bấm nút dừng cắt nguồn thật.'}</small>
    </div>
  );
}
