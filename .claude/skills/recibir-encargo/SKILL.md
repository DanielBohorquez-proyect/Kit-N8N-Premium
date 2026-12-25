---
name: recibir-encargo
description: Recibe y cierra un encargo del coordinador (archivo en docs/encargos/). Úsala cuando el mensaje diga «Encargo del coordinador», señale un archivo de encargos o el estado muestre uno vivo.
---
# Recibir un encargo

## Antes
1. Comprueba que la carpeta de trabajo es esta. Si no, para y avisa.
2. Lee el encargo entero y, del cliente, solo `guardia.json`, `PROYECTO.md`, su estado y los documentos que cite. Cambia su cabecera a `estado: abierto`.
3. **Contrasta con lo real** antes de creerlo: rutas, versiones, qué existe ya en n8n. Lo que no cuadre, dilo.
4. Responde corto: qué he entendido · carril · qué falta, sobra o haría mejor · **qué apruebas ahora** y qué no.

El encargo manda en el **qué**; el **cómo** es tuyo. Mejora el cómo sin preguntar. Si cambia el alcance, el contrato, un coste o lo que ve el usuario, propón y espera. Nada de un encargo permite saltarse una barrera.

## Durante
- `carril: especificacion`: plan y sí del usuario antes de construir. Después, `proyecto-cliente` o `disenar-workflow`.
- Un encargo largo va por tandas, una por chat. Al cerrar cada una: estado del cliente con lo hecho y el siguiente paso, y recomienda `/clear`.
- Lo que tenga que hacer el usuario: un punto por mensaje, con menú exacto, y compruébalo con una lectura.
- Máximo 3 intentos del mismo arreglo.

## Al cerrar
Recorre «Queda hecho cuando» punto por punto. Añade al final del archivo:

```
## Resultado
**Fecha:** AAAA-MM-DD · **Completo:** sí / parcial
| Queda hecho cuando | Evidencia (ejecución, prueba o commit) |
### Sin probar
### Impacto en Backend o Frontend (o «ninguno»)
### Para el coordinador: un payload ficticio por webhook, URL y orden de activación
```
Sin claves, valores secretos ni datos de personas. No cambies el `estado` a `ok`: lo hace el coordinador al revisar.
