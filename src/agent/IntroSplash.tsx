import { useCallback, useEffect, useRef, useState } from 'react';
import './intro.css';

export function IntroSplash({ forceShow, onDone }: { forceShow?: boolean; onDone: () => void }) {
  const [visible, setVisible] = useState(true);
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
