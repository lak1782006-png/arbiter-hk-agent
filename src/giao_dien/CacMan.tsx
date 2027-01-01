// CACMAN.TSX — Replay, Baseline, Setup screens (trilingual EN / 繁中 / VI synced with shared langStore).
import { useRef, type CSSProperties, type PointerEvent as Bam, type ReactNode } from 'react';
import { useLang } from '../agent/langStore.ts';
import { BANG } from '../canh/kieu_dung.ts';
import { GONG_GAP, bonCauHoi, type Luot } from '../luat/co_che.ts';
import { so, type PhanTich } from '../luat/giai_thich.ts';
import { coWebSerial } from '../nguon/cap_usb.ts';
import { type Kho, type Kieu } from '../nguon/kho.ts';
import { KIEU_LABEL, UI_TEXT, VERDICT_LABEL, trScenario } from './ui_i18n.ts';

const u = (x: number) => `calc(var(--u)*${x})`;

export const dangKhoa = (k: Kho): boolean => k.cap === 'da noi' && k.cam_bien.xi_lanh === 'khoa';
export const CHU_KHOA = 'Actuator locked in firmware.';

export function NutGiu({ k }: { k: Kho }): ReactNode {
  const lang = useLang();
  const tx = UI_TEXT[lang];
  return (
    <>
      {(['g', 'u'] as const).map((c) => (
        <button
          key={c}
          className={'chay nut-giu' + (k.nut.dang === c ? ' dang' : '')}
          disabled={k.cap !== 'da noi' || dangKhoa(k)}
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              k.nut.giu(c);
            }
          }}
        >
          {c === 'g' ? tx.holdFlex : tx.holdExtend}
        </button>
      ))}
    </>
  );
}

// ===== REPLAY =====
function cacBuoc(p: PhanTich, het: number, lang: 'en' | 'zh' | 'vi'): { luc: number; cau: string; phu?: string; la?: boolean }[] {
  const sec = lang === 'vi' ? ' giây' : lang === 'zh' ? ' 秒' : ' s';
  if (p.dau < 0) {
    return [
      { luc: 0, cau: lang === 'zh' ? '負載正常' : lang === 'vi' ? 'Khung không nặng hơn bình thường' : 'Torque load nominal' },
      { luc: 0, cau: lang === 'zh' ? '肌電放鬆' : lang === 'vi' ? 'Cơ không gồng' : 'EMG relaxed' },
      { luc: het, cau: lang === 'zh' ? '未發現異常' : lang === 'vi' ? 'Không có dấu hiệu nào' : 'No anomalies detected', phu: VERDICT_LABEL[lang]['BINH THUONG'], la: false },
    ];
  }
  const t = (x: number) => so(x, 1) + sec;
  const ra: { luc: number; cau: string; phu?: string; la?: boolean }[] = [];
  const nangTruoc = p.nang_luc !== null && (p.gong_luc === null || p.nang_luc <= p.gong_luc);
  if (p.da_lanh && p.nang_luc !== p.luc_dau && p.gong_luc !== p.luc_dau) {
    ra.push({ luc: p.luc_dau, cau: lang === 'zh' ? '皮膚降溫 >2 °C' : lang === 'vi' ? 'Da nguội đi hơn 2 °C' : 'Skin temp dropped >2 °C', phu: `@ ${t(p.luc_dau)}`, la: true });
  } else if (p.vuot_bien && !p.nang && !p.gong) {
    ra.push({ luc: p.luc_dau, cau: lang === 'zh' ? '角度超出舒適範圍' : lang === 'vi' ? 'Góc ra ngoài vùng thoải mái' : 'Angle exceeded comfort arc', phu: `@ ${t(p.luc_dau)}`, la: true });
  } else {
    const firstLabel = nangTruoc
      ? (p.dung_im ? (lang === 'zh' ? '有電但卡阻' : lang === 'vi' ? 'Có điện mà khung đứng im' : 'Motor stalled') : (lang === 'zh' ? '電流負載上升' : lang === 'vi' ? 'Khung nặng hơn bình thường' : 'Load spike'))
      : (lang === 'zh' ? '肌電發力升高' : lang === 'vi' ? 'Cơ gồng' : 'EMG surge');
    ra.push({ luc: p.luc_dau, cau: firstLabel, phu: `${t(p.luc_dau)} · ${so(p.goc, 0)}°`, la: true });
  }
  if (p.nang && p.gong) {
    const sau = nangTruoc ? p.gong_luc! : p.nang_luc!;
    const secondLabel = nangTruoc ? (lang === 'zh' ? '肌電發力升高' : lang === 'vi' ? 'Cơ gồng' : 'EMG surge') : (lang === 'zh' ? '電流負載上升' : lang === 'vi' ? 'Khung nặng hơn bình thường' : 'Load spike');
    ra.push({ luc: sau, cau: secondLabel, phu: `+${t(Math.abs(p.nang_luc! - p.gong_luc!))}`, la: true });
  } else {
    ra.push({ luc: Math.min(p.het_xem, het), cau: p.nang ? (lang === 'zh' ? '無肌電升高' : lang === 'vi' ? 'Cơ không gồng' : 'No EMG surge') : (lang === 'zh' ? '電流正常' : lang === 'vi' ? 'Khung không nặng hơn' : 'Torque nominal'), phu: UI_TEXT[lang].lookWindow });
  }
  if (!p.da_lanh) {
    ra.push({ luc: Math.min(p.het_xem, het), cau: p.vuot_bien ? (lang === 'zh' ? '超出舒適角' : lang === 'vi' ? 'Góc đã vượt vùng thoải mái' : 'Beyond comfort arc') : p.gan_bien ? (lang === 'zh' ? '接近限位' : lang === 'vi' ? 'Đang gần giới hạn góc' : 'Near ROM limit') : (lang === 'zh' ? '遠離限位' : lang === 'vi' ? 'Còn xa giới hạn góc' : 'Inside safe ROM'), la: p.gan_bien || p.vuot_bien });
  }
  return ra;
}

