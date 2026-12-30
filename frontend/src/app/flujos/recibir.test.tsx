import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, PERFIL, renderizarApp } from './app-falsa';
import { LUZ } from './datos-huespedes';
import {
  conRecibir,
  idDe,
  paraHoy,
  porLimpiar,
  PARA_HOY,
  RECIBIR,
  RECIBIR_YA,
} from './datos-recibir';
import { cotiza, COTIZAR, DOBLE, HOY, MANANA, RESERVAR, tipoDe } from './datos-reservas';

const boton = (name: string | RegExp) => screen.findByRole('button', { name });
const habitacion = (numero: string) =>
  screen.findByRole('radio', { name: new RegExp(`^${numero}`) });

// El contraste necesita un navegador: se revisa con capturas.
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

// Fuera de la madrugada, cuando «hoy» ya es la noche que se cobra. Lo de antes de las cinco va en recibir-dudas.
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${HOY}T15:00:00-05:00`) }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('recibir sin reserva (#103)', () => {
  it('tres toques: la habitación, sin sus datos y el check-in; se vende y se entrega de una vez', async () => {
    const { de, enrutador } = renderizarApp(
      RECIBIR,
      conRecibir(
        [],
        { [PARA_HOY]: () => exito({ habitaciones: [paraHoy('203'), paraHoy('204')] }) },
        'folios.gestionar',
      ),
    );
    await userEvent.click(await habitacion('203'));
    await userEvent.click(await boton('Seguir sin sus datos'));
    await userEvent.click(await boton('Hacer check‑in en la 203'));
    expect(await screen.findByText(/ya está en la/)).toBeVisible();
    expect(screen.getByText(/^Reserva 1043 · Total/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Registrar pago/ })).toBeVisible();
    const enviados = de(RECIBIR_YA);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.cuerpo).toMatchObject({
      ...{ habitacionId: idDe('203'), tipoId: DOBLE, entrada: HOY, salida: MANANA },
      ...{ personas: 2, huespedId: null, planId: null, companiaId: null, totalVisto: '180000.00' },
    });
    expect(de(RESERVAR)).toHaveLength(0);
    expect(enrutador.state.location.pathname).toMatch(/\/check-in$/);
  });

  it('con el huésped que se buscó, y sin fallas de accesibilidad', async () => {
    const { de } = renderizarApp(RECIBIR, conRecibir());
    await userEvent.click(await habitacion('203'));
    await userEvent.type(screen.getByLabelText('Documento o celular'), '1098765432{Enter}');
    expect(await screen.findByText('Luz Marina Pérez')).toBeVisible();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await userEvent.click(await boton('Hacer check‑in en la 203'));
    await waitFor(() => {
      expect(de(RECIBIR_YA)[0]?.cuerpo).toMatchObject({ huespedId: LUZ });
    });
  });

  it('sin elegir nada dice lo que falta y no manda nada', async () => {
    const { de } = renderizarApp(RECIBIR, conRecibir());
    await habitacion('203');
    await userEvent.click(await boton('Hacer check‑in'));
    expect(await screen.findAllByText('Elige la habitación.')).not.toHaveLength(0);
    expect(screen.getAllByText('Busca al huésped o sigue sin sus datos.')).not.toHaveLength(0);
    expect(de(RECIBIR_YA)).toHaveLength(0);
  });

  it('la que falta limpiar está a un toque, y se marca limpia ahí mismo', async () => {
    const { de } = renderizarApp(RECIBIR, conRecibir(undefined, {}, 'estados.limpiar'));
    await habitacion('203');
    expect(screen.queryByRole('radio', { name: /^205/ })).toBeNull();
    await userEvent.click(await boton('Ver 1 que no está lista'));
    await userEvent.click(await habitacion('205'));
    await userEvent.click(await boton('Seguir sin sus datos'));
    await userEvent.click(await boton('Hacer check‑in en la 205'));
    expect(await screen.findByText(/La 205 aún no está lista/)).toBeVisible();
    expect(de(RECIBIR_YA)).toHaveLength(0);
    await userEvent.click(await boton(/Ya está limpia/));
    expect(await screen.findByText('La 205 ya está lista.')).toBeVisible();
    await userEvent.click(await boton('Hacer check‑in en la 205'));
    await waitFor(() => {
      expect(de(RECIBIR_YA)).toHaveLength(1);
    });
  });

  it('si ninguna está lista las muestra todas; sin permiso de limpieza dice a quién pedirlo', async () => {
    renderizarApp(RECIBIR, conRecibir([porLimpiar('205')]));
    expect(await screen.findByText('Ninguna está lista todavía')).toBeVisible();
    await userEvent.click(await habitacion('205'));
    expect(await screen.findByText('Pídele a limpieza que la marque.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Ya está limpia/ })).toBeNull();
  });

  it('si el anterior no hizo check-out lo avisa, sin ofrecer marcarla limpia', async () => {
    renderizarApp(
      RECIBIR,
      conRecibir([paraHoy('203'), porLimpiar('206', { porSalir: true })], {}, 'estados.limpiar'),
    );
    await habitacion('203');
    await userEvent.click(await boton('Ver 1 que no está lista'));
    await userEvent.click(await habitacion('206'));
    expect(await screen.findByText('Falta el check-out del huésped anterior')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Ya está limpia/ })).toBeNull();
  });

  it('más noches cambian la salida y el precio que se pide', async () => {
    const { de } = renderizarApp(RECIBIR, conRecibir());
    await habitacion('203');
    await userEvent.click(await boton(/Agregar.*noche|noche.*más|Más noches|Sumar.*noche/i));
    await waitFor(() => {
      expect(de(COTIZAR).at(-1)?.consulta).not.toMatchObject({ salida: MANANA });
    });
  });

  it('con PIN se recibe, y la empresa no aparece', async () => {
    renderizarApp(
      RECIBIR,
      conRecibir(undefined, {
        ...CON_SESION,
        'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
      }),
    );
    await habitacion('203');
    expect(screen.queryByText(/empresa/i)).toBeNull();
  });
});

describe('cuando no queda ninguna (#103)', () => {
  it('con una sola noche lleva a Llegadas, donde se libera la de quien no vino', async () => {
    renderizarApp(RECIBIR, conRecibir([], { [COTIZAR]: cotiza([tipoDe({ libres: 0 })]) }));
    expect(await screen.findByText('No queda ninguna libre esta noche')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver Llegadas' })).toBeVisible();
  });

  it('la estancia mínima se cumple con un toque', async () => {
    const { de } = renderizarApp(RECIBIR, conRecibir([], { [COTIZAR]: cotiza([tipoDe()], [], 3) }));
    await userEvent.click(await boton('Ver 3 noches'));
    await waitFor(() => {
      expect(de(COTIZAR).length).toBeGreaterThan(1);
    });
  });
});

describe('lo que quedó del huésped anterior (#103)', () => {
  it('avisa si había noches o habitación puestas, y empezar de nuevo las quita', async () => {
    const { enrutador } = renderizarApp(RECIBIR, conRecibir());
    await userEvent.click(await habitacion('203'));
    await act(() => enrutador.navigate({ to: '/reservas' }));
    await act(() => enrutador.navigate({ to: '/reservas/recibir' }));
    expect(await screen.findByText('Seguimos donde ibas')).toBeVisible();
    await userEvent.click(await boton('Empezar de nuevo'));
    expect(await habitacion('203')).not.toBeChecked();
  });
});
