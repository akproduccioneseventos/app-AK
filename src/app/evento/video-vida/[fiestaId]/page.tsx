'use client';

import { AvisoDeDatos } from '@/components/legal/AvisoDeDatos';


import React, { useState, useEffect, useCallback, useRef, type ChangeEvent } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Camera, Loader2, AlertTriangle, Upload, CheckCircle, PartyPopper } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import { getFiestaById } from '@/app/actions/fiesta-actual';
import { saveLifeStoryVideoPhoto, getLifeStoryVideoPhotos } from '@/app/actions/fiesta/video-vida.actions';
import NextImage from 'next/image';
import { ImagenConRespaldo } from '@/components/ui/imagen-con-respaldo';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { saveOfflineMedia } from '@/lib/offline/offline-db';
import { classifyOfflineUploadError } from '@/lib/offline/offline-upload-policy';
import { SyncStatusIndicator } from '@/components/offline/sync-status-indicator';
import { KioskUnlockButton } from '@/components/kiosk/kiosk-unlock-button';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';
import { AuthGuard } from '@/components/auth-guard';

/**
 * Convierte una falla tecnica en algo que el invitado pueda entender.
 *
 * Con el WiFi del salon saturado, la pantalla llegaba a mostrar "Failed to
 * fetch" en ingles. El invitado no sabe que hacer con eso; con "revisa tu
 * conexion" sabe que tiene que moverse o esperar.
 */
function mensajeParaElInvitado(error: unknown, porDefecto: string) {
  const texto = error instanceof Error ? error.message : String(error ?? '');
  const esDeRed = /failed to fetch|network|load failed|fetch failed|timeout|abort/i.test(texto);
  if (esDeRed || !texto.trim()) {
    return 'No pudimos cargar los datos. Revisá tu conexión y probá de nuevo en unos segundos.';
  }
  return texto.length > 120 ? porDefecto : texto;
}

interface PhotoSlot {
  number: number;
  imageUrl: string | null;
}

