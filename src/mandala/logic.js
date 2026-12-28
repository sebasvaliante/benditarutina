// Lógica del mandala de objetivos: estructura, periodicidad y fechas.
// Las claves son p0..p7 / a0..a7 (y no arrays) porque Firebase convierte
// las claves numéricas en arrays y descarta los huecos.

export const IDX = [0, 1, 2, 3, 4, 5, 6, 7];
export const MAX_FOCUS = 5;
export const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ---- Fechas ('YYYY-MM-DD', en UTC interno para no depender del huso) ----
const pad = (n) => String(n).padStart(2, '0');
const toMs = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromMs = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const hoyKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const addDays = (k, n) => fromMs(toMs(k) + n * 86400000);
export const diffDays = (a, b) => Math.round((toMs(b) - toMs(a)) / 86400000);
export const weekday = (k) => new Date(toMs(k)).getUTCDay();
export const isDate = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k || '') && fromMs(toMs(k)) === k;
export const fmt = (k, conAnio = false) => {
  if (!isDate(k)) return '';
  const [y, m, d] = k.split('-').map(Number);
  return `${DIAS[weekday(k)]} ${d} ${MESES[m - 1]}${conAnio ? ` ${y}` : ''}`;
};

// ---- Lectura del árbol ----
export const getPillar = (m, i) => m?.pillars?.[`p${i}`] || {};
export const getAction = (m, i, j) => getPillar(m, i).actions?.[`a${j}`] || {};
export const listActions = (m) => IDX.flatMap((i) => IDX.map((j) => ({
  ...getAction(m, i, j), i, j, id: `p${i}a${j}`, path: `pillars/p${i}/actions/a${j}`, pillar: getPillar(m, i).name || `Pilar ${i + 1}`,
}))).filter((a) => (a.text || '').trim());

// ---- Periodicidad ----
// plan = { kind:'once', date }
//      | { kind:'repeat', type:'daily'|'weekly'|'monthly'|'every', weekdays, dayOfMonth, everyMonths, interval, start, end }
export const planOk = (p) => {
  if (!p) return false;
  if (p.kind === 'once') return isDate(p.date);
  if (p.kind !== 'repeat' || !isDate(p.start)) return false;
  if (p.end && (!isDate(p.end) || p.end < p.start)) return false;
  if (p.type === 'weekly') return (p.weekdays || []).length > 0;
  return ['daily', 'monthly', 'every'].includes(p.type);
};

export const occursOn = (p, k) => {
  if (!planOk(p)) return false;
  if (p.kind === 'once') return p.date === k;
  if (k < p.start || (p.end && k > p.end)) return false;
  if (p.type === 'daily') return true;
  if (p.type === 'weekly') return p.weekdays.includes(weekday(k));
  if (p.type === 'every') return diffDays(p.start, k) % Math.max(1, p.interval || 2) === 0;
  const [y, m, d] = k.split('-').map(Number);
  const [sy, sm] = p.start.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d !== Math.min(p.dayOfMonth || 1, ultimo)) return false; // el 31 cae el último día en meses cortos
  const every = Math.max(1, p.everyMonths || 1);
  // El ciclo se cuenta desde la primera fecha posible, no desde el mes de inicio.
  const ultimoInicio = new Date(Date.UTC(sy, sm, 0)).getUTCDate();
  const yaPaso = Math.min(p.dayOfMonth || 1, ultimoInicio) < Number(p.start.slice(8));
  const meses = (y - sy) * 12 + (m - sm) - (yaPaso ? 1 : 0);
  return meses >= 0 && meses % every === 0;
};

export const occurrences = (p, from, to) => {
  if (!planOk(p) || !isDate(from) || !isDate(to)) return [];
  if (p.kind === 'once') return p.date >= from && p.date <= to ? [p.date] : [];
  const out = [];
  for (let k = from < p.start ? p.start : from; k <= to && (!p.end || k <= p.end); k = addDays(k, 1)) if (occursOn(p, k)) out.push(k);
  return out;
};
export const nextDates = (p, from, n = 3) => occurrences(p, from, addDays(from, 740)).slice(0, n);

