import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { REGISTRAR as REGISTRAR_EMPRESA } from './datos-companias';
import { ANDINOS, AUTORIZAR, FICHA, luz, OPCIONES, VIAJES } from './datos-huespedes';
import { conReservas, RESERVAR, reservaDe, ULTIMAS } from './datos-reservas';

/** Reservar para alguien que viene por una empresa (#92). */
const conEmpresas = (otros: Manejadores = {}, ...permisos: string[]): Manejadores => ({
  ...conReservas('companias.ver', ...permisos),
  [OPCIONES]: () => exito({ companias: [ANDINOS, VIAJES], hayMas: false }),
  [FICHA]: () => exito(luz),
  ...otros,
});
const GAS = {
  ...{ companiaId: 'c0000000-0000-4000-8000-000000000009', nit: '900373913-4' },
  ...{ razonSocial: 'Gas del Sur', correo: 'pagos@gas.co', telefono: null },
  ...{ credito: null, archivada: false, version: 1 },
};
const anterior = { ...luz, autorizacion: { ...luz.autorizacion, cubreCompania: false } };
const tocar = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));
const elegirDoble = async () =>
  userEvent.click(await screen.findByRole('radio', { name: /Doble/ }));
/** Con la empresa, o sin ella, se vuelve a preguntar el precio: puede tener convenio. */
const conPrecio = () =>
  waitFor(() => {
    expect(screen.queryByText('Calculando el precio…')).not.toBeInTheDocument();
  });
const elegirAndinos = async () => {
  await tocar('Viene por una empresa');
  await tocar('Elegir Transportes Andinos');
  await conPrecio();
};
const buscarALuz = async () => {
  await userEvent.type(screen.getByLabelText('Documento o celular'), '1098764321{Enter}');
  expect(await screen.findByText('Luz Marina Pérez')).toBeInTheDocument();
};

