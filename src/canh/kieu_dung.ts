// KIEU_DUNG.TS - Ba cách dựng hình cho cùng một cái khung. Màu, vật liệu, đèn và máy quay của từng kiểu nằm hết ở đây.

import * as T from 'three';
import type { Kieu, Man } from '../nguon/kho.ts';
import type { VatLieu } from './hinh.ts';

export interface BangMau { nen: string; song: string; mo: string; dai: string; bao: string; daiDo: number; songCu: number }
/** nen: nền. song: nét đang đo và chữ. mo: chữ phụ. dai: dải bình thường. bao: chỗ bất thường. */
export const MAU: Record<Kieu, BangMau> = {
  1: { nen: '#cfd5d8', song: '#14171a', mo: '#434a4e', dai: '#7f8a90', bao: '#d9340e', daiDo: 0.55, songCu: 0.22 },
  2: { nen: '#1746b0', song: '#ffffff', mo: '#c3d3ff', dai: '#86a5f5', bao: '#ffd21f', daiDo: 0.62, songCu: 0.32 },
  3: { nen: '#131211', song: '#f1ece0', mo: '#a8a294', dai: '#7a7365', bao: '#ff6a2b', daiDo: 0.55, songCu: 0.28 },
};

/** Máy quay: az, el là hướng nhìn (độ). rong là chiều cao nhìn thấy (mm). kx, ky là chỗ của điểm nhìn trên màn hình (0 đến 1). */
export interface GocNhin { az: number; el: number; rong: number; fov: number; kx: number; ky: number; tx: number; ty: number; mo: number }
const g = (az: number, el: number, rong: number, fov: number, kx: number, ky: number, tx = 0, ty = 0, mo = 0): GocNhin => ({ az, el, rong, fov, kx, ky, tx, ty, mo });
/** mo = 1 là số liệu đã trải ra thành trục thời gian (màn Replay). */
export const NHIN: Record<Kieu, Record<Man, GocNhin>> = {
  1: { ai: g(-12, 6, 860, 21, 0.625, 0.46), live: g(-10, 6, 770, 21, 0.612, 0.452), replay: g(0, 0, 1240, 21, 0.785, 0.335, 0, 0, 1), baseline: g(-4, 3, 775, 21, 0.545, 0.418), setup: g(-33, 11, 850, 21, 0.752, 0.47) },
  2: { ai: g(-10, 8, 980, 1.6, 0.62, 0.46), live: g(0, 0, 985, 1.6, 0.372, 0.4), replay: g(0, 0, 1240, 1.6, 0.44, 0.345, 0, 0, 1), baseline: g(0, 0, 862, 1.6, 0.575, 0.412), setup: g(-35, 24, 880, 1.6, 0.762, 0.47) },
  3: { ai: g(-8, 5, 720, 24, 0.62, 0.46), live: g(-6, 5, 605, 24, 0.168, 0.335), replay: g(0, 0, 1150, 24, 0.105, 0.285, 0, 0, 1), baseline: g(-3, 3, 612, 24, 0.158, 0.322), setup: g(28, 12, 700, 24, 0.17, 0.46) },
};

/** Trục thời gian của màn Replay, tính bằng u: cách mép trái, cách mép phải, đáy hàng dòng điện, chiều cao, giữa hàng EMG (cách mép dưới). */
export const BANG: Record<Kieu, { trai: number; phai: number; day: number; cao: number; emg: number }> = {
  1: { trai: 11.5, phai: 5, day: 12.6, cao: 8, emg: 9 }, 2: { trai: 11.5, phai: 3, day: 12.9, cao: 8, emg: 9.3 }, 3: { trai: 11.5, phai: 4, day: 12.6, cao: 8.6, emg: 8.8 },
};
/** Dòng điện lớn nhất vẽ được trên trục thời gian (A). INA219 chỉ đọc tới 3,2 A. */
export const DONG_MAX = 3.3;

