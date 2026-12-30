import { exito } from '@gesthor/dominio';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { renderizarApp } from './app-falsa';
import { RUTA_FICHA, VER } from './datos-clientes';
import { MIA, miCaja } from './datos-caja';
import { SEDE_B } from './datos-equipo';
import { ACCESO, accesoSoporte, conSoporte, llenar } from './datos-soporte';

afterEach(cleanup);
const VIAJA = { bubbles: true, cancelable: true };
const principal = () => within(screen.getByRole('main'));

describe('mirar un hotel sin poder cambiarlo (#118)', () => {
  it('lee con el acceso de soporte y lo que se intenta guardar no sale', async () => {
    const { enrutador, llamadas } = renderizarApp(
      RUTA_FICHA,
      conSoporte({ [MIA]: () => exito(miCaja(null)) }),
    );
    await llenar();
    await screen.findByText('¿Qué te contó el hotel?');
    const antes = llamadas.length;
    await act(() => enrutador.navigate({ to: '/caja' }));
    await userEvent.type(await screen.findByLabelText('¿Con cuánto efectivo empiezas?'), '1000');
    await userEvent.click(principal().getByRole('button', { name: 'Abrir mi caja' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Aquí solo puedes mirar' });
    expect(dialogo).toHaveTextContent('No se guardó nada');
    const durante = llamadas.slice(antes);
    expect(durante.length).toBeGreaterThan(0);
    expect(durante.every((l) => l.deVisita && l.clave.startsWith('GET '))).toBe(true);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('un enlace no se abre en otra pestaña: allá sería el hotel propio', async () => {
    renderizarApp(RUTA_FICHA, conSoporte());
    await llenar();
    const enlace = await screen.findByRole('link', { name: /La caja no cuadra/ });
    expect(fireEvent.click(enlace, { ctrlKey: true })).toBe(false);
    expect(fireEvent(enlace, new MouseEvent('auxclick', { button: 1, ...VIAJA }))).toBe(false);
  });

  it('lo que cambia algo o muestra huéspedes no se abre, y «Volver» regresa', async () => {
    const { enrutador } = renderizarApp(RUTA_FICHA, conSoporte());
    await llenar();
    await screen.findByText('¿Qué te contó el hotel?');
    await act(() => enrutador.navigate({ to: '/huespedes' }));
    expect(
      await screen.findByRole('heading', { name: 'Esta pantalla no se abre dando soporte' }),
    ).toBeInTheDocument();
    await userEvent.click(principal().getByRole('button', { name: 'Volver' }));
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/');
    });
  });

  it('la consola no se mezcla: con «Atrás» o su dirección se queda en el hotel', async () => {
    const { enrutador, de } = renderizarApp(RUTA_FICHA, conSoporte());
    await llenar();
    await screen.findByText('¿Qué te contó el hotel?');
    const vistas = de(VER).length;
    await act(() => enrutador.navigate({ href: RUTA_FICHA }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hotel Sol SAS' }),
    ).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe('/');
    expect(de(VER)).toHaveLength(vistas);
  });

  it('con varias sedes pregunta cuál, y no la guarda en el equipo', async () => {
    const { enrutador, llamadas } = renderizarApp(
      RUTA_FICHA,
      conSoporte({ [ACCESO]: () => exito(accesoSoporte(2)) }),
    );
    await llenar();
    expect(
      await screen.findByRole('heading', { name: '¿Qué sede quieres mirar?' }),
    ).toBeInTheDocument();
    await userEvent.click(principal().getByRole('button', { name: /Playa/ }));
    expect(await screen.findByText('¿Qué te contó el hotel?')).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe('/');
    expect(llamadas.at(-1)?.sede).toBe(SEDE_B);
    expect(JSON.stringify(globalThis.localStorage)).not.toContain(SEDE_B);
  });

  it('si el hotel se quedó sin sedes, solo queda volver', async () => {
    renderizarApp(RUTA_FICHA, conSoporte({ [ACCESO]: () => exito(accesoSoporte(0)) }));
    await llenar();
    expect(
      await screen.findByRole('heading', { name: 'Este hotel no tiene sedes activas' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver a la consola' }));
    expect(await screen.findByText('Saliste de Hotel Sol SAS')).toBeInTheDocument();
  });
});
