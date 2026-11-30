'use client';

import dynamic from 'next/dynamic';

export const AsistenteVirtualLazy = dynamic(
  () => import('./AsistenteVirtual').then((m) => m.AsistenteVirtual),
  { ssr: false }
);
