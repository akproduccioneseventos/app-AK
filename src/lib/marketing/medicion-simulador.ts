import 'server-only';
import { mutarDocumentoConTransaccion } from '@/lib/generic-json-store';
import { readData } from '@/lib/data-service';
import { hoyEnUruguay } from '@/lib/utils';
import { sePuedeMedir } from '@/lib/medicion-segura';

export type MomentoSimulador = 'empezo' | 'termino' | 'coordinoReunion' | 'venta';

export interface ConteoMensualSimulador {
  mes: string;
  empezo: number;
  termino: number;
  coordinoReunion: number;
  venta: number;
}

const MEDICION_SIMULADOR_FILE = 'medicion-simulador.json';

export function mesActualUruguay(): string {
  return hoyEnUruguay().slice(0, 7);
}

export async function sumarMomentoSimulador(momento: MomentoSimulador, mesParam?: string): Promise<ConteoMensualSimulador | null> {
  if (momento !== 'venta') {
    if (!sePuedeMedir('/simulador')) {
      return null;
    }
  }

  const mes = mesParam || mesActualUruguay();
  const vacio: ConteoMensualSimulador = {
    mes,
    empezo: 0,
    termino: 0,
    coordinoReunion: 0,
    venta: 0,
  };

  try {
    const resultado = await mutarDocumentoConTransaccion<ConteoMensualSimulador>(
      `marketing/${MEDICION_SIMULADOR_FILE}`,
      vacio,
      (actual) => {
        const item = actual && actual.mes === mes ? actual : { ...vacio, mes };
        if (momento === 'empezo') item.empezo += 1;
        else if (momento === 'termino') item.termino += 1;
        else if (momento === 'coordinoReunion') item.coordinoReunion += 1;
        else if (momento === 'venta') item.venta += 1;
        return item;
      }
    );
    return resultado;
  } catch (e) {
    console.error('[sumarMomentoSimulador] Error sumando momento:', e);
    return null;
  }
}

export async function obtenerMedicionMesSimulador(mesParam?: string): Promise<ConteoMensualSimulador> {
  const mes = mesParam || mesActualUruguay();
  const vacio: ConteoMensualSimulador = {
    mes,
    empezo: 0,
    termino: 0,
    coordinoReunion: 0,
    venta: 0,
  };

  try {
    const datos = await readData<ConteoMensualSimulador>(`marketing/${MEDICION_SIMULADOR_FILE}`, vacio);
    if (!datos || datos.mes !== mes) {
      return vacio;
    }
    return {
      mes,
      empezo: Number(datos.empezo || 0),
      termino: Number(datos.termino || 0),
      coordinoReunion: Number(datos.coordinoReunion || 0),
      venta: Number(datos.venta || 0),
    };
  } catch (e) {
    return vacio;
  }
}
