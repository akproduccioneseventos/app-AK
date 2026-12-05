# Orden 434 — Robot, vuelta 71 (5/12/2026): el regalo que el mismo invitado no puede volver a tocar, el aviso de saldo que no sale en la fiesta nueva, el testimonio trabado y los datos del empleado

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 433** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 2, 4 y 5
son plata y permisos: los revisa Claude línea por línea.

## Bloque 1 — Reservar un regalo dos veces con el mismo nombre no dice "lo eligió otro"
`claimGift` (`src/app/actions/fiesta/regalos.actions.ts` ~114-116) tira "Justo lo eligió otro invitado" si `isClaimed`, sin
comparar `claimedBy` con el nombre: el mismo invitado que reintenta (o que perdió la respuesta por señal) recibe el error. Y las
plantillas (`src/components/invitacion/templates/AllegriaTemplate.tsx` ~188-199, `GraziaTemplate.tsx` ~377-386) muestran
"¡Regalo Reservado!" pero no marcan la tarjeta: sigue diciendo "ELEGIR".
- Si ya está reservado por el mismo nombre (sin distinguir mayúsculas ni espacios), devolvé éxito sin cambiar nada (función
  `reservaDelMismoInvitado`). Las plantillas marcan el regalo como reservado al recibir éxito (función `marcarRegaloReservado`).

## Bloque 2 — El aviso de saldo sale en cada fiesta del cliente
El Cobrador (`src/lib/agentes/motor-agentes.ts` ~399-418) decide `yaEnCola` mirando **todos** los mensajes guardados
(`scheduledMessages`, también los `enviado`) por teléfono y tipo: si el cliente tuvo un `pago_por_vencer` en una fiesta de
marzo, no se le prepara el de la fiesta del 9/12. Además compara `targetPhone` sin recortar y guarda el recortado.
- Comparar por fiesta (`targetId === fiesta.id`) y sólo los que no estén `cancelado`, con el teléfono recortado de los dos
  lados (función `avisoDeSaldoYaPreparado`).

## Bloque 3 — "Convertir en testimonio" se puede reintentar
`publishCommentAsTestimonialAction` (`src/app/actions/comentarios-redes.ts` ~148-170): si el testimonio se guardó y falló
marcar el comentario, el reintento recibe "Ya existe un testimonio para este feedback" (`src/app/actions/feedback.ts`
~144-147) y corta antes de marcar. Si ya existe uno para ese `feedbackId`, seguí y marcá el comentario (función
`testimonioYaCreado`), sin crear otro.

## Bloque 4 — Un reintento de alta de empleado no devuelve la ficha entera
`saveEmpleado` (`src/app/actions/empleados.ts` ~154-157): con un `idIntento` que apunta a un empleado existente devuelve
`yaGuardado` completo (cédula, fecha de nacimiento, archivo del contrato) a quien sólo tiene ORGANIZACION. Pasalo por el mismo
recorte que la respuesta normal (`sinDatosPersonales`, ~235) según el permiso SUELDOS.

## Bloque 5 — Los contratos de empleados piden permiso de sueldos también por la firma de archivos
`src/app/api/storage/signed-url/route.ts` (~18-24): `employee-contracts/` no está en `SUELDOS_PREFIXES` y cae en la rama de
CONTABILIDAD (~63-70), que tiene la secretaria; la descarga directa (`src/app/api/employee-contracts/[filename]/route.ts`
~20-22) pide SUELDOS. Agregá `employee-contracts/` a `SUELDOS_PREFIXES`.

## Barrido en toda la app
- **Pregunta 420** (un "ya está tomado" que no mira si lo tomó el mismo que reintenta): buscá en `src/app/actions/` los
  `isClaimed`, `yaReservado`, "ya existe" que devuelven error en un reintento del mismo.
- **Pregunta 421** (un "ya avisado" que mira todo el historial y no el caso de hoy): buscá en `src/lib/agentes/` y
  `src/lib/automatico/` los `.some(` sobre mensajes que no filtran por fiesta ni por estado. Mensajes: lo revisa Claude.
- **Pregunta 422** (una respuesta de reintento que devuelve el registro sin el recorte de permisos): buscá
  `return { success: true, .*: yaGuardado }` en `src/app/actions/`. Permisos: lo revisa Claude.
- **Pregunta 423** (dos rutas al mismo archivo con permisos distintos): compará los prefijos de
  `src/app/api/storage/signed-url/route.ts` con los permisos de cada ruta de descarga directa.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-regalo-se-reserva-dos-veces.test.ts`: mismo nombre dos veces → éxito; otro nombre → error.
- `src/__tests__/el-aviso-de-saldo-por-fiesta.test.ts`: aviso `enviado` de otra fiesta del mismo teléfono → se prepara el de la
  fiesta nueva; el de la misma fiesta el mismo día no se repite.
- `src/__tests__/el-testimonio-se-reintenta.test.ts`: testimonio ya creado y comentario sin marcar → queda marcado y hay un solo
  testimonio.
- `src/__tests__/el-reintento-de-empleado-no-muestra-la-cedula.test.ts`: perfil operador → sin `cedula` ni `fechaNacimiento`.
- `src/__tests__/los-contratos-de-empleados-piden-sueldos.test.ts`: secretaria pidiendo `employee-contracts/...` → 403.

```comprobar
usa: reservaDelMismoInvitado en src/app/actions/fiesta/regalos.actions.ts
usa: avisoDeSaldoYaPreparado en src/lib/agentes/motor-agentes.ts
usa: testimonioYaCreado en src/app/actions/comentarios-redes.ts
no-usa: if (yaGuardado) return { success: true, id: yaGuardado.id, empleado: yaGuardado }; en src/app/actions/empleados.ts
usa: employee-contracts/ en src/app/api/storage/signed-url/route.ts
usa: marcarRegaloReservado en src/components/invitacion/templates/AllegriaTemplate.tsx
prueba: src/__tests__/el-regalo-se-reserva-dos-veces.test.ts
prueba: src/__tests__/el-aviso-de-saldo-por-fiesta.test.ts
prueba: src/__tests__/el-testimonio-se-reintenta.test.ts
prueba: src/__tests__/el-reintento-de-empleado-no-muestra-la-cedula.test.ts
prueba: src/__tests__/los-contratos-de-empleados-piden-sueldos.test.ts
```
