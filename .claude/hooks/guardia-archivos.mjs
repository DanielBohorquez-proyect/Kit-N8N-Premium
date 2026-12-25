// Hook PreToolUse para Edit, Write, NotebookEdit, Bash y PowerShell.
// Pregunta antes de tocar las barreras o borrar trabajo. Bloquea falsificar recibos, saltarse gitleaks y llamar a n8n fuera de su guardia.
// Los patrones de terminal son una ayuda contra errores y atajos, no una garantía.
import { homedir } from 'node:os';
import { relative, resolve } from 'node:path';
import { RAIZ, anotar, tieneClave } from './comun.mjs';

const deBash = (p) => String(p).replace(/^\/([a-z])(?=\/|$)/i, '$1:');
const plano = (p) => p.replace(/\\/g, '/').toLowerCase();
const PROTEGIDAS = /^(?:\.claude\/(?:hooks|herramientas|git-hooks)(?:\/|$)|\.claude\/(?:settings[\w.]*\.json|guardia\.json)$|\.mcp\.json$|\.gitleaks|\.git(?:\/|$)|(?:system-ai|clientes\/[^/]+)\/guardia\.json$)/;
const SELLADAS = /^(?:\.claude\/cache(?:\/|$)|(?:system-ai|clientes\/[^/]+)\/recibos(?:\/|$))/;
const TRABAJO = /^(?:clientes|system-ai|comun|\.claude)(?:\/|$)/;
const GLOBAL = plano(resolve(homedir(), '.claude'));

/** sellada | protegida | trabajo | '' según la ruta. */
function zona(ruta, cwd) {
  const p = resolve(deBash(cwd), deBash(ruta));
  const g = plano(p);
  if (g.startsWith(`${GLOBAL}/hooks`) || g.startsWith(`${GLOBAL}/settings`)) return 'protegida';
  const r = plano(relative(RAIZ, p));
  if (r.startsWith('..') || /^[a-z]:/.test(r)) return '';
  return SELLADAS.test(r) ? 'sellada' : PROTEGIDAS.test(r) ? 'protegida' : TRABAJO.test(r) ? 'trabajo' : '';
}
const SELLO = ['deny', 'Los recibos y el registro solo los escriben sus programas: a mano no probarían nada.'];
const AVISO = ['ask', 'Cambia las propias barreras, ajustes o permisos del asistente. Acepta solo si lo has pedido o aprobado.'];
const LLAMA_N8N = /N8N_API_KEY|N8N_MCP_ACCESS_TOKEN|X-N8N-API-KEY|loadEnvFile|cargarEntorno|--env-file|\/api\/v1\/(?:workflows|credentials|executions|data-tables)|\/mcp-server\//i;

function archivo(e, cwd) {
  const z = zona(e.file_path ?? e.notebook_path ?? '.', cwd);
  const texto = [e.content, e.new_string, e.new_source, ...(e.edits ?? []).map((x) => x.new_string)].filter(Boolean).join('\n');
  if (z === 'sellada') return SELLO;
  if (tieneClave(texto)) return ['deny', 'El texto lleva lo que parece una clave. Va en una credencial de n8n o en el archivo de claves, nunca en un archivo del proyecto.'];
  if (z === 'protegida') return AVISO;
  if (/\.(?:m?js|cjs|ts|py|ps1|sh|bat|cmd)$/i.test(e.file_path ?? '') && LLAMA_N8N.test(texto)) return ['ask', 'Es un programa que podría llamar a n8n sin pasar por la guardia.'];
  return null;
}