type ThamSo = [mau: string, nham: number, kimLoai: number];
const VL: Record<1 | 3, Record<VatLieu, ThamSo>> = {
  1: { nhua: ['#eeeeea', 0.58, 0], kim: ['#b9bec1', 0.24, 1], vo: ['#6d7478', 0.34, 0.6], nhom: ['#c3c8cb', 0.36, 0.92], vanh: ['#f2f2ef', 0.62, 0], ghim: ['#8e9599', 0.22, 1], kimchi: ['#14171a', 0.5, 0] },
  3: { nhua: ['#8b8375', 0.36, 0.62], kim: ['#f4eddd', 0.18, 1], vo: ['#57524a', 0.3, 0.85], nhom: ['#6b655a', 0.4, 0.8], vanh: ['#2b2926', 0.42, 0.7], ghim: ['#ece5d6', 0.18, 1], kimchi: ['#f1ece0', 0.5, 0] },
};
/** Kiểu 3: cẳng tay là kim đồng hồ nên sáng hơn phần còn lại. */
const KIM_DONG_HO: ThamSo = ['#f3ecdc', 0.27, 0.78];

export function vatLieu(k: 1 | 3): Record<VatLieu | 'kimdongho', T.MeshStandardMaterial> {
  const tao = ([mau, roughness, metalness]: ThamSo) => new T.MeshStandardMaterial({ color: mau, roughness, metalness });
  const ra = Object.fromEntries(Object.entries(VL[k]).map(([ten, ts]) => [ten, tao(ts)])) as Record<VatLieu | 'kimdongho', T.MeshStandardMaterial>;
  ra.kimdongho = tao(k === 3 ? KIM_DONG_HO : VL[1].nhua);
  return ra;
}

/** Phòng đèn để kim loại và nhựa có thứ mà phản chiếu. Kiểu 1: phòng chụp sáng. Kiểu 3: phòng tối, vài dải đèn hẹp. */
export function phongDen(R: T.WebGLRenderer, k: 1 | 3): T.Texture {
  const s = new T.Scene(), hop = (w: number, h: number, d: number, x: number, y: number, z: number, sang: number, mau = '#ffffff') => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(mau).multiplyScalar(sang), side: T.DoubleSide })); m.position.set(x, y, z); s.add(m);
  };
  if (k === 1) {
    hop(20, 20, 20, 0, 0, 0, 0.62, '#f3f6f8');
    hop(9, 0.2, 9, -1, 8, 2, 5.5); hop(0.2, 9, 5, -9, 1, 4, 3.4); hop(5, 5, 0.2, 5, 4, 9, 1.8);
    hop(0.2, 12, 3, 8.8, 0, -1, 0.02); hop(3, 12, 0.2, -5, 0, -9, 0.05);     // tấm đen hai bên để viền nhựa trắng không chìm vào nền
  } else {
    hop(20, 20, 20, 0, 0, 0, 0.09, '#ffe9cf');
    hop(1.1, 0.2, 14, -4, 8, 0, 15, '#fff1dd'); hop(0.2, 11, 1.2, -9, 1, 5, 12, '#fff4e6'); hop(0.2, 9, 0.9, 9, 2, 3, 7, '#ffe3c4'); hop(16, 12, 0.1, 0, 0, 9.7, 0.62, '#fff3e2'); hop(8, 1.6, 0.2, 0, 5, 9, 7); hop(2.4, 7, 0.2, -6, 0, 9, 3.2, '#ffefdc');
  }
  const p = new T.PMREMGenerator(R), t = p.fromScene(s, 0.035).texture; p.dispose();
  return t;
}

const DINH = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const NGAU_NHIEN = 'float nn(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}';

/** Tấm phủ kín màn hình, dùng cho mọi bước xử lý ảnh. */
export class TamPhu {
  private s = new T.Scene(); private c = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private m: T.Mesh;
  constructor() { this.m = new T.Mesh(new T.PlaneGeometry(2, 2)); this.m.frustumCulled = false; this.s.add(this.m); }
  ve(R: T.WebGLRenderer, vl: T.Material, dich: T.WebGLRenderTarget | null, xoa = true): void {
    this.m.material = vl; R.setRenderTarget(dich); const cu = R.autoClear; R.autoClear = xoa; R.render(this.s, this.c); R.autoClear = cu;
  }
}

