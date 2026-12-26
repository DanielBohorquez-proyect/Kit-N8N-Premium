// Ve bloquear cada barrera, y por el motivo esperado, contra un n8n simulado. No usa el .env real ni datos de nadie.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REAL = resolve(import.meta.dirname, '..', '..');
const CAJA = mkdtempSync(join(tmpdir(), 'barreras-')), P = join(CAJA, 'proyecto');
for (const d of ['hooks', 'herramientas', 'git-hooks']) cpSync(join(REAL, '.claude', d), join(P, '.claude', d), { recursive: true });
const pon = (f, t) => { mkdirSync(join(P, f, '..'), { recursive: true }); writeFileSync(join(P, f), typeof t === 'string' ? t : JSON.stringify(t)); };

// --- Dos clientes, uno de salud, y la empresa propia
pon('SYSTEM-AI/guardia.json', { nombres: ['Propio'], compartidos: { flujos: ['GESTOR'] } });
pon('CLIENTES/UNO/guardia.json', { nombres: ['uno-'], credenciales: ['UNO '], credencialesPrueba: ['c-qa'], tablas: ['uno_'] });
pon('CLIENTES/DOS/guardia.json', { nombres: ['dos-'], credenciales: ['DOS '], tablas: ['dos_'] });
pon('CLIENTES/SALUD/guardia.json', { salud: true, nombres: ['salud-'], credencialesPrueba: ['c-qa'] });
for (const id of ['uno-bueno', 'uno-activo', 'uno-mezcla', 'uno-sinprobar']) pon(`CLIENTES/UNO/workflows/${id}/FICHA.md`, `- **ID:** ${id} · **Estado:** inactivo`);
pon('SYSTEM-AI/workflows/robado/FICHA.md', '- **ID:** uno-robado');
const cred = (id) => ({ credentials: { x: { id, name: 'da igual lo que diga aquí' } } });
const nodo = (name, type = 'n8n-nodes-base.set', extra = {}) => ({ id: name, name, type, typeVersion: 1, position: [0, 0], parameters: {}, ...extra });
const flujo = (id, name, nodes, extra = {}) => ({ id, name, active: false, versionId: `v-${id}`, activeVersionId: null, nodes, connections: {}, settings: { errorWorkflow: 'GESTOR' }, ...extra });
const vivo = (id) => ({ active: true, activeVersionId: `v-${id}` });
const base = [nodo('Entrada', 'n8n-nodes-base.webhook'), nodo('Enviar', 'n8n-nodes-base.gmail', { parameters: { sendTo: 'persona@ejemplo.com' }, ...cred('c-uno') })];
const F = Object.fromEntries([
  flujo('GESTOR', 'Propio - Gestor', [nodo('E', 'n8n-nodes-base.errorTrigger')], vivo('GESTOR')),
  flujo('PROPIO', 'Propio - Inactivo', [nodo('A')]),
  flujo('NADIE', 'Sin dueño', [nodo('A')]),
  flujo('uno-bueno', 'uno-bueno', base),
  flujo('uno-prueba', 'uno-prueba', base),
  flujo('uno-sinprobar', 'uno-sinprobar', base),
  flujo('uno-activo', 'uno-activo', [nodo('A')], vivo('uno-activo')),
  flujo('uno-mezcla', 'uno-mezcla', [nodo('Hoja', 'n8n-nodes-base.googleSheets', cred('c-dos'))]),
  flujo('uno-llama', 'uno-llama', [nodo('L', 'n8n-nodes-base.executeWorkflow', { parameters: { workflowId: { value: 'dos-sub' } } })]),
  flujo('uno-tabla', 'uno-tabla', [nodo('T', 'n8n-nodes-base.dataTable', { parameters: { dataTableId: { mode: 'list', value: 't-dos' } } })]),
  flujo('uno-leccion', 'uno-leccion', [nodo('Citas', 'n8n-nodes-base.googleCalendar', { parameters: { calendar: { mode: 'id', value: 'primary' }, options: { timeMin: 'x' } } }), nodo('Ramas', 'n8n-nodes-base.switch')]),
  flujo('dos-sub', 'dos-sub', [nodo('A')]),
  flujo('uno-robado', 'uno-robado', [nodo('A')]),
  flujo('salud-a', 'salud-a', [nodo('Cada día', 'n8n-nodes-base.scheduleTrigger'), nodo('Citas', 'n8n-nodes-base.googleCalendar', cred('c-qa'))]),
  flujo('salud-real', 'salud-real', [nodo('Citas', 'n8n-nodes-base.googleCalendar', cred('c-otra'))]),
].map((w) => [w.id, w]));
const eje = (id, w, status = 'success', extra = {}) => ({ id, workflowId: w.id, status, workflowVersionId: w.versionId, ...extra });
const E = {
  101: eje('101', F['uno-bueno']), 102: eje('102', F['uno-bueno'], 'error'), 103: eje('103', F['uno-bueno'], 'success', { workflowVersionId: 'v-vieja' }),
  104: eje('104', F['uno-prueba']), 105: eje('105', F['uno-mezcla']), 200: eje('200', F['salud-a']),
};
const srv = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname.replace('/api/v1/', ''), [tipo, id] = p.split('/');
  const de = { workflows: F, executions: E }[tipo];
  if (id) { if (!de?.[id]) { r.statusCode = 404; return r.end('{}'); } return r.end(JSON.stringify(de[id])); }
  const l = { workflows: Object.values(F), credentials: [['c-uno', 'UNO Gmail'], ['c-dos', 'DOS Sheets'], ['c-qa', 'Pruebas Google'], ['c-otra', 'Suelta']].map(([i, n]) => ({ id: i, name: n })), 'data-tables': [{ id: 't-uno', name: 'uno_leads' }, { id: 't-dos', name: 'dos_leads' }] }[tipo];
  r.end(JSON.stringify({ data: l ?? [], nextCursor: null }));
}).listen(0);
const env = { ...process.env, CLAUDE_PROJECT_DIR: P, N8N_API_URL: `http://127.0.0.1:${srv.address().port}`, N8N_API_KEY: 'ficticia' };

