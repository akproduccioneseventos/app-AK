'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, MessageCircle, Loader2, Send, Calendar, AlertTriangle, CheckCircle2, X, Edit3, RotateCcw, Mail } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  getScheduledMessages,
  markMessageAsSent,
  unmarkMessageAsSent,
  rescheduleMessage,
  cancelScheduledMessage,
  updateScheduledMessageText,
  sendScheduledMessageByEmail,
  checkGoogleMailStatus,
} from '@/app/actions/scheduled-messages';
import { validarFotosPromocionalesParaEnvio } from '@/app/actions/promotional-photo-consent';
import { obtenerAuditoriaPermisosFotos, revocarPermisoFotoPromocional } from '@/app/actions/promotional-photo-consent';
import type { PromotionalPhotoConsent } from '@/types/promotional-photo-consent';
import { toWhatsAppNumber } from '@/lib/commercial/contact';
import type { ScheduledMessage } from '@/types/whatsapp-automation';
import { format, isToday, isPast, isFuture } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

function OutboxInner() {
  const { toast } = useToast();
  const [messages, setMessages] = useState<ScheduledMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [photoConsents, setPhotoConsents] = useState<PromotionalPhotoConsent[]>([]);
  const [rescheduleDialog, setRescheduleDialog] = useState<{ open: boolean; messageId: string; newDate: string }>({
    open: false,
    messageId: '',
    newDate: '',
  });
  const [editDialog, setEditDialog] = useState<{ open: boolean; messageId: string; text: string }>({
    open: false,
    messageId: '',
    text: '',
  });

  const fetchMessages = useCallback(async () => {
    setIsLoading(true);
    try {
      const [data, googleStatus, consentAudit] = await Promise.all([
        getScheduledMessages(),
        checkGoogleMailStatus().catch(() => ({ connected: false })),
        obtenerAuditoriaPermisosFotos(),
      ]);
      setMessages(data);
      setGoogleConnected(googleStatus.connected);
      setPhotoConsents(consentAudit);
    } catch (err: any) {
      toast({ title: 'Error al cargar mensajes', description: err?.message || 'No se pudieron cargar los mensajes de la bandeja.', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleSend = async (msg: ScheduledMessage) => {
    const phone = toWhatsAppNumber(msg.targetPhone);

    // Sin telefono valido uruguayo, WhatsApp abria un numero roto y el mensaje
    // igual quedaba marcado como enviado. Bloqueamos y avisamos claro.
    if (!phone) {
      toast({
        title: 'Teléfono mal cargado',
        description: `${msg.targetName} no tiene un celular uruguayo válido (${msg.targetPhone || 'vacío'}). Debe ser un número como 099 123 456. Corregilo en su ficha antes de enviar.`,
        variant: 'destructive',
      });
      return;
    }

    if (msg.promotionalPhotoIds?.length) {
      const authorization = await validarFotosPromocionalesParaEnvio(msg.promotionalPhotoIds);
      if (!authorization.allowed) {
        toast({
          title: 'Permiso de imagen no vigente',
          description: 'No se abrió WhatsApp. Alguna foto no tiene autorización vigente; quitá las fotos y prepará de nuevo el mensaje.',
          variant: 'destructive',
        });
        return;
      }
    }

    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg.messageText)}`, '_blank');
    if (!window.confirm('¿Confirmás que enviaste este mensaje desde WhatsApp?')) return;
    const result = await markMessageAsSent(msg.id, 'usuario');
    if (result.success) {
      toast({ title: 'Marcado como enviado', description: `Mensaje para ${msg.targetName} marcado como enviado.` });
      fetchMessages();
    } else {
      toast({
        title: 'Quedó como pendiente',
        description: `Se abrió WhatsApp, pero no se pudo marcar el mensaje de ${msg.targetName} como enviado. Marcalo a mano para no mandarlo dos veces.`,
        variant: 'destructive',
      });
    }
  };

  const handleUnmarkSent = async (messageId: string) => {
    const result = await unmarkMessageAsSent(messageId);
    if (result.success) {
      toast({ title: 'Revertido a pendiente', description: 'El mensaje volvió a figurar como pendiente.' });
      fetchMessages();
    } else {
      toast({ title: 'Error al revertir', description: result.error || 'No se pudo revertir el estado.', variant: 'destructive' });
    }
  };

  const handleRevokePhotoConsent = async (eventId: string) => {
    const result = await revocarPermisoFotoPromocional(eventId);
    if (result.success) {
      toast({ title: 'Permiso revocado', description: 'Las fotos de esta fiesta ya no se ofrecerán en nuevos mensajes.' });
      fetchMessages();
    } else {
      toast({ title: 'No se pudo revocar', description: result.error || 'Intentá nuevamente.', variant: 'destructive' });
    }
  };

  const handleReschedule = async () => {
    if (!rescheduleDialog.newDate) return;
    const result = await rescheduleMessage(rescheduleDialog.messageId, new Date(rescheduleDialog.newDate).toISOString());
    if (result.success) {
      toast({ title: 'Reprogramado', description: 'El mensaje fue reprogramado.' });
      setRescheduleDialog({ open: false, messageId: '', newDate: '' });
      fetchMessages();
    } else {
      toast({
        title: 'Error al reprogramar',
        description: result.error || 'No se pudo reprogramar el mensaje. Probá de nuevo.',
        variant: 'destructive',
      });
    }
  };

  const handleSaveEditedText = async () => {
    if (!editDialog.text.trim()) return;
    const result = await updateScheduledMessageText(editDialog.messageId, editDialog.text);
    if (result.success) {
      toast({ title: 'Mensaje actualizado', description: 'El texto del mensaje fue guardado.' });
      setEditDialog({ open: false, messageId: '', text: '' });
      fetchMessages();
    } else {
      toast({
        title: 'Error al editar',
        description: result.error || 'No se pudo actualizar el texto.',
        variant: 'destructive',
      });
    }
  };

  const handleCancel = async (messageId: string) => {
    const result = await cancelScheduledMessage(messageId);
    if (result.success) {
      toast({ title: 'Cancelado', description: 'El mensaje fue cancelado.' });
      fetchMessages();
    }
  };

  const handleSendEmail = async (msg: ScheduledMessage) => {
    if (!googleConnected) {
      toast({
        title: 'Google no conectado',
        description: 'Conectá Google en Ajustes para enviar mails.',
        variant: 'destructive',
      });
      return;
    }
    setSendingEmailId(msg.id);
    try {
      const res = await sendScheduledMessageByEmail(msg.id);
      if (res.success) {
        toast({ title: 'Mail enviado', description: res.notice || `Se envió el correo a ${msg.targetEmail} con éxito.` });
        fetchMessages();
      } else {
        toast({
          title: 'No se pudo enviar',
          description: res.notice || res.error || 'No se pudo enviar el correo.',
          variant: 'destructive',
        });
      }
    } catch (e: any) {
      toast({
        title: 'Error al enviar',
        description: e.message || 'Error al comunicarse con Gmail.',
        variant: 'destructive',
      });
    } finally {
      setSendingEmailId(null);
    }
  };

  const pendingMessages = messages.filter(m => m.status === 'pendiente' || m.status === 'reprogramado');
  const overdueMessages = pendingMessages.filter(m => isPast(new Date(m.scheduledAt)) && !isToday(new Date(m.scheduledAt)));
  const todayMessages = pendingMessages.filter(m => isToday(new Date(m.scheduledAt)));
  const futureMessages = pendingMessages.filter(m => isFuture(new Date(m.scheduledAt)) && !isToday(new Date(m.scheduledAt)));
  const sentMessages = messages.filter(m => m.status === 'enviado').slice(-20);

  const MessageCard = ({ msg }: { msg: ScheduledMessage }) => (
    <div className="border rounded-lg p-4 space-y-3 bg-white">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{msg.targetName}</p>
          {msg.targetPhone && <p className="text-sm text-muted-foreground">{msg.targetPhone}</p>}
          {msg.targetEmail && (
            <p className="text-sm text-slate-600 flex items-center gap-1 mt-0.5">
              <Mail className="w-3.5 h-3.5 text-blue-500" />
              {msg.targetEmail}
            </p>
          )}
        </div>
        <Badge variant={msg.status === 'enviado' ? 'default' : isPast(new Date(msg.scheduledAt)) ? 'destructive' : 'secondary'}>
          {msg.status === 'enviado' ? 'Enviado' : msg.status === 'cancelado' ? 'Cancelado' : isPast(new Date(msg.scheduledAt)) ? 'Atrasado' : 'Pendiente'}
        </Badge>
      </div>
      <div className="text-sm text-muted-foreground space-y-1">
        <p><span className="font-medium">Tipo:</span> {msg.templateType}</p>
        <p><span className="font-medium">Programado:</span> {format(new Date(msg.scheduledAt), "d MMM yyyy HH:mm", { locale: es })}</p>
        {msg.sentAt && <p><span className="font-medium">Enviado:</span> {format(new Date(msg.sentAt), "d MMM yyyy HH:mm", { locale: es })} por {msg.sentBy}</p>}
      </div>
      <p className="text-sm bg-muted/50 rounded p-2 line-clamp-3 whitespace-pre-wrap">{msg.messageText}</p>
      {(msg.fiestaId || msg.leadId) && (
        <Link
          href={msg.fiestaId ? `/fiestas/nueva?fiestaId=${msg.fiestaId}` : `/contabilidad/crm?leadId=${msg.leadId}`}
          className="text-xs text-primary underline"
        >
          Ver {msg.fiestaId ? 'fiesta' : 'prospecto'} →
        </Link>
      )}
      {msg.presupuestoId && (
        <Link href={`/presupuestos/${msg.presupuestoId}/ver`} className="text-xs text-primary underline">
          Revisar presupuesto interno
        </Link>
      )}
      {msg.status !== 'enviado' && msg.status !== 'cancelado' && (
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleSend(msg)}>
            <Send className="w-3.5 h-3.5 mr-1.5" />
            Enviar por WhatsApp
          </Button>
          {msg.targetEmail && (
            !googleConnected ? (
              <Button
                size="sm"
                variant="outline"
                className="text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs"
                asChild
              >
                <Link href="/settings/google-workspace">
                  <Mail className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                  Conectá Google en Ajustes
                </Link>
              </Button>
            ) : (
              <Button
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white"
                disabled={sendingEmailId === msg.id}
                onClick={() => handleSendEmail(msg)}
              >
                {sendingEmailId === msg.id ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Mail className="w-3.5 h-3.5 mr-1.5" />
                )}
                Enviar por mail
              </Button>
            )
          )}
          <Button size="sm" variant="outline" onClick={() => setEditDialog({ open: true, messageId: msg.id, text: msg.messageText })}>
            <Edit3 className="w-3.5 h-3.5 mr-1.5" />
            Editar texto
          </Button>
          <Button size="sm" variant="outline" onClick={() => setRescheduleDialog({ open: true, messageId: msg.id, newDate: '' })}>
            <Calendar className="w-3.5 h-3.5 mr-1.5" />
            Reprogramar
          </Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleCancel(msg.id)}>
            <X className="w-3.5 h-3.5 mr-1.5" />
            Cancelar
          </Button>
        </div>
      )}
      {msg.status === 'enviado' && (
        <div className="pt-1">
          <Button size="sm" variant="ghost" className="text-slate-600 text-xs gap-1.5 hover:text-slate-900" onClick={() => handleUnmarkSent(msg.id)}>
            <RotateCcw className="w-3 h-3" />
            En realidad no lo mandé
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <MessageCircle className="w-8 h-8 text-green-500" />
          <div>
            <h1 className="text-3xl font-bold tracking-tight font-headline">Cola de Mensajes WhatsApp</h1>
            <p className="text-muted-foreground text-sm">CRM / Agenda / mensajes programados para enviar</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="ghost"><Link href="/contabilidad/crm">CRM</Link></Button>
          <Button asChild variant="outline"><Link href="/contabilidad/crm/agenda">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Volver a Agenda
            </Link></Button>
        </div>
      </div>

      {photoConsents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Autorizaciones promocionales de fotos</CardTitle>
            <CardDescription>Registro por fiesta, separado de los permisos de marketing.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {photoConsents.map(consent => (
              <div key={consent.eventId} className="flex flex-col gap-2 border-b pb-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">Fiesta {consent.eventId}: {consent.authorized && !consent.revokedAt ? 'Autorizada' : 'Sin autorización vigente'}</p>
                  <p className="text-muted-foreground">{consent.grantedBy} · {consent.method} · {consent.contractVersion} · {consent.recordedBy} · {new Date(consent.recordedAt).toLocaleString('es-UY')}</p>
                  <p className="break-all text-xs text-muted-foreground">Evidencia: {consent.evidenceReference}</p>
                </div>
                {consent.authorized && !consent.revokedAt && (
                  <Button variant="outline" size="sm" onClick={() => handleRevokePhotoConsent(consent.eventId)}>Revocar</Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="flex justify-center p-8"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : (
        <div className="space-y-6">
          {overdueMessages.length > 0 && (
            <Card className="border-destructive shadow-lg">
              <CardHeader>
                <CardTitle className="text-destructive flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5" />
                  Mensajes Atrasados ({overdueMessages.length})
                </CardTitle>
                <CardDescription>Estos mensajes debían enviarse en días anteriores.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {overdueMessages.map(m => <MessageCard key={m.id} msg={m} />)}
              </CardContent>
            </Card>
          )}

          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-green-500" />
                Para Hoy ({todayMessages.length})
              </CardTitle>
              <CardDescription>Mensajes a enviar hoy.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {todayMessages.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-4">No hay mensajes para hoy.</p>
              ) : (
                todayMessages.map(m => <MessageCard key={m.id} msg={m} />)
              )}
            </CardContent>
          </Card>

          {futureMessages.length > 0 && (
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Próximos ({futureMessages.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {futureMessages.map(m => <MessageCard key={m.id} msg={m} />)}
              </CardContent>
            </Card>
          )}

          {sentMessages.length > 0 && (
            <Card className="shadow-lg opacity-75">
              <CardHeader>
                <CardTitle className="text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5" />
                  Enviados Recientes ({sentMessages.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {sentMessages.map(m => <MessageCard key={m.id} msg={m} />)}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Dialog open={rescheduleDialog.open} onOpenChange={(open) => setRescheduleDialog(d => ({ ...d, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reprogramar Mensaje</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Nueva fecha y hora</Label>
            <Input
              type="datetime-local"
              value={rescheduleDialog.newDate}
              onChange={e => setRescheduleDialog(d => ({ ...d, newDate: e.target.value }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleDialog({ open: false, messageId: '', newDate: '' })}>
              Cancelar
            </Button>
            <Button onClick={handleReschedule}>Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editDialog.open} onOpenChange={(open) => setEditDialog(d => ({ ...d, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Texto del Mensaje</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Texto para WhatsApp</Label>
            <Textarea
              rows={5}
              value={editDialog.text}
              onChange={e => setEditDialog(d => ({ ...d, text: e.target.value }))}
              placeholder="Escribí el texto del mensaje..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog({ open: false, messageId: '', text: '' })}>
              Cancelar
            </Button>
            <Button onClick={handleSaveEditedText}>Guardar cambios</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const ConversacionesPanel = dynamic(() => import('@/components/whatsapp/WhatsAppConversationsPanel'));

function OutboxHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') || 'bandeja';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 pt-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'bandeja', label: 'Bandeja de salida' },
          { id: 'conversaciones', label: 'Conversaciones' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => router.replace(`/contabilidad/crm/outbox?tab=${t.id}`)}
            className={`rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${
              tab === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'conversaciones' ? <ConversacionesPanel /> : <OutboxInner />}
    </div>
  );
}

export default function OutboxPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Cargando WhatsApp…</div>}>
      <OutboxHubContent />
    </Suspense>
  );
}

