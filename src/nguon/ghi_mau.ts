// GHI_MAU.TS - Ghi một phiên lấy mẫu 7 pha rồi xuất CSV 9 cột và JSON, đúng mẫu của web lấy mẫu cũ.
// Khác bản cũ một chỗ: đồng hồ pha chạy theo SỐ NHẬN ĐƯỢC. Tuột cáp thì đồng hồ đứng lại, nối lại thì chạy tiếp, nên pha nào cũng đủ số.

import { CHUOI, PHA, TONG, type Pha } from './kich_ban.ts';
import { LuuDan } from './luu_dan.ts';

export interface MauDo { ms: number; emg: number; gsr_mV: number; nhip: number; spo2: number; goc: number }
export interface ThongTin { ma: string; tuoi: string; gioi: '' | 'MALE' | 'FEMALE' | 'OTHER'; cao: string; nang: string; tay_thuan: '' | 'RIGHT' | 'LEFT'; ghi_chu: string }
export const THONG_TIN_TRONG: ThongTin = { ma: 'N1', tuoi: '', gioi: '', cao: '', nang: '', tay_thuan: '', ghi_chu: '' };
const COT = 'timestamp_ms,emg_raw,gsr_raw,hr_bpm,spo2_pct,angle_deg,phase,nrs_rating,event_marker';
const HO = 500;                  // ms: hai số cách nhau quá chừng này thì ghi LINK_GAP

/** Những thứ của phiên không nằm trong dòng số. Chốt lại lúc bắt đầu ghi. */
export interface NgoaiLe { mo_phong: boolean; thong_tin: ThongTin; emg_cho: string; gsr_ho: number }
interface TomTat { ngoai: NgoaiLe; buoc: number; daQua: number; nrs: number; suKien: { ms: number; ma: string }[]; msCu: number; bu: number; coGoc: boolean; lucDau: string; soDong: number[]; xong: boolean }
const CAT_MOI = 500;             // dòng: cứ 5 giây cất xuống ổ đĩa một lần

export class GhiMau {
  tt: 'cho' | 'chay' | 'nghi' | 'xong' = 'cho';
  buoc = 0;                      // đang ở mục thứ mấy của CHUOI
  daQua = 0;                     // giây đã qua trong mục này
  nrs = 0;
  da_tai = true;                 // đã tải file về chưa
  private dong: string[] = [];
  private khung: string[] = [];  // số của khung (góc, dòng điện) theo mẫu của c7
  private moc: string[] = [];    // mã đang chờ ghi vào dòng kế tiếp
  private suKien: { ms: number; ma: string }[] = [];
  private msCu = NaN; private bu = 0; private gocCu = 0; private coGoc = false;
  private lucDau = '';
  private soDong: number[] = CHUOI.map(() => 0);
  private daLuu = 0; private khungLuu = 0;                    // đã cất tới dòng thứ mấy
  /** Phiên này lấy lại được từ lần web bị tắt giữa chừng. */
  khoi_phuc = false;
  luu = new LuuDan<TomTat>();
  ngoai: NgoaiLe | null = null;
  constructor(private bao: () => void, private hoiNgoai: () => NgoaiLe) {}

  private get tom(): TomTat { return { ngoai: this.ngoai!, buoc: this.buoc, daQua: this.daQua, nrs: this.nrs, suKien: this.suKien, msCu: this.msCu, bu: this.bu, coGoc: this.coGoc, lucDau: this.lucDau, soDong: this.soDong, xong: this.tt === 'xong' }; }
  /** Cất phần mới. Dòng cuối cùng để lại, vì lúc dừng còn phải ghi thêm mã vào dòng đó. het: cất cả dòng cuối. */
  cat(het = false): void {
    if (!this.ngoai || !this.dong.length) return; const n = this.dong.length - (het ? 0 : 1), k = this.khung.length; if (n <= this.daLuu && !het) return;
    void this.luu.them(this.tom, { dong: this.dong.slice(this.daLuu, n), khung: this.khung.slice(this.khungLuu, k) }); this.daLuu = n; this.khungLuu = k;
  }
  /** Lúc mở web: lần trước có phiên nào chưa kịp tải về không? */
  async timPhienDo(): Promise<void> {
    const x = await this.luu.doc(); if (!x || !x.dong.length || this.tt !== 'cho') return;
    const { ngoai, xong, ...t } = x.tom; Object.assign(this, t, { ngoai, dong: x.dong, khung: x.khung, moc: [], tt: 'xong', da_tai: false, khoi_phuc: true }); if (!xong) this.themCuoi('PROTOCOL_STOP'); this.bao();
  }

