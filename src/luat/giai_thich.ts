// GIAI_THICH.TS - Đổi kết luận của luật thành câu tiếng Việt ngắn. Không tự nghĩ thêm kết luận nào.

import { DOI_THEM, type BangTraLoi, type BoiCanh, type TinhHuong, dongDauTien, ketLuan } from './co_che.ts';

export const TEN: Record<TinhHuong, string> = {
  'BINH THUONG': 'Bình thường',
  'TU GONG': 'Tự gồng',
  'KEO QUA MUC': 'Bị kéo quá mức',
  'KET CO KHI': 'Bị kẹt',
  'BI LANH': 'Bị lạnh',
  'CHUA RO': 'Chưa rõ',
};

/** Viết số kiểu Việt Nam: dấu phẩy, không bao giờ hiện "NaN". */
export const so = (x: number, le = 1): string => (Number.isFinite(x) ? x.toFixed(le).replace('.', ',').replace(/^-(0(,0*)?)$/, '$1').replace('-', '−') : '--');

export interface PhanTich {
  ket_luan: TinhHuong;
  dau: number;             // dòng có dấu hiệu đầu tiên, -1 là không có
  luc_dau: number;         // giây
  het_xem: number;         // giây: hết 1,5 giây xem thêm
  nang: boolean;           // trong lúc xem, khung có nặng không
  gong: boolean;           // trong lúc xem, cơ có gồng không
  nang_luc: number | null; // giây khung bắt đầu nặng
  gong_luc: number | null; // giây cơ bắt đầu gồng
  goc: number;             // góc lúc có dấu hiệu đầu tiên
  du_lon_nhat: number;     // A: cao hơn bình thường nhiều nhất trong lúc xem
  emg_lan: number;         // EMG gấp mấy lần lúc nghỉ, cao nhất trong lúc xem
  gan_bien: boolean;
  vuot_bien: boolean;
  da_lanh: boolean;
  dung_im: boolean;
}

/** Gom các mốc quan trọng của một lượt, để giải thích từng bước. */
export function phanTich(b: BangTraLoi, bc: BoiCanh): PhanTich {
  const dau = dongDauTien(b), kl = ketLuan(b);
  const luc = dau < 0 ? NaN : b.giay[dau];
  const xem = dau < 0 ? [] : b.giay.map((_, i) => i).filter((i) => b.giay[i] >= luc && b.giay[i] <= luc + DOI_THEM);
  const lonNhat = (cot: number[]) => xem.reduce((m, i) => (cot[i] > m ? cot[i] : m), 0);
  const nangI = xem.find((i) => b.khung_nang[i]), gongI = xem.find((i) => b.co_gong[i]);
  return {
    ket_luan: kl, dau, luc_dau: luc, het_xem: luc + DOI_THEM,
    nang: nangI !== undefined, gong: gongI !== undefined,
    nang_luc: nangI === undefined ? null : b.giay[nangI], gong_luc: gongI === undefined ? null : b.giay[gongI],
    goc: dau < 0 ? NaN : b.goc[dau],
    du_lon_nhat: lonNhat(b.du_dong), emg_lan: lonNhat(b.emg_muot) / bc.emg_nghi,
    gan_bien: xem.length > 0 && b.gan_bien[xem[xem.length - 1]],
    vuot_bien: xem.some((i) => b.vuot_bien[i]), da_lanh: xem.some((i) => b.da_lanh[i]), dung_im: xem.some((i) => b.dung_im[i]),
  };
}

/** Vì sao máy nói vậy? Một hoặc hai câu ngắn. */
export function viSao(p: PhanTich, bc: BoiCanh): string {
  const g = so(p.goc, 0), du = so(p.du_lon_nhat, 1), lan = so(p.emg_lan, 1);
  const cach = p.nang_luc !== null && p.gong_luc !== null ? so(Math.abs(p.nang_luc - p.gong_luc), 1) : '';
  switch (p.ket_luan) {
    case 'BINH THUONG': return 'Dòng điện nằm trong dải bình thường. Cơ thả lỏng.';
    case 'TU GONG':
      return p.nang ? `Cơ gồng trước, ${cach} giây sau khung mới nặng. Người đeo đang chống lại khung.`
        : `Cơ gồng từ góc ${g}°, gấp ${lan} lần lúc nghỉ. Khung không nặng hơn.`;
    case 'KEO QUA MUC':
      if (p.vuot_bien) return `Góc đã ra ngoài vùng thoải mái (${so(bc.goc_duoi, 0)}° đến ${so(bc.goc_gap, 0)}°).`;
      if (p.gan_bien) return `Khung nặng hơn bình thường ${du} A ở góc ${g}°, và đã gần giới hạn.`;
      return `Khung nặng trước, ${cach} giây sau cơ mới gồng. Cơ đang phản ứng lại.`;
    case 'KET CO KHI':
      if (p.gong) return `Khung đứng trước, ${cach} giây sau cơ mới gồng. Người đeo giật mình.`;
      return p.dung_im ? `Có điện mà khung đứng im ở góc ${g}°. Dòng vọt thêm ${du} A.`
        : `Khung nặng hơn bình thường ${du} A ở góc ${g}°. Cơ không gồng.`;
    case 'BI LANH': return 'Da nguội đi hơn 2 °C so với lúc đầu. Khung và cơ vẫn bình thường.';
    case 'CHUA RO': return 'Cơ gồng khi đã gần giới hạn. Có thể đang phản ứng, có thể tự gồng. Hãy hỏi người đeo.';
  }
}
