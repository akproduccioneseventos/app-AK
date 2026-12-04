# Orden 427 — Robot, vuelta 64 (4/12/2026): el reenvío de mails al equipo sin permiso, la presentación que vuelve atrás y la cuenta con perfil roto

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 426** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y 3
son permisos: los revisa Claude línea por línea.

## Bloque 1 — Reenviar los mails de asignación pide permiso (PRIMERO)
`retryPersonalGoogleSync` (`src/app/actions/fiesta/personal.actions.ts` ~198-201) pide sólo `requireAppSession()` y llama
`syncFiestaToGoogleWorkspace(fiestaId, { reason: 'personal', sendEmails: true, forceEmail: true })`. Con `forceEmail` se
saltea el "ya enviado" (`src/app/actions/google-workspace.ts` ~412): cualquiera del equipo, incluido el perfil personal,
le vuelve a mandar a todo el equipo de cualquier fiesta el mail con rol, lugar y **pago** (`src/lib/google-workspace.ts`
~644), y deja un aviso nuevo en la fiesta.
- Pedí el mismo permiso que `updatePersonal` (~24 del mismo archivo): `requirePermiso(PERMISOS.ORGANIZACION)` y, si no
  pasa, `{ success: false, error }` sin tocar la fiesta ni mandar nada (función `puedeReenviarAsignaciones`).

## Bloque 2 — La presentación y la portada no vuelven atrás al guardar desde otra pantalla
`savePresentacionLedSettings` (`src/app/actions/contenido-publico.ts` ~75-122) escribe **todos** los campos con lo que
mande la pantalla. Dos pantallas guardan el mismo documento con lo que leyeron al abrir:
- el autoguardado de Ajustes > Contenido público (`src/components/settings/panels/contenido-publico.tsx` ~315-322);
- la configuración de la presentación (`src/app/(app)/empresa/presentacion-led/configuracion/page.tsx` ~169-173,
  `{ ...settings, planPagosImagenUrl, ... }`).
Ejemplo: se abre Ajustes con el plan de pagos A; en la otra pantalla se cambia a B y se guarda; en Ajustes se toca un
subtítulo y el autoguardado vuelve a escribir A. Las dos dicen "Guardado".
- La acción recibe `Partial<PresentacionLedSettings>` y, dentro de un guardado con turno (`mutateGenericJson` o el que use
  hoy el archivo), junta con lo guardado sólo los campos que llegan (función `juntarConLoGuardado`). La pantalla de
  configuración manda sólo `ledFotosServicios`, `ledFotosMenuItems` y `planPagosImagenUrl`; el panel de Ajustes manda sólo
  lo que edita.
- Lo mismo en `saveLandingSettings` (`src/app/actions/landing-editor.ts` ~45-54, la llama
  `src/app/(app)/empresa/landing-editor/page.tsx` ~178): junta con lo guardado usando `juntarConLoGuardado`.

## Bloque 3 — Una cuenta con perfil roto no entra a lo del dueño
`perfilDe` (`src/lib/auth/perfiles.ts` ~121-123) cae al rol viejo si el perfil no es válido, y `esAdministrador` (~150-153)
no. Con `{ perfil: 'xyz', role: 'admin' }`, `puede(..., ADMINISTRACION)` da **sí** y `esAdministrador` da **no**: según qué
control mire la acción, entra o no. La orden 233 decidió que un perfil que no existe no cae al rol.
- `perfilDe`: si `perfil` viene cargado y no es válido, devuelve `'personal'` (el que menos puede) en vez de mirar el rol
  (función `perfilRotoNoCaeAlRol`). Sin `perfil`, sigue como hoy (`perfilDesdeRolViejo`).

## Barrido en toda la app
- **Pregunta 393** (una acción que manda mensajes a personas pidiendo sólo sesión): buscá en `src/app/actions/` las
  funciones con `requireAppSession()` que llaman `sendEmails`, `forceEmail`, `sendGmail`, `enviarWhatsApp` o
  `sendPushNotification`. Permisos: listalo, lo revisa Claude.
- **Pregunta 394** (un documento de configuración guardado entero desde dos pantallas): buscá `save*Settings({ ...settings`
  y `save*Settings(settings)` en `src/app/` y `src/components/`, y si otra pantalla guarda el mismo archivo.
- **Pregunta 395** (dos controles de permiso que deciden distinto con el mismo usuario): buscá en `src/lib/auth/` las
  funciones que leen `perfil` y `role` y compará qué hacen con un perfil inválido.

## Qué tiene que comprobar cada prueba
- `src/__tests__/reenviar-asignaciones-pide-permiso.test.ts`: perfil personal → error, `syncFiestaToGoogleWorkspace` no se
  llama; perfil operador (con ORGANIZACION) → se llama.
- `src/__tests__/la-presentacion-no-vuelve-atras.test.ts`: base que devuelve copia por lectura; guardar plan B desde la
  configuración, después guardar un subtítulo desde Ajustes con la lectura vieja → queda B y el subtítulo nuevo. Lo mismo
  con la portada.
- `src/__tests__/perfil-roto-no-es-duenio.test.ts`: `{ perfil: 'xyz', role: 'admin' }` → `puede(..., ADMINISTRACION)` y
  `esAdministrador` dan los dos `false`.

```comprobar
usa: puedeReenviarAsignaciones en src/app/actions/fiesta/personal.actions.ts
usa: juntarConLoGuardado en src/app/actions/contenido-publico.ts
usa: juntarConLoGuardado en src/app/actions/landing-editor.ts
no-usa: ...settings, en src/app/(app)/empresa/presentacion-led/configuracion/page.tsx
usa: perfilRotoNoCaeAlRol en src/lib/auth/perfiles.ts
prueba: src/__tests__/reenviar-asignaciones-pide-permiso.test.ts
prueba: src/__tests__/la-presentacion-no-vuelve-atras.test.ts
prueba: src/__tests__/perfil-roto-no-es-duenio.test.ts
```
