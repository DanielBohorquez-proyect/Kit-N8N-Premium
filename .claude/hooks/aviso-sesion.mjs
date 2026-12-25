// Hook UserPromptSubmit: avisa cuando la conversación pesa mucho, porque cada mensaje vuelve a pagar todo lo anterior.
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, guardarJson, leerJson } from './comun.mjs';
const PRIMERO = 150_000, CADA = 75_000;
let c = ''; for await (const t of process.stdin) c += t;
try {
  const d = JSON.parse(c), fd = openSync(d.transcript_path, 'r'), n = Math.min(fstatSync(fd).size, 400_000), b = Buffer.alloc(n);
  readSync(fd, b, 0, n, fstatSync(fd).size - n); closeSync(fd);
  const u = b.toString('utf8').split('\n').reverse().map((l) => { try { const e = JSON.parse(l); return !e.isSidechain && e.message?.usage; } catch { return null; } }).find(Boolean);
  const total = u ? (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) : 0;
  const escalon = total < PRIMERO ? 0 : 1 + Math.floor((total - PRIMERO) / CADA), f = join(CACHE, 'sesion.json'), a = leerJson(f, {});
  if (escalon && (a.id !== d.session_id || escalon > a.escalon)) {
    guardarJson(f, { id: d.session_id, escalon });
    const m = `Sesión larga: ${Math.round(total / 1000)}k tokens de contexto.`;
    process.stdout.write(JSON.stringify({ systemMessage: `${m} Conviene cerrar esta fase y usar /clear.`, hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: `${m} Al cerrar la minifase, guarda en el estado lo hecho y el siguiente paso, y recomienda /clear. No interrumpas lo que esté a medias.` } }));
  }
} catch { /* un aviso nunca estorba */ }
