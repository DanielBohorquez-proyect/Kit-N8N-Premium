// Hook PreToolUse: aplica la regla de autonomía sobre n8n.
// Criterio del usuario (2026-12-01): lo que pide directamente se hace sin preguntar.
// Pregunta al borrar, en cambios grandes, al restaurar, con credenciales y si algo llegaría a terceros.
// Si no puede comprobarlo, pregunta.
// Nunca imprime la clave: solo la usa para consultar la API de n8n.
import { join } from 'node:path';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { VERBO, comoObjeto, corto, describir, huella as huellaLlamada } from './describir-n8n.mjs';
import { RAIZ, CACHE, anotar, api, cargarEntorno, copiar, empresaDe, empresas, externos, huella, mezclas, pruebaDe, publicado, recibo, recibos, referencias, tieneClave, todos, verWorkflow, vigente } from './comun.mjs';

let herramientaActual = '';

// Resumen para explicar-permiso, por si sale una ventana aunque aquí se permita. Se borra a los 10 minutos.
function guardarResumen(herramienta, e) {
  try {
    const d = join(CACHE, 'permisos');
    mkdirSync(d, { recursive: true });
    for (const f of readdirSync(d)) if (Date.now() - statSync(join(d, f)).mtimeMs > 600000) rmSync(join(d, f), { force: true });
    writeFileSync(join(d, `${huellaLlamada(herramienta, e)}.txt`), resumen);
  } catch { /* sin caché: sale sin el nombre */ }
}

let resumen = ''; // qué se va a hacer y en qué workflow, para la ventana de permiso

const responder = (decision, motivo) => {
  anotar({ allow: 'permitido', ask: 'pregunta', deny: 'bloqueo' }[decision], herramientaActual, motivo, resumen);
  process.stdout.write(JSON.stringify({
    systemMessage: `n8n | ${resumen || motivo}`, // siempre: la ventana puede salir aunque el hook permita
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: decision,
      permissionDecisionReason: decision === 'allow' ? `${resumen ? `${resumen}
` : ''}[guardia-n8n] ${motivo}` : `${resumen ? `${resumen}\n${decision === 'deny' ? 'Por qué lo bloqueo' : 'Por qué pregunto'}: ` : '[guardia-n8n] '}${motivo}`,
    },
  }));
};
const permitir = (m) => responder('allow', m);
const preguntar = (m) => responder('ask', m);
const denegar = (m) => responder('deny', m);

// Herramientas de solo lectura: el hook no opina (decide settings.json).
const LECTURA = new Set([
  'n8n_get_workflow', 'n8n_list_workflows', 'n8n_health_check',
  'n8n_validate_workflow', 'n8n_audit_instance', 'n8n_list_catalog',
]);

// Devuelve null si editar es seguro, o el motivo para preguntar.
async function riesgoAlEditar(id) {
  if (!id) return 'no se indica qué workflow se edita';
  const lista = await todos();
  const porId = new Map(lista.map((w) => [w.id, w]));
  const w = porId.get(id);
  if (!w) return 'no se encuentra el workflow en n8n';
  if (publicado(w)) return `"${w.name}" está ACTIVO`;
  const vistos = new Set();
  const cola = lista.filter(publicado).map((x) => ({ w: x, raiz: x.name }));
  while (cola.length) {
    const { w: actual, raiz } = cola.pop();
    for (const ref of referencias(actual)) {
      if (ref === id) return `"${w.name}" lo usa el workflow activo "${raiz}"`;
      if (ref.includes('{{')) return `"${raiz}" llama a un workflow mediante una expresión: no puedo descartar que dependa de este`;
      if (!vistos.has(ref) && porId.has(ref)) { vistos.add(ref); cola.push({ w: porId.get(ref), raiz }); }
    }
  }
  return null;
}

