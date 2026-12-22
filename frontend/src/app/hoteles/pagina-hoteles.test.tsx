import { render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { htmlHoteles } from './html-hoteles';
import { PaginaHoteles } from './pagina-hoteles';

const SIN_ESTILOS = { rules: { 'color-contrast': { enabled: false } } };

describe('página de presentación (#69)', () => {
  it('tiene las 10 secciones, cada una con su título, y una sola portada', () => {
    render(<PaginaHoteles />);
    expect(screen.getAllByRole('region')).toHaveLength(10);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(9);
  });

  it('todo salto interno lleva a una sección que existe', () => {
    const { container } = render(<PaginaHoteles />);
    const saltos = [...container.querySelectorAll('a[href^="#"]')].map((a) =>
      a.getAttribute('href'),
    );
    expect(saltos.length).toBeGreaterThan(4);
    for (const salto of saltos) expect(container.querySelector(salto ?? '')).not.toBeNull();
  });

  it('las acciones llevan a donde dicen', () => {
    render(<PaginaHoteles />);
    for (const enlace of screen.getAllByRole('link', { name: 'Registra tu hotel' })) {
      expect(enlace).toHaveAttribute('href', '/registro');
    }
    for (const enlace of screen.getAllByRole('link', { name: /WhatsApp/ })) {
      const destino = new URL(enlace.getAttribute('href') ?? '');
      expect(destino.origin + destino.pathname).toBe('https://wa.me/573184750620');
      expect(destino.searchParams.get('text')).toContain('GesThorHotel');
      expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('no promete como hecho lo que aún no existe', () => {
    render(<PaginaHoteles />);
    const factura = screen.getByRole('region', { name: /La factura/ });
    expect(within(factura).getByText('En camino')).toBeInTheDocument();
    for (const futuro of ['Podrás agregarlo', 'Vendrá incluido']) {
      const grupo = screen.getByRole('heading', { name: futuro }).parentElement;
      expect(grupo).toHaveTextContent('En camino');
    }
  });

  it('no tiene violaciones de accesibilidad (axe)', async () => {
    const { container } = render(<PaginaHoteles />);
    const resultado = await axe.run(container, SIN_ESTILOS);
    expect(resultado.violations.map((v) => v.id)).toEqual([]);
  });

  it('el HTML sale sin scripts, estilos en línea ni manejadores: la CSP los bloquearía', () => {
    const html = htmlHoteles();
    expect(html).toContain('<h1');
    expect(html).not.toMatch(/<script|<style|\sstyle=|\son[a-z]+=/i);
  });
});
