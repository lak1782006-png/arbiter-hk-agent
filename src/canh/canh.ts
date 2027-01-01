// CANH.TS - Cảnh 3D chung cho cả app. Một khung tay duy nhất, dựng bằng 3 kiểu.
// Ý chính: KHUNG TAY LÀ BIỂU ĐỒ. Góc trên cung là góc khuỷu, độ xa tâm là dòng điện.

import * as T from 'three';
import { chuanBi, traMau, type BoiCanh, type Luot } from '../luat/co_che.ts';
import { so } from '../luat/giai_thich.ts';
import type { Kho, Kieu } from '../nguon/kho.ts';
import { CHOT_A, Dai, KhungTay, R0, VANH, banKinh, chotB, cucTo, daiXiLanh, ngatDai, rad, taoGhim, taoVach, taoVanh } from './hinh.ts';
import { BANG, DONG_MAX, MAU, NHIN, TamPhu, VL_GHEP, VL_KE_NET, VL_MAT_SO, VL_NHOE, VL_PHONG, phongDen, XA_CHUNG, taoVlHuong, taoVlTam, vatLieu } from './kieu_dung.ts';
import { LoXo, chamDan, haiDau, itChuyenDong, kep, tron } from './loxo.ts';

/** Một lớp giao diện đang hiện. Bình thường chỉ có 1 lớp. Lúc đổi kiểu thì lớp mới phủ dần lên lớp cũ. */
export interface Lop { id: number; kieu: Kieu; p: number; v: number; huong: 1 | -1 }

