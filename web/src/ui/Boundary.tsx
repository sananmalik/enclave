import { Component, useState, type ReactNode } from 'react';
import { noteError, plainError } from '../lib/trouble';
import { api } from '../lib/net';
import { get } from '../state/store';

interface Props {
  children: ReactNode;
  /** Sirf yeh aik cheez (message, chat) na dikh sake to us ki jagah kya aaye. Na ho to poori app ka parda. */
  instead?: ReactNode;
  /** Yeh badle (message durust hua ya mitaya gaya) to dobara koshish. */
  of?: unknown;
}
/** Code mein ghalti ho to khali safed screen ke bajaye bahar nikalne ka raasta. Messages server par mehfooz rehte hain. */
export class Boundary extends Component<Props, { broken: boolean; line: string }> {
  override state = { broken: false, line: '' };
  static getDerivedStateFromError(e: unknown) { return { broken: true, line: plainError(e) }; }
  override componentDidCatch(e: unknown) { noteError(e); }
  override componentDidUpdate(was: Props) { if (this.state.broken && was.of !== this.props.of) this.setState({ broken: false }); }
  override render() {
    if (!this.state.broken) return this.props.children;
    if (this.props.instead !== undefined) return this.props.instead;
    return (
      <div className="boot crashed" role="alert">
        <p>Something went wrong. Your messages are safe.</p>
        <button className="primary" onClick={() => location.reload()}>Reload Enclave</button>
        {get().me && <Tell line={this.state.line} />}
      </div>
    );
  }
}

/** Sirf dabane par jata hai, aur sirf woh jo yahan likha hai. */
function Tell({ line }: { line: string }) {
  const [state, setState] = useState<'' | 'going' | 'sent' | 'failed'>('');
  const send = async () => {
    setState('going');
    try { await api('crash', { error: line.slice(0, 300), version: __VERSION__ }); setState('sent'); } catch { setState('failed'); }
  };
  if (state === 'sent') return <p className="crash-sent" role="status">Report sent. Thank you.</p>;
  return (
    <>
      <button id="crash-send" className="crash-send" disabled={state === 'going'} onClick={() => void send()}>{state === 'going' ? 'Sending' : state === 'failed' ? 'Try again' : 'Send report'}</button>
      <div className="crash-what">{state === 'failed' && <p role="status">The report could not be sent.</p>}<p>Only this is sent to the people who run this server, without your name:</p><code>{line}<br />Enclave {__VERSION__}</code></div>
    </>
  );
}
