'use client';

import { useState, useEffect, useCallback } from 'react';
import { comoSalioLaRestauracion, queSeLeDice } from '@/lib/respaldos/como-salio-la-restauracion';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, HardDriveDownload, History, UploadCloud, AlertTriangle, Loader2, Trash2, RotateCw, ShieldCheck, Zap, CalendarClock, Database } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { createRestorePoint, getRestorePoints, restoreFromPoint, deleteRestorePoint, getBackupStatus, type RestorePoint, type RestoreSummaryItem, type AutoBackupStatus } from '@/app/actions/backup';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { comoEstaElRespaldo } from '@/lib/respaldos/como-esta-el-respaldo';
import { getMisPermisos, esSesionDelAuditor } from '@/app/actions/sesion';
import { PERMISOS } from '@/lib/auth/perfiles';

const BACKUP_QUERY_TIMEOUT_MS = 12_000;

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

export default function BackupPage() {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [isRestoringZip, setIsRestoringZip] = useState(false);
  const [restorePoints, setRestorePoints] = useState<RestorePoint[]>([]);
  const [backupStatus, setBackupStatus] = useState<AutoBackupStatus | null>(null);
  const [isLoadingPoints, setIsLoadingPoints] = useState(true);
  const [statusLoadError, setStatusLoadError] = useState(false);
  const [statusErrorMessage, setStatusErrorMessage] = useState<string | null>(null);
  const [isCreatingPoint, setIsCreatingPoint] = useState(false);
  const [processingPointName, setProcessingPointName] = useState<string | null>(null);
  const [puedeBorrar, setPuedeBorrar] = useState(false);

  useEffect(() => {
    let montado = true;
    Promise.all([getMisPermisos(), esSesionDelAuditor()])
      .then(([perms, soloLectura]) => {
        if (!montado) return;
        const tieneAdmin = perms.permisos.includes(PERMISOS.ADMINISTRACION);
        setPuedeBorrar(tieneAdmin && !soloLectura);
      })
      .catch(() => {
        if (montado) setPuedeBorrar(false);
      });
    return () => { montado = false; };
  }, []);

  const buildRestoreSummary = (summary: RestoreSummaryItem[]) => {
    const details = summary
      .slice(0, 6)
      .map((entry) => `${entry.file} (${entry.count} item${entry.count === 1 ? '' : 's'})`)
      .join(', ');
    const suffix = summary.length > 6 ? ', ...' : '';
    return `Se restauraron ${summary.length} colecciones: ${details}${suffix}`;
  };

  const handleRestoreFromZip = async () => {
    if (!file) {
      toast({ title: 'Sin archivo', description: 'Selecciona un archivo .zip o .json antes de restaurar.', variant: 'destructive' });
      return;
    }
    setIsRestoringZip(true);
    try {
      const formData = new FormData();
      formData.append('backupFile', file);
      const response = await fetch('/api/backup/upload', { method: 'POST', body: formData });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Error al restaurar el respaldo.');
      }
      // UNA RESTAURACIÓN A MEDIAS NO SE ANUNCIA COMO COMPLETA.
      // La decisión vive en `comoSalioLaRestauracion`, que se prueba aparte.
      const como = comoSalioLaRestauracion(result);
      const aviso = queSeLeDice(como);
      toast({
        title: aviso.titulo,
        description: aviso.detalle,
        ...(como.estado === 'parcial' ? { variant: 'destructive' as const, duration: 15000 } : {}),
      });
      setFile(null);
      if (aviso.puedeRecargar) {
        setTimeout(() => window.location.reload(), 1500);
      }
    } catch (error: any) {
      toast({ title: 'Error en la Restauración', description: error.message, variant: 'destructive' });
    } finally {
      setIsRestoringZip(false);
    }
  };

  const loadRestorePoints = useCallback(async () => {
    setIsLoadingPoints(true);
    setStatusLoadError(false);
    setStatusErrorMessage(null);
    try {
      const [pointsRes, statusRes] = await Promise.allSettled([
        withTimeout(
          getRestorePoints(),
          BACKUP_QUERY_TIMEOUT_MS,
          'La consulta de puntos de restauración tardó más de 12 segundos.'
        ),
        withTimeout(
          getBackupStatus(),
          BACKUP_QUERY_TIMEOUT_MS,
          'La consulta del estado de respaldos en Firestore tardó más de 12 segundos.'
        ),
      ]);

      if (pointsRes.status === 'fulfilled') {
        setRestorePoints(Array.isArray(pointsRes.value) ? pointsRes.value : []);
      }

      if (statusRes.status === 'fulfilled' && statusRes.value) {
        setBackupStatus(statusRes.value);
      } else {
        setBackupStatus(null);
        setStatusLoadError(true);
        const reason =
          statusRes.status === 'rejected'
            ? statusRes.reason
            : pointsRes.status === 'rejected'
              ? pointsRes.reason
              : null;
        const msg =
          reason instanceof Error && reason.message
            ? reason.message
            : typeof reason === 'string' && reason.trim()
              ? reason.trim()
              : 'El servidor no devolvió el estado de los respaldos automáticos.';
        setStatusErrorMessage(msg);
      }

      if (pointsRes.status === 'rejected') {
        const msg =
          pointsRes.reason instanceof Error && pointsRes.reason.message
            ? pointsRes.reason.message
            : 'No se pudieron cargar los puntos de restauración.';
        toast({ title: 'Error', description: msg, variant: 'destructive' });
      }
    } catch (e: unknown) {
      setBackupStatus(null);
      setStatusLoadError(true);
      const msg =
        e instanceof Error && e.message
          ? e.message
          : 'No se pudo consultar el estado de los respaldos.';
      setStatusErrorMessage(msg);
      toast({ title: "Error", description: "No se pudieron cargar los puntos de restauración.", variant: "destructive" });
    } finally {
      setIsLoadingPoints(false);
    }
  }, [toast]);

  useEffect(() => {
    loadRestorePoints();
  }, [loadRestorePoints]);

  const handleCreateRestorePoint = async () => {
    setIsCreatingPoint(true);
    try {
        const result = await createRestorePoint();
        if (result.success && result.point) {
            toast({ title: "¡Punto Manual Creado!", description: `Se ha guardado tu respaldo actual.` });
            await loadRestorePoints();
        } else throw new Error(result.error);
    } catch(error: any) {
        toast({ title: "Error al Crear", description: error.message, variant: "destructive" });
    } finally {
        setIsCreatingPoint(false);
    }
  };

  const handleRestoreFromPoint = async (pointName: string) => {
    setProcessingPointName(pointName);
    try {
      const result = await restoreFromPoint(pointName);
      if (result.success) {
        const summary = result.summary ?? [];
        toast({
          title: "¡Restauración Completa!",
          description: summary.length > 0 ? buildRestoreSummary(summary) : "La aplicación se recargará ahora.",
        });
        setTimeout(() => window.location.reload(), 1500);
      } else throw new Error(result.error);
    } catch (error: any) {
      toast({ title: "Error en la Restauración", description: error.message, variant: "destructive" });
      setProcessingPointName(null);
    }
  };

  const handleDeleteRestorePoint = async (pointName: string) => {
    setProcessingPointName(pointName);
    try {
      const result = await deleteRestorePoint(pointName);
      if (result.success) {
        toast({ title: "Punto Eliminado" });
        await loadRestorePoints();
      } else throw new Error(result.error);
    } catch (error: any) {
      toast({ title: "Error al Eliminar", description: error.message, variant: "destructive" });
    } finally {
      setProcessingPointName(null);
    }
  };

  const latestPoint = restorePoints[0];

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-20">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <HardDriveDownload className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold tracking-tight font-headline">Backup y Protección</h1>
        </div>
        <Button asChild variant="outline"><Link href="/settings"><ArrowLeft className="w-4 h-4 mr-2" />Volver</Link></Button>
      </div>

      {backupStatus?.hasRepeatedErrors && (
        <Alert variant="destructive" className="border-red-500 bg-red-50 text-red-900">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          <AlertTitle className="font-bold">Atención: los respaldos automáticos fallaron {backupStatus.consecutiveFailures} veces seguidas</AlertTitle>
          <AlertDescription className="text-sm mt-1">
            Último error registrado: {backupStatus.lastError || 'Error al conectar con la base de datos'}. Podés crear un punto manual con el botón de la derecha para asegurar tus datos.
          </AlertDescription>
        </Alert>
      )}

      {(() => {
        const estado = comoEstaElRespaldo({
          cargando: isLoadingPoints,
          backupStatus,
          falloConsulta: statusLoadError,
        });

        if (estado === 'cargando') {
          return (
            <Card className="shadow-md overflow-hidden border-slate-200 bg-slate-50/80" data-testid="card-backup-cargando">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-lg flex items-center gap-2 text-slate-700">
                    <RotateCw className="w-6 h-6 text-slate-500 animate-spin" />
                    Estado de Respaldo
                  </CardTitle>
                  <Badge variant="outline" className="bg-white text-slate-700 border-slate-300">
                    AVERIGUANDO ESTADO...
                  </Badge>
                </div>
                <CardDescription className="text-slate-600">
                  Averiguando estado... Consultando el estado de los respaldos automáticos en Firestore...
                </CardDescription>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-3">
                    <p className="text-xs text-muted-foreground">Respaldos guardados</p>
                    <p className="text-2xl font-black text-slate-800">{restorePoints.length}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-3">
                    <p className="text-xs text-muted-foreground">Último respaldo bueno</p>
                    <p className="text-sm font-semibold text-slate-700">Averiguando...</p>
                  </div>
                </div>
              </CardHeader>
            </Card>
          );
        }

        if (estado === 'no-se-pudo-saber') {
          return (
            <Card className="shadow-md overflow-hidden border-amber-300 bg-gradient-to-r from-amber-50 to-white" data-testid="card-backup-desconocido">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle className="text-lg flex items-center gap-2 text-amber-800">
                    <AlertTriangle className="w-6 h-6 text-amber-600" />
                    Estado de Respaldo
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-amber-600 text-white border-none">
                      ESTADO DESCONOCIDO: NO SE PUDO SABER
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => loadRestorePoints()}
                      disabled={isLoadingPoints}
                      className="border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                    >
                      <RotateCw className="w-3.5 h-3.5 mr-1.5" />
                      Reintentar consulta
                    </Button>
                  </div>
                </div>
                <CardDescription className="text-amber-800 space-y-1">
                  {statusErrorMessage && (
                    <span className="block font-semibold">{statusErrorMessage}</span>
                  )}
                  <span>No se pudo averiguar cómo están los respaldos. Probá recargar; si sigue, creá un punto manual.</span>
                </CardDescription>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-3">
                    <p className="text-xs text-muted-foreground">Respaldos guardados</p>
                    <p className="text-2xl font-black text-slate-800">{restorePoints.length}</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <p className="text-xs text-muted-foreground">Último respaldo bueno</p>
                    <p className="text-sm font-semibold text-amber-900">
                      {latestPoint ? `${latestPoint.displayDate} (manual)` : 'No se pudo verificar'}
                    </p>
                  </div>
                </div>
              </CardHeader>
            </Card>
          );
        }

        if (estado === 'vencido') {
          const tieneCopiaBuenaReciente = Boolean(
            backupStatus?.lastSuccessfulBackup &&
            Date.now() - new Date(backupStatus.lastSuccessfulBackup).getTime() <= 24 * 60 * 60 * 1000
          );
          const fechaUltimaBuenaFmt = backupStatus?.lastSuccessfulBackup
            ? `${new Date(backupStatus.lastSuccessfulBackup).toLocaleDateString('es-UY', { day: 'numeric', month: 'long', year: 'numeric' })} a las ${new Date(backupStatus.lastSuccessfulBackup).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false })} hs`
            : latestPoint ? latestPoint.displayDate : 'Sin respaldos buenos aún';

          return (
            <Card className="shadow-md overflow-hidden border-red-300 bg-gradient-to-r from-red-50 to-white" data-testid="card-backup-stale">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-lg flex items-center gap-2 text-red-800">
                    <AlertTriangle className="w-6 h-6 text-red-600" />
                    Estado de Respaldo
                  </CardTitle>
                  <Badge className="bg-red-600 text-white border-none">
                    {tieneCopiaBuenaReciente ? 'ATENCIÓN: REVISAR INTENTOS' : 'ATENCIÓN: SIN RESPALDO RECIENTE'}
                  </Badge>
                </div>
                <CardDescription className="text-red-700">
                  {tieneCopiaBuenaReciente
                    ? `⚠️ Los últimos intentos automáticos tuvieron fallas, pero tu última copia buena es del ${fechaUltimaBuenaFmt}. Te recomendamos generar un punto manual si hiciste cambios recientes.`
                    : '⚠️ Hace más de 24 horas que no se completa un respaldo automático exitoso. Te recomendamos generar uno manual.'}
                </CardDescription>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-3">
                    <p className="text-xs text-muted-foreground">Respaldos guardados</p>
                    <p className="text-2xl font-black text-slate-800">{restorePoints.length}</p>
                  </div>
                  <div className="rounded-xl border border-red-300 bg-red-50/70 p-3">
                    <p className="text-xs text-muted-foreground">Último respaldo bueno</p>
                    <p className="text-sm font-semibold text-red-800 font-bold">
                      {fechaUltimaBuenaFmt}
                    </p>
                  </div>
                </div>
              </CardHeader>
            </Card>
          );
        }

        return (
          <Card className="shadow-md overflow-hidden border-emerald-200 bg-gradient-to-r from-emerald-50 to-white" data-testid="card-backup-activo">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-lg flex items-center gap-2 text-emerald-800">
                  <ShieldCheck className="w-6 h-6 text-emerald-600" />
                  Estado de Respaldo
                </CardTitle>
                <Badge className="bg-emerald-600 text-white border-none">
                  ACTIVO Y PROTEGIDO
                </Badge>
              </div>
              <CardDescription className="text-emerald-700">
                Los respaldos se guardan en Firestore y persisten aunque se redespliegue la app.
              </CardDescription>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <div className="rounded-xl border border-slate-200 bg-white/70 p-3">
                  <p className="text-xs text-muted-foreground">Respaldos guardados</p>
                  <p className="text-2xl font-black text-slate-800">{restorePoints.length}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-white/70 p-3">
                  <p className="text-xs text-muted-foreground">Último respaldo bueno</p>
                  <p className="text-sm font-semibold text-slate-800">
                    {backupStatus?.lastSuccessfulBackup
                      ? `${new Date(backupStatus.lastSuccessfulBackup).toLocaleDateString('es-UY', { day: 'numeric', month: 'long', year: 'numeric' })} a las ${new Date(backupStatus.lastSuccessfulBackup).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false })} hs`
                      : latestPoint ? latestPoint.displayDate : 'Sin respaldos buenos aún'}
                  </p>
                </div>
              </div>
            </CardHeader>
          </Card>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="font-headline text-xl flex items-center gap-2">
                <History className="w-6 h-6 text-primary" />
                Historial de Respaldos
              </CardTitle>
              <CardDescription>
                Lista de respaldos guardados en Firestore.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {isLoadingPoints ? (
                  <div className="p-8 text-center">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
                  </div>
                ) : restorePoints.length > 0 ? (
                  restorePoints.map((point) => (
                    <Card key={point.name} className="p-4 bg-muted/30 hover:bg-muted/50 transition-colors border-slate-200">
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge className={point.isAuto ? 'bg-blue-600 hover:bg-blue-600' : 'bg-emerald-600 hover:bg-emerald-600'}>
                              {point.isAuto ? 'AUTO' : 'MANUAL'}
                            </Badge>
                            <p className="font-bold text-sm text-slate-800">{point.displayDate}</p>
                          </div>
                          <p className="text-xs text-muted-foreground font-mono">{point.name}</p>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><Database className="w-3.5 h-3.5" />{point.collections} colecciones</span>
                            <span className="inline-flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" />{new Date(point.timestamp).toLocaleString('es-ES')}</span>
                          </div>
                        </div>
                        {puedeBorrar && (
                          <div className="flex gap-2">
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="outline" size="sm" className="h-8 rounded-lg" disabled={!!processingPointName}>
                                  <RotateCw className="w-3.5 h-3.5 mr-1.5" />
                                  Restaurar
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>¿Restaurar desde este punto?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Se sobreescribirán todos los datos actuales con los del <span className="font-bold">{point.displayDate}</span>. Esta acción no se puede deshacer.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleRestoreFromPoint(point.name)}>Sí, Restaurar</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive rounded-lg" disabled={!!processingPointName}>
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>¿Eliminar este punto?</AlertDialogTitle>
                                  <AlertDialogDescription>El punto de restauración será eliminado permanentemente.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDeleteRestorePoint(point.name)} className="bg-destructive hover:bg-destructive/90">
                                    Eliminar
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </div>
                    </Card>
                  ))
                ) : (
                  <p className="text-sm text-center text-muted-foreground py-10 border-2 border-dashed rounded-xl">
                    No hay respaldos guardados aún. Hacé click en &apos;Respaldar Ahora&apos;.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-6">
          <Card className="shadow-lg border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="text-sm font-black uppercase tracking-widest text-primary">Acciones</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button onClick={handleCreateRestorePoint} disabled={isCreatingPoint} className="w-full h-12 rounded-xl font-bold shadow-lg shadow-primary/20">
                {isCreatingPoint ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
                {isCreatingPoint ? 'Creando respaldo...' : 'Respaldar ahora'}
              </Button>
              <Separator />
              <a href="/api/backup/download" download className="block w-full">
                <Button variant="outline" className="w-full h-12 rounded-xl font-bold border-primary/30 text-primary bg-white hover:bg-primary/5">
                  <HardDriveDownload className="w-4 h-4 mr-2" />
                  Descargar ZIP
                </Button>
              </a>
              {puedeBorrar && (
                <>
                  <Separator />
                  <Card className="shadow-sm border-orange-200 bg-orange-50">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-black uppercase tracking-widest text-orange-700 flex items-center gap-2">
                        <UploadCloud className="w-4 h-4" /> Restaurar desde archivo
                      </CardTitle>
                      <CardDescription className="text-orange-600 text-xs">
                        Carga un .zip de respaldo o un .json de importacion validado para restaurar tus datos.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="space-y-1">
                        <Label htmlFor="zip-restore-input" className="text-xs font-bold text-orange-700">Archivo de respaldo o importacion</Label>
                        <Input
                          id="zip-restore-input"
                          type="file"
                          accept=".zip,.json,application/json,application/zip"
                          className="rounded-xl bg-white border-orange-200 text-sm"
                          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                          disabled={isRestoringZip}
                        />
                        {file && <p className="text-[10px] text-orange-700 font-semibold truncate">Archivo: {file.name}</p>}
                      </div>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" className="w-full h-10 rounded-xl font-bold border-orange-400 text-orange-700 bg-white hover:bg-orange-100" disabled={!file || isRestoringZip}>
                            {isRestoringZip ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UploadCloud className="w-4 h-4 mr-2" />}
                            {isRestoringZip ? 'Restaurando...' : 'Restaurar archivo'}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle className="flex items-center gap-2">
                              <AlertTriangle className="w-5 h-5 text-destructive" /> Restaurar archivo?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta accion <strong>sobreescribira los datos incluidos en el archivo</strong>. El importador de eventos confirmados no pisa tu catalogo de servicios salvo que el archivo lo indique expresamente.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={handleRestoreFromZip} className="bg-destructive hover:bg-destructive/90">Si, Restaurar Ahora</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </CardContent>
                  </Card>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

