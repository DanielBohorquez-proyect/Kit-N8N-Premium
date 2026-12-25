// Texto en español de una acción de n8n. Lo usan guardia-n8n y explicar-permiso. Solo nombres, nunca valores.
import { createHash } from 'node:crypto';

export const huella = (herramienta, e) => createHash('sha256').update(herramienta + JSON.stringify(e ?? {})).digest('hex').slice(0, 32);

export const comoObjeto = (v, defecto) => {
  if (typeof v !== 'string') return v ?? defecto;
  return JSON.parse(v);
};

// Frase corta: ACCIÓN + workflow + detalle. Solo nombres, nunca valores.
export const VERBO = {
  n8n_create_workflow: 'CREAR workflow', n8n_delete_workflow: 'BORRAR para siempre', n8n_update_partial_workflow: 'EDITAR',
  n8n_update_full_workflow: 'REEMPLAZAR ENTERO', n8n_autofix_workflow: 'ARREGLO AUTOMÁTICO en', n8n_test_workflow: 'EJECUTAR',
  n8n_workflow_versions: 'HISTORIAL de', n8n_executions: 'EJECUCIONES', n8n_manage_credentials: 'CREDENCIALES', n8n_evaluations: 'EVALUACIÓN de',
  n8n_manage_datatable: 'TABLA DE DATOS', n8n_manage_folders: 'CARPETAS', n8n_manage_variables: 'VARIABLES', n8n_manage_agents: 'AGENTES',
  n8n_deploy_template: 'INSTALAR plantilla', n8n_explore_node_resources: 'CONSULTAR opciones de',
  n8n_get_workflow: 'LEER', n8n_list_workflows: 'LISTAR workflows (no cambia nada)', n8n_health_check: 'COMPROBAR la conexión (no cambia nada)',
  n8n_validate_workflow: 'VALIDAR (no cambia nada)', n8n_audit_instance: 'AUDITAR la seguridad (no cambia nada)', n8n_list_catalog: 'LISTAR proyectos o etiquetas (no cambia nada)',
};
const OPERACION = {
  addNode: 'añadir nodo', removeNode: 'quitar nodo', updateNode: 'modificar nodo', patchNodeField: 'modificar nodo', moveNode: 'mover nodo',
  enableNode: 'habilitar nodo', disableNode: 'deshabilitar nodo', addConnection: 'conectar', removeConnection: 'desconectar',
  rewireConnection: 'reconectar', updateSettings: 'cambiar ajustes', updateName: 'cambiar nombre', activateWorkflow: 'PUBLICAR',
  deactivateWorkflow: 'DESPUBLICAR', transferWorkflow: 'TRANSFERIR', cleanStaleConnections: 'limpiar conexiones', replaceConnections: 'REEMPLAZAR conexiones',
};
// Acciones de consulta: se marcan para que se vea que no cambian nada
const CONSULTA = { listTables: 'listar tablas', getTable: 'ver columnas', getRows: 'leer filas', list: 'listar', get: 'consultar', getSchema: 'consultar campos', list_runs: 'listar', get_run: 'consultar', list_cases: 'listar' };
export const corto = (s, n = 60) => String(s ?? '').replace(/\s+/g, ' ').slice(0, n);

export async function describir(herramienta, e, api) {
  const id = e.workflowId ?? (/workflow/.test(herramienta) ? e.id : undefined);
  let w = null;
  if (id) { try { w = await api(`/workflows/${encodeURIComponent(id)}`); } catch { /* sin nombre */ } }
  const quien = w?.name ? `"${corto(w.name)}"` : id ? `workflow ${corto(id, 30)} (nombre no disponible)` : e.name ? `"${corto(e.name)}"` : '';
  const estado = w ? (w.active || w.activeVersionId ? ' [ACTIVO]' : w.isArchived ? ' [archivado]' : ' [inactivo]') : '';
  const partes = [];
  if (herramienta === 'n8n_update_partial_workflow') {
    let ops = [];
    try { ops = comoObjeto(e.operations, []); } catch { /* ilegible */ }
    for (const o of ops) {
      const nodo = o.nodeName ?? o.node?.name ?? o.name ?? (o.nodeId ? w?.nodes?.find((n) => n.id === o.nodeId)?.name : undefined);
      const extra = o.type === 'updateSettings' ? Object.keys(o.settings ?? {}).join(', ')
        : o.source ? `${corto(o.source, 25)} > ${corto(o.target, 25)}` : nodo ? `"${corto(nodo, 40)}"` : '';
      partes.push(`${OPERACION[o.type] ?? o.type} ${extra}`.trim());
    }
  } else if (herramienta === 'n8n_test_workflow') {
    partes.push({ pinned: 'prueba con datos ficticios', prepare: 'solo consulta', direct: 'ejecución REAL' }[e.method] ?? 'ejecución REAL por su disparador');
  } else if (herramienta === 'n8n_autofix_workflow') {
    partes.push(corto(comoObjeto(e.fixTypes, []).join(', ') || 'todos los tipos'));
  } else if (herramienta === 'n8n_explore_node_resources') {
    partes.push(`${corto(String(e.nodeType).split('.').pop(), 30)} (solo lectura)`);
  } else if (e.action || e.mode) {
    const a = e.action ?? e.mode;
    partes.push(Object.hasOwn(CONSULTA, a) ? `${CONSULTA[a]} (solo lectura, no cambia nada)` : corto(a, 30));
  }
  const lista = partes.slice(0, 4).join('; ') + (partes.length > 4 ? `; y ${partes.length - 4} más` : '');
  return [`${VERBO[herramienta] ?? herramienta} ${quien}${estado}`.trim(), lista].filter(Boolean).join(': ');
}
