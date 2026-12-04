import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getCatalogBySlug, catalogList } from '@/data/event-catalogs';
import { PublicNavbar } from '@/components/public/PublicNavbar';
import { HeroSection } from '@/components/public/HeroSection';
import { ServiceMenu } from '@/components/public/ServiceMenu';
import { TestimonialsCarousel } from '@/components/public/TestimonialsCarousel';
import { PromotionsOrGifts } from '@/components/public/PromotionsOrGifts';
import { FAQSection } from '@/components/public/FAQSection';
import { PaymentMethods } from '@/components/public/PaymentMethods';
import { CallToActionBanner } from '@/components/public/CallToActionBanner';
import { WhyChooseUs } from '@/components/public/WhyChooseUs';
import { EventProcess } from '@/components/public/EventProcess';
import { GallerySection } from '@/components/public/GallerySection';
import { InteractiveTechShowcase } from '@/components/public/InteractiveTechShowcase';
import { PublicFooter } from '@/components/public-footer';
import { FAQJsonLd } from '@/components/seo/FAQJsonLd';
import { BreadcrumbJsonLd } from '@/components/seo/BreadcrumbJsonLd';
import { getBudgetDisplaySettings } from '@/app/actions/settings';
import { DEFAULT_BOOKING_DEPOSIT_AMOUNT } from '@/lib/budget/formal-budget';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';
import { recortarDescripcionSeo, recortarTituloSeo } from '@/lib/seo/recortar';

function formatCurrency(amount?: number) {
  if (amount === undefined || isNaN(amount)) return 'N/A';
  return new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
}

interface Props {
  params: Promise<{ eventType: string }>;
}

// Pre-render all known event type slugs at build time
export async function generateStaticParams() {
  return catalogList.map((catalog) => ({ eventType: catalog.slug }));
}

const CANONICAL_PROPIO_BY_EVENT_TYPE: Record<string, string> = {
  bodas: '/bodas',
  'xv-anos': '/quinceaneras',
  cumpleanos: '/cumpleanos',
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { eventType } = await params;
  const catalog = getCatalogBySlug(eventType);
  if (!catalog) return { title: 'Eventos' };

  const image = catalog.gallery?.[0]?.src || '/media/catalogo-servicios/salon-discoteca-ak-01.jpeg';
  const canonicalPath = CANONICAL_PROPIO_BY_EVENT_TYPE[eventType] || `/public/${eventType}`;
  const url = `https://akproducciones.uy${canonicalPath}`;

  const tituloSeo = recortarTituloSeo(`${catalog.name} en Salto`);
  const descripcionSeo = recortarDescripcionSeo(
    `${catalog.hero.subheadline} Organización integral en Salto con comida, discoteca, tecnología y salones.`,
  );

  return {
    metadataBase: new URL('https://akproducciones.uy'),
    title: tituloSeo,
    description: descripcionSeo,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: `${tituloSeo} | AK Producciones`,
      description: recortarDescripcionSeo(catalog.hero.subheadline),
      url,
      siteName: 'AK Producciones Eventos',
      locale: 'es_UY',
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt: catalog.name }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${tituloSeo} | AK Producciones`,
      description: recortarDescripcionSeo(catalog.hero.subheadline),
      images: [image],
    },
  };
}

export default async function EventTypePage({ params }: Props) {
  const { eventType } = await params;
  const catalog = getCatalogBySlug(eventType);

  if (!catalog) {
    notFound();
  }

  const budgetSettings = await getBudgetDisplaySettings().catch(() => null);
  const deposit = budgetSettings?.bookingDepositAmount ?? DEFAULT_BOOKING_DEPOSIT_AMOUNT;
  const depositLabel = formatCurrency(deposit);
  const faqs = (catalog.faqs || []).map((faq) => ({
    ...faq,
    answer: faq.answer.replace(/\{SENIA\}/g, depositLabel),
  }));

  return (
    <div className="min-h-screen font-body">
      {/* Schemas estructurados para Google */}
      <BreadcrumbJsonLd
        items={[
          { name: 'Inicio', url: '/' },
          { name: catalog.name, url: `/public/${eventType}` },
        ]}
      />
      {faqs && faqs.length > 0 && <FAQJsonLd items={faqs} />}

      {/* Sticky navbar */}
      <PublicNavbar
        whatsappNumber={catalog.whatsappNumber}
        whatsappMessage={catalog.whatsappMessage}
      />

      {/* Migas de pan visibles que coinciden con BreadcrumbJsonLd */}
      <nav aria-label="Migas de pan" className="bg-zinc-950/90 border-b border-zinc-800/40 px-4 py-2.5 text-xs text-zinc-400">
        <div className="max-w-7xl mx-auto flex items-center gap-2">
          <Link href="/" className="hover:text-amber-400 transition-colors">Inicio</Link>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-200 font-semibold">{catalog.name}</span>
          <div className="ml-auto">
            <BotonComoFunciona clave="paginas-por-tipo" variant="dark" />
          </div>
        </div>
      </nav>

      {/* Hero */}
      <HeroSection
        hero={catalog.hero}
        whatsappNumber={catalog.whatsappNumber}
        whatsappMessage={catalog.whatsappMessage}
        showServices={Boolean(catalog.services && catalog.services.length > 0)}
      />

      {/* Services / Packages */}
      {Boolean(catalog.services && catalog.services.length > 0) && (
        <ServiceMenu
          services={catalog.services}
          whatsappNumber={catalog.whatsappNumber}
          whatsappMessage={catalog.whatsappMessage}
        />
      )}

      {/* Interactive Tech Showcase */}
      <InteractiveTechShowcase />

      {/* Gallery */}
      <GallerySection images={catalog.gallery} />

      {/* Why choose us */}
      <WhyChooseUs items={catalog.whyUs} />

      {/* CTA Banner (mid-page) */}
      <CallToActionBanner
        headline={
          catalog.eventType === 'xv-anos'
            ? '¿Te imaginás tus XV perfectos?'
            : `¿Te imaginás tu ${catalog.name.toLowerCase()} perfecta?`
        }
        subheadline="Hablemos sin compromiso. Te preparamos una propuesta a medida."
        ctaLabel={catalog.hero.ctaLabel}
        whatsappNumber={catalog.whatsappNumber}
        whatsappMessage={catalog.whatsappMessage}
        variant="purple"
      />

      {/* Gifts / Promotions */}
      <PromotionsOrGifts promotion={catalog.promotion} />

      {/* Testimonials */}
      {catalog.testimonials && catalog.testimonials.length > 0 && (
        <TestimonialsCarousel testimonials={catalog.testimonials} />
      )}

      {/* Our process */}
      <EventProcess steps={catalog.process} />

      {/* FAQ */}
      <FAQSection faqs={faqs} />

      {/* Payment methods */}
      <PaymentMethods paymentMethods={catalog.paymentMethods} />

      {/* Final CTA */}
      <CallToActionBanner
        headline="¡Reservá tu fecha hoy!"
        subheadline="Las fechas se agotan rápido, especialmente en temporada alta. No esperes más y asegurá la tuya."
        ctaLabel="¡Quiero reservar mi fecha!"
        whatsappNumber={catalog.whatsappNumber}
        whatsappMessage={catalog.whatsappMessage}
        variant="dark"
      />

      {/* Footer */}
      <PublicFooter variant="light" />
    </div>
  );
}
