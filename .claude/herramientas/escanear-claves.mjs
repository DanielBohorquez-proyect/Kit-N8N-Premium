// Busca claves literales en las copias locales que n8n-mcp guarda al editar (una por workflow, anterior al último cambio).
// Nunca imprime el valor completo. No cubre workflows que n8n-mcp no haya intentado editar.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs'; import path from 'node:path';
const base = path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx');
const ult = new Map();
for (const d of fs.readdirSync(base)) {
  const f = path.join(base, d, 'node_modules/n8n-mcp/data/nodes.db');
  if (!fs.existsSync(f)) continue;
  try { for (const r of new DatabaseSync(f, { readOnly: true }).prepare('select * from workflow_versions').all()) {
    const a = ult.get(r.workflow_id); if (!a || r.id > a.id) ult.set(r.workflow_id, r); } } catch { }
}
const CAB = /^(authorization|x-api-key|xi-api-key|api-?key|apikey|x-goog-api-key|token|key|access_token)$/i;
const PAT = [/\bsk[-_][A-Za-z0-9_-]{16,}/, /AIza[\w-]{30,}/, /eyJ[\w-]{15,}\.[\w-]{15,}/, /Bearer\s+(?!\{\{)[\w.-]{20,}/, /(api_?key|token|secret|password)["']?\s*[:=]\s*["'`](?!\{\{|=\{\{)[\w:.-]{12,}/i, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{20,}/, /\bKey [0-9a-f-]{30,}/];
for (const [id, r] of ult) {
  let w; try { w = JSON.parse(r.workflow_snapshot ?? r.snapshot); } catch { continue; }
  const h = [];
  for (const n of w.nodes ?? []) (function rec(v, p) {
    if (typeof v === 'string') { if (v.includes("CLAVE_RETIRADA")) return; const m = PAT.map((x) => v.match(x)).find(Boolean); if (m) h.push(`${n.name} > ${p}: ${m[0].slice(0, 4)}***`); }
    else if (v && typeof v === 'object') {
      if (typeof v.name === 'string' && CAB.test(v.name) && typeof v.value === 'string' && v.value && !v.value.includes('{{')) h.push(`${n.name} > ${p}[${v.name}]: ${v.value.slice(0, 4)}***`);
      for (const k of Object.keys(v)) rec(v[k], p + '.' + k);
    }
  })(n.parameters, 'parameters');
  console.log(`[copia ${r.id} ${r.created_at}] ${id} | ${w.name} | nodos ${(w.nodes ?? []).length} | ${h.length ? '' : 'limpio'}`); [...new Set(h)].forEach((x) => console.log('    ' + x));
}