export const taoVlTam = (manh: string, u: Record<string, T.IUniform>): T.ShaderMaterial => new T.ShaderMaterial({ vertexShader: DINH, fragmentShader: manh, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });

// ===== KIỂU 2: ghi hướng mặt, số hiệu chi tiết và độ xa vào một ảnh, rồi tìm mép để kẻ nét =====
/** Khoảng cách từ máy quay tới khuỷu. Trừ đi trước khi ghi, để số độ xa nhỏ và chính xác. */
export const XA_CHUNG = { value: 0 };
export const taoVlHuong = (ma: number): T.ShaderMaterial => new T.ShaderMaterial({
  uniforms: { ma: { value: ma }, xa: XA_CHUNG }, side: T.DoubleSide,
  vertexShader: 'varying vec3 n;varying float d;uniform float xa;void main(){n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);d=p.z+xa;gl_Position=projectionMatrix*p;}',
  fragmentShader: 'uniform float ma;varying vec3 n;varying float d;void main(){vec3 m=normalize(n);if(!gl_FrontFacing)m=-m;gl_FragColor=vec4(m.xy,ma,d);}',
});

export const VL_KE_NET = {
  manh: `
varying vec2 vUv; uniform sampler2D anh; uniform vec2 px; uniform vec3 giay, muc; uniform float day, canh; ${NGAU_NHIEN}
// Nét bao ngoài dày, nét gờ bên trong mảnh, đúng cách vẽ kỹ thuật
void main(){
  vec4 c=texture2D(anh,vUv); float vien=0.,gap=0.;
  vec3 nc=vec3(c.xy,sqrt(max(0.,1.-dot(c.xy,c.xy))));
  if(c.z<.5){vec2 k=px*day*1.05;                                        // nền trống, quanh đó cũng trống: khỏi tìm mép
    if(texture2D(anh,vUv+vec2(k.x,0.)).z+texture2D(anh,vUv-vec2(k.x,0.)).z+texture2D(anh,vUv+vec2(0.,k.y)).z+texture2D(anh,vUv-vec2(0.,k.y)).z<.5){gl_FragColor=vec4(giay*(1.-.10*smoothstep(.35,.95,length((vUv-.5)*vec2(1.1,1.))))+(nn(floor(gl_FragCoord.xy*.5))-.5)*.005,1.);return;}}
  for(int i=0;i<12;i++){float a=float(i)*.5236;vec2 h=vec2(cos(a),sin(a));
    vec4 s=texture2D(anh,vUv+h*px*day*(i%2==0?1.:.55));
    float dd=abs(s.w-c.w); vien+=(abs(s.z-c.z)>.5||(c.z>.5&&dd>9.))?1.:0.;
    vec4 q=texture2D(anh,vUv+h*px*day*(i%2==0?.62:.34));
    if(q.z==c.z&&c.z>.5){vec3 nq=vec3(q.xy,sqrt(max(0.,1.-dot(q.xy,q.xy))));gap+=dot(nq,nc)<.86?1.:0.;}
  }
  float net=max(smoothstep(.02,.26,vien/12.),.8*smoothstep(.02,.3,gap/12.));
  float giayNham=(nn(floor(gl_FragCoord.xy*.5))-.5)*.005;             // hạt giấy rất nhẹ
  vec3 nen=giay*(1.-.10*smoothstep(.35,.95,length((vUv-.5)*vec2(1.1,1.))))+giayNham;
  float trong_=c.z>.5?.06:0.;                                          // thân chi tiết sáng hơn giấy một chút
  gl_FragColor=vec4(mix(nen+trong_*vec3(.35,.5,.9),muc,net*canh),1.);
}`,
};

