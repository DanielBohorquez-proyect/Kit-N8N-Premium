// Prueba los hooks contra un n8n simulado. No usa el .env real.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const H = import.meta.dirname + '/';
const S = mkdtempSync(join(tmpdir(), 'hooks-n8n-'));
const wf = [
  { id: 'ACT', name: 'Activo', active: true, nodes: [{ name: 'Cada lunes', type: 'n8n-nodes-base.scheduleTrigger', parameters: {} }, ...Array.from({ length: 9 }, (_, i) => ({ name: 'N' + i, type: 'n8n-nodes-base.set', parameters: {} })), { name: 'M', type: 'n8n-nodes-base.gmail', parameters: { sendTo: 'yo@ejemplo.test' } }, { name: 'x', type: 'n8n-nodes-base.executeWorkflow', parameters: { workflowId: { value: 'SUB' } } }], settings: { errorWorkflow: 'ERR' } },
  { id: 'SUB', name: 'Sub', active: false, nodes: [{ name: 't', type: '@n8n/n8n-nodes-langchain.toolWorkflow', parameters: { workflowId: 'NIETO' } }] },
  { id: 'NIETO', name: 'Nieto', active: false, nodes: [] },
  { id: 'ERR', name: 'Err', active: false, nodes: [] },
  { id: 'INA', name: 'Inactivo', active: false, nodes: [{ name: 'T', type: 'n8n-nodes-base.webhook', parameters: {} }, { name: 'C', type: 'n8n-nodes-base.code', parameters: { jsCode: 'return $input.all()' } }, { name: 'G', type: 'n8n-nodes-base.gmail', credentials: { a: {} }, parameters: {} }] },
  { id: 'PRO', name: 'Propio', active: false, nodes: [{ name: 'M', type: 'n8n-nodes-base.gmail', parameters: { sendTo: 'yo@ejemplo.test' } }, { name: 'H', type: 'n8n-nodes-base.httpRequest', parameters: {} }] },
  { id: 'WA', name: 'WhatsApp', active: false, nodes: [{ name: 'E', type: 'n8n-nodes-evolution-api.evolutionApi', parameters: {} }] },
  { id: 'POST', name: 'Post', active: false, nodes: [{ name: 'H', type: 'n8n-nodes-base.httpRequest', parameters: { method: 'POST' } }] },
  { id: 'COD', name: 'Cod', active: false, nodes: [{ name: 'C', type: 'n8n-nodes-base.code', parameters: { jsCode: 'await this.helpers.httpRequest({})' } }] },
];
let caido = false, remoto = { mcp: '2.104.2', sha: 'ecdeca6f760b56bb1b11c0a7c961f11b69cb87d5', n8n: '2.30.9', claude: '2.1.81', seg: [] };
const srv = http.createServer((q, r) => {
  if (caido) { r.statusCode = 500; return r.end('{}'); }
  const p = new URL(q.url, 'http://x').pathname;
  const m = { '/n8n-mcp': { latest: remoto.mcp }, '/skills': { sha: remoto.sha }, '/evals': { sha: 'b'.repeat(40) }, '/n8n': { stable: remoto.n8n }, '/claude': { stable: remoto.claude }, '/seguridad': remoto.seg, '/node': [{ version: process.version }] }[p];
  if (m) return r.end(JSON.stringify(m));
  if (p.includes('/executions/')) return r.end(JSON.stringify({ id: '1', workflowId: 'INA' }));
  if (/credentials|data-tables/.test(p)) return r.end('{"data":[],"nextCursor":null}');
  const id = p.split('/api/v1/workflows/')[1];
  if (id && !wf.find((w) => w.id === id)) { r.statusCode = 404; return r.end('{}'); }
  r.end(JSON.stringify(id ? wf.find((w) => w.id === id) : { data: wf, nextCursor: null }));
}).listen(0);
const url = `http://127.0.0.1:${srv.address().port}`;
// Hasta 8 procesos a la vez: rápido sin saturar el equipo
let libres = 8; const cola = [];
const turno = () => new Promise((ok) => { if (libres > 0) { libres--; ok(); } else cola.push(ok); });
const soltar = () => { const s = cola.shift(); if (s) s(); else libres++; };
const correr = async (...a) => { await turno(); try { return await lanzar(...a); } finally { soltar(); } };
const pendientes = []; const listo = () => Promise.all(pendientes.splice(0));
const lanzar = (f, entrada, env) => new Promise((ok) => {
  const t = Date.now(); const c = spawn(process.execPath, [H + f], { env: { ...process.env, ...env } });
  let o = '', e = ''; c.stdout.on('data', (d) => o += d); c.stderr.on('data', (d) => e += d);
  c.on('close', (cod) => ok({ o, e, cod, ms: Date.now() - t })); c.stdin.end(entrada);
});
const proy = join(S, 'proy'); mkdirSync(join(proy, '.claude'), { recursive: true }); mkdirSync(join(proy, 'SYSTEM-AI'));
writeFileSync(join(proy, 'SYSTEM-AI/guardia.json'), JSON.stringify({ nombres: wf.map((w) => w.name) }));
writeFileSync(join(proy, '.claude/guardia.json'), JSON.stringify({ correosPropios: ['yo@ejemplo.test'] }));
const env = { CLAUDE_PROJECT_DIR: proy, N8N_API_URL: url, N8N_API_KEY: 'ficticia' };
let mal = 0;
const caso = async (n, h, entrada, esperado, e2 = env) => {
  const r = await correr('guardia-n8n.mjs', JSON.stringify({ tool_name: 'mcp__n8n-mcp__' + h, tool_input: entrada }), e2);
  const d = r.o ? JSON.parse(r.o).hookSpecificOutput.permissionDecision : 'nada';
  if (d !== esperado) { mal++; console.log('FALLO', n, d, '!=', esperado, r.o, r.e); } else console.log('ok', n, '->', d);
};
const P = 'n8n_update_partial_workflow', U = (id, ...t) => ({ id, operations: t.map((type) => ({ type })) });
pendientes.push(caso('lectura', 'n8n_get_workflow', { id: 'ACT' }, 'nada'));
pendientes.push(caso('buscar nodos', 'search_nodes', {}, 'nada'));
pendientes.push(caso('crear', 'n8n_create_workflow', { name: 'a', nodes: [] }, 'allow'));
pendientes.push(caso('crear con clave', 'n8n_create_workflow', { nodes: [{ p: 'sk-' + 'a1'.repeat(15) }] }, 'deny'));
pendientes.push(caso('expresión Bearer', 'n8n_create_workflow', { nodes: [{ p: '=Bearer {{ $json.token_de_acceso_largo }}' }] }, 'allow'));
pendientes.push(caso('editar inactivo', P, U('INA', 'updateNode'), 'allow'));
pendientes.push(caso('editar activo', P, U('ACT', 'updateNode'), 'allow'));
pendientes.push(caso('subworkflow de activo', P, U('SUB', 'updateNode'), 'allow'));
pendientes.push(caso('dependencia indirecta', P, U('NIETO', 'updateNode'), 'allow'));
pendientes.push(caso('gestor de errores de activo', P, U('ERR', 'updateNode'), 'allow'));
pendientes.push(caso('inexistente', P, U('NOEXISTE', 'updateNode'), 'ask'));
pendientes.push(caso('activar', P, U('INA', 'activateWorkflow'), 'allow'));
pendientes.push(caso('borrar 3 nodos', P, U('INA', 'removeNode', 'removeNode', 'removeNode'), 'ask'));
pendientes.push(caso('operaciones como texto', P, { id: 'INA', operations: '[{"type":"removeNode"},{"type":"removeNode"},{"type":"removeNode"}]' }, 'ask'));
pendientes.push(caso('operaciones ilegibles', P, { id: 'INA', operations: '[{' }, 'ask'));
pendientes.push(caso('validateOnly activo', P, { ...U('ACT', 'updateNode'), validateOnly: true }, 'allow'));
pendientes.push(caso('full activo', 'n8n_update_full_workflow', { id: 'ACT' }, 'ask'));
pendientes.push(caso('available in MCP', P, { id: 'INA', operations: [{ type: 'updateSettings', settings: { availableInMCP: true } }] }, 'allow'));
pendientes.push(caso('borrar workflow', 'n8n_delete_workflow', { id: 'INA' }, 'ask'));
pendientes.push(caso('autofix vista', 'n8n_autofix_workflow', { id: 'ACT' }, 'allow'));
pendientes.push(caso('autofix sin tipos', 'n8n_autofix_workflow', { id: 'INA', applyFixes: true }, 'ask'));
pendientes.push(caso('autofix webhook', 'n8n_autofix_workflow', { id: 'INA', applyFixes: true, fixTypes: ['webhook-missing-path'] }, 'ask'));
pendientes.push(caso('autofix acotado', 'n8n_autofix_workflow', { id: 'INA', applyFixes: true, fixTypes: ['expression-format'] }, 'allow'));
pendientes.push(caso('probar auto', 'n8n_test_workflow', { workflowId: 'INA' }, 'ask'));
pendientes.push(caso('probar direct', 'n8n_test_workflow', { workflowId: 'INA', method: 'direct' }, 'ask'));
pendientes.push(caso('prepare', 'n8n_test_workflow', { workflowId: 'INA', method: 'prepare' }, 'allow'));
pendientes.push(caso('prepare + expose', 'n8n_test_workflow', { workflowId: 'INA', method: 'prepare', exposeToMcp: true }, 'allow'));
pendientes.push(caso('pinned completo', 'n8n_test_workflow', { workflowId: 'INA', method: 'pinned', pinData: { T: [], G: [] } }, 'allow'));
pendientes.push(caso('pinned sin Gmail', 'n8n_test_workflow', { workflowId: 'INA', method: 'pinned', pinData: { T: [] } }, 'ask'));
pendientes.push(caso('pinned código con HTTP', 'n8n_test_workflow', { workflowId: 'COD', method: 'pinned', pinData: {} }, 'allow'));
pendientes.push(caso('rollback', 'n8n_workflow_versions', { mode: 'rollback', workflowId: 'INA' }, 'ask'));
pendientes.push(caso('historial', 'n8n_workflow_versions', { workflowId: 'INA' }, 'allow'));
pendientes.push(caso('ejecución completa', 'n8n_executions', { action: 'get', id: '1', mode: 'full' }, 'ask'));
pendientes.push(caso('ejecuciones', 'n8n_executions', {}, 'allow'));
pendientes.push(caso('credencial crear', 'n8n_manage_credentials', { action: 'create' }, 'ask'));
pendientes.push(caso('herramienta desconocida', 'n8n_cosa_nueva', {}, 'ask'));
pendientes.push(caso('despublicar', P, U('ACT', 'deactivateWorkflow'), 'allow'));
pendientes.push(caso('mover a carpeta', P, U('ACT', 'moveToFolder'), 'allow'));
pendientes.push(caso('transferir', P, U('INA', 'transferWorkflow'), 'ask'));
pendientes.push(caso('horario de activo', P, { id: 'ACT', operations: [{ type: 'updateNode', nodeName: 'Cada lunes', updates: { 'parameters.rule': {} } }] }, 'ask'));
pendientes.push(caso('mover nodo disparador de activo', P, { id: 'ACT', operations: [{ type: 'updateNode', nodeName: 'Cada lunes', updates: { position: [0, 0] } }] }, 'allow'));
pendientes.push(caso('destinatario de activo', P, { id: 'ACT', operations: [{ type: 'updateNode', nodeName: 'M', updates: { 'parameters.sendTo': 'otro@ejemplo.test' } }] }, 'ask'));
pendientes.push(caso('8 nodos de activo', P, { id: 'ACT', operations: Array.from({ length: 8 }, (_, i) => ({ type: 'updateNode', nodeName: 'N' + i, updates: { notes: 'a' } })) }, 'ask'));
pendientes.push(caso('8 nodos de inactivo', P, { id: 'PRO', operations: Array.from({ length: 8 }, () => ({ type: 'updateNode', nodeName: 'M', updates: {} })) }, 'allow'));
pendientes.push(caso('ejecutar con email propio', 'n8n_test_workflow', { workflowId: 'PRO', method: 'direct' }, 'allow'));
pendientes.push(caso('ejecutar WhatsApp', 'n8n_test_workflow', { workflowId: 'WA', method: 'direct' }, 'ask'));
pendientes.push(caso('ejecutar POST externo', 'n8n_test_workflow', { workflowId: 'POST', method: 'direct' }, 'ask'));
pendientes.push(caso('crear carpeta', 'n8n_manage_folders', { action: 'create', name: 'a' }, 'allow'));
pendientes.push(caso('borrar carpeta', 'n8n_manage_folders', { action: 'delete', folderId: '1' }, 'ask'));
pendientes.push(caso('borrar credencial', 'n8n_manage_credentials', { action: 'delete' }, 'ask'));
pendientes.push(caso('borrar filas', 'n8n_manage_datatable', { action: 'deleteRows' }, 'ask'));
pendientes.push(caso('consultar opciones', 'n8n_explore_node_resources', { nodeType: 'x' }, 'allow'));
await listo(); caido = true; await caso('API caída', P, U('INA', 'updateNode'), 'ask'); caido = false;
pendientes.push(caso('sin .env', P, U('INA', 'updateNode'), 'ask', { CLAUDE_PROJECT_DIR: proy, N8N_API_URL: '', N8N_API_KEY: '' }));
await listo();
const basura = await correr('guardia-n8n.mjs', 'no es json', env);
if (!basura.o.includes('"ask"')) { mal++; console.log('FALLO entrada ilegible', basura); } else console.log('ok entrada ilegible -> ask');

