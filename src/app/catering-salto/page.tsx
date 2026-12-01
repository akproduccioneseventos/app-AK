import { Metadata } from 'next';
import { SALTO_SERVICES } from '@/lib/marketing/salto-service-pages';
import ServiceSaltoLandingPage from '@/components/marketing/ServiceSaltoLandingPage';

export const revalidate = 3600;

const config = SALTO_SERVICES['catering-salto'];

export const metadata: Metadata = {
  title: config.metaTitle,
  description: config.metaDescription,
  alternates: {
    canonical: 'https://akproducciones.uy/catering-salto',
  },
};

export default function Page() {
  return <ServiceSaltoLandingPage config={config} />;
}
