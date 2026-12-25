#!/usr/bin/env node
// Recibo: demuestra que ESTA versión de un flujo de cliente está probada y revisada. Sin él, la guardia no deja publicar.
// Las pruebas se comprueban en n8n (existen, son de este flujo y de esta versión); la revisión la sella el hook al acabar revisor-workflows.
//   node .claude/herramientas/recibo.mjs ver <id>
//   node .claude/herramientas/recibo.mjs completo <id> --normal=101 --vacio=102 --error=103 --sin-duplicado="motivo"
//   node .claude/herramientas/recibo.mjs prueba <id> --ejecucion=101      (publicar en pruebas, 24 h)
import { join } from 'node:path';
import { CACHE, anotar, api, cargarEntorno, empresaDe, empresas, guardarJson, huella, leerJson, mezclas, pruebaDe, publicado, recibo, rutaRecibo, tieneClave, todos, verWorkflow, vigente } from '../hooks/comun.mjs';

const CASOS = ['normal', 'vacio', 'error', 'duplicado'];
const [orden, id, ...resto] = process.argv.slice(2);
const op = (n) => resto.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3).trim();

/** Fallos que ya nos han pasado y que n8n o el validador no avisan (salen de comun/docs/lecciones-n8n.md). */
export function lecciones(w) {
  const f = [];
  for (const n of w.nodes ?? []) {
    const p = n.parameters ?? {};
    if (/googleCalendar(Tool)?$/.test(n.type)) {
      if (p.options?.timeMin || p.options?.timeMax) f.push(`"${n.name}": timeMin/timeMax dentro de options se ignoran; van en el primer nivel`);
      if (p.calendar?.mode === 'id' && p.calendar.value === 'primary') f.push(`"${n.name}": el calendario "primary" no vale; usa el email de la cuenta`);
    }
    if (/\.switch$/.test(n.type) && (p.mode ?? 'rules') === 'rules' && !p.options?.fallbackOutput) f.push(`"${n.name}": Switch sin salida para lo que no encaja; se perdería en silencio`);
  }
  return f;
}

// Pide solo el estado y la versión, nunca los datos. La copia del flujo que guarda n8n no sirve para comparar: rellena valores por defecto.
async function ejecucion(n, w, h, valen) {
  let x; try { x = await api(`/executions/${encodeURIComponent(n)}`); } catch (e) { return { mal: `la ejecución ${n} no se puede leer (${e.message})` }; }
  const p = pruebaDe(n); // lo apuntado al probar: vale si solo se ha movido un nodo, que en n8n ya es otra versión
  if (String(x.workflowId) !== w.id) return { mal: `la ejecución ${n} es de otro flujo` };
  if (!x.workflowVersionId && !p) return { mal: `la ejecución ${n} no dice qué versión ejecutó` };
  if (x.workflowVersionId !== w.versionId && p?.huella !== h) return { mal: `la ejecución ${n} es de una versión anterior: repite la prueba` };
  if (!valen.includes(x.status)) return { mal: `la ejecución ${n} acabó en "${x.status}"` };
  return { fijados: p?.fijados ?? [] };
}

