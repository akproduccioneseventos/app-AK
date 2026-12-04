/**
 * @fileOverview A centralized service for reading and writing data.
 * Firestore is the single source of truth for all environments.
 */
import 'server-only';

import { syncToFirestore, readFromFirestore } from "./firebase-sync";
import { readGenericJsonFile, syncGenericJsonFile, leerGenericJsonParaGuardarEncima, mutateGenericJsonArray } from "./generic-json-store";
import { isSafeTopLevelJsonFile } from "./backup/backup-registry";
import * as logger from "./logger";
import { esLecturaFallida, marcarLecturaFallida, sacarMarcas } from "./marca-de-lectura";
import { scheduleAutoBackupAfterWrite } from "./backup/schedule-after-write";
import { exigirQueSePuedaGuardar } from "./auth/solo-lectura";

const VENTANA_LECTURA_FALLIDA_MS = 5 * 60 * 1000;
const lecturasFallidasRecientes = new Map<string, number>();

function registrarLecturaFallida(normalizedFilePath: string): void {
  lecturasFallidasRecientes.set(normalizedFilePath, Date.now());
}

function fueLecturaFallidaReciente(normalizedFilePath: string): boolean {
  const ts = lecturasFallidasRecientes.get(normalizedFilePath);
  if (!ts) return false;
  if (Date.now() - ts > VENTANA_LECTURA_FALLIDA_MS) {
    lecturasFallidasRecientes.delete(normalizedFilePath);
    return false;
  }
  return true;
}

export function limpiarLecturasFallidasDePrueba(): void {
  lecturasFallidasRecientes.clear();
}

export interface WriteDataOptions {
  skipAutoBackup?: boolean;
  /**
   * Solo para restaurar un respaldo: la lista entera manda, tambien sobre los cobros y
   * sobre lo que hay que borrar. Cualquier otro guardado de presupuestos o facturas toma
   * los cobros de la base y no borra por omision (ver los-cobros-no-se-pisan.ts).
   */
  esRestauracion?: boolean;
}

function shouldUseLocalJsonOnly(): boolean {
  return process.env.AK_USE_LOCAL_JSON_ONLY === "true";
}

function shouldAllowLocalJsonWrites(): boolean {
  return (
    shouldUseLocalJsonOnly() &&
    process.env.AK_ALLOW_LOCAL_JSON_WRITES === "true"
  );
}

async function readLocalJsonFallback<T>(
  normalizedFilePath: string,
): Promise<T | null> {
  try {
    const fs = await import("fs/promises");
    const path = await import("path");
    const localCandidates = [
      path.join(process.cwd(), "data", normalizedFilePath),
      path.join(process.cwd(), "src", "data", normalizedFilePath),
    ];
    for (const localPath of localCandidates) {
      try {
        const raw = await fs.readFile(localPath, "utf-8");
        const parsed = JSON.parse(raw);
        if (!logger.isBuildTime()) {
          logger.warn(
            `[readData] FALLBACK JSON usado para "${normalizedFilePath}"; Firestore vacio o no disponible.`,
          );
        }
        return parsed as T;
      } catch {
        // try next candidate
      }
    }
  } catch {
    // local filesystem fallback unavailable
  }
  return null;
}

async function writeLocalJsonFallback<T>(
  normalizedFilePath: string,
  data: T,
): Promise<void> {
  try {
    const fs = await import("fs/promises");
    const path = await import("path");
    const localCandidates = [
      path.join(process.cwd(), "data", normalizedFilePath),
      path.join(process.cwd(), "src", "data", normalizedFilePath),
    ];
    for (const localPath of localCandidates) {
      try {
        await fs.mkdir(path.dirname(localPath), { recursive: true });
        await fs.writeFile(localPath, JSON.stringify(sacarMarcas(data), null, 2), "utf-8");
      } catch {
        // ignore write error for this candidate, try others
      }
    }
  } catch (e) {
    logger.error(
      `[writeLocalJsonFallback] Error escribiendo copia local de "${normalizedFilePath}":`,
      e,
    );
  }
}