const TMP = join(CAJA, 'tmp'); mkdirSync(TMP); Object.assign(env, { TEMP: TMP, TMP, TMPDIR: TMP }); // la caja está en la carpeta temporal: sin esto, todo sería «temporal»

let libres = 8; const cola = []; let mal = 0;
const correr = async (args, entrada = '', e2 = env, cwd = P) => {
  if (libres > 0) libres--; else await new Promise((ok) => cola.push(ok));
  const r = await new Promise((ok) => { const c = spawn(args[0], args.slice(1), { env: e2, cwd }); let o = '', e = ''; c.stdout.on('data', (d) => o += d); c.stderr.on('data', (d) => e += d); c.on('close', (cod) => ok({ o, e, cod })); c.stdin.end(entrada); });
  const s = cola.shift(); if (s) s(); else libres++;
  return r;
};
const di = (bien, n, d) => { if (!bien) mal++; console.log(bien ? 'ok' : 'FALLO', n, '->', String(d).replace(/\s+/g, ' ').slice(0, 190)); };
const hook = async (f, tool, input) => { const r = await correr([process.execPath, join(P, '.claude/hooks', f)], JSON.stringify({ tool_name: tool, tool_input: input, cwd: P })); const h = r.o ? JSON.parse(r.o).hookSpecificOutput : {}; return { d: h.permissionDecision ?? 'nada', m: h.permissionDecisionReason ?? r.e }; };
const n8n = async (n, h, input, d, motivo = '') => { const r = await hook('guardia-n8n.mjs', `mcp__n8n-mcp__${h}`, input); di(r.d === d && r.m.includes(motivo), n, `${r.d}: ${r.m}`); };
const arch = async (n, tool, input, d, motivo = '') => { const r = await hook('guardia-archivos.mjs', tool, input); di(r.d === d && r.m.includes(motivo), n, `${r.d}: ${r.m}`); };
const recibo = async (n, args, cod, texto) => { const r = await correr([process.execPath, join(P, '.claude/herramientas/recibo.mjs'), ...args]); di(r.cod === cod && (r.o + r.e).includes(texto), n, r.o + r.e); };
const U = 'n8n_update_partial_workflow', op = (id, ...operations) => ({ id, operations }), PUB = { type: 'activateWorkflow' }, CAMBIO = { type: 'updateNode', nodeName: 'A', updates: { 'parameters.v': 1 } };

console.log('--- separación entre clientes');
await Promise.all([
  n8n('crear con credencial de otro', 'n8n_create_workflow', { name: 'uno-nuevo', nodes: [nodo('H', 'x.y', cred('c-dos'))] }, 'deny', 'es de DOS'),
  n8n('crear con la suya', 'n8n_create_workflow', { name: 'uno-nuevo', nodes: [nodo('H', 'x.y', cred('c-uno'))] }, 'allow'),
  n8n('crear con cuenta de prueba declarada', 'n8n_create_workflow', { name: 'uno-nuevo', nodes: [nodo('H', 'x.y', cred('c-qa'))] }, 'allow'),
  n8n('crear con una suelta', 'n8n_create_workflow', { name: 'uno-nuevo', nodes: [nodo('H', 'x.y', cred('c-otra'))] }, 'deny', 'no es de UNO'),
  n8n('flujo sin dueño con credencial de cliente', 'n8n_create_workflow', { name: 'Cosa', nodes: [nodo('H', 'x.y', cred('c-uno'))] }, 'deny', 'es de UNO'),
  n8n('flujo propio con credencial de cliente', U, op('PROPIO', { type: 'updateNode', nodeName: 'A', updates: { credentials: { x: { id: 'c-uno', name: 'mía' } } } }), 'deny', 'es de UNO'),
  n8n('editar: credencial de otro con ruta de puntos', U, op('uno-bueno', { type: 'updateNode', nodeName: 'Enviar', updates: { 'credentials.x': { id: 'c-dos' } } }), 'deny', 'es de DOS'),
  n8n('añadir nodo con credencial de otro', U, op('uno-bueno', { type: 'addNode', node: nodo('N', 'x.y', cred('c-dos')) }), 'deny', 'es de DOS'),
  n8n('subflujo de otro', U, op('uno-bueno', { type: 'addNode', node: F['uno-llama'].nodes[0] }), 'deny', 'es de DOS'),
  n8n('tabla de otro', U, op('uno-bueno', { type: 'addNode', node: F['uno-tabla'].nodes[0] }), 'deny', 'es de DOS'),
  n8n('Error Workflow común', U, op('uno-bueno', { type: 'updateSettings', settings: { errorWorkflow: 'GESTOR' } }), 'allow'),
  n8n('Error Workflow de otro', U, op('uno-bueno', { type: 'updateSettings', settings: { errorWorkflow: 'dos-sub' } }), 'deny', 'es de DOS'),
  n8n('sacarlo del cliente con el nombre', U, op('uno-bueno', { type: 'updateName', name: 'Propio - x' }), 'deny', 'lo sacaría'),
  n8n('edición normal de cliente', U, op('uno-bueno', { type: 'updateNode', nodeName: 'Enviar', updates: { 'parameters.v': 1 } }), 'allow'),
]);

