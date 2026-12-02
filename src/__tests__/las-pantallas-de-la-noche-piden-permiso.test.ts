jest.mock('@/lib/auth/event-access', () => ({
  requireEventPermission: jest.fn(),
}));

import { requireEventPermission } from '@/lib/auth/event-access';
import { PERMISOS } from '@/lib/auth/perfiles';
import { nextScreenItem } from '@/app/actions/fiesta/screen-mode.actions';
import { revelarRespuestaTrivia } from '@/app/actions/games.actions';

describe('Las pantallas de la noche piden permiso', () => {
  beforeEach(() => {
    (requireEventPermission as jest.Mock)
      .mockReset()
      .mockRejectedValue(new Error('Tu usuario no tiene permiso para controlar este evento.'));
  });

  it('nextScreenItem exige permiso NOCHE y rechaza sin autorización', async () => {
    await expect(nextScreenItem('fiesta-123')).rejects.toThrow('Tu usuario no tiene permiso');
    expect(requireEventPermission).toHaveBeenCalledWith('fiesta-123', PERMISOS.NOCHE);
  });

  it('revelarRespuestaTrivia exige permiso NOCHE y rechaza sin autorización', async () => {
    const res = await revelarRespuestaTrivia('fiesta-123');
    expect(res.success).toBe(false);
    expect(res.error).toContain('Tu usuario no tiene permiso');
    expect(requireEventPermission).toHaveBeenCalledWith('fiesta-123', PERMISOS.NOCHE);
  });
});
