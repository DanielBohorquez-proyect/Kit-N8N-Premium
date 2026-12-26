# El arnés: piezas, barreras y datos técnicos

Se lee solo cuando hace falta. Reglas de trabajo: `CLAUDE.md`.

## Tres niveles (`guardia-archivos`)
| Nivel | Qué entra |
|---|---|
| **Libre** | Leer. Escribir aquí o en lo temporal. Rama y commit |
| **Pregunta** | Barreras, ajustes o permisos · cualquier otra carpeta · borrar · descartar cambios |
| **Bloqueado** | Claves · recibos falsos · saltarse la revisión de claves · subir a GitHub (denegado en los ajustes) |

- **Al editar, una ventana por archivo y sesión.** Lo aceptado lo apunta `PostToolUse` en `.claude/cache/ventanas-aceptadas.json`, que no se puede escribir a mano. Si el usuario dice que no, vuelve a preguntar. **En la terminal pregunta siempre.**
- Un bloqueo manda sobre una pregunta. Una orden solo cuenta donde empieza: su nombre dentro de un texto no la dispara.
- Excepción conocida: un texto que nombra las variables de n8n junto a `node` o `python` se bloquea aunque no llame a nada. Escríbelo con Edit o Write.

## Barreras: qué frena y qué hacer
| Barrera | Dónde | Si te frena |
|---|---|---|
| Separación entre clientes | `guardia-n8n` | Usa la credencial, subflujo o tabla del cliente. Si falta, que el usuario la cree y se declare en `guardia.json` |
| Recibo por versión | `guardia-n8n` + `recibo.mjs` | Prueba, revisa y saca el recibo |
| Flujo de cliente ya publicado | `guardia-n8n` | Guardar por la API lo vuelve a publicar. Despublica y cambia; o prueba un duplicado y aplica esa versión con `n8n_update_full_workflow`. El editor de n8n sí guarda borradores sin publicar |
| Datos de salud | `guardia-n8n` | Fija los datos o usa `credencialesPrueba`. No sabe si un dato es real: lo confirma el usuario |
| Hooks, ajustes, permisos y `guardia.json` | `guardia-archivos` | Pregunta. Solo con el sí del usuario |
| Recibos, revisiones y registro | `guardia-archivos` | No se escriben a mano |
| n8n por la terminal, `--no-verify`, desviar hooks de Git | `guardia-archivos` | Bloqueado; consultar `core.hooksPath` es libre. Los patrones frenan errores y atajos; no son una garantía |
| Claves y archivos privados en un commit | `.claude/git-hooks/pre-commit` | Pásala a una credencial de n8n |

Todas llevan `"onFailure": "block"`: si el hook falla o caduca, no se pasa (Claude Code 2.1.295 o posterior).

## `guardia.json` de cada empresa
| Campo | Qué es |
|---|---|
| `nombres` | Cómo empiezan los nombres de sus flujos. El ID de una `FICHA.md` manda sobre el nombre |
| `credenciales`, `tablas` | Lo suyo: comienzo del nombre en n8n o ID |
| `credencialesPrueba` | Cuentas prestadas para construir y probar. Con ellas no se publica |
| `salud` | `true`: datos de salud |
| `compartidos` | Solo SYSTEM-AI: lo que pueden usar todos (Gestor Central de Errores) |

## Recibo
```
node .claude/herramientas/recibo.mjs ver <id>
node .claude/herramientas/recibo.mjs completo <id> --normal=101 --vacio=102 --error=103 --duplicado=104
node .claude/herramientas/recibo.mjs prueba <id> --ejecucion=101
```
- **Completo:** ficha, los 4 casos (o `--sin-<caso>="motivo"`) con ejecuciones reales de n8n de esa misma versión, APTO de `revisor-workflows`, sin mezclas ni claves, Error Workflow publicado y «Available in MCP» apagado.
- **Prueba:** para lo que solo se prueba publicado (webhooks, subflujos). 24 h, con el sí del usuario la primera vez; durante ese tiempo se puede corregir. El estado avisa si sigue publicado.
- El recibo se ata a una huella de nodos, conexiones, credenciales, zona horaria y Error Workflow. No cuentan posición, notas ni el guardado de ejecuciones. Cada ejecución se casa por `workflowVersionId`, sin leer sus datos.
- El veredicto sale de la última línea del revisor, lanzado como subagente. **No edites el flujo mientras revisa.**
- Las ejecuciones se borran a los ~14 días: saca el recibo al terminar de probar.