console.log('--- publicar sin recibo');
await Promise.all([
  n8n('cliente sin recibo', U, op('uno-sinprobar', PUB), 'deny', 'Falta el recibo'),
  n8n('propio: sin cambios', U, op('PROPIO', PUB), 'allow'),
  n8n('propio: borrar 3 nodos y publicar sigue preguntando', U, op('PROPIO', ...Array(3).fill({ type: 'removeNode', nodeName: 'A' }), PUB), 'ask', '3 o más nodos'),
  n8n('ficha ajena no lo saca del cliente', U, op('uno-robado', PUB), 'deny', 'Falta el recibo'),
  n8n('sin dueño: pregunta', U, op('NADIE', PUB), 'ask', 'No sé de qué empresa'),
  n8n('salud: nunca aquí', U, op('salud-a', PUB), 'deny', 'datos de salud'),
  n8n('mezclado', U, op('uno-mezcla', PUB), 'deny', 'es de DOS'),
  n8n('editar uno publicado', U, op('uno-activo', CAMBIO), 'deny', 'lo volvería a publicar'),
  n8n('reemplazar uno publicado', 'n8n_update_full_workflow', { id: 'uno-activo', nodes: [nodo('B')], connections: {} }, 'deny', 'lo volvería a publicar'),
  n8n('arreglo automático en uno publicado', 'n8n_autofix_workflow', { id: 'uno-activo', applyFixes: true, fixTypes: ['expression-format'] }, 'deny', 'lo volvería a publicar'),
  n8n('despublicar sí se puede', U, op('uno-activo', { type: 'deactivateWorkflow' }), 'allow'),
  n8n('mover un nodo de sitio sí se puede', U, op('uno-activo', { type: 'updateNode', nodeName: 'A', updates: { position: [1, 1] } }), 'allow'),
]);

console.log('--- recibo');
const FIRMA = (await correr([process.execPath, '--input-type=module', '-e', `import {huella} from ${JSON.stringify('file:///' + join(P, '.claude/hooks/comun.mjs').replaceAll('\\', '/'))}; const f=${JSON.stringify(F['uno-bueno'])}; console.log(huella(f)+' '+huella({...f, nodes:f.nodes.map(n=>({...n,position:[9,9],id:'z'})), settings:{...f.settings, availableInMCP:true}})+' '+huella({...f, nodes:[...f.nodes].reverse().map(n=>({...n,parameters:{...n.parameters,z:1}}))}))`])).o.trim().split(' ');
di(FIRMA[0] === FIRMA[1] && FIRMA[0] !== FIRMA[2], 'huella: ignora posición y MCP, nota un parámetro', FIRMA.join(' '));
await Promise.all([
  recibo('sin pruebas ni revisión', ['completo', 'uno-bueno'], 1, 'falta la revisión'),
  recibo('ejecución de otra versión', ['completo', 'uno-bueno', '--normal=103'], 1, 'versión anterior'),
  recibo('ejecución de otro flujo', ['completo', 'uno-bueno', '--normal=104'], 1, 'es de otro flujo'),
  recibo('ejecución inventada', ['completo', 'uno-bueno', '--normal=999'], 1, 'no se puede leer'),
  recibo('prueba normal que falló', ['completo', 'uno-bueno', '--normal=102'], 1, 'acabó en "error"'),
  recibo('mezcla', ['completo', 'uno-mezcla', '--normal=105'], 1, 'es de DOS'),
  ...['se ignoran', 'no vale', 'Switch sin salida'].map((t) => recibo(`lección: ${t}`, ['completo', 'uno-leccion'], 1, t)),
  recibo('salud', ['prueba', 'salud-a', '--ejecucion=200'], 1, 'no se publica en este n8n'),
]);
// El revisor cierra: el hook lee su transcripción y sella el veredicto
const cierre = async (texto) => { pon('agente.jsonl', JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'SubagentHandback', input: { report: texto } }] } }) + '\n{"type":"user","message":{"content":"ok"}}\n'); await correr([process.execPath, join(P, '.claude/hooks/anotar-n8n.mjs')], JSON.stringify({ hook_event_name: 'SubagentStop', agent_type: 'revisor-workflows', agent_transcript_path: join(P, 'agente.jsonl') })); };
const COMPLETO = ['completo', 'uno-bueno', '--normal=101', '--vacio=101', '--error=102', '--sin-duplicado=no guarda nada, no aplica'];
// Mover un nodo es otra versión para n8n, pero hace lo mismo: vale lo apuntado al probar
await correr([process.execPath, join(P, '.claude/hooks/anotar-n8n.mjs')], JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'mcp__n8n-mcp__n8n_test_workflow', tool_input: { workflowId: 'uno-bueno', method: 'pinned', pinData: { Entrada: [], Enviar: [] } }, tool_response: '{"success":true,"executionId":"101"}' }));
F['uno-bueno'].versionId = 'v-movido'; E[102].workflowVersionId = 'v-movido';
await cierre('VEREDICTO: NO APTO · ID: uno-bueno'); await recibo('revisor dice NO APTO', COMPLETO, 1, 'NO APTO');
await cierre('Informe…\n**VEREDICTO: APTO** · ID: `uno-bueno`'); await recibo('con todo en regla', COMPLETO, 0, 'Recibo para "uno-bueno"');
await n8n('publicar con recibo: pregunta', U, op('uno-bueno', PUB), 'ask', 'SIN probar: duplicado. Nodos con datos fijados, no probados de verdad: 2');
await n8n('publicar y cambiar en el mismo lote', U, op('uno-bueno', CAMBIO, PUB), 'deny', 'llamada aparte');
await n8n('aplicar esa versión sobre el publicado', 'n8n_update_full_workflow', { id: 'uno-activo', nodes: F['uno-bueno'].nodes, connections: {}, settings: F['uno-bueno'].settings }, 'ask', 'ACTIVO');
const antes = F['uno-bueno'].nodes; F['uno-bueno'].nodes = [...antes, nodo('Colado')];
await n8n('cambia después: el recibo caduca', U, op('uno-bueno', PUB), 'deny', 'ha caducado'); F['uno-bueno'].nodes = antes;

