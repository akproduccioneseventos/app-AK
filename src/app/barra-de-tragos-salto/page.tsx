import { Metadata } from 'next';
import { SALTO_SERVICES } from '@/lib/marketing/salto-service-pages';
import ServiceSaltoLandingPage from '@/components/marketing/ServiceSaltoLandingPage';
import { recortarDescripcionSeo, recortarTituloSeo } from '@/lib/seo/recortar';

export const revalidate = 3600;

const config = SALTO_SERVICES['barra-de-tragos-salto'];

export const metadata: Metadata = {
  title: recortarTituloSeo(config.metaTitle),
  description: recortarDescripcionSeo(config.metaDescription),
  alternates: {
    canonical: 'https://akproducciones.uy/barra-de-tragos-salto',
  },
};

export default function Page() {
  return <ServiceSaltoLandingPage config={config} />;
}
