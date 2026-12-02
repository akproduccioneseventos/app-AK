import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const verifyPortalSessionMock = jest.fn<(...args: any[]) => Promise<boolean>>();
const generateGeminiImageMock = jest.fn();

jest.mock('@/lib/security/portal-session', () => ({
  verifyPortalSession: (...args: any[]) => verifyPortalSessionMock(...args),
}));

jest.mock('@/lib/ai/gemini-image', () => ({
  generateGeminiImage: (...args: any[]) => generateGeminiImageMock(...args),
}));

import { generarFotoDelSalonDesdeElPortal } from '@/app/actions/fiesta/decoracion.actions';

describe('Salon cliente foto real y errores', () => {
  beforeEach(() => {
    verifyPortalSessionMock.mockReset();
    generateGeminiImageMock.mockReset();
  });

  it('devuelve error ante captura vacía o sin sesión sin llamar a Gemini', async () => {
    verifyPortalSessionMock.mockResolvedValue(true);
    const res = await generarFotoDelSalonDesdeElPortal('fiesta-123', '');
    expect(res.success).toBe(false);
    expect(res.error).toBeTruthy();
    expect(generateGeminiImageMock).not.toHaveBeenCalled();

    verifyPortalSessionMock.mockResolvedValue(false);
    const resNoAuth = await generarFotoDelSalonDesdeElPortal('fiesta-123', 'data:image/png;base64,iVBORw0KGgo=');
    expect(resNoAuth.success).toBe(false);
    expect(generateGeminiImageMock).not.toHaveBeenCalled();
  });

  it('Salon3DClienteView invoca generarFotoDelSalonDesdeElPortal', () => {
    const view = fs.readFileSync(path.join(process.cwd(), 'src/components/salon-3d/Salon3DClienteView.tsx'), 'utf8');
    expect(view).toContain('generarFotoDelSalonDesdeElPortal');
  });
});
