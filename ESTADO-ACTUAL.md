# ESTADO ACTUAL

- **Rama actual**: `gemini/fix-ingreso-y-auditoria-v2`
- **Trabajo realizado hoy (03/12/2026)**:
  - Corrección de `verifyValue` y `loginUser` en `auth.ts` con ID real de `users` y `versionDeSesion`.
  - Creación de `resolvePrimaryAdminSessionIdentity` en `simple-auth.ts` para que el ingreso por contraseña y recuperación de admin usen la identidad real sin expulsar al usuario.
  - Botón de mostrar/ocultar contraseña e internacionalización/acentos en `login/page.tsx`.
  - Inclusión de `/api/simulador/medicion` en `PUBLIC_EXACT_PATHS`.
  - Pruebas unitarias en `src/__tests__/el-ingreso-con-clave-no-te-saca.test.ts`.
- **Pendiente**: Órdenes 383–386 y robot nocturno por Claude.
