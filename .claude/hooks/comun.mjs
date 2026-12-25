// Piezas que comparten la guardia, el recibo y el estado: empresas, huella de un workflow, separación entre clientes y registro.
// Sin rutas fijas: la carpeta se puede mover. Nunca imprime claves.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

export const RAIZ = process.env.CLAUDE_PROJECT_DIR || resolve(import.meta.dirname, '..', '..');
export const CACHE = join(RAIZ, '.claude', 'cache');
export const leerJson = (f, defecto = null) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : defecto);
export const guardarJson = (f, o) => { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, JSON.stringify(o, null, 2) + '\n'); };
export const cargarEntorno = () => { try { process.loadEnvFile(join(RAIZ, '.env')); } catch { /* sin .env: la consulta fallará y se frenará */ } };

// --- Registro: fecha, tipo, herramienta y regla. Nunca contenido, valores ni datos.
export const EVENTOS = join(CACHE, 'eventos.jsonl');
const sinDatos = (t) => String(t ?? '').replace(/"[^"]*"|«[^»]*»|`[^`]*`|\([^)]*\)|\S+@\S+/g, '').replace(/\d{3,}/g, 'N').replace(/\s+/g, ' ').trim().slice(0, 110);
export function anotar(tipo, herramienta, regla = '', que = '') {
  try {
    mkdirSync(CACHE, { recursive: true });
    appendFileSync(EVENTOS, JSON.stringify({ f: new Date().toISOString().slice(0, 16), tipo, h: herramienta, regla: sinDatos(regla), ...(que && { que: String(que).slice(0, 160) }) }) + '\n');
  } catch { /* el registro nunca impide ni permite nada */ }
}

// --- API de n8n (solo lectura)
const base = () => process.env.N8N_API_URL.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
export async function api(ruta) {
  const r = await fetch(`${base()}/api/v1${ruta}`, { headers: { 'X-N8N-API-KEY': process.env.N8N_API_KEY, accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function lista(ruta) {
  const todo = []; let cursor = '';
  do {
    const p = await api(`${ruta}?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!Array.isArray(p.data)) throw new Error('respuesta inesperada');
    todo.push(...p.data); cursor = p.nextCursor;
  } while (cursor);
  return todo;
}
export const todos = () => lista('/workflows');
export const verWorkflow = (id) => api(`/workflows/${encodeURIComponent(id)}`);
export const publicado = (w) => w.active !== false || Boolean(w.activeVersionId);

// --- Claves escritas en un texto
export const SECRETOS = [
  /\bsk-[A-Za-z0-9_-]{20,}/, /\bAIza[A-Za-z0-9_-]{30,}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bxox[abp]-[A-Za-z0-9-]{20,}/, /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/,
  /\bBearer\s+(?!\{\{)[A-Za-z0-9._-]{20,}/, /\bxkeysib-[a-f0-9]{30,}/,
];
export const tieneClave = (texto) => SECRETOS.some((r) => r.test(texto));

// --- Empresas: SYSTEM-AI (propia) y cada carpeta de CLIENTES. Cada una declara lo suyo en su guardia.json.
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const hijos = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name) : []);
export function fichas(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true }).map(String).filter((f) => basename(f) === 'FICHA.md')
    .map((f) => ({ f: join(dir, f), t: readFileSync(join(dir, f), 'utf8') }))
    .map(({ f, t }) => ({ f, id: t.match(/\*\*ID:\*\*\s*`?([\w-]{6,})/)?.[1] })).filter((x) => x.id);
}
export function empresas() {
  const una = (dir, propia) => {
    const f = join(dir, 'guardia.json');
    let c = {};
    try { c = leerJson(f, {}); } catch { throw new Error(`guardia.json de ${basename(dir)} no se puede leer`); }
    return { salud: false, nombres: [], credenciales: [], credencialesPrueba: [], tablas: [], compartidos: {}, ...c, nombre: basename(dir), dir, propia, declarada: existsSync(f), fichas: fichas(dir).map((x) => x.id) };
  };
  const e = hijos(join(RAIZ, 'CLIENTES')).filter((n) => !n.startsWith('_')).map((n) => una(join(RAIZ, 'CLIENTES', n), false));
  if (existsSync(join(RAIZ, 'SYSTEM-AI'))) e.push(una(join(RAIZ, 'SYSTEM-AI'), true));
  return e;
}
const casa = (patrones, id, nombre) => (patrones ?? []).some((p) => p === id || norm(nombre).startsWith(norm(p)));
/** Empresa de un workflow: por el ID de su ficha o por cómo empieza su nombre. Si lo reclama un cliente, es del cliente. null si nadie. */
export function empresaDe(w, todas) {
  const r = todas.filter((e) => (w.id && e.fichas.includes(w.id)) || casa(e.nombres, w.id, w.name));
  const clientes = r.filter((e) => !e.propia);
  if (clientes.length > 1) throw new Error('lo reclaman dos clientes');
  return clientes[0] ?? r[0] ?? null;
}

// --- Huella: lo que hace el workflow. No cuentan posición, notas, IDs internos, «Available in MCP» ni el guardado de ejecuciones.
const limpio = (v) => {
  if (Array.isArray(v)) return v.map(limpio);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, limpio(v[k])]).filter(([, x]) => x !== undefined && x !== null && x !== false && !(typeof x === 'object' && !Object.keys(x).length)));
};
const DE_NODO = ['name', 'type', 'typeVersion', 'parameters', 'disabled', 'onError', 'continueOnFail', 'retryOnFail', 'maxTries', 'waitBetweenTries', 'alwaysOutputData', 'executeOnce'];
export function huella(w) {
  const nodos = (w.nodes ?? []).filter((n) => !/stickyNote$/.test(n.type)).map((n) => limpio({
    ...Object.fromEntries(DE_NODO.map((k) => [k, n[k]])), cred: Object.fromEntries(Object.entries(n.credentials ?? {}).map(([t, c]) => [t, c?.id ?? c?.name])),
  })).sort((a, b) => (a.name < b.name ? -1 : 1));
  const { errorWorkflow, timezone, executionOrder, executionTimeout } = w.settings ?? {};
  return createHash('sha256').update(JSON.stringify([nodos, limpio(w.connections ?? {}), limpio({ errorWorkflow, timezone, executionOrder, executionTimeout })])).digest('hex').slice(0, 16);
}