console.log('--- ventana de permiso');
const ventana = async (n, h, entrada, ...partes) => {
  const r = await correr('guardia-n8n.mjs', JSON.stringify({ tool_name: 'mcp__n8n-mcp__' + h, tool_input: entrada }), env);
  const j = JSON.parse(r.o), m = j.hookSpecificOutput.permissionDecisionReason;
  const bien = partes.every((x) => m.includes(x)) && j.systemMessage?.includes(partes[0]) && !r.o.includes('ficticia-secreta');
  if (!bien) mal++; console.log(bien ? 'ok' : 'FALLO', n, '->', m.replace(/\n/g, ' / '));
};
pendientes.push(ventana('borrar', 'n8n_delete_workflow', { id: 'INA' }, 'BORRAR para siempre "Inactivo" [inactivo]'));
pendientes.push(ventana('horario', P, { id: 'ACT', operations: [{ type: 'updateNode', nodeName: 'Cada lunes', updates: { 'parameters.a': 'ficticia-secreta' } }, { type: 'updateSettings', settings: { errorWorkflow: 'ERR' } }] }, 'EDITAR "Activo" [ACTIVO]', 'modificar nodo "Cada lunes"', 'cambiar ajustes errorWorkflow', 'cambia cuándo'));
pendientes.push(ventana('ejecutar', 'n8n_test_workflow', { workflowId: 'INA', method: 'direct' }, 'EJECUTAR "Inactivo"', 'ejecución REAL'));
pendientes.push(ventana('credencial', 'n8n_manage_credentials', { action: 'create', name: 'Mi cred', data: 'ficticia-secreta' }, 'CREDENCIALES "Mi cred"', 'create'));
pendientes.push(ventana('historial', 'n8n_workflow_versions', { mode: 'rollback', workflowId: 'INA' }, 'HISTORIAL de "Inactivo"', 'rollback'));
pendientes.push(ventana('inexistente', 'n8n_delete_workflow', { id: 'NOEXISTE' }, 'BORRAR para siempre workflow NOEXISTE'));
pendientes.push(ventana('permitida: listar tablas', 'n8n_manage_datatable', { action: 'listTables' }, 'TABLA DE DATOS', 'listar tablas (solo lectura, no cambia nada)'));
pendientes.push(ventana('permitida: leer credenciales', 'n8n_manage_credentials', { action: 'list' }, 'CREDENCIALES', 'listar (solo lectura'));
pendientes.push(ventana('permitida: crear', 'n8n_create_workflow', { name: 'Nuevo', nodes: [] }, 'CREAR workflow "Nuevo"'));
pendientes.push(ventana('permitida: escribir filas', 'n8n_manage_datatable', { action: 'insertRows', data: ['ficticia-secreta'] }, 'TABLA DE DATOS', 'insertRows'));