const phang = (op = 1): T.MeshBasicMaterial => new T.MeshBasicMaterial({ transparent: true, opacity: op, side: T.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
const PHU_GIAY = 1.05;          // giây: một lần đổi kiểu
const RAP_GIAY = 2.5;           // giây: đoạn ráp khung lúc mở app
const DIEM_MAX = 2.6e6;         // hình 3D không quá chừng này điểm ảnh (Full HD là 2,07 triệu), để TV 4K vẫn mượt. Chữ luôn nét theo màn hình
const NHE = 0.75;               // lúc đang đổi kiểu thì ảnh nhỏ còn chừng này

export class Canh {
  R: T.WebGLRenderer;
  lop: Lop[];
  /** React đăng ký chỗ này để thêm bớt lớp chữ khi lớp hình thêm bớt. */
  khiDoiLop: () => void = () => {};
  rap = itChuyenDong() ? 1 : 0;
  gocVe = 20;                    // góc đang vẽ khung (độ)
  cham = { x: 0, y: 0 };         // chấm đang đo, toạ độ trong cảnh
  W = 1; H = 1;

  private sc = new T.Scene();
  private cam = new T.PerspectiveCamera(20, 1, 10, 9000);
  private khung = new KhungTay();
  private vanh = taoVanh();
  private vach!: T.Mesh;
  private ghim = taoGhim();
  private soLieu = new T.Group();
  private ve = {
    dai: phang(), song: phang(), cu: phang(), du: phang(), vung: phang(), vach: phang(), cham: phang(), kim: phang(), emg: phang(), emgCu: phang(), vong: phang(), kt: phang(), truc: phang(), mau: phang(), daiKia: phang(), dung: phang(),
  };
  private d = {
    vong: [0, 1, 2, 3].map(() => new Dai(120, this.ve.vong, 3)),
    dai: new Dai(260, this.ve.dai, 4), daiKia: new Dai(260, this.ve.daiKia, 3.6), daiThem: new Dai(2600, this.ve.dai, 4), cu: new Dai(9000, this.ve.cu, 5), du: new Dai(9000, this.ve.du, 6), song: new Dai(9000, this.ve.song, 7),
    mau: new Dai(16000, this.ve.mau, 5.5), vung: [new Dai(90, this.ve.vung, 2.7), new Dai(90, this.ve.vung, 2.7)], kim: new Dai(1, this.ve.kim, 8), dung: new Dai(2, this.ve.dung, 9),
    emg: new Dai(700, this.ve.emg, 9), emgCu: new Dai(700, this.ve.emgCu, 8.5),
    kt: Array.from({ length: 12 }, () => new Dai(60, this.ve.kt, 40)), truc: Array.from({ length: 4 }, () => new Dai(60, this.ve.truc, 30)),
  };
  private chamLuoi = new T.Mesh(new T.CircleGeometry(1, 40), this.ve.cham);
  private vl: Record<1 | 3, ReturnType<typeof vatLieu>>;
  private moiTruong: Record<1 | 3, T.Texture>;
  private den = new T.DirectionalLight('#ffffff', 1.5);
  private ria = new T.DirectionalLight('#ffe8cc', 0);
  private phong: T.Mesh;
  private denBong = new T.OrthographicCamera(-620, 620, 620, -620, 10, 4000);
  private camPhu = new T.OrthographicCamera(-1, 1, 1, -1, 10, 9000);   // kiểu 2: hình chiếu trục đo ở góc bản vẽ
  private bongTho: T.WebGLRenderTarget; private bongXa: T.WebGLRenderTarget; private tamBong: T.WebGLRenderTarget;
  private vlBong = new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide });
  private anhHuong!: T.WebGLRenderTarget; private anhHuongNhe!: T.WebGLRenderTarget;
  /** dichLop: ảnh nét, dùng lúc thường. dichNhe: ảnh nhỏ hơn 25 %, chỉ dùng trong 1 giây đổi kiểu, vì lúc đó phải vẽ hai kiểu cùng lúc. */
  private dichLop: T.WebGLRenderTarget[] = []; private dichNhe: T.WebGLRenderTarget[] = [];
  private phu = new TamPhu();
  /** Tấm nền nằm ngay trong cảnh (kiểu 2 và 3), để mỗi kiểu chỉ phải vẽ một lần. */
  private tamNen = new T.Mesh(new T.PlaneGeometry(2, 2));
  private mKeNet = taoVlTam(VL_KE_NET.manh, { anh: { value: null }, px: { value: new T.Vector2() }, giay: { value: new T.Color() }, muc: { value: new T.Color() }, day: { value: 1 }, canh: { value: 1 } });
  private mNhoe = taoVlTam(VL_NHOE, { anh: { value: null }, buoc: { value: new T.Vector2() } });
  private mMatSo = taoVlTam(VL_MAT_SO, { tam: { value: new T.Vector2() }, tiLe: { value: 1 }, lech: { value: 0 }, nen: { value: new T.Color() } });
  private mGhep = taoVlTam(VL_GHEP, { a: { value: null }, b: { value: null }, p: { value: 0 }, co: { value: 0 }, kieu: { value: 1 }, tiLe: { value: 1 }, cao: { value: 1 }, tam: { value: new T.Vector2() }, mucNet: { value: new T.Color() } });
  private vlHuong = new Map<T.Mesh, T.ShaderMaterial>();
  private may: LoXo;             // máy quay: az, el, ln rong, ln fov, kx, ky, tx, ty, mo, rồi 5 số của trục thời gian
  private chuot = new LoXo([0, 0], 4);
  private dayDu = new LoXo([0], 7);   // 0 = dải của chiều gập, 1 = dải của chiều duỗi
  private gocGhim = new LoXo([105], 9, 0.7);
  private gocDung = new LoXo([75], 9, 0.8);
  private hienSo = new LoXo([1], 6);        // màn Setup: cất các dải số liệu, chỉ để lại khung và cảm biến
  private truoc = 0;
  private xaMay = 1;
  private daCoBong = false;
  private stt = 1;
  private xong = false;
  dem: number[] = [];
  /** Độ nét của hình: 1 là đủ nét. Máy yếu hoặc chạy pin mà vẽ không kịp thì tự hạ dần, để chuyển động vẫn mượt. Chữ và số không bị ảnh hưởng. */
  net = 1; private cham_tu = 0; private muot_tu = 0; private daThuLai = false;

  constructor(private canvas: HTMLCanvasElement, private kho: Kho) {
    this.R = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.R.shadowMap.enabled = true; this.R.shadowMap.autoUpdate = false; this.R.shadowMap.type = T.PCFShadowMap; this.R.toneMapping = T.NoToneMapping; this.R.outputColorSpace = T.LinearSRGBColorSpace;
    this.vl = { 1: vatLieu(1), 3: vatLieu(3) };
    this.moiTruong = { 1: phongDen(this.R, 1), 3: phongDen(this.R, 3) };
    // Laptop ngủ rồi thức, hoặc card đồ họa tự khởi động lại: ánh sáng phản chiếu bị mất, phải dựng lại, không thì khung tối đen
    canvas.addEventListener('webglcontextrestored', () => { this.moiTruong = { 1: phongDen(this.R, 1), 3: phongDen(this.R, 3) }; this.doiCo(); });
    this.lop = [{ id: 0, kieu: kho.kieu, p: 1, v: 0, huong: 1 }];
    const n = NHIN[kho.kieu][kho.man];
    this.may = new LoXo([n.az, n.el, Math.log(n.rong), Math.log(n.fov), n.kx, n.ky, n.tx, n.ty, n.mo, 0, 0, 1, 1, 0], 5.2);

    this.den.position.set(-560, 760, 1050); this.den.castShadow = true; this.den.shadow.mapSize.set(2048, 2048); this.den.shadow.radius = 3.2; this.den.shadow.normalBias = 1.2; this.den.shadow.bias = -0.0006;
    Object.assign(this.den.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 300, far: 2600 });
    this.ria.position.set(500, 420, -700);
    this.sc.add(this.den, this.den.target, this.ria, this.khung.nhom, this.vanh, this.ghim, this.soLieu);

    // Phông giấy sau lưng khung (kiểu 1)
    const rt = (n: number) => new T.WebGLRenderTarget(n, n, { depthBuffer: true });
    this.bongTho = rt(1024); this.bongXa = rt(512); this.tamBong = rt(512);
    this.denBong.position.set(-420, 470, 900); this.denBong.lookAt(0, 0, 0); this.denBong.updateMatrixWorld();
    this.phong = new T.Mesh(new T.PlaneGeometry(9000, 6000).translate(0, 0, -215), new T.ShaderMaterial({ vertexShader: VL_PHONG.dinh, fragmentShader: VL_PHONG.manh, uniforms: { rong: { value: 1 }, xa: { value: this.bongXa.texture }, den: { value: new T.Matrix4().multiplyMatrices(this.denBong.projectionMatrix, this.denBong.matrixWorldInverse) }, sang: { value: new T.Color('#dce1e4') }, toi: { value: new T.Color('#a3acb1') } } }));
    this.tamNen.frustumCulled = false; this.tamNen.renderOrder = -100; this.tamNen.visible = false;
    this.sc.add(this.phong, this.tamNen);

    this.vach = taoVach(this.ve.vach); this.vach.renderOrder = 3;
    this.soLieu.add(this.vach, this.chamLuoi); this.chamLuoi.position.z = 10;
    const them = (x: Dai | Dai[], thuTu: number) => [x].flat().forEach((q) => { q.luoi.renderOrder = thuTu; this.soLieu.add(q.luoi); });
    them(this.d.vong, 4); them(this.d.vung, 3); them(this.d.daiKia, 5); them(this.d.dai, 5); them(this.d.daiThem, 5); them(this.d.mau, 6); them(this.d.cu, 6); them(this.d.du, 7); them(this.d.song, 8); them(this.d.kim, 9); them(this.d.dung, 9); them(this.d.emgCu, 9); them(this.d.emg, 10); them(this.d.kt, 11); them(this.d.truc, 4);
    this.chamLuoi.renderOrder = 12;
    addEventListener('pointermove', (e) => this.chuot.toi([e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]));
    addEventListener('resize', () => this.doiCo());
  }

  async tai(): Promise<void> {
    await this.khung.tai(new URL('khung_v2.bin', document.baseURI).href);
    let ma = 1;
    const dang = (m: T.Mesh, so_: number) => this.vlHuong.set(m, taoVlHuong(so_));
    this.khung.chiTiet.forEach((c) => dang(c.luoi, ma++));
    dang(this.vanh, ma++); dang(this.ghim, ma); this.ghim.children.forEach((c) => dang(c as T.Mesh, ma));
    this.doiCo(); this.capNhatMay(0); this.capNhatKhung(0); this.capNhatSoLieu(0);
    for (const k of [1, 2, 3] as Kieu[]) for (const d of [this.dichNhe[0], this.dichNhe[1], this.dichLop[0]]) this.veLop(k, d);       // vẽ thử cả 3 kiểu để máy dịch sẵn, lúc đổi kiểu không khựng
  }
  /** Bắt đầu chạy: khung ráp lại. Gọi khi mọi thứ đã tải và vẽ thử xong. */
  batDau(): void { if (this.xong) return; this.xong = true; requestAnimationFrame((t) => { this.truoc = t; this.vong(t); }); }

  boQuaRap(): void { if (this.rap < 1) this.rap = Math.max(this.rap, 0.86); }

  private doiCo(): void {
    this.W = innerWidth; this.H = innerHeight;
    const ti = Math.min(devicePixelRatio, 1.5, Math.sqrt(DIEM_MAX / (this.W * this.H))) * this.net;
    this.R.setPixelRatio(ti); this.R.setSize(this.W, this.H, false);
    const w = Math.round(this.W * ti), h = Math.round(this.H * ti);
    [...this.dichLop, ...this.dichNhe, this.anhHuong, this.anhHuongNhe].forEach((x) => x?.dispose());
    const tao = (n: number) => [0, 1].map(() => new T.WebGLRenderTarget(Math.round(w * n), Math.round(h * n), { samples: 4, colorSpace: T.SRGBColorSpace, resolveDepthBuffer: false, resolveStencilBuffer: false }));   // 8 bit, không gộp độ sâu: nhẹ máy
    const taoHuong = (n: number) => new T.WebGLRenderTarget(Math.round(w * n), Math.round(h * n), { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.dichLop = tao(1); this.dichNhe = tao(NHE); this.anhHuong = taoHuong(1.6); this.anhHuongNhe = taoHuong(1.6 * NHE);
    this.cam.aspect = this.W / this.H;
  }

  /** Đổi kiểu: thêm một lớp mới. Đang đổi dở mà bấm về kiểu cũ thì quay ngược lại ngay. */
  private capNhatLop(dt: number): void {
    const k = this.kho.kieu, tren = this.lop[this.lop.length - 1], duoi = this.lop[this.lop.length - 2];
    let doi = false;
    if (tren.huong === 1 && tren.kieu !== k) {
      if (duoi && duoi.kieu === k) tren.huong = -1;
      else {
        if (duoi) { if (tren.p > 0.5) this.lop = [{ ...tren, p: 1 }]; else this.lop.pop(); }        // chỉ giữ tối đa 2 lớp
        this.lop.push({ id: this.stt++, kieu: k, p: itChuyenDong() ? 1 : 0, v: 0, huong: 1 }); doi = true;
      }
    } else if (tren.huong === -1 && tren.kieu === k) tren.huong = 1;
    else if (tren.huong === -1 && duoi && duoi.kieu !== k) { this.lop = [duoi, { id: this.stt++, kieu: k, p: 0, v: 0, huong: 1 }]; doi = true; }
    const l = this.lop[this.lop.length - 1];
    if (this.lop.length > 1) {
      l.v += (l.huong / PHU_GIAY - l.v) * (1 - Math.exp(-dt * 12)); l.p = kep(l.p + l.v * dt);
      if (l.p >= 1) { this.lop = [l]; doi = true; } else if (l.p <= 0 && l.huong === -1) { this.lop.pop(); doi = true; }
    }
    if (doi) this.khiDoiLop();
  }
  /** 1 u tính ra mấy điểm ảnh: 1/100 bề ngang màn hình 16:9, giống --u trong CSS. */
  get u(): number { return Math.min(this.W / 100, (this.H * 1.7778) / 100); }
  /** Khung đang to nhỏ thế nào so với màn Live của chính kiểu đó. Chữ số trên vành to nhỏ theo. */
  tiLe(k: Kieu): number { return (NHIN[k].live.rong * Math.max(1, 1.66 / (this.W / this.H))) / Math.exp(this.may.x[2]); }
  /** Lớp trên cùng đã phủ được bao nhiêu (đã làm êm hai đầu). */
  get phuDuoc(): number { return this.lop.length > 1 ? haiDau(this.lop[1].p) : 1; }

  private vong = (t: number): void => {
    requestAnimationFrame(this.vong);
    if (!this.xong) return;
    const dtThat = t - this.truoc, dt = Math.min(0.05, dtThat / 1000); this.truoc = t;
    this.dem.push(dtThat); if (this.dem.length > 600) this.dem.shift();
    this.xemMayKhongKip(dtThat, t);
    if (this.rap < 1) this.rap = Math.min(1, this.rap + dt / RAP_GIAY); 
    this.kho.buoc(this.rap < 0.8 ? 0 : dt);
    this.capNhatLop(dt);
    this.capNhatMay(dt);
    this.capNhatKhung(dt);
    this.capNhatSoLieu(dt);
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
    const n = NHIN[this.kho.kieu][this.kho.man], ti = this.W / this.H, rong = n.rong * Math.max(1, 1.66 / ti);
    // Trục thời gian đặt theo màn hình (u), đổi ra mm trong cảnh theo góc nhìn của màn Replay
    const B = BANG[this.kho.kieu], r = NHIN[this.kho.kieu].replay, u = this.u, mm = (r.rong * Math.max(1, 1.66 / ti)) / this.H;
    const bx = (B.trai * u - r.kx * this.W) * mm, by = -(this.H - B.day * u - r.ky * this.H) * mm, dich = [bx, by, (this.W - (B.trai + B.phai) * u) * mm, B.cao * u * mm, -(this.H - B.emg * u - r.ky * this.H) * mm];
    // Khung nặng ở góc thấp thì chỗ phồng vọt xuống dưới, chạm hàng chữ cuối màn hình: máy quay lùi lại vừa đủ để thấy hết
    const lui = this.kho.nay.nang && !n.mo ? Math.min(rong * 1.22, -this.dayPhong / (0.915 - n.ky)) : 0;
    this.may.toi([n.az, n.el, Math.log(Math.max(rong, lui)), Math.log(n.fov), n.kx, n.ky, n.tx, n.ty, n.mo, ...dich]);
    if (dt === 0 || this.may.x[8] < 0.004) for (let i = 0; i < 5; i++) { this.may.x[9 + i] = dich[i]; this.may.v[9 + i] = 0; }
    this.may.buoc(dt); this.chuot.buoc(dt); this.hienSo.toi([this.kho.man === 'setup' ? 0 : 1]); this.hienSo.buoc(dt);
    const [az, el, lr, lf, kx, ky, tx, ty] = this.may.x, fov = Math.exp(lf), xa = Math.exp(lr) / 2 / Math.tan(rad(fov) / 2);
    const nhe = kep((fov - 3) / 15), vao = 1 - chamDan(this.rap);          // kiểu bản vẽ thì không nghiêng theo chuột
    const a = rad(az + this.chuot.x[0] * 5 * nhe - vao * 26), e = rad(el - this.chuot.x[1] * 3 * nhe + vao * 8);
    this.cam.fov = fov; this.cam.position.set(tx + Math.sin(a) * Math.cos(e) * xa, ty + Math.sin(e) * xa, Math.cos(a) * Math.cos(e) * xa);
    this.xaMay = xa; this.cam.near = Math.max(10, xa - 1500); this.cam.far = xa + 3600; this.cam.up.set(0, 1, 0); this.cam.lookAt(tx, ty, 0);
    this.cam.setViewOffset(this.W, this.H, -(kx - 0.5) * this.W, -(ky - 0.5) * this.H, this.W, this.H);
    this.cam.updateMatrixWorld();
  }

  private capNhatKhung(dt: number): void {
    const n = this.kho.nay, l = this.kho.luot.so_lieu;
    let g = n.goc;
    if (this.kho.nguon !== 'truc_tiep' || this.kho.man === 'replay') {                 // giữa hai số đo thì vẽ nối thẳng, cho khung đi êm
      const s = l.goc[n.i + 1], k = kep((n.t - l.giay[n.i]) / ((l.giay[n.i + 1] ?? 0) - l.giay[n.i] || 1));
      if (Number.isFinite(s)) g = tron(n.goc, s, k);
    } else if (Number.isFinite(g)) g = this.gocVe + (g - this.gocVe) * (1 - Math.exp(-dt / 0.02));
    if (Number.isFinite(g)) this.gocVe = Math.min(150, Math.max(-20, g));
    this.khung.datGoc(this.gocVe); this.khung.rap(itChuyenDong() ? 1 : this.rap);
    this.gocGhim.toi([this.kho.goc_chot]); this.gocGhim.buoc(dt);
    const [x, y] = cucTo(this.gocGhim.x[0], VANH.lo); this.ghim.position.set(x, y, 0);
    const hien = chamDan(kep((this.rap - 0.45) / 0.5));
    this.vanh.rotation.z = rad(-(1 - hien) * 70); this.vanh.visible = this.ghim.visible = hien > 0.01;
    this.vanh.scale.setScalar(0.9 + 0.1 * hien);
    for (const m of [this.vach, ...this.d.vung.map((q) => q.luoi)]) { m.rotation.z = this.vanh.rotation.z; m.scale.setScalar(this.vanh.scale.x); }      // vạch in trên vành nên đi cùng vành this.ghim.position.z = (1 - chamDan(kep((this.rap - 0.7) / 0.3))) * 260;
  }

  /** Các dải số liệu quanh khuỷu. mo = 0: nằm trên cung. mo = 1: trải thẳng ra trục thời gian (Replay). */
  private capNhatSoLieu(dt: number): void {
    const { kho, d } = this, n = kho.nay, bc = kho.bc, mo = kep(this.may.x[8]), l = kho.luot.so_lieu, hien = chamDan(kep((this.rap - 0.6) / 0.4));
    this.soLieu.visible = hien > 0.01;
    const b = kho.man === 'replay' && kho.ca_luot ? kho.ca_luot : n.b;
    this.dayDu.toi([n.chieu === 'gap' ? 0 : 1]); this.dayDu.buoc(dt);

    // Vòng tròn mảnh cho 0, 1, 2, 3 A: thước đo của độ xa tâm
    d.vong.forEach((q, I) => { const p: number[] = []; for (let i = 0; i <= 100; i++) p.push(...cucTo(tron(this.may.x[4] < 0.3 && I > 0 ? 34 : 0, 108, i / 100) * hien, banKinh(I))); q.net(mo > 0.98 ? [] : p, I === 0 ? 0.9 : 0.6); });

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

    // Mốc góc dừng: tam giác nhỏ chỉ vào vành. Chỉ có nghĩa khi dùng mạch thật, hoặc đang chỉnh ở Setup
    this.gocDung.toi([kho.goc_dung]); this.gocDung.buoc(dt);
    const gd = this.gocDung.x[0], coDung = kho.man === 'setup' || (kho.nguon === 'truc_tiep' && mo < 0.5), t1 = cucTo(gd, VANH.ngoai + 1.5), t2 = cucTo(gd - 1.7, VANH.ngoai + 13), t3 = cucTo(gd + 1.7, VANH.ngoai + 13);
    d.dung.haiMep(coDung ? [...t1, ...t1, ...t2, ...t3] : []);
    this.veEmg(l, n.i, bc, mo, hien);
    this.veKichThuoc();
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
  private veEmg(l: { giay: number[]; emg: number[] }, i: number, bc: BoiCanh | null, mo: number, hien: number): void {
    const nghi = bc?.emg_nghi || 5, p: number[] = [], cang = this.kho.cho_emg === 'cang_tay', T0 = this.kho.doDai || 1, B = this.bang;
    const het = l.giay.length - 1, m = Math.min(60, het), buoc = m > 1 ? (l.giay[het] - l.giay[het - m]) / m || 0.05 : 0.05, a = rad(this.gocVe);
    const lan = (q: number) => { const j = Math.floor(q), x = l.emg[Math.max(0, j)], y = l.emg[Math.min(j + 1, i)]; return q < 0 ? 0.8 : tron(Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0, q - j) / nghi; };
    // Mỗi vạch là 0,05 giây. Vạch mới nhất nằm gần khuỷu, các vạch cũ trôi dần ra xa
    const VACH = 0.05, le = ((this.kho.nay.t / VACH) % 1) * 3, moi = (l.giay[i] ?? 0) - ((this.kho.nay.t / VACH) % 1) * VACH;
    if (mo < 0.98 && i >= 0) for (let j = 0; j < 64; j++) {
      const v = lan(i - ((l.giay[i] ?? 0) - (moi - j * VACH)) / buoc), y0 = 60 + j * 3 + le, mep = kep(Math.min(j + 1, 64 - j) / 7), w = (1 + Math.max(0, v - 0.5) * 4.6) * (0.35 + 0.65 * mep) * hien * (1 - mo), d1 = 0.95;
      const goc4: [number, number][] = [[-38 - w, y0 - d1], [-38 + w, y0 - d1], [-38 - w, y0 + d1], [-38 + w, y0 + d1]];
      const q = goc4.map(([x, y]) => { if (!cang) return [x, y]; const yy = -y * 0.86 - 8; return [(x + 4) * Math.cos(a) - yy * Math.sin(a), (x + 4) * Math.sin(a) + yy * Math.cos(a)]; });
      p.push(...q[0], ...q[0], ...q[0], ...q[1], ...q[2], ...q[3], ...q[3], ...q[3]);
    }
    this.d.emg.haiMep(p);
    // Màn Replay: cả lượt trên hàng thứ hai của trục thời gian
    const q: number[] = [];
    if (mo > 0.3) { const k = haiDau((mo - 0.3) / 0.7), n = l.giay.length, buocJ = Math.max(1, Math.floor(n / 600)); for (let j = 0; j < n; j += buocJ) { const w = (0.7 + Math.max(0, l.emg[j] / nghi - 0.5) * 0.085 * B.h) * k, x = B.x + (l.giay[j] / T0) * B.w * k; q.push(x, B.emg + w, x, B.emg - w); } }
    this.d.emgCu.haiMep(q);
  }

  /** Đường kích thước của bản vẽ: chiều dài xi lanh, góc khuỷu, đường tâm. Tất cả chạy theo số đo. */
  ktXiLanh = { x: 0, y: 0 }; ktGoc = { x: 0, y: 0 };
  private veKichThuoc(): void {
    const { kt, truc } = this.d, [ax, ay] = CHOT_A, [bx, by] = chotB(this.gocVe), L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux, X = 106;
    const p1 = [ax + nx * X, ay + ny * X], p2 = [bx + nx * X, by + ny * X], mui = (q: Dai, x: number, y: number, dx: number, dy: number) => { q.haiMep([x, y, x, y, x + dx * 11 - dy * 2.1, y + dy * 11 + dx * 2.1, x + dx * 11 + dy * 2.1, y + dy * 11 - dx * 2.1]); };
    kt[0].net([ax + nx * 14, ay + ny * 14, ax + nx * (X + 5), ay + ny * (X + 5)], 0.7); kt[1].net([bx + nx * 14, by + ny * 14, bx + nx * (X + 5), by + ny * (X + 5)], 0.7);
    kt[2].net([...p1, ...p2], 0.7); mui(kt[3], p1[0], p1[1], ux, uy); mui(kt[4], p2[0], p2[1], -ux, -uy);
    this.ktXiLanh = { x: (p1[0] + p2[0]) / 2, y: (p1[1] + p2[1]) / 2 };
    // Cung ghi góc khuỷu, từ đường thẳng đứng tới cẳng tay
    // Góc nhỏ thì không đủ chỗ ghi số ở giữa: kéo cung sang trái rồi ghi ở ngoài, như bản vẽ thật
    // EMG dán ở cẳng tay thì chữ EMG nằm dưới cẳng tay, nên cung ghi góc lùi vào gần khuỷu
    const r = this.kho.cho_emg === 'cang_tay' ? 96 : 150, g = this.gocVe, nho = g < 44, c: number[] = []; for (let i = 0; i <= 50; i++) c.push(...cucTo(tron(nho ? -10 : 0, g, i / 50), r));
    kt[5].net(c, 0.7); const [e0, e1] = [cucTo(0, r), cucTo(g, r)];
    if (g > 9) { mui(kt[6], e0[0], e0[1], 0.998, 0.04); const a = rad(g); mui(kt[7], e1[0], e1[1], -Math.cos(a) - 0.04 * Math.sin(a), -Math.sin(a)); } else { kt[6].haiMep([]); kt[7].haiMep([]); }
    const [mx, my] = cucTo(nho ? -21 : g / 2, r); this.ktGoc = { x: mx, y: my };
    // Đường tâm: nét dài, chấm, nét dài
    const tam = (q: Dai, x: number, y: number, dx: number, dy: number, dai: number) => { const p: number[] = []; for (let s = 0; s < dai;) for (const [n, ve] of [[26, 1], [5, 0], [4, 1], [5, 0]]) { const e = Math.min(s + n, dai); if (ve) { const a = [x + dx * s, y + dy * s], z = [x + dx * e, y + dy * e]; p.push(a[0] + dy * 0.32, a[1] - dx * 0.32, a[0] - dy * 0.32, a[1] + dx * 0.32, z[0] + dy * 0.32, z[1] - dx * 0.32, z[0] - dy * 0.32, z[1] + dx * 0.32, z[0], z[1], z[0], z[1]); } s = e; const w = [x + dx * s, y + dy * s]; p.push(w[0], w[1], w[0], w[1]); if (s >= dai) break; } q.haiMep(p); };
    const [fx, fy] = cucTo(g, 1); tam(truc[0], 0, 318, 0, -1, 600); tam(truc[1], -fx * 36, -fy * 36, fx, fy, 282); tam(truc[2], -34, 0, 1, 0, 68);
  }

  // ===== DỰNG HÌNH =====

  private veLop(k: Kieu, dich: T.WebGLRenderTarget): void {
    const { R, sc, cam } = this, m = MAU[k], v = this.ve, bao = this.kho.nay, mo = kep(this.may.x[8]);
    const mau = (x: T.MeshBasicMaterial, c: string, op = 1) => { x.color.set(c); x.opacity = op; x.visible = op > 0.005; };
    const cu = this.kho.soHetHan ? 0.22 : 1, lang = (this.kho.man === 'baseline' ? 0.55 : 1) * cu, S = kep(this.hienSo.x[0]);      // cu: mất kết nối thì chấm, kim và dải cơ mờ hẳn đi
    mau(v.dai, m.dai, m.daiDo * S); mau(v.song, m.song, S); mau(v.cu, m.song, m.songCu * S); mau(v.du, m.bao, S); mau(v.vach, m.song, (k === 1 ? 0.72 : 0.9) * (this.vanh.visible ? 1 : 0)); mau(v.vong, m.song, (k === 2 ? 0.3 : 0.2) * (1 - mo) * S);
    mau(v.vung, m.bao, (k === 1 ? 0.8 : 0.85) * (this.vanh.visible ? 1 : 0)); mau(v.cham, bao.nang ? m.bao : m.song, S * cu); mau(v.kim, bao.nang ? m.bao : m.song, (k === 1 ? 0.75 : 0.95) * (1 - mo) * S * cu);
    mau(v.emg, bao.gong ? m.bao : m.song, (k === 1 ? 0.86 : 0.95) * lang); mau(v.emgCu, m.song, 0.9); mau(v.kt, m.song, k === 2 ? 0.75 * (1 - mo) * S : 0); mau(v.truc, m.song, k === 2 ? 0.42 : 0); mau(v.mau, m.song, k === 1 ? 0.42 : 0.55); mau(v.daiKia, m.dai, m.daiDo * 0.45); mau(v.dung, m.song, 1 - mo);
    this.phong.visible = false;
    this.khung.khoi.gia.visible = false;          // giá thử không phải khung tay, để ngoài cho dễ nhìn

    if (k === 2) {
      // Bước 1: ghi hướng mặt của khung. Bước 2: tìm mép và kẻ nét. Bước 3: đặt số liệu lên trên
      this.vlHuong.forEach((x, y) => { y.material = x; });
      const nho = this.khung.chiTiet.filter((c) => c.nho); nho.forEach((c) => { c.luoi.visible = false; });
      this.soLieu.visible = false; sc.environment = null;
      const A = this.dichNhe.includes(dich) ? this.anhHuongNhe : this.anhHuong;
      XA_CHUNG.value = this.xaMay; R.setRenderTarget(A); R.setClearColor('#000000', 0); R.clear(); R.render(sc, cam);
      this.veTrucDo(A); nho.forEach((c) => { c.luoi.visible = true; });
      const u = this.mKeNet.uniforms; u.anh.value = A.texture; u.px.value.set(1 / dich.width, 1 / dich.height); u.giay.value.set(m.nen); u.muc.value.set('#ffffff'); u.day.value = Math.max(0.9, dich.height / 1080 * 1.25);
      this.soLieu.visible = true; this.anHien(false); this.tamNen.material = this.mKeNet; this.tamNen.visible = true;
      R.setRenderTarget(dich); R.render(sc, cam); this.tamNen.visible = false; this.anHien(true);
      return;
    }
    const vl = this.vl[k];
    this.khung.chiTiet.forEach((c) => { c.luoi.material = k === 3 && c.khoi === 'duoi' && c.vl === 'nhua' ? vl.kimdongho : vl[c.vl]; });
    this.vanh.material = vl.vanh; this.ghim.material = vl.ghim; this.ghim.children.forEach((c) => { (c as T.Mesh).material = vl.ghim; });
    sc.environment = this.moiTruong[k]; sc.environmentIntensity = k === 1 ? 0.56 : 0.95;
    this.den.intensity = k === 1 ? 1.55 : 0.5; this.den.color.set(k === 1 ? '#ffffff' : '#fff0dc'); this.ria.intensity = k === 3 ? 2.4 : 0;
    if (k === 1) this.veBong();
    if (!this.daCoBong) { R.shadowMap.needsUpdate = true; this.daCoBong = true; }          // bóng của đèn: mỗi khung hình chỉ tính một lần
    if (k === 1) {
      // Màn Replay nhìn thẳng: kéo phông lại gần khung, để bóng của vành không rời ra thành một vệt riêng
      this.phong.position.z = mo * 98; this.phong.visible = true; (this.phong.material as T.ShaderMaterial).uniforms.rong.value = Math.exp(this.may.x[2]) / 770 * (1 + mo * 0.7); R.setRenderTarget(dich); R.setClearColor('#000000', 1); R.render(sc, cam);
    } else {
      const u = this.mMatSo.uniforms, t = this.chieu(0, 0, 0); u.tam.value.set(t.x / this.W, 1 - t.y / this.H); u.tiLe.value = this.W / this.H; u.nen.value.set(m.nen); u.lech.value = this.chuot.x[0] * 0.5 + rad(this.gocVe) * 0.12;
      this.tamNen.material = this.mMatSo; this.tamNen.visible = true; R.setRenderTarget(dich); R.render(sc, cam); this.tamNen.visible = false;
    }
  }
  /** Kiểu 2: hình chiếu trục đo nhỏ ở góc phải bản vẽ, gập theo số đo như hình chính. */
  o2 = { x: 0.822, y: 0.335, cao: 0.5, rong: 770 };
  private veTrucDo(A: T.WebGLRenderTarget): void {
    const { R, camPhu: c, o2 } = this, mo = 1 - kep(this.may.x[8] * 2), an = this.kho.man !== 'live' ? 0 : mo;
    if (an < 0.05) return;
    const h = Math.round(A.height * o2.cao), w = Math.round(h * 1.1), x = Math.round(A.width * o2.x - w / 2), y = Math.round(A.height * (1 - o2.y) - h / 2), r = o2.rong / 2;
    c.left = -r * 1.1; c.right = r * 1.1; c.top = r; c.bottom = -r; c.updateProjectionMatrix();
    const a = rad(-52), e = rad(24), tx = 40, ty = 30; c.position.set(tx + Math.sin(a) * Math.cos(e) * 3000, ty + Math.sin(e) * 3000, Math.cos(a) * Math.cos(e) * 3000); c.lookAt(tx, ty, 0); c.updateMatrixWorld();
    this.vanh.visible = this.ghim.visible = false;
    XA_CHUNG.value = 3000; A.viewport.set(x, y, w, h); A.scissor.set(x, y, w, h); A.scissorTest = true; R.setRenderTarget(A); R.autoClear = false; R.render(this.sc, c); R.autoClear = true;
    A.viewport.set(0, 0, A.width, A.height); A.scissorTest = false; this.vanh.visible = this.ghim.visible = true;
  }
  private anHien(co: boolean): void { this.khung.nhom.visible = this.vanh.visible = this.ghim.visible = co; }

  /** Bóng mềm trên phông: chụp hình đen trắng của khung từ phía đèn, làm nhoè, rồi in lên phông. */
  private veBong(): void {
    const { R, sc } = this;
    this.soLieu.visible = false; this.phong.visible = false; sc.overrideMaterial = this.vlBong;
    const nhoe = (tu: T.WebGLRenderTarget, den: T.WebGLRenderTarget, r: number) => { const u = this.mNhoe.uniforms; u.anh.value = tu.texture; u.buoc.value.set(r / 512, 0); this.phu.ve(R, this.mNhoe, this.tamBong); u.anh.value = this.tamBong.texture; u.buoc.value.set(0, r / 512); this.phu.ve(R, this.mNhoe, den); };
    R.setClearColor('#000000', 1);
    R.setRenderTarget(this.bongTho); R.clear(); R.render(sc, this.denBong); nhoe(this.bongTho, this.bongXa, 1.05);
    sc.overrideMaterial = null; this.soLieu.visible = true;
  }

  private veHinh(): void {
    const { R, lop } = this, g = this.mGhep.uniforms;
    // Đang đổi kiểu thì mỗi lớp chỉ vẽ phần sẽ thấy, cho nhẹ máy
    const p = this.phuDuoc, la = lop[lop.length - 1].kieu; this.daCoBong = false;
    const bo = lop.length > 1 ? this.dichNhe : this.dichLop;
    lop.forEach((l, i) => {
      const d = bo[i], w = d.width, h = d.height, tren = i === lop.length - 1, c = kep(p * (la === 1 ? 1.09 : 1.004)) ;
      d.scissorTest = lop.length > 1 && la !== 3;
      if (d.scissorTest) { if (la === 2) d.scissor.set(tren ? 0 : Math.floor(w * c), 0, tren ? Math.ceil(w * c) + 2 : w, h); else d.scissor.set(0, tren ? Math.floor(h * (1 - c)) - 2 : 0, w, tren ? h : Math.ceil(h * (1 - c)) + Math.ceil(h * 0.05)); }
      this.veLop(l.kieu, d);
    });
    const t = this.chieu(0, 0, 0);
    g.a.value = bo[0].texture; g.b.value = bo[lop.length > 1 ? 1 : 0].texture; g.co.value = lop.length > 1 ? 1 : 0; g.p.value = p; g.kieu.value = lop[lop.length - 1].kieu; g.tiLe.value = this.W / this.H; g.cao.value = this.H;
    g.tam.value.set(t.x / this.W, 1 - t.y / this.H); (g.mucNet.value as T.Color).set(MAU[lop[lop.length - 1].kieu].bao).convertLinearToSRGB();
    this.phu.ve(R, this.mGhep, null);
  }

  /** Một điểm trong cảnh nằm ở đâu trên màn hình (điểm ảnh CSS). */
  private tamV = new T.Vector3();
  chieu(x: number, y: number, z = 6): { x: number; y: number } {
    const v = this.tamV.set(x, y, z).project(this.cam);
    return { x: ((v.x + 1) / 2) * this.W, y: ((1 - v.y) / 2) * this.H };
  }

  /** Chữ gắn vào khung: tên nhãn -> chỗ đứng trong cảnh và nội dung. */
  nhan(): Record<string, { x: number; y: number; z?: number; chu?: string; mo?: number }> {
    const mo = kep(this.may.x[8]), hien = chamDan(kep((this.rap - 0.72) / 0.28)), n = this.kho.nay, S = kep(this.hienSo.x[0]), ra: ReturnType<Canh['nhan']> = {};
    VANH.LO.forEach((g) => { const [x, y] = cucTo(g, VANH.so); ra['do' + g] = { x, y, mo: hien }; });
    [0, 1, 2, 3].forEach((I) => { const r = banKinh(I); ra['A' + I] = { x: cucTo(110.6, r)[0], y: cucTo(110.6, r)[1], mo: hien * (1 - mo) * S }; });
    const a = rad(this.gocVe), cang = this.kho.cho_emg === 'cang_tay';
    const e = cang ? [-106 * Math.cos(a) + 172 * Math.sin(a), -106 * Math.sin(a) - 172 * Math.cos(a)] : [-104, 158];
    const cu = this.kho.soHetHan;
    ra.emg = { x: e[0], y: e[1], chu: Number.isFinite(n.emg_lan) && !cu ? so(n.emg_lan, 1) : '--', mo: hien * (1 - mo) * S };
    ra.xi = { ...this.ktXiLanh, z: 40, chu: cu ? '-- mm' : daiXiLanh(this.gocVe).toFixed(0) + ' mm', mo: hien * (1 - mo) * S };
    ra.goc = { ...this.ktGoc, z: 40, chu: Number.isFinite(n.goc) && !cu ? so(n.goc, 0) + '°' : '--', mo: hien * (1 - mo) * (this.gocVe > 9 ? 1 : 0) * S };
    ra.cham = { x: this.cham.x, y: this.cham.y, chu: n.dung_yen ? '' : so(n.dong, 2) + ' A', mo: hien * (1 - mo) };
    const dd = this.dauDai, bl = this.kho.man === 'baseline' && dd ? hien : 0;
    // Chữ gập và duỗi đứng ngay trên đầu hai dải, tách ra hai bên: dải nào dòng lớn hơn thì chữ nằm phía ngoài
    const gapNgoai = !dd || !(dd.duoi > dd.gap);
    for (const c of ['gap', 'duoi'] as const) { const [x, y] = cucTo((dd?.g ?? 90) + 3.4, banKinh(dd?.[c] ?? 0) + ((c === 'gap') === gapNgoai ? 15 : -11)); ra['b_' + c] = { x, y, mo: Number.isFinite(x) ? bl * (n.chieu === c ? 1 : 0.75) : 0 }; }
    const s = this.kho.man === 'setup' ? hien : 0, em = this.diemEmg, gh = this.ghim.position;
    const gd = cucTo(this.gocDung.x[0], VANH.ngoai + 12); ra.s_dung = { x: gd[0], y: gd[1], z: 9, mo: s };
    ra.s_as = { x: 0, y: 0, z: 19, mo: s }; ra.s_emg = { x: em.x, y: em.y, z: 9, mo: s }; ra.s_chot = { x: gh.x, y: gh.y, z: 12, mo: s }; ra.s_xi = { x: CHOT_A[0] + 20, y: CHOT_A[1] - 90, z: 22, mo: s };
    return ra;
  }
  static readonly R0 = R0;
}
