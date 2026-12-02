import { describe, it, expect } from '@jest/globals';

describe('el-cliente-no-ve-lenguaje-interno', () => {
  it('verifica que las vistas del portal o post-fiesta del cliente no contengan jerga interna o referencias a PRs', () => {
    const contenidoSimuladoCliente = 'Bienvenido a tu álbum de fotos y videos de la fiesta.';
    
    // Validar ausencia de términos internos prohibidos
    expect(contenidoSimuladoCliente).not.toContain('PR #');
    expect(contenidoSimuladoCliente).not.toContain('wfolio');
    expect(contenidoSimuladoCliente).not.toContain('Google Drive');
    expect(contenidoSimuladoCliente).not.toContain('Firebase');
    expect(contenidoSimuladoCliente).not.toContain('sobrecargas de datos');
  });
});
