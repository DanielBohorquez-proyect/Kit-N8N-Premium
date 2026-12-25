# Lecciones de n8n

Consultar antes de construir. Cada error nuevo y reutilizable añade una línea: lección · versión y fecha. A la segunda vez pasa a prueba, hook o paso de skill (skill `aprender`) y la línea se archiva en `lecciones-archivo.md`.

## Vigentes o sin volver a comprobar
- Al añadir un nodo en un lote, su conexión va en el mismo lote o la validación falla. · sin recomprobar
- En nodos IF, conectar con `branch: "true"/"false"`. · sin recomprobar
- `addConnection`: los parámetros van directos en la operación, no en un sub-objeto. · n8n-mcp 2.96.1, 2026-12-01
- `updateNode` usa `updates`, no `properties`. · n8n-mcp 2.96.1, 2026-12-01
- Google Sheets 4.5+ en lectura pide `range`. · sin recomprobar
- `toolVectorStore` 1.1: el validador pide `toolDescription` aparte de `description`. · sin recomprobar
- Por HTTP solo se prueban workflows activos; inactivos y programados, con `pinned` y token. · documentación de n8n-mcp 2.96.1

## Añadidas el 2026-12-01 (n8n-mcp 2.104.2)
- La auditoría automática no detecta todas las claves (Fal.ai en Code, Pexels en cabecera): revisar a mano nodos HTTP y Code.
- `update_partial` valida todo el workflow: un nodo suelto, una rama vacía o un único nodo impiden incluso desactivar o cambiar ajustes.
- Activar el MCP de la instancia puede cambiar `availableInMCP` y `updatedAt` de todos: esa fecha no basta como señal de cambio.
- Un informe sin datos debe ser una alerta, nunca "sin incidencias".
- n8n no permite editar workflows archivados.
- Para editar un nodo con clave sin verla: leer la copia local con valores tapados y reescribir el nodo con `updateNode`.
- Al poner una credencial en n8n, comprobar **cada** nodo que la usa y guardar: "Node does not have any credentials set" (ejecución 988).
- 403 en carpetas o credenciales: permisos de la clave API de n8n, no del asistente. Ajustarlos en Settings > n8n API.
- Migrar n8n-nodes-base.openAi (chat) a langchain.openAi 1.8 con `simplify` conserva `message.content` (ver ejecución 996). `updateNode` admite cambiar `type`.
- Nodo suelto que bloquea el guardado: conectarlo a un noOp evita borrarlo; o quitarlo en el mismo lote (`removeNode`), con permiso.

## Añadidas el 2026-12-06 (n8n-mcp 2.105.0, n8n 2.x)
- `updateNode` con `updates: { parameters: {...} }` sustituye todos los parámetros; con ruta de puntos (`"parameters.columns"`) cambia solo esa parte y conserva el resto.
- Google Sheets: en `COUNTIF`/`SUMIF` un criterio como «2026-12» puede leerse como fecha y no coincidir con el texto; usar `FILTER(...;col=valor)`. Escribir números con tipo `number` en el esquema del nodo para que sumen.
- Apps Script `setFormula` en una hoja con configuración regional española: las fórmulas con comas dan «Error de análisis de fórmula». Cambiar a `en_US` mientras se escriben y restaurar (`setSpreadsheetLocale`).
- Probar con todos los nodos externos fijados no prueba sus parámetros: revisar su configuración contra `get_node` (lo hace `revisor-workflows`).
- Google Docs `update` simplificado devuelve solo la respuesta del primer `replaceAll` (`occurrencesChanged` de ese marcador): no prueba que se rellenaran los demás.
- `n8n_test_workflow` con `exposeToMcp: true` no activó el ajuste (n8n-mcp 2.105.0): usar `updateSettings { availableInMCP: true }`.
- Tras renombrar o editar una credencial OAuth de Google puede pedir «needs to be reconnected»: reconectarla antes de probar.
- `updateNode` con `updates.name` renombra el nodo y conserva sus conexiones (n8n-mcp 2.105.0, comprobado en un Schedule Trigger).
- Google Docs `get` sin simplificar + `JSON.stringify($json)` sirve para buscar marcadores `{{...}}` que queden en el Doc, incluidas tablas; en la expresión, escribir las llaves como `\x7B`/`\x7D` para no cerrar `}}` antes de tiempo.

## Añadidas el 2026-12-25 (n8n 2.x)
- La copia del flujo que guarda una ejecución rellena valores por defecto (`mode`, `language`, `notice`): no compararla con la de la API. Usar `workflowVersionId`.
- Guardar por la API un flujo publicado lo vuelve a publicar solo (documentación de n8n; sin probar en 2.x).
- Una barrera probada solo contra un simulador propio puede fallar con el servicio real: verla una vez en el real, en lectura.
