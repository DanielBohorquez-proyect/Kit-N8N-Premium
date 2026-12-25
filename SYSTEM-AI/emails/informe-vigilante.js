const DIA = 86400000, LIMITE = 250, BASE = 'https://n8n.ejemplo.com';
const ahora = Date.now();
const leer = (n) => $(n).all().map(i => i.json).filter(x => x.id);
const workflows = leer('n8n - Obtener Workflows Activos');
const ejecuciones = leer('n8n - Obtener Ejecuciones Recientes');
const errores = leer('n8n - Obtener Fallos Recientes');
const estable = $input.first()?.json?.stable ?? 'no comprobado';
const nombre = new Map(workflows.map(w => [w.id, w.name]));
const fecha = (e) => Date.parse(e.startedAt ?? e.createdAt);
// ¿La lista llega al límite sin cubrir los días necesarios?
const parcial = (l, dias) => l.length >= LIMITE && Math.min(...l.map(fecha)) > ahora - dias * DIA;
const fallosParciales = parcial(errores, 7), ejecParciales = parcial(ejecuciones, 8);

// Las ejecuciones manuales (pruebas) no cuentan como fallos ni como funcionamiento real
const porId = new Map();
for (const e of [...errores, ...ejecuciones]) if (e.mode !== 'manual' && ['error', 'crashed'].includes(e.status)) porId.set(e.id, e);
const fallos = {};
for (const e of porId.values()) if (ahora - fecha(e) <= 7 * DIA) fallos[e.workflowId] = (fallos[e.workflowId] ?? 0) + 1;
const ultima = {};
for (const e of ejecuciones) if (e.mode !== 'manual' && !(ultima[e.workflowId] >= fecha(e))) ultima[e.workflowId] = fecha(e);

const PROG = ['scheduleTrigger', 'cron', 'interval'].map(n => 'n8n-nodes-base.' + n);
const tiene = (w, tipos) => (w.nodes ?? []).some(n => tipos.includes(n.type) && !n.disabled);
const sinEjecutar = ejecParciales ? [] : workflows.filter(w => tiene(w, PROG) && w.name !== $workflow.name && (!ultima[w.id] || ahora - ultima[w.id] > 8 * DIA));
const sinGestor = workflows.filter(w => !w.settings?.errorWorkflow && !tiene(w, ['n8n-nodes-base.errorTrigger']));
const sinDatos = workflows.length === 0;
const totalFallos = Object.values(fallos).reduce((a, b) => a + b, 0);

const avisos = [];
if (sinDatos) avisos.push('No se ha podido leer ningún workflow activo. Revisa la credencial de n8n.');
if (fallosParciales) avisos.push('Hay más fallos de los que se pueden leer.');
if (ejecParciales) avisos.push('No se han podido comprobar los programados sin ejecutarse.');
const problemas = Object.keys(fallos).length + sinEjecutar.length + sinGestor.length + avisos.length;
const grave = sinDatos || totalFallos > 0;
const enlace = (id) => `${BASE}/workflow/${id}`;
const dia = (t) => DateTime.fromMillis(t).setZone('Europe/Madrid').setLocale('es').toFormat("d 'de' LLLL, HH:mm");

const contenido = {
  asuntoCorto: 'Vigilante Semanal de n8n',
  subtitulo: DateTime.now().setZone('Europe/Madrid').setLocale('es').toFormat("cccc, d 'de' LLLL 'de' yyyy"),
  resumen: problemas ? `${problemas} asunto(s) por revisar` : 'Todo en orden esta semana',
  estado: grave ? { tono: 'mal', titulo: 'Requiere tu atención', texto: avisos.join(' ') || 'Algún workflow ha fallado en los últimos 7 días.' }
    : problemas ? { tono: 'aviso', titulo: 'Hay algo por revisar', texto: avisos.join(' ') || 'Sin fallos, pero con mejoras o comprobaciones pendientes.' }
    : { tono: 'ok', titulo: 'Todo en orden', texto: 'Ningún fallo en los últimos 7 días y todo se ejecutó cuando tocaba.' },
  tarjetas: [
    { valor: workflows.length, etiqueta: 'Workflows activos', tono: sinDatos ? 'mal' : 'neutro' },
    { valor: totalFallos, etiqueta: 'Fallos en 7 días', tono: totalFallos ? 'mal' : 'ok' },
    { valor: ejecParciales ? '?' : sinEjecutar.length, etiqueta: 'Sin ejecutarse', tono: ejecParciales || sinEjecutar.length ? 'aviso' : 'ok' },
    { valor: sinGestor.length, etiqueta: 'Sin gestor de errores', tono: sinGestor.length ? 'aviso' : 'ok' },
  ],
  secciones: [
    { titulo: 'Fallos de la semana', vacio: 'Ningún fallo', filas: Object.entries(fallos).map(([id, n]) => ({ tono: 'mal', texto: nombre.get(id) ?? 'Workflow inactivo o archivado', detalle: `${n} fallo(s) en 7 días`, enlace: `${enlace(id)}/executions`, accion: 'Ver fallos' })) },
    { titulo: 'Programados que no se han ejecutado', vacio: ejecParciales ? 'No comprobado' : 'Todos se ejecutaron', filas: sinEjecutar.map(w => ({ tono: 'aviso', texto: w.name, detalle: ultima[w.id] ? `Última vez: ${dia(ultima[w.id])}` : 'Sin ejecuciones registradas', enlace: enlace(w.id) })) },
    { titulo: 'Activos sin gestor de errores', vacio: 'Todos protegidos', filas: sinGestor.map(w => ({ tono: 'aviso', texto: w.name, detalle: 'Si falla, no recibirás aviso', enlace: enlace(w.id), accion: 'Configurar' })) },
    { titulo: 'Tus workflows activos', vacio: 'Ninguno', filas: workflows.map(w => ({ tono: fallos[w.id] ? 'mal' : sinEjecutar.includes(w) ? 'aviso' : 'ok', texto: w.name, detalle: tiene(w, ['n8n-nodes-base.errorTrigger']) ? 'En guardia: actúa cuando algo falla' : ultima[w.id] ? `Última ejecución: ${dia(ultima[w.id])}` : 'Sin ejecuciones recientes', enlace: enlace(w.id) })) },
  ],
  botones: [{ texto: 'Abrir n8n', enlace: BASE }, { texto: 'Ver ejecuciones', enlace: `${BASE}/home/executions` }],
  pie: `Informe automático. Solo avisa, no modifica nada. Última versión estable de n8n: ${estable}.`,
};
return [{ json: { problemas, asunto: (fallosParciales || ejecParciales ? '[PARCIAL] ' : '') + (problemas ? `n8n: ${problemas} asunto(s) por revisar` : 'n8n: semana sin incidencias'), html: renderEmail(MARCA, contenido) } }];
