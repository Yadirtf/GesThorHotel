import type * as Catalogo from '@gesthor/catalogo';
import { exito, fallo } from '@gesthor/dominio';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { error, renderizarApp } from './app-falsa';
import {
  BUSCAR,
  buscarHotel,
  conCortesias,
  DAR,
  hotel,
  modulo,
  HOTEL,
  RUTA,
} from './datos-cortesias';
import { SEDE_A, SEDE_B } from './datos-equipo';

/** Hoy todos los opcionales están en camino: aquí Servicios y Lavandería ya se pueden dar. */
const abiertos = vi.hoisted(() => ({ codigos: [] as string[] }));
vi.mock('@gesthor/catalogo', async (original) => {
  const real = await original<typeof Catalogo>();
  const { CATALOGO_VIGENTE } = real;
  const con = (m: (typeof CATALOGO_VIGENTE.modulos)[number]) =>
    abiertos.codigos.includes(m.codigo) ? { ...m, estado: 'disponible' as const } : m;
  return {
    ...real,
    CATALOGO_VIGENTE: {
      ...CATALOGO_VIGENTE,
      get modulos() {
        return CATALOGO_VIGENTE.modulos.map(con);
      },
    },
  };
});

beforeEach(() => {
  abiertos.codigos = ['servicios', 'lavanderia'];
  vi.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

const usuario = userEvent.setup();
const buscar = (nit?: string) => buscarHotel(usuario, nit);
const llenar = async (motivo = 'Quiere probarlo') => {
  await usuario.selectOptions(await screen.findByLabelText(/^Módulo/), 'lavanderia');
  await usuario.type(screen.getByLabelText(/^¿Por qué/), motivo);
  await usuario.click(screen.getByRole('button', { name: 'Continuar' }));
};
const confirmar = async () =>
  usuario.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Dar el módulo' }),
  );

describe('Pruebas y regalos desde la consola (#74)', () => {
  it('se llega desde Planes y el NIT no queda en la dirección', async () => {
    const { enrutador, de } = renderizarApp('/consola/planes', conCortesias());
    await usuario.click(await screen.findByRole('link', { name: 'Pruebas y regalos' }));
    await buscar('800.197.268-4');
    expect(await screen.findByText(/No hay ningún hotel/)).toBeInTheDocument();
    expect(de(BUSCAR)[0]?.cuerpo).toEqual({ nit: '800.197.268-4' });
    expect(enrutador.state.location.href).toBe(RUTA);
  });

  it('da una prueba con lo que el módulo necesita, tras confirmar a qué hotel', async () => {
    const { de } = renderizarApp(
      RUTA,
      conCortesias(hotel(), { [DAR]: () => exito(hotel([modulo()])) }),
    );
    await buscar();
    await usuario.click(await screen.findByLabelText('7 días'));
    expect(screen.getByText(/sirve hasta el 29 de diciembre, inclusive/)).toBeInTheDocument();
    await llenar();
    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('¿Dar Lavandería de prueba?');
    expect(dialogo).toHaveTextContent('Hotel Sol SAS, sede Centro');
    expect(dialogo).toHaveTextContent('Incluye Servicios');
    expect(de(DAR)).toHaveLength(0);
    await confirmar();
    expect(
      await screen.findByText('Diste Lavandería de prueba hasta el 29 de diciembre'),
    ).toBeInTheDocument();
    expect(de(DAR)[0]?.cuerpo).toEqual({
      solicitudId: expect.any(String) as string,
      hotelId: HOTEL,
      sedeId: SEDE_A,
      modulos: ['lavanderia', 'servicios'],
      origen: 'prueba',
      dias: 7,
      motivo: 'Quiere probarlo',
    });
    expect(screen.getByLabelText(/^¿Por qué/)).toHaveValue('');
  });

  it('dice qué falta y, con varias sedes, no elige por la persona', async () => {
    const { de } = renderizarApp(RUTA, conCortesias(hotel([], 2)));
    await buscar();
    await usuario.click(await screen.findByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Falta elegir la sede')).toBeInTheDocument();
    expect(screen.getByText('Falta elegir el módulo')).toBeInTheDocument();
    expect(screen.getByText('Escribe por qué se lo das')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText(/^Sede/)).toHaveFocus();
    });
    await usuario.selectOptions(screen.getByLabelText(/^Sede/), SEDE_B);
    expect(screen.queryByText('Falta elegir la sede')).not.toBeInTheDocument();
    expect(de(DAR)).toHaveLength(0);
  });

  it('reintentar lo mismo repite la solicitud; si cambia algo, es otra', async () => {
    const { de } = renderizarApp(
      RUTA,
      conCortesias(hotel(), { [DAR]: () => fallo({ tipo: 'tiempo-agotado', tiempoLimiteMs: 1 }) }),
    );
    await buscar();
    await llenar();
    await confirmar();
    expect(await screen.findByText('La respuesta tardó demasiado')).toBeInTheDocument();
    const reintentar = async () => {
      await usuario.click(screen.getByRole('button', { name: 'Continuar' }));
      await confirmar();
    };
    await reintentar();
    await waitFor(() => {
      expect(de(DAR)).toHaveLength(2);
    });
    await usuario.click(await screen.findByLabelText('Un regalo'));
    await reintentar();
    await waitFor(() => {
      expect(de(DAR)).toHaveLength(3);
    });
    const ids = de(DAR).map((l) => (l.cuerpo as { solicitudId: string }).solicitudId);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it('si la API dice que no, explica por qué y conserva lo escrito', async () => {
    const no = () => error(409, 'derecho.prueba_ya_usada', 'Este hotel ya usó su prueba');
    renderizarApp(RUTA, conCortesias(hotel(), { [DAR]: no }));
    await buscar();
    await llenar();
    await confirmar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Este hotel ya usó su prueba.');
    expect(screen.getByLabelText(/^¿Por qué/)).toHaveValue('Quiere probarlo');
  });

  it('buscar otra vez no borra lo escrito sin preguntar', async () => {
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { de } = renderizarApp(RUTA, conCortesias(hotel()));
    await buscar();
    await usuario.type(await screen.findByLabelText(/^¿Por qué/), 'Feria');
    await buscar();
    expect(preguntar).toHaveBeenCalledOnce();
    expect(screen.getByLabelText(/^¿Por qué/)).toHaveValue('Feria');
    preguntar.mockReturnValue(true);
    await buscar();
    await waitFor(() => {
      expect(screen.getByLabelText(/^¿Por qué/)).toHaveValue('');
    });
    expect(de(BUSCAR)).toHaveLength(2);
    preguntar.mockRestore();
  });

  it.each([
    ['sin módulos listos', [] as string[], 1, 'Todavía no hay módulos para dar'],
    ['sin sedes activas', ['servicios'], 0, 'Este hotel no tiene sedes activas'],
  ])('%s no ofrece un formulario inútil', async (_caso, codigos, sedes, texto) => {
    abiertos.codigos = codigos;
    renderizarApp(RUTA, conCortesias(hotel([], sedes)));
    await buscar();
    expect(await screen.findByText(texto)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
  });
});
