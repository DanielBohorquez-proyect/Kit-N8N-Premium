// Vista previa con datos ficticios: node comun/motor-emails/ver.mjs [SYSTEM-AI | CLIENTES/<CLIENTE>]
// Genera <empresa>/emails/ejemplos/*.html y vigilante-codigo-n8n.js. El informe de muestra es el del Vigilante.
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.join(import.meta.dirname, '..', '..'), empresa = process.argv[2] ?? 'SYSTEM-AI';
const dir = path.resolve(raiz, empresa, 'emails');
if (!dir.startsWith(path.resolve(raiz) + path.sep) || !fs.existsSync(path.join(dir, 'marca.json'))) { console.error(`No existe la marca en ${empresa}/emails/marca.json`); process.exit(1); }
const M = JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, 'marca.json'), 'utf8')));
const leer = (...f) => fs.readFileSync(path.join(...f), 'utf8').replace(/\r\n/g, '\n');
// Si la empresa tiene su propio diseño (emails/email-base.js), se usa ese en lugar del común
const propio = fs.existsSync(path.join(dir, 'email-base.js'));
console.log(propio ? `Diseño propio de ${empresa}` : 'Estructura común');
const codigo = `const MARCA = ${M};\n${leer(propio ? dir : import.meta.dirname, 'email-base.js')}\n${leer(raiz, 'SYSTEM-AI', 'emails', 'informe-vigilante.js')}`;
const falso = (ms) => ({ setZone() { return this; }, setLocale() { return this; }, toFormat: () => new Date(ms).toLocaleString('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }) });
const DateTime = { now: () => falso(Date.now()), fromMillis: falso };
const iso = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
const prog = [{ type: 'n8n-nodes-base.scheduleTrigger' }];
const bien = [{ id: 'A', name: 'Boletín Ficticio', nodes: prog, settings: { errorWorkflow: 'G' } }];
const ok = [{ id: '1', workflowId: 'A', status: 'success', mode: 'trigger', startedAt: iso(1) }];
const casos = {
  bien: { w: [...bien, { id: 'G', name: 'Gestor Ficticio', nodes: [{ type: 'n8n-nodes-base.errorTrigger' }] }], e: ok, f: [], n: { stable: '2.30.9' }, esperado: 0 },
  avisos: {
    w: [...bien, { id: 'B', name: 'Parado <script>alert(1)</script>', nodes: prog, settings: {} }, { id: 'C', name: 'Webhook de Pedidos', nodes: [], settings: { errorWorkflow: 'G' } }],
    e: [...ok, { id: '9', workflowId: 'B', status: 'error', mode: 'manual', startedAt: iso(1) }],
    f: [2, 2, 3].map((id, i) => ({ id, workflowId: 'C', status: 'error', mode: 'webhook', startedAt: iso(i === 2 ? 20 : 1) })), n: { stable: '2.30.9' }, esperado: 3,
  },
  vacio: { w: [], e: [], f: [], n: { error: 'x' }, esperado: 1 },
  parcial: { w: bien, e: Array.from({ length: 250 }, (_, i) => ({ ...ok[0], id: `p${i}` })), f: [], n: { stable: '2.30.9' }, esperado: 1 },
};
const salida = path.join(dir, 'ejemplos');
fs.mkdirSync(salida, { recursive: true });
fs.writeFileSync(path.join(salida, 'vigilante-codigo-n8n.js'), codigo);
let mal = 0;
for (const [k, c] of Object.entries(casos)) {
  const datos = { 'n8n - Obtener Workflows Activos': c.w, 'n8n - Obtener Ejecuciones Recientes': c.e, 'n8n - Obtener Fallos Recientes': c.f };
  const r = new Function('$', '$input', '$workflow', 'DateTime', codigo)((n) => ({ all: () => datos[n].map((json) => ({ json })) }), { first: () => ({ json: c.n }) }, { name: 'Vigilante' }, DateTime)[0].json;
  fs.writeFileSync(path.join(salida, `vigilante-${k}.html`), r.html);
  const bienHecho = r.problemas === c.esperado && !r.html.includes('<script') && !r.html.includes('undefined');
  if (!bienHecho) mal++;
  console.log(bienHecho ? 'ok' : 'FALLO', k, '|', r.problemas, '|', r.asunto, '|', r.html.length, 'bytes');
}
process.exit(mal ? 1 : 0);