export function ManReplay({ k, kieu }: { k: Kho; kieu: Kieu }): ReactNode {
  const lang = useLang();
  const tx = UI_TEXT[lang];
  const p = k.pt_ca_luot;
  const T = k.doDai || 1;
  const B = BANG[kieu];
  const khung = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const cho = (t: number) => `${(t / T) * 100}%`;
  const tua = (e: Bam) => {
    const r = khung.current!.getBoundingClientRect();
    k.tua(((e.clientX - r.left) / r.width) * T);
  };
  const buocGiay = T > 40 ? 10 : T > 12 ? 2 : 1;
  const vach: number[] = [];
  for (let t = 0; t <= T + 0.01; t += buocGiay) vach.push(t);
  const dau = p && p.dau >= 0;

  return (
    <>
      {p && (
        <ol className="buoc o">
          {cacBuoc(p, T, lang).map((b, i) => (
            <li key={i} data-luc={b.luc} className={b.la ? 'la' : ''}>
              <b>{b.cau}</b>
              {b.phu && <span>{b.phu}</span>}
            </li>
          ))}
          <li className="luat" data-luc={k.chot_luc ?? (dau ? p.het_xem : T)}>
            <span>{tx.ruleUsed}</span>
            <b>→ {VERDICT_LABEL[lang][p.ket_luan]}</b>
          </li>
        </ol>
      )}
      <div
        className="truc"
        ref={khung}
        tabIndex={0}
        role="slider"
        aria-label="Timeline"
        aria-valuemin={0}
        aria-valuemax={+T.toFixed(1)}
        aria-valuenow={+k.thoiGian.toFixed(1)}
        style={{ left: u(B.trai), right: u(B.phai), bottom: u(B.emg - 2.4), height: u(B.day - B.emg + 2.4 + B.cao) } as CSSProperties}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          k.chay = false;
          k.bao();
          tua(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) tua(e);
        }}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0;
          if (d) {
            e.preventDefault();
            k.chay = false;
            k.tua(k.thoiGian + d);
            k.bao();
          }
        }}
      >
        {vach.map((t) => (
          <span className="giay" key={t} style={{ left: cho(t) }}>
            {t}
          </span>
        ))}
        {dau && (
          <div className="cua-so" style={{ left: cho(p.luc_dau), width: cho(Math.min(1.5, T - p.luc_dau)) }}>
            <span>{tx.lookWindow}</span>
          </div>
        )}
        {dau && p.nang_luc !== null && (
          <div className={`moc nang ${p.gong_luc === null || p.nang_luc <= p.gong_luc ? 'truoc' : 'sau'}`} style={{ left: cho(p.nang_luc), bottom: u(B.day - B.emg + 2.4) }}>
            <span>ΔI</span>
          </div>
        )}
        {dau && p.gong_luc !== null && (
          <div className={`moc gong ${p.nang_luc === null || p.gong_luc < p.nang_luc ? 'truoc' : 'sau'}`} style={{ left: cho(p.gong_luc), top: u(B.day + B.cao - B.emg - 2.5) }}>
            <span>EMG</span>
          </div>
        )}
        {k.chot_luc !== null && (
          <div className={`moc chot ${k.chot_luc / T > 0.93 ? 'phai' : ''}`} style={{ left: cho(k.chot_luc) }}>
            <span>{tx.markerLock}</span>
          </div>
        )}
        <div className="dau-doc" data-dau-doc>
          <b data-so="giay" />
        </div>
      </div>
      <span className="ten-hang" style={{ bottom: u(B.day + B.cao * 0.32) }}>{tx.rowCurrent}</span>
      <span className="ten-hang" style={{ bottom: u(B.emg - 0.8) }}>{tx.rowEmg}</span>
      <div className="dk xem o">
        <button className="chay" onClick={() => k.batTat()}>
          {k.chay ? tx.pause : k.thoiGian >= T - 0.02 ? tx.replayAgain : tx.play}
        </button>
        {[0.25, 0.5, 1].map((x) => (
          <button key={x} aria-current={k.toc_do_phat === x} onClick={() => { k.toc_do_phat = x; k.bao(); }}>
            {x === 0.25 ? tx.slow4 : x === 0.5 ? tx.slow2 : tx.normalSpeed}
          </button>
        ))}
        <label>
          {tx.runLabel}{' '}
          <select value={k.luot.ma} onChange={(e) => k.chonMa(e.target.value)}>
            {!k.cacLuot().includes(k.luot) && <option value={k.luot.ma}>{trScenario(k.luot.ten, lang)}</option>}
            {k.cacLuot().map((l) => (
              <option key={l.ma} value={l.ma}>
                {trScenario(l.ten, lang)}
              </option>
            ))}
          </select>
        </label>
        <button className="mo-file" onClick={() => file.current!.click()}>
          {tx.openCsv}
        </button>
        {k.nguon === 'phat_lai' && <button onClick={() => k.dungMoPhong()}>{tx.backToDefault}</button>}
        <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files); e.target.value = ''; }} />
        {k.loi_file && <span className="loi-file">{k.loi_file}</span>}
      </div>
    </>
  );
}

