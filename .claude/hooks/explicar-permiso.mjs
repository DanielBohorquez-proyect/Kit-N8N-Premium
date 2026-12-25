// Hook PermissionRequest: se ejecuta cuando va a salir una ventana de permiso, sea de lo que sea.
// Explica en español qué se acepta. NUNCA concede permisos. Solo rechaza un comando sin descripción, para que se repita con ella.
// No usa claves ni muestra comandos o contenidos: solo la descripción y nombres.
// En n8n reutiliza el resumen que guardia-n8n (que se ejecuta antes) deja en la caché local.
import { join, relative, isAbsolute } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { corto, describir, huella } from './describir-n8n.mjs';

const SECRETO = /\b(sk-|AIza|gh[pousr]_|xox[abp]-|eyJ)[A-Za-z0-9._-]{12,}/g;
const limpio = (t, n = 160) => corto(String(t ?? '').replace(SECRETO, '[oculto]'), n);
const sitio = (u) => { try { return new URL(u).hostname; } catch { return 'una web'; } };
const sinConexion = async () => { throw new Error('sin consulta a n8n'); };

async function explicar(nombre, e, raiz) {
  const ruta = (p) => {
    const r = relative(raiz, p ?? '');
    return r && !r.startsWith('..') && !isAbsolute(r) ? r.replaceAll('\\', '/') : `${corto(p, 120)} (FUERA de este proyecto)`;
  };
  switch (nombre) {
    case 'Bash': case 'PowerShell': return `EJECUTAR en tu equipo: ${limpio(e.description)}`;
    case 'Edit': case 'MultiEdit': return `MODIFICAR el archivo ${ruta(e.file_path)}`;
    case 'Write': return `${existsSync(e.file_path ?? '') ? 'REEMPLAZAR ENTERO' : 'CREAR'} el archivo ${ruta(e.file_path)}`;
    case 'NotebookEdit': return `MODIFICAR el cuaderno ${ruta(e.notebook_path)}`;
    case 'Read': return `LEER el archivo ${ruta(e.file_path)} (no cambia nada)`;
    case 'Glob': case 'Grep': return `BUSCAR archivos o texto en ${e.path ? ruta(e.path) : 'este proyecto'} (no cambia nada)`;
    case 'WebFetch': return `LEER una página de ${sitio(e.url)} (la dirección sale a internet)`;
    case 'WebSearch': return `BUSCAR en internet: ${limpio(e.query, 80)}`;
    case 'Agent': case 'Task': return `LANZAR el subagente ${limpio(e.subagent_type ?? 'general', 40)}: ${limpio(e.description, 80)}`;
    case 'Skill': return `USAR la skill ${limpio(e.skill, 60)}`;
    case 'ExitPlanMode': return 'APROBAR EL PLAN: al aceptar, empiezo a trabajar en lo que el plan pone en «Qué apruebas ahora»';
  }
  if (nombre.startsWith('mcp__n8n-mcp__')) {
    const h = nombre.split('__').pop();
    if (!h.startsWith('n8n_')) return `CONSULTAR la documentación de n8n: ${h} (no toca tu n8n)`;
    let texto = '';
    try { texto = readFileSync(join(raiz, '.claude', 'cache', 'permisos', `${huella(h, e)}.txt`), 'utf8'); } catch { /* sin resumen previo */ }
    return `n8n: ${texto || await describir(h, e, sinConexion)}`;
  }
  const [, servidor, accion] = nombre.match(/^mcp__(.+?)__(.+)$/) ?? [];
  if (servidor) return `USAR el servicio conectado ${limpio(servidor, 40)}: ${limpio(accion, 60)}`;
  return `USAR la herramienta ${limpio(nombre, 60)}`;
}

let crudo = '';
for await (const t of process.stdin) crudo += t;
let salida;
try {
  const d = JSON.parse(crudo), nombre = String(d.tool_name ?? ''), e = d.tool_input ?? {};
  if (nombre === 'AskUserQuestion') process.exit(0); // ya es una pregunta: se explica sola
  const raiz = process.env.CLAUDE_PROJECT_DIR || d.cwd || process.cwd();
  if (/^(Bash|PowerShell)$/.test(nombre) && !String(e.description ?? '').trim()) {
    const message = 'Regla del usuario: ninguna ventana de permiso sin explicación. Repite el comando con `description` en español claro: qué hace y qué cambia.';
    salida = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny', message } } };
  } else {
    salida = { systemMessage: `PERMISO | Si aceptas: ${await explicar(nombre, e, raiz)}` };
  }
} catch {
  salida = { systemMessage: 'PERMISO | No he podido explicar esta acción. Si el chat no dice qué hace, recházala.' };
}
process.stdout.write(JSON.stringify(salida));
