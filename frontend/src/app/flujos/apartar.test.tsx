import axe from 'axe-core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { APARTAR, conApartadas, conGrupos, G, segunPersonas } from './datos-grupos';
import { dia } from './datos-calendario';
import { LUZ } from './datos-huespedes';
import { cotiza, COTIZAR, DOBLE, FAMILIAR, HOY, tipoDe } from './datos-reservas';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const NUEVO = '/reservas/grupos/apartar';

const tocar = async (nombre: string | RegExp, veces = 1) => {
  for (let i = 0; i < veces; i++) {
    await userEvent.click(await screen.findByRole('button', { name: nombre }));
  }
};
const escribir = async (etiqueta: string, valor: string) => {
  const campo = await screen.findByLabelText(etiqueta);
  await userEvent.clear(campo);
  await userEvent.type(campo, valor);
};
const apartar = () => tocar('Apartar');

describe('Apartar habitaciones para un grupo (#93)', () => {
  it('propone una semana antes de que lleguen, y aparta sin hablar de precio', async () => {
    const { de, enrutador } = renderizarApp(NUEVO, conApartadas());
    await escribir('Entrada', dia(20));
    expect(await screen.findByLabelText('Apartadas hasta')).toHaveValue(dia(13));
    await tocar('Agregar: Habitaciones, Doble', 2);
    await tocar('Agregar: Habitaciones, Familiar');
    expect(screen.getByText('3 habitaciones')).toBeInTheDocument();
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Documento o celular'), '1098764321{Enter}');
    await screen.findByText('Luz Marina Pérez');
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await apartar();
    expect(
      await screen.findByText(/^Quedaron 3 habitaciones apartadas hasta el/),
    ).toBeInTheDocument();
    const [envio] = de(APARTAR);
    expect(envio?.cuerpo).toMatchObject({
      ...{ responsableId: LUZ, entrada: dia(20), salida: dia(21), hasta: dia(13) },
      habitaciones: [
        { tipoId: DOBLE, cuantas: 2 },
        { tipoId: FAMILIAR, cuantas: 1 },
      ],
    });
    const { grupoId } = envio?.cuerpo as { grupoId: string };
    expect(enrutador.state.location.pathname).toBe(`/reservas/grupos/${grupoId}`);
    expect(screen.queryByRole('list', { name: 'Reservas del grupo' })).not.toBeInTheDocument();
  });

  it('la fecha que se escribe no puede pasar del día en que llegan', async () => {
    const { de } = renderizarApp(NUEVO, conApartadas());
    await escribir('Entrada', dia(3));
    await tocar('Agregar: Habitaciones, Doble');
    await escribir('Apartadas hasta', dia(4));
    await userEvent.tab();
    expect(screen.getByText(/no después/)).toBeInTheDocument();
    await tocar('Seguir sin sus datos');
    await apartar();
    expect(
      await screen.findByText('Puede ser hasta el día en que llegan, no después.'),
    ).toBeInTheDocument();
    expect(de(APARTAR)).toHaveLength(0);
  });

  it('lo que ya se había elegido para reservar pasa a lo que se aparta', async () => {
    renderizarApp('/reservas/grupos/nuevo', conApartadas());
    await escribir('Entrada', dia(20));
    await tocar('Agregar: Habitaciones, Doble', 2);
    await tocar('Seguir sin sus datos');
    await userEvent.click(screen.getByRole('link', { name: 'Apartar habitaciones' }));
    expect(await screen.findByLabelText('Apartadas hasta')).toHaveValue(dia(13));
    expect(screen.getByLabelText('Entrada')).toHaveValue(dia(20));
    expect(await screen.findByText('2 habitaciones')).toBeInTheDocument();
    expect(screen.getByText('Sin datos de quien responde')).toBeInTheDocument();
  });

  it('sin nada elegido dice todo lo que falta', async () => {
    const { de } = renderizarApp(NUEVO, conApartadas());
    await screen.findByRole('button', { name: 'Agregar: Habitaciones, Doble' });
    await apartar();
    expect(screen.getAllByText('Elige al menos una habitación.')).toHaveLength(2);
    expect(
      screen.getAllByText('Busca a quien responde por el grupo o sigue sin sus datos.'),
    ).toHaveLength(2);
    expect(de(APARTAR)).toHaveLength(0);
  });

  it('si se vendieron entretanto, se ajustan con un toque', async () => {
    let quedan = 5;
    const { de } = renderizarApp(
      NUEVO,
      conApartadas({
        [COTIZAR]: (...pregunta) => segunPersonas(quedan)(...pregunta),
        [APARTAR]: () => {
          quedan = 1;
          return error(409, 'grupo.sin_cupo');
        },
      }),
    );
    await tocar('Agregar: Habitaciones, Doble', 3);
    await tocar('Seguir sin sus datos');
    await apartar();
    expect(await screen.findByText('Ya no alcanzan. No se apartó ninguna')).toBeInTheDocument();
    expect(await screen.findByText('Doble: queda 1 y elegiste 3')).toBeInTheDocument();
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Ajustar a lo que queda' })[0] as HTMLElement,
    );
    expect(await screen.findByText('1 habitación')).toBeInTheDocument();
    await apartar();
    await waitFor(() => {
      expect(de(APARTAR)).toHaveLength(2);
    });
  });

  it('sin respuesta solo deja repetir lo mismo', async () => {
    const bien = conApartadas();
    let intentos = 0;
    const { de } = renderizarApp(NUEVO, {
      ...bien,
      [APARTAR]: (...pedido) =>
        ++intentos < 2 ? fallo({ tipo: 'red' }) : (bien[APARTAR]?.(...pedido) ?? error(404)),
    });
    await tocar('Agregar: Habitaciones, Doble');
    await tocar('Seguir sin sus datos');
    await apartar();
    expect(await screen.findByText('No sabemos si quedó')).toBeInTheDocument();
    expect(screen.getByText(/No se apartarán dos veces/)).toBeInTheDocument();
    await tocar('Reintentar');
    expect(await screen.findByText('Quedó 1 habitación apartada hasta hoy')).toBeInTheDocument();
    expect(new Set(de(APARTAR).map((l) => JSON.stringify(l.cuerpo))).size).toBe(1);
  });

  it('para un grupo que ya existe trae sus fechas y no pide responsable', async () => {
    const { de } = renderizarApp(`/reservas/grupos/${G}`, conApartadas());
    await userEvent.click(await screen.findByRole('link', { name: 'Apartar habitaciones' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Apartar para el grupo de Luz Marina Pérez',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Documento o celular')).not.toBeInTheDocument();
    await tocar('Agregar: Habitaciones, Familiar');
    await apartar();
    const lista = await screen.findByRole('list', { name: 'Habitaciones apartadas' });
    expect(within(lista).getByText('1 Familiar')).toBeInTheDocument();
    expect(de(APARTAR)[0]?.cuerpo).toMatchObject({ grupoId: G, entrada: HOY });
    expect(de(APARTAR)[0]?.cuerpo).not.toHaveProperty('responsableId');
  });

  it('un tipo sin precio también se aparta, y lo avisa', async () => {
    renderizarApp(
      NUEVO,
      conGrupos({
        [COTIZAR]: cotiza([tipoDe({ problema: 'sin-precio', total: null })]),
      }),
    );
    expect(await screen.findAllByText(/Aún no tiene precio para esas noches/)).toHaveLength(1);
  });
});