await listo();
console.log('--- explicar cualquier permiso');
const explica = async (n, h, entrada, parte, conGuardia = false) => {
  const datos = JSON.stringify({ tool_name: h, tool_input: entrada });
  if (conGuardia) await correr('guardia-n8n.mjs', datos, env);
  const r = await correr('explicar-permiso.mjs', datos, { CLAUDE_PROJECT_DIR: proy, N8N_API_URL: '', N8N_API_KEY: '' });
  let j = {}; try { j = JSON.parse(r.o); } catch { /* vacío */ }
  const m = j.systemMessage ?? j.hookSpecificOutput?.decision?.message ?? '';
  const bien = r.cod === 0 && m.includes(parte) && !r.o.includes('"allow"') && !r.o.includes('ficticia-secreta') && !r.o.includes('sk-a1');
  if (!bien) mal++; console.log(bien ? 'ok' : 'FALLO', n, '->', m || '(nada)', r.e);
};
pendientes.push(explica('comando', 'Bash', { command: 'echo ficticia-secreta', description: 'Listar archivos' }, 'EJECUTAR en tu equipo: Listar archivos'));
pendientes.push(explica('clave en la descripción', 'Bash', { command: 'x', description: 'Usar sk-' + 'a1'.repeat(15) }, '[oculto]'));
pendientes.push(explica('comando sin descripción: se rechaza', 'PowerShell', { command: 'dir' }, 'Repite el comando'));
pendientes.push(explica('modificar', 'Edit', { file_path: join(proy, 'a.md'), new_string: 'ficticia-secreta' }, 'MODIFICAR el archivo a.md'));
pendientes.push(explica('crear', 'Write', { file_path: join(proy, 'nuevo.md') }, 'CREAR el archivo nuevo.md'));
pendientes.push(explica('reemplazar', 'Write', { file_path: join(proy, '.claude/guardia.json') }, 'REEMPLAZAR ENTERO'));
pendientes.push(explica('fuera del proyecto', 'Read', { file_path: join(S, 'otro.md') }, 'FUERA de este proyecto'));
pendientes.push(explica('web', 'WebFetch', { url: 'https://ejemplo.test/a?k=ficticia-secreta' }, 'LEER una página de ejemplo.test'));
pendientes.push(explica('subagente', 'Agent', { subagent_type: 'revisor', description: 'Revisar' }, 'LANZAR el subagente revisor: Revisar'));
pendientes.push(explica('plan', 'ExitPlanMode', {}, 'APROBAR EL PLAN'));
pendientes.push(explica('n8n permitido por la guardia', 'mcp__n8n-mcp__' + P, U('INA', 'updateNode'), 'EDITAR "Inactivo" [inactivo]', true));
pendientes.push(explica('n8n borrar', 'mcp__n8n-mcp__n8n_delete_workflow', { id: 'INA' }, 'BORRAR para siempre "Inactivo"', true));
pendientes.push(explica('n8n tablas', 'mcp__n8n-mcp__n8n_manage_datatable', { action: 'listTables' }, 'solo lectura, no cambia nada', true));
pendientes.push(explica('n8n sin resumen previo', 'mcp__n8n-mcp__n8n_delete_workflow', { id: 'OTRO' }, 'BORRAR para siempre workflow OTRO (nombre no disponible)'));
pendientes.push(explica('n8n leer', 'mcp__n8n-mcp__n8n_list_workflows', {}, 'no cambia nada'));
pendientes.push(explica('otro servicio', 'mcp__claude_ai_Claude_Docs__update', { a: 'ficticia-secreta' }, 'Claude_Docs: update'));
pendientes.push(explica('herramienta nueva', 'CosaNueva', {}, 'USAR la herramienta CosaNueva'));
await listo();
for (const [n, texto, espera] of [['entrada ilegible', 'no es json', 'No he podido explicar'], ['pregunta: no añade nada', JSON.stringify({ tool_name: 'AskUserQuestion' }), '']]) {
  const r = await correr('explicar-permiso.mjs', texto, env), bien = r.cod === 0 && (espera ? r.o.includes(espera) : r.o === '') && !r.o.includes('allow');
  if (!bien) mal++; console.log(bien ? 'ok' : 'FALLO', n);
}