  get pha(): Pha { return CHUOI[this.buoc]; }
  get n(): number { return this.dong.length; }
  get tongDaQua(): number { return CHUOI.slice(0, this.buoc).reduce((t, p) => t + p.giay, 0) + this.daQua; }
  /** Pha chính sắp tới (bỏ qua lúc chuẩn bị). Hết rồi thì null. */
  get sau(): Pha | null { return CHUOI.slice(this.buoc + 1).find((p) => p.loai !== 'chuan_bi') ?? null; }
  get con(): number { return Math.max(0, this.pha.giay - this.daQua); }
  get viec(): string { const p = this.pha; return p.viec_sau && this.daQua >= p.viec_sau.tu ? p.viec_sau.viec : p.viec; }

  batDau(): void {
    Object.assign(this, { tt: 'chay', buoc: 0, daQua: 0, nrs: 0, dong: [], khung: [], suKien: [], msCu: NaN, bu: 0, coGoc: false, da_tai: false, khoi_phuc: false, daLuu: 0, khungLuu: 0, ngoai: this.hoiNgoai(), soDong: CHUOI.map(() => 0) });
    this.lucDau = new Date().toISOString();
    this.moc = ['BASELINE_CALIB', 'REC_START', CHUOI[0].ma]; void this.luu.batDau(this.tom); this.bao();
  }
  tamNghi(): void { if (this.tt === 'chay') { this.tt = 'nghi'; this.moc.push('PROTOCOL_PAUSE'); } else if (this.tt === 'nghi') { this.tt = 'chay'; this.moc.push('PROTOCOL_RESUME'); } this.bao(); }
  dung(): void { if (this.tt !== 'chay' && this.tt !== 'nghi') return; this.themCuoi('PROTOCOL_STOP'); this.tt = 'xong'; this.cat(true); this.bao(); }
  /** Bỏ qua lúc chuẩn bị, hoặc dừng sớm pha gây khó chịu để sang hồi phục ngay. */
  sangPha(): void { if (this.tt !== 'chay') return; if (this.pha.dung_som) this.moc.push(this.pha.dung_som); else if (this.pha.loai !== 'chuan_bi') return; this.keTiep(); }
  chamDiem(n: number): void { this.nrs = n; if (this.tt === 'chay' || this.tt === 'nghi') this.moc.push(`NRS_${n}`); this.bao(); }
  danhDau(): void { if (this.tt === 'chay') { this.moc.push('STIMULUS_EVENT'); this.bao(); } }
  /** Đã tải file về máy: bản cất tạm không cần nữa. */
  daTai(): void { this.da_tai = true; void this.luu.xoa(); this.bao(); }
  boPhien(): void { void this.luu.xoa(); this.khoi_phuc = false; this.ngoai = null; this.tt = 'cho'; this.dong = []; this.khung = []; this.da_tai = true; this.buoc = 0; this.daQua = 0; this.nrs = 0; this.bao(); }

  private keTiep(): void {
    if (this.buoc === CHUOI.length - 1) { this.themCuoi('PROTOCOL_DONE'); this.tt = 'xong'; this.cat(true); this.bao(); return; }
    if (this.buoc === 0) this.moc.push('BASELINE_LOCKED');
    this.buoc++; this.daQua = 0; this.moc.push(this.pha.ma); this.bao();
  }
  /** Ghi thêm mã vào dòng cuối cùng, vì sau đó không còn dòng nào nữa. */
  private themCuoi(ma: string): void {
    const i = this.dong.length - 1; if (i < 0) return;
    const m = [...this.moc, ma]; this.moc = []; this.dong[i] += (this.dong[i].endsWith(',') ? '' : '|') + m.join('|');
    m.forEach((x) => this.suKien.push({ ms: this.msCu + this.bu, ma: x }));
  }

