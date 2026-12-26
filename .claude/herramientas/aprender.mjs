#!/usr/bin/env node
// Resume lo anotado desde la última revisión: qué se repite y qué lecciones sobran. Solo propone; decide el usuario.
//   node .claude/herramientas/aprender.mjs [--marcar]     (--marcar: ya revisado)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, EVENTOS, RAIZ } from '../hooks/comun.mjs';

const MARCA = join(CACHE, 'revisado.txt'), MALO = /^(bloqueo|fallo|devuelto|recibo-negado|commit-frenado|prueba-error)$/;
const lineas = () => (existsSync(EVENTOS) ? readFileSync(EVENTOS, 'utf8').split('\n').filter(Boolean) : []);
const nuevos = () => lineas().slice(existsSync(MARCA) ? Number(readFileSync(MARCA, 'utf8')) || 0 : 0).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const agrupar = (es) => Object.entries(es.reduce((m, e) => { const k = `${e.tipo} · ${e.h}${e.que && /^(?:Bash|PowerShell)$/.test(e.h) ? ` (${e.que})` : ''} · ${e.regla}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
export const repetidos = () => agrupar(nuevos().filter((e) => MALO.test(e.tipo))).filter(([, n]) => n >= 2);

if (process.argv[1]?.endsWith('aprender.mjs')) {
  if (process.argv.includes('--marcar')) { writeFileSync(MARCA, String(lineas().length)); console.log('Revisado.'); }
  else {
    const es = nuevos(), cuenta = (t) => es.filter((e) => e.tipo === t).length, malos = agrupar(es.filter((e) => MALO.test(e.tipo)));
    console.log(`${es.length} sucesos · permitidos ${cuenta('permitido')}, ventanas ${cuenta('pregunta')}, bloqueos ${cuenta('bloqueo')}, fallos ${cuenta('fallo')} · recibos ${cuenta('recibo-ok')}, negados ${cuenta('recibo-negado')} · revisiones devueltas ${cuenta('devuelto')}`);
    const ver = (t, l) => l.length && console.log(t + l.map(([k, n]) => `\n- ×${n} ${k}`).join(''));
    ver('Repetido (pasa a prueba, hook o paso de skill):', malos.filter(([, n]) => n >= 2).slice(0, 6));
    ver('Una vez (lección solo si puede volver):', malos.filter(([, n]) => n === 1).slice(0, 5));
    ver('Ventanas repetidas (¿aportan o estorban?):', agrupar(es.filter((e) => e.tipo === 'pregunta')).filter(([, n]) => n >= 5).slice(0, 4));
    const f = join(RAIZ, 'comun', 'docs', 'falsos-positivos.md'), hoy = new Date().toISOString().slice(0, 10);
    const cad = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter((l) => { const x = l.match(/\|\s*(\d{4}-\d\d-\d\d)/)?.[1]; return x && x < hoy; }) : [];
    if (cad.length) console.log(`Falsos positivos caducados: ${cad.length}. Recompruébalos o quítalos.`);
  }
}
