// SO_DO_DAY.TS - Dây nào cắm vào đâu. Màn Wiring (3D và bảng chân) cùng đọc từ đây.
// Chân đúng theo config.h của 02d và sơ đồ D1, thêm INA219.

export type LoaiDay = '3v3' | '5v' | 'gnd' | 'sda' | 'scl' | 'do' | 'lai' | '12v' | 'am';
export const MAU_DAY: Record<LoaiDay, string> = { '3v3': '#ee7d0b', '5v': '#d62828', gnd: '#23272a', sda: '#d9a400', scl: '#2e9e44', do: '#1f6fd1', lai: '#7a3db8', '12v': '#a3001a', am: '#23272a' };
export type MaMon = 'ina' | 'bts' | 'nguon' | 'as' | 'gsr' | 'emg' | 'tim';

/** chan: chữ in trên món đó. noi: cắm vào đâu. den: chân nào của món nào trong hình 3D (bỏ trống thì không có dây). */
export interface Chan { chan: string; noi: string; loai: LoaiDay; den?: string }
export interface Mon { ma: MaMon; ten: string; viec: string; chan: Chan[]; trong?: string; luu: string }

export const CAC_MON: Mon[] = [
  { ma: 'ina', ten: 'INA219', viec: 'Đo dòng điện của xi lanh. Tay chống lại hoặc khung bị kẹt thì dòng tăng.', chan: [
    { chan: 'VCC', noi: '3V3', loai: '3v3', den: 'P3V3' }, { chan: 'GND', noi: 'GND', loai: 'gnd', den: 'PGND' }, { chan: 'SDA', noi: 'chân 8', loai: 'sda', den: 'P8' }, { chan: 'SCL', noi: 'chân 9', loai: 'scl', den: 'P9' },
    { chan: 'VIN+', noi: 'dương 12 V, sau nút dừng', loai: '12v' }, { chan: 'VIN−', noi: 'B+ của BTS7960', loai: '12v' }],
    luu: 'Nằm giữa nút dừng và BTS7960. Không gắn vào hai dây đi ra xi lanh. INA219 chỉ đo được tới 3,2 A nên phải có cầu chì 3 A.' },
  { ma: 'bts', ten: 'BTS7960', viec: 'Cấp điện cho xi lanh thò ra, rút vào, nhanh hay chậm.', chan: [
    { chan: 'RPWM', noi: 'chân 42', loai: 'lai', den: 'P42' }, { chan: 'LPWM', noi: 'chân 41', loai: 'lai', den: 'P41' }, { chan: 'R_EN', noi: 'chân 40', loai: 'lai', den: 'P40' }, { chan: 'L_EN', noi: 'chân 38', loai: 'lai', den: 'P38' }, { chan: 'VCC', noi: '3V3', loai: '3v3', den: 'P3V3' }, { chan: 'GND', noi: 'GND', loai: 'gnd', den: 'PGND' },
    { chan: 'B+', noi: 'VIN− của INA219', loai: '12v' }, { chan: 'B−', noi: 'âm 12 V', loai: 'am' }, { chan: 'M+ M−', noi: 'hai dây xi lanh', loai: '12v' }],
    trong: 'R_IS, L_IS', luu: 'Dây 12 V chỉ vào cọc B+ B−. Không được chạm vào ESP32.' },
  { ma: 'nguon', ten: 'Nguồn 12 V', viec: 'Adapter, cầu chì 3 A và nút dừng nối thành một hàng trên dây dương.', chan: [
    { chan: 'Dương adapter', noi: 'cầu chì 3 A', loai: '12v' }, { chan: 'Cầu chì', noi: 'nút dừng', loai: '12v' }, { chan: 'Nút dừng', noi: 'VIN+ của INA219', loai: '12v' }, { chan: 'Âm adapter', noi: 'B− của BTS7960', loai: 'am' }],
    luu: 'Bấm nút dừng là xi lanh mất điện thật, không cần qua ESP32.' },
  { ma: 'as', ten: 'AS5600', viec: 'Đo góc khuỷu bằng nam châm gắn trên trục.', chan: [
    { chan: 'VCC', noi: '3V3', loai: '3v3', den: 'T3V3' }, { chan: 'GND', noi: 'GND', loai: 'gnd', den: 'TGND' }, { chan: 'SDA', noi: 'chân 8', loai: 'sda', den: 'T8' }, { chan: 'SCL', noi: 'chân 9', loai: 'scl', den: 'T9' }],
    trong: 'DIR, OUT', luu: 'Nam châm phải nằm đúng giữa chip và thật sát mà không chạm.' },
  { ma: 'gsr', ten: 'GSR', viec: 'Đo độ ẩm của da. Đây là số đưa vào học máy.', chan: [
    { chan: 'VCC đỏ', noi: '3V3', loai: '3v3', den: 'T3V3' }, { chan: 'GND đen', noi: 'GND', loai: 'gnd', den: 'TGND' }, { chan: 'SIG vàng', noi: 'chân 5', loai: 'do', den: 'T5' }],
    trong: 'NC trắng', luu: 'Cắm 3V3, không cắm 5V. Đeo ở ngón trỏ và ngón giữa tay trái.' },
  { ma: 'emg', ten: 'EMG SEN0240', viec: 'Đo cơ có gồng hay không.', chan: [
    { chan: '+ đỏ', noi: '5V', loai: '5v', den: 'T5V' }, { chan: '− đen', noi: 'GND', loai: 'gnd', den: 'TGND' }, { chan: 'A xanh', noi: 'chân 1', loai: 'do', den: 'T1' }],
    luu: 'Rút sạc laptop trước khi dán điện cực lên da.' },
  { ma: 'tim', ten: 'Nhịp tim SEN0518', viec: 'Đo nhịp tim và SpO2. Cứ 4 giây có một số mới.', chan: [
    { chan: 'VCC', noi: '3V3', loai: '3v3', den: 'T3V3' }, { chan: 'GND', noi: 'GND', loai: 'gnd', den: 'TGND' }, { chan: 'D/T', noi: 'chân 8', loai: 'sda', den: 'T8' }, { chan: 'C/R', noi: 'chân 9', loai: 'scl', den: 'T9' }],
    luu: 'Gạt công tắc nhỏ trên mạch sang I2C.' },
];
