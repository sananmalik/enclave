import { useState, type FormEvent } from 'react';
import { buzz } from '../lib/haptic';
import { errorText } from '../lib/net';

/** Form bhejna: kaam ke dauran button band, ghalti ho to form ke andar. */
export function useForm(action: (values: Record<string, string>) => Promise<unknown>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const values = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]));
    setError('');
    setBusy(true);
    // Key banane mein lamha lagta hai; pehle screen ko update hone dein.
    await new Promise((r) => setTimeout(r, 50));
    try {
      await action(values);
    } catch (err) {
      setError(errorText(err));
      buzz('no');
    } finally {
      setBusy(false);
    }
  };
  return { busy, onSubmit, error: <p className="error" role="alert">{error}</p>, setError };
}
