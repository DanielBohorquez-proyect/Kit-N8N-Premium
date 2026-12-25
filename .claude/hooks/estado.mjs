// Hook SessionStart: lo que hay que saber al abrir, en pocas líneas. Cuesta contexto: solo sale lo que pide atención.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { CACHE, RAIZ, empresas, leerJson, recibos, vigente } from './comun.mjs';
import { repetidos } from '../herramientas/aprender.mjs';

// Tope de líneas de lo que se lee a menudo. Al pasarse, se archiva en comun/docs/historial.md
const TOPES = [['CLAUDE.md', 80], ['ESTADO_PROYECTO.md', 60], ['comun/docs/lecciones-n8n.md', 45]];
const lineas = (f) => readFileSync(f, 'utf8').trimEnd().split('\n').length;
const encargos = (dir, de) => (existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{3}-.*\.md$/.test(f)) : []).map((f) => ({ de, f, t: readFileSync(join(dir, f), 'utf8') }))
  .map((x) => ({ ...x, estado: x.t.match(/^estado:\s*(\S+)/m)?.[1] ?? 'pendiente' })).filter((x) => x.estado !== 'ok' && !/^## Resultado/m.test(x.t));

const out = [], avisos = [];
try {
  const todas = empresas(), clientes = todas.filter((e) => !e.propia);
  for (const e of clientes) {
    const rs = recibos(e), listos = rs.filter((r) => r.tipo === 'completo').length;
    out.push(`- ${e.nombre}${e.salud ? ' (datos de salud: no se publica aquí)' : ''}: ${e.fichas.length} flujos con ficha${e.salud ? '' : `, ${listos} con recibo`}`);
    if (!e.declarada) avisos.push(`${e.nombre} no tiene guardia.json: sus flujos no están separados de los demás`);
    for (const r of rs.filter((x) => x.publicado)) avisos.push(`"${r.nombre}" publicado EN PRUEBAS${vigente(r) ? ` hasta ${r.caduca.slice(0, 16)}` : ', CADUCADO'}: despublícalo al terminar`);
  }
  const vivos = [...encargos(join(RAIZ, 'comun', 'docs', 'encargos'), 'general'), ...clientes.flatMap((e) => encargos(join(e.dir, 'docs', 'encargos'), e.nombre))];
  for (const v of vivos.slice(0, 5)) out.push(`- Encargo ${v.estado}: ${v.de} · ${v.f} (skill recibir-encargo)`);
  const abiertos = Object.keys(leerJson(join(CACHE, 'mcp-abiertos.json'), {}));
  if (abiertos.length) avisos.push(`«Available in MCP» sin desactivar en: ${abiertos.join(', ')}`);
  const n = repetidos().length; if (n) avisos.push(`${n} fallos repetidos sin revisar: skill aprender`);
  for (const [f, tope] of [...TOPES, ...clientes.map((e) => [`CLIENTES/${e.nombre}/ESTADO_PROYECTO_${e.nombre}.md`, 80])]) {
    const r = join(RAIZ, f); if (existsSync(r) && lineas(r) > tope) avisos.push(`${basename(f)} pasa de ${tope} líneas: archiva lo antiguo`);
  }
} catch (err) { avisos.push(`no he podido leer el estado: ${err.message}`); }
try {
  if (execFileSync('git', ['-C', RAIZ, 'config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).trim() !== '.claude/git-hooks') throw 0;
} catch { avisos.push('la revisión de claves en los commits está desconectada: git config core.hooksPath .claude/git-hooks'); }
console.log(['Estado del arnés:', ...out, ...avisos.map((a) => `- AVISO: ${a}`)].join('\n'));
