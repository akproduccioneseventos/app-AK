'use server';

import type { Firestore } from 'firebase-admin/firestore';
import { readData, readDataConDetalle, writeData } from '@/lib/data-service';
import { BACKUP_COLLECTIONS, getBackupValueCount, isRestorableDataFile } from '@/lib/backup/backup-registry';
import { decodeSnapshotValue, encodeSnapshotValue, type EncodedSnapshotChunk } from '@/lib/backup/snapshot-codec';
import { requireAppSession, requirePermiso } from '@/lib/auth/require-session';
import { PERMISOS } from '@/lib/auth/perfiles';
import { AUTO_BACKUP_INTERNAL_TOKEN } from '@/lib/backup/internal-token';
import { avisarAlDuenio } from '@/lib/asistente/avisar-al-duenio';
import { esLecturaFallida } from '@/lib/marca-de-lectura';

const LEGACY_SNAPSHOTS_FILE = '_backup-snapshots.json';
const SNAPSHOTS_COLLECTION = 'backup_snapshots_v2';
const AUTO_BACKUP_STATE_COLLECTION = 'backup_system';
const AUTO_BACKUP_STATE_DOCUMENT = 'auto_backup';
const MAX_SNAPSHOTS = 15;
const FIRESTORE_BATCH_SIZE = 400;
const AUTO_BACKUP_INTERVAL_MS = 30 * 60 * 1000;
const AUTO_BACKUP_LEASE_MS = 5 * 60 * 1000;
const AUTO_BACKUP_RETRY_MS = 10 * 60 * 1000;

interface LegacySnapshotEntry {
  name: string;
  timestamp: string;
  isAuto: boolean;
  data: Record<string, any>;
}

interface SnapshotFileManifest {
  file: string;
  fileIndex: number;
  chunks: number;
  count: number;
}

interface SnapshotManifest {
  name: string;
  timestamp: string;
  isAuto: boolean;
  status: 'complete';
  version: 2;
  collections: number;
  files: SnapshotFileManifest[];
}

interface StoredSnapshotChunk {
  fileIndex: number;
  chunkIndex: number;
  content: string;
}

export interface RestorePoint {
  name: string;
  timestamp: string;
  displayDate: string;
  isAuto: boolean;
  collections: number;
}

export interface RestoreSummaryItem {
  file: string;
  count: number;
}

export interface AutoBackupStatus {
  lastSuccessfulBackup: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  isStale: boolean; // más de 24 horas sin respaldo exitoso
  hasRepeatedErrors: boolean; // 2 o más fallas consecutivas
}

let autoBackupPromise: Promise<void> | null = null;

function getDisplayDate(timestamp: string, isAuto: boolean) {
  return `${isAuto ? 'AUTO: ' : 'MANUAL: '}${new Date(timestamp).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'medium' })}`;
}

function toRestorePoint(snapshot: Pick<SnapshotManifest, 'name' | 'timestamp' | 'isAuto' | 'collections'>): RestorePoint {
  return {
    name: snapshot.name,
    timestamp: snapshot.timestamp,
    isAuto: Boolean(snapshot.isAuto),
    collections: snapshot.collections,
    displayDate: getDisplayDate(snapshot.timestamp, Boolean(snapshot.isAuto)),
  };
}

async function getBackupDb(): Promise<Firestore> {
  const { dbAdmin } = await import('@/lib/firebase/server');
  if (!dbAdmin) {
    throw new Error('Firebase no esta disponible para crear el respaldo.');
  }
  return dbAdmin as Firestore;
}

async function listV2Manifests(db: Firestore): Promise<SnapshotManifest[]> {
  const snapshot = await db.collection(SNAPSHOTS_COLLECTION).get();
  return snapshot.docs
    .map((doc) => doc.data() as Partial<SnapshotManifest>)
    .filter((item): item is SnapshotManifest => (
      item.status === 'complete'
      && item.version === 2
      && typeof item.name === 'string'
      && typeof item.timestamp === 'string'
      && Array.isArray(item.files)
    ))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

async function commitWrites(
  db: Firestore,
  writes: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }>,
) {
  for (let offset = 0; offset < writes.length; offset += FIRESTORE_BATCH_SIZE) {
    const batch = db.batch();
    writes.slice(offset, offset + FIRESTORE_BATCH_SIZE).forEach(({ ref, data }) => {
      batch.set(ref, data);
    });
    await batch.commit();
  }
}

