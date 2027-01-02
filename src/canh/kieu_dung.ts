// KIEU_DUNG.TS - Kiểu "Bàn chụp": màu, vật liệu, đèn và máy quay của từng màn.

import * as T from 'three';
import type { Man } from '../nguon/kho.ts';
import type { VatLieu } from './hinh.ts';

/** song: nét đang đo và chữ. dai: dải bình thường. bao: chỗ bất thường, và chỉ dùng cho việc đó. */
export const MAU = { nen: '#cfd5d8', song: '#14171a', mo: '#434a4e', dai: '#7f8a90', bao: '#d9340e', daiDo: 0.55, songCu: 0.22 };

/** Máy quay: az, el là hướng nhìn (độ). rong là chiều cao nhìn thấy (mm). kx, ky là chỗ của điểm nhìn trên màn hình (0 đến 1). */
export interface GocNhin { az: number; el: number; rong: number; fov: number; kx: number; ky: number; tx: number; ty: number; mo: number }
const g = (az: number, el: number, rong: number, fov: number, kx: number, ky: number, tx = 0, ty = 0, mo = 0): GocNhin => ({ az, el, rong, fov, kx, ky, tx, ty, mo });
/** Studio dài có 3 chỗ đặt vật: khung tay ở giữa, quả đồi học máy, bàn mạch. Đổi màn là máy quay trượt sang. Số là mm theo chiều ngang. */
export const TRAM = { khung: 0, doi: 2600, mach: 5400 };
/** Màn Arm lúc tách rời khung: lại gần hơn để thấy từng chi tiết. */
export const NHIN_TACH: GocNhin = g(-34, 16, 640, 28, 0.632, 0.742);
/** Màn AI lúc điều khiển: thấy cả khung tay. Lúc xem cách tính thì máy quay sang quả đồi. */
export const NHIN_AI: GocNhin = g(-34, 12, 900, 26, 0.81, 0.45);
/** mo = 1 là số liệu đã trải ra thành trục thời gian (màn Replay). */
export const NHIN: Record<Man, GocNhin> = {
  live: g(-27, 10, 800, 27, 0.632, 0.452),
  ai: g(-33, 27, 780, 27, 0.7, 0.468, TRAM.doi, 0),
  signals: g(-34, 11, 1120, 25, 0.82, 0.44),
  arm: g(-40, 14, 800, 28, 0.61, 0.46),
  record: g(-32, 11, 1080, 25, 0.8, 0.4),
  baseline: g(-15, 6, 800, 25, 0.565, 0.425),
  replay: g(0, 0, 1240, 21, 0.785, 0.335, 0, 0, 1),
  wiring: g(-17, 12, 880, 27, 0.66, 0.5, TRAM.mach, 0),
  setup: g(-36, 12, 920, 25, 0.79, 0.47),
};

/** Trục thời gian của màn Replay, tính bằng u: cách mép trái, cách mép phải, đáy hàng dòng điện, chiều cao, giữa hàng EMG (cách mép dưới). */
export const BANG = { trai: 11.5, phai: 5, day: 12.6, cao: 8, emg: 9 };
/** Dòng điện lớn nhất vẽ được trên trục thời gian (A). INA219 chỉ đọc tới 3,2 A. */
export const DONG_MAX = 3.3;

type ThamSo = [mau: string, nham: number, kimLoai: number];
const VL: Record<VatLieu, ThamSo> = {
  nhua: ['#eeeeea', 0.58, 0], kim: ['#b9bec1', 0.24, 1], vo: ['#6d7478', 0.34, 0.6], nhom: ['#c3c8cb', 0.36, 0.92], vanh: ['#f2f2ef', 0.62, 0], ghim: ['#8e9599', 0.22, 1], kimchi: ['#14171a', 0.5, 0],
};
export function vatLieu(): Record<VatLieu, T.MeshStandardMaterial> {
  return Object.fromEntries(Object.entries(VL).map(([ten, [mau, roughness, metalness]]) => [ten, new T.MeshStandardMaterial({ color: mau, roughness, metalness })])) as Record<VatLieu, T.MeshStandardMaterial>;
}

/** Phòng chụp sáng, để kim loại và nhựa có thứ mà phản chiếu. */
export function phongDen(R: T.WebGLRenderer): T.Texture {
  const s = new T.Scene(), hop = (w: number, h: number, d: number, x: number, y: number, z: number, sang: number, mau = '#ffffff') => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(mau).multiplyScalar(sang), side: T.DoubleSide })); m.position.set(x, y, z); s.add(m);
  };
  hop(20, 20, 20, 0, 0, 0, 0.62, '#f3f6f8');
  hop(9, 0.2, 9, -1, 8, 2, 5.5); hop(0.2, 9, 5, -9, 1, 4, 3.4); hop(5, 5, 0.2, 5, 4, 9, 1.8);
  hop(0.2, 12, 3, 8.8, 0, -1, 0.02); hop(3, 12, 0.2, -5, 0, -9, 0.05);     // tấm đen hai bên để viền nhựa trắng không chìm vào nền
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

// ===== Phông giấy sau lưng vật, có bóng đổ mềm =====
export const VL_PHONG = {
  dinh: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  manh: `
varying vec3 p; uniform sampler2D xa; uniform mat4 den; uniform vec3 sang, toi, giua; uniform float rong; ${NGAU_NHIEN}
void main(){
  float d=length((p-giua)*vec3(.72,1.,.72));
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

// ===== Bước cuối: đổi sang màu màn hình, chỗ quá sáng thì dịu lại =====
export const VL_HIEN = `
varying vec2 vUv; uniform sampler2D a;
void main(){vec3 x=texture2D(a,vUv).rgb;x=mix(x*12.92,1.055*pow(max(x,vec3(0.)),vec3(.41666))-.055,step(.0031308,x));vec3 h=max(x-.9,0.);gl_FragColor=vec4(min(x,.9)+.1*(1.-exp(-h/.1)),1.);}`;
