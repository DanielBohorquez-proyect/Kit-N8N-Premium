// Hook SessionStart: avisa de actualizaciones pendientes. No instala nada.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { exec } from 'node:child_process';
import { join } from 'node:path';

const raiz = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const ahora = Date.now();
const DIA = 86_400_000;
const leer = (ruta) => { try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return null; } };
const v = leer(join(raiz, '.claude', 'versiones.json')) ?? {};
const mcp = leer(join(raiz, '.mcp.json'));
const dirCache = join(raiz, '.claude', 'cache');
const rutaCache = join(dirCache, 'versiones-remotas.json');
let cache = leer(rutaCache) ?? {};

const json = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(3000), headers: { 'user-agent': 'claude-hook' } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
// Las URL se pueden sustituir en pruebas con HOOK_BASE_PRUEBA.
const u = (real, prueba) => (process.env.HOOK_BASE_PRUEBA ? process.env.HOOK_BASE_PRUEBA + prueba : real);

const fuentes = {
  'n8n-mcp': async () => (await json(u('https://registry.npmjs.org/-/package/n8n-mcp/dist-tags', '/n8n-mcp'))).latest,
  'skills-n8n': async () => (await json(u('https://api.github.com/repos/czlonkowski/n8n-skills/commits/main', '/skills'))).sha,
  'evals-skills': async () => (await json(u('https://api.github.com/repos/ai-evals-course/evals-skills/commits/main', '/evals'))).sha,
  // Desde la 3.0 n8n solo se publica en Docker: se mira GitHub, no npm
  n8n: async () => { const r = await json(u('https://api.github.com/repos/n8n-io/n8n/releases/latest', '/n8n')); return r.tag_name?.match(/\d+\.\d+\.\d+/)?.[0] ?? r.stable; },
  // Avisos de seguridad graves: único motivo para avisar del servidor antes de 30 días
  'n8n-seguridad': async () => (await json(u('https://api.github.com/repos/n8n-io/n8n/security-advisories?per_page=50&sort=published&direction=desc', '/seguridad')))
    .filter((a) => ['high', 'critical'].includes(a.severity))
    .map((a) => ({ resumen: a.summary, parches: (a.vulnerabilities ?? []).map((x) => x.patched_versions?.match(/\d+\.\d+\.\d+/)?.[0]).filter(Boolean) })),
  'claude-code': async () => (await json(u('https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags', '/claude'))).stable,
  node: async () => (await json(u('https://nodejs.org/dist/index.json', '/node')))
    .find((x) => x.version.startsWith(process.version.split('.')[0] + '.')).version.slice(1),
};

// El usuario trabaja con la extensión de VS Code (se actualiza sola); la copia de terminal solo cuenta si no hay extensión
function claudeExtension() {
  if (process.env.HOOK_BASE_PRUEBA) return null;
  try {
    const vs = readdirSync(join(homedir(), '.vscode', 'extensions')).map((d) => d.match(/^anthropic\.claude-code-(\d+\.\d+\.\d+)/)?.[1]).filter(Boolean);
    return vs.sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).pop() ?? null;
  } catch { return null; }
}
const claudeTerminal = new Promise((ok) => exec('claude --version', { timeout: 3000, windowsHide: true },
  (e, out) => ok(e ? null : (out.match(/\d+\.\d+\.\d+/) ?? [null])[0])));

await Promise.all(Object.entries(fuentes).map(async ([k, f]) => {
  if (cache[k] && ahora - cache[k].fecha < DIA) return;
  try {
    const valor = await f();
    if (!valor) throw new Error('vacío');
    cache[k] = { valor, fecha: ahora };
  } catch { delete cache[k]; }
}));
try { mkdirSync(dirCache, { recursive: true }); writeFileSync(rutaCache, JSON.stringify(cache)); } catch { /* sin caché */ }

