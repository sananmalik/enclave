import { answered, useApp } from '../state/store';
import { Avatar } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

export function Confirm() {
  const q = useApp((s) => s.confirm);
  const me = useApp((s) => s.me);
  return (
    <Dialog id="confirm" className="confirm" labelledby={q?.title ? 'confirm-title' : 'confirm-text'} open={!!q} onClose={(value) => answered(value === 'yes')}>
      {q && (
        <form method="dialog" className={q.title ? 'big-ask' : undefined}>
          {q.title && <>{me && <Avatar seed={me.username} asleep className="bye" />}<h2 id="confirm-title">{q.title}</h2></>}
          <p id="confirm-text">{q.text}</p>
          <div className="row"><button className="quiet" value="no">Cancel</button><button id="confirm-yes" className={`primary${q.danger ? ' stop' : ''}`} value="yes">{q.yes}</button></div>
        </form>
      )}
    </Dialog>
  );
}
