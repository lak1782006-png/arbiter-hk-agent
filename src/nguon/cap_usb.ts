// CAP_USB.TS - NỐI MẠCH BẰNG CÁP USB (Web Serial của Chrome và Edge)
// Mạch phải đang chạy bản 02d. Tốc độ 115200. Mỗi giây web gửi một chữ w để mạch biết web còn mở.
// Không kéo DTR và RTS, nếu không mạch kẹt ở chế độ chờ nạp.

import { docDongH, docDongP, docDongT, type DongH, type DongP, type DongT } from '../luat/doc_so_do.ts';

/** Phần của Web Serial mà app dùng. Khai báo ở đây để mạch giả lúc thử cũng làm theo đúng mẫu này. */
export interface CongNoi {
  open(o: { baudRate: number; bufferSize?: number }): Promise<void>;
  close(): Promise<void>;
  setSignals(o: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  getInfo?(): { usbVendorId?: number };
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

export type TinhTrangCap = 'chua noi' | 'dang noi' | 'da noi' | 'mat ket noi';

export interface NgheMach {
  dongT(d: DongT): void;               // số đổi nhanh, 100 dòng mỗi giây
  dongH(d: DongH, moiGiay: boolean): void;   // học máy và tình trạng. moiGiay: dòng H đều đặn, không phải dòng K sau khi bấm phím
  dongP(d: DongP): void;               // hành trình, tầm tập, góc thật
  loiBao(chu: string): void;           // dòng bắt đầu bằng # là lời báo của mạch
  dongHong(chu: string): void;         // dòng thiếu cột, bị cắt ngang, hoặc lời của chương trình khác
  doiTinhTrang(t: TinhTrangCap, loi?: string): void;
  chonCong(hang?: number): void;       // mã hãng của chip USB trên cổng vừa chọn. Không có mã: không phải cổng USB
}

export const coWebSerial = (): boolean => 'serial' in navigator;

export class CapUsb {
  private cong: CongNoi | null = null;
  private docGia: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private vietGia: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private muonNgat = false;
  private nhip: ReturnType<typeof setInterval> | null = null;

  constructor(private nghe: NgheMach) {}

  get dangNoi(): boolean { return this.vietGia !== null; }

  /** Mở hộp chọn cổng của trình duyệt rồi nối. Phải gọi từ một cú bấm chuột của người dùng. */
  async noi(): Promise<void> {
    if (this.cong) return;
    this.muonNgat = false;
    this.nghe.doiTinhTrang('dang noi');
    try {
      this.cong = (await (navigator as unknown as { serial: { requestPort(): Promise<CongNoi> } }).serial.requestPort());
      this.nghe.chonCong(this.cong.getInfo?.().usbVendorId);
      await this.cong.open({ baudRate: 115200, bufferSize: 16384 });   // vùng đệm mặc định chỉ 255 byte, máy khựng một chút là tràn
      // Web Serial không cho đặt hai chân này TRƯỚC khi mở cổng như c7, nên hạ ngay sau khi mở. Mạch có thể tự khởi động lại một lần
      // Thứ tự quan trọng: nhả chân BOOT (DTR) trước, rồi mới nhả chân RESET (RTS). Làm ngược thì mạch kẹt ở chế độ chờ nạp
      await this.cong.setSignals({ dataTerminalReady: false });
      await this.cong.setSignals({ requestToSend: false });
      this.vietGia = this.cong.writable!.getWriter();
      void this.docMai();
      await this.gui('w');
      this.nhip = setInterval(() => void this.gui('w'), 1000);
    } catch (e) {
      const ten = (e as DOMException).name;
      await this.dong();
      this.nghe.doiTinhTrang('chua noi', ten === 'NotFoundError' ? 'Bạn chưa chọn cổng nào.'
        : ten === 'NetworkError' || ten === 'InvalidStateError' ? 'Cổng đang bận. Hãy đóng Serial Monitor và tab khác của web, rồi thử lại.'
          : 'Không mở được cổng: ' + (e as Error).message);
    }
  }

  /**
   * Đọc mãi cho tới khi ngắt hoặc tuột cáp. Số tới từng mẩu, phải ghép lại thành dòng.
   * Có hai loại lỗi:
   *   - lỗi nhỏ (mạch vừa khởi động lại, nhiễu, đầy vùng đệm): cổng vẫn còn, trình duyệt mở luồng đọc mới, ta đọc tiếp
   *   - tuột cáp: cổng không còn luồng đọc nào (readable là null), lúc đó mới báo mất kết nối
   */
  private async docMai(): Promise<void> {
    let lucLoi: number[] = [];
    while (this.cong?.readable && !this.muonNgat) {
      const giaiMa = new TextDecoder(), doc = this.cong.readable.getReader();
      let du = '';
      this.docGia = doc;
      try {
        for (;;) {
          const { value, done } = await doc.read();
          if (done) break;
          du += giaiMa.decode(value, { stream: true });
          const dong = du.split('\n');
          du = dong.pop()!;                                // mẩu cuối chưa đủ một dòng, để dành
          if (du.length > 500) du = '';                    // toàn chữ rác (sai tốc độ, sai chương trình): bỏ
          for (const d of dong) this.nhanDong(d.trim());
        }
      } catch { /* lỗi nhỏ hoặc tuột cáp: vòng lặp bên ngoài tự biết nhờ readable */ }
      try { doc.releaseLock(); } catch { /* đã nhả */ }
      const gio = performance.now();
      lucLoi = [...lucLoi.filter((t) => gio - t < 5000), gio];
      if (lucLoi.length > 40) break;                       // lỗi dồn dập: coi như đường truyền hỏng
      await new Promise((r) => setTimeout(r, 20));
    }
    const tuMinhNgat = this.muonNgat;
    await this.dong();
    this.nghe.doiTinhTrang(tuMinhNgat ? 'chua noi' : 'mat ket noi', tuMinhNgat ? undefined : 'Mất kết nối với mạch. Kiểm tra cáp USB rồi bấm Nối lại.');
  }

  private nhanDong(s: string): void {
    if (!s || this.muonNgat) return;                       // đã bấm ngắt thì các dòng còn sót lại bỏ qua
    if (s.startsWith('#')) return this.nghe.loiBao(s.slice(1).trim());
    const t = s.startsWith('T,') ? docDongT(s) : null; if (t) return this.nghe.dongT(t);
    const h = /^[HK],/.test(s) ? docDongH(s) : null; if (h) return this.nghe.dongH(h, s[0] === 'H');
    const p = s.startsWith('P,') ? docDongP(s) : null; if (p) return this.nghe.dongP(p);
    this.nghe.dongHong(s);
  }

  /** Gửi phím cho mạch. Chưa nối thì không gửi gì. */
  async gui(chu: string): Promise<boolean> {
    if (!this.vietGia) return false;
    try { await this.vietGia.write(new TextEncoder().encode(chu)); return true; } catch { return false; }
  }

  async ngat(): Promise<void> {
    this.muonNgat = true;
    if (this.docGia) await this.docGia.cancel().catch(() => {});
    else await this.dong();
  }

  private async dong(): Promise<void> {
    const c = this.cong;
    this.cong = null;
    if (this.nhip !== null) { clearInterval(this.nhip); this.nhip = null; }
    try { this.docGia?.releaseLock(); } catch { /* đã nhả */ }
    try { this.vietGia?.releaseLock(); } catch { /* đã nhả */ }
    this.docGia = null; this.vietGia = null;
    await c?.close().catch(() => {});
  }
}

/**
 * GIỮ NÚT THÌ CHẠY. Còn giữ thì cứ 60 ms gửi một chữ: g gập, u duỗi, t tập ra vào liên tục, c đo hành trình. Nhả ra là ngừng gửi.
 * Mạch không thấy chữ nào trong 0,2 giây thì tự dừng xi lanh.
 * Rời cửa sổ, đổi tab, mất chuột: ngừng gửi ngay.
 */
export type PhimGiu = 'g' | 'u' | 't' | 'c';
export class GiuDeChay {
  private dongHo: ReturnType<typeof setInterval> | null = null;
  dang: PhimGiu | null = null;

  constructor(private gui: (c: string) => void, private doi: () => void) {
    addEventListener('blur', this.nha);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.nha(); });
    addEventListener('pointerup', this.nha);
    addEventListener('pointercancel', this.nha);
    document.addEventListener('mouseleave', this.nha);       // chuột ra khỏi cửa sổ
    addEventListener('contextmenu', this.nha);
  }

  giu(chu: PhimGiu): void {
    if (this.dang === chu) return;
    this.nha();
    if (!document.hasFocus()) return;                        // cửa sổ khác đang ở trước: không chạy
    this.dang = chu;
    this.gui(chu);
    this.dongHo = setInterval(() => {
      if (!document.hasFocus() || document.hidden) return this.nha();
      this.gui(chu);
    }, 60);
    this.doi();
  }

  nha = (): void => {
    if (this.dongHo !== null) clearInterval(this.dongHo);
    this.dongHo = null;
    if (this.dang) { this.dang = null; this.doi(); }
  };
}