export function referencias(w) {
  const ids = new Set();
  if (w.settings?.errorWorkflow) ids.add(w.settings.errorWorkflow);
  for (const n of w.nodes ?? []) {
    const ref = n.parameters?.workflowId;
    const id = typeof ref === 'object' && ref ? ref.value : ref;
    if (typeof id === 'string' && id) ids.add(id);
  }
  return ids;
}

/** Problemas de mezcla entre empresas. `emp` null = sin empresa: solo se vigila que no use nada de un cliente. */
export async function mezclas(w, emp, todas, { publicar = false } = {}) {
  const malo = []; const clientes = todas.filter((e) => !e.propia); const comparte = (campo) => todas.flatMap((e) => e.compartidos?.[campo] ?? []);
  const cliente = emp && !emp.propia;
  const deOtro = (campo, id, nombre) => clientes.find((e) => e !== emp && casa(e[campo], id, nombre));

  const creds = (w.nodes ?? []).flatMap((n) => Object.values(n.credentials ?? {}).map((c) => ({ nodo: n.name, id: c?.id, dicho: c?.name })));
  if (creds.length) {
    const reales = new Map((await lista('/credentials')).map((c) => [c.id, c.name])); // el nombre que manda es el de n8n, no el escrito en el nodo
    for (const c of creds) {
      const nombre = c.id ? reales.get(c.id) : c.dicho;
      if (!nombre) { if (cliente) malo.push(`"${c.nodo}" usa una credencial que no existe en n8n`); continue; }
      const ajena = deOtro('credenciales', c.id, nombre);
      if (ajena) malo.push(`"${c.nodo}" usa la credencial "${nombre}", que es de ${ajena.nombre}`);
      else if (cliente && !casa(emp.credenciales, c.id, nombre) && !casa(comparte('credenciales'), c.id, nombre)) {
        if (!casa(emp.credencialesPrueba, c.id, nombre)) malo.push(`"${c.nodo}" usa la credencial "${nombre}", que no es de ${emp.nombre}`);
        else if (publicar) malo.push(`"${c.nodo}" usa la credencial "${nombre}", que solo vale para pruebas`);
      }
    }
  }
  const refs = [...referencias(w)];
  if (refs.length) {
    const porId = new Map((await todos()).map((x) => [x.id, x]));
    for (const id of refs) {
      if (id.includes('{{')) { if (cliente) malo.push('llama a un subflujo mediante una expresión: no se puede saber de quién es'); continue; }
      const d = porId.get(id); if (!d) { if (cliente) malo.push(`llama a un subflujo que no existe (${id})`); continue; }
      if (casa(comparte('flujos'), id, d.name)) continue;
      const suya = empresaDe(d, todas);
      if (cliente ? suya !== emp : suya && !suya.propia) malo.push(`llama a "${d.name}", que es de ${suya?.nombre ?? 'nadie declarado'}`);
    }
  }
  const tablas = (w.nodes ?? []).map((n) => ({ nodo: n.name, t: n.parameters?.dataTableId })).filter((x) => x.t);
  if (tablas.length) {
    const reales = new Map((await lista('/data-tables')).map((t) => [t.id, t.name]));
    for (const { nodo, t } of tablas) {
      const v = typeof t === 'object' ? t.value : t; const nombre = reales.get(v) ?? (t.mode === 'name' ? v : undefined);
      if (!nombre || String(v).includes('{{')) { if (cliente) malo.push(`"${nodo}" usa una tabla que no puedo identificar`); continue; }
      const ajena = deOtro('tablas', v, nombre);
      if (ajena) malo.push(`"${nodo}" usa la tabla "${nombre}", que es de ${ajena.nombre}`);
      else if (cliente && !casa(emp.tablas, v, nombre) && !casa(comparte('tablas'), v, nombre)) malo.push(`"${nodo}" usa la tabla "${nombre}", que no es de ${emp.nombre}`);
    }
  }
  return [...new Set(malo)];
}