/**
 * LEER SABIENDO SI DE VERDAD SE PUDO LEER.
 *
 * **Lo encontro Codex el 17 de septiembre de 2026.** `readData` nunca falla a la vista: si la
 * base no contesta, prueba los respaldos y, si tampoco, **devuelve la lista vacia**. Para casi
 * toda la app eso esta bien —una pantalla vacia es mejor que una pantalla rota—, pero para el
 * respaldo es lo peor que puede pasar: guarda cero fiestas **como si la empresa no tuviera
 * ninguna**, lo marca completo, y la rotacion borra la copia buena.
 *
 * Por eso ahora hay una version que ademas del dato dice **si hubo falla**. La de siempre queda
 * igual para todos los demas.
 */
/**
 * Tope de espera para LEER de la base.
 *
 * **Por que existe, y es lo que tiraba la app abajo.** Delante del servidor hay un portero
 * que corta cualquier pedido que pase de unos diez segundos. Si una lectura de la base se
 * quedaba colgada, el pedido entero llegaba a ese corte y el visitante no veia una pantalla
 * vacia: veia **el error del servidor**, con la app aparentemente caida. Asi se reporto en
 * produccion el 10 de setiembre de 2026.
 *
 * Con el tope, a los ocho segundos la lectura se da por fallada **antes** de que corte el
 * portero. Ahi entra el camino que ya existia: se prueba el otro deposito, despues la copia
 * local, y si no hay nada se devuelve el valor por defecto. La pantalla abre.
 *
 * **Se usa solo para leer, nunca para guardar.** Un guardado cortado por tiempo puede haber
 * quedado hecho igual, y decirle a alguien "no se guardo" cuando si se guardo es peor que
 * esperar: con un cobro, seria cobrarle dos veces.
 *
 * Y la falla se sigue contando como falla (`huboFalla`), para que el respaldo no guarde cero
 * fiestas como si la empresa no tuviera ninguna.
 */
const TOPE_DE_LECTURA_MS = 8000;
const UMBRAL_LECTURA_LENTA_MS = 3000;
const ARCHIVO_LECTURAS_LENTAS = "lecturas-lentas.json";
const MAX_LECTURAS_LENTAS = 200;

export interface RegistroLecturaLenta {
  archivo: string;
  duracionMs: number;
  hora: string;
}

function registrarLecturaLenta(normalizedFilePath: string, inicioMs: number): void {
  if (normalizedFilePath === ARCHIVO_LECTURAS_LENTAS) return;
  const duracionMs = Date.now() - inicioMs;
  if (duracionMs <= UMBRAL_LECTURA_LENTA_MS) return;
  if (logger.isBuildTime()) return;
  if (shouldUseLocalJsonOnly() && !shouldAllowLocalJsonWrites()) return;

  const registro: RegistroLecturaLenta = {
    archivo: normalizedFilePath,
    duracionMs,
    hora: new Date().toISOString(),
  };

  try {
    void Promise.resolve(
      mutateGenericJsonArray<RegistroLecturaLenta>(
        ARCHIVO_LECTURAS_LENTAS,
        (lista) => [...(Array.isArray(lista) ? lista : []), registro].slice(-MAX_LECTURAS_LENTAS),
      ),
    ).catch(() => undefined);
  } catch {
    // Registro no bloqueante: nunca debe interferir con la lectura principal.
  }
}

class LecturaDemorada extends Error {
  readonly esLecturaDemorada = true;
  constructor(queSeLeia: string) {
    super(`La base no contesto a tiempo leyendo ${queSeLeia}.`);
  }
}

/**
 * El tope es UNO para toda la lectura, no uno por intento.
 *
 * Con un tope por intento, una base colgada sumaba ocho segundos del primer deposito mas
 * ocho del segundo: dieciseis en total, o sea **mas que los diez del portero**, y el arreglo
 * no arreglaba nada. Por eso se reparte un unico plazo entre todos los intentos.
 */
function conTopeDeLectura<T>(tarea: Promise<T>, queSeLeia: string, vence: number): Promise<T> {
  const restante = Math.max(0, vence - Date.now());
  let reloj: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    tarea,
    new Promise<never>((_, rechazar) => {
      reloj = setTimeout(() => rechazar(new LecturaDemorada(queSeLeia)), restante);
    }),
  ]).finally(() => {
    if (reloj) clearTimeout(reloj);
  });
}

