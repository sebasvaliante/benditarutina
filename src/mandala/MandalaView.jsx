import { useRef, useState } from 'react';
import './mandala.css';
import {
  IDX, MAX_FOCUS, DIAS, addDays, compliance, dayItems, fmt, fromBackup, getAction, getPillar, hoyKey, isDate, isDone,
  listActions, newPlan, nextDates, planLabel, planOk, suggest, toBackup,
} from './logic.js';

const COLORES = ['#E8804F', '#7BA05B', '#F5B645', '#E87A93', '#5B96B0', '#9B7FB8', '#52A88A', '#C49B6C'];
const tono = (i) => ({ '--c': COLORES[i], '--t': `${COLORES[i]}33` });
const POS = [0, 1, 2, 3, null, 4, 5, 6, 7]; // casillero de la grilla -> índice (null = centro)
const IDEAS = ['Salud', 'Pareja', 'Familia', 'Trabajo', 'Finanzas', 'Aprendizaje', 'Amistades', 'Descanso', 'Creatividad', 'Casa', 'Mentalidad', 'Diversión'];

// Mantiene el texto local mientras se escribe, para que la sincronización no mueva el cursor.
function Field({ as: Tag = 'textarea', value, onChange, ...rest }) {
  const [local, setLocal] = useState(null);
  return (
    <Tag className="md-in" {...rest} value={local ?? value ?? ''}
      onFocus={() => setLocal(value ?? '')}
      onBlur={() => setLocal(null)}
      onChange={(e) => { setLocal(e.target.value); onChange(e.target.value); }} />
  );
}

