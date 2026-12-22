import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, renderizarApp } from './app-falsa';
import { accesoDueno, equipo, LUIS, SEDE_A } from './datos-equipo';

const CODIGOS = Array.from({ length: 10 }, (_, i) => `ABCD${String(i).padStart(12, '0')}`);
const ESTADO = {
  activa: true,
  activadaEn: '2026-12-16T12:00:00.000Z',
  codigosRestantes: 2,
  exigida: true,
};

const API = {
  ...CON_SESION,
  'GET /api/v1/cuenta/pin': () => exito({ activo: false, disponible: false }),
  'GET /api/v1/cuenta/segundo-factor': () => exito(ESTADO),
  'POST /api/v1/cuenta/segundo-factor/codigos': (cuerpo: unknown) =>
    (cuerpo as { codigo?: string }).codigo === '111111'
      ? error(403, 'cuenta.reautenticacion_invalida', 'La contraseña o el código no coinciden')
      : exito({ codigosRecuperacion: CODIGOS }),
  'POST /api/v1/cuenta/segundo-factor/cambio': () =>
    exito({
      desafio: 'D'.repeat(43),
      venceEn: new Date().toISOString(),
      secreto: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
      uri: 'otpauth://totp/GesThor:ana@hotel.co?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    }),
  'POST /api/v1/cuenta/segundo-factor/cambio/confirmar': (cuerpo: unknown) =>
    (cuerpo as { codigo: string }).codigo === '000000'
      ? error(422, 'cuenta.codigo_invalido')
      : exito(undefined),
};

/** Abre el diálogo «Confirma que eres tú» con el botón dado y escribe contraseña y código. */
async function confirmarIdentidad(boton: string, codigo: string) {
  const usuario = userEvent.setup();
  await usuario.click(await screen.findByRole('button', { name: boton }));
  const dialogo = screen.getByRole('dialog', { name: 'Confirma que eres tú' });
  await usuario.type(within(dialogo).getByLabelText('Tu contraseña'), 'una frase segura');
  await usuario.type(within(dialogo).getByRole('textbox', { name: /Código de tu app/ }), codigo);
  return { usuario, dialogo };
}

describe('Tu cuenta (#176)', () => {
  it('se llega desde el nombre del encabezado y avisa cuando quedan pocos códigos', async () => {
    renderizarApp('/cuenta', API);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ana Gómez' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ana Gómez/ })).toHaveAttribute('href', '/cuenta');
    expect(await screen.findByText('Te quedan 2 códigos de recuperación')).toBeInTheDocument();
    expect(screen.getByText(/Tu rol en el hotel la exige/)).toBeInTheDocument();
  });

  it('genera códigos nuevos: un rechazo vacía el código y conserva la contraseña', async () => {
    const { de } = renderizarApp('/cuenta', API);
    const { usuario, dialogo } = await confirmarIdentidad('Generar códigos nuevos', '111 111');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Generar códigos' }));
    expect(
      await within(dialogo).findByText('La contraseña o el código no coinciden'),
    ).toBeVisible();
    const codigo = within(dialogo).getByRole('textbox', { name: /Código de tu app/ });
    expect(codigo).toHaveValue('');
    expect(within(dialogo).getByLabelText('Tu contraseña')).toHaveValue('una frase segura');
    await usuario.type(codigo, '222222');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Generar códigos' }));
    expect(await screen.findByText('ABCD-0000-0000-0000')).toBeInTheDocument();
    expect(de('POST /api/v1/cuenta/segundo-factor/codigos')[1]?.cuerpo).toEqual({
      contrasena: 'una frase segura',
      codigo: '222222',
    });
    await usuario.click(screen.getByRole('checkbox', { name: 'Ya los guardé en un lugar seguro' }));
    await usuario.click(screen.getByRole('button', { name: 'Volver a Tu cuenta' }));
    expect(await screen.findByText('Tus códigos nuevos quedaron listos')).toBeInTheDocument();
  });

  it('sin celular confirma con un código de recuperación', async () => {
    const { de } = renderizarApp('/cuenta', API);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Cambiar de celular' }));
    const dialogo = screen.getByRole('dialog', { name: 'Confirma que eres tú' });
    await usuario.type(within(dialogo).getByLabelText('Tu contraseña'), 'una frase segura');
    await usuario.click(
      within(dialogo).getByRole('button', { name: 'Usar un código de recuperación' }),
    );
    await usuario.type(
      within(dialogo).getByRole('textbox', { name: /Código de recuperación/ }),
      'abcd-efgh-jkmn-pqrs',
    );
    await usuario.click(within(dialogo).getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: 'Conecta tu celular nuevo' })).toBeVisible();
    expect(de('POST /api/v1/cuenta/segundo-factor/cambio')[0]?.cuerpo).toEqual({
      contrasena: 'una frase segura',
      codigoRecuperacion: 'abcd-efgh-jkmn-pqrs',
    });
  });

  it('a quien su rol no la pide le explica que no la usa, sin mostrar un error', async () => {
    renderizarApp('/cuenta', {
      ...API,
      'GET /api/v1/cuenta/segundo-factor': () =>
        error(409, 'cuenta.sin_verificacion', 'Tu cuenta no tiene la verificación'),
      'GET /api/v1/cuenta/pin': () => exito({ activo: false, disponible: true }),
    });
    expect(await screen.findByText('No la usas')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('cambia de celular: un código equivocado lo dice y el correcto lo conecta', async () => {
    renderizarApp('/cuenta', API);
    const { usuario, dialogo } = await confirmarIdentidad('Cambiar de celular', '123456');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Continuar' }));
    const campo = await screen.findByRole('textbox', { name: 'Código de 6 cifras' });
    await usuario.type(campo, '000000');
    await usuario.click(screen.getByRole('button', { name: 'Confirmar celular nuevo' }));
    expect(await screen.findByText('El código no coincide')).toBeInTheDocument();
    await usuario.type(campo, '654321');
    await usuario.click(screen.getByRole('button', { name: 'Confirmar celular nuevo' }));
    expect(await screen.findByText('Tu celular nuevo quedó conectado')).toBeInTheDocument();
  });
});

describe('Restablecer la verificación de alguien (#176)', () => {
  const conAdministrador = {
    miembros: equipo.miembros.map((m) =>
      m.miembroId === LUIS ? { ...m, roles: [{ sedeId: SEDE_A, rol: 'administrador' }] } : m,
    ),
  };
  const API_EQUIPO = {
    ...CON_SESION,
    'GET /api/v1/mi-acceso': () => exito(accesoDueno),
    'GET /api/v1/equipo': () => exito(conAdministrador),
    'POST /api/v1/equipo/{miembroId}/segundo-factor/restablecer': () =>
      error(409, 'equipo.sin_verificacion', 'Esta persona aún no conecta su app'),
  };

  it('solo a quien la usa; la regla de la API se explica en la tarjeta', async () => {
    const { de } = renderizarApp(`/equipo/${LUIS}`, API_EQUIPO);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Restablecer verificación' }));
    const dialogo = screen.getByRole('dialog', {
      name: '¿Restablecer la verificación de Luis Pérez?',
    });
    await usuario.type(within(dialogo).getByLabelText('Tu contraseña'), 'una frase segura');
    await usuario.type(
      within(dialogo).getByRole('textbox', { name: /Código de tu app/ }),
      '123456',
    );
    await usuario.click(within(dialogo).getByRole('button', { name: 'Restablecer' }));
    expect(await screen.findByText('Esta persona aún no conecta su app')).toBeInTheDocument();
    await waitFor(() => {
      expect(de('POST /api/v1/equipo/{miembroId}/segundo-factor/restablecer')[0]).toMatchObject({
        parametros: { miembroId: LUIS },
        sede: SEDE_A,
      });
    });
  });

  it('a quien no la usa (recepción) no se le ofrece', async () => {
    renderizarApp(`/equipo/${LUIS}`, {
      ...API_EQUIPO,
      'GET /api/v1/equipo': () => exito(equipo),
    });
    expect(await screen.findByRole('heading', { name: /Luis Pérez/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restablecer verificación' })).toBeNull();
  });
});