export async function readDataConDetalle<T>(
  filePath: string,
  defaultValue: T,
  opciones: { topeMs?: number } = {},
): Promise<{ valor: T; huboFalla: boolean; motivo?: string }> {
  if (filePath.includes("..") || filePath.startsWith("/"))
    throw new Error("Invalid data file path");
  const normalizedFilePath = filePath.replace(/\\/g, "/");
  // El plazo se cuenta desde aca y lo comparten todos los intentos.
  // El respaldo lee colecciones enteras y necesita más tiempo que una pantalla (12/11/2026:
  // con el tope de pantalla fallaba siempre y hacía un mes que no había copia buena).
  const inicioMs = Date.now();
  const vence = inicioMs + (opciones.topeMs ?? TOPE_DE_LECTURA_MS);
  const tiempoDeConsulta = opciones.topeMs ? Math.max(3500, opciones.topeMs - 1000) : undefined;

  try {
    if (shouldUseLocalJsonOnly()) {
      const fallbackData = await readLocalJsonFallback<T>(normalizedFilePath);
      return { valor: fallbackData ?? defaultValue, huboFalla: false };
    }

    try {
      const data = await conTopeDeLectura(readFromFirestore(normalizedFilePath, { conMarcas: true, propagarErrores: true, tiempoMs: tiempoDeConsulta }), normalizedFilePath, vence);
      if (data !== null && data !== undefined) {
        if (Array.isArray(defaultValue) && !Array.isArray(data))
          return { valor: defaultValue, huboFalla: true };
        return { valor: data as T, huboFalla: false };
      }
      const genericData = await conTopeDeLectura(readGenericJsonFile(normalizedFilePath), normalizedFilePath, vence);
      if (genericData !== null && genericData !== undefined) {
        if (Array.isArray(defaultValue) && !Array.isArray(genericData))
          return { valor: defaultValue, huboFalla: true };
        return { valor: genericData as T, huboFalla: false };
      }
      const fallbackData = await readLocalJsonFallback<T>(normalizedFilePath);
      if (fallbackData !== null) return { valor: fallbackData, huboFalla: false };
      // No hay dato en ningun lado y nada fallo: esto todavia no se escribio nunca.
      return { valor: defaultValue, huboFalla: false };
    } catch (e) {
      const motivo = e instanceof Error ? e.message : String(e);
      if (!logger.isBuildTime() || !logger.isDefaultCredentialError(e)) {
        logger.error(
          `[readData] Error leyendo ${normalizedFilePath} desde Firestore:`,
          logger.compactError(e),
        );
      }
      try {
        const genericData = await conTopeDeLectura(readGenericJsonFile(normalizedFilePath), normalizedFilePath, vence);
        if (genericData !== null && genericData !== undefined) {
          if (Array.isArray(defaultValue) && !Array.isArray(genericData))
            return { valor: defaultValue, huboFalla: true };
          return { valor: genericData as T, huboFalla: true, motivo };
        }
      } catch {
        // Si el segundo intento tambien se cae, sigue siendo una falla de lectura.
      }
      const fallbackData = await readLocalJsonFallback<T>(normalizedFilePath);
      // El archivo local puede estar viejo: sirve para mostrar, no para dar por buena una copia.
      if (fallbackData !== null) return { valor: fallbackData, huboFalla: true, motivo };
      return { valor: defaultValue, huboFalla: true, motivo };
    }
  } finally {
    registrarLecturaLenta(normalizedFilePath, inicioMs);
  }
}

export async function readData<T>(
  filePath: string,
  defaultValue: T,
): Promise<T> {
  const { valor, huboFalla, motivo } = await readDataConDetalle(filePath, defaultValue);
  if (huboFalla) {
    const normalizedFilePath = filePath.replace(/\\/g, "/");
    registrarLecturaFallida(normalizedFilePath);
    return marcarLecturaFallida(valor, motivo);
  }
  return valor;
}