export default function MandalaView({ mandala: m = {}, name, readOnly = false, status, statusBad, onWrite, people, personId, onPerson }) {
  const [tab, setTab] = useState(() => (!m.goal ? 'learn' : listActions(m).some((a) => a.focus && planOk(a.plan)) ? 'today' : 'map'));
  const fileRef = useRef(null);
  const [msg, setMsg] = useState('');

  const exportar = () => {
    const url = URL.createObjectURL(new Blob([toBackup(m, name)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `mandala-${(name || 'mio').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${hoyKey()}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importar = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const nuevo = fromBackup(await f.text());
      if (m.goal && !window.confirm('Esto reemplaza el mandala actual por el de la copia. ¿Seguimos?')) return;
      onWrite('', nuevo); setMsg('Copia restaurada.');
    } catch { setMsg('Ese archivo no es una copia de mandala. Elegí el .json que descargaste desde acá.'); }
  };

  return (
    <div className="md">
      <div className="md-top">
        <h2>Mandala de objetivos</h2>
        {people?.length > 1 && (
          <div className="md-row" role="group" aria-label="De quién">
            {people.map((p) => <button key={p.id} className={`md-btn ${p.id === personId ? 'on' : ''}`} aria-pressed={p.id === personId} onClick={() => onPerson(p.id)}>{p.name}</button>)}
          </div>
        )}
      </div>
      {readOnly && <p className="md-note" style={{ marginBottom: 12 }}>Estás mirando el de {name}. Para editarlo, {name} tiene que entrar con su usuario.</p>}

      <div className="md-tabs" role="tablist">
        {[['learn', 'Aprender'], ['map', 'Mandala'], ['plan', 'Plan'], ['today', 'Hoy']].map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>

      {tab === 'learn' && <Learn go={setTab} />}
      {tab === 'map' && <MapTab m={m} ro={readOnly} write={onWrite} go={setTab} />}
      {tab === 'plan' && <PlanTab m={m} ro={readOnly} write={onWrite} go={setTab} />}
      {tab === 'today' && <TodayTab m={m} ro={readOnly} write={onWrite} go={setTab} />}

      <div className="md-row" style={{ justifyContent: 'space-between' }}>
        <span className="md-soft" role="status" style={statusBad ? { color: '#A93226', fontWeight: 600 } : undefined}>{status}</span>
        <span className="md-row">
          <button className="md-btn" onClick={exportar}>Descargar copia</button>
          {!readOnly && <button className="md-btn" onClick={() => fileRef.current.click()}>Restaurar copia</button>}
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={importar} />
        </span>
      </div>
      {msg && <p className="md-soft" role="status">{msg}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Aprender
function Learn({ go }) {
  const pasos = [
    ['Un objetivo central', 'Va en el medio. Concreto y con fecha: que en esa fecha puedas decir sí o no.', '«Estar mejor» no sirve. «Llegar a diciembre con energía y dos tardes libres por semana», sí.'],
    ['Ocho pilares', 'Son las áreas que sostienen el objetivo. Preguntate: ¿qué tiene que ser cierto para que esto pase?', 'Si te salen seis, dejá dos vacíos. Es mejor que rellenar.'],
    ['Hasta ocho acciones por pilar', 'Cada una tiene que poder tildarse como hecha o no hecha, y depender de vos.', 'Mezclá hábitos (caminar 30 min) con tareas de una vez (sacar turno).'],
    ['Decidir si se repite', 'Para cada acción: si la hago una vez, ¿ya está?', 'Sí → va una fecha límite. No → va una periodicidad, con inicio y fin.'],
    ['Elegir de 3 a 5 para arrancar', 'Las demás esperan. El mandala es un mapa, no una lista para hacer toda junta.', 'Sólo las elegidas aparecen en «Hoy».'],
    ['Revisar una vez por mes', 'Mirá el cumplimiento. Lo que no se cumple se achica o se cambia; lo que ya salió solo deja lugar a otra acción.', ''],
  ];
  return (
    <>
      <div className="md-card">
        <h3>Cómo se arma, en 5 minutos</h3>
        <p>Un objetivo se abre en 8 pilares, y cada pilar en acciones concretas. Después, cada acción elegida recibe una fecha o una periodicidad. Reservá entre 60 y 90 minutos para completarlo; se guarda solo y podés seguir otro día.</p>
        <div>{pasos.map(([t, a, b], n) => (
          <div className="md-step" key={t}><span className="md-n">{n + 1}</span><div><h3>{t}</h3><p>{a}</p>{b && <p className="md-soft">{b}</p>}</div></div>
        ))}</div>
      </div>
      <div className="md-card">
        <h3>¿Se repite o es de una vez?</h3>
        <table>
          <thead><tr><th>Acción</th><th>¿Se repite?</th><th>Qué se define</th></tr></thead>
          <tbody>
            <tr><td>Entrenar 3 veces por semana</td><td>Sí</td><td>Lun, mié y vie, desde el 4 de enero</td></tr>
            <tr><td>Sacar turno para el chequeo</td><td>No</td><td>Antes del 15 de enero</td></tr>
            <tr><td>Revisar gastos</td><td>Sí</td><td>El día 5 de cada mes</td></tr>
            <tr><td>Aprender inglés</td><td>Todavía no se sabe</td><td>Es muy amplia. Partila: «anotarme al curso» (una vez) y «estudiar 20 min» (se repite)</td></tr>
          </tbody>
        </table>
        <p className="md-note">Si lo hacen de a dos: cada uno arma el suyo por separado y después se lo muestran. Cada persona edita sólo el propio.</p>
        <button className="md-btn main" onClick={() => go('map')}>Empezar mi mandala</button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Mandala
function MapTab({ m, ro, write, go }) {
  const [block, setBlock] = useState(null); // null = bloque central, 0..7 = pilar
  const [sel, setSel] = useState(null); // null = centro
  const central = block === null;
  const editor = useRef(null);
  const total = listActions(m).length;
  const pilares = IDX.filter((i) => getPillar(m, i).name).length;

  const texto = (b, k) => (b === null ? (k === null ? m.goal : getPillar(m, k).name) : (k === null ? getPillar(m, b).name : getAction(m, b, k).text)) || '';
  const abrir = (b, k = null) => { setBlock(b); setSel(k); };
  const elegir = (k) => { setSel(k); setTimeout(() => editor.current?.querySelector('textarea,input')?.focus(), 0); };
  const guardar = (v) => {
    const val = v.trim() ? v : null;
    if (central) write(sel === null ? 'goal' : `pillars/p${sel}/name`, val);
    else if (sel === null) write(`pillars/p${block}/name`, val);
    else write(val ? `pillars/p${block}/actions/a${sel}/text` : `pillars/p${block}/actions/a${sel}`, val);
  };
  const actual = texto(block, sel);
  const titulo = central ? (sel === null ? 'Objetivo central' : `Pilar ${sel + 1}`) : (sel === null ? `Pilar ${block + 1}` : `Acción ${sel + 1} de ${getPillar(m, block).name || `pilar ${block + 1}`}`);
  const ayuda = central ? (sel === null ? '¿Qué querés haber logrado, y para cuándo?' : '¿Qué tiene que ser cierto para que el objetivo pase?') : (sel === null ? 'Nombre corto del área.' : 'Que puedas tildarla como hecha o no hecha.');
  const usados = IDX.map((i) => (getPillar(m, i).name || '').toLowerCase());

  return (
    <div className="md-work">
      <div className="md-card">
        <div className="md-row" style={{ justifyContent: 'space-between' }}>
          <h3>{central ? 'Objetivo y pilares' : getPillar(m, block).name || `Pilar ${block + 1}`}</h3>
          {!central && <button className="md-btn" onClick={() => abrir(null, block)}>← Al centro</button>}
        </div>
        <div className="md-grid">
          {POS.map((k, n) => {
            const t = texto(block, k); const mid = k === null;
            return (
              <button key={n} className={`md-cell ${mid ? 'mid' : ''} ${!t && !mid ? 'empty' : ''} ${sel === k ? 'sel' : ''}`}
                style={mid ? undefined : tono(central ? k : block)} onClick={() => elegir(k)}>
                {t || (mid ? (central ? 'Tu objetivo' : 'Pilar') : central ? `Pilar ${k + 1}` : `Acción ${k + 1}`)}
              </button>
            );
          })}
        </div>
        <div ref={editor}>
          <label className="md-f">{titulo}
            <Field key={`${block}-${sel}`} value={actual} onChange={guardar} disabled={ro} rows={2} maxLength={central && sel === null ? 200 : !central && sel !== null ? 160 : 60} placeholder={ayuda} />
          </label>
          <p className="md-soft" style={{ marginTop: 4 }}>{ayuda}</p>
        </div>
        {central && sel === null && (
          <div className="md-fields">
            <label className="md-f">¿Para cuándo?
              <input className="md-in" type="date" disabled={ro} value={m.deadline || ''} min={hoyKey()} onChange={(e) => write('deadline', isDate(e.target.value) ? e.target.value : null)} />
            </label>
            <label className="md-f">¿Por qué te importa?
              <Field as="input" value={m.why} disabled={ro} maxLength={400} onChange={(v) => write('why', v.trim() ? v : null)} />
            </label>
          </div>
        )}
        {central && sel !== null && !ro && !actual && (
          <div className="md-row">{IDEAS.filter((x) => !usados.includes(x.toLowerCase())).map((x) => <button key={x} className="md-btn" onClick={() => guardar(x)}>{x}</button>)}</div>
        )}
        <div className="md-row">
          {central && sel !== null && actual && <button className="md-btn main" onClick={() => abrir(sel, 0)}>Cargar sus acciones →</button>}
          {!ro && (sel === null || sel < 7) && <button className="md-btn" onClick={() => elegir(sel === null ? 0 : sel + 1)}>Siguiente casillero</button>}
          {!central && block < 7 && <button className="md-btn" onClick={() => abrir(block + 1, getPillar(m, block + 1).name ? 0 : null)}>Pilar siguiente →</button>}
        </div>
      </div>

      <div className="md-card">
        <div className="md-row" style={{ justifyContent: 'space-between' }}><h3>Mapa completo</h3><span className="md-soft">{pilares} de 8 pilares · {total} {total === 1 ? 'acción' : 'acciones'}</span></div>
        <p className="md-soft">Tocá un bloque para abrirlo.</p>
        <div className="md-map">
          {POS.map((b, n) => (
            <button key={n} className={`md-block ${block === b ? 'sel' : ''}`} style={b === null ? undefined : tono(b)} aria-label={b === null ? 'Bloque central' : `Bloque ${getPillar(m, b).name || `pilar ${b + 1}`}`} onClick={() => abrir(b)}>
              {POS.map((k, x) => {
                const t = texto(b, k);
                return <span key={x} className={`md-mini ${k === null ? (b === null ? 'goal' : t ? 'mid' : '') : t ? 'full' : ''}`} style={b === null && k !== null ? tono(k) : undefined}>{t}</span>;
              })}
            </button>
          ))}
        </div>
        {total > 0 && <button className="md-btn main" onClick={() => go('plan')}>Poner fechas →</button>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Plan
function PlanTab({ m, ro, write, go }) {
  const all = listActions(m);
  const [filtro, setFiltro] = useState('all');
  const [open, setOpen] = useState(null);
  const foco = all.filter((a) => a.focus).length;
  const sin = all.filter((a) => !planOk(a.plan)).length;
  const F = { all: () => true, todo: (a) => !planOk(a.plan) || a.id === open, focus: (a) => a.focus };
  const ver = all.filter(F[filtro]);

  if (!all.length) return <div className="md-card"><h3>Todavía no hay acciones</h3><p>Primero cargá al menos un pilar con sus acciones. Después les ponés fecha acá.</p><button className="md-btn main" onClick={() => go('map')}>Ir al mandala</button></div>;
  return (
    <div className="md-card">
      <div className="md-row">
        {[['all', `Todas (${all.length})`], ['todo', `Sin definir (${sin})`], ['focus', `Arranco ahora (${foco})`]].map(([id, l]) => (
          <button key={id} className={`md-btn ${filtro === id ? 'on' : ''}`} aria-pressed={filtro === id} onClick={() => { setFiltro(id); setOpen(null); }}>{l}</button>
        ))}
      </div>
      {foco > MAX_FOCUS && <p className="md-note">Tenés {foco} acciones arrancando a la vez. Con 3 a 5 es más fácil sostenerlas: dejá alguna para más adelante.</p>}
      {!foco && <p className="md-note">Elegí de 3 a 5 acciones y tocá «Arranco ahora». Sólo esas aparecen en «Hoy».</p>}
      {!ver.length && <p>No hay acciones en este filtro.</p>}
      {ver.map((a) => (
        <div className="md-act" key={a.id}>
          <div className="md-row"><span className="md-tag" style={tono(a.i)}>{a.pillar}</span>{a.plan?.kind === 'once' && a.doneOnce && <span className="md-tag">Hecha</span>}</div>
          <p><b>{a.text}</b></p>
          <p className="md-soft">{planLabel(a.plan)}</p>
          {!ro && (
            <div className="md-row">
              <button className="md-btn" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? 'Listo' : planOk(a.plan) ? 'Cambiar fechas' : 'Poner fechas'}</button>
              <button className={`md-btn ${a.focus ? 'on' : ''}`} aria-pressed={!!a.focus} onClick={() => { write(`${a.path}/focus`, a.focus ? null : true); if (!a.focus && !planOk(a.plan)) setOpen(a.id); }}>{a.focus ? '✓ Arranco ahora' : 'Arranco ahora'}</button>
            </div>
          )}
          {open === a.id && !ro && <Planner a={a} deadline={m.deadline} write={(p) => write(`${a.path}/plan`, p)} />}
        </div>
      ))}
    </div>
  );
}

function Planner({ a, deadline, write }) {
  const today = hoyKey();
  const hint = suggest(a.text);
  const p = a.plan;
  const set = (x) => write({ ...p, ...x });
  const setType = (type) => write(newPlan('repeat', { today: p.start || today, deadline: p.end, hint: { kind: 'repeat', type, weekdays: [1, 3, 5], interval: 2, everyMonths: 1 } }));
  const prox = nextDates(p, today, 4);
  const num = (v, max) => Math.min(max, Math.max(1, parseInt(v, 10) || 1));
  return (
    <div className="md-plan">
      <p><b>Si la hacés una vez, ¿ya está?</b></p>
      {hint && !p && <p className="md-soft">Sugerencia: {hint.kind === 'once' ? 'sí, es de una vez' : 'no, se repite'}, porque {hint.why}.</p>}
      <div className="md-row">
        <button className={`md-btn ${p?.kind === 'once' || (!p && hint?.kind === 'once') ? 'on' : ''}`} onClick={() => p?.kind !== 'once' && write(newPlan('once', { today }))}>Sí, una vez</button>
        <button className={`md-btn ${p?.kind === 'repeat' || (!p && hint?.kind === 'repeat') ? 'on' : ''}`} onClick={() => p?.kind !== 'repeat' && write(newPlan('repeat', { today, deadline, hint }))}>No, se repite</button>
      </div>
      {!p && <p className="md-soft">Tocá una opción para confirmarla y ver las fechas.</p>}
      {p?.kind === 'once' && <label className="md-f">Fecha límite<input className="md-in" type="date" value={p.date} onChange={(e) => isDate(e.target.value) && set({ date: e.target.value })} /></label>}
      {p?.kind === 'repeat' && (
        <>
          <div className="md-row">{[['daily', 'Todos los días'], ['weekly', 'Días fijos'], ['every', 'Cada X días'], ['monthly', 'Por mes']].map(([id, l]) => <button key={id} className={`md-btn ${p.type === id ? 'on' : ''}`} aria-pressed={p.type === id} onClick={() => p.type !== id && setType(id)}>{l}</button>)}</div>
          {p.type === 'weekly' && <div className="md-days">{[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const on = p.weekdays.includes(d);
            return <button key={d} className={`md-btn ${on ? 'on' : ''}`} aria-pressed={on} disabled={on && p.weekdays.length === 1} onClick={() => set({ weekdays: on ? p.weekdays.filter((x) => x !== d) : [...p.weekdays, d].sort() })}>{DIAS[d]}</button>;
          })}</div>}
          <div className="md-fields">
            {p.type === 'every' && <label className="md-f">Cada cuántos días<input className="md-in" type="number" min="1" max="365" value={p.interval} onChange={(e) => set({ interval: num(e.target.value, 365) })} /></label>}
            {p.type === 'monthly' && <label className="md-f">Frecuencia<select className="md-in" value={p.everyMonths} onChange={(e) => set({ everyMonths: Number(e.target.value) })}>{[...new Set([1, 2, 3, 4, 6, 12, p.everyMonths])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n === 1 ? 'Todos los meses' : n === 12 ? 'Una vez al año' : `Cada ${n} meses`}</option>)}</select></label>}
            {p.type === 'monthly' && <label className="md-f">Día del mes<input className="md-in" type="number" min="1" max="31" value={p.dayOfMonth} onChange={(e) => set({ dayOfMonth: num(e.target.value, 31) })} /></label>}
            <label className="md-f">Empieza<input className="md-in" type="date" value={p.start} max={p.end || undefined} onChange={(e) => isDate(e.target.value) && (!p.end || e.target.value <= p.end) && set({ start: e.target.value })} /></label>
            <label className="md-f">Termina (opcional)<input className="md-in" type="date" value={p.end || ''} min={p.start} onChange={(e) => (!e.target.value || (isDate(e.target.value) && e.target.value >= p.start)) && set({ end: e.target.value || null })} /></label>
          </div>
        </>
      )}
      {planOk(p) && p.kind === 'repeat' && <p><b>{prox.length ? 'Próximas fechas: ' : 'No quedan fechas en ese período.'}</b>{prox.map((k) => fmt(k)).join(' · ')}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Hoy
function TodayTab({ m, ro, write, go }) {
  const today = hoyKey();
  const [k, setK] = useState(today);
  const { due, overdue } = dayItems(m, k, today);
  const foco = listActions(m).filter((a) => a.focus);
  const conPlan = foco.filter((a) => planOk(a.plan));
  const sinFecha = foco.length - conPlan.length;
  const tildar = (a) => {
    const on = isDone(a, k);
    if (a.plan.kind === 'once') write(`${a.path}/doneOnce`, on ? null : k);
    else write(`${a.path}/done/${k}`, on ? null : true);
  };
  const fila = (a) => (
    <button key={a.id} className="md-check" aria-pressed={isDone(a, k)} disabled={ro} onClick={() => tildar(a)}>
      <span className="md-box" aria-hidden="true">{isDone(a, k) ? '✓' : ''}</span>
      <span><span className="md-txt">{a.text}</span><br /><span className="md-soft">{a.pillar}{a.plan.kind === 'once' ? ` · límite ${fmt(a.plan.date)}` : ''}</span></span>
    </button>
  );
  const proximos = IDX.slice(0, 7).map((n) => addDays(today, n + 1)).map((d) => [d, conPlan.filter((a) => !(a.plan.kind === 'once' && a.doneOnce) && nextDates(a.plan, d, 1)[0] === d)]).filter(([, l]) => l.length);

  if (!conPlan.length) return <div className="md-card"><h3>Todavía no arrancaste ninguna acción</h3><p>En «Plan», ponele fechas a una acción y tocá «Arranco ahora». Desde ahí aparece acá los días que corresponde.</p><button className="md-btn main" onClick={() => go('plan')}>Ir al plan</button></div>;
  return (
    <>
      {m.goal && <div className="md-card"><p className="md-soft">Mi objetivo{m.deadline ? ` · para el ${fmt(m.deadline, true)}` : ''}</p><h3 style={{ marginTop: 4 }}>{m.goal}</h3>{m.why && <p className="md-soft">{m.why}</p>}</div>}
      <div className="md-card">
        <div className="md-row" style={{ justifyContent: 'space-between' }}>
          <button className="md-btn" aria-label="Día anterior" disabled={k <= addDays(today, -7)} onClick={() => setK(addDays(k, -1))}>←</button>
          <h3>{k === today ? `Hoy, ${fmt(k)}` : fmt(k)}</h3>
          <button className="md-btn" aria-label="Día siguiente" disabled={k >= today} onClick={() => setK(addDays(k, 1))}>→</button>
        </div>
        {overdue.length > 0 && <div><p style={{ color: '#A93226', fontWeight: 600 }}>Vencidas</p>{overdue.map(fila)}</div>}
        <div>{due.map(fila)}</div>
        {!due.length && !overdue.length && <p>No hay nada para este día.</p>}
        {sinFecha > 0 && <p className="md-note">{sinFecha === 1 ? 'Hay 1 acción elegida sin fecha.' : `Hay ${sinFecha} acciones elegidas sin fecha.`} Completala en «Plan» para que aparezca acá.</p>}
      </div>
      <div className="md-card">
        <h3>Próximos 7 días</h3>
        {proximos.length ? proximos.map(([d, l]) => <p key={d}><b>{fmt(d)}:</b> {l.map((a) => a.text).join(' · ')}</p>) : <p>No hay nada agendado.</p>}
      </div>
      {conPlan.some((a) => a.plan.kind === 'repeat') && (
        <div className="md-card">
          <h3>Cumplimiento, últimos 28 días</h3>
          {conPlan.filter((a) => a.plan.kind === 'repeat').map((a) => {
            const c = compliance(a, today);
            return <div key={a.id}><div className="md-row" style={{ justifyContent: 'space-between' }}><span>{a.text}</span><span className="md-soft">{c.total ? `${c.done} de ${c.total}` : 'Recién empieza'}</span></div><div className="md-bar" style={{ marginTop: 4 }}><i style={{ width: `${c.total ? (100 * c.done) / c.total : 0}%` }} /></div></div>;
          })}
        </div>
      )}
    </>
  );
}