  /** Một mẫu mới từ mạch (100 mẫu mỗi giây). */
  them(m: MauDo): void {
    if (this.tt !== 'chay' && this.tt !== 'nghi') return;
    let cach = m.ms - this.msCu;
    if (Number.isNaN(cach)) cach = 10;
    else if (cach <= 0) { this.bu += this.msCu + 10 - m.ms; this.moc.push('LINK_GAP'); cach = 10; }           // mạch vừa khởi động lại, giờ chạy lại từ 0
    else if (cach > HO) { this.moc.push('LINK_GAP'); cach = 10; }
    this.msCu = m.ms;
    if (Number.isFinite(m.goc)) { this.gocCu = m.goc; this.coGoc = true; }
    const ms = m.ms + this.bu, pha = this.buoc === 0 ? 'BASELINE' : this.nrs >= 4 ? 'DISCOMFORT_MARKED' : 'RECORDING', moc = this.moc.join('|');
    if (this.moc.length) { this.moc.forEach((ma) => this.suKien.push({ ms, ma })); this.moc = []; }
    this.dong.push(`${Math.round(ms)},${Math.round(2048 + m.emg)},${Math.round(Math.min(4095, (m.gsr_mV * 4095) / 3300))},${m.nhip},${m.spo2},${this.gocCu.toFixed(2)},${pha},${this.nrs},${moc}`);
    if (this.tt === 'chay') { this.soDong[this.buoc]++; this.daQua += cach / 1000; if (this.daQua >= this.pha.giay) this.keTiep(); }
    if ((this.tt as string) !== 'xong' && this.dong.length - this.daLuu > CAT_MOI) this.cat();
  }
  themKhung(s: string): void { if (this.tt === 'chay' || this.tt === 'nghi') this.khung.push(s); }

  /** Mỗi pha ghi được bao nhiêu phần trăm số dòng cần có. Pha dừng sớm thì tính theo thời gian đã làm. */
  duSo(): { ma: string; phan: number }[] {
    return PHA.map((p) => {
      const i = CHUOI.indexOf(p), dau = this.suKien.find((e) => e.ma === p.ma), som = !!p.dung_som && this.suKien.some((e) => e.ma === p.dung_som);
      if (!dau) return { ma: p.ma, phan: 0 };
      const ke = this.suKien.find((e) => e.ms > dau.ms && CHUOI.some((q) => q.ma === e.ma));
      const can = som && ke ? (ke.ms - dau.ms) / 10 : p.giay * 100;
      return { ma: p.ma, phan: Math.min(1, this.soDong[i] / Math.max(1, can)) };
    });
  }

