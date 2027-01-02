// VOICE.TS — Browser Microphone permission, Web Speech Recognition (STT), TTS output & Voice HITL triage parser.
import type { Lang } from './i18n.ts';

export type MicStatus = 'unknown' | 'granted' | 'denied' | 'unsupported';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

const BCP47: Record<Lang, string> = {
  en: 'en-US',
  zh: 'zh-HK',
  vi: 'vi-VN',
};

function getSpeechCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechCtor() !== null;
}

export async function requestMicPermission(): Promise<MicStatus> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return isSpeechRecognitionSupported() ? 'granted' : 'unsupported';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Release stream immediately after permission check so SpeechRecognition owns the mic cleanly
    stream.getTracks().forEach((tr) => tr.stop());
    return 'granted';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'denied';
    return 'unsupported';
  }
}

export function startSpeechRecognition(opts: {
  lang: Lang;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (msg: string) => void;
  onEnd?: () => void;
}): (() => void) | null {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    opts.onError?.('Speech recognition not supported in this browser (use Chrome or Edge).');
    return null;
  }
  const rec = new Ctor();
  rec.lang = BCP47[opts.lang];
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finalText = '';
  rec.onresult = (ev) => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const res = ev.results[i];
      const txt = res[0]?.transcript ?? '';
      if (res.isFinal) finalText += txt;
      else interim += txt;
    }
    if (interim) opts.onInterim?.(interim.trim());
    if (finalText) opts.onInterim?.(finalText.trim());
  };
  rec.onerror = (ev) => {
    opts.onError?.(ev.error || 'Microphone error');
  };
  rec.onend = () => {
    if (finalText.trim()) opts.onFinal(finalText.trim());
    opts.onEnd?.();
  };

  try {
    rec.start();
  } catch (err) {
    opts.onError?.(err instanceof Error ? err.message : String(err));
    return null;
  }
  return () => {
    try {
      rec.stop();
    } catch {
      /* ignore */
    }
  };
}

export function speakText(raw: string, lang: Lang, onEnd?: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return () => {};
  }
  try {
    window.speechSynthesis.cancel();
    const cleaned = raw
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#>🛡️🔒📋•]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);
    if (!cleaned) {
      onEnd?.();
      return () => {};
    }
    const u = new SpeechSynthesisUtterance(cleaned);
    u.lang = BCP47[lang];
    u.rate = lang === 'zh' ? 1.0 : 1.03;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onEnd?.();
    };
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
    return () => {
      done = true;
      stopSpeaking();
    };
  } catch {
    onEnd?.();
    return () => {};
  }
}

export function playGeminiTts(
  text: string,
  lang: Lang,
  opts?: { voice?: string; runtimeGeminiKey?: string; onEngine?: (engine: string) => void; onEnd?: () => void },
): () => void {
  let cancelled = false;
  let audio: HTMLAudioElement | null = null;
  let fallbackStop: (() => void) | null = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  const finish = () => {
    clearTimeout(timer);
    if (!cancelled) opts?.onEnd?.();
  };

  void fetch('/api/agent/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: controller.signal,
    body: JSON.stringify({
      text,
      lang,
      voice: opts?.voice || 'Aoede',
      runtimeGeminiKey: opts?.runtimeGeminiKey || undefined,
    }),
  })
    .then((r) => r.json())
    .then((data: { ok?: boolean; audioBase64?: string; mimeType?: string; model?: string }) => {
      clearTimeout(timer);
      if (cancelled) return;
      if (data?.ok && data.audioBase64) {
        opts?.onEngine?.(data.model || 'gemini-tts');
        const mime = data.mimeType || 'audio/wav';
        audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
        audio.onended = finish;
        audio.onerror = () => {
          if (cancelled) return;
          opts?.onEngine?.('browser-speech');
          fallbackStop = speakText(text, lang, finish);
        };
        void audio.play().catch(() => {
          if (cancelled) return;
          opts?.onEngine?.('browser-speech');
          fallbackStop = speakText(text, lang, finish);
        });
      } else {
        opts?.onEngine?.('browser-speech');
        fallbackStop = speakText(text, lang, finish);
      }
    })
    .catch(() => {
      clearTimeout(timer);
      if (cancelled) return;
      opts?.onEngine?.('browser-speech');
      fallbackStop = speakText(text, lang, finish);
    });

  return () => {
    cancelled = true;
    clearTimeout(timer);
    controller.abort();
    if (audio) {
      audio.pause();
      audio.src = '';
      audio = null;
    }
    fallbackStop?.();
    stopSpeaking();
  };
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export interface ParsedVoiceTriage {
  strapPinching: 'yes' | 'no' | 'unsure';
  voluntaryTension: 'yes' | 'no' | 'unsure';
  nrs: number;
}

/** Parse spoken caregiver reply across EN / Trad. Chinese / VI into HITL triage fields. */
export function parseVoiceTriage(transcript: string, fallback: ParsedVoiceTriage): ParsedVoiceTriage {
  const t = transcript.toLowerCase();
  let strapPinching = fallback.strapPinching;
  let voluntaryTension = fallback.voluntaryTension;
  let nrs = fallback.nrs;

  // Detect strap pinching cues
  if (/(pinch|rub|tight|hurt.*strap|strap.*hurt|cấn|siết|đai.*đau|壓迫|磨損|綁帶痛|綁帶緊)/i.test(t)) {
    strapPinching = /(no\s+pinch|not\s+pinch|no\s+rub|không\s+cấn|không\s+siết|沒有壓迫|不痛|不緊)/i.test(t) ? 'no' : 'yes';
  } else if (/(strap\s+ok|strap\s+fine|đai\s+ổn|綁帶正常)/i.test(t)) {
    strapPinching = 'no';
  }

  // Detect voluntary tension cues
  if (/(tense|flex.*own|voluntar|guard|gồng|chủ\s+động|主動|用力|繃緊)/i.test(t)) {
    voluntaryTension = /(not\s+tense|no\s+tension|relax|không\s+gồng|thả\s+lỏng|沒有用力|放鬆)/i.test(t) ? 'no' : 'yes';
  }

  // Detect numeric discomfort NRS 0-9
  const numMatch = t.match(/(?:nrs|pain|score|discomfort|mức|điểm|不適|評分|痛)?\s*[:=]?\s*\b([0-9])\b(?:\s*(?:\/|out\s*of|trên|分)\s*(?:9|10))?/i);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 9) nrs = val;
  } else if (/(severe|very\s+bad|rất\s+đau|khó\s+chịu\s+nhiều|好痛|嚴重)/i.test(t)) {
    nrs = 7;
  } else if (/(mild|slight|nhẹ|hơi\s+khó|輕微)/i.test(t)) {
    nrs = 3;
  } else if (/(no\s+pain|fine|comfortable|normal|không\s+đau|bình\s+thường|正常|無不適)/i.test(t)) {
    nrs = 1;
  }

  return { strapPinching, voluntaryTension, nrs };
}