async function deleteV2Snapshot(db: Firestore, pointName: string): Promise<void> {
  const manifestRef = db.collection(SNAPSHOTS_COLLECTION).doc(pointName);
  const chunks = await manifestRef.collection('chunks').get();
  const refs = chunks.docs.map((doc) => doc.ref);

  for (let offset = 0; offset < refs.length; offset += FIRESTORE_BATCH_SIZE) {
    const batch = db.batch();
    refs.slice(offset, offset + FIRESTORE_BATCH_SIZE).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }

  await manifestRef.delete();
}

async function pruneV2Snapshots(db: Firestore): Promise<void> {
  const manifests = await listV2Manifests(db);
  for (const expired of manifests.slice(MAX_SNAPSHOTS)) {
    await deleteV2Snapshot(db, expired.name);
  }
}

/**
 * UN RESPALDO AL QUE LE FALTAN COSAS NO ES UN RESPALDO.
 *
 * **Lo encontro Codex el 16 de septiembre de 2026 (BKP01).** Antes, si una coleccion no se
 * podia leer -la base lenta, cortada, un permiso-, se la salteaba con un aviso en el
 * registro que no mira nadie, y el respaldo se guardaba igual **marcado como completo**.
 * Peor todavia: al guardarse, la rotacion **borraba un respaldo viejo que si estaba
 * entero**. O sea que justo cuando la base falla, el negocio pierde la ultima copia buena
 * y cree que tiene una nueva.
 *
 * Por eso esto devuelve las dos cosas: lo que se leyo **y lo que no**.
 */
/**
 * 12/11/2026 (auditor externo): el respaldo automático falló 333 veces seguidas, desde el 13/10, siempre con "no se
 * pudo leer" las colecciones grandes. Leía las ~87 colecciones a la vez con el tope de una pantalla (3,5 s por consulta,
 * 8 s en total). Ahora lee de a pocas, con un tope propio, y anota el motivo de cada una que falla.
 */
const LECTURAS_A_LA_VEZ = 4;
const TOPE_DE_LECTURA_DEL_RESPALDO_MS = 45_000;

/**
 * Lectura de presupuestos en partes (batches/paginación) para evitar que falle
 * por tiempo en bases grandes (Bloque 7).
 */
async function readPresupuestosEnPartes(
  db: Firestore,
  topeMs: number = TOPE_DE_LECTURA_DEL_RESPALDO_MS,
): Promise<{ valor: any[]; huboFalla: boolean; motivo?: string }> {
  try {
    const { FieldPath } = await import('firebase-admin/firestore');
    const BATCH_SIZE = 50;
    let allBudgets: any[] = [];
    let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;
    let hasMore = true;
    const startTime = Date.now();

    while (hasMore) {
      if (Date.now() - startTime > topeMs) {
        throw new Error('Tiempo límite excedido leyendo presupuestos en partes');
      }
      let query = db.collection('presupuestos').orderBy(FieldPath.documentId()).limit(BATCH_SIZE);
      if (lastDoc) {
        query = query.startAfter(lastDoc);
      }
      const snapshot = await query.get();
      if (snapshot.empty) {
        hasMore = false;
        break;
      }
      for (const doc of snapshot.docs) {
        const data = doc.data();
        if (data) {
          delete data._syncedAt;
          allBudgets.push(data);
        }
      }
      if (snapshot.docs.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        lastDoc = snapshot.docs[snapshot.docs.length - 1];
      }
    }
    return { valor: allBudgets, huboFalla: false };
  } catch (error) {
    try {
      return await readDataConDetalle('presupuestos.json', [], { topeMs });
    } catch (fallbackError: any) {
      return { valor: [], huboFalla: true, motivo: error instanceof Error ? error.message : String(error) };
    }
  }
}