export async function writeData<T>(
  filePath: string,
  data: T,
  sortFn?: (a: any, b: any) => number,
  options?: WriteDataOptions,
): Promise<void> {
  await exigirQueSePuedaGuardar();
  if (filePath.includes("..") || filePath.startsWith("/"))
    throw new Error("Invalid data file path");

  const normalizedFilePath = filePath.replace(/\\/g, "/");
  if (options?.esRestauracion) {
    lecturasFallidasRecientes.delete(normalizedFilePath);
  }
  const lecturaFallida = !options?.esRestauracion && (
    esLecturaFallida(data) || fueLecturaFallidaReciente(normalizedFilePath)
  );
  if (lecturaFallida && Array.isArray(data) && data.length === 0) {
    throw new Error('No se guardó la lista vacía porque la última lectura falló.');
  }
  let dataToWrite: T = data;
  if (Array.isArray(data) && sortFn)
    dataToWrite = [...data].sort(sortFn) as unknown as T;

  if (shouldUseLocalJsonOnly()) {
    if (shouldAllowLocalJsonWrites()) {
      await writeLocalJsonFallback(normalizedFilePath, dataToWrite);
      return;
    }
    throw new Error(
      "La escritura esta deshabilitada en el modo local de pruebas.",
    );
  }

  try {
    await syncToFirestore(normalizedFilePath, dataToWrite, {
      esRestauracion: options?.esRestauracion,
      lecturaFallida,
    });
    if (isSafeTopLevelJsonFile(normalizedFilePath)) {
      const persisted = await readFromFirestore(normalizedFilePath);
      if (persisted === null || persisted === undefined) {
        await syncGenericJsonFile(normalizedFilePath, dataToWrite);
      }
    }
    await writeLocalJsonFallback(normalizedFilePath, dataToWrite);
  } catch (err) {
    logger.error(
      `[writeData] Error escribiendo ${filePath} en Firestore:`,
      err,
    );
    throw new Error(
      `Error al guardar datos en Firestore: ${err instanceof Error ? err.message : err}`,
    );
  }

  await scheduleAutoBackupAfterWrite(normalizedFilePath, options);
}

function validateCollectionMutationInput(filePath: string, collectionName: string, documentId: string) {
  if (filePath.includes("..") || filePath.startsWith("/"))
    throw new Error("Invalid data file path");
  if (!/^[a-zA-Z0-9_-]+$/.test(collectionName))
    throw new Error("Invalid Firestore collection name");
  if (!documentId || documentId.includes("/"))
    throw new Error("Invalid Firestore document id");
}

function cleanCollectionItem<T extends object>(item: T): T {
  // La marca de lectura (marca-de-lectura.ts) nunca se guarda.
  return sacarMarcas(item);
}

async function refreshCollectionFallback(
  normalizedFilePath: string,
  options?: WriteDataOptions,
  /** Solo al borrar: si la coleccion quedo vacia de verdad, la copia local tambien queda vacia. */
  coleccionTrasBorrar?: string,
): Promise<void> {
  const persisted = await readFromFirestore(normalizedFilePath);
  if (persisted !== null && persisted !== undefined) {
    await writeLocalJsonFallback(normalizedFilePath, persisted);
  } else if (coleccionTrasBorrar) {
    // readFromFirestore devuelve null tanto para "coleccion vacia" como para "la lectura fallo".
    // Se vacia la copia SOLO si una lectura directa sale bien y confirma que no queda nada;
    // si la lectura falla, la copia no se toca (una caida nunca vacia datos).
    try {
      const { dbAdmin } = await import("./firebase/server");
      if (dbAdmin) {
        const snapshot = await dbAdmin.collection(coleccionTrasBorrar).limit(1).get();
        if (snapshot.empty) await writeLocalJsonFallback(normalizedFilePath, []);
      }
    } catch (err) {
      logger.warn(`[deleteDataItem] No se pudo confirmar que ${coleccionTrasBorrar} quedo vacia:`, logger.compactError(err));
    }
  }
  await scheduleAutoBackupAfterWrite(normalizedFilePath, options);
}

export async function createDataItem<T extends object>(
  filePath: string,
  collectionName: string,
  documentId: string,
  item: T,
  options?: WriteDataOptions,
): Promise<void> {
  await exigirQueSePuedaGuardar();
  validateCollectionMutationInput(filePath, collectionName, documentId);
  if (shouldUseLocalJsonOnly()) {
    throw new Error("La escritura esta deshabilitada en el modo local de pruebas.");
  }

  const normalizedFilePath = filePath.replace(/\\/g, "/");
  const { dbAdmin } = await import("./firebase/server");
  if (!dbAdmin) throw new Error("Firestore no esta disponible.");
  await dbAdmin.collection(collectionName).doc(documentId).create({
    ...cleanCollectionItem(item),
    _syncedAt: new Date().toISOString(),
  });
  await refreshCollectionFallback(normalizedFilePath, options);
}

