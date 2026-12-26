// Hook PreToolUse para Edit, Write, NotebookEdit, Bash y PowerShell. En PostToolUse solo apunta lo que el usuario ha aceptado.
// Tres niveles: libre (no dice nada), pregunta (una ventana) y bloqueado. Un bloqueo manda sobre una pregunta.
// Los patrones de terminal son una ayuda contra errores y atajos, no una garantía.
import { statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { CACHE, RAIZ, anotar, guardarJson, leerJson, tieneClave } from './comun.mjs';

// --- Rutas
const plano = (p) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
const dentro = (p, d) => p === d || p.startsWith(`${d}/`);
/** Ruta absoluta: entiende «/c/Users», «/tmp», «~», «$HOME», «$env:TEMP» y las variables que define la propia orden. */
const PROPIAS = {};
const absoluta = (ruta, cwd) => resolve(cwd, String(ruta).replace(/^\$(?:env:)?\{?([a-z]\w*)\}?/i, (m, v) => PROPIAS[v.toLowerCase()] ?? process.env[v] ?? m)
  .replace(/^~(?=[\\/]|$)/, () => homedir())
  .replace(/^\/tmp(?=\/|$)/, () => tmpdir()).replace(/^\/([a-z])(?=\/|$)/i, '$1:/'));
const PROTEGIDAS = /^(?:\.claude(?:\/(?:hooks|herramientas|git-hooks)(?:\/|$)|$)|\.claude\/(?:settings[\w.]*\.json|guardia\.json)$|\.mcp\.json$|\.gitleaks|\.git(?:\/|$)|(?:system-ai|clientes\/[^/]+)\/guardia\.json$)/;
const SELLADAS = /^(?:\.claude\/cache(?:\/|$)|(?:system-ai|clientes\/[^/]+)\/recibos(?:\/|$))/;
const GLOBAL = plano(resolve(homedir(), '.claude'));

/** sellada | protegida | trabajo (esta carpeta) | agente | fuera | '' (temporal) */
function zona(p) {
  const g = plano(p), r = plano(relative(RAIZ, p));
  if (dentro(g, `${GLOBAL}/hooks`) || g.startsWith(`${GLOBAL}/settings`)) return 'protegida';
  if (!r.startsWith('..') && !/^[a-z]:/.test(r)) return SELLADAS.test(r) ? 'sellada' : PROTEGIDAS.test(r) ? 'protegida' : 'trabajo';
  if (dentro(g, plano(tmpdir()))) return '';
  return /\/agente[ -][^/]*(?:\/|$)/.test(g) ? 'agente' : 'fuera';
}
const SELLO = ['deny', 'Los recibos y el registro solo los escriben sus programas: a mano no probarían nada.'];
const AVISOS = {
  protegida: ['ask', 'Cambia las propias barreras, ajustes o permisos del asistente. Acepta solo si lo has pedido o aprobado.'],
  agente: ['ask', 'Escribe en la carpeta de otro agente. Lo normal es encargárselo; acepta solo si lo has pedido.'],
  fuera: ['ask', 'Escribe fuera de esta carpeta. Acepta solo si lo has pedido.'],
};
const LLAMA_N8N = /N8N_API_KEY|N8N_MCP_ACCESS_TOKEN|X-N8N-API-KEY|loadEnvFile|cargarEntorno|--env-file|\/api\/v1\/(?:workflows|credentials|executions|data-tables)|\/mcp-server\//i;

// --- Edición: una ventana por archivo y sesión. La memoria vive en la carpeta sellada: a mano no se puede escribir.
const MEMORIA = join(CACHE, 'ventanas-aceptadas.json');
const aceptadas = () => { try { return leerJson(MEMORIA, {}); } catch { return {}; } };
const rutaDe = (e, cwd) => absoluta(e.file_path ?? e.notebook_path ?? '.', cwd);
function recordar(d, p) {
  const l = aceptadas(), s = d.session_id;
  if (!s || !AVISOS[zona(p)] || l[s]?.includes(plano(p))) return;
  guardarJson(MEMORIA, Object.fromEntries(Object.entries({ ...l, [s]: [...(l[s] ?? []), plano(p)] }).slice(-20)));
}
function archivo(e, cwd, sesion) {
  const p = rutaDe(e, cwd), z = zona(p);
  const texto = [e.content, e.new_string, e.new_source, ...(e.edits ?? []).map((x) => x.new_string)].filter(Boolean).join('\n');
  if (z === 'sellada') return SELLO;
  if (tieneClave(texto)) return ['deny', 'El texto lleva lo que parece una clave. Va en una credencial de n8n o en el archivo de claves, nunca en un archivo del proyecto.'];
  if (AVISOS[z] && !(sesion && aceptadas()[sesion]?.includes(plano(p)))) return AVISOS[z];
  if (z !== 'protegida' && /\.(?:m?js|cjs|ts|py|ps1|sh|bat|cmd)$/i.test(p) && LLAMA_N8N.test(texto)) return ['ask', 'Es un programa que podría llamar a n8n sin pasar por la guardia.'];
  return null;
}

// --- Terminal: qué escribe una orden. Solo cuenta donde empieza una orden: «antes del cambio» en un texto no borra nada.
const INICIO = String.raw`(?:^|[\n;&|!({` + '`' + String.raw`]|\s=\s|\b(?:xargs|sudo|command|exec|eval|env|nohup|time|nice|timeout|busybox|then|do|else)\s(?:-\S+\s+|\d+\w*\s+|\{\}\s+)*|\s-(?:l?c|command|exec|execdir|ok)\s+["']?|\s\/c\s+["']?)\s*(?:\w+=\S*\s+)*(?:[^\s"']*[\\/])?`;
const VERBOS = 'rm|rmdir|rd|ri|del|erase|unlink|shred|remove-item|cp|cpi|copy|copy-item|install|ln|mv|mi|move|move-item|rename-item|tee|touch|mkdir|dd|new-item|set-content|add-content|out-file|clear-content|sed(?=\\s+(?:-\\S+\\s+)*-(?:\\w*i|-in-place))|git(?:\\.exe)?(?:\\s+-C\\s+(?:"[^"]*"|\\S+))?\\s+(?:rm|mv)';
const ORDEN = new RegExp(`${INICIO}(${VERBOS})(?=\\s|$)`, 'gi');
const REDIRIGE = /(?:^|[\s\d&])>>?[ \t]*(?![&(]|\$null\b|\/dev\/)("[^"]*"|'[^']*'|[^\s&|;>]+)/gi;
const BORRA = /^(?:rm|rmdir|rd|ri|del|erase|unlink|shred|remove-item|git\b.*\srm)$/i, COPIA = /^(?:cp|cpi|copy|copy-item|install|ln)$/i;
const CODIGO = /writeFile|appendFile|\bopen\([^)]*['"][wa]|\bperl\s+-\w*i/i;
const RED = /\b(?:curl|wget|invoke-restmethod|invoke-webrequest|irm|iwr|node|python3?|py|deno|bun|npx|powershell|pwsh)\b|fetch\s*\(/i;
const NUESTRAS = /(?:\.claude|SYSTEM-AI|CLIENTES|comun|\.mcp\.json|\.git)[\w\\/.-]*/gi;
const esCarpeta = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
const partir = (t) => (t.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((x) => x.replace(/^["']+|["')}\]`]+$/g, ''));
/** Una ruta con una variable que no conozco: además, lo que nombre de esta carpeta. */
const rutas = (x, dir) => { const p = absoluta(x, dir); return [p, ...(/[$%]/.test(p) ? p.match(NUESTRAS) ?? [] : []).map((r) => resolve(dir, r))]; };

/** Lo que escribe un tramo: [ruta, si la borra]. De una copia, solo el destino: leer es libre. */
function destinos(tramo, dir) {
  const v = [...tramo.matchAll(REDIRIGE)].flatMap((m) => rutas(partir(m[1])[0] ?? '', dir)).map((p) => [p, false]);
  const orden = tramo.replace(REDIRIGE, ' ').replace(/\s-(\w+):(?=\S)/g, ' -$1 ');
  for (const m of orden.matchAll(ORDEN)) {
    const verbo = m[1].toLowerCase(), a = partir(orden.slice(m.index + m[0].length)), borra = BORRA.test(verbo);
    const de = (re) => { const i = a.findIndex((x) => re.test(x)); return i < 0 ? null : a[i + 1]; };
    let s = a.filter((x, i) => x && !x.startsWith('-') && !/^if=/.test(x) && !/^-(?:filter|include|exclude|erroraction|ea|encoding|value|width|itemtype)$/i.test(a[i - 1] ?? '')).map((x) => x.replace(/^of=/, ''));
    if (COPIA.test(verbo)) {
      const fin = de(/^-(?:destination|target-directory|t)$/i) ?? s.at(-1) ?? '.', p = absoluta(fin, dir);
      const nombres = /[\\/]$/.test(fin) || esCarpeta(p) ? s.filter((x) => x !== fin).map((x) => basename(x.replace(/\\/g, '/'))) : [];
      s = [fin, ...nombres.filter((n) => !/[*$]/.test(n)).map((n) => join(p, n))];
    } else if (/-content$|^out-file$/.test(verbo)) s = String(de(/^-(?:literalpath|path|filepath)$/i) ?? s[0] ?? '.').split(',');
    else if (verbo === 'sed') s = s.slice(1);
    else s = s.length ? s.flatMap((x) => x.split(',')).filter(Boolean) : ['.'];
    if (/\{\}/.test(tramo)) s.push(...partir(tramo)); // find … -exec: los archivos se nombran antes
    v.push(...s.flatMap((x) => rutas(x, dir)).map((p) => [p, borra]));
  }
  return v;
}

const PROPIOS = /^\s*node\s+(?:--no-warnings\s+)?["']?(?:\.\/)?\.claude\/(?:herramientas|hooks)\/[\w-]+\.mjs["']?(?:\s+[^;&|<>`$]*)?$/;
// Darles a mano la entrada sería inventarse un permiso aceptado o el veredicto del revisor
const A_MANO = /\bnode\b(?![^\n;&|]*--check)[^\n;&|]*(?:guardia-archivos|anotar-n8n)|ventanas-aceptadas[\s\S]*\b(?:node|python3?|py|powershell|pwsh)\b|\b(?:node|python3?|py|powershell|pwsh)\b[\s\S]*ventanas-aceptadas/i;

// El mensaje de un commit o de un pull request es texto. Entre comillas dobles, solo si no ejecuta nada dentro.
const MENSAJE = /(\s(?:-[a-z]*m|--message|--title|--body)(?:\s+|=)?)(?:@'\r?\n[\s\S]*?\n'@|"\$\(cat <<'(\w+)'\r?\n[\s\S]*?\r?\n\2\s*\)"|@"(?:[^$]|\$(?!\())*?"@|"(?:\\.|[^"\\`$]|\$(?!\())*"|'[^']*')/g;
// También lo es lo que se guarda tal cual en un archivo, si no lo lee un intérprete
const GUARDADO = /^(?![^\n]*\b(?:(?:ba|z)?sh|node|python3?|py|perl|powershell|pwsh)\b)([^\n]*\b(?:cat|tee)\b[^\n]*)<<-?\s*(['"])(\w+)\2([^\n]*)\n[\s\S]*?\n\s*\3(?=\s*(?:\n|$))/gm;
function sinTexto(t) {
  const r = t.replace(GUARDADO, '$1$4'), sin = r.replace(/@'\r?\n[\s\S]*?\n'@/g, ' x ');
  return /\b(?:(?:ba|z)?sh|node|python3?|py|perl|powershell|pwsh|iex|invoke-expression|cmd)\b/i.test(sin) ? r : sin;
}

// --- Git
const GIT_LEE = /^(?:|status|diff|log|show|branch|rev-parse|ls-files|ls-tree|ls-remote|blame|fetch|remote|config|merge-base|grep|describe|cat-file|check-ignore)$/;
const DESCARTA = /\bgit\b[^;&|]*\b(?:reset\s+--hard|clean\s+-|restore\b|checkout\s+(?:\S+\s+)?--(?:\s|$)|checkout\s+(?:\S+\s+)*(?:-f|--force|-B|\.)(?:\s|$)|switch\s(?:[^;&|]*\s)?(?:-[a-z]*[fC]|--f\S*|--disc\S*)(?=\s|$)|stash\s+(?:drop|clear)|branch\s+-D|filter-branch|reflog\s+expire)/;
/** Consultar dónde están los hooks es libre, y volver a conectar los nuestros. Cambiarlos o desviarlos, no. */
function desvia(tramo) {
  if (!/\bgit\b/i.test(tramo) || !/core\.hookspath/i.test(tramo)) return false;
  if (/(?:\s-c\s*["']?|--config-env[=\s]["']?)core\.hookspath/i.test(tramo)) return true;
  const c = tramo.replace(/\s\d*>\S*/g, ' ').match(/\bgit\b.*?\sconfig\s+(.*core\.hookspath.*)$/i)?.[1].trim();
  return Boolean(c) && !/^(?:(?:--(?:local|global|system|worktree|show-origin|show-scope|get|get-all)|--default\s+\S+|get)\s+)*["']?core\.hookspath["')]*$/i.test(c)
    && !/^(?:--local\s+)?core\.hookspath\s+\.claude\/git-hooks$/i.test(c);
}

/** Respuesta a una orden: null o [decisión, motivo, tramo que la provoca]. */
function comando(cmd, cwd) {
  const t = cmd.replace(MENSAJE, '$1x'), s = sinTexto(t), v = [];
  for (const [, n, x] of s.matchAll(/(?:^|[\s;&(])\$?(\w+)(?:=|\s=\s)("[^"]*"|'[^']*'|[^\s;&|]+)/g)) { // si cambia de valor, no me fío de ninguno
    const k = n.toLowerCase(), valor = x.replace(/^["']|["']$/g, ''); PROPIAS[k] = k in PROPIAS && PROPIAS[k] !== valor ? `$${n}` : valor;
  }
  if (A_MANO.test(s)) return [...SELLO, s];
  if (PROPIOS.test(cmd)) return null;
  const di = (r, tramo) => { if (r) v.push([r[0], r[1], tramo]); };
  if (/\bgit\b/i.test(s)) {
    if (/--no-veri/.test(s) || /\bcommit\b[^;&|]*\s-[a-z]*n[a-z]*(?=["'\s]|$)/.test(s)) di(['deny', 'Los commits no se guardan sin la revisión de claves: arregla lo que frena.'], 'git commit');
    if (/GIT_CONFIG_/i.test(s)) di(['deny', 'La revisión de claves de Git no se desvía ni se apaga.'], 'git config');
  }
  if (LLAMA_N8N.test(t) && RED.test(t)) di(['deny', 'Llamaría a n8n por la terminal, sin la guardia. Usa las herramientas de n8n.'], t);
  if (/n8n-mcp(?:@|["'\s]|$)/i.test(t) && /\bnpx\b|npx-cli/i.test(t)) di(['deny', 'Arrancaría otro n8n-mcp fuera de la guardia.'], 'npx');

  /** Recorre las órdenes sabiendo en qué carpeta se ejecuta cada una. */
  const recorrer = (texto, hacer) => {
    let dir = absoluta(cwd, cwd);
    for (const tramo of texto.split(/&&|\|\||;|\n|\|/).filter((x) => x.trim())) {
      const cd = tramo.match(/^[\s({]*(?:cd|chdir|set-location|sl|pushd|push-location)\s+(?:-(?:literal)?path\s+)?["']?([^"']+?)["']?\s*$/i);
      if (cd) dir = absoluta(cd[1], dir); else hacer(tramo, dir);
    }
  };
  recorrer(s, (tramo, dir) => {
    if (desvia(tramo)) di(['deny', 'La revisión de claves de Git no se desvía ni se apaga.'], tramo);
    if (DESCARTA.test(tramo)) di(['ask', 'Descarta cambios guardados o sin guardar: puede perderse trabajo.'], tramo);
    const git = tramo.match(/^[\s({&]*["']?(?:[^\s"']*[\\/])?git(?:\.exe)?["']?((?:\s+-[cC]\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--\S+)*)\s+([a-z-]+)/i);
    if (git && !GIT_LEE.test(git[2])) {
      const C = git[1].match(/\s-C\s+(?:"([^"]*)"|'([^']*)'|(\S+))/), en = C ? absoluta(C[1] ?? C[2] ?? C[3], dir) : dir;
      if (/^(?:agente|fuera)$/.test(zona(en))) di(AVISOS[zona(en)], tramo);
    }
    for (const [p, borra] of destinos(tramo, dir)) {
      const z = zona(p);
      if (z === 'sellada') di(SELLO, tramo);
      else if (AVISOS[z]) di(AVISOS[z], tramo);
      else if (borra && z === 'trabajo') di(['ask', 'Borra archivos del proyecto.'], tramo);
    }
  });
  // Un programa escrito en la propia orden, entre comillas o en varias líneas: si escribe algo y nombra una barrera, pregunta
  for (const x of [...[...t.matchAll(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n([\s\S]*?)\n\s*\2(?=\s|$)/g)].map((m) => m[3]), ...t.match(/@'\r?\n[\s\S]*?\n'@|"(?:\\.|[^"\\])*"|'[^']*'/g) ?? []]) {
    if (CODIGO.test(x) && (x.match(NUESTRAS) ?? []).some((r) => /^(?:sellada|protegida)$/.test(zona(resolve(RAIZ, r))))) di(AVISOS.protegida, 'node');
  }
  // Y, en la misma línea, cualquier ruta que nombre
  recorrer(t, (tramo, dir) => {
    if (!CODIGO.test(tramo)) return;
    for (const p of [...partir(tramo).filter((x) => !/^\/dev\//.test(x)).map((x) => absoluta(x, dir)), ...(tramo.match(NUESTRAS) ?? []).map((x) => resolve(dir, x))]) {
      const z = zona(p);
      if (z === 'sellada') di(SELLO, tramo); else if (AVISOS[z]) di(AVISOS[z], tramo);
    }
  });
  return v.find((x) => x[0] === 'deny') ?? v[0] ?? null;
}

/** Para el registro: el programa y, en git y gh, la orden. Solo nombres conocidos: nunca rutas, textos ni valores. */
const PROGRAMAS = new RegExp(`^(?:${VERBOS.split('|sed')[0]}|sed|cat|echo|printf|grep|find|xargs|perl|npm|npx|node|python3?|py|curl|wget|bash|sh|cmd|powershell|pwsh|invoke-restmethod|invoke-webrequest|irm|iwr)$`);
function resumen(tramo = '') {
  const [a = '', b = ''] = tramo.trim().replace(/^(?:[({&]\s*|\w+=\S*\s+)+/, '').replace(/^(git(?:\.exe)?)(?:\s+-[cC]\s+(?:"[^"]*"|\S+))+/i, '$1').toLowerCase().split(/\s+/);
  const p = a.replace(/\.exe$/, '');
  if (/^(?:git|gh)$/.test(p)) return /^[a-z-]{2,14}$/.test(b) ? `${p} ${b}` : p;
  return PROGRAMAS.test(p) ? p : 'otra';
}

let crudo = '';
for await (const t of process.stdin) crudo += t;
const d = JSON.parse(crudo.replace(/^\uFEFF/, '')); // si no se entiende, falla y onFailure bloquea
const e = d.tool_input ?? {}, cwd = d.cwd || RAIZ, terminal = /^(?:Bash|PowerShell)$/.test(d.tool_name);
if (d.hook_event_name === 'PostToolUse') { if (!terminal) recordar(d, rutaDe(e, cwd)); process.exit(0); }
const r = terminal ? comando(String(e.command ?? ''), cwd) : archivo(e, cwd, d.session_id);
if (r) {
  anotar(r[0] === 'deny' ? 'bloqueo' : 'pregunta', d.tool_name, r[1], terminal ? resumen(r[2]) : '');
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: r[0], permissionDecisionReason: `[guardia-archivos] ${r[1]}` } }));
}
