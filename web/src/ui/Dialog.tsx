import { Fragment, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { onPullDown, onSlideBack, ownsSwipe } from '../lib/motion';

interface Props {
  id: string;
  open: boolean;
  onClose(returned: string): void;
  onBack?(): void; // Escape ya phone ka back: na do to band hota hai
  className?: string;
  label?: string;
  labelledby?: string;
  modal?: boolean; // false: baqi app ke sath sath khula rehta hai
  outside?: boolean; // bahar dabane se band ho
  children?: ReactNode;
}

/**
 * Browser ka apna <dialog>: Escape, focus aur "peeche kuch na dabe" sab muft.
 * Band hote waqt aakhri mawad rehta hai, taake jane ki animation khali na dikhe. Har dafa khulne par nayi shuruaat hoti hai.
 * Band hamesha state se hota hai: el.close() seedha bulane par "close" event der se aata hai, aur us waqfe mein khulne wala naya dialog kho jata.
 */
export function Dialog({ id, open, onClose, onBack, className, label, labelledby, modal = true, outside = modal, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const kept = useRef<{ children: ReactNode; times: number; open: boolean }>({ children: null, times: 0, open: false });
  const k = kept.current;
  if (open) {
    if (!k.open) k.times++;
    k.children = children;
  }
  k.open = open;

  useLayoutEffect(() => {
    const el = ref.current!;
    if (open && el.open && el.matches(':modal') !== modal) el.close(); // screen ki chaurai badli
    if (open && !el.open) {
      el.returnValue = '';
      const at = document.activeElement as HTMLElement | null;
      if (modal) el.showModal(); else { el.show(); at?.focus({ preventScroll: true }); }
      el.scrollTop = 0;
    }
    if (!open && el.open) el.close();
  }, [open, modal]);
  // Phone par neeche wala dabba: neeche kheencho to band, bilkul bahar dabane ki tarah. Jahan bahar dabane se band nahi hota, wahan yeh bhi nahi.
  const shut = useRef(onClose);
  shut.current = onClose;
  const sheet = !!className?.split(' ').includes('bottom') && outside;
  useEffect(() => {
    if (!sheet) return;
    const off = new AbortController();
    onPullDown(ref.current!, () => shut.current(''), off.signal);
    return () => off.abort();
  }, [sheet]);
  // Poore safhe wala dabba (Settings, Info): kahin se bhi daayein khiskao to wapas. Andar ka safha khula ho to pehle woh.
  const turn = useRef(onBack);
  turn.current = onBack;
  const page = !!className?.split(' ').includes('page') && modal;
  useEffect(() => {
    if (!page) return;
    const off = new AbortController();
    const el = ref.current!;
    const inner = () => (turn.current ? el.querySelector<HTMLElement>('.settings-page.inner') : null);
    onSlideBack(el, {
      what: (from) => (ownsSwipe(from, el) ? null : inner() ?? el),
      soft: (page) => page !== el,
      back: () => { if (inner()) turn.current!(); else shut.current(''); },
    }, off.signal);
    return () => off.abort();
  }, [page]);

  return (
    <dialog id={id} ref={ref} className={className} aria-label={label} aria-labelledby={labelledby}
      onKeyDown={(e) => { // Chrome lagataar Escape par "cancel" rokne nahi deta aur poora dabba band kar deta hai: is liye pehle hi pakar lo
        if (onBack && e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); onBack(); }
      }}
      onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); if (onBack) onBack(); else onClose(''); } }}
      onClose={(e) => { const el = e.currentTarget; if (e.target === el && !el.open) onClose(el.returnValue); }}
      onClick={(e) => { if (outside && e.target === e.currentTarget) onClose(''); }}>
      <Fragment key={k.times}>{k.children}</Fragment>
    </dialog>
  );
}
