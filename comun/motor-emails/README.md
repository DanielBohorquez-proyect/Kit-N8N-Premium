# Correos con marca

Esta carpeta es solo el **esqueleto** (cómo se monta un correo). No contiene colores, logos ni textos de nadie: eso está en la carpeta de cada empresa. Cada workflow lleva dentro el código con su marca, así se puede mover al n8n de un cliente.

| Archivo | Para qué |
|---|---|
| `comun/motor-emails/email-base.js` | Cabecera, estado, tarjetas, secciones, botones y pie |
| `comun/motor-emails/ver.mjs` | Pruebas y vista previa en `<empresa>/emails/ejemplos/` (fuera de Git) |
| `SYSTEM-AI/emails/` | Marca (granate #800000 / #550000), logo e informes del Vigilante y del Gestor |
| `CLIENTES/<CLIENTE>/emails/marca.json` | Marca de cada cliente |

## Regla de marca
- Correo interno o de SYSTEM AI: su marca.
- Correo que recibe el público de un cliente: **marca del cliente**, nunca la de SYSTEM AI. Pide colores, logo y datos del pie.

## Dos niveles
- **Marca** (siempre): colores, nombre, lema y logo en `<empresa>/emails/marca.json`.
- **Diseño propio** (si el cliente quiere otra estructura, fondo o tipo de letra): copia `email-base.js` a `<empresa>/emails/` y cámbialo ahí, manteniendo `renderEmail(marca, contenido)`, `esc()` y `url()`. Solo afecta a ese cliente.

## Cliente nuevo
0. Pregunta si le vale la estructura común con sus colores o quiere un diseño propio.
1. Rellena `CLIENTES/<CLIENTE>/emails/marca.json` (sale de `_PLANTILLA`).
2. `node comun/motor-emails/ver.mjs CLIENTES/<CLIENTE>` y abre el HTML.
3. En el nodo Code: `const MARCA = {...};` + `email-base.js` (el propio si existe) + el contenido + `renderEmail(MARCA, contenido)`. Gmail: tipo HTML.

## Límites del correo
- Sin JavaScript: interactivo = botones y enlaces.
- `logoUrl` necesita una imagen pública https. Vacío: se usa el nombre con los colores de la marca.
- Todo texto pasa por `esc()` y todo enlace por `url()`: no insertar HTML de fuera.