const PhotoUploadSlot: React.FC<{
  slot: PhotoSlot;
  fiestaId: string;
  onUploadComplete: (slotNumber: number, url: string | null) => void;
}> = ({ slot, fiestaId, onUploadComplete }) => {
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();
  const inputId = `upload-${slot.number}`;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      toast({ title: "Archivo muy grande", description: "El tamaño máximo por foto es 5MB.", variant: "destructive" });
      setIsUploading(false);
      return;
    }

    // Si no hay conexion, guardar directamente en IndexedDB
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        await saveOfflineMedia({
          fiestaId,
          moduleId: 'video-vida',
          fileBlob: file,
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          authorName: 'Video de Vida',
          metadata: { photoNumber: slot.number },
        });
        const localPreview = URL.createObjectURL(file);
        onUploadComplete(slot.number, localPreview);
        toast({ title: "¡Foto Guardada!", description: `La foto ${slot.number} se guardó localmente y se subirá cuando vuelva la señal.` });
      } catch (err: any) {
        const sinEspacio =
          err?.name === 'QuotaExceededError' ||
          /quota|space|storage/i.test(String(err?.message || ''));
        toast({
          title: "No se pudo guardar la foto",
          description: sinEspacio
            ? "Esta computadora se quedó sin lugar para guardar fotos. Avisale al encargado."
            : (err?.message || "No se pudo guardar la foto en este equipo."),
          variant: "destructive"
        });
      } finally {
        setIsUploading(false);
        if (event.target) event.target.value = '';
      }
      return;
    }

    const formData = new FormData();
    formData.append('fiestaId', fiestaId);
    formData.append('file', file);
    formData.append('photoNumber', String(slot.number));

    try {
      const result = await saveLifeStoryVideoPhoto(formData);
      if (result.success && result.url) {
        onUploadComplete(slot.number, result.url);
        toast({ title: "¡Foto Subida!", description: `La foto ${slot.number} se ha guardado.` });
      } else {
        throw new Error(result.error || "No se pudo guardar la foto.");
      }
    } catch (err: any) {
      console.warn('[VideoVida] Falla al subir, comprobando política offline...', err);
      const errMessage = err?.message || 'No se pudo guardar la foto.';
      const decision = classifyOfflineUploadError(errMessage);

      if (decision === 'permanent') {
        toast({ title: "Error al guardar foto", description: errMessage, variant: "destructive" });
        onUploadComplete(slot.number, null);
        return;
      }

      // Si es retryable (corte de señal o fallo de red):
      try {
        await saveOfflineMedia({
          fiestaId,
          moduleId: 'video-vida',
          fileBlob: file,
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          authorName: 'Video de Vida',
          metadata: { photoNumber: slot.number },
        });
        const localPreview = URL.createObjectURL(file);
        onUploadComplete(slot.number, localPreview);
        toast({ title: "¡Foto Guardada!", description: `La foto ${slot.number} se guardó y se subirá al reconectar.` });
      } catch (offlineErr: any) {
        const sinEspacio =
          offlineErr?.name === 'QuotaExceededError' ||
          /quota|space|storage/i.test(String(offlineErr?.message || ''));
        toast({
          title: "No se pudo guardar la foto",
          description: sinEspacio
            ? "Esta computadora se quedó sin lugar para guardar fotos. Avisale al encargado."
            : "No se pudo conectar con el servidor ni guardar en el equipo.",
          variant: "destructive"
        });
        onUploadComplete(slot.number, null);
      }
    } finally {
      setIsUploading(false);
      if (event.target) event.target.value = '';
    }
  };

  return (
    <div className="aspect-square relative rounded-md bg-muted overflow-hidden border-2 border-dashed hover:border-primary transition-colors group">
      <Label htmlFor={inputId} className="w-full h-full cursor-pointer flex flex-col items-center justify-center text-center text-muted-foreground p-1">
        {slot.imageUrl && !isUploading ? (
          <ImagenConRespaldo src={slot.imageUrl} alt={`Foto ${slot.number}`} fill className="object-cover" />
        ) : !isUploading && (
          <div className="flex flex-col items-center">
            <Upload className="w-5 h-5 mb-1 text-gray-400 group-hover:text-primary transition-colors" />
            <span className="text-xs font-medium">Subir foto</span>
          </div>
        )}
      </Label>
      <Input
        id={inputId}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={isUploading}
      />
      {isUploading && (
        <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-white animate-spin" />
        </div>
      )}
       <div className="absolute top-0.5 left-0.5 bg-black/60 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-br-md rounded-tl-sm">{String(slot.number).padStart(2, '0')}</div>
       {slot.imageUrl && !isUploading && <CheckCircle className="absolute bottom-0.5 right-0.5 w-4 h-4 text-green-400 bg-white rounded-full"/>}
    </div>
  );
};


