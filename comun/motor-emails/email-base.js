// MOTOR DE CORREOS. Se pega tal cual en un nodo Code de n8n, con la marca delante.
// Solo HTML compatible con Gmail y Outlook (tablas y estilos en línea, sin JavaScript).
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const url = (u) => (/^https:\/\//.test(u ?? '') ? esc(u) : '#');
const F = "font-family:Arial,Helvetica,sans-serif;";
const T = "role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"";
const TONO = { ok: ['#15803d', '#f0fdf4'], aviso: ['#b45309', '#fffbeb'], mal: ['#b91c1c', '#fef2f2'], neutro: ['#555555', '#f7f7f7'] };

const logo = (m) => (m.logoUrl
  ? `<img src="${url(m.logoUrl)}" alt="${esc(m.nombre)}" height="64" style="display:block;border:0;margin:0 auto">`
  : `<div style="${F}font-size:30px;line-height:34px;font-weight:bold;letter-spacing:1px"><span style="color:${m.color}">${esc(m.nombreA)}</span><span style="color:#111111">${esc(m.nombreB)}</span></div>`
    + (m.lema ? `<div style="${F}font-size:10px;letter-spacing:2px;color:#555555;padding-top:4px">${esc(m.lema)}</div>` : ''));

const boton = (m, texto, enlace) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:4px"><tr><td bgcolor="${m.color}" style="border-radius:8px"><a href="${url(enlace)}" target="_blank" style="${F}display:inline-block;padding:12px 22px;font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none">${esc(texto)}</a></td></tr></table>`;

// estado: { tono, titulo, texto }
const banner = (e) => { const [c, f] = TONO[e.tono] ?? TONO.neutro; return `<tr><td style="padding:24px 28px 8px"><table ${T}><tr><td bgcolor="${f}" style="border-left:6px solid ${c};border-radius:8px;padding:18px 20px"><div style="${F}font-size:20px;font-weight:bold;color:${c}">${esc(e.titulo)}</div><div style="${F}font-size:14px;line-height:21px;color:#444444;padding-top:6px">${esc(e.texto)}</div></td></tr></table></td></tr>`; };

// tarjetas: [{ valor, etiqueta, tono }] (máximo 4)
const tarjetas = (ts) => `<tr><td style="padding:12px 22px"><table ${T}><tr>${ts.slice(0, 4).map((t) => { const [c, f] = TONO[t.tono] ?? TONO.neutro; return `<td width="${Math.floor(100 / Math.min(ts.length, 4))}%" style="padding:6px" valign="top"><table ${T}><tr><td align="center" bgcolor="${f}" style="border-radius:10px;border-top:4px solid ${c};padding:16px 4px"><div style="${F}font-size:30px;line-height:34px;font-weight:bold;color:${c}">${esc(t.valor)}</div><div style="${F}font-size:11px;line-height:15px;color:#555555;padding-top:6px">${esc(t.etiqueta)}</div></td></tr></table></td>`; }).join('')}</tr></table></td></tr>`;

// seccion: { titulo, vacio, filas: [{ texto, detalle, tono, enlace, accion }] }
const seccion = (m, s) => `<tr><td style="padding:14px 28px 4px"><div style="${F}font-size:16px;font-weight:bold;color:${m.colorOscuro};border-bottom:2px solid ${m.color};padding-bottom:8px">${esc(s.titulo)}</div><table ${T}>${s.filas.length
  ? s.filas.map((f) => { const [c] = TONO[f.tono] ?? TONO.neutro; return `<tr><td style="${F}padding:12px 0;border-bottom:1px solid #eeeeee;font-size:14px;line-height:20px;color:#222222"><span style="color:${c};font-size:16px">&#9679;</span>&nbsp; <b>${esc(f.texto)}</b>${f.detalle ? `<br><span style="color:#666666;font-size:13px">${esc(f.detalle)}</span>` : ''}</td><td align="right" style="${F}padding:12px 0;border-bottom:1px solid #eeeeee;white-space:nowrap">${f.enlace ? `<a href="${url(f.enlace)}" target="_blank" style="font-size:13px;font-weight:bold;color:${m.color};text-decoration:none">${esc(f.accion ?? 'Abrir')} &rarr;</a>` : ''}</td></tr>`; }).join('')
  : `<tr><td style="${F}padding:12px 0;font-size:14px;color:#15803d">&#10003;&nbsp; ${esc(s.vacio ?? 'Nada que revisar')}</td></tr>`}</table></td></tr>`;

// c: { asuntoCorto, resumen, estado, tarjetas, secciones, botones, pie }
function renderEmail(m, c) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;padding:0;background:#f2f2f4"><div style="display:none;max-height:0;overflow:hidden">${esc(c.resumen)}</div><table ${T} bgcolor="#f2f2f4"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:620px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3e3e6">`
    + `<tr><td bgcolor="${m.color}" style="height:6px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td align="center" style="padding:26px 20px 20px">${logo(m)}</td></tr>`
    + `<tr><td align="center" bgcolor="${m.color}" style="padding:18px 20px"><div style="${F}font-size:20px;font-weight:bold;color:#ffffff">${esc(c.asuntoCorto)}</div><div style="${F}font-size:13px;color:#f3dede;padding-top:4px">${esc(c.subtitulo ?? '')}</div></td></tr>`
    + (c.estado ? banner(c.estado) : '') + (c.tarjetas?.length ? tarjetas(c.tarjetas) : '') + (c.secciones ?? []).map((s) => seccion(m, s)).join('')
    + (c.botones?.length ? `<tr><td align="center" style="padding:24px 20px">${c.botones.map((b) => boton(m, b.texto, b.enlace)).join('')}</td></tr>` : '')
    + `<tr><td align="center" bgcolor="${m.colorOscuro}" style="${F}padding:18px 20px;font-size:12px;line-height:18px;color:#e9d5d5">${esc(c.pie ?? '')}<br><b style="color:#ffffff">${esc(m.nombre)}</b>${m.lema ? ` &middot; ${esc(m.lema)}` : ''}</td></tr></table></td></tr></table></body></html>`;
}
