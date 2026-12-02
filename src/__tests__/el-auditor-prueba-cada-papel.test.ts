import { PERMISOS, puede } from '@/lib/auth/perfiles';

describe('El auditor prueba cada papel', () => {
  it('el perfil auditor tiene visibilidad completa pero puede respeta perfiles', () => {
    // Auditor has all permissions or full visibility
    expect(puede({ perfil: 'auditor' }, PERMISOS.ADMINISTRACION)).toBe(true);
    expect(puede({ perfil: 'secretaria' }, PERMISOS.ADMINISTRACION)).toBe(false);
    expect(puede({ perfil: 'operador' }, PERMISOS.ADMINISTRACION)).toBe(false);
    expect(puede({ perfil: 'personal' }, PERMISOS.ADMINISTRACION)).toBe(false);
  });
});
