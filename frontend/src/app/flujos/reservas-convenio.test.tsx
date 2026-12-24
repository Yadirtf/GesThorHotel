import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { ANDINOS, OPCIONES, VIAJES } from './datos-huespedes';
import { conReservas, cotiza, COTIZAR, RESERVAR, tipoDe } from './datos-reservas';

const ajustes = { suplemento: null, descuento: 10, noReembolsable: false };
const PUBLICO = { ...ajustes, planId: 'publico', nombre: 'Semana', convenio: false };
const CORPORATIVO = { ...ajustes, planId: 'corporativo', nombre: 'Corporativo', convenio: true };
const total = (planId: string, valor: string) => ({ planId, total: valor });
/** Solo Transportes Andinos tiene convenio, y la API lo ofrece solo si se dice que vienen por ella. */
const api = (otros: Manejadores = {}): Manejadores => ({
  ...conReservas('companias.ver'),
  [OPCIONES]: () => exito({ companias: [ANDINOS, VIAJES], hayMas: false }),
  [COTIZAR]: (cuerpo, parametros, consulta) => {
    const suyo = consulta?.['companiaId'] === ANDINOS.companiaId;
    const planes = [
      total('publico', '162000.00'),
      ...(suyo ? [total('corporativo', '150000.00')] : []),
    ];
    const ofrecidos = suyo ? [PUBLICO, CORPORATIVO] : [PUBLICO];
    return cotiza([tipoDe({ planes })], [], null, ofrecidos)(cuerpo, parametros, consulta);
  },
  ...otros,
});
const tocar = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));
const opcion = (name: RegExp) => screen.findByRole('radio', { name });
const venirPor = async (nombre: string) => {
  await tocar(/^Viene por una empresa$|^Cambiar/);
  await tocar(`Elegir ${nombre}`);
};
const planDe = (de: (que: string) => readonly { cuerpo: unknown }[]) =>
  (de(RESERVAR)[0]?.cuerpo as { planId: string | null } | undefined)?.planId;

describe('Reservar con la tarifa de convenio (#92)', () => {
  it('queda puesta al decir por cuál empresa viene, con su total', async () => {
    const { de } = renderizarApp('/reservas/nueva', api());
    expect(await opcion(/^Tarifa normal/)).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Corporativo/ })).not.toBeInTheDocument();
    await venirPor('Transportes Andinos');
    expect(await opcion(/^Corporativo.*Tarifa de convenio de esa empresa/)).toBeChecked();
    expect(await screen.findByText(/^Plan: Corporativo\./)).toBeInTheDocument();
    await tocar('Seguir sin sus datos');
    await tocar('Crear reserva');
    await screen.findByText('Quedó la reserva 1042');
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({
      planId: 'corporativo',
      companiaId: ANDINOS.companiaId,
      totalVisto: '150000.00',
    });
  });

  it('al quitar la empresa, o cambiarla por una sin convenio, vuelve la tarifa normal', async () => {
    renderizarApp('/reservas/nueva', api());
    await venirPor('Transportes Andinos');
    expect(await opcion(/^Corporativo/)).toBeChecked();
    await venirPor(VIAJES.razonSocial);
    await waitFor(async () => {
      expect(await opcion(/^Tarifa normal/)).toBeChecked();
    });
    await venirPor('Transportes Andinos');
    // También si se eligió a mano.
    await userEvent.click(await opcion(/^Corporativo/));
    await tocar('Quitar Transportes Andinos');
    expect(await opcion(/^Tarifa normal/)).toBeChecked();
    expect(screen.queryByText(/^Ya no puedes ofrecer/)).not.toBeInTheDocument();
  });

  it('haber preferido la tarifa normal con una empresa no vale para la siguiente', async () => {
    renderizarApp('/reservas/nueva', api());
    await venirPor('Transportes Andinos');
    await userEvent.click(await opcion(/^Corporativo/));
    await userEvent.click(await opcion(/^Tarifa normal/));
    await venirPor(VIAJES.razonSocial);
    await waitFor(() => {
      expect(screen.queryByRole('radio', { name: /^Corporativo/ })).not.toBeInTheDocument();
    });
    await venirPor('Transportes Andinos');
    expect(await opcion(/^Corporativo/)).toBeChecked();
  });

  it('no cambia el plan que ya se eligió', async () => {
    const { de } = renderizarApp('/reservas/nueva', api());
    await userEvent.click(await opcion(/^Semana/));
    await venirPor('Transportes Andinos');
    expect(await opcion(/^Corporativo/)).not.toBeChecked();
    expect(await opcion(/^Semana/)).toBeChecked();
    expect(
      screen.getByText('Esta empresa tiene tarifa de convenio: Corporativo'),
    ).toBeInTheDocument();
    await tocar('Seguir sin sus datos');
    await tocar('Crear reserva');
    await screen.findByText('Quedó la reserva 1042');
    expect(planDe(de)).toBe('publico');
  });

  it('si archivaron el convenio, al retomar lo dice en vez de cobrar otra cosa', async () => {
    let archivado = false;
    const base = api();
    renderizarApp('/reservas/nueva', {
      ...base,
      [COTIZAR]: (cuerpo, parametros, consulta) =>
        archivado
          ? cotiza([tipoDe({ planes: [total('publico', '162000.00')] })], [], null, [PUBLICO])(
              cuerpo,
              parametros,
              consulta,
            )
          : (base[COTIZAR]?.(cuerpo, parametros, consulta) ?? error(500)),
      [RESERVAR]: () => {
        archivado = true;
        return error(409, 'reserva.plan_no_disponible');
      },
    });
    await venirPor('Transportes Andinos');
    await opcion(/^Corporativo/);
    await tocar('Seguir sin sus datos');
    await tocar('Crear reserva');
    await tocar('Retomar');
    expect(await screen.findByText('Ya no puedes ofrecer el plan Corporativo')).toBeInTheDocument();
  });
});