export async function updateDataItem<T extends object>(
  filePath: string,
  collectionName: string,
  documentId: string,
  item: T,
  options?: WriteDataOptions,
): Promise<boolean> {
  await exigirQueSePuedaGuardar();
  validateCollectionMutationInput(filePath, collectionName, documentId);
  if (shouldUseLocalJsonOnly()) {
    throw new Error("La escritura esta deshabilitada en el modo local de pruebas.");
  }

  const normalizedFilePath = filePath.replace(/\\/g, "/");
  const { dbAdmin } = await import("./firebase/server");
  if (!dbAdmin) throw new Error("Firestore no esta disponible.");
  const ref = dbAdmin.collection(collectionName).doc(documentId);
  let updated = false;
  await dbAdmin.runTransaction(async (transaction) => {
    // La base repite esto si otro guardo en el medio: vale el intento que se guarda.
    updated = false;
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return;
    transaction.set(ref, {
      ...cleanCollectionItem(item),
      _syncedAt: new Date().toISOString(),
    });
    updated = true;
  });
  if (updated) await refreshCollectionFallback(normalizedFilePath, options);
  return updated;
}

export async function deleteDataItem(
  filePath: string,
  collectionName: string,
  documentId: string,
  options?: WriteDataOptions,
): Promise<boolean> {
  await exigirQueSePuedaGuardar();
  validateCollectionMutationInput(filePath, collectionName, documentId);
  if (shouldUseLocalJsonOnly()) {
    throw new Error("La escritura esta deshabilitada en el modo local de pruebas.");
  }

  const normalizedFilePath = filePath.replace(/\\/g, "/");
  const { dbAdmin } = await import("./firebase/server");
  if (!dbAdmin) throw new Error("Firestore no esta disponible.");
  const ref = dbAdmin.collection(collectionName).doc(documentId);
  let deleted = false;
  await dbAdmin.runTransaction(async (transaction) => {
    deleted = false; // la base puede repetir esto
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return;
    transaction.delete(ref);
    deleted = true;
  });
  if (deleted) await refreshCollectionFallback(normalizedFilePath, options, collectionName);
  return deleted;
}

/**
 * Cambia UN registro de una coleccion, leyendo y escribiendo **dentro de la misma transaccion
 * de la base**.
 *
 * **Por que existe.** Leer la lista, cambiarla y escribirla entera pierde cambios cuando dos
 * personas guardan a la vez. Un turno en memoria lo arregla en un servidor, pero la app puede
 * correr en **hasta cuatro servidores a la vez** y cada uno tiene su propio turno: lo encontro
 * Codex el 23 de setiembre de 2026 en fotos, salones y pagos de salones. La transaccion vive en
 * la base, que es una sola: si otro cambio el registro en el medio, se vuelve a leer y se
 * reintenta solo.
 *
 * Devuelve el registro como quedo, o `null` si no existe (o si `cambiar` devuelve `null`).
 */
export async function mutateDataItem<T extends object>(
  filePath: string,
  collectionName: string,
  documentId: string,
  cambiar: (actual: T) => T | null,
  options?: WriteDataOptions,
): Promise<T | null> {
  await exigirQueSePuedaGuardar();
  validateCollectionMutationInput(filePath, collectionName, documentId);
  if (shouldUseLocalJsonOnly()) {
    throw new Error("La escritura esta deshabilitada en el modo local de pruebas.");
  }

  const normalizedFilePath = filePath.replace(/\\/g, "/");
  const { dbAdmin } = await import("./firebase/server");
  if (!dbAdmin) throw new Error("Firestore no esta disponible.");
  const ref = dbAdmin.collection(collectionName).doc(documentId);
  let resultado: T | null = null;
  await dbAdmin.runTransaction(async (transaction) => {
    resultado = null;
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return;
    const { _syncedAt, ...actual } = snapshot.data() as T & { _syncedAt?: string };
    void _syncedAt;
    const nuevo = cambiar(actual as T);
    if (!nuevo) return;
    const { FieldValue } = await import("firebase-admin/firestore");
    const payload: Record<string, unknown> = { ...(nuevo as unknown as Record<string, unknown>) };
    for (const [k, v] of Object.entries(nuevo as unknown as Record<string, unknown>)) {
      if (v === undefined) {
        payload[k] = FieldValue.delete();
      }
    }
    // Con `merge: true`, un campo que el cambio SACÓ del registro (`delete x.campo` o `...rest`) quedaba vivo en la
    // base: un mensaje vuelto a "pendiente" seguía con su fecha de enviado (revisión de la entrega 1393, 13/11/2026).
    // Lo que estaba antes y ya no viene, se borra.
    for (const k of Object.keys(actual as Record<string, unknown>)) {
      if (!(k in payload)) payload[k] = FieldValue.delete();
    }
    transaction.set(ref, { ...cleanCollectionItem(payload as unknown as T), _syncedAt: new Date().toISOString() }, { merge: true });
    resultado = nuevo;
  });
  if (resultado) await refreshCollectionFallback(normalizedFilePath, options);
  return resultado;
}