async function readAllBackupData(): Promise<{
  leidas: Array<{ file: string; value: any }>;
  noSePudieronLeer: string[];
  motivos: Record<string, string>;
}> {
  // OJO: `readData` casi nunca tira el error: cuando la base no contesta devuelve la lista
  // vacia. Si se confia en eso, el respaldo guarda cero fiestas como si no hubiera ninguna,
  // queda marcado completo y la rotacion borra la copia buena. Por eso se pregunta ademas si
  // la lectura salio bien. Lo encontro Codex el 17 de septiembre de 2026.
  type Resultado = { ok: true; file: string; value: any } | { ok: false; file: string; motivo: string };
  const results: Resultado[] = [];
  for (let i = 0; i < BACKUP_COLLECTIONS.length; i += LECTURAS_A_LA_VEZ) {
    const tanda = BACKUP_COLLECTIONS.slice(i, i + LECTURAS_A_LA_VEZ);
    const leidasDeLaTanda = await Promise.all(tanda.map(async (collection): Promise<Resultado> => {
      try {
        if (collection.file === 'presupuestos.json') {
          let dbInstance: Firestore | null = null;
          try {
            dbInstance = await getBackupDb();
          } catch {}
          if (dbInstance) {
            const { valor, huboFalla, motivo } = await readPresupuestosEnPartes(dbInstance, TOPE_DE_LECTURA_DEL_RESPALDO_MS);
            if (huboFalla) {
              console.warn(`[Backup] Lectura con fallas en ${collection.file}: no se guarda el snapshot`, motivo);
              return { ok: false, file: collection.file, motivo: motivo || 'la lectura vino incompleta' };
            }
            return { ok: true, file: collection.file, value: valor };
          }
        }
        const { valor, huboFalla, motivo } = await readDataConDetalle(collection.file, collection.defaultValue, {
          topeMs: TOPE_DE_LECTURA_DEL_RESPALDO_MS,
        });
        if (huboFalla) {
          console.warn(`[Backup] Lectura con fallas en ${collection.file}: no se guarda el snapshot`, motivo);
          return { ok: false, file: collection.file, motivo: motivo || 'la lectura vino incompleta' };
        }
        return { ok: true, file: collection.file, value: valor };
      } catch (error) {
        console.warn(`[Backup] No se pudo leer ${collection.file} para snapshot`, error);
        return { ok: false, file: collection.file, motivo: error instanceof Error ? error.message : String(error) };
      }
    }));
    results.push(...leidasDeLaTanda);
  }

  const fallidas = results.filter((result): result is Extract<Resultado, { ok: false }> => !result.ok);
  return {
    leidas: results
      .filter((result): result is Extract<Resultado, { ok: true }> => result.ok)
      .map(({ file, value }) => ({ file, value })),
    noSePudieronLeer: fallidas.map((result) => result.file),
    motivos: Object.fromEntries(fallidas.map((result) => [result.file, result.motivo])),
  };
}

async function readV2Snapshot(
  db: Firestore,
  pointName: string,
): Promise<{ manifest: SnapshotManifest; data: Record<string, any> } | null> {
  const manifestRef = db.collection(SNAPSHOTS_COLLECTION).doc(pointName);
  const manifestDocument = await manifestRef.get();
  if (!manifestDocument.exists) return null;

  const manifest = manifestDocument.data() as SnapshotManifest;
  if (manifest.status !== 'complete' || manifest.version !== 2 || !Array.isArray(manifest.files)) {
    throw new Error('El punto de restauracion esta incompleto.');
  }

  const chunkDocuments = await manifestRef.collection('chunks').get();
  const chunksByFile = new Map<number, EncodedSnapshotChunk[]>();

  chunkDocuments.docs.forEach((document) => {
    const chunk = document.data() as StoredSnapshotChunk;
    const current = chunksByFile.get(chunk.fileIndex) ?? [];
    current.push({ index: chunk.chunkIndex, content: chunk.content });
    chunksByFile.set(chunk.fileIndex, current);
  });

  const data: Record<string, any> = {};
  for (const fileManifest of manifest.files) {
    const chunks = chunksByFile.get(fileManifest.fileIndex) ?? [];
    if (chunks.length !== fileManifest.chunks) {
      throw new Error(`El respaldo de ${fileManifest.file} esta incompleto.`);
    }
    data[fileManifest.file] = decodeSnapshotValue(chunks);
  }

  return { manifest, data };
}

