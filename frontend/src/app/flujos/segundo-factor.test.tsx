import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp, SIN_SESION } from './app-falsa';

const DESAFIO = 'd'.repeat(43);
const VENCE = () => new Date(Date.now() + 600_000).toISOString();
const SECRETO = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const CODIGOS = Array.from(
  { length: 10 },
  (_, i) => `AAAA-BBBB-CCCC-${String(i).padStart(4, '0')}`,
);

const BASE = {
  ...SIN_SESION,
  'GET /api/v1/sesion/yo': () => exito(PERFIL),
  'GET /api/v1/mi-acceso': () => exito({ miembroId: null, esDueno: true, sedes: [] }),
};

async function conContrasena() {
  const usuario = userEvent.setup();
  await usuario.type(
    await screen.findByRole('textbox', { name: /Correo o usuario/ }),
    'ana@hotel.co',
  );
  await usuario.type(screen.getByLabelText(/^Contraseña/), 'una frase segura');
  await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
  return usuario;
}

describe('Verificación en dos pasos al entrar (#62)', () => {
  it('la dueña conecta su app con el QR, guarda sus códigos y entra', async () => {
    const { de } = renderizarApp('/entrar', {
      ...BASE,
      'POST /api/v1/sesion': () =>
        exito({
          estado: 'inscribir-segundo-factor',
          desafio: DESAFIO,
          venceEn: VENCE(),
          secreto: SECRETO,
          uri: `otpauth://totp/GesThor:ana?secret=${SECRETO}`,
        }),
      'POST /api/v1/sesion/segundo-factor/activar': () =>
        exito({ tokenAcceso: 't', venceEn: VENCE(), codigosRecuperacion: CODIGOS }),
    });
    const usuario = await conContrasena();
    expect(
      await screen.findByRole('heading', { name: 'Protege tu cuenta con tu celular' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Código QR/ })).toBeInTheDocument();
    expect(screen.getByText(/JBSW Y3DP/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Conectar con la app de este celular' }),
    ).toHaveAttribute('href', expect.stringMatching(/^otpauth:/));

    const campo = screen.getByLabelText(/Código de 6 cifras/);
    await usuario.type(campo, '12');
    await usuario.click(screen.getByRole('button', { name: 'Activar y entrar' }));
    expect(screen.getByText('El código tiene 6 cifras')).toBeInTheDocument();
    expect(de('POST /api/v1/sesion/segundo-factor/activar')).toHaveLength(0);

    await usuario.type(campo, '3 456');
    await usuario.click(screen.getByRole('button', { name: 'Activar y entrar' }));
    expect(
      await screen.findByRole('heading', { name: 'Guarda tus códigos de recuperación' }),
    ).toBeInTheDocument();
    expect(de('POST /api/v1/sesion/segundo-factor/activar')[0]?.cuerpo).toEqual({
      desafio: DESAFIO,
      codigo: '123456',
    });
    const tarjeta = screen.getByRole('region', { name: 'Códigos de recuperación' });
    expect(within(tarjeta).getAllByRole('listitem')).toHaveLength(10);
    const continuar = screen.getByRole('button', { name: 'Continuar' });
    expect(continuar).toBeDisabled();
    await usuario.click(screen.getByLabelText('Ya los guardé en un lugar seguro'));
    await usuario.click(continuar);
    expect(await screen.findByRole('heading', { name: /Hola, Ana/ })).toBeInTheDocument();
  });

  it('con la app conectada pide el código; uno equivocado se borra y el bueno entra', async () => {
    let intentos = 0;
    const { de } = renderizarApp('/entrar', {
      ...BASE,
      'POST /api/v1/sesion': () =>
        exito({ estado: 'segundo-factor', desafio: DESAFIO, venceEn: VENCE() }),
      'POST /api/v1/sesion/segundo-factor': () =>
        ++intentos === 1
          ? error(401, 'sesion.codigo_invalido')
          : exito({ tokenAcceso: 't', venceEn: VENCE(), codigosRestantes: null }),
    });
    const usuario = await conContrasena();
    const campo = await screen.findByLabelText(/Código de 6 cifras/);
    await usuario.type(campo, '000000');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('El código no coincide')).toBeInTheDocument();
    expect(campo).toHaveValue('');
    await usuario.type(campo, '123456');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('heading', { name: /Hola, Ana/ })).toBeInTheDocument();
    expect(de('POST /api/v1/sesion/segundo-factor')[1]?.cuerpo).toEqual({
      desafio: DESAFIO,
      codigo: '123456',
    });
  });

  it('sin el celular entra con un código de recuperación y ve cuántos le quedan', async () => {
    const { de } = renderizarApp('/entrar', {
      ...BASE,
      'POST /api/v1/sesion': () =>
        exito({ estado: 'segundo-factor', desafio: DESAFIO, venceEn: VENCE() }),
      'POST /api/v1/sesion/segundo-factor': () =>
        exito({ tokenAcceso: 't', venceEn: VENCE(), codigosRestantes: 2 }),
    });
    const usuario = await conContrasena();
    await usuario.click(
      await screen.findByRole('button', { name: /Usar un código de recuperación/ }),
    );
    await usuario.type(screen.getByLabelText(/Código de recuperación/), 'abcd-efgh-jkmn-pqrs');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Te quedan 2 códigos')).toBeInTheDocument();
    expect(de('POST /api/v1/sesion/segundo-factor')[0]?.cuerpo).toEqual({
      desafio: DESAFIO,
      codigoRecuperacion: 'abcd-efgh-jkmn-pqrs',
    });
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: /Hola, Ana/ })).toBeInTheDocument();
  });

  it('si el desafío venció, vuelve a la contraseña con el correo ya escrito', async () => {
    renderizarApp('/entrar', {
      ...BASE,
      'POST /api/v1/sesion': () =>
        exito({ estado: 'segundo-factor', desafio: DESAFIO, venceEn: VENCE() }),
      'POST /api/v1/sesion/segundo-factor': () => error(401, 'sesion.desafio_invalido'),
    });
    const usuario = await conContrasena();
    await usuario.type(await screen.findByLabelText(/Código de 6 cifras/), '123456');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    await usuario.click(
      await screen.findByRole('button', { name: 'Volver a escribir mi contraseña' }),
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Entra a tu hotel' })).toBeInTheDocument();
    });
    // Lo escrito no se pierde: solo falta la contraseña.
    expect(screen.getByRole('textbox', { name: /Correo o usuario/ })).toHaveValue('ana@hotel.co');
    expect(screen.queryByRole('button', { name: 'Entrar con otra cuenta' })).toBeNull();
  });
});
