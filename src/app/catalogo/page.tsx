import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { LandingNav } from '@/components/landing/LandingNav';
import { PublicFooter } from '@/components/public-footer';
import { buildAkWhatsAppUrl } from '@/lib/public-contact';
import { DEFAULT_BOOKING_DEPOSIT_AMOUNT } from '@/lib/budget/formal-budget';
import { recortarDescripcionSeo, recortarTituloSeo } from '@/lib/seo/recortar';

const SENIA = DEFAULT_BOOKING_DEPOSIT_AMOUNT;

export const revalidate = 3600;

export const metadata = {
  title: recortarTituloSeo('Catálogo de Servicios para Fiestas en Salto'),
  description: recortarDescripcionSeo(
    'Descubrí todos los servicios de AK Producciones en Salto: salón Club Uruguay, catering, DJ, iluminación, barra de tragos, fotocabina y plataforma 360.',
  ),
  alternates: {
    canonical: 'https://akproducciones.uy/catalogo',
  },
};

export default function CatalogoPage() {
  const servicios = [
    {
      title: 'Salón de Fiestas Club Uruguay',
      desc: 'Nuestro histórico salón en pleno centro (Uruguay 754, Salto), con capacidad de 50 a 250 personas según el montaje.',
      href: '/salon-de-fiestas-salto',
      img: '/media/catalogo-servicios/salon-discoteca-ak-01.jpeg',
    },
    {
      title: 'Catering y Gastronomía',
      desc: 'Recepción, platos principales, opciones para celíacos y servicio de mozos profesionales para tu celebración.',
      href: '/catering-salto',
      img: '/media/catalogo-servicios/catering-mesa-ak-01.jpeg',
    },
    {
      title: 'DJ e Iluminación',
      desc: 'Sonido de alta fidelidad, luces robóticas y DJs profesionales para mantener la pista de baile llena toda la noche.',
      href: '/dj-e-iluminacion-salto',
      img: '/media/catalogo-servicios/discoteca-salon-ak-02.jpeg',
    },
    {
      title: 'Barra de Tragos',
      desc: 'Coctelería clásica y de autor, bartenders experimentados y opciones sin alcohol para todos los invitados.',
      href: '/barra-de-tragos-salto',
      img: '/media/catalogo-servicios/barra-tragos-ak-01.jpeg',
    },
    {
      title: 'Fotocabina y Photobooth',
      desc: 'Recuerdos impresos al instante con diseños personalizados y accesorios divertidos para tus invitados.',
      href: '/fotocabina-salto',
      img: '/media/catalogo-servicios/fotografia_cabina_img_252_p27_x1692.jpeg',
    },
    {
      title: 'Plataforma 360 y Vogue',
      desc: 'Videos en cámara lenta con efectos y música para compartir al instante en redes sociales.',
      href: '/plataforma-360-salto',
      img: '/media/catalogo-servicios/fotografia_cabina_img_256_p27_x3827.jpeg',
    },
    {
      title: 'Decoración y Ambientación',
      desc: 'Diseños florales, iluminación perimetral y detalles estéticos únicos para cada salón en Salto.',
      href: '/decoracion-salto',
      img: '/media/catalogo-servicios/decoracion-boda-mesa-01.jpeg',
    },
    {
      title: 'Presentación LED y Pantallas',
      desc: 'Pantallas gigantes y efectos visuales para destacar momentos clave durante la fiesta.',
      href: '/presentacion-led',
      img: '/media/catalogo-servicios/recepcion-display-evento-01.jpeg',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <LandingNav solid />

      <main className="flex-1 pt-24 pb-16">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
          <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold tracking-wider uppercase inline-block mb-4">
            AK Producciones • Salto, Uruguay
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight mb-6">
            Catálogo Completo de Servicios para Fiestas en Salto
          </h1>
          <p className="text-lg text-slate-300 max-w-3xl mx-auto leading-relaxed">
            Organizar tu casamiento, fiesta de 15 años o evento empresarial en Salto es mucho más fácil cuando encontrás todo lo que necesitás en un solo lugar. Con más de 15 años de experiencia, AK Producciones te ofrece un servicio integral con el histórico Salón Club Uruguay, catering, discoteca, barra de tragos, fotocabina y ambientación a medida.
          </p>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {servicios.map((s, idx) => (
              <div key={idx} className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col transition hover:border-amber-500/50">
                <div className="relative h-48 w-full">
                  <Image src={s.img} alt={s.title} fill className="object-cover" />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xl font-bold text-white mb-2">{s.title}</h3>
                    <p className="text-slate-300 text-sm leading-relaxed mb-4">{s.desc}</p>
                  </div>
                  <Link
                    href={s.href}
                    className="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 text-sm font-semibold transition border border-slate-700 hover:border-amber-500"
                  >
                    Ver detalles y fotos
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center border-t border-slate-900 mt-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">¿Querés cotizar tu evento en Salto?</h2>
          <p className="text-slate-400 text-sm mb-4">Reserva de fecha oficial con seña desde \$ {SENIA.toLocaleString('es-UY')}.</p>
          <p className="text-slate-300 mb-8">Utilizá nuestro simulador interactivo de presupuestos o comunicate directamente con nuestro equipo.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/simulador-de-presupuesto?paquete=completo"
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition shadow-lg shadow-amber-500/20"
            >
              Simular Presupuesto en Línea
            </Link>
            <a
              href={buildAkWhatsAppUrl('Hola! Quiero consultar sobre los servicios de AK Producciones en Salto.')}
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold transition border border-slate-700"
            >
              Consultar por WhatsApp (098 355 530)
            </a>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
