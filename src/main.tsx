// MAIN.TSX — Final 9-screen Digital Twin + ARBITER v3.5 (Intro, Bot Pet Guide, Live Voice, Clinic Console & Agent Drawer).
import { StrictMode, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import './giao_dien/chung.css';
import './giao_dien/kieu1.css';
import './giao_dien/man_moi.css';
import { AgentCopilotDrawer } from './agent/AgentCopilotDrawer.tsx';
import { ArbiterPet } from './agent/ArbiterPet.tsx';
import { ClinicModal } from './agent/ClinicModal.tsx';
import { IntroSplash } from './agent/IntroSplash.tsx';
import { LiveVoiceOverlay } from './agent/LiveVoiceOverlay.tsx';
import { useLang } from './agent/langStore.ts';
import { appendSessionToResident, loadProfiles, setResidentReviewFlag, type ResidentProfile } from './agent/memory.ts';
import { runMultiAgentPipeline, type TriageInput } from './agent/orchestrator.ts';
import { EvidenceReplayBanner, ProactiveAgentCard, detectActiveIncident } from './agent/ProactiveAgentCard.tsx';
import { jumpTo3DReplayTool, type OperatingPhase } from './agent/tools.ts';
import { Canh } from './canh/canh.ts';
import { dangKhoa } from './giao_dien/CacMan.tsx';
import { CauVeThu, LopChu } from './giao_dien/LopChu.tsx';
import { NoiChu } from './giao_dien/noi_chu.ts';
import { CAC_MAN, dungKho, kho, type Man } from './nguon/kho.ts';

const canvas = document.createElement('canvas');
canvas.id = 'canh';
document.body.prepend(canvas);
const canh = new Canh(canvas, kho);
const noi = new NoiChu(canh, kho);

const phong = Promise.all(
  [400, 500, 600].map((w) => document.fonts.load(`${w} 40px "Be Vietnam Pro"`, 'ARBITER 0123° 繁體 Ưỡn')),
).catch(() => { /* fallback system fonts */ });

const veThuXong = (): Promise<void> =>
  new Promise((xong) => {
    const dau = performance.now();
    let cu = dau;
    let deu = 0;
    const xem = (t: number): void => {
      deu = t - cu < 34 ? deu + 1 : 0;
      cu = t;
      if (deu >= 6 || t - dau > 1500) xong();
      else requestAnimationFrame(xem);
    };
    requestAnimationFrame(xem);
    setTimeout(xong, 2500);
  });

const sanSang = Promise.all([canh.tai(), phong]).then(veThuXong);

function UngDung() {
  const k = dungKho();
  const lang = useLang();
  const manCu = useRef(k.man);
  const [xepSan, datXepSan] = useState(true);

  const [introKey, setIntroKey] = useState(0);
  const [introDone, setIntroDone] = useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [clinicOpen, setClinicOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [petVisible, setPetVisible] = useState(true);
  const [profiles, setProfiles] = useState<ResidentProfile[]>(() => loadProfiles());
  const [selectedResidentId, setSelectedResidentId] = useState('P-102');
  const [triageSaved, setTriageSaved] = useState<TriageInput | null>(null);
  const [operatingPhase, setOperatingPhase] = useState<OperatingPhase>('phase1_shadow');
  const [dismissedRecallId, setDismissedRecallId] = useState<string | null>(null);
  const [replayReturn, setReplayReturn] = useState<{ man: Man; xemCachTinh: boolean; timeSec: number; explanation: string } | null>(null);
  const [proactiveOpenTick, setProactiveOpenTick] = useState(0);
  const [drawerOpenTick, setDrawerOpenTick] = useState(0);

  const activeResident = profiles.find((p) => p.id === selectedResidentId) ?? profiles[0];
  const report = useMemo(
    () => runMultiAgentPipeline(k, activeResident, operatingPhase, triageSaved, lang),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k.luot.ma, k.ket_luan, k.trang_thai, k.bc, k.ts.ht, k.sl.tt.ly_do, k.sl.tt.bot, k.sl.cuoi?.kho_chiu, k.co_nhiet, k.thieu, k.nguon, activeResident, operatingPhase, triageSaved, lang],
  );
  const incident = detectActiveIncident(k);
  const recallActive = Boolean(activeResident.needsReviewReason && dismissedRecallId !== activeResident.id);

  const selectResident = useCallback((id: string) => {
    setSelectedResidentId(id);
    setTriageSaved(null);
    setDismissedRecallId(null);
  }, []);

  const handleIntroDone = useCallback(() => setIntroDone(true), []);

  useLayoutEffect(() => {
    void sanSang.then(() => {
      datXepSan(false);
      canh.batDau();
      document.documentElement.classList.add('san');
    });
  }, []);

  useLayoutEffect(() => {
    if (manCu.current !== k.man) {
      manCu.current = k.man;
      noi.sauDoi();
    }
  }, [k.man]);

  useLayoutEffect(() => {
    noi.doLai();
  }, [lang, k.xem_cach_tinh, k.tach]);

  return (
    <>
      <div className="vo-lop" ref={(e) => noi.dangKy(e)}>
        <LopChu
          doiMan={(f) => { noi.nhoCho(); f(); }}
          onOpenClinic={() => setClinicOpen(true)}
        />
      </div>

      <AgentCopilotDrawer
        selectedResidentId={selectedResidentId}
        onSelectResident={selectResident}
        profiles={profiles}
        onUpdateProfiles={setProfiles}
        triageSaved={triageSaved}
        onConfirmTriage={setTriageSaved}
        operatingPhase={operatingPhase}
        onChangePhase={setOperatingPhase}
        onOpenChange={setDrawerOpen}
        onOpenLiveVoice={() => setLiveVoiceOpen(true)}
        onReplayIntro={() => {
          setIntroDone(false);
          setIntroKey((n) => n + 1);
        }}
        petVisible={petVisible}
        onTogglePet={() => setPetVisible((v) => !v)}
        externalOpenRequest={drawerOpenTick}
      />

      {introDone && (
        <ProactiveAgentCard
          k={k}
          lang={lang}
          resident={activeResident}
          report={report}
          incident={incident}
          recallActive={recallActive}
          openRequest={proactiveOpenTick}
          suppressed={liveVoiceOpen || clinicOpen || drawerOpen || Boolean(replayReturn)}
          onResolveRecall={(keepFlag) => {
            setDismissedRecallId(activeResident.id);
            if (!keepFlag) {
              setProfiles((cur) => setResidentReviewFlag(cur, activeResident.id, false));
            }
          }}
          onConfirmTriage={(t) => setTriageSaved(t)}
          onSaveHandover={({ note, needsReview, isSimulated, reviewReason }) => {
            setProfiles((cur) =>
              appendSessionToResident(cur, activeResident.id, {
                runLabel: k.luot.ten,
                verdict: report.physics.verdict,
                peakAngleDeg: report.physics.angleDeg ?? Math.round(k.nay.goc || 0),
                maxExcessA: report.physics.excessCurrentA ?? 0,
                emgRatio: report.physics.emgRatio ?? 1,
                pinUsedDeg: report.physics.hardwarePinDeg,
                nrsReported: triageSaved?.nrs ?? null,
                caregiverNote: note,
                needsReview,
                isSimulated,
                reviewReason,
              }),
            );
          }}
          onShow3DEvidence={(timeSec, explanation) => {
            setReplayReturn({ man: k.man, xemCachTinh: k.xem_cach_tinh, timeSec, explanation });
            noi.nhoCho();
            jumpTo3DReplayTool(kho, timeSec);
          }}
        />
      )}

      {replayReturn && !clinicOpen && !liveVoiceOpen && (
        <EvidenceReplayBanner
          lang={lang}
          timeSec={replayReturn.timeSec}
          explanation={replayReturn.explanation}
          onReturn={() => {
            noi.nhoCho();
            kho.doiMan(replayReturn.man);
            kho.xem_cach_tinh = replayReturn.xemCachTinh;
            kho.bao();
            setReplayReturn(null);
            setProactiveOpenTick((n) => n + 1);
          }}
        />
      )}

      {introDone && !liveVoiceOpen && !clinicOpen && (
        <ArbiterPet
          lang={lang}
          hidden={!petVisible}
          onHide={() => setPetVisible(false)}
          onOpenLiveVoice={() => setLiveVoiceOpen(true)}
          onOpenClinic={() => setClinicOpen(true)}
          onOpenAgent={() => setDrawerOpenTick((n) => n + 1)}
        />
      )}

      <LiveVoiceOverlay
        open={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        lang={lang}
        resident={activeResident}
        triageSaved={triageSaved}
        operatingPhase={operatingPhase}
      />

      <ClinicModal
        open={clinicOpen}
        onClose={() => setClinicOpen(false)}
        lang={lang}
        profiles={profiles}
        onSelectResident={(id) => {
          selectResident(id);
          noi.nhoCho();
          kho.doiMan('ai');
          kho.xem_cach_tinh = false;
          kho.bao();
        }}
      />

      <IntroSplash key={introKey} forceShow={introKey > 0} onDone={handleIntroDone} />

      {xepSan && <div className="xep-san" aria-hidden><CauVeThu /></div>}
    </>
  );
}

const isEditingOrInDrawer = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.matches?.('input, select, textarea')) return true;
  return Boolean(el.closest?.('.ag-drawer, .ag-dock, .ag-live-voice, .ag-clinic-modal, .ag-pet-wrap, .ag-proactive-card, .ag-evidence-bar, .ag-intro, [contenteditable="true"]'));
};

