import { useCallback, useEffect, useRef, useState } from 'react';
import './intro.css';

const seenKey = 'arbiter_intro_seen';

function shouldShow(force?: boolean) {
  if (force || new URLSearchParams(location.search).getAll('intro').includes('1')) return true;
  try { return sessionStorage.getItem(seenKey) === null; }
  catch { return true; }
}

export function IntroSplash({ forceShow, onDone }: { forceShow?: boolean; onDone: () => void }) {
  const [visible, setVisible] = useState(() => shouldShow(forceShow));
  const finished = useRef(false);
  const callback = useRef(onDone);
  useEffect(() => { callback.current = onDone; }, [onDone]);
  useEffect(() => {
    if (forceShow) {
      finished.current = false;
      setVisible(true);
    }
  }, [forceShow]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    try { sessionStorage.setItem(seenKey, '1'); } catch { /* Storage may be blocked. */ }
    setVisible(false);
    callback.current();
  }, []);

  useEffect(() => {
    if (!visible) return finish();
    const skip = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
    };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(finish, reduced ? 650 : 2100);
    window.addEventListener('keydown', skip, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', skip, true);
    };
  }, [visible, finish]);

  if (!visible) return null;
  return (
    <button type="button" autoFocus className="ag-intro" onClick={finish} aria-label="ARBITER · Skip intro">
      <span className="ag-intro-word">
        <i />
        {Array.from('ARBITER', (letter, i) =>
          <span key={i} style={{ animationDelay: 180 + i * 65 + 'ms' }}>{letter}</span>)}
      </span>
      <span className="ag-intro-sub">Neuro-Symbolic AI · Zero-Camera Clinical Supervisor</span>
      <span className="ag-intro-track" />
      <span className="ag-intro-tag">TEAM KORE AI · OC-SS-1299</span>
    </button>
  );
}
