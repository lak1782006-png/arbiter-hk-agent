// HOC_MAY.TS - Học máy, viết giống hệt hoc_may.h trên mạch và hai_con_so.py trên máy tính.
// Nối mạch thật thì MẠCH tính, web chỉ hiện. File này chỉ dùng khi mô phỏng, khi phát lại, và để kiểm lại số của mạch.

export const A = 0.197491, B = 0.175965, C = -1.116623;      // chép từ hoc_may_so.h, học từ 10 mẫu 7 pha, do b5_dua_vao_mach.py ghi
export const MOC = 0.6;          // từ 60 % trở lên thì tính là có dấu hiệu
export const GIAY_BAO = 3;       // 3 giây liền mới báo
export const GIAY_HET = 5;       // hết dấu hiệu 5 giây liền mới thôi
export const GIAY_GONG_GIU = 5;  // cơ gồng giữ 5 giây liền: cũng là dấu hiệu khó chịu (luật EMG, không phải học máy)
export const MUC_CHAM = 40;      // % điện khi học máy hoặc cơ gồng yêu cầu chạy chậm

// ----- Tay máy phản ứng, giống config.h của 02d -----
export const BOT_MOI = 10, BOT_NHIEU = 20;      // độ: mỗi lần báo khó chịu bớt 10 độ ở mỗi đầu, nhiều nhất 20
const GIAY_BOT = 15, TRA_LAI = 5, GIAY_TRA = 10, TAM_IT = 20;
export const DEM_CUOI = 0;       // độ: dừng trước cuối hành trình. 0 = gập hết cỡ, duỗi hết cỡ
export const GSR_IT = 0.6;       // dưới mức này là chưa đeo hoặc hở

/** Hai đầu được phép chạy tới, tính theo góc của mạch. bot: học máy đang bớt mấy độ ở mỗi đầu. */
export function tinhHan(ht: number, thap: number, cao: number, bot: number): [number, number] {
  let a = Math.max(DEM_CUOI, thap), b = ht > 0 ? Math.min(ht - DEM_CUOI, cao) : cao; const x = Math.min(bot, (b - a - TAM_IT) / 2);
  if (x > 0) { a += x; b -= x; } return [a, b];
}

/** Khó chịu thì thu hẹp tầm tập, hết khó chịu thì trả lại từ từ. Viết giống moiGiay() trong main.cpp. */
export class PhanUng {
  bot = 0; private kho = 0; private yen = 0; private truoc = false;
  nhan(khoChiu: boolean, bat: boolean, du: boolean): void {
    if (!bat) this.bot = 0;
    else if (khoChiu) { this.yen = 0; this.kho = this.truoc ? this.kho + 1 : 0; if (!this.truoc || this.kho >= GIAY_BOT) { this.bot = Math.min(BOT_NHIEU, this.bot + BOT_MOI); this.kho = 0; } }
    else if (this.bot > 0 && du) { this.yen++; if (this.yen >= GIAY_TRA) { this.bot = Math.max(0, this.bot - TRA_LAI); this.yen = 0; } }
    this.truoc = khoChiu;
  }
}

/** Cơ gồng giữ đủ lâu thì báo, thả lỏng 5 giây thì thôi. Viết giống moiGiay() trong main.cpp. cao: giây này EMG có từ 2 lần lúc nghỉ không. */
export class GongGiu {
  giay = 0; giu = false; private tha = 0;
  nhan(cao: boolean): void {
    if (cao) { this.giay = Math.min(99, this.giay + 1); this.tha = 0; } else { this.tha++; this.giay = this.tha >= 2 ? 0 : Math.max(0, this.giay - 1); }
    if (this.giay >= GIAY_GONG_GIU) this.giu = true; if (this.tha >= GIAY_HET) this.giu = false;
  }
}

export const xacSuat = (tang: number, dao: number): number => 1 / (1 + Math.exp(-(A * tang + B * dao + C)));

/** 20 số GSR thành hai con số: tăng bao nhiêu % và nhấp nhô bao nhiêu %. */
export function haiConSo(g: number[]): [tang: number, dao: number] {
  const tb = (a: number, b: number) => { let t = 0; for (let i = a; i < b; i++) t += g[i]; return t / (b - a); };
  const lucNay = tb(0, 10), bayGio = tb(15, 20), gan = g.slice(10, 20);
  return [((bayGio - lucNay) / lucNay) * 100, ((Math.max(...gan) - Math.min(...gan)) / lucNay) * 100];
}

export class HocMay {
  g: number[] = [];
  tang = 0; dao = 0; xs = 0; khoChiu = false;
  private cao = 0; private thap = 0;
  lamLai(): void { this.g = []; this.tang = this.dao = this.xs = this.cao = this.thap = 0; this.khoChiu = false; }

  /** Mỗi giây đưa vào một số GSR (micro siemens). */
  nhan(gsr: number): void {
    this.g.push(gsr); if (this.g.length > 20) this.g.shift();
    if (this.g.length < 20) return;
    [this.tang, this.dao] = haiConSo(this.g);
    this.xs = xacSuat(this.tang, this.dao);
    if (this.xs >= MOC) { this.cao++; this.thap = 0; } else { this.thap++; this.cao = 0; }
    if (this.cao >= GIAY_BAO) this.khoChiu = true;
    if (this.thap >= GIAY_HET) this.khoChiu = false;
  }
}

/** Đổi điện áp cảm biến GSR thành độ dẫn điện của da (micro siemens). ho: điện áp lúc CHƯA đeo. Giống cam_bien.h. */
export function doDan(mv: number, ho: number): number { if (ho <= 0 || ho - mv < 10) return NaN; const g = (100 * (ho - mv)) / (3300 + 2 * mv); return g < GSR_IT ? NaN : g; }