console.log('--- publicación de prueba');
const tras = (tool, input, tool_response) => correr([process.execPath, join(P, '.claude/hooks/anotar-n8n.mjs')], JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: `mcp__n8n-mcp__${tool}`, tool_input: input, tool_response }));
await recibo('permiso de prueba', ['prueba', 'uno-prueba', '--ejecucion=104'], 0, 'Permiso de prueba');
await n8n('primera vez: pregunta', U, op('uno-prueba', PUB), 'ask', 'PUBLICACIÓN DE PRUEBA');
await tras(U, op('uno-prueba', PUB), [{ type: 'text', text: '{"success":true}' }]);
Object.assign(F['uno-prueba'], vivo('uno-prueba'));
await n8n('ya aceptada: no repite ventana', U, op('uno-prueba', PUB), 'allow');
await n8n('iterar mientras está en pruebas', U, op('uno-prueba', { ...CAMBIO, nodeName: 'Enviar' }), 'allow');
const est = async (n, texto) => { const r = await correr([process.execPath, join(P, '.claude/hooks/estado.mjs')]); di(r.o.includes(texto), n, r.o); };
await est('el estado lo recuerda', 'publicado EN PRUEBAS');
const fr = join(P, 'CLIENTES/UNO/recibos/uno-prueba.json'); writeFileSync(fr, JSON.stringify({ ...JSON.parse(readFileSync(fr, 'utf8')), caduca: '2020-01-01T00:00:00Z' }));
await n8n('caducada', U, op('uno-prueba', PUB), 'deny', 'ha caducado'); await est('el estado avisa de la caducada', 'CADUCADO');

console.log('--- datos de salud y lectura de pruebas');
const T = 'n8n_test_workflow', X = 'n8n_executions';
await Promise.all([
  n8n('todo fijado', T, { workflowId: 'salud-a', method: 'pinned', pinData: { 'Cada día': [], Citas: [] } }, 'allow'),
  n8n('cuenta de prueba: pregunta', T, { workflowId: 'salud-a', method: 'direct' }, 'ask', 'ningún paciente real'),
  n8n('cuenta no declarada', T, { workflowId: 'salud-real', method: 'direct' }, 'deny', 'datos de salud'),
  n8n('producción', T, { workflowId: 'salud-a', method: 'direct', executionMode: 'production' }, 'deny', 'sin ejecuciones de producción'),
  n8n('leer ejecución de salud', X, { action: 'get', id: '200', mode: 'filtered' }, 'ask', 'pacientes'),
  n8n('leer ejecución de salud sin decir modo', X, { action: 'get', id: '200' }, 'ask', 'pacientes'),
  n8n('solo la estructura', X, { action: 'get', id: '200', mode: 'preview' }, 'allow'),
  n8n('leer entera una no ficticia', X, { action: 'get', id: '105', mode: 'filtered', itemsLimit: -1 }, 'ask', 'datos completos'),
]);
const pin = { workflowId: 'salud-a', method: 'pinned', pinData: { 'Cada día': [], Citas: [] } };
await tras(T, pin, { content: [{ type: 'text', text: '{"success":true,"executionId":"200","data":{"status":"success"}}' }] });
await n8n('prueba ficticia: se lee sin ventana', X, { action: 'get', id: '200', mode: 'filtered', itemsLimit: -1 }, 'allow');
await tras(T, { ...pin, pinData: { Citas: [] } }, { content: [{ type: 'text', text: '{"success":true,"executionId":"101"}' }] });
await n8n('con algo sin fijar sigue preguntando', X, { action: 'get', id: '101', mode: 'full' }, 'ask');

