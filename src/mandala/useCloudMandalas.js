import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { subscribeMandalas, saveMandalaPath } from '../firebase.js';
import { loadState, saveState } from '../lib.js';
import { setPath } from './logic.js';

// Cada cambio se guarda primero en este dispositivo y después en la nube.
// Si no hay conexión queda pendiente y se reintenta al volver a abrir.
export function useCloudMandalas(familyCode) {
  const key = `mandalaPending_${familyCode}`;
  const [server, setServer] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(() => loadState(key, []));
  const ref = useRef(pending);

  const commit = useCallback((list) => { ref.current = list; saveState(key, list); setPending(list); }, [key]);

  const send = useCallback(async (op) => {
    const ok = await saveMandalaPath(familyCode, op.path, op.value);
    if (ok) { commit(ref.current.filter((o) => o.id !== op.id)); if (!ref.current.length) setError(false); } else setError(true);
  }, [familyCode, commit]);

  useEffect(() => {
    const unsub = subscribeMandalas(familyCode, (d) => { setServer(d || {}); setLoaded(true); }, () => { setError(true); setLoaded(true); });
    ref.current.forEach(send);
    return unsub;
  }, [familyCode, send]);

  const write = useCallback((path, value) => {
    const op = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, path, value: value ?? null };
    commit([...ref.current.filter((o) => o.path !== path && !o.path.startsWith(`${path}/`)), op]);
    send(op);
  }, [commit, send]);

  const data = useMemo(() => pending.reduce((t, o) => setPath(t, o.path, o.value), server || {}), [server, pending]);
  const status = error ? 'error' : pending.length ? 'pending' : 'saved';
  return { data, loaded, status, write };
}
