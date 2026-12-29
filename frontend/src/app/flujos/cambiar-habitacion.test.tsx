import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { ACTUAL, CAMBIARLA, conCambio, DEJADA, PARA_CAMBIAR, RUTA_CAMBIO } from './datos-cambio';
import { idDe, paraHoy, porLimpiar } from './datos-recibir';
import { FAMILIAR } from './datos-reservas';

afterEach(cleanup);

const boton = (name: string | RegExp) => screen.findByRole('button', { name });
const radio = (name: string | RegExp) => screen.findByRole('radio', { name });

async function abrir(manejadores: Manejadores = conCambio()) {
  const app = renderizarApp(RUTA_CAMBIO, manejadores);
  await screen.findByRole('heading', { level: 1, name: 'Cambiar de habitación' });
  return app;
}
async function pasarlo(manejadores?: Manejadores, motivo = 'Lo pidió el huésped') {
  const app = await abrir(manejadores);
  await userEvent.click(await radio(/^204/));
  await userEvent.click(await radio(motivo));
  await userEvent.click(await boton('Pasar a la 204'));
  return app;
}

describe('cambiar de habitación con el huésped adentro (#103)', () => {
  it('dice quién es y dónde está, y lo pasa con el motivo', async () => {
    const { de } = await pasarlo();
    expect(await screen.findByText('Luz Marina Pérez ya está en la 204')).toBeVisible();
    expect(
      screen.getByText('Entrégale la llave nueva y recibe la de la 203, que quedó por limpiar.'),
    ).toBeVisible();
    expect(de(CAMBIARLA)).toEqual([
      expect.objectContaining({
        cuerpo: { habitacionId: idDe('204'), versionVista: 3, motivo: 'lo-pidio' },
      }),
    ]);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ir a Limpieza' })).toBeNull();
  });

  it('ofrece primero las de su tipo y nada viene elegido', async () => {
    await abrir();
    expect(await screen.findByText(/Está en la 203 hasta el/)).toBeVisible();
    const radios = await screen.findAllByRole('radio');
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    const nombres = screen.getAllByText(/^(Doble|Familiar)$/).map((n) => n.textContent);
    expect(nombres.indexOf('Doble')).toBeLessThan(nombres.indexOf('Familiar'));
    expect(screen.queryByRole('radio', { name: /^205/ })).toBeNull();
    await userEvent.click(await boton('Ver 1 que no está lista'));
    expect(await radio(/^205/)).toBeVisible();
  });

  it('sin elegir dice qué falta y lleva a lo primero', async () => {
    const { de } = await abrir();
    await userEvent.click(await boton('Cambiar de habitación'));
    expect(await screen.findByText('Hay 2 datos por corregir')).toBeVisible();
    expect(screen.getAllByText('Elige la habitación.')).toHaveLength(2);
    expect(screen.getAllByText('Elige por qué cambia.')).toHaveLength(2);
    expect(de(CAMBIARLA)).toEqual([]);
  });

  it('si algo no servía, propone dejarla fuera de servicio a quien puede', async () => {
    const extra = conCambio({}, {}, 'estados.gestionar');
    await pasarlo(extra, 'Algo no servía');
    expect(await screen.findByText(/déjala fuera de servicio/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir a Limpieza' })).toHaveAttribute(
      'href',
      '/limpieza',
    );
  });

  it('la que falta limpiar no se confirma hasta que quede lista', async () => {
    const { de } = await abrir(conCambio({ libres: [porLimpiar('205')] }));
    expect(await screen.findByText('Ninguna está lista todavía')).toBeVisible();
    await userEvent.click(await radio(/^205/));
    await userEvent.click(await radio('Lo pidió el huésped'));
    await userEvent.click(await boton('Pasar a la 205'));
    expect(await screen.findByText(/La 205 aún no está lista\. Espera/)).toBeVisible();
    expect(de(CAMBIARLA)).toEqual([]);
  });

  it('sin otra libre lo dice y no deja confirmar', async () => {
    await abrir(conCambio({ libres: [] }));
    expect(await screen.findByText('No hay otra habitación libre')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver el calendario' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Cambiar de habitación' })).toBeNull();
  });
});

