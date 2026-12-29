import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { abrirCuenta, FOLIO, folioDe, folioDividido } from './datos-folios';

afterEach(cleanup);
const saldo = () => screen.findByRole('region', { name: 'Saldo' });

describe('una cuenta que ahora debe la empresa (#101)', () => {
  it('no dice que está pagada', async () => {
    abrirCuenta({ [FOLIO]: () => exito(folioDe([], { aCargo: '180000.00' })) });
    expect(await saldo()).toHaveTextContent(/Nada por cobrar aquí.*A cargo de la empresa \$\s180/);
    expect(screen.queryByText(/[Pp]agad[ao]/)).toBeNull();
  });

  it('dividida, dice cuál quedó en cero', async () => {
    const dividido = folioDividido([], [{ consumoId: null, porcentajes: [50, 50] }]);
    const [, segunda] = dividido.cuentas;
    abrirCuenta({
      [FOLIO]: () =>
        exito({
          ...dividido,
          totales: { ...dividido.totales, trasladado: '90000.00' },
          cuentas: [{ numero: 1, saldo: '0.00' }, segunda],
        }),
    });
    expect(await saldo()).toHaveTextContent(/Cuenta 1.*en cero.*Cuenta 2.*falta \$\s90\.000/);
  });
});