async function principal() {
  if (!['ver', 'completo', 'prueba'].includes(orden) || !id) throw new Error('uso: recibo.mjs ver|completo|prueba <id> [--normal=… --vacio=… --error=… --duplicado=…]');
  cargarEntorno();
  const todas = empresas(), w = await verWorkflow(id), emp = empresaDe(w, todas), h = huella(w);
  const r = emp && recibo(emp, id);
  if (orden === 'ver') {
    console.log(`${w.name} · ${emp?.nombre ?? 'sin empresa'} · ${publicado(w) ? 'PUBLICADO' : 'inactivo'} · versión ${h}`);
    if (op('ejecucion')) { const x = await ejecucion(op('ejecucion'), w, h, ['success', 'error']); console.log(x.mal ?? `La ejecución ${op('ejecucion')} es de esta versión. Nodos fijados: ${x.fijados.length}`); }
    return console.log(!r ? 'Sin recibo.' : r.tipo === 'prueba' ? `Permiso de prueba ${vigente(r) ? 'vigente' : 'CADUCADO'} (${r.caduca})` : r.huella === h ? `Recibo completo válido (${r.creado.slice(0, 10)})` : 'Recibo CADUCADO: el flujo ha cambiado.');
  }
  const pegas = [];
  if (!emp) pegas.push('ninguna empresa lo reclama: crea su ficha o decláralo en su guardia.json');
  else if (emp.propia) throw new Error('los flujos propios no necesitan recibo');
  else if (emp.salud) pegas.push(`${emp.nombre} trata datos de salud: no se publica en este n8n`);
  if (tieneClave(JSON.stringify(w.nodes))) pegas.push('hay algo con forma de clave dentro de un nodo');
  pegas.push(...lecciones(w));
  if (emp) pegas.push(...await mezclas(w, emp, todas, { publicar: orden === 'completo' }));

  const nuevo = { id, nombre: w.name, tipo: orden, huella: h, creado: new Date().toISOString() };
  if (orden === 'prueba') {
    const n = op('ejecucion');
    if (!n) pegas.push('falta --ejecucion: al menos una prueba con datos fijados de esta versión');
    else { const x = await ejecucion(n, w, h, ['success']); if (x.mal) pegas.push(x.mal); }
    Object.assign(nuevo, { ejecucion: n, caduca: new Date(Date.now() + 864e5).toISOString() });
  } else {
    if (emp && !emp.fichas.includes(id)) pegas.push('falta su FICHA.md con el ID');
    if (w.settings?.availableInMCP) pegas.push('«Available in MCP» sigue activado: desactívalo');
    const gestor = w.settings?.errorWorkflow;
    if (!gestor && !(w.nodes ?? []).some((n) => /errorTrigger$/.test(n.type))) pegas.push('sin Error Workflow asignado');
    else if (gestor) { const g = (await todos()).find((x) => x.id === gestor); if (!g || !publicado(g)) pegas.push('su Error Workflow no está publicado: no avisaría'); }
    nuevo.casos = {}; nuevo.sin = {}; const fijados = new Set();
    for (const c of CASOS) {
      const n = op(c), motivo = op(`sin-${c}`);
      if (n) { const x = await ejecucion(n, w, h, c === 'error' ? ['success', 'error'] : ['success']); if (x.mal) pegas.push(`${c}: ${x.mal}`); else { nuevo.casos[c] = n; x.fijados.forEach((y) => fijados.add(y)); } }
      else if (motivo?.length >= 8 && c !== 'normal') nuevo.sin[c] = motivo;
      else pegas.push(`${c}: falta --${c}=<ejecución>${c === 'normal' ? '' : ` o --sin-${c}="motivo"`}`);
    }
    nuevo.fijados = [...fijados];
    const rev = leerJson(join(CACHE, 'revisiones', `${id}.json`));
    if (!rev) pegas.push('falta la revisión: lanza revisor-workflows');
    else if (rev.huella !== h) pegas.push('la revisión es de otra versión: repítela');
    else if (rev.veredicto !== 'APTO') pegas.push('el revisor dijo NO APTO');
    else nuevo.revision = rev.fecha;
  }
  if (pegas.length) { anotar('recibo-negado', 'recibo', pegas[0]); console.error(`Sin recibo para "${w.name}":\n${pegas.map((p) => `- ${p}`).join('\n')}`); process.exitCode = 1; return; }
  guardarJson(rutaRecibo(emp, id), nuevo); anotar('recibo-ok', 'recibo', orden);
  console.log(orden === 'prueba' ? `Permiso de prueba para "${w.name}" hasta ${nuevo.caduca.slice(0, 16)}. Despublícalo al terminar.` : `Recibo para "${w.name}" · versión ${h}${nuevo.fijados.length ? `\nNodos con datos fijados, no probados de verdad: ${nuevo.fijados.join(', ')}` : ''}${Object.keys(nuevo.sin).length ? `\nSin probar: ${Object.entries(nuevo.sin).map(([k, v]) => `${k} (${v})`).join(', ')}` : ''}`);
}
principal().catch((e) => { console.error(`[recibo] ${e.message}`); process.exitCode = 1; });