const pin = (mcp?.mcpServers?.['n8n-mcp']?.args ?? []).find((a) => /^n8n-mcp(@|$)/.test(a)) ?? '';
const local = {
  'n8n-mcp': pin.split('@')[1] ?? null,
  'skills-n8n': v.skills_n8n?.commit ?? null,
  'evals-skills': v.evals_skills?.commit ?? null,
  n8n: v.n8n_servidor ?? null,
  'claude-code': claudeExtension() ?? await claudeTerminal,
  node: process.version.slice(1),
};
const nombre = { 'n8n-mcp': 'n8n-mcp', 'skills-n8n': 'Skills de n8n', 'evals-skills': 'Skills de evaluación', n8n: 'Servidor n8n (lo actualizas tú)', 'claude-code': 'Claude Code (lo actualizas tú)', node: 'Node.js (lo actualizas tú)' };
const corto = (s) => (/^[0-9a-f]{40}$/.test(s) ? s.slice(0, 7) : s);
const menor = (a, b) => {
  const [x, y] = [a, b].map((s) => s.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};

// Versión que corrige el aviso en la línea instalada (misma 2.30.x; si no hay, misma mayor), o null si no le afecta
const parcheQueFalta = (parches, inst) => {
  const mm = (s) => s.split('.').slice(0, 2).join('.');
  const misma = parches.filter((p) => mm(p) === mm(inst));
  return (misma.length ? misma : parches.filter((p) => p.split('.')[0] === inst.split('.')[0])).filter((p) => menor(inst, p)).sort((a, b) => (menor(a, b) ? -1 : 1))[0] ?? null;
};
const graves = local.n8n ? (cache['n8n-seguridad']?.valor ?? []).map((a) => ({ ...a, fix: parcheQueFalta(a.parches, local.n8n) })).filter((a) => a.fix) : [];
const diasServidor = v.n8n_servidor_revisado ? Math.floor((ahora - Date.parse(v.n8n_servidor_revisado)) / DIA) : null;
// Regla del usuario: del servidor solo se avisa con parche de seguridad grave o tras ~1 mes sin revisarlo
const servidorToca = graves.length > 0 || diasServidor === null || diasServidor >= 30;

const novedades = [], sinComprobar = [];
if (!cache['n8n-seguridad']) sinComprobar.push('Avisos de seguridad de n8n');
if (graves.length) novedades.push(`Servidor n8n: ${graves.length} fallo(s) de seguridad graves, todo corregido en ${graves.map((a) => a.fix).sort((a, b) => (menor(a, b) ? 1 : -1))[0]}`);
for (const k of Object.keys(fuentes)) {
  if (k === 'n8n-seguridad' || (k === 'n8n' && !servidorToca)) continue;
  const remoto = cache[k]?.valor;
  if (!remoto || !local[k]) { sinComprobar.push(nombre[k]); continue; }
  if (v.pospuestas?.[k] === remoto) continue;
  const hay = k === 'skills-n8n' || k === 'evals-skills' ? remoto !== local[k] : menor(local[k], remoto);
  if (!hay) continue;
  const saltoMayor = k === 'n8n' && remoto.split('.')[0] !== local[k].split('.')[0];
  novedades.push(`${nombre[k]}: ${corto(local[k])} -> ${corto(remoto)}${saltoMayor ? ' (salto de versión mayor: solo informe)' : ''}`);
}
const dias = v.ultima_revision_workflows ? Math.floor((ahora - Date.parse(v.ultima_revision_workflows)) / DIA) : null;
const tocaRevisar = dias === null || dias > 14;

const lineas = [];
if (novedades.length) lineas.push(`Actualizaciones: ${novedades.join(' | ')}`);
if (sinComprobar.length) lineas.push(`No comprobado: ${sinComprobar.join(', ')}`);
if (tocaRevisar) lineas.push(dias === null ? 'Revisión de workflows: nunca hecha' : `Revisión de workflows: hace ${dias} días`);
if (!lineas.length) lineas.push('Entorno al día');

const aviso = [novedades.length ? `Actualizaciones pendientes: ${novedades.join(' | ')}` : '', tocaRevisar ? (dias === null ? 'Revisión de workflows: nunca hecha' : `Última revisión de workflows: hace ${dias} días`) : ''].filter(Boolean).join('. ');
const orden = aviso
  ? `OBLIGATORIO: tu PRIMERA respuesta de esta sesión empieza con esta línea, aunque el usuario traiga otra tarea, y después atiendes su tarea sin esperar:\n> ${aviso}. ¿Lo hacemos ahora, después o lo pospongo?\nSi dice sí: skill actualizar-entorno o revisar-workflows. No instales nada sin un sí.${novedades.some((x) => x.startsWith('Servidor n8n')) ? '\nServidor n8n: antes de recomendar versión, busca reseñas y estabilidad en la comunidad (foro de n8n, issues de GitHub) y propone la mejor estable, no la última. Al revisarlo, anota la fecha en n8n_servidor_revisado.' : ''}`
  : 'No hay nada que proponer; menciona lo no comprobado solo si existe.';
process.stdout.write(JSON.stringify({
  systemMessage: `n8n | ${lineas.join('\nn8n | ')}`,
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `[comprobar-actualizaciones]\n${aviso ? (sinComprobar.length ? `No comprobado: ${sinComprobar.join(', ')}\n` : '') : `${lineas.join('\n')}\n`}${orden}` },
}), () => process.exit(0)); // cierra aunque quede una conexión pendiente
