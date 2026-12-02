"use server";

import { getFiestaById } from "@/app/actions/fiesta/fiesta.actions";
import { LECTURA_COMPLETA } from '@/lib/fiesta/lectura-completa';
import {
  buildPublicGuestEvent,
  buildPublicGuestPortalData,
  type PublicGuestEvent,
  type PublicGuestPortalData,
} from "@/lib/guest-portal-public-data";
import { createEntertainmentAccessToken } from '@/lib/auth/entertainment-token';
import {
  getEntertainmentGuestPath,
  getEntertainmentStationConfig,
  type EntertainmentModuleId,
} from '@/lib/entertainment/station-config';
import { isGuestEntertainmentAvailable } from '@/lib/guest-portal/guest-entertainment';
import { enforcePublicRateLimit } from '@/lib/commercial/public-rate-limit';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import { getSignedUrl } from '@/lib/firebase/storage';
import { getMenusPublicos } from '@/app/actions/menus-catering';

export interface PublicGuestEntertainmentLink {
  id: EntertainmentModuleId;
  label: string;
  href: string;
}

export interface PublicGuestTableMatch {
  id: string;
  nombre: string;
  tableNumber?: string;
}

export interface PublicLiveDisplayEvent {
  configuracion: Pick<FiestaEnPlanificacion['configuracion'], 'nombreEvento' | 'nombreAgasajado'>;
  screenPlaylist?: FiestaEnPlanificacion['screenPlaylist'];
  socialScreenConfig?: FiestaEnPlanificacion['socialScreenConfig'];
}

const GUEST_ENTERTAINMENT_MODULES: Array<{ id: EntertainmentModuleId; label: string }> = [
  { id: 'fotocabina', label: 'Fotocabina' },
  { id: 'plataforma360', label: 'Plataforma 360' },
  { id: 'espejoMagicoFoto', label: 'Espejo mágico' },
  { id: 'espejoMagicoFirma', label: 'Espejo con firma' },
  { id: 'espejoMagicoIA', label: 'Espejo IA' },
  { id: 'bogue', label: 'Vogue' },
  { id: 'capsulaTiempo', label: 'Buzón de recuerdos' },
];

function buildGuestEntertainmentLinks(
  fiesta: FiestaEnPlanificacion,
  guestId?: string,
  guestAccessToken?: string,
): PublicGuestEntertainmentLink[] {
  return GUEST_ENTERTAINMENT_MODULES.flatMap(({ id, label }) => {
    if (!isGuestEntertainmentAvailable(fiesta, id)) return [];

    const station = getEntertainmentStationConfig(fiesta, id);
    if (!station.enabled) return [];

    const token = createEntertainmentAccessToken(fiesta.id, id, 'guest');
    let href = getEntertainmentGuestPath(fiesta.id, id, token);
    if (href && guestId && guestAccessToken) {
      const separator = href.includes('?') ? '&' : '?';
      href = `${href}${separator}guestId=${encodeURIComponent(guestId)}&guestAccessToken=${encodeURIComponent(guestAccessToken)}`;
    }
    return href ? [{ id, label, href }] : [];
  });
}

export async function getPublicGuestEvent(
  fiestaId: string,
): Promise<PublicGuestEvent | null> {
  const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
  return fiesta ? buildPublicGuestEvent(fiesta) : null;
}

export interface PublicMenuNocheData {
  menuAsignadoId?: string;
  menuNombre: string;
  platos: Array<{
    id: string;
    nombre: string;
    tipo: string;
    alergenos: string[];
  }>;
  tragos: Array<{
    id: string;
    nombre: string;
    categoria?: string;
  }>;
}

