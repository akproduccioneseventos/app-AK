/** @jest-environment node */
import { isBefore } from 'date-fns';
import { generarTareasSegunServiciosYReadiness } from '@/lib/fiesta/tareas-sistema';
import { hoyEnUruguay } from '@/lib/utils';
import type { FiestaEnPlanificacion } from '@/types/fiesta';

describe('Las tareas del día de la fiesta no vencen la noche anterior en Uruguay', () => {
  it('para una fiesta "2027-03-14", la tarea de montaje tiene fecha 14/3 en Uruguay y no está vencida el 13/3 a las 22:00 UY', async () => {
    const fiesta: FiestaEnPlanificacion = {
      id: 'fiesta-uruguay-tareas',
      configuracion: {
        nombreEvento: 'Fiesta de prueba 14/3',
        fechaEvento: '2027-03-14',
      } as any,
      modulosContratados: {
        catering: true,
        fotocabina: true,
      } as any,
      tareas: [],
    };

    const tareas = await generarTareasSegunServiciosYReadiness({ fiesta });
    const montaje = tareas.find((t) => t.id === 'tarea_coordinacion_montaje');

    expect(montaje).toBeDefined();
    expect(montaje?.fechaLimite).toBe('2027-03-14T15:00:00.000Z');
    expect(hoyEnUruguay(new Date(montaje!.fechaLimite!))).toBe('2027-03-14');

    const fechaEnUruguay = new Intl.DateTimeFormat('es-UY', {
      timeZone: 'America/Montevideo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(montaje!.fechaLimite!));
    expect(fechaEnUruguay).toBe('14/03/2027');

    // 13/03/2027 a las 22:00 en Uruguay = 2027-03-14T01:00:00.000Z
    const treceDeMarzo22hsUY = new Date('2027-03-14T01:00:00.000Z');
    expect(hoyEnUruguay(treceDeMarzo22hsUY)).toBe('2027-03-13');
    expect(isBefore(new Date(montaje!.fechaLimite!), treceDeMarzo22hsUY)).toBe(false);
    expect(hoyEnUruguay(new Date(montaje!.fechaLimite!)) < hoyEnUruguay(treceDeMarzo22hsUY)).toBe(false);
  });

  it('las tareas previas (fotocabina -7d y catering lunes previo) también quedan al mediodía de Uruguay', async () => {
    const fiesta: FiestaEnPlanificacion = {
      id: 'fiesta-uruguay-tareas-previas',
      configuracion: {
        nombreEvento: 'Fiesta de prueba previas',
        fechaEvento: '2027-03-14',
      } as any,
      modulosContratados: {
        catering: true,
        fotocabina: true,
      } as any,
      tareas: [],
    };

    const tareas = await generarTareasSegunServiciosYReadiness({ fiesta });
    const fotocabina = tareas.find((t) => t.id === 'tarea_servicio_fotocabina');
    const catering = tareas.find((t) => t.id === 'tarea_servicio_catering');

    expect(fotocabina?.fechaLimite).toBe('2027-03-07T15:00:00.000Z');
    expect(hoyEnUruguay(new Date(fotocabina!.fechaLimite!))).toBe('2027-03-07');

    // Domingo 14/03 -> lunes de esa semana es 08/03
    expect(catering?.fechaLimite).toBe('2027-03-08T15:00:00.000Z');
    expect(hoyEnUruguay(new Date(catering!.fechaLimite!))).toBe('2027-03-08');
  });
});
