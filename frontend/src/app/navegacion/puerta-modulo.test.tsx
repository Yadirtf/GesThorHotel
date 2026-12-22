import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { EntradaMenu } from '@/compartido/composicion';
import type { AccesoListo, SedeAcceso } from '@/funcionalidades/acceso';

import { PuertaModulo } from './puerta-modulo';

const LAVANDERIA: EntradaMenu = {
  ruta: '/lavanderia',
  texto: 'Lavandería',
  icono: 'cama',
  grupo: 'principal',
  orden: 1,
  permiso: 'huespedes.gestionar',
  modulo: 'lavanderia',
};

function mostrar(
  modulos: SedeAcceso['modulos'],
  {
    ruta = '/lavanderia',
    escribe = false,
    esDueno = false,
    puede = true,
    entradas = [LAVANDERIA],
  } = {},
) {
  const sede: SedeAcceso = {
    sedeId: 's',
    nombre: 'Centro',
    rol: esDueno ? 'dueno' : 'recepcion',
    permisos: puede ? ['huespedes.gestionar'] : [],
    modulos,
  };
  const acceso: AccesoListo = {
    estado: 'listo',
    acceso: { miembroId: 'm', esDueno, sedes: [sede] },
    sede,
    elegir: () => undefined,
    puede: () => puede,
  };
  const raiz = createRootRoute({
    component: () => (
      <PuertaModulo entradas={entradas} ruta={ruta} acceso={acceso} escribe={escribe}>
        <p>Pantalla</p>
      </PuertaModulo>
    ),
  });
  const enrutador = createRouter({
    routeTree: raiz,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={enrutador as never} />);
}
const SOLO_LECTURA = [{ codigo: 'lavanderia', estado: 'solo-lectura' }] as const;

describe('pantalla de un módulo opcional (#68)', () => {
  it('encendido: la pantalla y nada más', async () => {
    mostrar([{ codigo: 'lavanderia', estado: 'activo' }]);
    expect(await screen.findByText('Pantalla')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it.each([
    [true, /no se puede encender desde la app/],
    [false, /habla con el dueño del hotel/],
  ])('sin contratar (dueño: %s) lo explica y lleva a Inicio', async (esDueno, texto) => {
    mostrar([], { esDueno, ruta: '/lavanderia/nueva' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Centro no tiene Lavandería' }),
    ).toBeInTheDocument();
    expect(screen.getByText(texto)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Inicio' })).toBeInTheDocument();
    expect(screen.queryByText('Pantalla')).not.toBeInTheDocument();
  });

  it('en solo lectura deja consultar y avisa', async () => {
    mostrar(SOLO_LECTURA);
    expect(await screen.findByText('Pantalla')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Lavandería está en solo lectura');
  });

  it('en solo lectura no abre el formulario y lleva a lo que ya había', async () => {
    mostrar(SOLO_LECTURA, { ruta: '/lavanderia/nueva', escribe: true });
    expect(
      await screen.findByRole('heading', { name: 'Aquí ya no se pueden hacer cambios' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver Lavandería' })).toHaveAttribute(
      'href',
      '/lavanderia',
    );
    expect(screen.queryByText('Pantalla')).not.toBeInTheDocument();
  });

  it('sin el permiso decide la pantalla, y una ruta parecida no es del módulo', async () => {
    mostrar([], { puede: false });
    expect(await screen.findByText('Pantalla')).toBeInTheDocument();
  });

  it('gana la entrada más específica, sin importar el orden', async () => {
    mostrar([], {
      ruta: '/ropa/lavado/nuevo',
      entradas: [
        { ...LAVANDERIA, modulo: 'servicios', texto: 'Servicios', ruta: '/ropa' },
        { ...LAVANDERIA, ruta: '/ropa/lavado' },
      ],
    });
    expect(await screen.findByText('Centro no tiene Lavandería')).toBeInTheDocument();
  });

  it('una ruta que solo empieza igual no es del módulo', async () => {
    mostrar([], { ruta: '/lavanderia-express' });
    expect(await screen.findByText('Pantalla')).toBeInTheDocument();
  });
});