// ===== KIỂU 1: phông giấy sau lưng khung, có bóng đổ mềm =====
export const VL_PHONG = {
  dinh: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  manh: `
varying vec3 p; uniform sampler2D xa; uniform mat4 den; uniform vec3 sang, toi; uniform float rong; ${NGAU_NHIEN}
void main(){
  float d=length((p.xy-vec2(20.,70.))*vec2(.72,1.));
  vec3 c=mix(sang,toi,smoothstep(120.,1000.,d/rong));                   // đèn chiếu vào khung, tối dần ra mép
  vec4 q=den*vec4(p,1.); vec2 uv=q.xy*.5+.5; float trongAnh=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  c*=1.-.46*texture2D(xa,uv).r*trongAnh;
  c+=(nn(gl_FragCoord.xy)-.5)*.006;                                     // chống sọc màu
  gl_FragColor=vec4(c,1.);
}`,
};

export const VL_NHOE = `
varying vec2 vUv; uniform sampler2D anh; uniform vec2 buoc;
void main(){float t=0.,w=0.;for(int i=-9;i<=9;i++){float k=exp(-float(i*i)/30.);t+=texture2D(anh,vUv+buoc*float(i)).r*k;w+=k;}gl_FragColor=vec4(vec3(t/w),1.);}`;

// ===== KIỂU 3: mặt số chải tia từ tâm khuỷu =====
export const VL_MAT_SO = `
varying vec2 vUv; uniform vec2 tam; uniform float tiLe, lech; uniform vec3 nen; ${NGAU_NHIEN}
void main(){
  vec2 v=(vUv-tam)*vec2(tiLe,1.); float r=length(v), a=atan(v.y,v.x);
  float tia=.6*(nn(vec2(floor(a*430.),1.))-.5)+.4*(nn(vec2(floor(a*1130.),2.))-.5);
  float anh=pow(abs(cos(a-1.05+lech)),22.)+.7*pow(abs(cos(a+.62+lech)),30.);         // hai vệt sáng của mặt số chải tia
  vec3 c=nen*(1.+anh*.55*(1.-.35*r)+tia*(.05+.5*anh));
  c*=1.-.32*smoothstep(.55,1.7,r); c+=(nn(gl_FragCoord.xy)-.5)*.0022;
  gl_FragColor=vec4(c,1.);
}`;

// ===== GHÉP LỚP: lúc đổi kiểu, kiểu mới phủ lên kiểu cũ, mỗi kiểu phủ một cách =====
export const VL_GHEP = `
varying vec2 vUv; uniform sampler2D a,b; uniform float p,co,kieu,tiLe,cao; uniform vec2 tam; uniform vec3 mucNet;
vec3 hien(vec3 x){x=mix(x*12.92,1.055*pow(max(x,vec3(0.)),vec3(.41666))-.055,step(.0031308,x));vec3 h=max(x-.9,0.);return min(x,.9)+.1*(1.-exp(-h/.1));}
void main(){
  vec3 A=hien(texture2D(a,vUv).rgb); if(co<.5){gl_FragColor=vec4(A,1.);return;}
  vec3 B=hien(texture2D(b,vUv).rgb); float m=0.,net=0.;
  if(kieu<1.5){                                                          // Bàn chụp: phông giấy kéo từ trên xuống
    float y=1.-vUv.y, c=p*1.09; m=step(y,c); float h=.034;
    float t=(c-y)/h; if(t>0.&&t<1.)B=mix(B,vec3(.93)*(.52+.5*sin(3.1416*pow(t,.8))),.94);
    if(y>c)A*=1.-.4*exp(-(y-c)/.03);
  }else if(kieu<2.5){                                                    // Bản vẽ: thanh kẻ chạy ngang
    float c=p*1.004; m=step(vUv.x,c); net=1.-smoothstep(0.,1.6/cao,abs(vUv.x-c)*tiLe);
  }else{                                                                 // Đồng hồ: kim quét quanh khuỷu, từ 0 độ
    vec2 v=(vUv-tam)*vec2(tiLe,1.); float g=atan(v.x,-v.y); if(g<0.)g+=6.28318; float c=p*6.2832; m=step(g,c);
    float dx=length(v)*sin(g-c); net=(cos(g-c)>0.?1.:0.)*(1.-smoothstep(0.,2./cao,abs(dx)));
  }
  if(p>.9995){m=1.;net=0.;} if(p<.0005){m=0.;net=0.;}
  gl_FragColor=vec4(mix(mix(A,B,m),mucNet,net),1.);
}`;