async function acquireAutoBackupLease(db: Firestore): Promise<boolean> {
  const stateRef = db.collection(AUTO_BACKUP_STATE_COLLECTION).doc(AUTO_BACKUP_STATE_DOCUMENT);
  const now = Date.now();

  return db.runTransaction(async (transaction) => {
    const document = await transaction.get(stateRef);
    const state = document.data() as { lastCompletedAtMs?: number; leaseUntilMs?: number; lastAttemptAt?: string } | undefined;
    const lastCompletedAtMs = Number(state?.lastCompletedAtMs || 0);
    const leaseUntilMs = Number(state?.leaseUntilMs || 0);
    // Un intento fallido también espera antes del próximo: antes se reintentaba con cada guardado
    // (333 intentos en un mes) y las lecturas del respaldo cargaban la base que ya no contestaba.
    const lastAttemptAtMs = Date.parse(state?.lastAttemptAt || '') || 0;

    if (
      now - lastCompletedAtMs < AUTO_BACKUP_INTERVAL_MS ||
      now - lastAttemptAtMs < AUTO_BACKUP_RETRY_MS ||
      leaseUntilMs > now
    ) {
      return false;
    }

    transaction.set(stateRef, {
      leaseUntilMs: now + AUTO_BACKUP_LEASE_MS,
      startedAt: new Date(now).toISOString(),
    }, { merge: true });
    return true;
  });
}

async function finishAutoBackupLease(db: Firestore, error?: unknown): Promise<void> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  let prevConsecutive = 0;
  let prevLastCompleted: string | null = null;
  let prevAvisadoEl: string | null = null;
  try {
    const doc = await db.collection(AUTO_BACKUP_STATE_COLLECTION).doc(AUTO_BACKUP_STATE_DOCUMENT).get();
    if (doc.exists) {
      const d = doc.data();
      prevConsecutive = Number(d?.consecutiveFailures || 0);
      prevLastCompleted = d?.lastCompletedAt || null;
      prevAvisadoEl = d?.avisadoEl || null;
    }
  } catch {}

  const consecutiveFailures = error ? prevConsecutive + 1 : 0;
  const lastError = error ? (error instanceof Error ? error.message : String(error)) : null;
  const lastCompletedAt = error ? prevLastCompleted : nowIso;

  let avisadoEl = error ? prevAvisadoEl : null;

  if (error && consecutiveFailures >= 3) {
    const yaAvisadoHoy = Boolean(
      prevAvisadoEl &&
      prevAvisadoEl.slice(0, 10) === nowIso.slice(0, 10)
    );

    if (!yaAvisadoHoy) {
      const fechaCopia = prevLastCompleted || 'fecha desconocida';
      const mensaje = `Los respaldos automáticos están fallando desde ${fechaCopia}. Motivo: ${lastError || 'Desconocido'}.`;
      try {
        await avisarAlDuenio([
          {
            clave: 'backup_auto_falla',
            titulo: mensaje,
            quePasa: mensaje,
            esImportante: true,
          },
        ]);
        avisadoEl = nowIso;
      } catch (errAviso) {
        console.warn('[finishAutoBackupLease] Error avisando al dueño:', errAviso);
      }
    }
  }

  const updateData: Record<string, any> = {
    leaseUntilMs: 0,
    lastAttemptAt: nowIso,
    consecutiveFailures,
    lastError,
    avisadoEl,
  };

  if (!error) {
    updateData.lastCompletedAtMs = now;
    updateData.lastCompletedAt = nowIso;
    updateData.failedAt = null;
  } else {
    updateData.failedAt = nowIso;
  }

  await db.collection(AUTO_BACKUP_STATE_COLLECTION).doc(AUTO_BACKUP_STATE_DOCUMENT).set(updateData, { merge: true });

  // Guardar también en archivo local para fallback fuera de Firestore
  try {
    await writeData('backup-status.json', {
      lastCompletedAt,
      lastAttemptAt: nowIso,
      consecutiveFailures,
      lastError,
      avisadoEl,
    }, undefined, { skipAutoBackup: true });
  } catch {}
}