  /** Tạo nội dung các file. Phiên mô phỏng thì tên file có chữ MO_PHONG để không ai lẫn với số thật. */
  taoFile(tt: ThongTin): { ten: string; chu: string }[] {
    const { mo_phong: moPhong, emg_cho: emgCho, gsr_ho: gsrHo } = this.ngoai!, d = new Date(this.lucDau), h = (x: number) => String(x).padStart(2, '0'), so = (s: string) => (s.trim() && Number.isFinite(+s.replace(',', '.')) ? +s.replace(',', '.') : null);
    const goc = `${moPhong ? 'MO_PHONG_' : ''}arbiter_${(tt.ma || 'N0').replace(/[^\w-]/g, '_')}_${d.getFullYear()}${h(d.getMonth() + 1)}${h(d.getDate())}_${h(d.getHours())}${h(d.getMinutes())}${h(d.getSeconds())}`;
    const cao = so(tt.cao), nang = so(tt.nang), n = this.dong.length, moc = this.suKien.filter((e) => /^(P[1-7]_|PREP_P[1-7]|PROTOCOL_|BASELINE_LOCKED)/.test(e.ma));
    const giay = n > 1 ? (+this.dong[n - 1].split(',')[0] - +this.dong[0].split(',')[0]) / 1000 : 0;
    const meta = {
      schema_version: 'arbiter-bio-studio/v1.3-usb', project: 'Trọng Tài (Arbiter), khung tay đeo khớp khuỷu',
      terminology_policy: 'Chỉ ghi dấu hiệu khó chịu và điểm tự báo 0 đến 9. Không kết luận đo được đau.',
      simulated: moPhong, recovered_after_crash: this.khoi_phuc, exported_at_iso: new Date().toISOString(), session_started_at_iso: this.lucDau,
      acquisition: { source_mode: moPhong ? 'MOCK_SIMULATOR_100HZ' : 'ESP32_USB_02D', nominal_sample_rate_hz: 100, measured_sample_rate_hz: giay ? +((n - 1) / giay).toFixed(2) : 0, total_samples: n, duration_seconds: +giay.toFixed(2), emg_format: 'envelope_1khz', emg_note: 'emg_raw = 2048 + RMS 10 mẫu 1 kHz, đã bỏ nhiễu 50 Hz', gsr_note: 'gsr_raw = mV * 4095 / 3300, trung bình 20 ms', angle_note: 'góc khuỷu, 0 là duỗi thẳng' },
      sensors: { emg: 'SEN0240, GPIO1', gsr: 'Grove GSR, GPIO5', hr_spo2: 'SEN0518, 0x57, 4 giây một số', encoder: 'AS5600, 0x36', current: 'INA219, 0x40' },
      ml_labeling: { nrs_discomfort_threshold: 4 },
      protocol: '7-phase-v2-with-prep', protocol_total_sec: TONG, protocol_phases: PHA.map((p) => p.ma), protocol_sequence: CHUOI.map((p) => p.ma), protocol_events: moc.map((e) => ({ timestamp_ms: Math.round(e.ms), marker: e.ma })), phase_coverage: this.duSo(),
      subject: { subject_id: tt.ma, age: so(tt.tuoi), sex: tt.gioi || null, height_cm: cao, weight_kg: nang, bmi: cao && nang ? +(nang / (cao / 100) ** 2).toFixed(1) : null, dominant_hand: tt.tay_thuan || null, protocol_notes: tt.ghi_chu },
      sensor_setup: { emg_site: emgCho, gsr_calibration_mV_no_contact: gsrHo || null, gsr_calibration_adc_no_contact: gsrHo ? Math.round((gsrHo * 4095) / 3300) : null, as5600_attached: this.coGoc },
      annotations_summary: { total_events: this.suKien.length, events: this.suKien.map((e) => ({ timestamp_ms: Math.round(e.ms), label: e.ma })) },
    };
    const ra = [{ ten: goc + '.csv', chu: [COT, ...this.dong].join('\n') }, { ten: goc + '_metadata.json', chu: JSON.stringify(meta, null, 2) }];
    if (this.khung.length) ra.push({ ten: goc + '_khung.csv', chu: ['ms,goc,dong_mA,dien_ap_V,emg,muc,nhan', ...this.khung].join('\n') + '\n' });
    return ra;
  }
}

// ===== ĐỌC LẠI FILE 9 CỘT =====

export interface PhienCu { ten: string; giay: number[]; emg: number[]; gsr: number[]; nhip: number[]; goc: number[]; diem: number[]; pha: { ma: string; tu: number; den: number }[]; mo_phong: boolean }

/** Gộp 100 dòng thành 1 giây, giống m8_thu_file_cua_minh.py. Không phải file 9 cột thì trả về null. */
export function docPhien(ten: string, chu: string): PhienCu | null {
  const dong = chu.replace(/^\uFEFF/, '').split(/\r?\n/); if (dong[0].trim() !== COT) return null;
  const bang = dong.slice(1).filter(Boolean).map((s) => s.split(',')).filter((o) => o.length >= 9); if (bang.length < 200) return null;
  const p: PhienCu = { ten: ten.replace(/\.csv$/i, ''), giay: [], emg: [], gsr: [], nhip: [], goc: [], diem: [], pha: [], mo_phong: /^MO_PHONG_/.test(ten) };
  for (let i = 0; i + 100 <= bang.length; i += 100) {
    const d = bang.slice(i, i + 100), tb = (c: number) => d.reduce((t, o) => t + +o[c], 0) / 100, t = i / 100;
    p.giay.push(t); p.emg.push(tb(1) - 2048); p.gsr.push(tb(2)); p.nhip.push(+d[99][3]); p.goc.push(tb(5)); p.diem.push(Math.max(...d.map((o) => +o[7])));
    for (const o of d) for (const m of o[8].split('|')) if (/^(P[1-7]_(?!EARLY)|PREP_|PROTOCOL_(STOP|DONE))/.test(m)) { const c = p.pha[p.pha.length - 1]; if (c) c.den = t; if (!m.startsWith('PROTOCOL')) p.pha.push({ ma: m, tu: t, den: bang.length / 100 }); }
  }
  return p;
}
