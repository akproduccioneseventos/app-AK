import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { LandingNav } from '@/components/landing/LandingNav';
import { PublicFooter } from '@/components/public-footer';
import { FAQJsonLd } from '@/components/seo/FAQJsonLd';
import { ServiceJsonLd } from '@/components/seo/ServiceJsonLd';
import type { SaltoServicePageConfig } from '@/lib/marketing/salto-service-pages';
import { buildAkWhatsAppUrl } from '@/lib/public-contact';

interface Props {
  config: SaltoServicePageConfig;
}

export default function ServiceSaltoLandingPage({ config }: Props) {
  const whatsappUrl = buildAkWhatsAppUrl(`Hola! Me interesa conocer más sobre el servicio de ${config.serviceTitle} en Salto con AK Producciones.`);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <FAQJsonLd items={config.faqs} />
      <ServiceJsonLd
        name={`${config.serviceTitle} en Salto`}
        description={config.metaDescription}
        image={`https://akproducciones.uy${config.primaryImage}`}
        url={`https://akproducciones.uy/${config.slug}`}
        serviceType={config.serviceTitle}
      />

      <LandingNav solid />

      <main className="flex-1 pt-24 pb-16">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold tracking-wider uppercase">
                AK Producciones • Salto, Uruguay
              </div>
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
                {config.h1}
              </h1>
              <p className="text-lg text-slate-300 leading-relaxed">
                {config.intro}
              </p>
              <div className="pt-2 flex flex-wrap gap-4">
                <Link
                  href="/simulador-de-presupuesto"
                  className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition shadow-lg shadow-amber-500/20"
                >
                  Simular Presupuesto en Línea
                </Link>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold transition border border-slate-700 flex items-center gap-2"
                >
                  Consultar por WhatsApp (098 355 530)
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="relative h-64 sm:h-80 rounded-2xl overflow-hidden shadow-2xl border border-slate-800">
                <Image
                  src={config.primaryImage}
                  alt={`${config.serviceTitle} en Salto por AK Producciones`}
                  fill
                  className="object-cover"
                  priority
                />
              </div>
              <div className="relative h-64 sm:h-80 rounded-2xl overflow-hidden shadow-2xl border border-slate-800 mt-8">
                <Image
                  src={config.secondaryImage}
                  alt={`${config.serviceTitle} detalles en Salto`}
                  fill
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-900">
          <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-8 sm:p-12 shadow-xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
              ¿Qué incluye el servicio de {config.serviceTitle} en Salto?
            </h2>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {config.includes.map((item, index) => (
                <li key={index} className="flex items-start gap-3 bg-slate-950/50 p-4 rounded-xl border border-slate-800/80">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm font-bold">
                    ✓
                  </span>
                  <span className="text-slate-300 text-sm sm:text-base leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
            {config.slug === 'salon-de-fiestas-salto' && (
              <div className="mt-8 p-6 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Salón Club Uruguay en Salto</h3>
                  <p className="text-sm text-slate-300">Ubicado en Uruguay 754, Salto. Capacidad de 50 a 250 personas según el montaje.</p>
                </div>
                <Link
                  href="/club-uruguay"
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition whitespace-nowrap"
                >
                  Ver Club Uruguay
                </Link>
              </div>
            )}
          </div>
        </section>

        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8 text-center">
            Preguntas frecuentes sobre {config.serviceTitle}
          </h2>
          <div className="space-y-4">
            {config.faqs.map((faq, index) => (
              <div key={index} className="bg-slate-900/40 border border-slate-800 rounded-2xl p-6">
                <h3 className="text-lg font-semibold text-white mb-2">{faq.question}</h3>
                {/* no pasa nada si falla: las respuestas de salto-service-pages.ts son textos fijos, sin marcadores {X}. */}
                <p className="text-slate-300 text-sm leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-900">
          <div className="text-center mb-8">
            <h3 className="text-xl font-bold text-white mb-2">Explorá más opciones para tu evento</h3>
            <p className="text-sm text-slate-400">Descubrí nuestras propuestas específicas para cada tipo de celebración en Salto.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/bodas" className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-sm font-medium transition">
              Bodas y Casamientos
            </Link>
            <Link href="/quinceaneras" className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-sm font-medium transition">
              Fiestas de 15 Años
            </Link>
            <Link href="/cumpleanos" className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-sm font-medium transition">
              Cumpleaños y Aniversarios
            </Link>
            {config.relatedLinks?.map((link, idx) => (
              <Link key={idx} href={link.href} className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-amber-400 text-sm font-medium transition">
                {link.title}
              </Link>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