// Keyboard shortcuts: Escape ALWAYS triggers emergency stop; arrow keyup ALWAYS releases.
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!document.querySelector('.ag-intro')) kho.dungNgay();
    return;
  }
  if (isEditingOrInDrawer(e.target)) return;
  canh.boQuaRap();
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const f = /^F([1-9])$/.exec(e.key);
  if (f) {
    e.preventDefault();
    noi.nhoCho();
    kho.doiMan(CAC_MAN[+f[1] - 1]);
    return;
  }
  const g = kho.ghi;
  const ghi = kho.man === 'record' && (g.tt === 'chay' || g.tt === 'nghi');
  if (ghi && /^[0-9]$/.test(e.key)) g.chamDiem(+e.key);
  if (ghi && (e.key === 'm' || e.key === 'M')) g.danhDau();
  if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
    e.preventDefault();
    if (ghi) g.tamNghi();
    else if (kho.man === 'replay' || (kho.man === 'live' && kho.nguon !== 'truc_tiep')) kho.batTat();
  }
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && duocChay()) {
    e.preventDefault();
    kho.nut.giu(e.key === 'ArrowUp' ? 'g' : 'u');
  }
});

const duocChay = (): boolean => {
  const tt = kho.nguon === 'truc_tiep';
  if (dangKhoa(kho) || (tt && kho.cap !== 'da noi')) return false;
  return kho.man === 'arm'
    ? !kho.tach
    : kho.man === 'ai'
      ? !kho.xem_cach_tinh
      : tt && (kho.man === 'live' || (kho.man === 'baseline' && kho.dang_ghi_mau));
};

addEventListener('keyup', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') kho.nut.nha();
});
addEventListener('pointerdown', (e) => {
  if (!isEditingOrInDrawer(e.target)) canh.boQuaRap();
});

addEventListener('beforeunload', (e) => {
  if (kho.tho_da_ghi.size || !kho.ghi.da_tai) e.preventDefault();
});

const giuSang = (): void => {
  if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {});
};
giuSang();
document.addEventListener('visibilitychange', giuSang);

createRoot(document.getElementById('goc')!).render(
  <StrictMode>
    <UngDung />
  </StrictMode>,
);

(window as unknown as { __nb: unknown }).__nb = { kho, canh, noi };