export const planLabel = (p) => {
  if (!planOk(p)) return 'Sin definir';
  if (p.kind === 'once') return `Una vez · ${fmt(p.date, true)}`;
  const cada = {
    daily: () => 'Todos los días',
    weekly: () => [1, 2, 3, 4, 5, 6, 0].filter((d) => p.weekdays.includes(d)).map((d) => DIAS[d]).join(', '),
    every: () => `Cada ${p.interval || 2} días`,
    monthly: () => {
      const e = p.everyMonths || 1;
      return `${e === 1 ? 'Cada mes' : e === 12 ? 'Una vez al año' : `Cada ${e} meses`}, el día ${p.dayOfMonth || 1}`;
    },
  }[p.type]();
  return `${cada} · desde ${fmt(p.start, true)}${p.end ? ` hasta ${fmt(p.end, true)}` : ''}`;
};

// ---- ¿Aplica periodicidad? Sugerencia a partir del texto ----
const NUM = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7 };
const REPARTO = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const NOMBRES = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
const rep = (why, extra) => ({ kind: 'repeat', why, ...extra });

export const suggest = (texto) => {
  const t = (texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!t.trim()) return null;
  let m = t.match(/\b(\d+|una?|dos|tres|cuatro|cinco|seis|siete)\s*(?:veces|vez|x)\s*(?:por|a la|al|cada)?\s*(dia|semana|mes|ano)\b/);
  if (m) {
    const n = Math.max(1, NUM[m[1]] || Number(m[1])); const why = `dice «${m[0]}»`;
    if (m[2] === 'dia' || (m[2] === 'semana' && n >= 7)) return rep(why, { type: 'daily' });
    if (m[2] === 'semana') return rep(why, { type: 'weekly', weekdays: REPARTO[n] });
    if (m[2] === 'mes') return n === 1 ? rep(why, { type: 'monthly', everyMonths: 1 }) : rep(why, { type: 'every', interval: Math.max(1, Math.floor(30 / n)) });
    return rep(why, { type: 'monthly', everyMonths: Math.max(1, Math.floor(12 / n)) });
  }
  if ((m = t.match(/\bcada (\d+|dos|tres|cuatro|cinco|seis) (dias|semanas|meses)\b/))) {
    const n = Math.max(1, NUM[m[1]] || Number(m[1])); const why = `dice «${m[0]}»`;
    if (m[2] === 'meses') return rep(why, { type: 'monthly', everyMonths: n });
    return rep(why, { type: 'every', interval: m[2] === 'semanas' ? n * 7 : n });
  }
  if ((m = t.match(/todos los dias|diari[oa](?:mente)?|(?:cada|por) (?:dia|noche|manana)\b|todas las (?:noches|mananas)|antes de dormir/))) return rep(`dice «${m[0]}»`, { type: 'daily' });
  const dias = Object.keys(NOMBRES).filter((d) => new RegExp(`\\b${d}s?\\b`).test(t));
  if (dias.length && /\b(los|cada|todos)\b/.test(t)) return rep('nombra días de la semana', { type: 'weekly', weekdays: dias.map((d) => NOMBRES[d]).sort() });
  if ((m = t.match(/semanal(?:mente)?|(?:cada|por) semana|todas las semanas/))) return rep(`dice «${m[0]}»`, { type: 'weekly', weekdays: [1] });
  if ((m = t.match(/mensual(?:mente)?|(?:cada|por) mes|todos los meses/))) return rep(`dice «${m[0]}»`, { type: 'monthly', everyMonths: 1 });
  if (/trimestral/.test(t)) return rep('dice «trimestral»', { type: 'monthly', everyMonths: 3 });
  if (/semestral/.test(t)) return rep('dice «semestral»', { type: 'monthly', everyMonths: 6 });
  if (/\banual|cada ano|todos los anos/.test(t)) return rep('es algo anual', { type: 'monthly', everyMonths: 12 });
  if (/^(sacar (un )?turno|comprar|contratar|inscrib|anotar|abrir|armar|definir|elegir|reservar|renovar|pedir|llamar|terminar|vender|instalar|averiguar|cancelar|cerrar|crear|hacer (el|la|un|una) (tramite|lista|presupuesto|plan))/.test(t)) return { kind: 'once', why: 'tiene un final claro: se hace y listo' };
  if (/\b\d+\s*(min|minutos|h|hs|horas|km|l|litros|paginas|pasos)\b/.test(t)) return rep('es una cantidad que se sostiene en el tiempo', { type: 'daily' });
  if (/^(caminar|correr|entrenar|leer|meditar|dormir|cenar|tomar|estudiar|ahorrar|cocinar|escribir|practicar|estirar|no |sin )/.test(t)) return rep('suena a hábito', { type: 'weekly', weekdays: [1, 3, 5] });
  return null;
};

