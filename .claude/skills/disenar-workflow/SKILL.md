---
name: disenar-workflow
description: Úsala SIEMPRE antes de crear, editar, ampliar o arreglar un workflow de n8n en este proyecto, aunque parezca sencillo. Entiende el encargo, pregunta dudas, propone mejoras, construye, prueba y entrega con evidencia.
---
# Diseñar, mejorar y entregar workflows

Si es la primera respuesta de la sesión, empieza con la línea de aviso del hook de actualizaciones.

`<EMPRESA>` es `SYSTEM-AI` o `CLIENTES/<CLIENTE>`. Cada cosa va en la carpeta de su empresa; nunca mezcles clientes.

## 0. Carril y puertas
- **Rápido** (texto, nombre, valor o fallo localizado en un inactivo o propio): fase 3 con el cambio mínimo, prueba de esa parte y contarlo.
- **Especificación** (nuevo, cliente, datos personales, pagos, envíos, webhook público): todas las fases. No se pasa a la siguiente sin su evidencia.

| Fase | Puerta: qué debe existir |
|---|---|
| 1 Entender | Lista completa; dudas que cambian el diseño, resueltas |
| 2 Diseñar | Sí del usuario al diseño, en la ficha o `PROYECTO.md` |
| 3 Construir | Flujo **inactivo**, validado en `strict` |
| 4 Probar | ID de ejecución de cada caso y valores mirados |
| 5 Revisar | `VEREDICTO: APTO` de `revisor-workflows` sobre esta versión |
| 6 Recibo | `recibo.mjs completo` (clientes) |
| 7 Publicar | Sí del usuario |
| 8 Vigilar | Primera ejecución real comprobada |

Si el flujo cambia, se vuelve a la fase 4.

Lee `comun/docs/lecciones-n8n.md` y, si existe, la ficha `<EMPRESA>/workflows/<nombre>/FICHA.md`.

## 1. Entender (no construyas todavía)
Completa esta lista. Lo que no sepas y cambie el diseño, **pregúntalo** (máximo 4 preguntas por ronda, con opciones). Lo que tenga un valor obvio, asúmelo y dilo.

| Dato | Pregunta |
|---|---|
| Empresa y marca | ¿Es para SYSTEM AI o para un cliente? ¿Cuál? (instancia, credenciales, marca de los correos) |
| Objetivo | ¿Qué resultado concreto se espera y cómo sabremos que funciona? |
| Origen y disparador | ¿Qué lo inicia? ¿Con qué datos? |
| Destino | ¿Dónde acaba el resultado? ¿Con qué cuenta o credencial? |
| Volumen | ¿Cuántas veces al día? ¿Cuántos elementos por vez? |
| Fallos | ¿Qué pasa si un servicio no responde? ¿A quién se avisa? |
| Duplicados | ¿Qué pasa si llega lo mismo dos veces? |
| Datos personales | ¿Hay datos personales o de salud? ¿Cuánto se conservan? |

`arquitecto-workflows`: solo si el diseño tiene dudas, lleva IA o son varios flujos. Si el encargo ya trae el diseño, contrástalo tú.

En una **edición**: lee el workflow (`structure`, luego `filtered` con los nodos afectados) y sus ejecuciones fallidas (`mode: error`). Encuentra la **causa raíz** con evidencia antes de proponer el arreglo.

## 2. Proponer
Presenta en corto:
1. Qué he entendido (2 o 3 líneas).
2. Diagrama del flujo en texto y nodos principales.
3. **Mejoras que recomiendo**, aunque no se hayan pedido: tabla con impacto, esfuerzo y si cambia el concepto.
4. Riesgos y qué necesito del usuario (credenciales, accesos).

Workflow nuevo o cambio de concepto: **espera el visto bueno**. Arreglo técnico en inactivo que respeta la ficha: continúa.

## 3. Construir
- Carga `using-n8n-mcp-skills` y las skills que indique. Hasta unos 15 nodos, constrúyelo aquí; más, o varios independientes, `automatizador-n8n` con el diseño aprobado.
- Nómbralo como declara el `guardia.json` de su empresa y usa solo sus credenciales, subflujos y tablas. Si falta una, pide que se cree; no uses la de otro ni para probar.
- Nodo nativo antes que código. Configura desde `get_node`, nunca de memoria.
- Nombres en español y descriptivos. Notas (sticky) solo donde aclaren algo.
- Emails: usa la marca de `<EMPRESA>/emails/marca.json` y su `email-base.js` propio si existe; si no, el de `comun/motor-emails/` (SYSTEM AI o la del cliente; si falta, pregúntala).
- Credenciales siempre en n8n. Nunca claves en nodos ni peticiones al usuario de pegarlas en el chat.
- Errores: salida de error en nodos que pueden fallar, reintentos en APIs y gestor central de errores.
- Edición: cambio mínimo. La guardia guarda sola una copia; para deshacer, `n8n_workflow_versions`.
- Activo propio: si la idea es tuya, duplicado inactivo, enseña la diferencia y pide aprobación. Activo de cliente: ver «ya publicado» en `comun/docs/arnes.md`.

## 4. Probar
1. Validar con perfil `strict` y releer las conexiones con `n8n_get_workflow`. Validar no demuestra que funcione.
2. Casos con datos **ficticios**: normal, vacío, error y duplicado.
3. Inactivo o programado: `n8n_test_workflow` con `prepare` y después `pinned`. Requiere `N8N_MCP_ACCESS_TOKEN` y "Available in MCP": actívalo sin preguntar, desactívalo al terminar y confirma al usuario que quedó desactivado.
4. Mira los **valores de salida**, no solo el estado: una expresión rota puede dar "éxito" con datos vacíos.
5. En clientes, activos o con IA lo ejecuta `probador-workflows`, que no ve tu razonamiento.
6. **Lo que solo se prueba publicado** (webhook real, subflujo): `recibo.mjs prueba <id> --ejecucion=<n>`, publica con el sí del usuario, prueba y **despublica** al terminar.
7. Un nodo con datos fijados no está probado: dilo.
8. Si falla, corrige y repite el ciclo completo.

## 5. Revisar y entregar
- Con IA, webhooks o datos personales: `seguridad-agentes-n8n`. Para medir un agente: `evals-start`.
- `revisor-workflows` (opus en clientes y activos): pásale ID, ficha y casos, **no tu razonamiento**. No edites mientras revisa. Corrige los MUST FIX y repite prueba y revisión.
- Ficha al día (`comun/PLANTILLA_FICHA.md`), con diario. El usuario la confirma.
- Cliente: `node .claude/herramientas/recibo.mjs completo <id> --normal=… --vacio=… --error=… --duplicado=…`. Lo que diga que falta, se hace; no se rodea.
- Error nuevo y reutilizable: una línea en `comun/docs/lecciones-n8n.md`.
- Informe: qué hace, casos con resultado, **qué no se ha probado**, cómo publicarlo, cómo deshacerlo y mejoras pendientes.

## 6. Publicar y vigilar
Lo decide el usuario. Publicar va en una llamada sola, sin otros cambios. Después comprueba la primera ejecución real y anótala en la ficha.
