// LIVEVOICEOVERLAY.TSX — Gemini Live–style hands-free continuous voice orb & barge-in overlay.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dungKho, kho } from '../nguon/kho.ts';
import type { Lang } from './i18n.ts';
import { MicIcon } from './Icons.tsx';
import type { ResidentProfile } from './memory.ts';
import { runMultiAgentPipeline, sendAgentChatTurn, type AgentChatMessage, type TriageInput } from './orchestrator.ts';
import type { OperatingPhase } from './tools.ts';
import { playGeminiTts, requestMicPermission, startSpeechRecognition, stopSpeaking } from './voice.ts';

type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

const COPY_LIVE: Record<Lang, { title: string; listening: string; thinking: string; speaking: string; idle: string; end: string; placeholder: string; hint: string }> = {
  en: {
    title: 'ARBITER Live Voice',
    listening: 'Listening… speak naturally',
    thinking: 'Reasoning with verified tools…',
    speaking: 'Speaking… tap orb to interrupt',
    idle: 'Tap orb to start speaking',
    end: 'End Live',
    placeholder: 'Or type to speak aloud…',
    hint: 'Hands-free loop · Gemini TTS + instant barge-in',
  },
  zh: {
    title: 'ARBITER 即時語音',
    listening: '聆聽中…請自然說話',
    thinking: '正在調用驗證工具…',
    speaking: '回答中…點擊圓球可隨時插話',
    idle: '點擊圓球開始對話',
    end: '結束通話',
    placeholder: '或輸入文字即時朗讀…',
    hint: '免持循環對話 · 支援隨時打斷',
  },
  vi: {
    title: 'ARBITER Giọng nói Trực tiếp',
    listening: 'Đang nghe… bạn cứ nói tự nhiên',
    thinking: 'Đang suy luận bằng công cụ kiểm chứng…',
    speaking: 'Đang trả lời… chạm quả cầu để ngắt lời',
    idle: 'Chạm quả cầu để bắt đầu nói',
    end: 'Kết thúc',
    placeholder: 'Hoặc gõ nhanh để nghe AI trả lời…',
    hint: 'Hội thoại rảnh tay · Ngắt lời tức thì như Gemini Live',
  },
};

