// CANH.TS - Cảnh 3D: một studio dài có 3 chỗ đặt vật. Đổi màn là máy quay trượt sang chỗ khác.
//   khung tay (hầu hết các màn). Ở đây KHUNG LÀ BIỂU ĐỒ: góc trên cung là góc khuỷu, độ xa tâm là dòng điện
//   quả đồi học máy (màn AI), bàn mạch (màn Wiring)
// Kéo chuột trên nền để xoay, lăn chuột để phóng to, bấm đúp để về chỗ cũ.

import * as T from 'three';
import { chuanBi, traMau, type BoiCanh, type Luot } from '../luat/co_che.ts';
import { so } from '../luat/giai_thich.ts';
import type { Kho, Man } from '../nguon/kho.ts';
import { BanMach } from './ban_mach.ts';
import { DoiHocMay } from './doi_hoc_may.ts';
import { CHOT_A, Dai, KhungTay, VANH, banKinh, cucTo, ngatDai, rad, taoVach, taoVanh } from './hinh.ts';
import { BANG, DONG_MAX, MAU, NHIN, NHIN_AI, NHIN_TACH, TRAM, TamPhu, VL_HIEN, VL_NHOE, VL_PHONG, phongDen, taoVlTam, vatLieu } from './kieu_dung.ts';
import { LoXo, chamDan, haiDau, itChuyenDong, kep, tron } from './loxo.ts';