// ¿Una ejecución real llegaría a personas o servicios externos? (.claude/guardia.json: correos propios)
const MENSAJERIA = /evolution|whatsapp|telegram|twilio|slack|discord|blotato|facebook|instagram|linkedin|twitter|mailchimp|sendgrid|mailjet|brevo|sendInBlue|messageBird|vonage|microsoftTeams/i;
const CODIGO_ESCRIBE = /method\s*:\s*['"`](POST|PUT|PATCH|DELETE)/i;
function correosPropios() {
  try { return JSON.parse(readFileSync(join(RAIZ, '.claude', 'guardia.json'), 'utf8')).correosPropios ?? []; } catch { return []; }
}
async function riesgoDeEnvio(id, pinData) {
  if (!id) return 'no se indica el workflow';
  const w = await verWorkflow(id);
  const fijados = new Set(Object.keys(pinData ?? {}));
  const propios = correosPropios().map((c) => c.toLowerCase());
  for (const n of w.nodes ?? []) {
    if (n.disabled || fijados.has(n.name) || /trigger|webhook|stickyNote/i.test(n.type)) continue;
    const p = n.parameters ?? {};
    if (MENSAJERIA.test(n.type)) return `"${corto(n.name, 40)}" enviaría mensajes o publicaría`;
    if (/gmail|emailSend|outlook/i.test(n.type)) {
      const a = String(p.sendTo ?? p.toEmail ?? p.toRecipients ?? '');
      const lectura = /^(get|getAll)$/.test(p.operation ?? '');
      if (!lectura && !(a && a.split(',').every((c) => propios.includes(c.trim().toLowerCase())))) return `"${corto(n.name, 40)}" enviaría un email que no es solo para ti`;
    }
    if (/\.httpRequest/.test(n.type) && !/^(GET|HEAD)$/i.test(p.method ?? 'GET')) return `"${corto(n.name, 40)}" escribe en un servicio externo`;
    if (n.type.endsWith('.code') && CODIGO_ESCRIBE.test(`${p.jsCode ?? ''}${p.pythonCode ?? ''}`)) return `el código de "${corto(n.name, 40)}" escribe en un servicio externo`;
    if (/executeCommand|\.ssh$|executeWorkflow$/.test(n.type)) return `"${corto(n.name, 40)}" puede tener efectos que no veo`;
  }
  return null;
}

// Cambio grande en un activo (o en algo que usa un activo)
async function cambioGrande(id, ops) {
  const riesgo = await riesgoAlEditar(id);
  if (!riesgo) return null;
  if (/no se (indica|encuentra)/.test(riesgo)) return riesgo;
  if (ops.some((o) => ['replaceConnections'].includes(o.type))) return `${riesgo} y se reemplazan todas las conexiones`;
  const w = await verWorkflow(id);
  const tocados = new Set();
  for (const o of ops) {
    const n = (w.nodes ?? []).find((x) => (o.nodeId && x.id === o.nodeId) || x.name === (o.nodeName ?? o.name));
    if (n) tocados.add(n.name);
    if (n && /trigger|webhook|cron|interval/i.test(n.type) && ['updateNode', 'patchNodeField', 'removeNode', 'disableNode'].includes(o.type)) {
      const solo = Object.keys(o.updates ?? {});
      if (!solo.length || solo.some((k) => !/^(position|notes|notesInFlow)/.test(k))) return `${riesgo} y cambia cuándo o cómo se dispara ("${corto(n.name, 40)}")`;
    }
    if (n && ['updateNode', 'patchNodeField'].includes(o.type) && /sendTo|toEmail|toRecipients/.test(JSON.stringify(o))) return `${riesgo} y cambia el destinatario de "${corto(n.name, 40)}"`;
  }
  if (tocados.size >= 8) return `${riesgo} y se modifican ${tocados.size} nodos`;
  return null;
}

async function editar(id, ok) {
  const riesgo = await riesgoAlEditar(id);
  return riesgo ? preguntar(`${riesgo}: es un cambio grande.`) : permitir(ok);
}

// --- Barreras de cliente -------------------------------------------------
// Operaciones que no cambian lo que hace el workflow
const INOCUAS = new Set(['activateWorkflow', 'deactivateWorkflow', 'moveToFolder', 'moveNode', 'addTag', 'removeTag', 'updateName', 'setNodeGroups']);
const soloMcp = (o) => o.type === 'updateSettings' && Object.keys(o.settings ?? {}).every((k) => k === 'availableInMCP');
const soloAspecto = (o) => o.type === 'updateNode' && Object.keys(o.updates ?? {}).length > 0 && Object.keys(o.updates).every((k) => /^(position|notes|notesInFlow)/.test(k));
const cambia = (o) => !INOCUAS.has(o.type) && !soloMcp(o) && !soloAspecto(o);

// Lo que un lote de operaciones añade, con forma de workflow, para comprobar si mezcla empresas
function loQueAnade(ops) {
  const nodes = [], settings = {};
  for (const o of ops) {
    if (o.type === 'addNode' && o.node) nodes.push(o.node);
    if (o.type === 'updateSettings') Object.assign(settings, o.settings);
    if (o.type === 'updateNode') {
      const n = { name: o.nodeName ?? o.nodeId };
      for (const [ruta, v] of Object.entries(o.updates ?? {})) {
        const pasos = ruta.split('.'); let en = n;
        for (const p of pasos.slice(0, -1)) en = (en[p] && typeof en[p] === 'object') ? en[p] : (en[p] = {});
        en[pasos.at(-1)] = v;
      }
      if (typeof n.parameters?.workflowId?.value === 'object') delete n.parameters.workflowId;
      nodes.push(n);
    }
  }
  return { nodes, settings };
}

const COMO_EDITAR = 'Está publicado y editarlo lo volvería a publicar sin probar. Opciones: despublicarlo, cambiarlo y sacar recibo; o probar un duplicado y aplicar aquí esa misma versión con n8n_update_full_workflow.';

/** Motivo para bloquear una edición, o null. `contenido` es el resultado completo, si se conoce. */
async function frenoAlEditar(w, emp, todas, anadido, { altera = true, contenido = null, nombreNuevo } = {}) {
  if (nombreNuevo && empresaDe({ name: nombreNuevo }, todas) !== empresaDe({ name: w.name }, todas) && emp && !emp.propia) return `Cambiar el nombre a "${corto(nombreNuevo, 40)}" lo sacaría de ${emp.nombre}.`;
  const malo = await mezclas(anadido, emp, todas);
  if (malo.length) return `Mezcla empresas: ${malo.slice(0, 3).join('; ')}.`;
  if (!emp || emp.propia || !altera || !publicado(w)) return null;
  if (vigente(recibo(emp, w.id))) return null; // publicado en pruebas, con el sí del usuario y caducidad
  if (contenido && recibos(emp).some((r) => r.tipo === 'completo' && r.huella === huella(contenido))) return null;
  return COMO_EDITAR;
}

async function publicar(w, emp, todas, ops) {
  if (!emp) return preguntar('No sé de qué empresa es: ninguna lo declara en su guardia.json ni tiene ficha.');
  if (emp.salud) return denegar(`${emp.nombre} trata datos de salud: no se publica en este n8n. Necesita su propia instancia.`);
  const r = recibo(emp, w.id);
  const malo = await mezclas(w, emp, todas, { publicar: !vigente(r) }); // en pruebas valen las cuentas de prueba
  if (malo.length) return denegar(`Mezcla empresas: ${malo.slice(0, 3).join('; ')}.`);
  if (ops.some(cambia)) return denegar('Publicar va en una llamada aparte: si el mismo lote cambia el flujo, lo publicado no es lo probado.');
  if (!r) return denegar('Falta el recibo de esta versión: pruebas, revisión y `node .claude/herramientas/recibo.mjs`.');
  if (r.tipo === 'prueba') {
    if (!vigente(r)) return denegar('El permiso de prueba ha caducado (24 h). Saca otro o el recibo completo.');
    return r.aceptado ? permitir('Publicación de prueba ya aceptada hoy por el usuario.') : preguntar(`PUBLICACIÓN DE PRUEBA de ${emp.nombre}, sin revisión completa. Vale 24 h y hay que despublicarlo al terminar.`);
  }
  if (r.huella !== huella(w)) return denegar('El recibo ha caducado: el flujo ha cambiado desde que se probó y revisó.');
  const sin = Object.keys(r.sin ?? {});
  return preguntar(`PUBLICAR para ${emp.nombre} con recibo del ${r.creado.slice(0, 10)}: ${Object.keys(r.casos).join(', ')} probados y revisión APTO${sin.length ? `. SIN probar: ${sin.join(', ')}` : ''}${r.fijados?.length ? `. Nodos con datos fijados, no probados de verdad: ${r.fijados.length}` : ''}.`);
}

/** Datos de salud: solo datos fijados o cuentas de prueba declaradas. Ningún programa distingue un paciente real de uno inventado. */
async function frenoSalud(w, emp, todas, e) {
  const vivos = externos(w, e.method === 'pinned' ? comoObjeto(e.pinData, {}) : {});
  if (e.executionMode === 'production') return denegar(`${emp.nombre} trata datos de salud: sin ejecuciones de producción en este n8n.`);
  if (!vivos.length) return null;
  const conCuenta = vivos.filter((n) => Object.keys(n.credentials ?? {}).length);
  const soloPrueba = !(await mezclas({ nodes: conCuenta }, { ...emp, credenciales: [] }, todas)).length;
  const sinCuenta = vivos.find((n) => !Object.keys(n.credentials ?? {}).length && !/trigger$/i.test(n.type));
  if (!soloPrueba || sinCuenta) return denegar(`${emp.nombre} trata datos de salud: fija los datos de "${corto((sinCuenta ?? conCuenta[0]).name, 40)}" o usa solo cuentas de prueba declaradas.`);
  return preguntar(`DATOS DE SALUD: se ejecuta contra cuentas de prueba (${conCuenta.length} nodos). Acepta solo si en esas cuentas no hay ningún paciente real.`);
}

async function decidir(herramienta, e) {
  if (!herramienta.startsWith('n8n_') || LECTURA.has(herramienta)) return;
  try { resumen = await describir(herramienta, e, api); } catch { resumen = VERBO[herramienta] ?? herramienta; }
  guardarResumen(herramienta, e);

  const texto = JSON.stringify(e);
  if (/^n8n_(create_workflow|update_)/.test(herramienta) && tieneClave(texto))
    return denegar('El contenido incluye lo que parece una clave. Usa una credencial de n8n.');

  const todas = empresas();
  const cargar = async (id) => { const w = await verWorkflow(id); return { w, emp: empresaDe(w, todas) }; };

  switch (herramienta) {
    case 'n8n_create_workflow': {
      const nodes = comoObjeto(e.nodes, []), settings = comoObjeto(e.settings, {});
      const emp = empresaDe({ name: e.name }, todas);
      const malo = await mezclas({ nodes, settings }, emp, todas);
      if (malo.length) return denegar(`Mezcla empresas: ${malo.slice(0, 3).join('; ')}.`);
      return permitir(emp ? `Crear un workflow inactivo de ${emp.nombre}.` : 'Crear un workflow inactivo. Ninguna empresa lo reclama por su nombre.');
    }

    case 'n8n_update_partial_workflow': {
      if (e.validateOnly === true) return permitir('Solo valida, no guarda.');
      const ops = comoObjeto(e.operations, []);
      const tipos = ops.map((o) => o.type);
      if (tipos.includes('transferWorkflow')) return preguntar('Transfiere el workflow a otro proyecto.');
      const { w, emp } = await cargar(e.id);
      if (ops.some(cambia)) copiar(w, emp);
      const borrador = w.activeVersionId && w.versionId !== w.activeVersionId; // guardar cualquier cosa publicaría también ese borrador
      const freno = await frenoAlEditar(w, emp, todas, loQueAnade(ops), { altera: ops.some(cambia) || (borrador && ops.some((o) => !/^(de)?activateWorkflow$/.test(o.type))), nombreNuevo: ops.find((o) => o.type === 'updateName')?.name });
      if (freno) return denegar(freno);
      if (tipos.includes('activateWorkflow')) {
        if (!emp?.propia) return publicar(w, emp, todas, ops);
        const malo = await mezclas(w, emp, todas); // lo propio sigue con las reglas de siempre
        if (malo.length) return denegar(`Mezcla empresas: ${malo.slice(0, 3).join('; ')}.`);
      }
      if (tipos.filter((t) => t === 'removeNode').length >= 3) return preguntar('Elimina 3 o más nodos.');
      const grande = await cambioGrande(e.id, ops);
      return grande ? preguntar(`Cambio grande: ${grande}.`) : permitir('Edición pedida, sin cambios grandes.');
    }

    case 'n8n_delete_workflow':
      try { const { w, emp } = await cargar(e.id); copiar(w, emp); } catch { /* no existe: n8n lo dirá */ }
      return preguntar('El borrado no se puede deshacer.');

    case 'n8n_update_full_workflow': {
      const { w, emp } = await cargar(e.id);
      const nuevo = { ...w, ...(e.nodes && { nodes: comoObjeto(e.nodes, []) }), ...(e.connections && { connections: comoObjeto(e.connections, {}) }), ...(e.settings && { settings: comoObjeto(e.settings, {}) }) };
      copiar(w, emp);
      const freno = await frenoAlEditar(w, emp, todas, nuevo, { contenido: nuevo, altera: Boolean(e.nodes || e.connections || e.settings), nombreNuevo: e.name });
      if (freno) return denegar(freno);
      return editar(e.id, 'Editar un workflow inactivo del que no depende ninguno activo.');
    }

    case 'n8n_autofix_workflow': {
      if (e.applyFixes !== true) return permitir('Vista previa de arreglos.');
      const tipos = comoObjeto(e.fixTypes, []);
      if (!tipos.length || tipos.includes('webhook-missing-path'))
        return preguntar('Arreglo automático sin tipos acotados o que cambia direcciones de webhook.');
      const { w, emp } = await cargar(e.id);
      copiar(w, emp);
      const freno = await frenoAlEditar(w, emp, todas, {});
      if (freno) return denegar(freno);
      return editar(e.id, 'Arreglo acotado en un workflow inactivo.');
    }

    case 'n8n_test_workflow': {
      if (e.method === 'prepare') return permitir('Solo consulta qué datos hacen falta.');
      const id = e.workflowId ?? e.id;
      if (id) { const { w, emp } = await cargar(id); if (emp?.salud && (await frenoSalud(w, emp, todas, e)) !== null) return; }
      const riesgo = await riesgoDeEnvio(e.workflowId ?? e.id, e.method === 'pinned' ? comoObjeto(e.pinData, {}) : {});
      return riesgo ? preguntar(`Saldría fuera: ${riesgo}.`) : permitir('Ejecución sin envíos a terceros.');
    }

    case 'n8n_workflow_versions':
      if (['list', 'get', 'diff'].includes(e.mode ?? 'list')) return permitir('Consulta del historial.');
      if (e.mode === 'rollback' && e.workflowId) {
        const { w, emp } = await cargar(e.workflowId); copiar(w, emp);
        const freno = await frenoAlEditar(w, emp, todas, {});
        if (freno) return denegar(freno);
      }
      return preguntar(`Historial: "${e.mode}" modifica o borra versiones.`);

    case 'n8n_executions': {
      const accion = e.action ?? 'list';
      if (accion === 'delete') return preguntar('Borra el registro de una ejecución.');
      if (accion === 'get' && pruebaDe(e.id)?.ficticia) return permitir('Prueba con todos los datos fijados: no hay datos reales.');
      if (accion === 'get' && e.mode !== 'preview') { // sin modo, n8n-mcp devuelve «summary», con datos
        const { emp } = await cargar((await api(`/executions/${encodeURIComponent(e.id)}`)).workflowId);
        if (emp?.salud) return preguntar(`Leería datos de una ejecución real de ${emp.nombre}, que puede incluir pacientes.`);
      }
      if (e.mode === 'full' || e.includeData === true || e.itemsLimit === -1)
        return preguntar('Leería datos completos, que pueden incluir datos de clientes.');
      return ['list', 'get'].includes(accion) ? permitir('Consulta de ejecuciones.') : preguntar(`Acción "${accion}".`);
    }

    case 'n8n_manage_credentials':
      return ['list', 'get', 'getSchema'].includes(e.action)
        ? permitir('Consulta de credenciales.') : preguntar(`Credenciales: acción "${e.action}".`);

    case 'n8n_evaluations':
      return ['list_runs', 'get_run', 'list_cases'].includes(e.action)
        ? permitir('Consulta de evaluaciones.') : preguntar(`Evaluaciones: acción "${e.action}" ejecuta nodos reales.`);

    case 'n8n_manage_folders':
      return e.action === 'delete' ? preguntar('Borrar una carpeta puede archivar sus workflows.') : permitir('Organizar carpetas.');

    case 'n8n_manage_datatable':
      return /delete|clear|drop/i.test(String(e.action)) ? preguntar('Borra datos de una tabla.') : permitir('Tabla de datos.');

    case 'n8n_manage_variables':
      return /delete/i.test(String(e.action)) ? preguntar('Borra una variable.') : permitir('Variables.');

    case 'n8n_explore_node_resources':
      return permitir('Consulta de opciones.');

    case 'n8n_deploy_template':
      return permitir('Instala una plantilla inactiva.');

    default:
      return preguntar(`"${herramienta}" no está entre las acciones seguras conocidas.`);
  }
}

let crudo = '';
for await (const trozo of process.stdin) crudo += trozo;
try {
  const datos = JSON.parse(crudo);
  herramientaActual = String(datos.tool_name ?? '').split('__').pop();
  cargarEntorno();
  await decidir(herramientaActual, datos.tool_input ?? {});
} catch (err) {
  preguntar(`No pude comprobar si es seguro (${corto(err?.message ?? 'error', 80)}). Confírmalo tú.`);
}