export function LiveVoiceOverlay({
  open,
  onClose,
  lang,
  resident,
  triageSaved,
  operatingPhase,
}: {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  resident: ResidentProfile;
  triageSaved: TriageInput | null;
  operatingPhase: OperatingPhase;
}): ReactNode {
  const k = dungKho();
  const tx = COPY_LIVE[lang];

  const [state, setState] = useState<VoiceState>('idle');
  const [userText, setUserText] = useState('');
  const [aiText, setAiText] = useState('');
  const [voiceEngine, setVoiceEngine] = useState('');
  const [typed, setTyped] = useState('');
  const [level, setLevel] = useState(0);
  const [history, setHistory] = useState<AgentChatMessage[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const openRef = useRef(open);
  const stopRecRef = useRef<(() => void) | null>(null);
  const stopTtsRef = useRef<(() => void) | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const autoLoopRef = useRef(true);

  openRef.current = open;

  const stopMeter = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setLevel(0);
  };

  const stopAll = () => {
    stopRecRef.current?.();
    stopRecRef.current = null;
    stopTtsRef.current?.();
    stopTtsRef.current = null;
    stopSpeaking();
    stopMeter();
  };

  const startMeter = async () => {
    if (streamRef.current || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!openRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      streamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!openRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setLevel(Math.min(1, sum / (data.length * 110)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* fallback without visual meter */
    }
  };

  const beginListen = async () => {
    if (!openRef.current) return;
    setErrorMsg('');
    const perm = await requestMicPermission();
    if (!openRef.current) return;
    if (perm !== 'granted') {
      setState('idle');
      setErrorMsg(perm === 'denied' ? 'Mic permission denied in browser.' : 'Mic unavailable — use text box below.');
      return;
    }
    stopTtsRef.current?.();
    stopTtsRef.current = null;
    setState('listening');
    void startMeter();
    let gotFinal = false;
    stopRecRef.current = startSpeechRecognition({
      lang,
      onInterim: (txt) => setUserText(txt),
      onFinal: (txt) => {
        gotFinal = true;
        stopMeter();
        setUserText(txt);
        void sendVoiceTurn(txt);
      },
      onError: (msg) => {
        stopMeter();
        if (msg !== 'no-speech' && msg !== 'aborted') setErrorMsg(msg);
        if (!gotFinal) setState('idle');
      },
      onEnd: () => {
        stopMeter();
        if (!gotFinal && openRef.current) setState((cur) => (cur === 'listening' ? 'idle' : cur));
      },
    });
  };

  const sendVoiceTurn = async (prompt: string) => {
    const clean = prompt.trim();
    if (!clean || !openRef.current) return;
    setState('thinking');
    setErrorMsg('');
    const report = runMultiAgentPipeline(kho, resident, operatingPhase, triageSaved, lang);
    const userMsg: AgentChatMessage = {
      id: `vu-${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour12: false }),
    };
    const nextHist = [...history, userMsg];
    setHistory(nextHist);

    const reply = await sendAgentChatTurn({
      message: clean,
      k: kho,
      report,
      resident,
      operatingPhase,
      lang,
      history: nextHist,
      provider: { mode: 'auto' },
      voiceMode: true,
    });
    if (!openRef.current) return;
    setHistory((prev) => [...prev, reply]);
    setAiText(reply.content);
    setState('speaking');
    stopTtsRef.current = playGeminiTts(reply.content, lang, {
      onEngine: (eng) => setVoiceEngine(eng),
      onEnd: () => {
        stopTtsRef.current = null;
        if (!openRef.current) return;
        if (autoLoopRef.current) {
          void beginListen();
        } else {
          setState('idle');
        }
      },
    });
  };

  const handleOrbClick = () => {
    if (state === 'speaking') {
      // Instant barge-in: cut audio and listen immediately!
      stopTtsRef.current?.();
      stopTtsRef.current = null;
      stopSpeaking();
      void beginListen();
      return;
    }
    if (state === 'listening') {
      autoLoopRef.current = false;
      stopRecRef.current?.();
      stopMeter();
      setState('idle');
      return;
    }
    if (state === 'idle') {
      autoLoopRef.current = true;
      void beginListen();
    }
  };

  useEffect(() => {
    if (open) {
      autoLoopRef.current = true;
      setAiText('');
      setUserText('');
      setErrorMsg('');
      setVoiceEngine('');
      void beginListen();
    } else {
      autoLoopRef.current = false;
      stopAll();
      setState('idle');
    }
    return () => {
      autoLoopRef.current = false;
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const orbScale = state === 'listening' ? 1 + level * 0.24 : state === 'speaking' ? 1.06 : 1;
  const statusLabel =
    state === 'listening' ? tx.listening : state === 'thinking' ? tx.thinking : state === 'speaking' ? tx.speaking : tx.idle;

  return (
    <div className="ag-live-voice" role="dialog" aria-label={tx.title}>
      <style>{`
        .ag-live-voice {
          position: fixed;
          left: 50%;
          bottom: 24px;
          transform: translateX(-50%);
          width: min(440px, calc(100vw - 28px));
          z-index: 80;
          padding: 14px 16px;
          border-radius: 20px;
          background: rgba(248, 249, 250, 0.94);
          border: 1px solid rgba(20, 23, 26, 0.14);
          box-shadow: 0 22px 60px rgba(20, 23, 26, 0.22), 0 1px 0 rgba(255,255,255,0.9) inset;
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          font-family: "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif;
          color: #14171a;
          animation: ag-lv-in 220ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
        }
        @keyframes ag-lv-in { from { opacity: 0; transform: translate(-50%, 16px); } to { opacity: 1; transform: translate(-50%, 0); } }
        .ag-lv-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
        .ag-lv-title { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 600; }
        .ag-lv-dot { width: 7px; height: 7px; border-radius: 50%; background: #d9340e; box-shadow: 0 0 0 3px rgba(217,52,14,0.2); }
        .ag-lv-stage { display: flex; align-items: center; gap: 14px; }
        .ag-lv-orb {
          width: 58px; height: 58px; border-radius: 50%; border: 0; flex-shrink: 0; cursor: pointer;
          background: radial-gradient(circle at 34% 30%, #ffffff 0%, #d8dee3 46%, #14171a 100%);
          box-shadow: 0 10px 24px rgba(20,23,26,0.2);
          display: inline-flex; align-items: center; justify-content: center;
          transition: transform 110ms ease, box-shadow 180ms ease;
        }
        .ag-lv-orb.listening {
          background: radial-gradient(circle at 36% 32%, #fff 0%, #f7b8a8 44%, #d9340e 100%);
          box-shadow: 0 0 0 6px rgba(217,52,14,0.16), 0 10px 26px rgba(217,52,14,0.28);
        }
        .ag-lv-orb.thinking {
          background: radial-gradient(circle at 36% 32%, #fff 0%, #b4ded9 48%, #0f766e 100%);
          animation: ag-lv-breathe 1.1s ease-in-out infinite;
        }
        .ag-lv-orb.speaking {
          background: radial-gradient(circle at 36% 32%, #fff 0%, #cbd5e1 44%, #14171a 100%);
          box-shadow: 0 0 0 6px rgba(20,23,26,0.12), 0 12px 28px rgba(20,23,26,0.25);
        }
        @keyframes ag-lv-breathe { 0%,100% { transform: scale(0.96); } 50% { transform: scale(1.06); } }
        .ag-lv-bars { display: inline-flex; align-items: center; gap: 3px; height: 22px; }
        .ag-lv-bars i { display: block; width: 3px; border-radius: 3px; background: #fff; animation: ag-lv-bar 0.7s ease-in-out infinite alternate; }
        .ag-lv-bars i:nth-child(1) { height: 9px; animation-delay: 0s; }
        .ag-lv-bars i:nth-child(2) { height: 18px; animation-delay: 0.14s; }
        .ag-lv-bars i:nth-child(3) { height: 12px; animation-delay: 0.28s; }
        @keyframes ag-lv-bar { from { transform: scaleY(0.45); } to { transform: scaleY(1.15); } }
        .ag-lv-copy { min-width: 0; flex: 1; }
        .ag-lv-status { font-size: 12px; font-weight: 600; color: #14171a; }
        .ag-lv-sub { font-size: 10.6px; color: #525b63; margin-top: 2px; }
        .ag-lv-cap { margin-top: 10px; padding: 8px 10px; border-radius: 10px; background: #fff; border: 1px solid rgba(20,23,26,0.08); font-size: 11.4px; line-height: 1.42; max-height: 92px; overflow-y: auto; }
        .ag-lv-form { display: flex; gap: 6px; margin-top: 10px; }
        .ag-lv-form input { flex: 1; min-width: 0; border: 1px solid rgba(20,23,26,0.12); background: #fff; border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 11.5px; color: #14171a; outline: none; }
        .ag-lv-form input:focus { border-color: #14171a; }
        .ag-lv-end { border: 1px solid rgba(20,23,26,0.16); background: #14171a; color: #fff; border-radius: 999px; padding: 4px 11px; font: inherit; font-size: 11px; font-weight: 600; cursor: pointer; }
      `}</style>

      <div className="ag-lv-head">
        <span className="ag-lv-title">
          <span className="ag-lv-dot" />
          {tx.title}
          {voiceEngine && <span className="ag-tag" style={{ fontSize: 9.5 }}>{voiceEngine}</span>}
        </span>
        <button type="button" className="ag-lv-end" onClick={() => { stopAll(); onClose(); }}>
          {tx.end}
        </button>
      </div>

      <div className="ag-lv-stage">
        <button
          type="button"
          className={`ag-lv-orb ${state}`}
          style={{ transform: `scale(${orbScale})` }}
          onClick={handleOrbClick}
          aria-label={statusLabel}
        >
          {state === 'speaking' ? (
            <span className="ag-lv-bars"><i /><i /><i /></span>
          ) : (
            <MicIcon size={21} style={{ color: state === 'idle' ? '#14171a' : '#fff' }} />
          )}
        </button>
        <div className="ag-lv-copy">
          <div className="ag-lv-status">{statusLabel}</div>
          <div className="ag-lv-sub">{errorMsg || tx.hint}</div>
        </div>
      </div>

      {(userText || aiText) && (
        <div className="ag-lv-cap">
          {userText && <div style={{ color: '#525b63', marginBottom: aiText ? 4 : 0 }}><b>You:</b> {userText}</div>}
          {aiText && <div style={{ color: '#14171a' }}><b>ARBITER:</b> {aiText}</div>}
        </div>
      )}

      <form
        className="ag-lv-form"
        onSubmit={(e) => {
          e.preventDefault();
          const q = typed.trim();
          if (!q) return;
          setTyped('');
          stopRecRef.current?.();
          stopMeter();
          setUserText(q);
          autoLoopRef.current = false;
          void sendVoiceTurn(q);
        }}
      >
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={tx.placeholder}
          disabled={state === 'thinking'}
        />
        <button type="submit" className="ag-btn sm primary" style={{ borderRadius: 999 }} disabled={state === 'thinking' || !typed.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