export const newPlan = (kind, { today = hoyKey(), deadline, hint } = {}) => {
  if (kind === 'once') return { kind, date: addDays(today, 14) };
  const h = hint?.kind === 'repeat' ? hint : { type: 'weekly', weekdays: [1, 3, 5] };
  const p = { kind, type: h.type, start: today };
  if (h.type === 'weekly') p.weekdays = h.weekdays;
  if (h.type === 'every') p.interval = h.interval;
  if (h.type === 'monthly') { p.everyMonths = h.everyMonths; p.dayOfMonth = Number(today.slice(8)); }
  if (isDate(deadline) && deadline > today) p.end = deadline;
  return p;
};

// ---- Seguimiento ----
export const isDone = (a, k) => (a.plan?.kind === 'once' ? !!a.doneOnce : !!a.done?.[k]);
export const dayItems = (m, k, today = hoyKey()) => {
  const foco = listActions(m).filter((a) => a.focus && planOk(a.plan));
  return {
    due: foco.filter((a) => occursOn(a.plan, k)),
    overdue: k === today ? foco.filter((a) => a.plan.kind === 'once' && a.plan.date < k && (!a.doneOnce || a.doneOnce === k)) : [],
  };
};
// Cumplimiento de los últimos 28 días. Hoy sólo cuenta si ya está hecho.
export const compliance = (a, today = hoyKey()) => {
  const ks = occurrences(a.plan, addDays(today, -27), today).filter((k) => k !== today || isDone(a, k));
  return { done: ks.filter((k) => isDone(a, k)).length, total: ks.length };
};

// ---- Copia de seguridad ----
export const toBackup = (m, name) => JSON.stringify({ app: 'mandala-objetivos', version: 1, name, exportedAt: new Date().toISOString(), mandala: m || {} }, null, 2);

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : null);
const cleanPlan = (p) => {
  if (!planOk(p)) return null;
  if (p.kind === 'once') return { kind: 'once', date: p.date };
  const o = { kind: 'repeat', type: p.type, start: p.start };
  if (p.end) o.end = p.end;
  if (p.type === 'weekly') o.weekdays = p.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (p.type === 'every') o.interval = Number(p.interval) || 2;
  if (p.type === 'monthly') { o.everyMonths = Number(p.everyMonths) || 1; o.dayOfMonth = Number(p.dayOfMonth) || 1; }
  return planOk(o) ? o : null;
};
export const fromBackup = (raw) => {
  const j = JSON.parse(raw);
  if (j?.app !== 'mandala-objetivos' || typeof j.mandala !== 'object' || !j.mandala) throw new Error('formato');
  const src = j.mandala; const out = {};
  if (src.goal) out.goal = str(src.goal, 200);
  if (src.why) out.why = str(src.why, 400);
  if (isDate(src.deadline)) out.deadline = src.deadline;
  IDX.forEach((i) => {
    const p = getPillar(src, i); const np = {};
    if (p.name) np.name = str(p.name, 60);
    IDX.forEach((jx) => {
      const a = getAction(src, i, jx); if (!str(a.text, 160)) return;
      const na = { text: str(a.text, 160) };
      if (a.focus === true) na.focus = true;
      const plan = cleanPlan(a.plan); if (plan) na.plan = plan;
      if (isDate(a.doneOnce)) na.doneOnce = a.doneOnce;
      const ks = Object.keys(a.done || {}).filter((k) => isDate(k) && a.done[k]);
      if (ks.length) na.done = Object.fromEntries(ks.map((k) => [k, true]));
      (np.actions ||= {})[`a${jx}`] = na;
    });
    if (Object.keys(np).length) (out.pillars ||= {})[`p${i}`] = np;
  });
  return out;
};

// Escritura inmutable por ruta 'a/b/c' (null borra), igual que Firebase.
export const setPath = (tree, path, value) => {
  const [h, ...rest] = path.split('/');
  const next = { ...(tree && typeof tree === 'object' ? tree : {}) };
  const v = rest.length ? setPath(next[h], rest.join('/'), value) : value;
  if (v === null || v === undefined || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) delete next[h];
  else next[h] = v;
  return next;
};
