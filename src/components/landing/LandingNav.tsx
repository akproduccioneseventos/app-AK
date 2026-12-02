'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CompanyLogo } from '@/components/company-logo';

export interface LandingNavProps {
  whatsappNumber?: string;
  whatsappMessage?: string;
  solid?: boolean;
  className?: string;
}

interface NavLinkItem {
  label: string;
  shortLabel?: string;
  href: string;
  isExternal: boolean;
  openInNewTab?: boolean;
}

export function LandingNav({ solid = false, className }: LandingNavProps = {}) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const isSolidHeader = solid || isScrolled;

  useEffect(() => {
    setIsHydrated(true);
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Al llegar con una sección en la dirección (/#galeria desde el blog), la sección todavía no
  // está: la portada la carga después. Se espera a que aparezca y se baja hasta ella.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    let intentos = 0;
    const id = window.setInterval(() => {
      intentos += 1;
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        window.clearInterval(id);
      } else if (intentos > 40) {
        window.clearInterval(id);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  const handleAnchorClick = useCallback((e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    if (href === '#faq' && typeof window !== 'undefined' && window.location.pathname.includes('simulador')) {
      window.dispatchEvent(new CustomEvent('ak-open-faq'));
      setIsMenuOpen(false);
      return;
    }
    const el = document.querySelector(href);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.location.assign(`/${href}`);
    }
    setIsMenuOpen(false);
  }, []);

  const navLinks: NavLinkItem[] = [
    { label: 'Inicio', href: '#landing-hero', isExternal: false },
    { label: 'Servicios', href: '#landing-services', isExternal: false },
    // Auditoría 73 (GAL73): la galería externa abría una tarjeta de contacto, sin fotos. El dueño
    // eligió (6/10/2026) que lleve a la galería de fotos de la portada.
    { label: 'Galería HD', href: '#landing-gallery', shortLabel: 'Galería', isExternal: false, openInNewTab: false },
    { label: 'Simulador', href: '/simulador-de-presupuesto', isExternal: true },
    { label: 'Blog', href: '/blog', isExternal: true },
    { label: 'Preguntas frecuentes', shortLabel: 'Preguntas', href: '#faq', isExternal: false },
    { label: 'Club Uruguay', href: '/club-uruguay', isExternal: true },
    { label: 'Tipos de fiesta', href: '/fiestas', isExternal: true },
  ];

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        isSolidHeader
          ? cn(
              'border-b border-slate-200 bg-white/95 text-slate-950 backdrop-blur-lg',
              isScrolled ? 'shadow-lg' : 'shadow-sm'
            )
          : 'bg-transparent',
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 md:h-20">

          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 shrink-0 min-h-10 min-w-10 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/50">
            <CompanyLogo size="sm" blanco={!isSolidHeader} />
            <span className={cn(
              "hidden whitespace-nowrap font-headline text-lg font-black tracking-tight sm:block",
              isSolidHeader ? "text-slate-950" : "text-white",
            )}>
              AK Producciones
            </span>
          </Link>

          {/* Desktop Nav */}
          <nav className={cn(
            "hidden xl:flex items-center gap-0.5 lg:gap-1 border-b transition-all duration-300",
            isSolidHeader ? "border-transparent" : "border-white/10"
          )}>
            {navLinks.map((link) =>
              link.isExternal ? (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-label={link.label}
                  target={link.openInNewTab ? '_blank' : undefined}
                  rel={link.openInNewTab ? 'noreferrer' : undefined}
                  className={cn(
                    "whitespace-nowrap px-2.5 lg:px-3 py-2 text-[11px] font-black uppercase tracking-wider transition-colors",
                    isSolidHeader ? "text-slate-600 hover:text-red-700" : "text-zinc-200 hover:text-white",
                  )}
                >
                  {link.shortLabel ?? link.label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  href={`/${link.href}`}
                  aria-label={link.label}
                  target={link.openInNewTab ? '_blank' : undefined}
                  rel={link.openInNewTab ? 'noreferrer' : undefined}
                  onClick={(e) => handleAnchorClick(e, link.href)}
                  className={cn(
                    "whitespace-nowrap px-2.5 lg:px-3 py-2 text-[11px] font-black uppercase tracking-wider transition-colors",
                    isSolidHeader ? "text-slate-600 hover:text-red-700" : "text-zinc-200 hover:text-white",
                  )}
                >
                  {link.shortLabel ?? link.label}
                </a>
              )
            )}
          </nav>

          {/* CTA & Actions */}
          <div className="flex items-center gap-3">
            <Link
              href="/simulador-de-presupuesto"
              className={cn(
                'hidden sm:flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-4 lg:px-5 py-2.5 text-[10px] font-black uppercase tracking-widest',
                'bg-red-700 hover:bg-red-800 text-white shadow-lg shadow-red-950/20',
                'transition-all duration-300 hover:scale-[1.02] active:scale-95'
              )}
            >
              Simular mi presupuesto
            </Link>

            {/* Mobile Menu button */}
            <button
              onClick={() => setIsMenuOpen((o) => !o)}
              disabled={!isHydrated}
              className={cn(
                "rounded-lg p-2.5 transition-colors md:hidden",
                isSolidHeader
                  ? "text-slate-700 hover:bg-slate-100 hover:text-red-700"
                  : "text-zinc-200 hover:bg-white/10 hover:text-white",
              )}
              aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={isMenuOpen}
            >
              {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {isMenuOpen && (
        <div className="border-b border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl md:hidden">
          <div className="px-4 py-6 space-y-2.5">
            {navLinks.map((link) =>
              link.isExternal ? (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsMenuOpen(false)}
                  className="block rounded-lg px-4 py-3.5 text-xs font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-100 hover:text-red-700"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  href={`/${link.href}`}
                  onClick={(e) => handleAnchorClick(e, link.href)}
                  className="block rounded-lg px-4 py-3.5 text-xs font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-100 hover:text-red-700"
                >
                  {link.label}
                </a>
              )
            )}

            <div className="space-y-2 border-t border-slate-200 pt-4">
              <Link
                href="/simulador-de-presupuesto"
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-4 text-xs font-black uppercase tracking-widest text-white shadow-lg hover:bg-red-800 transition"
              >
                Simular mi presupuesto
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
