---
name: aprender
description: Convierte fallos repetidos en pruebas, hooks o pasos de skill, archiva lo que sobra y mide tokens. Úsala al cerrar un proyecto o jornada, o cuando el estado avise de fallos repetidos.
---
# Aprender y adelgazar

1. `node .claude/herramientas/aprender.mjs`. Si no hay nada repetido ni caducado, dilo y acaba.
2. Por cada repetido, busca la **causa** y el sitio más barato que lo evite:

| Veces | Dónde va |
|---|---|
| 1, y puede volver | Una línea en `comun/docs/lecciones-n8n.md` |
| 2 o más, se puede comprobar en el flujo | Función `lecciones` de `.claude/herramientas/recibo.mjs`, con su prueba |
| 2 o más, es una forma de trabajar | Paso de una skill |
| 2 o más, es peligroso | Guardia, con su prueba en `prueba-barreras.mjs` |

3. **Ventanas repetidas:** ¿alguna no aporta seguridad? Propón afinarla con el motivo. Un bloqueo repetido casi siempre es la barrera funcionando: corrige lo que lo provoca.
4. Anota también lo que ha funcionado, si merece repetirse.
5. **Poda:** lo que ya vigila el código, lo duplicado o lo que lleve 90 días sin servir va a `lecciones-archivo.md`. Historial antiguo, a `historial.md`.
6. **Mide:** `node .claude/herramientas/medir.mjs`, contra la tabla de `ESTADO_PROYECTO.md`. Lo que no mejore resultado ni consumo, propón quitarlo.
7. **Propón y espera el sí.** Nunca relajes una barrera por tu cuenta. Con el sí: aplica, pasa las dos pruebas y `aprender.mjs --marcar`.