export async function getBackupStatus(): Promise<AutoBackupStatus> {
  await requireAppSession();
  let db: Firestore | null = null;
  try {
    db = await getBackupDb();
  } catch {}

  let data: Record<string, any> | null = null;
  if (db) {
    try {
      const doc = await db.collection(AUTO_BACKUP_STATE_COLLECTION).doc(AUTO_BACKUP_STATE_DOCUMENT).get();
      if (doc.exists) data = doc.data() as Record<string, any>;
    } catch {}
  }

  if (!data) {
    try {
      data = await readData<Record<string, any>>('backup-status.json', {});
    } catch {}
  }

  // Buscar siempre la fecha de la última copia buena (manual o automática)
  let lastSuccessfulBackup = data?.lastCompletedAt || null;
  try {
    const points = await getRestorePoints();
    if (points.length > 0) {
      const newestPointTime = points[0].timestamp;
      if (!lastSuccessfulBackup || new Date(newestPointTime).getTime() > new Date(lastSuccessfulBackup).getTime()) {
        lastSuccessfulBackup = newestPointTime;
      }
    }
  } catch {}

  const lastAttemptAt = data?.lastAttemptAt || data?.failedAt || lastSuccessfulBackup;
  const lastError = data?.lastError || null;
  const consecutiveFailures = Number(data?.consecutiveFailures || 0);

  const isStale = !lastSuccessfulBackup || (Date.now() - new Date(lastSuccessfulBackup).getTime() > 24 * 60 * 60 * 1000);
  const hasRepeatedErrors = consecutiveFailures >= 2;

  return {
    lastSuccessfulBackup,
    lastAttemptAt,
    lastError,
    consecutiveFailures,
    isStale,
    hasRepeatedErrors,
  };
}

export async function getRestorePoints(): Promise<RestorePoint[]> {
  await requireAppSession();
  const [legacySnapshots, db] = await Promise.all([
    readData<LegacySnapshotEntry[]>(LEGACY_SNAPSHOTS_FILE, []),
    getBackupDb(),
  ]);
  const v2Manifests = await listV2Manifests(db);

  const points = [
    ...v2Manifests.map(toRestorePoint),
    ...legacySnapshots.map((snapshot) => toRestorePoint({
      name: snapshot.name,
      timestamp: snapshot.timestamp,
      isAuto: Boolean(snapshot.isAuto),
      collections: Object.keys(snapshot.data || {}).length,
    })),
  ];

  return Array.from(new Map(points.map((point) => [point.name, point])).values())
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, MAX_SNAPSHOTS);
}

