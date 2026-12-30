import { exito, fallo } from '@gesthor/dominio';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { error, renderizarApp } from './app-falsa';
import {
  conClientes,
  ficha,
  HOTEL,
  hotel,
  modulo,
  RETIRAR,
  RUTA_FICHA,
  VER,
} from './datos-clientes';
import { SEDE_A } from './datos-equipo';

const usuario = userEvent.setup();
const RETIRAR_SERVICIOS = { name: 'Retirar Servicios configurables de Centro' };
const VENCE = '2026-12-29T05:00:00.000Z';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function pedirRetiro(motivo?: string) {
  await usuario.click(await screen.findByRole('button', RETIRAR_SERVICIOS));
  const dialogo = await screen.findByRole('dialog');
  if (motivo) await usuario.type(within(dialogo).getByLabelText(/^¿Por qué/), motivo);
  await usuario.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
  return dialogo;
}

describe('Retirar una prueba o un regalo (#112)', () => {
  it('pide el motivo, manda el vencimiento que se vio y muestra cómo quedó', async () => {
    let quitado = false;
    const { de } = renderizarApp(
      RUTA_FICHA,
      conClientes({
        [VER]: () => exito(ficha(quitado ? [] : [modulo()])),
        [RETIRAR]: () => {
          quitado = true;
          return exito(hotel());
        },
      }),
    );
    const dialogo = await pedirRetiro();
    expect(within(dialogo).getByText('Escribe por qué lo retiras')).toBeInTheDocument();
    expect(dialogo).toHaveTextContent('Hotel Sol SAS, sede Centro');
    expect(de(RETIRAR)).toHaveLength(0);
    await usuario.type(within(dialogo).getByLabelText(/^¿Por qué/), ' Se dio por error ');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
    expect(await screen.findByText('Retiraste Servicios configurables')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', RETIRAR_SERVICIOS)).not.toBeInTheDocument();
    expect(de(RETIRAR)[0]?.cuerpo).toEqual({
      hotelId: HOTEL,
      sedeId: SEDE_A,
      modulos: [{ modulo: 'servicios', venceEn: VENCE }],
      motivo: 'Se dio por error',
    });
  });

  it('avisa y retira también el que no funciona sin él', async () => {
    const lavanderia = modulo({ modulo: 'lavanderia', venceEn: '2026-12-27T05:00:00.000Z' });
    const { de } = renderizarApp(
      RUTA_FICHA,
      conClientes({
        [VER]: () => exito(ficha([modulo(), lavanderia])),
        [RETIRAR]: () => exito(hotel()),
      }),
    );
    const dialogo = await pedirRetiro('Terminó la feria');
    expect(dialogo).toHaveTextContent('También se retira Lavandería');
    expect(
      await screen.findByText('Retiraste Servicios configurables y Lavandería'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(de(RETIRAR)[0]?.cuerpo).toMatchObject({
        modulos: [{ modulo: 'servicios' }, { modulo: 'lavanderia' }],
      });
    });
  });

  it('si el hotel ya lo había pagado, dice que sigue encendido', async () => {
    const pagado = modulo({ origen: 'suscripcion' });
    renderizarApp(
      RUTA_FICHA,
      conClientes({
        [VER]: () => exito(ficha([modulo()])),
        [RETIRAR]: () => exito(hotel([pagado])),
      }),
    );
    await pedirRetiro('Ya pagó');
    expect(await screen.findByText(/pero sigue encendido porque/)).toBeInTheDocument();
  });

  it('si releer falla, las sedes quedan como dijo la API y avisa que falta actualizar', async () => {
    let leidas = 0;
    renderizarApp(
      RUTA_FICHA,
      conClientes({
        [VER]: () => ((leidas += 1) > 1 ? fallo({ tipo: 'red' }) : exito(ficha([modulo()]))),
        [RETIRAR]: () => exito(hotel()),
      }),
    );
    await pedirRetiro('Se dio por error');
    expect(await screen.findByText('Retiraste Servicios configurables')).toBeInTheDocument();
    expect(screen.queryByRole('button', RETIRAR_SERVICIOS)).not.toBeInTheDocument();
    expect(screen.getByText('No pudimos actualizar esta página')).toBeInTheDocument();
  });

  it('si al releer ya no administra GesThorHotel, lo del hotel deja de verse', async () => {
    let leidas = 0;
    renderizarApp(
      RUTA_FICHA,
      conClientes({
        [VER]: () =>
          (leidas += 1) > 1 ? error(403, 'consola.solo_operador') : exito(ficha([modulo()])),
        [RETIRAR]: () => error(403, 'consola.solo_operador'),
      }),
    );
    await pedirRetiro('Se dio por error');
    await waitFor(() => {
      expect(screen.queryByText(/800\.197\.268/)).not.toBeInTheDocument();
    });
    expect(screen.getByRole('alert')).toHaveTextContent('ya no administra GesThorHotel');
  });

  it('con demasiados intentos, conserva el motivo para volver a mandarlo', async () => {
    const no = () => error(429, 'solicitud.limite_cuenta', 'Espera un momento');
    renderizarApp(
      RUTA_FICHA,
      conClientes({ [VER]: () => exito(ficha([modulo()])), [RETIRAR]: no }),
    );
    const dialogo = await pedirRetiro('Se dio por error');
    expect(await within(dialogo).findByText('Espera un momento.')).toBeInTheDocument();
    expect(within(dialogo).getByLabelText(/^¿Por qué/)).toHaveValue('Se dio por error');
    expect(within(dialogo).getByRole('button', { name: 'Retirar' })).toBeEnabled();
  });

  it('si cambió entretanto, no insiste: trae la ficha como está ahora', async () => {
    const no = () => error(409, 'derecho.cambio_entretanto', 'Ese módulo cambió mientras lo veías');
    const { de } = renderizarApp(
      RUTA_FICHA,
      conClientes({ [VER]: () => exito(ficha([modulo()])), [RETIRAR]: no }),
    );
    const dialogo = await pedirRetiro('Se dio por error');
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('cambió mientras');
    expect(within(dialogo).queryByRole('button', { name: 'Retirar' })).not.toBeInTheDocument();
    expect(de(VER)).toHaveLength(2);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Volver' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('sin respuesta, reintenta lo mismo; y al volver mira si quedó', async () => {
    const { de } = renderizarApp(
      RUTA_FICHA,
      conClientes({
        [VER]: () => exito(ficha([modulo()])),
        [RETIRAR]: () => fallo({ tipo: 'tiempo-agotado', tiempoLimiteMs: 1 }),
      }),
    );
    const dialogo = await pedirRetiro('Se dio por error');
    const otraVez = await within(dialogo).findByRole('button', { name: 'Reintentar' });
    expect(within(dialogo).getByText('No sabemos si quedó retirado')).toBeInTheDocument();
    expect(within(dialogo).getByLabelText(/^¿Por qué/)).toBeDisabled();
    await usuario.click(otraVez);
    await waitFor(() => {
      expect(de(RETIRAR)).toHaveLength(2);
    });
    expect(de(RETIRAR)[1]?.cuerpo).toEqual(de(RETIRAR)[0]?.cuerpo);
    expect(de(VER)).toHaveLength(1);
    await usuario.click(await within(dialogo).findByRole('button', { name: 'Volver' }));
    await waitFor(() => {
      expect(de(VER)).toHaveLength(2);
    });
  });
});
