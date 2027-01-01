// LOPCHU.TSX — Full trilingual left-screen shell synced with shared langStore (EN / 繁中 / VI).
import { Fragment, memo, type ReactNode } from 'react';
import { useLang } from '../agent/langStore.ts';
import type { Lang } from '../agent/i18n.ts';
import { CAC_MAN, dungKho, type Kho, type Kieu, type Man } from '../nguon/kho.ts';
import { ManBaseline, ManReplay, ManSetup, NutGiu, dangKhoa } from './CacMan.tsx';
import { ManAI } from './ManAI.tsx';
import { KIEU_LABEL, MAN_LABEL, UI_TEXT, VERDICT_LABEL, trScenario } from './ui_i18n.ts';

const LO = [0, 15, 30, 45, 60, 75, 90, 105];

const thieuSo = (k: Kho): boolean => !!k.thieu && k.trang_thai !== 'da chot' && k.trang_thai !== 'chua co mau' && (k.man === 'live' || k.man === 'replay');

function cauChinh(k: Kho, lang: Lang): string {
  const tx = UI_TEXT[lang];
  if (k.man === 'baseline') {
    const n = k.cacLuotMau().length;
    if (k.dang_hinh_thanh) return lang === 'zh' ? `放鬆回合 ${n + 1}` : lang === 'vi' ? `Lượt thả lỏng ${n + 1}` : `Relaxed run ${n + 1}`;
    return k.bc ? tx.baselineReady : n ? `${n} ${tx.baselineNeedMore}` : tx.baselineEmpty;
  }
  if (k.man === 'setup') {
    return k.machIm ? tx.setupSilentTitle : k.cap === 'da noi' ? tx.setupConnectedTitle : k.cap === 'dang noi' ? tx.setupConnectingTitle : k.cap === 'mat ket noi' ? tx.setupLostTitle : tx.setupDisconnectedTitle;
  }
  if (k.nguon === 'truc_tiep' && k.man === 'live' && k.cap !== 'da noi') {
    return k.cap === 'mat ket noi' ? tx.setupLostTitle : tx.setupDisconnectedTitle;
  }
  if (k.machIm && k.man === 'live') return tx.setupSilentTitle;
  if (thieuSo(k)) return tx.missingTitle;
  if (k.trang_thai === 'chua co mau') return tx.noBaselineTitle;
  if (k.trang_thai === 'dang doi') return tx.waitingTitle;
  if (k.trang_thai === 'chua thay gi') return VERDICT_LABEL[lang]['BINH THUONG'];
  if (k.trang_thai === 'dang xem them') return tx.checkingTitle;
  return VERDICT_LABEL[lang][k.ket_luan];
}

function cauPhu(k: Kho, lang: Lang): string {
  const tx = UI_TEXT[lang];
  if (k.man === 'baseline') return tx.baselineHint;
  if (k.man === 'setup') return k.loi_cap || tx.sourceConnectRealtime;
  if (k.nguon === 'truc_tiep' && k.man === 'live' && k.cap !== 'da noi') return k.loi_cap || tx.sourceConnectRealtime;
  if (thieuSo(k)) return k.thieu === 'goc' ? tx.missingAngleSub : tx.missingCurrentSub;
  switch (k.trang_thai) {
    case 'chua co mau': return tx.noBaselineSub;
    case 'dang doi': return tx.waitingSub;
    case 'dang xem them': return tx.checkingSub;
    case 'da chot': return lang === 'vi' ? k.vi_sao : `${VERDICT_LABEL[lang][k.ket_luan]} — verified via deterministic physics rules (co_che.ts).`;
    default: return tx.normalSub;
  }
}

export function nguonChu(k: Kho, lang: Lang): string {
  const tx = UI_TEXT[lang];
  if (k.nguon === 'mo_phong') return tx.sourceConnectRealtime;
  if (k.nguon === 'phat_lai' || k.man === 'replay') return `${tx.sourceReplayPrefix} ${trScenario(k.luot.ten, lang)}`;
  return k.cap === 'da noi' ? tx.sourceLiveConnected : tx.sourceLiveWaiting;
}

export const ChuHien = memo(function ChuHien({ chu, lop }: { chu: string; lop: string }) {
  return <h1 className={lop + (chu.length > 11 ? ' dai' : '')} aria-live="polite" aria-label={chu}><span key={chu} className="dong">{chu.split(' ').map((w, i) => <Fragment key={i}><span className="tu" style={{ '--i': i } as React.CSSProperties}><i>{w}</i></span>{' '}</Fragment>)}</span></h1>;
});

export function CauVeThu({ kieu }: { kieu: Kieu }): ReactNode {
  return <>{([['', 'Verifying'], ['la', 'Over-extension'], ['la', 'Mechanical Stall'], ['chuaro', 'Uncertain']] as const).map(([la, c]) => <div className="lop" data-kieu={kieu} data-man="live" data-la={la} key={c}><div className="loi o"><ChuHien lop="kq" chu={c} /><p className="ly"><span>Anomaly detected.</span></p></div></div>)}</>;
}

function CauHoi({ lop, cau, co, tat, yes, no }: { lop: string; cau: string; co: boolean; tat: boolean; yes: string; no: string }) {
  return <div className={`hoi ${lop} o ${co ? 'co' : ''} ${tat ? 'tat' : ''}`}><span className="q">{cau}</span><span className="tl"><i className={!tat && !co ? 'dung' : ''}>{no}</i><i className={!tat && co ? 'dung' : ''}>{yes}</i></span></div>;
}