describe('La empresa de una reserva', () => {
  it('se elige en dos toques y va en el pedido; la lista la nombra', async () => {
    const { de } = renderizarApp(
      '/reservas/nueva',
      conEmpresas({
        [ULTIMAS]: () =>
          exito({ reservas: [reservaDe({ compania: 'Transportes Andinos' })], siguiente: null }),
      }),
    );
    await elegirDoble();
    await elegirAndinos();
    expect(screen.getByText(/^Viene por esta empresa · NIT 900/)).toBeInTheDocument();
    await buscarALuz();
    await tocar('Crear reserva');
    expect(await screen.findByText('Empresa: Transportes Andinos')).toBeInTheDocument();
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ companiaId: ANDINOS.companiaId });
    expect(de(AUTORIZAR)).toHaveLength(0);
  });

  it('quien no viene por ninguna no la ve pasar', async () => {
    const { de } = renderizarApp('/reservas/nueva', conEmpresas());
    await elegirDoble();
    await tocar('Seguir sin sus datos');
    await tocar('Crear reserva');
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ companiaId: null });
    expect(de(OPCIONES)).toHaveLength(0);
  });

  it('se cambia o se quita, y el foco no se pierde', async () => {
    renderizarApp('/reservas/nueva', conEmpresas());
    await elegirDoble();
    await elegirAndinos();
    expect(document.activeElement).toHaveTextContent('Transportes Andinos');
    await tocar('Cambiar Transportes Andinos por otra empresa');
    await tocar('Elegir Viajes del Putumayo');
    await tocar('Quitar Viajes del Putumayo');
    const boton = await screen.findByRole('button', { name: 'Viene por una empresa' });
    expect(document.activeElement).toContainElement(boton);
  });

  it('con la lista abierta no se crea: hay que elegir o cancelar', async () => {
    const { de } = renderizarApp('/reservas/nueva', conEmpresas());
    await elegirDoble();
    await tocar('Seguir sin sus datos');
    await tocar('Viene por una empresa');
    await tocar('Crear reserva');
    expect(await screen.findByText('Elige la empresa o toca Cancelar.')).toBeInTheDocument();
    expect(de(RESERVAR)).toHaveLength(0);
    await tocar('Cancelar, sin elegir empresa');
    await tocar('Crear reserva');
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
  });

  it('si no ha autorizado guardarla, se le lee el texto ahí mismo antes de crear', async () => {
    let ficha = anterior;
    const { de } = renderizarApp(
      '/reservas/nueva',
      conEmpresas({
        [FICHA]: () => exito(ficha),
        [AUTORIZAR]: () => {
          ficha = luz;
          return exito(luz);
        },
      }),
    );
    await elegirDoble();
    await elegirAndinos();
    await buscarALuz();
    expect(await screen.findByText(/^Falta su permiso/)).toBeInTheDocument();
    await tocar('Crear reserva');
    expect(await screen.findByText('Guarda su permiso o sigue sin empresa.')).toBeInTheDocument();
    expect(de(RESERVAR)).toHaveLength(0);
    await userEvent.click(await screen.findByRole('radio', { name: 'En persona' }));
    await userEvent.click(screen.getByRole('checkbox'));
    await tocar('Guardar permiso');
    expect(await screen.findByText('Guardamos su permiso')).toBeInTheDocument();
    await tocar('Crear reserva');
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ companiaId: ANDINOS.companiaId });
  });

  it('si no lo da, se sigue sin empresa', async () => {
    const { de } = renderizarApp(
      '/reservas/nueva',
      conEmpresas({ [FICHA]: () => exito(anterior) }),
    );
    await elegirDoble();
    await elegirAndinos();
    await buscarALuz();
    await tocar('Seguir sin empresa');
    await conPrecio();
    expect(await screen.findByRole('button', { name: 'Viene por una empresa' })).toBeVisible();
    await tocar('Crear reserva');
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ companiaId: null });
  });

  it('si la archivaron mientras hablaban, al retomar ya no está puesta', async () => {
    renderizarApp(
      '/reservas/nueva',
      conEmpresas({ [RESERVAR]: () => error(409, 'reserva.compania_no_disponible') }),
    );
    await elegirDoble();
    await elegirAndinos();
    await tocar('Seguir sin sus datos');
    await tocar('Crear reserva');
    expect(await screen.findByText(/Esa empresa ya no está activa/)).toBeInTheDocument();
    await tocar(/^Retomar/);
    expect(await screen.findByText(/^Era Transportes Andinos/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Viene por una empresa' })).toBeVisible();
  });

  it('si falta en la lista se registra, y se vuelve a la reserva con ella puesta', async () => {
    renderizarApp(
      '/reservas/nueva',
      conEmpresas({ [REGISTRAR_EMPRESA]: () => exito(GAS) }, 'companias.gestionar'),
    );
    await elegirDoble();
    await tocar('Viene por una empresa');
    await userEvent.click(await screen.findByRole('link', { name: 'Registrar empresa' }));
    await userEvent.type(await screen.findByLabelText('NIT'), GAS.nit);
    await userEvent.type(screen.getByLabelText('Razón social'), GAS.razonSocial);
    await userEvent.type(screen.getByLabelText(/^Correo/), 'pagos@gas.co');
    await tocar('Registrar empresa');
    expect(await screen.findByText('Gas del Sur')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quitar Gas del Sur' })).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
  });

  it('si no se pudo ver su permiso, ofrece reintentar o seguir sin empresa', async () => {
    renderizarApp('/reservas/nueva', conEmpresas({ [FICHA]: () => error(500) }));
    await elegirDoble();
    await elegirAndinos();
    await buscarALuz();
    expect(await screen.findByText(/^No pudimos ver si autorizó/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    await tocar('Seguir sin empresa');
    expect(await screen.findByRole('button', { name: 'Viene por una empresa' })).toBeVisible();
  });

  it('sin el permiso no aparece', async () => {
    renderizarApp('/reservas/nueva', conReservas());
    await elegirDoble();
    expect(screen.queryByRole('button', { name: 'Viene por una empresa' })).not.toBeInTheDocument();
  });
});