async function createRestorePointInternal(isAuto: boolean): Promise<{ success: boolean; error?: string; point?: RestorePoint }> {
  let db: Firestore | null = null;
  let name = '';

  try {
    db = await getBackupDb();
    const timestamp = new Date().toISOString();
    name = `backup-${isAuto ? 'AUTO-' : ''}${timestamp.replace(/[:.]/g, '_')}`;
    const manifestRef = db.collection(SNAPSHOTS_COLLECTION).doc(name);
    const lectura = await readAllBackupData();
    if (lectura.noSePudieronLeer.length > 0) {
      // No se guarda nada: un respaldo al que le falta una parte, marcado como completo,
      // es peor que no tenerlo. Y sin guardarlo, la rotacion no toca la ultima copia buena.
      const faltantes = lectura.noSePudieronLeer.map((archivo) => archivo.replace('.json', '')).join(', ');
      // El motivo va en el aviso: sin él, un mes de fallas no decía por qué.
      const motivosDistintos = Array.from(new Set(Object.values(lectura.motivos))).slice(0, 3).join(' / ');
      return {
        success: false,
        error: `No se pudo leer todo lo que hay que guardar (falto: ${faltantes}), asi que no se guardo el respaldo. La copia anterior sigue intacta. Motivo: ${motivosDistintos || 'sin detalle'}.`,
      };
    }
    const backupData = lectura.leidas;
    const files: SnapshotFileManifest[] = [];
    const writes: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];

    backupData.forEach(({ file, value }, fileIndex) => {
      const chunks = encodeSnapshotValue(value);
      files.push({
        file,
        fileIndex,
        chunks: chunks.length,
        count: getBackupValueCount(value),
      });

      chunks.forEach((chunk) => {
        const chunkId = `${String(fileIndex).padStart(3, '0')}-${String(chunk.index).padStart(4, '0')}`;
        writes.push({
          ref: manifestRef.collection('chunks').doc(chunkId),
          data: {
            fileIndex,
            chunkIndex: chunk.index,
            content: chunk.content,
          },
        });
      });
    });

    await commitWrites(db, writes);

    const manifest: SnapshotManifest = {
      name,
      timestamp,
      isAuto,
      status: 'complete',
      version: 2,
      collections: files.length,
      files,
    };
    await manifestRef.set(manifest);
    await pruneV2Snapshots(db);

    // Actualizar registro de última copia buena exitosa (Bloque 7)
    const nowMs = Date.now();
    await db.collection(AUTO_BACKUP_STATE_COLLECTION).doc(AUTO_BACKUP_STATE_DOCUMENT).set({
      lastCompletedAt: timestamp,
      lastCompletedAtMs: nowMs,
      lastAttemptAt: timestamp,
      consecutiveFailures: 0,
      lastError: null,
      failedAt: null,
    }, { merge: true }).catch(() => {}); // no pasa nada si falla: la copia ya quedó guardada; sólo el panel muestra la fecha vieja

    await writeData('backup-status.json', {
      lastCompletedAt: timestamp,
      lastAttemptAt: timestamp,
      consecutiveFailures: 0,
      lastError: null,
    }, undefined, { skipAutoBackup: true }).catch(() => {}); // no pasa nada si falla: la copia ya quedó guardada; es sólo el aviso de la fecha

    return { success: true, point: toRestorePoint(manifest) };
  } catch (error: any) {
    if (db && name) {
      // no pasa nada si falla: es limpieza de un respaldo que quedo a medias; lo peor que pasa
      // es que ocupe lugar, y la proxima rotacion lo vuelve a intentar.
      await deleteV2Snapshot(db, name).catch(() => {});
    }
    return { success: false, error: error?.message || 'Error al crear el punto de restauracion.' };
  }
}

export async function createRestorePoint(): Promise<{ success: boolean; error?: string; point?: RestorePoint }> {
  const permiso = await requirePermiso(PERMISOS.ADMINISTRACION);
  if (!permiso.ok) return { success: false, error: permiso.error };
  return createRestorePointInternal(false);
}

