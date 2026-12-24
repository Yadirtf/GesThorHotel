import axe from 'axe-core';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, sumarDias } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import {
  conReservas,
  cotiza,
  COTIZAR,
  DOBLE,
  FAMILIAR,
  familiar,
  HOY,
  reserva,
  reservaDe,
  RESERVAR,
  tipoDe,
  ULTIMAS,
} from './datos-reservas';

const [DESAYUNO, ECONOMICO] = [
  '50000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000002',
];
const desayuno = {
  planId: DESAYUNO,
  nombre: 'Con desayuno',
  suplemento: '20000.00',
  descuento: null,
  noReembolsable: false,
  convenio: false,
};
const economico = {
  planId: ECONOMICO,
  nombre: 'Económico',
  suplemento: null,
  descuento: 10,
  noReembolsable: true,
  convenio: false,
};
const totales = (conDesayuno: string, conDescuento: string) => ({
  planes: [
    { planId: DESAYUNO, total: conDesayuno },
    { planId: ECONOMICO, total: conDescuento },
  ],
});
const DOS = [
  tipoDe(totales('220000.00', '162000.00')),
  familiar(totales('360000.00', '288000.00')),
];
const conPlanes = (planes: readonly object[] = [desayuno, economico], tipos = DOS) => ({
  ...conReservas(),
  [COTIZAR]: cotiza(tipos, [], null, planes),
});
const grupo = (name: string) => screen.findByRole('group', { name });
const planes = () => grupo('Planes disponibles');
const elegir = async (name: RegExp) => {
  await userEvent.click(await screen.findByRole('radio', { name }));
};
const crear = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Seguir sin sus datos' }));
  await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
};

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

describe('Reservar con un plan (#79)', () => {
  it('sin planes, la pantalla no los menciona', async () => {
    renderizarApp('/reservas/nueva', conReservas());
    await screen.findAllByRole('radio');
    expect(screen.queryByText('¿Con qué plan?')).not.toBeInTheDocument();
  });

  it('compara el total de cada plan, lo aplica a todas las habitaciones y reserva con él', async () => {
    const { de } = renderizarApp('/reservas/nueva', {
      ...conPlanes(),
      [RESERVAR]: reserva({ plan: { nombre: 'Con desayuno', noReembolsable: false } }),
    });
    const suyos = within(await planes());
    expect(suyos.getByRole('radio', { name: /Tarifa normal/ })).toBeChecked();
    expect(suyos.queryByText(/\$/)).not.toBeInTheDocument();
    await elegir(/Doble/);
    expect(
      suyos.getByRole('radio', { name: /Con desayuno\s*\$\s220\.000\s*\$\s[\d.]+ más/ }),
    ).toBeInTheDocument();
    await elegir(/Con desayuno/);
    const habitaciones = within(await grupo('Habitaciones disponibles'));
    expect(
      habitaciones.getByRole('radio', { name: /Familiar.*\$\s360\.000.*Normal: \$\s320\.000/ }),
    ).toHaveAttribute('value', FAMILIAR);
    expect(screen.getByText(/Plan: Con desayuno\. Con impuestos/)).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await crear();
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    expect(screen.getByText('Plan: Con desayuno')).toBeInTheDocument();
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({
      tipoId: DOBLE,
      planId: DESAYUNO,
      totalVisto: '220000.00',
    });
  });

  it('no reembolsable: lo dice, y solo habla de arrepentirse si llega 5 días después o más', async () => {
    renderizarApp('/reservas/nueva', conPlanes());
    await elegir(/Económico/);
    expect(await screen.findByText(/^Esta tarifa no es reembolsable/)).toBeInTheDocument();
    expect(screen.queryByText('Puedes cancelar sin costo.')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Si te arrepientes/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Entrada'), { target: { value: sumarDias(HOY, 5) } });
    fireEvent.change(screen.getByLabelText('Salida'), { target: { value: sumarDias(HOY, 6) } });
    expect(await screen.findByText(/^Si te arrepientes/)).toBeInTheDocument();
  });

  it('si lo archivan mientras hablan, no pasa solo a la tarifa normal', async () => {
    let activos = [desayuno, economico];
    const { de } = renderizarApp('/reservas/nueva', {
      ...conPlanes(),
      [COTIZAR]: (c, p, consulta) =>
        cotiza(
          activos.length === 2 ? DOS : [tipoDe({ planes: [{ planId: ECONOMICO, total: '1.00' }] })],
          [],
          null,
          activos,
        )(c, p, consulta),
    });
    await elegir(/Doble/);
    await elegir(/Con desayuno/);
    activos = [economico];
    await userEvent.click(screen.getByRole('button', { name: 'Quitar: Personas' }));
    expect(
      await screen.findByText('Ya no puedes ofrecer el plan Con desayuno'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ya no se ofrece Con desayuno: elige otro plan')).toBeInTheDocument();
    await crear();
    expect(screen.getByText('Elige un plan o la tarifa normal.')).toBeInTheDocument();
    expect(de(RESERVAR)).toHaveLength(0);
    expect(screen.queryByText(/^Esta tarifa no es reembolsable/)).not.toBeInTheDocument();
    await elegir(/Tarifa normal/);
    expect(screen.queryByText(/^Ya no puedes ofrecer el plan/)).not.toBeInTheDocument();
  });

  it('si la API lo rechaza por el plan, dice por qué y deja retomarla', async () => {
    renderizarApp('/reservas/nueva', {
      ...conPlanes(),
      [RESERVAR]: () => error(409, 'reserva.plan_no_disponible'),
    });
    await elegir(/Doble/);
    await elegir(/Económico/);
    await crear();
    expect(
      await screen.findByText('No quedó la reserva. El plan ya no se ofrece'),
    ).toBeInTheDocument();
    expect(screen.getByText('Plan: Económico · No reembolsable')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retomar' }));
    expect(await screen.findByText('El plan ya no se ofrece')).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /Económico/ })).toBeChecked();
  });

  it('la lista dice con qué plan se reservó', async () => {
    renderizarApp('/reservas', {
      ...conReservas(),
      [ULTIMAS]: () =>
        exito({
          reservas: [reservaDe({ plan: { nombre: 'Económico', noReembolsable: true } })],
          siguiente: null,
        }),
    });
    expect(await screen.findByText('Plan: Económico · No reembolsable')).toBeInTheDocument();
  });
});
