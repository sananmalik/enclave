import { Component, type ReactNode } from 'react';
import { noteError, plainError } from '../lib/trouble';
import { reportCrash } from '../state/report';

interface Props {
  children: ReactNode;
  /** Sirf yeh aik cheez (message, chat) na dikh sake to us ki jagah kya aaye. Na ho to poori app ka parda. */
  instead?: ReactNode;
  /** Yeh badle (message durust hua ya mitaya gaya) to dobara koshish. */
  of?: unknown;
}
/** Code mein ghalti ho to khali safed screen ke bajaye bahar nikalne ka raasta. Messages server par mehfooz rehte hain. */
export class Boundary extends Component<Props, { broken: boolean }> {
  override state = { broken: false };
  private line = '';
  static getDerivedStateFromError() { return { broken: true }; }
  override componentDidCatch(e: unknown) { this.line = plainError(e); noteError(e); }
  override componentDidUpdate(was: Props) { if (this.state.broken && was.of !== this.props.of) this.setState({ broken: false }); }
  override render() {
    if (!this.state.broken) return this.props.children;
    if (this.props.instead !== undefined) return this.props.instead;
    return (
      <div className="boot" role="alert">
        <p>Something went wrong. Your messages are safe.</p>
        <button className="primary" onClick={() => location.reload()}>Reload Enclave</button>
        <button className="link" onClick={() => reportCrash(this.line)}>Reload and report it</button>
      </div>
    );
  }
}