console.log('--- archivos y terminal');
const w = (f) => ({ file_path: join(P, f), content: 'x' }), sh = (command) => ({ command });
await Promise.all([
  arch('editar la guardia', 'Edit', { file_path: join(P, '.claude/hooks/guardia-n8n.mjs'), new_string: 'x' }, 'ask', 'propias barreras'),
  arch('editar ajustes', 'Write', w('.claude/settings.json'), 'ask', 'propias barreras'),
  arch('ajustes locales', 'Write', w('.claude/settings.local.json'), 'ask'),
  arch('guardia.json de cliente', 'Write', w('CLIENTES/UNO/guardia.json'), 'ask'),
  arch('falsificar recibo', 'Write', w('CLIENTES/UNO/recibos/a.json'), 'deny', 'recibos'),
  arch('falsificar revisión', 'Write', w('.claude/cache/revisiones/a.json'), 'deny', 'recibos'),
  arch('clave en un archivo', 'Write', { file_path: join(P, 'CLIENTES/UNO/nota.md'), content: 'sk-' + 'a1'.repeat(15) }, 'deny', 'parece una clave'),
  arch('programa que llama a n8n', 'Write', { file_path: join(TMP, 'x.mjs'), content: 'process.loadEnvFile()' }, 'ask', 'sin pasar por la guardia'),
  arch('ficha normal', 'Write', w('CLIENTES/UNO/workflows/a/FICHA.md'), 'nada'),
  arch('skill normal', 'Edit', { file_path: join(P, '.claude/skills/a/SKILL.md'), new_string: 'x' }, 'nada'),
  arch('terminal: sobrescribir hook', 'Bash', sh('echo x > .claude/hooks/guardia-n8n.mjs'), 'ask', 'propias barreras'),
  arch('terminal: sed en hook tras cd', 'Bash', sh("cd .claude && sed -i 's/a/b/' hooks/comun.mjs"), 'ask'),
  arch('terminal: node -e que escribe', 'Bash', sh(`node -e "require('fs').writeFileSync('.claude/settings.json','{}')"`), 'ask'),
  arch('PowerShell: escribir ajustes', 'PowerShell', sh("Set-Content -Path '.claude\\settings.json' -Value '{}'"), 'ask'),
  arch('terminal: recibo falso', 'Bash', sh('cp /tmp/r.json CLIENTES/UNO/recibos/uno-bueno.json'), 'deny', 'recibos'),
  arch('terminal: API de n8n', 'Bash', sh('curl -H "X-N8N-API-KEY: $K" https://n8n.ejemplo.test/api/v1/workflows'), 'deny', 'sin la guardia'),
  arch('terminal: node con las claves', 'Bash', sh('node -e "process.loadEnvFile(); fetch(process.env.N8N_API_URL)"'), 'deny', 'sin la guardia'),
  arch('terminal: reutilizar las funciones de la guardia', 'Bash', sh(`node -e "import('./.claude/hooks/comun.mjs').then((c) => { c.cargarEntorno(); c.api('/x'); })"`), 'deny', 'sin la guardia'),
  arch('terminal: otro n8n-mcp', 'Bash', sh('npx -y n8n-mcp@2.105.0'), 'deny'),
  arch('commit sin revisión', 'Bash', sh('git commit --no-verify -m "x"'), 'deny', 'revisión de claves'),
  arch('commit -n', 'Bash', sh('git commit -n -m "x"'), 'deny'),
  arch('desviar hooks de Git', 'Bash', sh('git -c core.hooksPath=/dev/null commit -m x'), 'deny'),
  arch('conectar los hooks de Git', 'Bash', sh('git config core.hooksPath .claude/git-hooks'), 'nada'),
  arch('borrar un cliente', 'Bash', sh('rm -rf CLIENTES/UNO'), 'ask', 'Borra'),
  arch('descartar cambios', 'Bash', sh('git reset --hard'), 'ask'),
  arch('commit normal que habla de hooks', 'Bash', sh('git add -A && git commit -m "Cambia N8N_API_KEY > .claude/hooks y rm CLIENTES"'), 'nada'),
  arch('leer un hook', 'Bash', sh('cat .claude/hooks/comun.mjs 2>/dev/null | head -5'), 'nada'),
  arch('buscar el nombre de una variable', 'Bash', sh('grep -rn N8N_API_KEY .claude/hooks'), 'nada'),
  arch('sacar recibo', 'Bash', sh('node .claude/herramientas/recibo.mjs completo abc --normal=1'), 'nada'),
  arch('escribir en la carpeta temporal', 'Bash', sh('echo x > /tmp/x.txt && rm /tmp/x.txt'), 'nada'),
]);
console.log('--- solo cuenta donde empieza una orden');
const nada = (n, c, h = 'Bash') => arch('libre: ' + n, h, sh(c), 'nada'), pide = (n, c, motivo = '', h = 'Bash') => arch(n, h, sh(c), 'ask', motivo), frena = (n, c, motivo = '', h = 'Bash') => arch(n, h, sh(c), 'deny', motivo);
await Promise.all([
  nada('«del» en una etiqueta', 'git diff --stat antes-del-arnes HEAD; echo "copia del texto CLIENTES/UNO"'),
  nada('«del» suelto en un texto', 'echo antes del cambio en .claude/hooks'), nada('«copy» en un texto', 'grep -n "copy del texto" .claude/settings.json'),
  nada('resumen de una barrera a un temporal', 'grep -c x .claude/hooks/comun.mjs > /tmp/n.txt'), nada('copiar una barrera a un temporal', 'cp .claude/hooks/comun.mjs /tmp/'),
  nada('texto guardado que habla de órdenes', "cat >> nota.md <<'R'\nrm CLIENTES\ngit commit --no-verify\ngit config core.hooksPath x\nR"),
  nada('texto de PowerShell que habla de órdenes', "@'\nrm CLIENTES\ngit reset --hard\n'@ | Set-Content nota.md", 'PowerShell'),
  nada('commit con -am que habla de órdenes', 'git commit -am "nunca --no-verify; rm CLIENTES"'),
  pide('rm tras &&', 'true && rm -r CLIENTES/UNO', 'Borra'), pide('rm negado', '! rm CLIENTES/a', 'Borra'), pide('sed --in-place', 'sed --in-place s/a/b/ .claude/settings.json', 'propias barreras'), pide('del con ruta de Windows', 'del CLIENTES\\UNO\\a.md', 'Borra', 'PowerShell'), pide('xargs rm', 'ls | xargs -n 1 rm -f', 'Borra'),
  pide('find -exec rm', 'find CLIENTES -name x -exec rm {} +', 'Borra'), pide('bash -c', 'bash -c "rm CLIENTES/UNO/a.md"', 'Borra'), pide('cmd /c del', 'cmd /c del CLIENTES\\UNO\\a.md', 'Borra', 'PowerShell'),
  pide('bucle', 'for f in a b; do rm CLIENTES/$f; done', 'Borra'), pide('ForEach-Object', 'gci CLIENTES | % { Remove-Item $_ }', 'Borra', 'PowerShell'), pide('git rm', 'git rm -r CLIENTES/UNO', 'Borra'),
  pide('borrar en la raíz', 'rm CLAUDE.md', 'Borra'), pide('dentro del mensaje, pero se ejecuta', 'git commit -m "$(rm -r CLIENTES)"', 'Borra'),
  pide('barrera entre varias rutas', "Set-Content -Path a.md,.claude\\settings.json -Value 'x'", 'propias barreras', 'PowerShell'), pide('barrera con -Path:', "Set-Content -Path:.claude\\settings.json 'x'", 'propias barreras', 'PowerShell'),
  pide('barrera con una variable', 'echo x > "$PWD_X/.claude/hooks/a.mjs"', 'propias barreras'), pide('barrera entre paréntesis', '(cd .claude && rm settings.json)', 'propias barreras'),
  pide('copiar un archivo suelto encima de los ajustes', 'cp /tmp/settings.json .claude/', 'propias barreras'), pide('Copy-Item sobre un hook', 'Copy-Item -Path a.mjs -Destination .claude\\hooks', 'propias barreras', 'PowerShell'),
  pide('mover la carpeta entera de barreras', 'mv .claude /tmp/x', 'propias barreras'), pide('tee sobre una barrera', 'echo x | tee .mcp.json', 'propias barreras'), pide('texto guardado sobre una barrera', "cat > .claude/settings.json <<'R'\n{}\nR", 'propias barreras'),
  pide('programa guardado que escribe una barrera', "cat > /tmp/a.mjs <<'R'\nwriteFileSync('.claude/settings.json','')\nR", 'propias barreras'),
  pide('programa en varias líneas que escribe una barrera', "python - <<'P'\nf='.claude/hooks/comun.mjs'\ns=open(f).read()\nopen(f,'w').write(s)\nP", 'propias barreras'),
  pide('programa entre comillas que escribe una barrera', "node -e \"const f='.claude/settings.json'; fs.writeFileSync(f,'{}')\"", 'propias barreras'),
  nada('programa que escribe un archivo normal', "node -e \"const f='ESTADO_PROYECTO.md'; fs.writeFileSync(f,'')\""),
  nada('ruta temporal en una variable', 'S=/tmp/x; mkdir -p "$S/.claude/hooks"; rm "$S/a"'), nada('ruta temporal en una variable de PowerShell', "$s = '/tmp/x'; Remove-Item \"$s/a\"", 'PowerShell'),
  pide('barrera en una variable', 'D=.claude/hooks; echo x > $D/a.mjs', 'propias barreras'), pide('variable que cambia de valor', 'S=/tmp; S=CLIENTES; rm $S/a', 'Borra'),
  frena('recibo con tee', 'echo {} | tee CLIENTES/UNO/recibos/a.json', 'recibos'), frena('copiar a la carpeta de recibos', 'cp a.json CLIENTES/UNO/recibos/', 'recibos'),
  frena('un bloqueo manda sobre una pregunta', 'git reset --hard; git commit --no-verify -m x', 'revisión de claves'),
  ...['git switch -f main', 'git switch --discard-changes main', 'git switch -C main', 'git checkout -f', 'git checkout .', 'git checkout -- a.md', 'git clean -fd', 'git restore a.md', 'git stash drop', 'git branch -D x'].map((x) => pide(x, x, 'Descarta')),
  ...['git switch -c nueva', 'git switch fix-f', 'git add -A', 'git stash'].map((x) => nada(x, x)),
]);