// ===== BASELINE =====
function coGong(l: Luot, k: Kho): boolean {
  return !!k.bc && bonCauHoi(l, k.bc).co_gong.some(Boolean);
}

export function ManBaseline({ k }: { k: Kho }): ReactNode {
  const lang = useLang();
  const tx = UI_TEXT[lang];
  const ds = k.cacLuotMau();
  const bc = k.bc;
  const file = useRef<HTMLInputElement>(null);
  const mp = k.nguon === 'mo_phong';
  const ghi = k.nguon === 'truc_tiep' && k.dang_ghi_mau;

  return (
    <>
      <div className="lo-mau o" role="img" aria-label={`${ds.length}/5`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`${i < ds.length ? 'co' : ''} ${i === ds.length && (k.dang_hinh_thanh || k.dang_ghi_mau) ? 'dang' : ''} ${ds[i] && !mp && coGong(ds[i], k) ? 'hong' : ''}`}>
            <s />
            <i>{i + 1}</i>
          </span>
        ))}
        <small>{ds.length < 3 ? tx.baselineMin3 : `${ds.length} ${tx.baselineNeedMore}`}</small>
      </div>
      <dl className="so-mau o">
        <div><dt>{tx.baselineThresLoad}</dt><dd>{bc ? so(bc.nguong, 2) + ' A' : '--'}</dd></div>
        <div><dt>{tx.baselineThresEmg}</dt><dd>{bc ? so(bc.emg_nghi * GONG_GAP, 1) : '--'}</dd></div>
        <div><dt>{tx.baselineComfortArc}</dt><dd>{bc ? `${so(bc.goc_duoi, 0)}° – ${so(bc.goc_gap, 0)}°` : '--'}</dd></div>
      </dl>
      <div className="dk mau o">
        {mp ? (
          <button className="chay" disabled={k.dang_hinh_thanh} onClick={() => k.batDauHinhThanh()}>
            {tx.baselineReplayAnim}
          </button>
        ) : ghi ? (
          <>
            <NutGiu k={k} />
            <button onClick={() => k.batGhiMau(false)}>{tx.baselineStopRec}</button>
          </>
        ) : (
          k.nguon === 'truc_tiep' && <button className="chay" onClick={() => k.batGhiMau(true)}>{tx.baselineRecord}</button>
        )}
        {!mp && !ghi && ds.length > 0 && <button onClick={() => k.xoaMau()}>{tx.baselineClear}</button>}
        {!ghi && <button onClick={() => file.current!.click()}>{tx.baselineOpenCsv}</button>}
        <input ref={file} type="file" accept=".csv" multiple hidden onChange={(e) => { if (e.target.files?.length) void k.moFile(e.target.files, true); e.target.value = ''; }} />
        <small>{tx.baselineHint}</small>
        {k.loi_file && <span className="loi-file">{k.loi_file}</span>}
      </div>
    </>
  );
}

