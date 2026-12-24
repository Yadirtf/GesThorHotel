import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { REGISTRAR } from './datos-companias';
import { CREAR_GRUPO } from './datos-grupos';
import { conConvenio, conEmpresas } from './datos-grupos-empresa';
import { BUSCAR } from './datos-huespedes';
import { conReservas, COTIZAR } from './datos-reservas';

import { andinos, DE_ANDINOS, deEmpresa, dosDobles, NUEVO, tocar } from './apoyo-grupos-empresa';

/** Reservar un grupo por el que responde una empresa o agencia (#246). */
describe('Reservar un grupo de una empresa', () => {
  it('se elige la empresa, queda puesto su convenio y se llama como ella', async () => {
    const { de } = renderizarApp(NUEVO, conEmpresas());
    await dosDobles();
    await screen.findByText(/\$\s360\.000/);
    await andinos();
    // Las habitaciones elegidas no desaparecen mientras se busca su tarifa.
    expect(screen.getByRole('list', { name: 'Tipos de habitación' })).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /^Corporativo/ })).toBeChecked();
    expect((await screen.findAllByText(/\$\s324\.000/)).length).toBeGreaterThan(0);
    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
    await tocar('Reservar el grupo');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Grupo de Transportes Andinos' }),
    ).toBeInTheDocument();
    expect(screen.getByText('NIT 900.123.456-8')).toBeInTheDocument();
    expect(de(CREAR_GRUPO)[0]?.cuerpo).toMatchObject({
      ...DE_ANDINOS,
      ...{ planId: 'corporativo', totalVisto: '324000.00' },
    });
  });

  it('volver a una persona conserva la empresa por si acaso, pero no la manda', async () => {
    const { de } = renderizarApp(NUEVO, conEmpresas());
    await dosDobles();
    await andinos();
    await screen.findByRole('radio', { name: /^Corporativo/ });
    await userEvent.click(screen.getByRole('radio', { name: 'Una persona' }));
    await tocar('Seguir sin sus datos');
    await deEmpresa();
    expect(await screen.findByText('Transportes Andinos')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Una persona' }));
    await waitFor(() => {
      expect(screen.queryByRole('radio', { name: /^Corporativo/ })).not.toBeInTheDocument();
    });
    await screen.findByText(/\$\s360\.000/);
    await tocar('Reservar el grupo');
    await screen.findByText(/^Quedaron 2 habitaciones/);
    expect(de(CREAR_GRUPO)[0]?.cuerpo).toMatchObject({ responsableId: null, planId: null });
    expect(de(CREAR_GRUPO)[0]?.cuerpo).not.toHaveProperty('companiaId');
  });

  it('sin elegir cuál no se reserva', async () => {
    const { de } = renderizarApp(NUEVO, conEmpresas());
    await dosDobles();
    await screen.findByText(/\$\s360\.000/);
    await deEmpresa();
    await tocar('Reservar el grupo');
    expect(await screen.findByText('Elige la empresa que responde por el grupo.')).toBeVisible();
    expect(de(CREAR_GRUPO)).toHaveLength(0);
  });

  it('si la acaban de archivar pide otra, sin perder lo demás', async () => {
    renderizarApp(
      NUEVO,
      conEmpresas({ [CREAR_GRUPO]: () => error(409, 'reserva.compania_no_disponible') }),
    );
    await dosDobles();
    await andinos();
    await screen.findAllByText(/\$\s324\.000/);
    await tocar('Reservar el grupo');
    expect(
      await screen.findByText('Esa empresa ya no está activa. No se reservó ninguna'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '¿Cuál empresa?' })).toBeInTheDocument();
    expect(await screen.findByText(/\$\s360\.000/)).toBeInTheDocument();
  });

  it('y si el convenio se había elegido a mano, no queda pidiendo otro plan', async () => {
    renderizarApp(
      NUEVO,
      conEmpresas({ [CREAR_GRUPO]: () => error(409, 'reserva.compania_no_disponible') }),
    );
    await dosDobles();
    await andinos();
    await userEvent.click(await screen.findByRole('radio', { name: /^Tarifa normal/ }));
    await userEvent.click(await screen.findByRole('radio', { name: /^Corporativo/ }));
    await screen.findAllByText(/\$\s324\.000/);
    await tocar('Reservar el grupo');
    await screen.findByText('Esa empresa ya no está activa. No se reservó ninguna');
    expect(await screen.findByText(/\$\s360\.000/)).toBeInTheDocument();
    expect(screen.queryByText('Elige otro plan')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ya no puedes ofrecer/)).not.toBeInTheDocument();
  });

  it('pasar a una empresa no borra la ficha de la persona a medio llenar', async () => {
    renderizarApp(NUEVO, conEmpresas({ [BUSCAR]: () => exito({ huespedes: [], hayMas: false }) }));
    await userEvent.type(await screen.findByLabelText('Documento o celular'), '1098765432{Enter}');
    await tocar('Registrar huésped');
    await userEvent.type(await screen.findByLabelText('Nombres'), 'Luz');
    await deEmpresa();
    expect(screen.getByLabelText('Nombres')).not.toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Una persona' }));
    expect(screen.getByLabelText('Nombres')).toBeVisible();
    expect(screen.getByLabelText('Nombres')).toHaveValue('Luz');
  });

  it('si le quitan el convenio mientras hablan, avisa el total nuevo antes de reservar', async () => {
    let sigue = true;
    const { de } = renderizarApp(NUEVO, conEmpresas({ [COTIZAR]: conConvenio(() => sigue) }));
    await dosDobles();
    await andinos();
    await screen.findAllByText(/\$\s324\.000/);
    sigue = false;
    // Al volver a la pestaña se pregunta otra vez.
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(/^Cambió: antes \$\s324\.000/)).toBeInTheDocument();
    await tocar('Reservar el grupo');
    expect(de(CREAR_GRUPO)).toHaveLength(0);
  });

  it('la que falta se registra y se vuelve al grupo con ella puesta', async () => {
    const GAS = {
      ...{ companiaId: 'c0000000-0000-4000-8000-000000000009', nit: '900373913-4' },
      ...{ razonSocial: 'Gas del Sur', correo: 'pagos@gas.co', telefono: null },
      ...{ credito: null, archivada: false, version: 1 },
    };
    const { enrutador } = renderizarApp(
      NUEVO,
      conEmpresas({ [REGISTRAR]: () => exito(GAS) }, 'companias.gestionar'),
    );
    await dosDobles();
    await deEmpresa();
    await userEvent.click(await screen.findByRole('link', { name: 'Registrar empresa' }));
    await userEvent.type(await screen.findByLabelText('NIT'), GAS.nit);
    await userEvent.type(screen.getByLabelText('Razón social'), GAS.razonSocial);
    await userEvent.type(screen.getByLabelText(/^Correo/), GAS.correo);
    await tocar('Registrar empresa');
    expect(await screen.findByText('Gas del Sur')).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe(NUEVO);
    expect(await screen.findByText(/^2 habitaciones, con/)).toBeInTheDocument();
  });

  it('quien no ve las empresas solo puede poner a una persona', async () => {
    renderizarApp(NUEVO, { ...conEmpresas(), ...conReservas() });
    expect(await screen.findByLabelText('Documento o celular')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Una persona' })).not.toBeInTheDocument();
  });
});