/** Nodos que tocan algo real si no se fijan: disparadores, credenciales, HTTP, otros flujos. */
export const externos = (w, pinData = {}) => (w.nodes ?? []).filter((n) => !n.disabled && !Object.hasOwn(pinData, n.name)
  && (Object.keys(n.credentials ?? {}).length || /trigger$|webhook$|httpRequest|executeWorkflow$|toolWorkflow$|rssFeedRead|readWriteFile|executeCommand|\.ssh$|dataTable/i.test(n.type)
    || (/\.code$/.test(n.type) && /httpRequest|fetch\s*\(/.test(`${n.parameters?.jsCode ?? ''}${n.parameters?.pythonCode ?? ''}`))) && !/manualTrigger$/.test(n.type));

// --- Recibos y copias, en la carpeta de cada empresa
export const rutaRecibo = (emp, id) => join(emp.dir, 'recibos', `${id}.json`);
export const recibo = (emp, id) => leerJson(rutaRecibo(emp, id));
export const recibos = (emp) => { const d = join(emp.dir, 'recibos'); return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => leerJson(join(d, f))) : []; };
export const vigente = (r) => r?.tipo === 'prueba' && Date.parse(r.caduca) > Date.now();

const MAX_COPIAS = 10;
const TAPAR = [...SECRETOS.map((r) => new RegExp(r.source, 'g')), /[\w.+-]+@[\w-]+\.[\w.]+/g, /(?<![\w-])(?:\+34[ ]?)?[6789]\d{2}[ ]?\d{3}[ ]?\d{3}(?![\w-])/g];
/** Copia sin claves, correos, teléfonos ni datos fijados. Referencia para comparar: la vuelta atrás exacta es el historial de n8n. */
export function copiar(w, emp) {
  const d = join(emp?.dir ?? join(RAIZ, 'SYSTEM-AI'), 'copias', `${norm(w.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${w.id}`);
  const h = huella(w); mkdirSync(d, { recursive: true });
  const previas = readdirSync(d).filter((f) => /^\d{8}T\d{6}-[0-9a-f]{16}\.json$/.test(f)).sort();
  if (previas.at(-1)?.includes(h)) return;
  let t = JSON.stringify({ id: w.id, name: w.name, versionId: w.versionId, active: w.active, nodes: w.nodes, connections: w.connections, settings: w.settings }, null, 1);
  for (const r of TAPAR) t = t.replace(r, '[tapado]');
  writeFileSync(join(d, `${new Date().toISOString().replace(/[-:]|\.\d+Z/g, '')}-${h}.json`), t);
  for (const f of previas.slice(0, Math.max(0, previas.length + 1 - MAX_COPIAS))) rmSync(join(d, f));
}

/** Informe final de un subagente. Al cerrarse, su texto aún no está en la transcripción: está en la llamada a SubagentHandback. */
export function informeFinal(ruta) {
  for (const l of existsSync(ruta) ? readFileSync(ruta, 'utf8').split('\n').reverse() : []) {
    let e; try { e = JSON.parse(l); } catch { continue; }
    if (e.type !== 'assistant' || !Array.isArray(e.message?.content)) continue;
    const t = e.message.content.map((x) => (x.type === 'text' ? x.text : x.name === 'SubagentHandback' ? Object.values(x.input ?? {}).filter((v) => typeof v === 'string').join('\n') : '')).join('\n').trim();
    if (t) return t;
  }
  return '';
}

// Pruebas lanzadas desde aquí: versión, nodos fijados y si TODO iba fijado (datos ficticios: se leen sin preguntar).
const PRUEBAS = join(CACHE, 'pruebas.json');
export const pruebaDe = (id) => { try { return leerJson(PRUEBAS, {})[id] ?? null; } catch { return null; } };
export const anotarPrueba = (id, p) => { let l = {}; try { l = leerJson(PRUEBAS, {}); } catch { /* se rehace */ } guardarJson(PRUEBAS, Object.fromEntries([...Object.entries(l), [id, p]].slice(-300))); };
