#!/usr/bin/env node
// Tokens de las sesiones de esta carpeta, leídos de los contadores de Claude Code. Nunca lee el contenido.
//   node .claude/herramientas/medir.mjs [--sesiones=8]
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { RAIZ } from '../hooks/comun.mjs';
const POR = Number(process.argv.find((x) => x.startsWith('--sesiones='))?.split('=')[1] ?? 8);
const base = join(homedir(), '.claude', 'projects'), nombre = RAIZ.replace(/[^a-z0-9]/gi, '-').toLowerCase();
const dir = existsSync(base) && readdirSync(base).find((d) => d.toLowerCase() === nombre);
if (!dir) { console.log('No hay sesiones de esta carpeta.'); process.exit(); }
async function sesion(f) {
  const s = { inicio: 0, max: 0, salida: 0, turnos: 0 }; let ultimo = '';
  for await (const l of createInterface({ input: createReadStream(f) })) {
    if (!l.includes('"cache_read_input_tokens"')) continue;
    let e; try { e = JSON.parse(l); } catch { continue; }
    const u = e.message?.usage; if (!u || e.isSidechain) continue;
    const c = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0); if (!c) continue;
    s.inicio ||= c; s.max = Math.max(s.max, c);
    if (e.message.id !== ultimo) { s.turnos++; s.salida += u.output_tokens ?? 0; ultimo = e.message.id; }
  }
  return s;
}
const fs = readdirSync(join(base, dir)).filter((f) => f.endsWith('.jsonl')).map((f) => join(base, dir, f)).map((f) => ({ f, t: statSync(f).mtime })).sort((a, b) => b.t - a.t).slice(0, POR);
const k = (n) => `${Math.round(n / 1000)}k`;
console.log('| Sesión | Al empezar | Máximo | Escrito | Turnos |\n|---|---|---|---|---|');
for (const [i, s] of (await Promise.all(fs.map((x) => sesion(x.f)))).entries()) if (s.turnos > 2) console.log(`| ${fs[i].t.toISOString().slice(0, 16)} | ${k(s.inicio)} | ${k(s.max)} | ${k(s.salida)} | ${s.turnos} |`);
