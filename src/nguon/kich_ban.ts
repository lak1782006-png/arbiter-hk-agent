// KICH_BAN.TS - Kịch bản lấy mẫu 7 pha. Lấy nguyên thời gian và mã pha của web lấy mẫu (protocolPlan.ts),
// nên file CSV ghi ở đây dùng chung được với các file phân tích cũ.

export interface Pha {
  ma: string;                    // ghi vào cột event_marker
  ngan: string;                  // tên trên thanh thời gian
  giay: number;
  viec: string;                  // người đo làm gì
  viec_sau?: { tu: number; viec: string };
  loai: 'nghi' | 'thuong' | 'kho_chiu' | 'hoi_phuc' | 'chuan_bi';
  dung_som?: string;             // mã ghi khi bấm dừng sớm
}

const P: Pha[] = [
  { ma: 'P1_REST_CALIB', ngan: 'Nghỉ', giay: 60, loai: 'nghi', viec: 'Tay thả lỏng, ngồi yên. Máy đang xem lúc bình thường ra sao.' },
  { ma: 'P2_CARE_SAFE_TOUCH', ngan: 'Chạm nhẹ', giay: 45, loai: 'thuong', viec: 'Đỡ cổ tay, quấn rồi tháo đai lỏng, áp chai nước mát 15 giây.' },
  { ma: 'P3_THERAPY_SAFE', ngan: 'Gập duỗi, gồng', giay: 60, loai: 'thuong', viec: 'Người đo gập duỗi khuỷu giúp, thật êm. Người được đo thả lỏng.', viec_sau: { tu: 30, viec: 'Người được đo tự gồng nhẹ: gồng 3 giây, nghỉ 3 giây.' } },
  { ma: 'P4_MECH_OVERLOAD', ngan: 'Kéo giãn', giay: 60, loai: 'kho_chiu', dung_som: 'P4_EARLY_STOP', viec: 'Kéo giãn ngửa cổ tay từ từ, tới khi người được đo nói 4 đến 6 điểm.' },
  { ma: 'P5_RECOVERY_1', ngan: 'Hồi phục', giay: 60, loai: 'hoi_phuc', viec: 'Buông tay ngay, ngồi nghỉ. Cứ 15 giây hỏi điểm một lần.' },
  { ma: 'P6_COLD_OVERLOAD', ngan: 'Lạnh', giay: 60, loai: 'kho_chiu', dung_som: 'P6_EARLY_STOP', viec: 'Áp đá bọc khăn vào mặt trong cổ tay, tới khi người được đo nói 4 đến 6 điểm.' },
  { ma: 'P7_RECOVERY_2', ngan: 'Hồi phục', giay: 60, loai: 'hoi_phuc', viec: 'Bỏ đá ra, lau khô, ngồi nghỉ. Cứ 15 giây hỏi điểm một lần.' },
];
const CHUAN_BI: Record<number, Pha> = {
  2: { ma: 'PREP_P3', ngan: '', giay: 10, loai: 'chuan_bi', viec: 'Chuẩn bị: vào tư thế gập duỗi khuỷu, vai thả lỏng.' },
  3: { ma: 'PREP_P4', ngan: '', giay: 10, loai: 'chuan_bi', viec: 'Chuẩn bị kéo giãn ngửa cổ tay.' },
  5: { ma: 'PREP_P6', ngan: '', giay: 10, loai: 'chuan_bi', viec: 'Chuẩn bị đá bọc khăn mỏng, để lộ mặt trong cổ tay.' },
};
/** Cả phiên theo đúng thứ tự, gồm 7 pha và 3 lần chuẩn bị 10 giây: 435 giây. */
export const CHUOI: Pha[] = P.flatMap((p, i) => (CHUAN_BI[i] ? [CHUAN_BI[i], p] : [p]));
export const PHA = P;
export const TONG = CHUOI.reduce((t, p) => t + p.giay, 0);
export const soPha = (p: Pha): string => (p.loai === 'chuan_bi' ? '' : p.ma.slice(0, 2));