## Piezas
| Pieza | Función |
|---|---|
| `.claude/hooks/comun.mjs` | Empresas, huella, mezclas, copias y registro |
| `guardia-n8n` · `guardia-archivos` | Barreras (antes de actuar) |
| `anotar-n8n` | Después de actuar: fallos, pruebas ficticias, veredicto del revisor |
| `estado` · `aviso-sesion` · `comprobar-actualizaciones` | Al abrir, y cuando la sesión pasa de 150k tokens |
| `explicar-permiso` (+ `describir-n8n`) | Explica cada ventana. Nunca concede |
| `.claude/herramientas/` | `recibo`, `aprender`, `medir`, `escanear-claves`, `comparar-versiones` |
| `.claude/cache/eventos.jsonl` | Registro sin contenido ni datos. De la terminal guarda qué orden fue (`git config`, `rm`), nunca rutas ni textos. `guardia.log` es el antiguo |
| `<EMPRESA>/copias/` | Copia automática antes de cada cambio (10 por flujo), con claves, correos y teléfonos tapados. Para volver atrás: `n8n_workflow_versions` |
| `skillOverrides` y `deny` en `settings.json` | Ocultan aquí lo que no se usa (`market-*`, artifacts, skills de claude.ai). Ocultas, el usuario puede lanzarlas con `/` |
| `.claude/skills/` | 7 propias y 9 de evaluación (externas; se entra por `evals-start`) |
| `~/.claude/skills/*n8n*` | Skills globales, compartidas con otros proyectos. Versión en `.claude/versiones.json` |

`copias/`, `documentacion/` y `.claude/cache/` quedan fuera de Git; los recibos, dentro.

## Comandos
```
node .claude/hooks/prueba-hooks.mjs         # guardia, permisos y avisos (~10 s)
node .claude/hooks/prueba-barreras.mjs      # cada barrera, vista bloquear (~10 s)
node .claude/herramientas/aprender.mjs      # fallos repetidos
node .claude/herramientas/medir.mjs         # tokens por sesión
node --no-warnings .claude/herramientas/escanear-claves.mjs
node comun/motor-emails/ver.mjs [SYSTEM-AI | CLIENTES/<CLIENTE>]
claude mcp list
git config core.hooksPath .claude/git-hooks # solo si el estado avisa de que está desconectado
```
Escanear skills (local, sin `--use-llm` ni VirusTotal): `skill-scanner.exe scan-all <carpeta> --recursive --lenient`, con `PYTHONUTF8=1`. Entorno: `%LOCALAPPDATA%\Packages\PythonSoftwareFoundation.Python.3.13_qbz5n2kfra8p0\LocalCache\Local\skill-scanner\Scripts`

## Datos técnicos
- n8n propio, imagen con versión fija (`n8n_servidor` en `versiones.json`). **No pasar a 3.x** sin Migration Report y copia: no hay vuelta atrás. Compatibilidad de n8n-mcp con n8n 3: no comprobada.
- `.mcp.json` carga las claves con `node --env-file`. Tras cambiarlo hay que recargar VS Code.
- `N8N_MCP_ACCESS_TOKEN`: necesario para probar inactivos (`prepare`, `pinned`).
- Un Error Workflow debe estar **publicado** y no salta en ejecuciones manuales.
- Correos propios del usuario: `.claude/guardia.json`.