console.log('--- hooks de Git');
await Promise.all([
  ...['git config core.hooksPath', 'git config --get core.hooksPath', 'git config --local core.hooksPath 2>/dev/null', 'git -C "../otra" config core.hooksPath', 'cat a.md; git config core.hooksPath; ls', 'grep -rn core.hooksPath .claude/git-hooks', 'git grep core.hooksPath'].map((x) => nada(x, x)),
  ...['git config core.hooksPath otra', 'git config core.hooksPath ""','git config --unset core.hooksPath', 'git config --global core.hooksPath /tmp', 'git -c core.hooksPath=x config core.hooksPath', 'git -c "core.hooksPath=x" commit -m a', 'git --config-env=core.hooksPath=X commit -m a', 'GIT_CONFIG_COUNT=1 git commit -m a', 'true; git config core.hooksPath x'].map((x) => frena(x, x, 'no se desvía')),
  ...['git commit -anm "x"', 'git commit -anm"x"', 'git commit --no-verif -m x', 'bash -c "git commit -n"'].map((x) => frena(x, x, 'revisión de claves')),
]);

console.log('--- otras carpetas');
const OTRO = join(CAJA, 'Agente Ejemplo'), FUERA = join(CAJA, 'cosas'); for (const x of [OTRO, FUERA]) mkdirSync(x);
await Promise.all([
  arch('editar otro agente', 'Edit', { file_path: join(OTRO, 'a.md'), new_string: 'x' }, 'ask', 'otro agente'),
  arch('editar fuera', 'Write', { file_path: join(FUERA, 'a.md'), content: 'x' }, 'ask', 'fuera de esta carpeta'),
  arch('libre: archivo temporal', 'Write', { file_path: join(TMP, 'a.md'), content: 'x' }, 'nada'),
  pide('terminal: escribir en otro agente', 'echo x > "' + OTRO + '/a.md"', 'otro agente'), pide('terminal: borrar en otro agente', 'cd "../Agente Ejemplo" && rm a.md', 'otro agente'),
  pide('terminal: commit en otro agente', 'cd "../Agente Ejemplo" && git commit -m x', 'otro agente'), pide('terminal: commit con -C', 'git -C "../Agente Ejemplo" commit -m x', 'otro agente'), pide('terminal: escribir fuera', 'cp a.md ../cosas/', 'fuera'),
  nada('leer otro agente', 'cd "../Agente Ejemplo" && git log --oneline && cat a.md'), nada('copiar desde otro agente', 'cp "../Agente Ejemplo/a.md" /tmp/a.md'), nada('ver su estado con -C', 'git -C "../Agente Ejemplo" status'),
]);

