// Hooks PostToolUse (n8n) y SubagentStop (revisor-workflows): apuntan lo que ha pasado de verdad. No bloquean nada.
// 1) fallos y aciertos para aprender · 2) pruebas con todo fijado, que luego se leen sin preguntar
// 3) «Available in MCP» abierto · 4) veredicto del revisor, atado a la versión que hay en ese momento
import { join } from 'node:path';
import { comoObjeto } from './describir-n8n.mjs';
import { CACHE, anotar, anotarPrueba, cargarEntorno, empresaDe, empresas, externos, guardarJson, huella, informeFinal, leerJson, recibo, rutaRecibo, verWorkflow } from './comun.mjs';

const ABIERTOS = join(CACHE, 'mcp-abiertos.json');

async function trasN8n(d) {
  const h = String(d.tool_name).split('__').pop(), e = d.tool_input ?? {};
  // La respuesta puede venir como objeto, texto o bloques: se busca sobre el texto, sin escapes
  const r = JSON.stringify(d.tool_response ?? d.error ?? '').replace(/\\+"/g, '"').replace(/\\n/g, ' ');
  const mal = d.hook_event_name === 'PostToolUseFailure' || /"success":\s*false/.test(r.slice(0, 400));
  const caso = [e.action ?? e.mode ?? e.method, ...comoObjeto(e.operations, []).map((o) => o.type)].filter(Boolean).slice(0, 3).join('+');
  if (mal) { anotar('fallo', h, `${caso}: ${r.match(/"code":\s*"([A-Z_]+)"/)?.[1] ?? r.match(/"error":\s*"([^"]{0,90})/)?.[1] ?? 'error'}`); return; }
  if (h === 'n8n_update_partial_workflow' && !e.validateOnly) {
    const ops = comoObjeto(e.operations, []);
    for (const o of ops) if (o.type === 'updateSettings' && 'availableInMCP' in (o.settings ?? {})) {
      const a = leerJson(ABIERTOS, {}); if (o.settings.availableInMCP) a[e.id] = new Date().toISOString().slice(0, 16); else delete a[e.id];
      guardarJson(ABIERTOS, a);
    }
    if (ops.some((o) => /^(de)?activateWorkflow$/.test(o.type))) {
      cargarEntorno();
      const emp = empresaDe(await verWorkflow(e.id), empresas()), rec = emp && recibo(emp, e.id);
      if (rec?.tipo === 'prueba') guardarJson(rutaRecibo(emp, e.id), { ...rec, aceptado: true, publicado: ops.some((o) => o.type === 'activateWorkflow') });
      anotar('ok', h, ops.some((o) => o.type === 'activateWorkflow') ? 'publicado' : 'despublicado');
    }
  }
  if (h === 'n8n_test_workflow' && e.method !== 'prepare') {
    const id = r.match(/"executionId":\s*"?(\w+)/)?.[1]; if (!id || id === 'null') return;
    cargarEntorno();
    const w = await verWorkflow(e.workflowId), fijo = e.method === 'pinned', pin = fijo ? comoObjeto(e.pinData, {}) : {};
    anotarPrueba(id, { huella: huella(w), fijados: Object.keys(pin), ficticia: fijo && !externos(w, pin).length });
    anotar(/"status":\s*"(error|crashed)"/.test(r) ? 'prueba-error' : 'ok', h, e.method ?? 'auto');
  }
}

// shortcut: se sella la versión que hay al terminar el revisor; si se editara mientras revisa, sellaría la nueva. No editar durante la revisión.
async function trasRevisor(d) {
  const v = [...String(d.last_assistant_message || informeFinal(d.agent_transcript_path ?? '')).matchAll(/VEREDICTO:\s*\**\s*(NO APTO|APTO)\b[^\n]*?ID:\s*[`*]*([\w-]{3,})/g)];
  if (!v.length) { anotar('fallo', 'revisor-workflows', 'terminó sin la línea VEREDICTO con ID'); return; }
  cargarEntorno();
  for (const [, veredicto, id] of v) {
    guardarJson(join(CACHE, 'revisiones', `${id}.json`), { id, veredicto, huella: huella(await verWorkflow(id)), fecha: new Date().toISOString() });
    anotar(veredicto === 'APTO' ? 'ok' : 'devuelto', 'revisor-workflows', veredicto);
  }
}

let crudo = '';
for await (const t of process.stdin) crudo += t;
try {
  const d = JSON.parse(crudo);
  await (d.hook_event_name === 'SubagentStop' ? trasRevisor(d) : trasN8n(d));
} catch (err) { anotar('fallo', 'anotar-n8n', err?.message); }
