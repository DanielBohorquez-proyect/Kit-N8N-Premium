# Kit N8N Premium: un arnés de Claude Code para automatizaciones de empresa

Agente de Claude Code que diseña, construye, prueba y revisa automatizaciones en un servidor real de [n8n](https://n8n.io). Lo uso en **SYSTEM AI**, mi startup de IA y automatización. Por eso verás su nombre en la carpeta `SYSTEM-AI/`.

El problema que resuelve: un agente de IA con acceso a un servidor en producción puede publicar algo sin probar, mezclar datos de dos clientes o guardar una clave donde no debe. Aquí esas reglas no dependen de que el modelo se acuerde. **Las hace cumplir el código.**

> Esta es una copia pública. No incluye clientes, credenciales ni datos de mi servidor. Los ejemplos son ficticios.

## Qué impide
| Riesgo | Barrera |
|---|---|
| Publicar sin probar | Un flujo de cliente necesita un **recibo**: pruebas y revisión de esa versión exacta. Si el flujo cambia, el recibo caduca |
| Mezclar clientes | Cada empresa declara sus credenciales, subflujos y tablas. Lo ajeno se bloquea |
| Filtrar claves | `gitleaks` revisa cada commit. Sin la herramienta, no hay commit |
| Usar datos de salud en pruebas | Esos flujos no se publican en este servidor y solo aceptan datos fijados o cuentas de prueba |
| Que el agente cambie sus propias reglas | Tocar hooks, permisos o fichas pide confirmación a una persona |
| Que falle la propia barrera | Si un hook se rompe o caduca, bloquea en vez de dejar pasar |

Límite conocido: la vigilancia de la terminal reconoce patrones. Frena errores y atajos, pero no es una garantía absoluta.

## Cómo trabaja
```
Entender → Diseñar → Construir (inactivo) → Probar → Revisar → Recibo → Publicar → Vigilar
```
No se pasa de fase sin su evidencia. Publicar un flujo de cliente lo decide siempre una persona.

- **Carriles:** una duda, un cambio pequeño y un flujo nuevo de cliente no siguen el mismo proceso. Decide el riesgo de lo que se toca.
- **Subagentes:** uno diseña, otro prueba y otro revisa sin ver el razonamiento de quien construyó.
- **Aprendizaje:** los fallos se anotan solos. Al repetirse, la lección pasa a ser una prueba, un hook o un paso del proceso.
- **Consumo:** el arranque bajó de 50.900 a 35.000 tokens, medido igual antes y después.

## Qué hay dentro
| Carpeta | Contenido |
|---|---|
| `.claude/hooks/` | Barreras, explicación de permisos, registro y sus pruebas |
| `.claude/herramientas/` | Recibo por versión, medición de tokens, lecciones y búsqueda de claves |
| `.claude/agents/` | Arquitecto, probador, revisor, reparador y vigía de cambios |
| `.claude/skills/` | Procesos propios, más un paquete externo de evaluación con su licencia |
| `comun/` | Guía del arnés, lecciones de n8n y motor de correos con marca |
| `CLIENTES/_PLANTILLA/` | Lo que se copia al empezar con un cliente |

Para leer el código, empieza por [`guardia-n8n.mjs`](.claude/hooks/guardia-n8n.mjs) y [`prueba-barreras.mjs`](.claude/hooks/prueba-barreras.mjs). El detalle está en [`arnes.md`](comun/docs/arnes.md).

## Probarlo
Las pruebas usan un n8n simulado: no hacen falta servidor ni claves. Necesitas Node.js 24, Git y `gitleaks`.

```
node .claude/hooks/prueba-hooks.mjs
node .claude/hooks/prueba-barreras.mjs
```

Para usarlo con tu servidor, copia `.env.example` como `.env`, pon tu correo en `.claude/guardia.json` y abre la carpeta con Claude Code.

## Tecnología
Claude Code (hooks, skills, subagentes, MCP) · n8n · [n8n-mcp](https://github.com/czlonkowski/n8n-mcp) · Node.js sin dependencias · gitleaks

---
**Daniel Bohórquez** · Fundador de SYSTEM AI, IA y automatización para empresas