// ===== SETUP =====
export function ManSetup({ k }: { k: Kho }): ReactNode {
  const lang = useLang();
  const tx = UI_TEXT[lang];
  const noi = k.cap === 'da noi';
  const c = k.cam_bien;
  const tt = k.nguon === 'truc_tiep';

  const hang = (ten: string, viec: string, gt: string, tot: string | null, lop: string) => (
    <div className={`cb ${lop} ${noi && lop !== 'emg' ? (tot === 'OK' ? 'tot' : tot ? 'hong' : '') : ''}`}>
      <dt>{ten}<small>{viec}</small></dt>
      <dd data-so={noi || !tt ? gt : undefined}>--</dd>
      <span>{noi ? tot ?? '…' : tt ? tx.setupNotConnected : tx.setupStandbyMode}</span>
    </div>
  );

  return (
    <>
      <div className="noi o">
        <button className="chinh" disabled={(k.cap === 'dang noi' && !k.loi_cap) || !coWebSerial()} onClick={() => void (noi || k.cap === 'dang noi' ? k.ngatMach() : k.noiMach())}>
          {noi ? tx.setupDisconnect : k.cap === 'dang noi' ? tx.setupConnecting : k.cap === 'mat ket noi' ? tx.setupReconnect : tx.setupConnect}
        </button>
        {tt && <button onClick={() => k.dungMoPhong()}>Standby</button>}
        {!coWebSerial() && <small>Use Chrome or Edge for Web Serial USB.</small>}
        <div className="mach-bao" style={{ marginTop: 10 }}>
          <span>ESP32-S3 · Web Serial 115,200 baud (~50 Hz)</span>
          {k.loi_bao.slice(-3).map((s, i) => <span key={i}>{s}</span>)}
        </div>
      </div>
      <dl className="cam-bien o">
        {hang(tx.angleLabel, 'AS5600 (0x36)', 'goc', c.as5600 === 'tot' ? 'OK' : c.as5600, 'as')}
        {hang(tx.currentLabel, 'INA219 (0x40)', 'dong', c.ina219 === 'tot' ? 'OK' : c.ina219, 'ina')}
        {hang('EMG', 'SEN0240 (ADC1)', 'emg_tho', noi ? 'OK' : null, 'emg')}
        <div className={`cb xl ${noi ? (c.xi_lanh === 'chay' ? 'tot' : 'hong') : ''}`}>
          <dt>Actuator<small>BTS7960</small></dt>
          <dd />
          <span>{noi ? (c.xi_lanh === 'chay' ? 'OK' : 'LOCKED') : tt ? tx.setupNotConnected : tx.setupStandbyMode}</span>
        </div>
      </dl>
      <div className="chinh-goc o">
        <div className="hai-nut">
          <button disabled={!noi} onClick={() => k.datGoc0()}>{tx.setupAngleZero}</button>
          <button disabled={!noi} onClick={() => k.daoChieu()}>{tx.setupInvertAngle}</button>
        </div>
        <label className="truot">
          {tx.setupSoftStop} <b>{k.goc_dung}°</b>
          <input type="range" min={25} max={95} step={1} value={k.goc_dung} style={{ '--p': (k.goc_dung - 25) / 70 } as CSSProperties} onChange={(e) => k.datGocDung(+e.target.value, false)} onPointerUp={() => k.datGocDung(k.goc_dung)} onKeyUp={() => k.datGocDung(k.goc_dung)} />
        </label>
        <div className="hang">
          <span>{tx.setupM4Pin}</span>
          <div>{[30, 45, 60, 75, 90, 105].map((g) => <button key={g} aria-current={k.goc_chot === g} onClick={() => k.datChot(g)}>{g}°</button>)}</div>
        </div>
        <div className="hang">
          <span>{tx.setupEmgSite}</span>
          <div>{([['bap_tay', tx.setupBicep], ['cang_tay', tx.setupForearm]] as const).map(([m, t]) => <button key={m} aria-current={k.cho_emg === m} onClick={() => k.datChoEmg(m)}>{t}</button>)}</div>
        </div>
        <div className="hang">
          <span>{tx.setupStyle}</span>
          <div>{([1, 2, 3] as Kieu[]).map((x) => <button key={x} aria-current={k.kieu === x} onClick={() => k.doiKieu(x)}>{KIEU_LABEL[lang][x]}</button>)}</div>
        </div>
      </div>
    </>
  );
}