describe('cuando no se puede (#103)', () => {
  it.each([
    ['reserva.sale_hoy', 'Se va hoy', 'Ver el calendario'],
    ['reserva.sin_llegada', 'Todavía no tiene check-in', 'Hacer check\u2011in'],
    ['reserva.ya_salio', 'Este huésped ya salió', 'Ver la cuenta'],
    ['reserva.ya_termino', 'Esta reserva ya terminó', null],
  ])('%s: lo dice en lugar del formulario', async (codigo, titulo, enlace) => {
    await abrir(conCambio({}, { [PARA_CAMBIAR]: () => error(409, codigo) }, 'folios.gestionar'));
    expect(await screen.findByText(titulo)).toBeVisible();
    expect(screen.queryByRole('radio')).toBeNull();
    if (enlace) expect(screen.getByRole('link', { name: enlace })).toBeVisible();
  });

  it('si la tomaron se quita, el motivo sigue y se elige otra', async () => {
    let libres = [paraHoy('204'), paraHoy('301', { tipoId: FAMILIAR })];
    const de = conCambio();
    await pasarlo({
      ...de,
      [PARA_CAMBIAR]: () => exito({ ...ACTUAL, libres }),
      [CAMBIARLA]: () => {
        libres = libres.slice(1);
        return error(409, 'reserva.habitacion_ocupada');
      },
    });
    expect(await screen.findByText('La 204 ya no está libre')).toBeVisible();
    expect(screen.getAllByText('La 204 ya no está libre')).toHaveLength(1);
    expect(screen.queryByRole('radio', { name: /^204/ })).toBeNull();
    expect(await radio('Lo pidió el huésped')).toBeChecked();
    await userEvent.click(await radio(/^301/));
    expect(screen.queryByText('La 204 ya no está libre')).toBeNull();
  });

  it('si no cargó, se reintenta', async () => {
    let falla = true;
    const base = conCambio();
    await abrir({
      ...base,
      [PARA_CAMBIAR]: () => (falla ? error(500) : exito(ACTUAL)),
    });
    expect(await screen.findByText('No pudimos consultar las habitaciones')).toBeVisible();
    falla = false;
    await userEvent.click(await boton('Reintentar'));
    expect(await radio(/^204/)).toBeVisible();
  });
});

describe('no se sabe si quedó (#103)', () => {
  const seCorta = (quedo = false): Manejadores => {
    const base = conCambio();
    let veces = 0;
    return {
      ...base,
      [CAMBIARLA]: (...pedido) => {
        veces += 1;
        const r = veces === 1 && !quedo ? null : base[CAMBIARLA]?.(...pedido);
        return veces === 1 || !r ? error(500) : r;
      },
    };
  };

  it('quita el formulario, pide no entregar la llave y repite el mismo pedido', async () => {
    const { de } = await pasarlo(seCorta());
    expect(await screen.findByText('No sabemos si quedó el cambio')).toBeVisible();
    expect(screen.getByText(/No entregues la llave de la 204 todavía/)).toBeVisible();
    expect(screen.queryByText(/Está en la 203/)).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    await userEvent.click(await boton('Reintentar'));
    expect(await screen.findByText('Luz Marina Pérez ya está en la 204')).toBeVisible();
    const [primero, segundo] = de(CAMBIARLA);
    expect(segundo?.cuerpo).toEqual(primero?.cuerpo);
  });

  it('reintenta solo al volver el internet', async () => {
    await pasarlo(seCorta());
    await screen.findByText('No sabemos si quedó el cambio');
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText('Luz Marina Pérez ya está en la 204')).toBeVisible();
  });

  it('si al releer ya aparece en la nueva, quedó', async () => {
    const { de } = await pasarlo(seCorta(true));
    await screen.findByText('No sabemos si quedó el cambio');
    act(() => {
      window.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByText('Luz Marina Pérez ya está en la 204')).toBeVisible();
    await waitFor(() => {
      expect(de(PARA_CAMBIAR).length).toBeGreaterThan(1);
    });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(de(CAMBIARLA)).toHaveLength(1);
  });
});

it('mientras no hay respuesta, salir pregunta', async () => {
  const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const { enrutador } = await pasarlo(
    conCambio({}, { [CAMBIARLA]: () => new Promise<never>(() => undefined) }),
  );
  void enrutador.navigate({ to: '/calendario' });
  await waitFor(() => {
    expect(pregunta).toHaveBeenCalledTimes(1);
  });
  expect(enrutador.state.location.pathname).toBe(RUTA_CAMBIO);
  pregunta.mockRestore();
});

it('al recargar después del cambio no dice que esa no se podía', async () => {
  const { habitacionId } = ACTUAL.habitacion;
  renderizarApp(RUTA_CAMBIO, conCambio(), { pasarA: habitacionId });
  await radio(/^204/);
  expect(screen.queryByText('No puede pasar a la que señalaste')).toBeNull();
  cleanup();
  renderizarApp(RUTA_CAMBIO, conCambio(), { pasarA: idDe('999') });
  expect(await screen.findByText('No puede pasar a la que señalaste')).toBeVisible();
});

it('la que dejó no aparece entre las que puede elegir', async () => {
  await abrir();
  await radio(/^204/);
  const grupo = screen.getByRole('group', { name: /¿A cuál pasa\?/ });
  expect(within(grupo).queryByRole('radio', { name: new RegExp(`^${DEJADA}`) })).toBeNull();
});
