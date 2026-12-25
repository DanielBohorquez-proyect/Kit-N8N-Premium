---
name: revisar-workflows
description: Revisión periódica de los workflows de n8n. Úsala cuando el usuario pida revisar, auditar o comprobar el estado de sus workflows, o acepte la revisión propuesta al abrir la sesión. Detecta errores actuales y futuros y repara solo lo seguro sin cambiar el concepto.
---
# Revisar workflows

## Alcance
Por defecto: activos + nombres que empiezan por "Plantilla" + clientes (los que tengan ficha o nombre de cliente). "Todos" incluye el resto de no archivados. Nunca los archivados. De los inactivos, solo los cambiados (`updatedAt`) desde la última revisión, salvo que se pida completa o cambie la versión de n8n.

## 1. Recoger (solo lectura, poco gasto)
1. `n8n_list_workflows`, ejecuciones con `status: error` y `n8n_audit_instance`.
2. Por workflow: `n8n_validate_workflow`; `n8n_get_workflow` en `structure`, y `filtered` solo para los nodos sospechosos.
3. `n8n_autofix_workflow` **sin** `applyFixes`, con `fixTypes: ["typeversion-upgrade","version-migration","expression-format","typeversion-correction"]`.
4. Programados activos: ¿se ejecutaron cuando tocaba?

Con más de 5 workflows, reparte las lecturas en subagentes `revisor-workflows`.

Además, busca claves a mano en nodos HTTP y Code: la auditoría automática no las ve todas. Apoyo: `node --no-warnings .claude/herramientas/escanear-claves.mjs` (copias locales, valores ocultos).

## 2. Buscar errores futuros (subagente `vigia-cambios`)
- Nodos con versión antigua u obsoletos; opciones retiradas.
- Modelos de IA retirados o con fecha de retirada: verifica en la documentación oficial, no de memoria.
- APIs externas con cambios anunciados (Context7 o web).
- Cambios incompatibles de la siguiente versión de n8n. **Semáforo 3.0**: verde / ámbar / rojo por workflow, con motivo.
- Riesgos propios: sin salida de error, sin reintentos, bucles sin límite, un fallo parcial que tumba todo.

## 3. Clasificar
| Nivel | Acción |
|---|---|
| **Rompe hoy** | Reparar o proponer |
| **Romperá** (con fecha o versión) | Reparar o proponer |
| **Mejora** | Solo proponer, con impacto y esfuerzo |

Omite lo que figure en `comun/docs/falsos-positivos.md` si no ha caducado. Si confirmas uno nuevo, añádelo con motivo y caducidad (máximo 6 meses).

## 4. Reparar sin cambiar el concepto
Repara sin preguntar **solo si se cumple todo**:
- Fallo técnico claro, con evidencia.
- Inactivo y sin uso por un activo.
- Respeta la ficha. Sin ficha: el propósito, las entradas, las salidas, los horarios, los textos, los prompts y los destinatarios no cambian.

Lo aplica `reparador-workflows` y lo comprueba `probador-workflows`. Proceso: prueba antes → cambio mínimo → validar → comparar parámetros, conexiones, webhooks, horarios y credenciales → misma prueba después → diario de la ficha. Si algo no previsto cambia, deshaz con `n8n_workflow_versions` (el rollback pide permiso).

**Activos o dependencias de activos:** duplicado inactivo con el arreglo, enseña la diferencia y pide una única aprobación para el lote.

**Nunca** apliques `webhook-missing-path` sin permiso: cambia direcciones.

## 5. Informe
Tabla corta: workflow | estado | problema | nivel | qué he hecho o propongo. Después: lo que no se pudo comprobar, semáforo 3.0 y 3 mejoras de más valor.
Actualiza `ultima_revision_workflows` en `.claude/versiones.json` (AAAA-MM-DD) y los pendientes de `ESTADO_PROYECTO.md`.