const BORRA = /(?:^|[\s;&|(])(?:rm|rmdir|del|erase|rd|ri|remove-item|unlink|shred)\s/i;
const ESCRIBE = /(?:^|[\s;&|(])(?:set-content|add-content|out-file|move-item|new-item|rename-item|clear-content|copy-item|mv|move|cp|copy|tee|touch|ln|install|dd)\s|\bsed\s+(?:-\S+\s+)*-\w*i|\bperl\s+-\w*i|(?:^|[\s\d])>>?\s*(?![&$]|\/dev\/null)["']?[^\s&|;]|writeFile|appendFile|\bopen\([^)]*['"][wa]/i;
const RED = /\b(?:curl|wget|invoke-restmethod|invoke-webrequest|irm|iwr|node|python3?|py|deno|bun|npx|powershell|pwsh)\b|fetch\s*\(/i;
const PROPIOS = /^\s*node\s+(?:--no-warnings\s+)?["']?(?:\.\/)?\.claude\/(?:herramientas|hooks)\/[\w-]+\.mjs["']?(?:\s+[^;&|<>`$]*)?$/;
// Rutas del comando, sueltas o entre comillas
const rutas = (t) => (t.match(/"[^"]*"|'[^']*'|[^\s;&|<>()]+/g) ?? []).map((x) => x.replace(/^["']|["']$/g, '')).filter((x) => x && !x.startsWith('-'));

function comando(cmd, cwd) {
  if (PROPIOS.test(cmd)) return null;
  // El mensaje de un commit y un heredoc que va a un archivo son texto, no órdenes
  const t = cmd.replace(/\s-m\s*(?:@'[\s\S]*?'@|@"[\s\S]*?"@|"(?:\\.|[^"])*"|'[^']*')/g, ' -m x');
  if (/\bgit\b/i.test(t)) {
    if (/--no-verify/.test(t) || /\bcommit\b[^;&|]*\s-[a-z]*n[a-z]*(?=\s|$)/.test(t)) return ['deny', 'Los commits no se guardan sin la revisión de claves: arregla lo que frena.'];
    if (/GIT_CONFIG_|core\.hookspath/i.test(t) && !/config\s+(?:--local\s+)?--get\s+core\.hookspath\s*$/i.test(t.trim())
      && !/config\s+(?:--local\s+)?core\.hookspath\s+\.claude\/git-hooks\s*$/i.test(t.trim())) return ['deny', 'La revisión de claves de Git no se desvía ni se apaga.'];
    if (/\bgit\b[^;&|]*\b(?:reset\s+--hard|clean\s+-|restore\b|checkout\s+(?:\S+\s+)?--(?:\s|$)|stash\s+(?:drop|clear)|branch\s+-D|filter-branch|reflog\s+expire)/.test(t)) return ['ask', 'Descarta cambios guardados o sin guardar: puede perderse trabajo.'];
  }
  if (LLAMA_N8N.test(t) && RED.test(t)) return ['deny', 'Llamaría a n8n por la terminal, sin la guardia. Usa las herramientas de n8n.'];
  if (/n8n-mcp(?:@|["'\s]|$)/i.test(t) && /\bnpx\b|npx-cli/i.test(t)) return ['deny', 'Arrancaría otro n8n-mcp fuera de la guardia.'];
  const borra = BORRA.test(t), escribe = borra || ESCRIBE.test(t);
  if (!escribe) return null;
  let dir = cwd;
  for (const tramo of t.split(/&&|\|\||;|\n|\|/)) {
    const cd = tramo.match(/^\s*(?:cd|set-location|sl|pushd)\s+["']?([^"']+?)["']?\s*$/i);
    if (cd) { dir = resolve(deBash(dir), deBash(cd[1])); continue; }
    if (!BORRA.test(` ${tramo}`) && !ESCRIBE.test(` ${tramo}`)) continue;
    // Copiar DESDE una carpeta es leer: solo cuenta el destino. En el resto, cualquier ruta nombrada.
    const copia = /^\s*(?:cp|copy|copy-item)\s/i.test(tramo);
    const todas = rutas(tramo); const mira = copia ? todas.slice(-1) : todas;
    const dentro = tramo.match(/(?:\.claude|SYSTEM-AI|CLIENTES|comun|\.mcp\.json|\.git)[\w\\/.\-]*/gi) ?? []; // dentro de código: node -e "writeFile('…')"
    const z = new Set([...mira, ...(copia ? [] : dentro)].map((r) => zona(r, dir)));
    if (z.has('sellada')) return SELLO;
    if (z.has('protegida')) return AVISO;
    if (BORRA.test(` ${tramo}`) && z.has('trabajo')) return ['ask', 'Borra archivos del proyecto.'];
  }
  return null;
}

let crudo = '';
for await (const t of process.stdin) crudo += t;
const d = JSON.parse(crudo.replace(/^\uFEFF/, '')); // si no se entiende, falla y onFailure bloquea
const e = d.tool_input ?? {}, cwd = d.cwd || RAIZ;
const r = /^(?:Bash|PowerShell)$/.test(d.tool_name) ? comando(String(e.command ?? ''), cwd) : archivo(e, cwd);
if (r) {
  anotar(r[0] === 'deny' ? 'bloqueo' : 'pregunta', d.tool_name, r[1]);
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: r[0], permissionDecisionReason: `[guardia-archivos] ${r[1]}` } }));
}
