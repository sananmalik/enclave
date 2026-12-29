import { useEffect, useRef, useState } from 'react';
import { flipTheme, Logo, useDark } from './bits';
import { Day } from './Day';
import { Faces } from './Faces';
import { useSmooth } from './motion';
import { End, Foot, Get, Home, Questions } from './Rest';
import { Secret } from './Secret';
import { Show } from './Show';
import { Small } from './Small';

function Bar() {
  const dark = useDark(), [down, setDown] = useState(false), [night, setNight] = useState(false), [over, setOver] = useState(true), key = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Raat wale manzar ke upar patti ka sheesha bhi raat wala
    const look = () => {
      setDown(scrollY > 30);
      const day = document.querySelector('.day')!.getBoundingClientRect(), secret = document.querySelector('.secret')!.getBoundingClientRect();
      setOver(day.bottom > 90);
      setNight(-day.top > innerHeight * 0.9 * 4.6 && secret.bottom > 40);
    };
    look();
    addEventListener('scroll', look, { passive: true });
    return () => removeEventListener('scroll', look);
  }, []);
  return (
    <header className={`bar ${down ? 'down glass' : ''} ${night ? 'night' : ''} ${over ? 'airy' : ''}`}>
      <a className="brand" href="#top"><Logo />Enclave</a>
      <nav aria-label="On this page"><a href="#tour">Tour</a><a href="#privacy">Privacy</a><a href="#faces">Characters</a><a href="#devices">Screens</a><a href="#questions">Questions</a></nav>
      <button type="button" ref={key} className={`theme ${dark ? 'dark' : ''}`} aria-label={dark ? 'Switch to light' : 'Switch to dark'} onClick={() => void flipTheme(key.current!.getBoundingClientRect())}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><mask id="bite"><rect width="24" height="24" fill="#fff" /><circle className="bite" cx="24" cy="4" r="6" fill="#000" /></mask><circle className="disc" cx="12" cy="12" r="5" mask="url(#bite)" /><path className="rays" d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400" /></svg>
      </button>
      <a className="go" href="/#app">Open Enclave</a>
    </header>
  );
}
export function Page() {
  useSmooth();
  return <div id="top"><a className="skip" href="#privacy">Skip the tour</a><Bar /><main><Day /><Secret /><Faces /><Show /><Small /><Get /><Home /><Questions /><End /></main><Foot /></div>;
}
