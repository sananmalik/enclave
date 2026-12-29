// Chhoti cheezein, sheeshe ke khanon mein. Har baat app mein sach mein maujood hai.
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Lottie, type LottieName } from './Lottie';
import { Drift, Rise, RISE } from './motion';

const Card = ({ art, title, children, className = '', extra }: { art?: LottieName; title: string; children: ReactNode; className?: string; extra?: ReactNode }) => (
  <motion.article variants={RISE} whileHover={{ y: -6 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} className={`glass flex flex-col rounded-[30px] p-7 max-sm:p-6 ${className}`}>
    {art && <Lottie name={art} className="-mt-1 -ml-2 mb-3 size-[92px]" />}{extra}
    <h3 className="mt-auto text-[23px]">{title}</h3><p className="mt-1.5 text-soft">{children}</p>
  </motion.article>
);
const PAINTS: [string, string][] = [['Enclave', '#3056d3'], ['Ocean', '#0a6a93'], ['Forest', '#1f7044'], ['Grape', '#7446a8'], ['Rose', '#a43a5b'], ['Clay', '#8a5a14'], ['Black', '#000000']];
export function Small() {
  return (
    <section className="small-things">
      <Drift />
      <Rise className="relative">
        <motion.h2 variants={RISE} className="max-w-[12em]">Small things that feel good</motion.h2>
        <div className="mt-11 grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Card art="timer" title="Messages that clean up" className="lg:col-span-2">Let a chat forget by itself after an hour, a day or a week. It disappears for everyone in it.</Card>
          <Card art="lock" title="A lock of its own">Open Enclave with a PIN, your fingerprint or your face.</Card>
          <Card art="plane" title="No internet, no panic">Recent chats still open. What you write goes out when you are back.</Card>
          <Card art="letter" title="Letters with a date">Seal it today. Until the day you choose, nobody else can open it.</Card>
          <Card art="voice" title="Voice notes">Pause while you record, listen before you send, play at double speed.</Card>
          <Card title="Your colours" className="lg:col-span-2" extra={<div className="mb-6 flex flex-wrap gap-2.5 max-sm:gap-1.5">{PAINTS.map(([name, c], i) => <motion.i key={name} title={name} className="paint" style={{ backgroundColor: c }} whileHover={{ y: -10, rotate: 14 }} initial={false} animate={{ rotate: i % 2 ? 6 : -6 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }} />)}</div>}>Six themes in light and dark, and a pure black one for screens that love it.</Card>
        </div>
      </Rise>
    </section>
  );
}