export async function restoreFromPoint(pointName: string): Promise<{ success: boolean; error?: string; summary?: RestoreSummaryItem[] }> {
  // El auditor prueba todo menos los borrados masivos (17/11/2026).
  await (await import('@/lib/auth/solo-lectura')).exigirQueNoBorreTodo();
  const permiso = await requirePermiso(PERMISOS.ADMINISTRACION);
  if (!permiso.ok) return { success: false, error: permiso.error };
  try {
    const db = await getBackupDb();
    const v2Snapshot = await readV2Snapshot(db, pointName);
    let data: Record<string, any> | undefined = v2Snapshot?.data;

    if (!data) {
      const legacySnapshots = await readData<LegacySnapshotEntry[]>(LEGACY_SNAPSHOTS_FILE, []);
      data = legacySnapshots.find((entry) => entry.name === pointName)?.data;
    }

    if (!data) return { success: false, error: 'Punto de restauracion no encontrado.' };

    // Los snapshots anteriores al libro no pueden conservar recibos de costos posteriores.
    if (Object.hasOwn(data, 'insumos.json') && !Object.hasOwn(data, 'ajustes-costos-insumos.json')) {
      data = { ...data, 'ajustes-costos-insumos.json': [] };
    }

    const summary: RestoreSummaryItem[] = [];
    for (const [file, value] of Object.entries(data)) {
      if (!isRestorableDataFile(file)) continue;
      await writeData(file, value, undefined, { skipAutoBackup: true, esRestauracion: true });
      summary.push({ file: file.replace('.json', ''), count: getBackupValueCount(value) });
    }

    return { success: true, summary };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Error al restaurar.' };
  }
}

export async function deleteRestorePoint(pointName: string): Promise<{ success: boolean; error?: string }> {
  // El auditor prueba todo menos los borrados masivos (17/11/2026).
  await (await import('@/lib/auth/solo-lectura')).exigirQueNoBorreTodo();
  const permiso = await requirePermiso(PERMISOS.ADMINISTRACION);
  if (!permiso.ok) return { success: false, error: permiso.error };
  try {
    const db = await getBackupDb();
    const v2Document = await db.collection(SNAPSHOTS_COLLECTION).doc(pointName).get();
    if (v2Document.exists) {
      await deleteV2Snapshot(db, pointName);
      return { success: true };
    }

    const legacySnapshots = await readData<LegacySnapshotEntry[]>(LEGACY_SNAPSHOTS_FILE, []);
    const updated = legacySnapshots.filter((entry) => entry.name !== pointName);
    await writeData(LEGACY_SNAPSHOTS_FILE, updated, undefined, { skipAutoBackup: true });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Error al eliminar.' };
  }
}

async function runAutoBackup(): Promise<void> {
  const db = await getBackupDb();
  const acquired = await acquireAutoBackupLease(db);
  if (!acquired) return;

  try {
    const result = await createRestorePointInternal(true);
    if (!result.success) {
      throw new Error(result.error || 'No se pudo crear el respaldo automatico.');
    }
    await finishAutoBackupLease(db);
  } catch (error) {
    // no pasa nada si falla: se esta soltando el turno mientras ya se va a tirar el error de
    // arriba, que es el que importa.
    await finishAutoBackupLease(db, error).catch(() => {});
    throw error;
  }
}

export async function triggerAutoBackup(internalToken?: symbol): Promise<void> {
  if (internalToken !== AUTO_BACKUP_INTERNAL_TOKEN) {
    throw new Error('Activacion de respaldo no autorizada.');
  }
  if (autoBackupPromise) return autoBackupPromise;

  autoBackupPromise = runAutoBackup()
    .catch((error) => {
      console.error('AutoBackup failed', error);
    })
    .finally(() => {
      autoBackupPromise = null;
    });

  return autoBackupPromise;
}

export async function getLecturasLentasRecientes(): Promise<{
  lecturas: Array<{ archivo: string; duracionMs: number; hora: string }>;
  error: boolean;
}> {
  await requireAppSession();
  try {
    const raw = await readData<Array<{ archivo: string; duracionMs: number; hora: string }>>(
      'lecturas-lentas.json',
      [],
    );
    if (esLecturaFallida(raw)) {
      return { lecturas: [], error: true };
    }
    const lecturas = Array.isArray(raw)
      ? [...raw]
          .sort((a, b) => String(b?.hora || '').localeCompare(String(a?.hora || '')))
          .slice(0, 20)
      : [];
    return { lecturas, error: false };
  } catch {
    return { lecturas: [], error: true };
  }
}
