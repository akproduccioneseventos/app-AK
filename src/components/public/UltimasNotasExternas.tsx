import { ArrowUpRight, ExternalLink, Newspaper } from 'lucide-react';
import type { NotaExternaBlog } from '@/lib/blog/ultimas-notas';
import { BLOG_EXTERNO_BLOGGER, BLOG_EXTERNO_WORDPRESS } from '@/lib/blog/ultimas-notas';

interface UltimasNotasExternasProps {
  notas?: NotaExternaBlog[];
  variant?: 'light' | 'dark';
}

export function UltimasNotasExternas({ variant = 'light' }: UltimasNotasExternasProps) {
  const esDark = variant === 'dark';

  return (
    <section
      className={
        esDark
          ? 'border-y border-white/10 bg-slate-950 px-4 py-14 text-white'
          : 'border-y border-slate-200 bg-slate-50 px-4 py-14 text-slate-900'
      }
    >
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.22em] text-red-600">
              <Newspaper className="h-3.5 w-3.5" />
              Blogs oficiales
            </p>
            <h2
              className={`mt-2 text-3xl font-black ${
                esDark ? 'text-white' : 'text-slate-950'
              }`}
            >
              Nuestros blogs oficiales
            </h2>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <a
            href={BLOG_EXTERNO_BLOGGER}
            target="_blank"
            rel="noopener noreferrer"
            className={
              esDark
                ? 'group flex flex-col justify-between space-y-4 rounded-lg border border-white/15 bg-slate-900 p-6 transition hover:-translate-y-1 hover:border-red-500/50 hover:shadow-xl'
                : 'group flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl'
            }
          >
            <div className="space-y-3">
              <span className="inline-block rounded bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-orange-600">
                Blogger
              </span>
              <h3
                className={`text-xl font-black leading-snug transition-colors group-hover:text-red-600 ${
                  esDark ? 'text-white' : 'text-slate-950'
                }`}
              >
                AK Producciones en Blogger
              </h3>
              <p className={`text-sm ${esDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Artículos, novedades y galerías actualizadas sobre nuestros eventos y organización en Salto.
              </p>
            </div>
            <div
              className={`flex items-center justify-between border-t pt-4 text-xs font-black uppercase tracking-wider ${
                esDark
                  ? 'border-white/10 text-red-400'
                  : 'border-slate-100 text-red-700'
              }`}
            >
              <span>Visitar blog en Blogger</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </a>

          <a
            href={BLOG_EXTERNO_WORDPRESS}
            target="_blank"
            rel="noopener noreferrer"
            className={
              esDark
                ? 'group flex flex-col justify-between space-y-4 rounded-lg border border-white/15 bg-slate-900 p-6 transition hover:-translate-y-1 hover:border-red-500/50 hover:shadow-xl'
                : 'group flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl'
            }
          >
            <div className="space-y-3">
              <span className="inline-block rounded bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-sky-600">
                WordPress
              </span>
              <h3
                className={`text-xl font-black leading-snug transition-colors group-hover:text-red-600 ${
                  esDark ? 'text-white' : 'text-slate-950'
                }`}
              >
                AK Producciones en WordPress
              </h3>
              <p className={`text-sm ${esDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Nuestras publicaciones destacadas, guías para bodas y quinceañeras y notas recientes.
              </p>
            </div>
            <div
              className={`flex items-center justify-between border-t pt-4 text-xs font-black uppercase tracking-wider ${
                esDark
                  ? 'border-white/10 text-red-400'
                  : 'border-slate-100 text-red-700'
              }`}
            >
              <span>Visitar blog en WordPress</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </a>
        </div>

        <p className={`text-sm font-medium ${esDark ? 'text-slate-300' : 'text-slate-600'}`}>
          Seguinos también en nuestro blog de{' '}
          <a
            href={BLOG_EXTERNO_BLOGGER}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 font-bold underline underline-offset-4 ${
              esDark ? 'text-white hover:text-red-400' : 'text-slate-950 hover:text-red-700'
            }`}
          >
            Blogger
            <ExternalLink className="h-3 w-3" />
          </a>{' '}
          y en el de{' '}
          <a
            href={BLOG_EXTERNO_WORDPRESS}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 font-bold underline underline-offset-4 ${
              esDark ? 'text-white hover:text-red-400' : 'text-slate-950 hover:text-red-700'
            }`}
          >
            WordPress
            <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      </div>
    </section>
  );
}
