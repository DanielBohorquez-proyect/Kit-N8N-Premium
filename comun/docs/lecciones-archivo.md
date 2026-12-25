# Lecciones archivadas

## Ahora las comprueba el código
- Google Calendar getAll 1.3+: la ventana va en `timeMin`/`timeMax` de primer nivel (por defecto ahora → +1 semana); `options.timeMin/timeMax/singleEvents` se ignoran sin error. Validar no lo detecta. → **recibo**
- Google Calendar 1.4, `calendar` en modo `id`: `primary` da «Calendar parameter's value is invalid»; usar el email de la cuenta (`n8n_explore_node_resources` → `getCalendars` lo lista). → **recibo**
- Switch sin `fallbackOutput` descarta en silencio lo que no encaja. · skills 1.38.0 → **recibo**
- Un Error Workflow debe estar publicado (documentación de n8n). `updateSettings` con `errorWorkflow` sí se guarda (n8n-mcp 2.104.2). → **recibo**
- Un nodo suelto que bloquea el guardado se puede quitar en el mismo lote (`removeNode`), con permiso. → **fundida con «Nodo suelto» (viva)**

## Ya no aplican (comprobado en n8n-mcp 2.96.1, 2026-12-01)
- `removeConnection` fallaba: ahora funciona.
- `sourceOutput`/`targetInput` debían ser texto: admite números.
- `updateNode` exigía `nodeId` con nombres especiales: admite `nodeName` (probado con guion y espacios).
- Las rutas con `[0]` corrompían el nodo: ahora se aplican bien (probado en un nodo Set).