console.log('--- actualizaciones');
const v = { skills_n8n: { commit: remoto.sha }, evals_skills: { commit: 'b'.repeat(40) }, n8n_servidor: '2.30.9', ultima_revision_workflows: new Date().toISOString(), pospuestas: {} };
const poner = (o) => { writeFileSync(join(proy, '.claude/versiones.json'), JSON.stringify({ ...v, ...o })); rmSync(join(proy, '.claude/cache'), { recursive: true, force: true }); };
writeFileSync(join(proy, '.mcp.json'), JSON.stringify({ mcpServers: { 'n8n-mcp': { args: ['-y', 'n8n-mcp@2.104.2'] } } }));
const act = async (n, incluye, e = { HOOK_BASE_PRUEBA: url }) => {
  const r = await correr('comprobar-actualizaciones.mjs', '{}', { CLAUDE_PROJECT_DIR: proy, ...e });
  let m = ''; try { m = JSON.parse(r.o).systemMessage; } catch { m = r.e; }
  const bien = m.includes(incluye) && r.ms < 5000; if (!bien) mal++;
  console.log(bien ? 'ok' : 'FALLO', n, `${r.ms}ms ->`, m.replace(/\n/g, ' / '));
};
poner({}); await act('al día', 'Entorno al día');
remoto.mcp = '2.105.0'; poner({}); await act('novedad', '2.104.2 -> 2.105.0');
await act('novedad desde caché', '2.105.0');
poner({ pospuestas: { 'n8n-mcp': '2.105.0' } }); await act('pospuesta', 'Entorno al día');
remoto.mcp = '2.104.2'; remoto.n8n = '3.4.1'; poner({}); await act('salto mayor n8n', 'solo informe');
const hace = (d) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
poner({ n8n_servidor_revisado: hace(5) }); await act('servidor revisado hace poco: calla', 'Entorno al día');
poner({ n8n_servidor_revisado: hace(40) }); await act('servidor sin revisar 40 días: avisa', 'solo informe');
const aviso = (parche) => [{ severity: 'high', summary: 'Fallo grave ficticio', vulnerabilities: [{ patched_versions: '>= 3.4.0' }, { patched_versions: `>= ${parche}` }] }];
remoto.seg = aviso('2.30.12'); poner({ n8n_servidor_revisado: hace(5) }); await act('aviso grave que afecta: avisa', 'corregido en 2.30.12');
remoto.seg = aviso('2.30.2'); poner({ n8n_servidor_revisado: hace(5) }); await act('aviso grave ya corregido: calla', 'Entorno al día');
remoto.seg = []; remoto.n8n = '2.30.9';
poner({ ultima_revision_workflows: '2026-01-01' }); await act('toca revisar', 'Revisión de workflows: hace');
caido = true; poner({}); await act('sin red', 'No comprobado'); caido = false;
poner({}); await act('servidor inalcanzable', 'No comprobado', { HOOK_BASE_PRUEBA: 'http://10.255.255.1' });
console.log(mal ? `\n${mal} FALLOS` : '\nTODO OK'); srv.close(); process.exit(mal ? 1 : 0);