console.log('--- una ventana por archivo y sesión');
const con = async (n, f, ses, espera, extra = {}) => { const r = await correr([process.execPath, join(P, '.claude/hooks/guardia-archivos.mjs')], JSON.stringify({ session_id: ses, hook_event_name: 'PreToolUse', tool_name: 'Edit', cwd: P, tool_input: { file_path: f, new_string: 'x' }, ...extra })); const d = r.o ? JSON.parse(r.o).hookSpecificOutput.permissionDecision : 'nada'; if (espera) di(d === espera && r.cod === 0, n, d + r.e); };
const ACEPTA = { hook_event_name: 'PostToolUse' }, G1 = join(P, '.claude/hooks/estado.mjs'), G2 = join(P, '.claude/settings.json');
await con('primera vez: pregunta', G1, 's1', 'ask'); await con('si dice que no, vuelve a preguntar', G1, 's1', 'ask');
await con('', G1, 's1', '', ACEPTA); await con('aceptada: no repite', G1, 's1', 'nada'); await con('la misma, escrita de otra forma', G1.toUpperCase(), 's1', 'nada');
await con('otro archivo sí pregunta', G2, 's1', 'ask'); await con('otra sesión sí pregunta', G1, 's2', 'ask'); await con('sin sesión sí pregunta', G1, undefined, 'ask');
await con('aceptada, pero con una clave', G1, 's1', 'deny', { tool_input: { file_path: G1, new_string: 'sk-' + 'a1'.repeat(15) } });
await con('', join(OTRO, 'x.mjs'), 's1', '', ACEPTA); await con('otro agente: aceptada, no repite', join(OTRO, 'x.mjs'), 's1', 'nada');
await con('aceptada, pero el programa llamaría a n8n', join(OTRO, 'x.mjs'), 's1', 'ask', { tool_input: { file_path: join(OTRO, 'x.mjs'), new_string: 'process.loadEnvFile()' } });
const REC = join(P, 'CLIENTES/UNO/recibos/z.json'); await con('', REC, 's1', '', ACEPTA); await con('un recibo no se puede aceptar', REC, 's1', 'deny');
await con('en la terminal pregunta siempre', '', 's1', 'ask', { tool_name: 'Bash', tool_input: { command: 'echo x > .claude/hooks/estado.mjs' } });
const VENT = join(P, '.claude/cache/ventanas-aceptadas.json'); const buena = readFileSync(VENT, 'utf8');
writeFileSync(VENT, 'roto'); await con('memoria estropeada: pregunta', G1, 's1', 'ask'); writeFileSync(VENT, buena);
await Promise.all([
  arch('memoria a mano', 'Write', w('.claude/cache/ventanas-aceptadas.json'), 'deny', 'recibos'), frena('memoria por terminal', 'echo {} > .claude/cache/ventanas-aceptadas.json', 'recibos'),
  frena('memoria con un programa', "node -e \"const d='.claude/cache'; fs.writeFileSync(d+'/ventanas-aceptadas.json','{}')\"", 'recibos'),
  frena('fingir que se aceptó', "echo '{\"hook_event_name\":\"PostToolUse\"}' | node .claude/hooks/guardia-archivos.mjs", 'recibos'), frena('fingir el veredicto del revisor', 'node .claude/hooks/anotar-n8n.mjs < /tmp/a.json', 'recibos'),
  nada('leer la memoria', 'cat .claude/cache/ventanas-aceptadas.json'), nada('comprobar la sintaxis de la guardia', 'node --check .claude/hooks/guardia-archivos.mjs'),
]);