function VideoVidaClientPageContent({ fiestaId }: { fiestaId: string | null }) {
  const { toast } = useToast();
  const [fiesta, setFiesta] = useState<FiestaEnPlanificacion | null>(null);
  const [photoSlots, setPhotoSlots] = useState<PhotoSlot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!fiestaId) {
        setError("ID de evento no proporcionado.");
        setIsLoading(false);
        return;
    }
    setIsLoading(true);
    setError(null);
    try {
      // Antes se cargaba "la fiesta actual" (la de fecha mas proxima entre todas)
      // y se comparaba contra la del enlace. Con otra fiesta agendada mas
      // adelante, esa pasaba a ser la "actual" y esta pantalla rechazaba un
      // enlace correcto. Se carga la fiesta del enlace.
      const fiestaData = await getFiestaById(fiestaId);
      if (!fiestaData) throw new Error("No encontramos este evento. Pedile el enlace al equipo de AK.");
      if (!fiestaData.videoVida?.galleryEnabled) throw new Error("La carga de fotos no está habilitada para este evento.");

      setFiesta(fiestaData);
      const lectura = await getLifeStoryVideoPhotos(fiestaData.id);
      // Orden 148: un error de lectura no se muestra como galería vacía.
      if (lectura.estado === 'error') throw new Error(lectura.error);
      const photoUrls = lectura.urls;

      const slotCount = fiestaData.videoVida?.photoCount || 50;

      const slots: PhotoSlot[] = Array.from({ length: slotCount }).map((_, index) => {
        const photoNumber = index + 1;
        const matchingPhoto = photoUrls.find(url => {
            const filename = url.split('/').pop()?.split('.')[0];
            return parseInt(filename || '0', 10) === photoNumber;
        });
        return { number: photoNumber, imageUrl: matchingPhoto || null };
      });
      setPhotoSlots(slots);

    } catch (err: any) {
      setError(mensajeParaElInvitado(err, 'No se pudo cargar la página.'));
    } finally {
      setIsLoading(false);
    }
  }, [fiestaId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const blobUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const handleUploadComplete = useCallback((slotNumber: number, url: string | null) => {
    if (url?.startsWith('blob:')) {
      blobUrlsRef.current.add(url);
    }
    setPhotoSlots(prev => prev.map(s => {
        if (s.number === slotNumber && url) {
            if (s.imageUrl?.startsWith('blob:') && s.imageUrl !== url) {
              URL.revokeObjectURL(s.imageUrl);
              blobUrlsRef.current.delete(s.imageUrl);
            }
            const nextUrl = url.startsWith('blob:') || url.startsWith('data:')
              ? url
              : `${url}?t=${new Date().getTime()}`;
            return { ...s, imageUrl: nextUrl };
        }
        return s;
    }));
  }, []);

  if (isLoading) {
    return <div className="flex justify-center items-center h-screen"><Loader2 className="w-12 h-12 animate-spin text-primary"/></div>;
  }

  if (error || !fiesta) {
    return <div className="flex flex-col items-center justify-center h-screen text-center p-4">
        <AlertTriangle className="w-16 h-16 text-destructive mb-4" />
        <h1 className="text-2xl font-bold">Error de Acceso</h1>
        <p className="text-muted-foreground mt-2">{error || "No se encontró la información del evento."}</p>
        {/* Orden 148: si no se pudieron leer las fotos, el invitado puede reintentar sin recargar. */}
        <Button className="mt-6" onClick={() => { void loadData(); }}>Reintentar</Button>
    </div>;
  }

  const photoCount = fiesta.videoVida?.photoCount || 50;
  const photosUploadedCount = photoSlots.filter(s => s.imageUrl).length;

  return (
    <div className="min-h-screen bg-muted/40 p-4 sm:p-6 md:p-8">
        <div className="max-w-5xl mx-auto">
            <header className="mb-8 text-center">
                <PartyPopper className="w-12 h-12 mx-auto text-primary mb-3"/>
                <h1 className="text-4xl font-bold tracking-tight font-headline">{fiesta.configuracion.nombreEvento}</h1>
                <p className="text-lg text-muted-foreground mt-1">Carga de Fotos para el Video de Vida</p>
                <div className="mt-3 flex justify-center">
                  <BotonComoFunciona clave="video-vida" />
                </div>
                {fiesta.videoVida?.customText && <p className="mt-4 text-accent-foreground bg-accent/20 p-3 rounded-md max-w-2xl mx-auto">{fiesta.videoVida.customText}</p>}
                {fiesta.videoVida?.songSuggestion && <p className="mt-2 text-sm text-muted-foreground">Canción elegida: <strong>{fiesta.videoVida.songSuggestion}</strong></p>}
            </header>

             <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle>Tu Galería ({photosUploadedCount} de {photoCount})</CardTitle>
                    <CardDescription>Sube una foto en cada recuadro. Idealmente en orden cronológico para contar tu historia. Se necesitan {photoCount} fotos.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
                        {photoSlots.map(slot => (
                            <PhotoUploadSlot
                                key={slot.number}
                                slot={slot}
                                fiestaId={fiesta.id}
                                onUploadComplete={handleUploadComplete}
                            />
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
        <KioskUnlockButton />
        <SyncStatusIndicator fiestaId={fiesta.id} moduleId="video-vida" />
      <div className="pt-2 text-center"><AvisoDeDatos para="invitado" /></div>
</div>
  );
}


export default function VideoVidaPage() {
  const params = useParams<{ fiestaId: string }>();
  const fiestaId = params.fiestaId;
  return (
    <AuthGuard>
      <VideoVidaClientPageContent fiestaId={fiestaId} />
    </AuthGuard>
  );
}