const phang = (op = 1): T.MeshBasicMaterial => new T.MeshBasicMaterial({ transparent: true, opacity: op, side: T.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
const RAP_GIAY = 2.5;           // giây: đoạn ráp khung lúc mở web
const DIEM_MAX = 2.6e6;         // hình 3D không quá chừng này điểm ảnh (Full HD là 2,07 triệu), để TV 4K vẫn mượt. Chữ luôn nét theo màn hình
/** Màn nào thì khung làm biểu đồ, có các dải số liệu quanh khuỷu. Màn khác chỉ có khung. */
const CO_SO_LIEU: Man[] = ['live', 'baseline', 'replay', 'arm'];
/** Màn nào thì vẽ tầm tập trên vành góc. */
const CO_TAM: Man[] = ['arm', 'ai', 'setup'];
/** Vạch EMG phồng ra nhiều nhất chừng này mm. Không có trần thì lúc nhiễu lớn vạch rộng cả nghìn mm, phủ đen màn hình. */
const PHONG_MAX = 26;
export interface Nhan { x: number; y: number; z?: number; chu?: string; mo?: number }

export class Canh {
  R: T.WebGLRenderer;
  rap = itChuyenDong() ? 1 : 0;
  gocVe = 20;                    // góc đang vẽ khung (độ)
  cham = { x: 0, y: 0 };         // chấm đang đo, toạ độ trong cảnh
  W = 1; H = 1;

  private sc = new T.Scene();
  private cam = new T.PerspectiveCamera(20, 1, 10, 9000);
  khung = new KhungTay();
  doi = new DoiHocMay();
  mach = new BanMach();
  private vanh = taoVanh();
  private vach!: T.Mesh;
  private soLieu = new T.Group();
  private ve = { dai: phang(), song: phang(), cu: phang(), du: phang(), vung: phang(), vach: phang(), cham: phang(), kim: phang(), emg: phang(), emgCu: phang(), vong: phang(), mau: phang(), daiKia: phang(), dung: phang(), tam: phang(), tamHM: phang() };
  private d = {
    vong: [0, 1, 2, 3].map(() => new Dai(120, this.ve.vong, 3)),
    dai: new Dai(260, this.ve.dai, 4), daiKia: new Dai(260, this.ve.daiKia, 3.6), daiThem: new Dai(2600, this.ve.dai, 4), cu: new Dai(9000, this.ve.cu, 5), du: new Dai(9000, this.ve.du, 6), song: new Dai(9000, this.ve.song, 7),
    mau: new Dai(16000, this.ve.mau, 5.5), vung: [new Dai(90, this.ve.vung, 2.7), new Dai(90, this.ve.vung, 2.7)], kim: new Dai(1, this.ve.kim, 8), dung: new Dai(8, this.ve.dung, 9), tam: new Dai(130, this.ve.tam, 2.7), tamHM: new Dai(130, this.ve.tamHM, 2.9),
    emg: new Dai(700, this.ve.emg, 9), emgCu: new Dai(700, this.ve.emgCu, 8.5),
  };
  private chamLuoi = new T.Mesh(new T.CircleGeometry(1, 40), this.ve.cham);
  private vl = vatLieu();
  private moiTruong: T.Texture;
  private den = new T.DirectionalLight('#ffffff', 1.55);
  private phong: T.Mesh; private vlPhong: T.ShaderMaterial;
  private denBong = new T.OrthographicCamera(-620, 620, 620, -620, 10, 4000);
  private bongTho: T.WebGLRenderTarget; private bongXa: T.WebGLRenderTarget; private tamBong: T.WebGLRenderTarget;
  private vlBong = new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide });
  private dich!: T.WebGLRenderTarget;
  private phu = new TamPhu();
  private mNhoe = taoVlTam(VL_NHOE, { anh: { value: null }, buoc: { value: new T.Vector2() } });
  private mHien = taoVlTam(VL_HIEN, { a: { value: null } });
  private may: LoXo;             // máy quay: az, el, ln rong, ln fov, kx, ky, tx, ty, mo, rồi 5 số của trục thời gian
  private chuot = new LoXo([0, 0], 4);
  private xoay = new LoXo([0, 0, 0], 11);     // người xem tự xoay: thêm mấy độ ngang, mấy độ dọc, phóng to (ln)
  private manCu: Man;
  private dayDu = new LoXo([0], 7);   // 0 = dải của chiều gập, 1 = dải của chiều duỗi
  private tamVe = new LoXo([0, 90, 0, 90], 9);      // tầm tập đang vẽ: người đặt [duỗi, gập], học máy cho phép [duỗi, gập]
  private hienSo = new LoXo([1], 6);        // màn không cần số liệu quanh khung thì cất các dải đi
  private tach = new LoXo([0], 5.5, 0.9);   // màn Arm: 0 là đã ráp, 1 là tách rời
  private truoc = 0;
  private xong = false;
  dem: number[] = [];
  /** Độ nét của hình: 1 là đủ nét. Máy yếu hoặc chạy pin mà vẽ không kịp thì tự hạ dần, để chuyển động vẫn mượt. Chữ và số không bị ảnh hưởng. */
  net = 1; private cham_tu = 0; private muot_tu = 0; private daThuLai = false;

  constructor(private canvas: HTMLCanvasElement, private kho: Kho) {
    this.R = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.R.shadowMap.enabled = true; this.R.shadowMap.autoUpdate = false; this.R.shadowMap.type = T.PCFShadowMap; this.R.toneMapping = T.NoToneMapping; this.R.outputColorSpace = T.LinearSRGBColorSpace;
    this.moiTruong = phongDen(this.R);
    // Laptop ngủ rồi thức, hoặc card đồ họa tự khởi động lại: ánh sáng phản chiếu bị mất, phải dựng lại, không thì khung tối đen
    canvas.addEventListener('webglcontextrestored', () => { this.moiTruong = phongDen(this.R); this.doiCo(); });
    const n = kho.man === 'ai' && !kho.xem_cach_tinh ? NHIN_AI : NHIN[kho.man]; this.manCu = kho.man;
    this.may = new LoXo([n.az, n.el, Math.log(n.rong), Math.log(n.fov), n.kx, n.ky, n.tx, n.ty, n.mo, 0, 0, 1, 1, 0], 5.2);

    this.den.castShadow = true; this.den.shadow.mapSize.set(2048, 2048); this.den.shadow.radius = 3.2; this.den.shadow.normalBias = 1.2; this.den.shadow.bias = -0.0006;
    Object.assign(this.den.shadow.camera, { left: -470, right: 470, top: 470, bottom: -470, near: 300, far: 2600 });
    this.doi.nhom.position.x = TRAM.doi; this.mach.nhom.position.x = TRAM.mach;
    this.sc.add(this.den, this.den.target, this.khung.nhom, this.vanh, this.soLieu, this.doi.nhom, this.mach.nhom);

    // Phông giấy sau lưng vật
    const rt = (n: number) => new T.WebGLRenderTarget(n, n, { depthBuffer: true });
    this.bongTho = rt(1024); this.bongXa = rt(512); this.tamBong = rt(512);
    this.vlPhong = new T.ShaderMaterial({ vertexShader: VL_PHONG.dinh, fragmentShader: VL_PHONG.manh, uniforms: { rong: { value: 1 }, xa: { value: this.bongXa.texture }, den: { value: new T.Matrix4() }, giua: { value: new T.Vector3() }, sang: { value: new T.Color('#dce1e4') }, toi: { value: new T.Color('#a3acb1') } } });
    this.phong = new T.Mesh(new T.PlaneGeometry(12000, 8000), this.vlPhong);
    this.sc.add(this.phong);

    this.vach = taoVach(this.ve.vach); this.vach.renderOrder = 3;
    this.soLieu.add(this.vach, this.chamLuoi); this.chamLuoi.position.z = 10;
    const them = (x: Dai | Dai[], thuTu: number) => [x].flat().forEach((q) => { q.luoi.renderOrder = thuTu; this.soLieu.add(q.luoi); });
    const d = this.d; them(d.vong, 4); them(d.vung, 3); them(d.daiKia, 5); them(d.dai, 5); them(d.daiThem, 5); them(d.mau, 6); them(d.cu, 6); them(d.du, 7); them(d.song, 8); them(d.kim, 9); them(d.dung, 9); them(d.tam, 5); them(d.tamHM, 6); them(d.emgCu, 9); them(d.emg, 10);
    this.chamLuoi.renderOrder = 12;
    this.ngheChuot();
    addEventListener('resize', () => this.doiCo());
  }

  /** Kéo trên nền để xoay, lăn chuột để phóng to, bấm đúp để về chỗ cũ. Kéo trên chữ, trên nút thì không tính. */
  private ngheChuot(): void {
    const nen = (e: Event) => (e.target as HTMLElement).classList?.contains('nen-chu') && this.kho.man !== 'replay' && !this.kho.phien_cu;
    let keo = false, x = 0, y = 0;
    addEventListener('pointermove', (e) => {
      if (!keo) { this.chuot.toi([e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]); return; }
      const [a, b, c] = this.xoay.dich, goc = NHIN[this.kho.man];
      this.xoay.toi([kep(a - (e.clientX - x) * 0.32, -82 - goc.az, 82 - goc.az), kep(b + (e.clientY - y) * 0.25, -18 - goc.el, 72 - goc.el), c]); x = e.clientX; y = e.clientY;
    });
    addEventListener('pointerdown', (e) => { if (e.button === 0 && nen(e)) { keo = true; x = e.clientX; y = e.clientY; document.documentElement.classList.add('dang-xoay'); } });
    for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { keo = false; document.documentElement.classList.remove('dang-xoay'); });
    addEventListener('dblclick', (e) => { if (nen(e)) this.veChoCu(); });
    addEventListener('wheel', (e) => { if (!nen(e)) return; const [a, b, c] = this.xoay.dich; this.xoay.toi([a, b, kep(c + e.deltaY * 0.0008, -0.75, 0.35)]); }, { passive: true });
  }
  veChoCu(): void { this.xoay.toi([0, 0, 0]); }
  get daXoay(): boolean { return this.xoay.dich.some((x) => Math.abs(x) > 0.01); }

  async tai(): Promise<void> {
    await this.khung.tai(new URL('khung_v2.bin', document.baseURI).href);
    this.khung.chiTiet.forEach((c) => { c.luoi.material = this.vl[c.vl]; });
    this.vanh.material = this.vl.vanh;
    this.khung.khoi.gia.visible = false;          // giá thử không phải khung tay, để ngoài cho dễ nhìn
    this.sc.environment = this.moiTruong; this.sc.environmentIntensity = 0.56;
    this.doiCo(); this.capNhatMay(0); this.capNhatKhung(0); this.capNhatSoLieu(0); this.doi.capNhat(0, this.kho.sl); this.mach.capNhat(0, this.kho);
    // Vẽ thử cả 3 chỗ để card đồ họa dịch sẵn chương trình vẽ, lúc đổi màn không khựng
    const cu = [...this.may.x]; for (const x of [TRAM.doi, TRAM.mach, TRAM.khung]) { this.may.x[6] = x; this.datMay(); this.veHinh(); } this.may.x = cu; this.datMay();
  }
  /** Bắt đầu chạy: khung ráp lại. Gọi khi mọi thứ đã tải và vẽ thử xong. */
  batDau(): void { if (this.xong) return; this.xong = true; requestAnimationFrame((t) => { this.truoc = t; this.vong(t); }); }
  boQuaRap(): void { if (this.rap < 1) this.rap = Math.max(this.rap, 0.86); }

  private doiCo(): void {
    this.W = innerWidth; this.H = innerHeight;
    const ti = Math.min(devicePixelRatio, 1.5, Math.sqrt(DIEM_MAX / (this.W * this.H))) * this.net;
    this.R.setPixelRatio(ti); this.R.setSize(this.W, this.H, false);
    this.dich?.dispose();
    this.dich = new T.WebGLRenderTarget(Math.round(this.W * ti), Math.round(this.H * ti), { samples: 4, colorSpace: T.SRGBColorSpace, resolveDepthBuffer: false, resolveStencilBuffer: false });   // 8 bit, không gộp độ sâu: nhẹ máy
    this.cam.aspect = this.W / this.H;
  }
  /** 1 u tính ra mấy điểm ảnh: 1/100 bề ngang màn hình 16:9, giống --u trong CSS. */
  get u(): number { return Math.min(this.W / 100, (this.H * 1.7778) / 100); }
  /** Khung đang to nhỏ thế nào so với màn Live. Chữ số trên vành to nhỏ theo. */
  get tiLe(): number { return (NHIN.live.rong * Math.max(1, 1.66 / (this.W / this.H))) / Math.exp(this.may.x[2] + this.xoay.x[2]); }

  private vong = (t: number): void => {
    requestAnimationFrame(this.vong);
    const dtThat = t - this.truoc, dt = Math.min(0.05, dtThat / 1000); this.truoc = t;
    this.dem.push(dtThat); if (this.dem.length > 600) this.dem.shift();
    this.xemMayKhongKip(dtThat, t);
    if (this.rap < 1) this.rap = Math.min(1, this.rap + dt / RAP_GIAY);
    this.kho.buoc(this.rap < 0.8 ? 0 : dt);
    if (this.manCu !== this.kho.man) { this.manCu = this.kho.man; this.veChoCu(); }
    this.capNhatMay(dt); this.capNhatKhung(dt); this.capNhatSoLieu(dt); this.doi.capNhat(dt, this.kho.sl); this.mach.capNhat(dt, this.kho);
    this.veHinh();
    this.khiVe(dt);
  };
  /** Vẽ chậm suốt 2 giây thì hạ độ nét: dưới 45 hình mỗi giây còn 0,8; dưới 25 còn 0,64 (nét vẽ hơi nhòe); dưới 12 còn 0,4 (máy không có card đồ họa). Đổi tab hay máy ngủ thì không tính. */
  private xemMayKhongKip(dt: number, t: number): void {
    if (dt > 1000 || this.rap < 1) { this.cham_tu = 0; return; }
    let tong = 0, n = 0; for (let i = this.dem.length - 1; i >= 0 && tong < 1200 && n < 60; i--) { tong += this.dem[i]; n++; }
    const tb = tong / n, san = tb > 80 ? 0.4 : tb > 40 ? 0.64 : 0.8;
    // Đã hạ mà chạy mượt suốt 20 giây thì thử trả lại độ nét, đúng một lần: có thể lúc nãy máy chỉ bận tạm thời
    if (this.net === 1 || this.daThuLai || tb > 1000 / 55) this.muot_tu = 0; else if (!this.muot_tu) this.muot_tu = t; else if (t - this.muot_tu > 20000) { this.daThuLai = true; this.net = 1; this.doiCo(); }
    if (tb < 1000 / 45) this.cham_tu = 0; else if (!this.cham_tu) this.cham_tu = t; else if (t - this.cham_tu > 2000 && this.net > san + 0.01) { this.net = tb > 80 ? san : Math.max(san, this.net * 0.8); this.cham_tu = 0; this.doiCo(); }
  }
  /** Đầu mới nhất của dải EMG, để ghim chỉ đúng chỗ. */
  get diemEmg(): { x: number; y: number } { if (this.kho.cho_emg === 'bap_tay') return { x: -38, y: 84 }; const a = rad(this.gocVe), y = -84 * 0.86 - 8; return { x: -34 * Math.cos(a) - y * Math.sin(a), y: -34 * Math.sin(a) + y * Math.cos(a) }; }
  /** Phần chữ (DOM) móc vào đây để chạy cùng nhịp với hình. */
  khiVe: (dt: number) => void = () => {};

  private capNhatMay(dt: number): void {
    const xemPhien = this.kho.man === 'replay' && !!this.kho.phien_cu, n = this.kho.man === 'arm' && this.kho.tach ? NHIN_TACH : this.kho.man === 'ai' && !this.kho.xem_cach_tinh ? NHIN_AI : NHIN[xemPhien ? 'signals' : this.kho.man], ti = this.W / this.H, rong = n.rong * Math.max(1, 1.66 / ti);
    // Trục thời gian đặt theo màn hình (u), đổi ra mm trong cảnh theo góc nhìn của màn Replay
    const B = BANG, r = NHIN.replay, u = this.u, mm = (r.rong * Math.max(1, 1.66 / ti)) / this.H;
    const bx = (B.trai * u - r.kx * this.W) * mm, by = -(this.H - B.day * u - r.ky * this.H) * mm, dich = [bx, by, (this.W - (B.trai + B.phai) * u) * mm, B.cao * u * mm, -(this.H - B.emg * u - r.ky * this.H) * mm];
    // Khung nặng ở góc thấp thì chỗ phồng vọt xuống dưới, chạm hàng chữ cuối màn hình: máy quay lùi lại vừa đủ để thấy hết
    const lui = this.kho.nay.nang && this.kho.man === 'live' ? Math.min(rong * 1.22, -this.dayPhong / (0.915 - n.ky)) : 0;
    this.may.toi([n.az, n.el, Math.log(Math.max(rong, lui)), Math.log(n.fov), n.kx, n.ky, n.tx, n.ty, n.mo, ...dich]);
    if (dt === 0 || this.may.x[8] < 0.004) for (let i = 0; i < 5; i++) { this.may.x[9 + i] = dich[i]; this.may.v[9 + i] = 0; }
    this.may.buoc(dt); this.chuot.buoc(dt); this.xoay.buoc(dt);
    this.hienSo.toi([CO_SO_LIEU.includes(this.kho.man) && !xemPhien && !this.kho.tach ? 1 : 0]); this.hienSo.buoc(dt);
    this.tach.toi([this.kho.man === 'arm' && this.kho.tach ? 1 : 0]); this.tach.buoc(dt);
    this.datMay();
  }
  private datMay(): void {
    const [az, el, lr, lf, kx, ky, tx, ty, mo] = this.may.x, tu = 1 - kep(mo), fov = Math.exp(lf), xa = Math.exp(lr + this.xoay.x[2] * tu) / 2 / Math.tan(rad(fov) / 2), vao = 1 - chamDan(this.rap);
    const azT = az + (this.chuot.x[0] * 5 + this.xoay.x[0]) * tu - vao * 26, a = rad(azT), e = rad(el + (this.xoay.x[1] - this.chuot.x[1] * 3) * tu + vao * 8);
    this.cam.fov = fov; this.cam.position.set(tx + Math.sin(a) * Math.cos(e) * xa, ty + Math.sin(e) * xa, Math.cos(a) * Math.cos(e) * xa);
    this.cam.near = Math.max(10, xa - 1500); this.cam.far = xa + 4200; this.cam.up.set(0, 1, 0); this.cam.lookAt(tx, ty, 0);
    this.cam.setViewOffset(this.W, this.H, -(kx - 0.5) * this.W, -(ky - 0.5) * this.H, this.W, this.H);
    this.cam.updateMatrixWorld();
    // Đèn và phông giấy đi theo chỗ đang nhìn. Xoay nhiều thì phông xoay theo và lùi ra, để không cắt vào vật
    this.den.position.set(tx - 560, 760, 1050); this.den.target.position.set(tx, 0, 0); this.den.target.updateMatrixWorld();
    this.denBong.position.set(tx - 420, 470, 900); this.denBong.lookAt(tx, 0, 0); this.denBong.updateMatrixWorld();
    const q = rad(azT - kep(azT, -40, 40)), lui = 215 + Math.abs(Math.sin(q)) * 330 - kep(mo) * 98;
    this.phong.rotation.y = q; this.phong.position.set(tx - Math.sin(q) * lui, 0, -Math.cos(q) * lui);
    const pu = this.vlPhong.uniforms; (pu.giua.value as T.Vector3).set(this.phong.position.x + 20, 70, this.phong.position.z); pu.rong.value = (Math.exp(lr) / 770) * (1 + kep(mo) * 0.7);
    (pu.den.value as T.Matrix4).multiplyMatrices(this.denBong.projectionMatrix, this.denBong.matrixWorldInverse);
  }

  private capNhatKhung(dt: number): void {
    const k = this.kho, n = k.nay, l = k.luot.so_lieu, ph = k.man === 'replay' ? k.phien_cu : null;
    let g = n.goc;
    if (ph) g = ph.goc[Math.min(ph.goc.length - 1, Math.floor(k.gio_phien))];
    else if (!k.dungTayAo && (k.nguon !== 'truc_tiep' || k.man === 'replay')) {        // giữa hai số đo thì vẽ nối thẳng, cho khung đi êm
      const s = l.goc[n.i + 1], q = kep((n.t - l.giay[n.i]) / ((l.giay[n.i + 1] ?? 0) - l.giay[n.i] || 1));
      if (Number.isFinite(s)) g = tron(n.goc, s, q);
    } else if (Number.isFinite(g)) g = this.gocVe + (g - this.gocVe) * (1 - Math.exp(-dt / 0.02));
    if (Number.isFinite(g)) this.gocVe = Math.min(150, Math.max(-20, g));
    this.khung.datGoc(this.gocVe);
    const T1 = this.tach.x[0]; this.khung.rap(itChuyenDong() && T1 < 0.01 ? 1 : this.rap); if (T1 > 0.005) this.khung.tachRoi(T1);
    const hien = chamDan(kep((this.rap - 0.45) / 0.5)) * (1 - chamDan(T1));
    this.vanh.rotation.z = rad(-(1 - hien) * 70); this.vanh.visible = hien > 0.01;
    this.vanh.scale.setScalar(0.9 + 0.1 * hien);
    for (const m of [this.vach, ...this.d.vung.map((q) => q.luoi)]) { m.rotation.z = this.vanh.rotation.z; m.scale.setScalar(this.vanh.scale.x); }      // vạch in trên vành nên đi cùng vành
  }

  /** Các dải số liệu quanh khuỷu. mo = 0: nằm trên cung. mo = 1: trải thẳng ra trục thời gian (Replay). */
  private capNhatSoLieu(dt: number): void {
    const { kho, d } = this, n = kho.nay, bc = kho.bc, mo = kep(this.may.x[8]), l = kho.luot.so_lieu, hien = chamDan(kep((this.rap - 0.6) / 0.4));
    this.soLieu.visible = hien > 0.01;
    const b = kho.man === 'replay' && kho.ca_luot ? kho.ca_luot : n.b;
    this.dayDu.toi([n.chieu === 'gap' ? 0 : 1]); this.dayDu.buoc(dt);

    // Vòng tròn mảnh cho 0, 1, 2, 3 A: thước đo của độ xa tâm
    d.vong.forEach((q, I) => { const p: number[] = []; for (let i = 0; i <= 100; i++) p.push(...cucTo(tron(0, this.kho.man === 'arm' ? 123 : 110, i / 100) * hien, banKinh(I))); q.net(mo > 0.98 ? [] : p, I === 0 ? 0.9 : 0.6); });

    if (bc) {
      const [a, z] = [bc.goc_duoi, bc.goc_gap], k = this.dayDu.x[0];
      const mauO = (g: number) => tron(traMau('gap', g, bc.mau), traMau('duoi', g, bc.mau), k), p: number[] = [];
      const du = Number.isFinite(mauO((a + z) / 2));
      if (du && mo < 0.98) for (let i = 0; i <= 200; i++) { const g = tron(a, tron(a, z, hien), i / 200), m = mauO(g); p.push(...cucTo(g, banKinh(m - bc.nguong)), ...cucTo(g, banKinh(m + bc.nguong))); }
      d.dai.haiMep(p);
      // Baseline: thấy cả hai dải. Chiều đang chạy thì đậm, chiều kia thì mờ
      const kia: number[] = [], c2 = n.chieu === 'gap' ? 'duoi' : 'gap';
      if (kho.man === 'baseline' && bc.mau[c2]) for (let i = 0; i <= 200; i++) { const g = tron(a, z, i / 200), m = traMau(c2, g, bc.mau); kia.push(...cucTo(g, banKinh(m - bc.nguong)), ...cucTo(g, banKinh(m + bc.nguong))); }
      d.daiKia.haiMep(kia); this.dauDai = { gap: traMau('gap', z, bc.mau), duoi: traMau('duoi', z, bc.mau), g: z };
      [[Math.max(0, a - 1), a + 15], [z - 15, z + 0.5]].forEach(([g0, g1], j) => { const q: number[] = [], r0 = VANH.ngoai - 8, r1 = VANH.ngoai - 1; for (let g = g0; g < g1 - 0.9; g += 1.15) { const a = cucTo(g, r0), z = cucTo(g + 0.95, r1), a2 = cucTo(g + 0.42, r0), z2 = cucTo(g + 1.37, r1); q.push(...a, ...a, ...a, ...a2, ...z, ...z2, ...z2, ...z2); } d.vung[j].haiMep(q); });
    } else { this.dauDai = null; d.daiKia.haiMep([]); d.dai.haiMep([]); d.vung.forEach((q) => q.haiMep([])); }

    this.veCacLuotMau();
    if (b && bc) this.veNet(b, bc, n.i, mo); else { this.veTho(l, n.i); d.cu.net([], 1); d.du.haiMep([]); d.daiThem.haiMep([]); }

    // Chấm và kim: số đang đo, đúng dòng mới nhất
    const I = Number.isFinite(n.dong) && !n.dung_yen ? n.dong : bc ? tron(traMau('gap', this.gocVe, bc.mau), traMau('duoi', this.gocVe, bc.mau), this.dayDu.x[0]) : 0;
    const [cx, cy] = this.chuyen(Number.isFinite(n.goc) ? this.gocVe : this.gocVe, Number.isFinite(I) ? I : 0, n.t, mo, 1);
    this.cham = { x: cx, y: cy };
    this.chamLuoi.position.x = cx; this.chamLuoi.position.y = cy; this.chamLuoi.scale.setScalar((n.nang ? 8 : 5.6) * hien * (n.dung_yen ? 1 - mo : 1) + 1e-4);
    const [k0, k1] = [cucTo(this.gocVe, 247), [cx, cy]];
    d.kim.net(mo > 0.6 ? [] : [k0[0], k0[1], k1[0], k1[1]], 1.5);

    // Tầm tập: dải xám là tầm người đặt, dải đậm là tầm học máy đang cho phép. Hai tam giác là hai đầu sẽ dừng
    const hai: number[] = [], tam: number[] = [], hm: number[] = [], coDung = CO_TAM.includes(kho.man) && !kho.tach && !kho.xem_cach_tinh && mo < 0.5 && kho.daDo;
    const cung = (g0: number, g1: number, r0: number, r1: number, m: number[]) => { for (let i = 0; i <= 120; i++) { const g = tron(g0, g1, i / 120); m.push(...cucTo(g, r0), ...cucTo(g, r1)); } };
    this.tamVe.toi([...kho.tam, ...kho.tamHM]); if (dt === 0) this.tamVe.nhay([...kho.tam, ...kho.tamHM]); this.tamVe.buoc(dt); const [a0, a1, b0, b1] = this.tamVe.x;
    if (coDung) { cung(a0, a1, VANH.trong - 9, VANH.trong - 2.5, tam); cung(b0, b1, VANH.trong - 9, VANH.trong - 2.5, hm); }
    d.tam.haiMep(tam); d.tamHM.haiMep(hm);
    if (coDung) for (const gd of [b0, b1]) { const t1 = cucTo(gd, VANH.trong - 11), t2 = cucTo(gd - 2.2, VANH.trong - 23), t3 = cucTo(gd + 2.2, VANH.trong - 23); if (hai.length) ngatDai(hai, ...t1); hai.push(...t1, ...t1, ...t2, ...t3); }
    d.dung.haiMep(hai);
    this.veEmg(l, n.i, mo, hien);
  }

  private dayPhong = 0;       // chỗ thấp nhất của phần phồng đang vẽ (mm, âm là ở dưới khuỷu)
  private dauDai: { gap: number; duoi: number; g: number } | null = null;    // đầu trên của hai dải, để ghi chữ gập và duỗi
  private get bang() { const [x, y, w, h, emg] = this.may.x.slice(9); return { x, y, w, h, emg }; }
  /** Một số đo nằm ở đâu: trên cung, trên trục thời gian, hoặc đang bay giữa hai chỗ. */
  private chuyen(g: number, I: number, t: number, mo: number, kiem = 0): [number, number] {
    const [px, py] = cucTo(g, banKinh(I));
    if (mo <= 0.001) return [px, py];
    const T0 = this.kho.doDai || 1, k = haiDau(kep(mo * 1.5 - (kiem ? 0.25 : 0.5 * (t / T0)))), B = this.bang;
    return [tron(px, B.x + (t / T0) * B.w, k), tron(py, B.y + (Math.min(I, DONG_MAX) / DONG_MAX) * B.h, k)];
  }

  private veNet(b: NonNullable<Kho['ca_luot']>, bc: BoiCanh, i: number, mo: number): void {
    const { d, kho } = this, n = b.giay.length, song: number[] = [], cu: number[] = [], du: number[] = [], them: number[] = [];
    this.dayPhong = 0;
    const chieu = kho.nay.chieu, xemLai = kho.man === 'replay' || mo > 0.5;
    const hong = (j: number) => b.chieu[j] === 'giu' || !Number.isFinite(b.goc[j]) || !Number.isFinite(b.dong_muot[j]), dau = (j: number) => b.tu_luc_chay[j] < 0.42;
    // Trên khung: lần chạy gần nhất vẽ đậm, lần trước vẽ mờ. Trên trục thời gian: phần đã qua đậm, phần chưa tới mờ
    let dauDoan = Math.min(i, n - 1); while (dauDoan > 0 && b.chieu[dauDoan] === 'giu') dauDoan--; while (dauDoan > 0 && b.chieu[dauDoan - 1] === chieu) dauDoan--;
    const them1 = (m: number[], p: [number, number]) => { m.push(...p); }, ngat = (m: number[]) => { if (m.length && !Number.isNaN(m[m.length - 1])) m.push(NaN, NaN); };
    let dutDai = true, dutDu = true;
    for (let j = 0; j < n; j++) {
      if (hong(j) || (dau(j) && mo < 0.4)) { ngat(song); ngat(cu); dutDai = dutDu = true; continue; }
      const p = this.chuyen(b.goc[j], b.dong_muot[j], b.giay[j], mo);
      if (xemLai) { if (j <= i && !dau(j)) { them1(song, p); ngat(cu); } else { them1(cu, p); if (j > i) ngat(song); } }
      else if (j <= i && j >= dauDoan) them1(song, p); else if (j < dauDoan && b.chieu[j] !== chieu) them1(cu, p);
      const m = traMau(b.chieu[j], b.goc[j], bc.mau), tren = this.chuyen(b.goc[j], m + bc.nguong, b.giay[j], mo);
      if (mo > 0.02) { const duoi = this.chuyen(b.goc[j], m - bc.nguong, b.giay[j], mo); if (dutDai) ngatDai(them, ...duoi); them.push(...duoi, ...tren); dutDai = false; }
      if (dau(j) || (j > i && !xemLai) || (j > i && xemLai)) { dutDu = true; continue; }
      // Chỗ phồng ra: khung nặng hơn bình thường
      const cao = b.khung_nang[j] ? this.chuyen(b.goc[j], Math.max(b.dong_muot[j], m + bc.nguong), b.giay[j], mo) : tren;
      if (dutDu) ngatDai(du, ...tren); du.push(...tren, ...cao); dutDu = false; if (b.khung_nang[j]) this.dayPhong = Math.min(this.dayPhong, cao[1]);
    }
    // Khung đứng im thì mọi điểm trùng một góc: vẽ thành hình chuông, chân liền với dải
    let lucIm = -1; for (let j = 0; j <= Math.min(i, n - 1); j++) if (b.dung_im[j] && !hong(j)) lucIm = j;
    if (lucIm >= 0 && mo < 0.5) {
      const g = b.goc[lucIm], m = traMau(b.chieu[lucIm], g, bc.mau), I = Math.max(...b.dong_muot.slice(Math.max(0, lucIm - 60), lucIm + 1).filter(Number.isFinite), m), co = 1 - mo * 2, chan = banKinh(m + bc.nguong);
      for (let k = 0; k <= 36; k++) { const x = -1 + k / 18, y = tron(chan, banKinh(I) + 3, (1 - x * x) ** 2 * co), p0 = cucTo(g + x * 5.2, chan); if (!k) ngatDai(du, ...p0); du.push(...p0, ...cucTo(g + x * 5.2, y)); }
      this.dayPhong = Math.min(this.dayPhong, cucTo(g, banKinh(I) + 9)[1]);
    }
    d.song.net(song, tron(3.6, 4.2, mo)); d.cu.net(cu, tron(2.4, 3, mo)); d.du.haiMep(du); d.daiThem.haiMep(them);
  }

  /** Chưa có đường mẫu: chỉ vẽ nét đang đo, không so sánh gì. */
  private veTho(l: Luot, i: number): void {
    const p: number[] = [];
    if (i > 2) { const b = chuanBi({ giay: l.giay.slice(0, i + 1), chieu: l.chieu.slice(0, i + 1), goc: l.goc.slice(0, i + 1), dong_A: l.dong_A.slice(0, i + 1), emg: l.emg.slice(0, i + 1) });
      for (let j = 0; j <= i; j++) if (b.chieu[j] === 'giu' || b.tu_luc_chay[j] < 0.42 || !Number.isFinite(b.goc[j]) || !Number.isFinite(b.dong_muot[j])) p.push(NaN, NaN); else p.push(...cucTo(b.goc[j], banKinh(b.dong_muot[j]))); }
    this.d.song.net(p, 3.6);
  }

  /** Baseline: từng lượt thả lỏng là một nét mảnh. Càng nhiều nét thì dải bình thường càng chắc. */
  private mauCu: unknown[] = []; 
  private veCacLuotMau(): void {
    const { kho, d } = this, ds = kho.man === 'baseline' ? kho.cacLuotMau() : [];
    if (ds.length === this.mauCu.length && ds.every((x, i) => x === this.mauCu[i])) return;
    this.mauCu = ds; const p: number[] = [];
    for (const l of ds) {
      const b = chuanBi(l), buoc = Math.max(1, Math.floor(l.giay.length / 700));
      for (let j = 0; j < l.giay.length; j += buoc) { if (l.chieu[j] === 'giu' || b.tu_luc_chay[j] < 0.42 || !Number.isFinite(l.goc[j]) || !Number.isFinite(b.dong_muot[j])) { if (p.length && !Number.isNaN(p[p.length - 1])) p.push(NaN, NaN); } else p.push(...cucTo(l.goc[j], banKinh(b.dong_muot[j]))); }
      p.push(NaN, NaN);
    }
    d.mau.net(p, 0.9);
  }

  /** EMG chạy dọc bắp tay hoặc cẳng tay, đúng chỗ dán. Cơ càng gồng thì dải càng phồng. */
  private veEmg(l: { giay: number[]; emg: number[] }, i: number, mo: number, hien: number): void {
    const nghi = this.kho.emgNghiVe, p: number[] = [], cang = this.kho.cho_emg === 'cang_tay', T0 = this.kho.doDai || 1, B = this.bang;
    const het = l.giay.length - 1, m = Math.min(60, het), buoc = m > 1 ? (l.giay[het] - l.giay[het - m]) / m || 0.05 : 0.05, a = rad(this.gocVe);
    const lan = (q: number) => { const j = Math.floor(q), x = l.emg[Math.max(0, j)], y = l.emg[Math.min(j + 1, i)]; return q < 0 ? 0.8 : tron(Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0, q - j) / nghi; };
    // Mỗi vạch là 0,05 giây. Vạch mới nhất nằm gần khuỷu, các vạch cũ trôi dần ra xa
    const VACH = 0.05, le = ((this.kho.nay.t / VACH) % 1) * 3, moi = (l.giay[i] ?? 0) - ((this.kho.nay.t / VACH) % 1) * VACH;
    if (mo < 0.98 && i >= 0) for (let j = 0; j < 64; j++) {
      const v = lan(i - ((l.giay[i] ?? 0) - (moi - j * VACH)) / buoc), y0 = 60 + j * 3 + le, mep = kep(Math.min(j + 1, 64 - j) / 7), w = (1 + Math.min(PHONG_MAX, Math.max(0, v - 0.5) * 4.6)) * (0.35 + 0.65 * mep) * hien * (1 - mo), d1 = 0.95;
      const goc4: [number, number][] = [[-38 - w, y0 - d1], [-38 + w, y0 - d1], [-38 - w, y0 + d1], [-38 + w, y0 + d1]];
      const q = goc4.map(([x, y]) => { if (!cang) return [x, y]; const yy = -y * 0.86 - 8; return [(x + 4) * Math.cos(a) - yy * Math.sin(a), (x + 4) * Math.sin(a) + yy * Math.cos(a)]; });
      p.push(...q[0], ...q[0], ...q[0], ...q[1], ...q[2], ...q[3], ...q[3], ...q[3]);
    }
    this.d.emg.haiMep(p);
    // Màn Replay: cả lượt trên hàng thứ hai của trục thời gian
    const q: number[] = [];
    if (mo > 0.3) { const k = haiDau((mo - 0.3) / 0.7), n = l.giay.length, buocJ = Math.max(1, Math.floor(n / 600)); for (let j = 0; j < n; j += buocJ) { const w = (0.7 + Math.min(0.34, Math.max(0, (l.emg[j] || 0) / nghi - 0.5) * 0.085) * B.h) * k, x = B.x + (l.giay[j] / T0) * B.w * k; q.push(x, B.emg + w, x, B.emg - w); } }
    this.d.emgCu.haiMep(q);
  }

  // ===== DỰNG HÌNH =====

  private veHinh(): void {
    const { R, sc, cam } = this, m = MAU, v = this.ve, k = this.kho, bao = k.nay, mo = kep(this.may.x[8]), tx = this.may.x[6];
    // Vật nào ở ngoài khung hình thì khỏi vẽ
    const gan = (x: number) => Math.abs(tx - x) < 1500; this.khung.nhom.visible = this.soLieu.visible = gan(TRAM.khung); this.vanh.visible &&= gan(TRAM.khung); this.doi.nhom.visible = gan(TRAM.doi); this.mach.nhom.visible = gan(TRAM.mach);
    const mau = (x: T.MeshBasicMaterial, c: string, op = 1) => { x.color.set(c); x.opacity = op; x.visible = op > 0.005; };
    const cu = k.soHetHan ? 0.22 : 1, lang = (k.man === 'baseline' ? 0.55 : 1) * cu, S = kep(this.hienSo.x[0]), V = this.vanh.visible ? 1 : 0, coEmg = S > 0.01 || k.man === 'setup' || k.man === 'signals' ? 1 : 0;
    mau(v.dai, m.dai, m.daiDo * S); mau(v.song, m.song, S); mau(v.cu, m.song, m.songCu * S); mau(v.du, m.bao, S); mau(v.vach, m.song, 0.72 * V); mau(v.vong, m.song, 0.2 * (1 - mo) * S);
    mau(v.vung, m.bao, 0.8 * V * S); mau(v.cham, bao.nang ? m.bao : m.song, S * cu); mau(v.kim, bao.nang ? m.bao : m.song, 0.75 * (1 - mo) * S * cu);
    mau(v.emg, bao.gong ? m.bao : m.song, 0.86 * lang * coEmg * (1 - kep(this.tach.x[0]))); mau(v.emgCu, m.song, 0.9 * S); mau(v.mau, m.song, 0.42 * S); mau(v.daiKia, m.dai, m.daiDo * 0.45 * S); mau(v.dung, k.sl.tt.bot > 0 ? m.bao : m.song, (1 - mo) * V); mau(v.tam, m.dai, 0.45 * V); mau(v.tamHM, k.sl.tt.bot > 0 ? m.bao : m.song, 0.85 * V * cu);
    this.veBong();
    R.shadowMap.needsUpdate = true; this.phong.visible = true;
    R.setRenderTarget(this.dich); R.setClearColor('#000000', 1); R.render(sc, cam);
    this.mHien.uniforms.a.value = this.dich.texture; this.phu.ve(R, this.mHien, null);
  }

  /** Bóng mềm trên phông: chụp hình đen trắng của vật từ phía đèn, làm nhoè, rồi in lên phông. */
  private veBong(): void {
    const { R, sc } = this, so_ = this.soLieu.visible;
    this.soLieu.visible = false; this.phong.visible = false; this.doi.phu.visible = false; sc.overrideMaterial = this.vlBong;
    const nhoe = (tu: T.WebGLRenderTarget, den: T.WebGLRenderTarget, r: number) => { const u = this.mNhoe.uniforms; u.anh.value = tu.texture; u.buoc.value.set(r / 512, 0); this.phu.ve(R, this.mNhoe, this.tamBong); u.anh.value = this.tamBong.texture; u.buoc.value.set(0, r / 512); this.phu.ve(R, this.mNhoe, den); };
    R.setClearColor('#000000', 1);
    R.setRenderTarget(this.bongTho); R.clear(); R.render(sc, this.denBong); nhoe(this.bongTho, this.bongXa, 1.05);
    sc.overrideMaterial = null; this.soLieu.visible = so_; this.doi.phu.visible = true;
  }

  /** Một điểm trong cảnh nằm ở đâu trên màn hình (điểm ảnh CSS). */
  private tamV = new T.Vector3();
  chieu(x: number, y: number, z = 6): { x: number; y: number } {
    const v = this.tamV.set(x, y, z).project(this.cam);
    return { x: ((v.x + 1) / 2) * this.W, y: ((1 - v.y) / 2) * this.H };
  }

  /** Chữ gắn vào cảnh: tên nhãn -> chỗ đứng và nội dung. */
  nhan(): Record<string, Nhan> {
    const mo = kep(this.may.x[8]), n = this.kho.nay, S = kep(this.hienSo.x[0]), man = this.kho.man, T1 = this.tach.x[0], hien = chamDan(kep((this.rap - 0.72) / 0.28)) * (1 - kep(T1 * 3)), ra: Record<string, Nhan> = {};
    VANH.LO.forEach((g) => { const [x, y] = cucTo(g, VANH.so); ra['do' + g] = { x, y, mo: hien }; });
    [0, 1, 2, 3].forEach((I) => { const r = banKinh(I); const [x, y] = cucTo(man === 'arm' ? 125.4 : -2.6, r); ra['A' + I] = { x, y, mo: hien * (1 - mo) * S }; });
    const a = rad(this.gocVe), cang = this.kho.cho_emg === 'cang_tay';
    const e = cang ? [-106 * Math.cos(a) + 172 * Math.sin(a), -106 * Math.sin(a) - 172 * Math.cos(a)] : [-104, 158];
    const cu = this.kho.soHetHan;
    ra.emg = { x: e[0], y: e[1], chu: Number.isFinite(n.emg_lan) && !cu ? so(n.emg_lan, 1) : '--', mo: man === 'arm' ? 0 : hien * (1 - mo) * S };
    const dd = this.dauDai, bl = man === 'baseline' && dd ? hien : 0;
    // Chữ gập và duỗi đứng ngay trên đầu hai dải, tách ra hai bên: dải nào dòng lớn hơn thì chữ nằm phía ngoài
    const gapNgoai = !dd || !(dd.duoi > dd.gap);
    for (const c of ['gap', 'duoi'] as const) { const [x, y] = cucTo((dd?.g ?? 90) + 3.4, banKinh(dd?.[c] ?? 0) + ((c === 'gap') === gapNgoai ? 15 : -11)); ra['b_' + c] = { x, y, mo: Number.isFinite(x) ? bl * (n.chieu === c ? 1 : 0.75) : 0 }; }
    const s = man === 'setup' || man === 'signals' ? hien : 0, em = this.diemEmg;
    const gd = (g: number): Nhan => { const [x, y] = cucTo(g, VANH.trong - 46); return { x, y, z: 9, mo: CO_TAM.includes(man) && !this.kho.xem_cach_tinh ? hien : 0 }; };
    ra.s_duoi = gd(this.tamVe.x[2]); ra.s_tren = gd(this.tamVe.x[3]);
    ra.s_as = { x: 0, y: 0, z: 19, mo: s }; ra.s_emg = { x: em.x, y: em.y, z: 9, mo: s }; ra.s_xi = { x: CHOT_A[0] + 20, y: CHOT_A[1] - 90, z: 22, mo: s };
    if (T1 > 0.02) this.khung.chiTiet.forEach((c, i) => { if (c.khoi === 'gia') return; const p = c.luoi.localToWorld(this.tamV.copy(c.giua)); ra['ct' + i] = { x: p.x, y: p.y, z: p.z, mo: kep((T1 - 0.6) * 3) }; });
    if (man === 'ai' && this.kho.xem_cach_tinh) this.doi.nhan(ra, TRAM.doi, this.kho.sl); if (man === 'wiring') this.mach.nhan(ra, TRAM.mach, this.kho);
    return ra;
  }
}
