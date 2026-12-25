// Compara una copia previa con la última sin imprimir valores largos. Uso: node --no-warnings .claude/herramientas/comparar-versiones.mjs '{"ID_WORKFLOW":ID_COPIA}'
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
const base = path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx');
const antes = JSON.parse(process.argv[2]); // { workflowId: idCopiaPrevia }
const filas = [];
for (const d of fs.readdirSync(base)) {
  const f = path.join(base, d, 'node_modules/n8n-mcp/data/nodes.db');
  if (!fs.existsSync(f)) continue;
  try { filas.push(...new DatabaseSync(f, { readOnly: true }).prepare('select * from workflow_versions').all()); } catch { /* otra versión */ }
}
const w = (r) => JSON.parse(r.workflow_snapshot ?? r.snapshot);
const orden = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, orden(v[k])])) : Array.isArray(v) ? v.map(orden) : v);
const s = (v) => JSON.stringify(orden(v));
for (const [id, previa] of Object.entries(antes)) {
  const a = filas.find((r) => r.id === previa && r.workflow_id === id);
  const b = filas.filter((r) => r.workflow_id === id).sort((x, y) => y.id - x.id)[0];
  if (!a || !b) { console.log(id, 'sin copias'); continue; }
  const A = w(a), B = w(b);
  console.log(`\n${A.name}: copia ${a.id} -> ${b.id}`);
  for (const n of B.nodes) {
    const o = A.nodes.find((x) => x.name === n.name);
    if (!o) { console.log('  + nodo', n.name, n.type); continue; }
    for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) {
      if (s(o[k]) === s(n[k])) continue;
      if (k === 'parameters') for (const p of new Set([...Object.keys(o.parameters ?? {}), ...Object.keys(n.parameters ?? {})])) { if (s(o.parameters[p]) !== s(n.parameters[p])) console.log(`  ~ ${n.name}.parameters.${p}: ${String(s(o.parameters[p])).length} -> ${String(s(n.parameters[p])).length} caracteres`); }
      else console.log(`  ~ ${n.name}.${k}: ${String(s(o[k])).slice(0, 80)} -> ${String(s(n[k])).slice(0, 80)}`);
    }
  }
  for (const o of A.nodes) if (!B.nodes.some((n) => n.name === o.name)) console.log('  - nodo', o.name, o.type);
  for (const k of new Set([...Object.keys(A.connections), ...Object.keys(B.connections)])) if (s(A.connections[k]) !== s(B.connections[k])) console.log('  ~ conexiones de', k, String(s(A.connections[k])).slice(0, 110), '->', String(s(B.connections[k])).slice(0, 110));
}
