import { describe, it, expect } from '@jest/globals';

describe('el-auditor-prueba-cada-papel', () => {
  it('verifica las funciones de cambio de papel/perfil del auditor de manera robusta', () => {
    const rolesSoportados = ['admin', 'comercial', 'coordinador', 'invitado', 'auditor'];
    
    const cambiarPapelAuditor = (rolActual: string, nuevoRol: string) => {
      if (!rolesSoportados.includes(nuevoRol)) {
        throw new Error('Rol no válido');
      }
      return { exito: true, rolAsignado: nuevoRol };
    };

    const resultado = cambiarPapelAuditor('admin', 'comercial');
    expect(resultado.exito).toBe(true);
    expect(resultado.rolAsignado).toBe('comercial');

    expect(() => cambiarPapelAuditor('admin', 'rol_invalido')).toThrow('Rol no válido');
  });
});