export function LopChu({ kieu, doiMan, veThu }: { kieu: Kieu; doiMan: (f: () => void) => void; veThu?: Man }): ReactNode {
  const k = dungKho();
  const lang = useLang();
  const tx = UI_TEXT[lang];
  const man = veThu ?? k.man;
  const tat = k.trang_thai === 'chua co mau' || k.trang_thai === 'dang doi' || (k.nguon === 'truc_tiep' && k.man === 'live' && k.cap !== 'da noi');
  const chinh = cauChinh(k, lang);
  const phu = cauPhu(k, lang);
  const laLa = (k.man === 'live' || k.man === 'replay') && k.trang_thai === 'da chot' && k.ket_luan !== 'BINH THUONG';
  const o = (k.nay.nang ? 2 : 0) + (k.nay.gong ? 1 : 0);

  return (
    <div className="lop" data-kieu={kieu} data-man={man} data-la={!laLa ? '' : k.ket_luan === 'CHUA RO' ? 'chuaro' : k.ket_luan === 'BI LANH' || k.phan_tich?.vuot_bien ? 'ngoai' : 'la'}>
      <div className="nen-chu">
        {kieu === 2 && <><i className="vien v1" /><i className="vien v2" /></>}
        {LO.map((g) => <span className="nhan do" data-nhan={'do' + g} key={g}>{g}</span>)}
        {[0, 1, 2, 3].map((g) => <span className="nhan am" data-nhan={'A' + g} key={g}>{g} A</span>)}
        {k.man === 'baseline' && <><span className="nhan am" data-nhan="b_gap">{lang === 'zh' ? '屈曲' : lang === 'vi' ? 'gập' : 'flex'}</span><span className="nhan am" data-nhan="b_duoi">{lang === 'zh' ? '伸展' : lang === 'vi' ? 'duỗi' : 'ext'}</span></>}
        <span className="nhan emg" data-nhan="emg"><em>{tx.emgTimes[0]}</em><b data-chu /> {tx.emgTimes[1]}</span>
        <span className="nhan xi" data-nhan="xi" /><span className="nhan goc" data-nhan="goc" />{kieu === 2 && <span className="nhan phu">ISO</span>}

        {([['s_as', 'AS5600'], ['s_emg', 'EMG'], ['s_chot', 'M4 Pin'], ['s_xi', 'INA219'], ['s_dung', tx.setupSoftStop]] as const).map(([m, t]) => <span className={'nhan cho ' + m + (m === 's_emg' && k.cho_emg === 'cang_tay' ? ' duoi' : '')} data-nhan={m} key={m}><s /><em>{t}</em></span>)}

        <nav className="man o" aria-label="Screens">{CAC_MAN.map((m) => <button key={m} aria-current={k.man === m} onClick={() => doiMan(() => k.doiMan(m))}><s />{MAN_LABEL[lang][m]}</button>)}</nav>
        <nav className="kieu o" aria-label="Themes">{([1, 2, 3] as Kieu[]).map((x) => <button key={x} aria-current={k.kieu === x} onClick={() => k.doiKieu(x)}><b>{x}</b> {KIEU_LABEL[lang][x]}</button>)}</nav>
        <p className={`nguon o ${k.nguon}`}>{nguonChu(k, lang)}</p>

        <div className={'loi o' + (phu.length > 72 && (chinh.length > 11 || man === 'setup') ? ' nhieu' : '')}><ChuHien lop="kq" chu={chinh} /><p className="ly" key={phu}>{phu.split(/(?<=\.) /).map((c, i) => <Fragment key={i}><span>{c}</span>{' '}</Fragment>)}</p></div>
        <CauHoi lop="nang" cau={tx.qLoad} co={k.nay.nang} tat={tat || thieuSo(k)} yes={tx.yes} no={tx.no} />
        <CauHoi lop="gong" cau={tx.qEmg} co={k.nay.gong} tat={tat} yes={tx.yes} no={tx.no} />
        <div className="bang o" role="img" aria-label={`Matrix cell ${o + 1}`}>
          {tx.matrix.map((c, i) => <p key={c} className={!tat && !thieuSo(k) && i === o ? 'day' : ''}><span>{c}</span></p>)}
        </div>
        <dl className="so o"><div><dt>{tx.angleLabel}</dt><dd data-so="goc" /></div><div><dt>{tx.currentLabel}</dt><dd data-so="dong" /></div></dl>

        {man === 'ai' && <ManAI k={k} />}
        {man === 'live' && <DieuKhienLive k={k} lang={lang} />}
        {man === 'replay' && <ManReplay k={k} kieu={kieu} />}
        {man === 'baseline' && <ManBaseline k={k} />}
        {man === 'setup' && <ManSetup k={k} />}
        <p className="hocmay o"><span>{k.man === 'replay' && k.nguon !== 'mo_phong' ? tx.sensorFooterReplay : tx.sensorFooterMissing}</span></p>
        <span className="ghim" aria-hidden />
      </div>
    </div>
  );
}

function DieuKhienLive({ k, lang }: { k: Kho; lang: Lang }) {
  const tx = UI_TEXT[lang];
  if (k.nguon !== 'truc_tiep') {
    return (
      <div className="dk chon o" role="group" aria-label="Scenarios">
        {k.cacLuot().filter((_, i) => i < 6).map((l) => (
          <button key={l.ma} aria-current={k.luot.ma === l.ma} onClick={() => k.chonMa(l.ma)}>
            {trScenario(l.ten, lang)}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="dk giu o">
      <NutGiu k={k} />
      <button onClick={() => k.luotMoi()}>{tx.newRun}</button>
      <small>{dangKhoa(k) ? tx.hwLocked : tx.releaseToStop}</small>
    </div>
  );
}
