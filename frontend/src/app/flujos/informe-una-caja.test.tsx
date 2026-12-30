import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error } from './app-falsa';
import { cierreDe } from './datos-caja';
import {
  abrirInformeCaja,
  anulacion,
  CAJA,
  cerrada,
  detalleDe,
  devolucion,
  RUTA_CAJA,
} from './datos-informe-caja';
import { fechas, ponerHora } from './datos-informes';

/** Una caja del informe (#110). */
beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const abrir = (detalle: object) =>
  abrirInformeCaja({ [CAJA]: () => exito(detalleDe(detalle)) }, RUTA_CAJA);
const filas = async (nombre: string) =>
  within(await screen.findByRole('region', { name: nombre })).getAllByRole('listitem');

describe('una caja del informe', () => {
  it('se llega desde la lista y se vuelve a las mismas fechas', async () => {
    abrirInformeCaja({}, '/informes/caja?periodo=semana');
    await userEvent.click(await screen.findByRole('link', { name: /^Ver caja de Laura Gómez/ }));
    expect(await screen.findByRole('heading', { name: 'Caja de Laura Gómez' })).toBeVisible();
    // Sin devoluciones ni anulaciones no hay listas vacías.
    expect(screen.queryByRole('region', { name: 'Devoluciones' })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: 'Informe de caja' }));
    expect(await fechas()).toHaveValue('semana');
  });

  it('dice cómo cuadró, con el porqué que se dio al cerrar', async () => {
    const faltan = { diferencia: '-5000.00', contado: '295000.00', motivo: 'cambio-mal-dado' };
    abrir({
      turno: cerrada({
        cierre: cierreDe({ efectivo: faltan }, { cerradaPor: { nombre: 'Rosa' } }),
      }),
    });
    const [efectivo] = await filas('Cómo cuadró');
    expect(efectivo).toHaveTextContent(/Faltaron \$\s5\.000/);
    expect(efectivo).toHaveTextContent('Se dio mal un cambio');
    expect(
      screen.getByText(/^Empezó con \$\s200\.000 en efectivo\. La cerró Rosa\.$/),
    ).toBeVisible();
  });

  it('lista lo devuelto y lo anulado con su motivo y quién lo hizo', async () => {
    abrir({
      devoluciones: [devolucion('d1', { deQuienCobro: true }), devolucion('d2', { anulada: true })],
      anulaciones: [
        anulacion('a1'),
        anulacion('a2', { clase: 'devolucion', motivo: 'no-recibido', persona: null }),
        anulacion('a3', {
          ...{ clase: 'pago-empresa', reserva: null, empresa: 'Viajes del Sur SAS' },
          ...{ motivo: 'empresa-equivocada', medio: 'nequi' },
        }),
      ],
      hayMasAnulaciones: true,
    });
    const [propia, anulada] = await filas('Devoluciones');
    expect(propia).toHaveTextContent(/\$\s50\.000 en efectivoReserva 1006Ayer a las 10:00/);
    expect(propia).toHaveTextContent('También cobró en esa reserva');
    expect(anulada).toHaveTextContent('Anulada');
    const [pago, vuelta, deEmpresa] = await filas('Lo que se anuló');
    expect(pago).toHaveTextContent(/^Pago: .*Reserva 1007El valor estaba malLo anuló Luis Pérez/);
    expect(vuelta).toHaveTextContent(/^Devolución: .*No se entregóNo sabemos quién la anuló/);
    expect(deEmpresa).toHaveTextContent(/en NequiViajes del Sur SASEra de otra empresa/);
    expect(screen.getByText('Hay más. Aquí están las 3 más nuevas.')).toBeVisible();
  });
});

describe('una caja que no se puede ver', () => {
  it('abierta, de otra sede o que no existe', async () => {
    abrirInformeCaja({ [CAJA]: () => error(404) }, RUTA_CAJA);
    expect(await screen.findByText('No encontramos esta caja en los informes')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Informe de caja' })).toBeVisible();
  });

  it('si llegara una abierta no se muestra lo que tiene', async () => {
    abrir({ turno: cerrada({ cierre: null }) });
    expect(await screen.findByText('No pudimos cargar el informe')).toBeVisible();
    expect(screen.queryByText(/970/)).toBeNull();
  });

  it('sin señal deja reintentar', async () => {
    let veces = 0;
    abrirInformeCaja(
      { [CAJA]: () => (veces++ === 0 ? fallo({ tipo: 'red' }) : exito(detalleDe())) },
      RUTA_CAJA,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Caja de Laura Gómez' })).toBeVisible();
  });
});