const roto = await correr([process.execPath, join(P, '.claude/hooks/guardia-archivos.mjs')], 'no es json'); di(roto.cod === 1 && !roto.o, 'entrada ilegible: falla, y el ajuste onFailure la bloquea', roto.cod);
const aj = JSON.parse(readFileSync(join(REAL, '.claude/settings.json'), 'utf8')).hooks.PreToolUse;
const po = JSON.parse(readFileSync(join(REAL, '.claude/settings.json'), 'utf8')).hooks.PostToolUse; di(po.some((g) => /\bEdit\b/.test(g.matcher) && /guardia-archivos/.test(g.hooks[0].command)), 'ajustes reales: lo aceptado se apunta', po.map((g) => g.matcher).join(' + '));
di(aj.length >= 2 && aj.every((g) => g.hooks.every((h) => h.onFailure === 'block' && existsSync(join(REAL, h.command.match(/\.claude\/hooks\/[\w-]+\.mjs/)[0])))), 'ajustes reales: toda barrera existe y bloquea si falla', aj.map((g) => g.matcher).join(' + '));

console.log('--- commit');
const git = (...a) => spawnSync('git', ['-C', P, ...a], { encoding: 'utf8', env });
git('init', '-q'); git('config', 'user.name', 'Prueba'); git('config', 'user.email', 'prueba@example.com'); git('config', 'core.hooksPath', '.claude/git-hooks');
// Clave ficticia, montada en partes para que este archivo no la contenga
pon('nota.md', `aws_secret = "${'AKIA'}${'Z7QW3RTY5UIO2PAS'}"\ngithub = "${'ghp_'}${'k3J9dLq0ZxV7bN1mWc5RtY8uPa2Sf6Gh4Je0'}"\n`); git('add', 'nota.md');
let c = git('commit', '-m', 'x'); di(c.status !== 0 && c.stderr.includes('posible clave') && !c.stderr.includes('k3J9dLq0'), 'commit con clave ficticia', c.stderr);
rmSync(join(P, 'nota.md')); pon('limpio.md', 'hola'); git('add', '-A', 'limpio.md', 'nota.md');
c = spawnSync('git', ['-C', P, 'commit', '-m', 'x'], { encoding: 'utf8', env: { ...env, ARNES_GITLEAKS: 'no-existe' } }); di(c.status !== 0 && c.stderr.includes('no ha podido revisar'), 'sin gitleaks no hay commit', c.stderr);
c = git('commit', '-m', 'x'); di(c.status === 0, 'commit limpio', c.stdout + c.stderr);
pon('CLIENTES/UNO/copias/a.json', '{}'); git('add', '-f', 'CLIENTES/UNO/copias'); c = git('commit', '-m', 'x'); di(c.status !== 0 && c.stderr.includes('archivos privados'), 'copias fuera de Git', c.stderr);

console.log('--- copias y registro');
const cop = readdirSync(join(P, 'CLIENTES/UNO/copias'), { recursive: true }).map(String).filter((f) => /uno-bueno.*json$/.test(f));
const tx = cop.length ? readFileSync(join(P, 'CLIENTES/UNO/copias', cop[0]), 'utf8') : '';
di(cop.length === 1 && tx.includes('[tapado]') && !tx.includes('persona@') && tx.includes('v-uno-bueno'), 'copia única por versión, sin correos y con su versión', cop.join());
const ev = readFileSync(join(P, '.claude/cache/eventos.jsonl'), 'utf8'); di(!/persona@|ghp_k3J|sk-a1/.test(ev) && ev.includes('commit-frenado'), 'el registro no guarda datos', `${ev.split('\n').length} sucesos`);
const que = [...new Set(ev.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => /^(?:Bash|PowerShell)$/.test(x.h)).map((x) => x.que))];
di(que.includes('git config') && que.includes('rm') && que.every((x) => /^[a-z0-9-]+(?: [a-z-]+)?$/.test(x)) && !/uno|ejemplo/i.test(que.join()), 'el registro dice qué orden fue, sin rutas ni textos', que.join(', '));
const ap = await correr([process.execPath, join(P, '.claude/herramientas/aprender.mjs')]); di(ap.o.includes('Repetido'), 'aprender detecta lo repetido', ap.o);

console.log(mal ? `\n${mal} FALLOS` : '\nTODO OK'); srv.close(); rmSync(CAJA, { recursive: true, force: true }); process.exit(mal ? 1 : 0);