export async function getPublicGuestPortalData(
  fiestaId: string,
  guestId: string,
  guestAccessToken: string,
): Promise<(PublicGuestPortalData & {
  entertainmentLinks: PublicGuestEntertainmentLink[];
  menuNoche?: PublicMenuNocheData;
}) | null> {
  if (!guestAccessToken) return null;
  const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
  if (!fiesta) return null;

  const portalData = buildPublicGuestPortalData(fiesta, guestId, guestAccessToken);
  if (!portalData) return null;

  let videoPersonal: { url: string } | undefined = undefined;
  const guest = (fiesta.invitados || []).find((g) => g.id === guestId);

  if (
    fiesta.clientPortalSettings?.videosParaInvitadosActivo &&
    guest?.checkedIn === true
  ) {
    const videoAsignado = (fiesta.videosParaInvitados || []).find((v) =>
      v.invitadoIds.includes(guestId)
    );
    if (videoAsignado?.storagePath) {
      const urlFirmada = await getSignedUrl(videoAsignado.storagePath, 6 * 60 * 60 * 1000);
      if (urlFirmada) {
        videoPersonal = { url: urlFirmada };
      }
    }
  }

  let menuNoche: PublicMenuNocheData | undefined = undefined;
  if (fiesta.menuAsignadoId) {
    try {
      const publicMenus = await getMenusPublicos();
      const matchedMenu = publicMenus.find((m) => m.id === fiesta.menuAsignadoId);
      if (matchedMenu) {
        const barraItemsRaw = Array.isArray((fiesta as any).barraTecnologica?.carta)
          ? (fiesta as any).barraTecnologica.carta
          : Array.isArray((fiesta as any).barraTecnologica?.tragos)
            ? (fiesta as any).barraTecnologica.tragos
            : [];
        const tragos = barraItemsRaw
          .filter((t: any) => t?.nombre || t?.name)
          .map((t: any, idx: number) => ({
            id: String(t.id || `trago-${idx}`),
            nombre: String(t.nombre || t.name),
            categoria: t.categoria || t.category || undefined,
          }));
        menuNoche = {
          menuAsignadoId: fiesta.menuAsignadoId,
          menuNombre: matchedMenu.name,
          platos: (matchedMenu.items || []).map((item) => ({
            id: item.id,
            nombre: item.name,
            tipo: item.type || 'Plato',
            alergenos: item.allergenTags ?? [],
          })),
          tragos,
        };
      }
    } catch {
      // No bloquea la carga del hub si falla la lectura de menús
    }
  }

  return {
    ...portalData,
    ...(videoPersonal ? { videoPersonal } : {}),
    ...(menuNoche ? { menuNoche } : {}),
    entertainmentLinks: buildGuestEntertainmentLinks(fiesta, guestId, guestAccessToken),
  };
}

export async function getPublicLiveDisplayEvent(
  fiestaId: string,
): Promise<PublicLiveDisplayEvent | null> {
  const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
  if (!fiesta) return null;
  return {
    configuracion: {
      nombreEvento: fiesta.configuracion.nombreEvento,
      nombreAgasajado: fiesta.configuracion.nombreAgasajado,
    },
    screenPlaylist: fiesta.screenPlaylist,
    socialScreenConfig: fiesta.socialScreenConfig,
  };
}

export async function getPublicGuestEntertainmentLinks(
  fiestaId: string,
  guestId: string,
  guestAccessToken: string,
): Promise<PublicGuestEntertainmentLink[]> {
  const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
  if (!fiesta || !buildPublicGuestPortalData(fiesta, guestId, guestAccessToken)) return [];
  return buildGuestEntertainmentLinks(fiesta, guestId, guestAccessToken);
}

function normalizeGuestLookup(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export async function searchPublicGuestTable(
  fiestaId: string,
  query: string,
): Promise<PublicGuestTableMatch[]> {
  const normalizedQuery = normalizeGuestLookup(query);
  if (normalizedQuery.length < 3) return [];

  await enforcePublicRateLimit({
    scope: 'public-guest-table-search',
    identity: fiestaId,
    limit: 18,
    windowMs: 60_000,
  });

  const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
  if (!fiesta) return [];

  return (fiesta.invitados || [])
    .filter((guest) => normalizeGuestLookup(guest.nombre).includes(normalizedQuery))
    .slice(0, 6)
    .map((guest) => ({
      id: guest.id,
      nombre: guest.nombre,
      tableNumber: guest.tableNumber,
    }));
}