function deepMerge(target: any, source: any): any {
  if (Array.isArray(target) && Array.isArray(source)) {
    const merged = [...target];
    source.forEach((sourceItem, index) => {
      if (
        sourceItem &&
        typeof sourceItem === "object" &&
        "id" in sourceItem &&
        sourceItem.id
      ) {
        const targetIndex = merged.findIndex(
          (item) =>
            item &&
            typeof item === "object" &&
            "id" in item &&
            item.id === sourceItem.id,
        );
        if (targetIndex > -1) {
          merged[targetIndex] = deepMerge(merged[targetIndex], sourceItem);
        } else {
          merged.push(sourceItem);
        }
      } else if (index < merged.length) {
        merged[index] = deepMerge(merged[index], sourceItem);
      } else {
        merged.push(sourceItem);
      }
    });
    return merged;
  }
  if (
    target &&
    typeof target === "object" &&
    source &&
    typeof source === "object"
  ) {
    const result = { ...target };
    for (const key of Object.keys(source)) {
      if (key in target) {
        result[key] = deepMerge(target[key], source[key]);
      } else {
        result[key] = source[key];
      }
    }
    return result;
  }
  return source;
}

export async function updateDataPartial<T extends Record<string, any>>(
  filePath: string,
  partialData: Partial<T>,
  options?: WriteDataOptions,
): Promise<void> {
  await exigirQueSePuedaGuardar();
  if (filePath.includes("..") || filePath.startsWith("/"))
    throw new Error("Invalid data file path");

  const normalizedFilePath = filePath.replace(/\\/g, "/");

  if (shouldUseLocalJsonOnly()) {
    throw new Error(
      "La escritura esta deshabilitada en el modo local de pruebas.",
    );
  }

  try {
    await syncToFirestore(normalizedFilePath, partialData, { esParcial: true });
    if (isSafeTopLevelJsonFile(normalizedFilePath)) {
      // Si NO se pudo leer lo que habia, no se guarda: guardar encima con la mano
      // vacia borraria todo lo demas del documento. Ver el comentario largo en
      // leerGenericJsonParaGuardarEncima.
      const lectura = await leerGenericJsonParaGuardarEncima(normalizedFilePath);
      if (!lectura.sePudoLeer) {
        throw new Error(
          'No se pudo leer lo que ya estaba guardado, asi que el cambio no se guardo para no borrar el resto. Probá de nuevo en un momento.',
        );
      }
      const existing = (lectura.datos as Record<string, any>) || {};
      const merged = deepMerge(existing, partialData);
      await syncGenericJsonFile(normalizedFilePath, merged);
      await writeLocalJsonFallback(normalizedFilePath, merged);
    } else {
      const existing =
        (await readLocalJsonFallback<T>(normalizedFilePath)) || ({} as T);
      const merged = deepMerge(existing, partialData);
      await writeLocalJsonFallback(normalizedFilePath, merged);
    }
  } catch (err) {
    logger.error(
      `[updateDataPartial] Error actualizando ${filePath} en Firestore:`,
      err,
    );
    throw new Error(
      `Error al actualizar datos en Firestore: ${err instanceof Error ? err.message : err}`,
    );
  }

  await scheduleAutoBackupAfterWrite(normalizedFilePath, options);
}
