import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error } from './app-falsa';
import { FOLIO, folioDe } from './datos-folios';
import { abrirSalida, cierreDe, PAGADA, SALIR } from './datos-salida';

const HACER = 'Hacer el check\u2011out';
beforeEach(() => {
  let reloj = 0;
  // Cada mirada es un segundo después: ningún toque es apurado.
  vi.spyOn(performance, 'now').mockImplementation(() => (reloj += 1000));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const hacer = async () => {
  fireEvent.click(await screen.findByRole('button', { name: HACER }));
};
const idsDe = (llamadas: readonly { readonly cuerpo?: unknown }[]) =>
  llamadas.map(({ cuerpo }) => (cuerpo as Record<'salidaId', string>).salidaId);

describe('lo que la API no acepta al hacer el check-out (#102)', () => {
  it.each([
    ['salida.sin_llegada', 'Falta el check-in', 'Regístralo y vuelve al check-out.'],
    ['salida.antes_de_tiempo', 'Hoy no es su día de salida', /^Es el /],
    ['salida.habitacion_ocupada', 'Otra persona ya está en esa habitación', /queda como está/],
    ['cuenta.requiere_contrasena', 'Para este check-out, entra con tu contraseña', /Con PIN/],
  ])('%s', async (codigo, titulo, detalle) => {
    abrirSalida(
      codigo === 'salida.sin_llegada'
        ? { reserva: { llegada: { llegadaId: 'l', registradaEn: '2026-01-01T00:00:00Z' } } }
        : {},
      { [SALIR]: () => error(409, codigo) },
    );
    await hacer();
    if (codigo === 'salida.sin_llegada') {
      // La reserva que se ve ya tiene check-in: el aviso no se queda contradiciéndola.
      await waitFor(() => {
        expect(screen.getByRole('button', { name: HACER })).toBeEnabled();
      });
      return;
    }
    expect(await screen.findByText(titulo)).toBeVisible();
    expect(screen.getByText(detalle)).toBeVisible();
  });

  it('si alguien agregó un consumo, dice cuánto falta y se va al pagarlo', async () => {
    let debe = false;
    abrirSalida(
      {},
      {
        [FOLIO]: () => exito(folioDe(debe ? [] : PAGADA)),
        [SALIR]: () => {
          debe = true;
          return error(409, 'salida.saldo_pendiente');
        },
      },
    );
    await hacer();
    expect(await screen.findByText('Falta dinero por pagar')).toBeVisible();
    expect(await screen.findByText(/^Falta por pagar \$\s180\.000\.$/)).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Registrar pago' })).toBeVisible();
    debe = false;
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => {
      expect(screen.queryByText('Falta dinero por pagar')).toBeNull();
    });
  });

  it('si otra persona ya lo hizo, lo dice y muestra cómo quedó', async () => {
    const { estado } = abrirSalida(
      {},
      {
        [SALIR]: () => {
          estado.cierre = cierreDe('de-otro');
          return error(409, 'salida.ya_registrada');
        },
      },
    );
    await hacer();
    expect(await screen.findByText('Otra persona ya hizo este check-out')).toBeVisible();
    expect(await screen.findByText('Ya salió')).toBeVisible();
  });

  it('después de un rechazo, el siguiente intento es otro check-out', async () => {
    const { de } = abrirSalida({}, { [SALIR]: () => error(409, 'salida.deshecha') });
    await hacer();
    expect(await screen.findByText('Ese check-out se deshizo')).toBeVisible();
    await hacer();
    await waitFor(() => {
      expect(de(SALIR)).toHaveLength(2);
    });
    const [uno, otro] = idsDe(de(SALIR));
    expect(otro).not.toBe(uno);
  });
});

describe('sin saber si quedó el check-out (#102)', () => {
  const conCaidas = (
    alMandar: (id: string, estado: ReturnType<typeof abrirSalida>['estado']) => void,
  ) => {
    let cayo = false;
    let veces = 0;
    const app = abrirSalida(
      {},
      {
        [FOLIO]: () => (cayo ? error(503) : exito(app.folio())),
        [SALIR]: (cuerpo) => {
          veces += 1;
          const { salidaId } = cuerpo as Record<'salidaId', string>;
          cayo = veces === 1;
          alMandar(salidaId, app.estado);
          if (cayo) return error(503);
          app.estado.cierre = cierreDe(salidaId);
          return exito(app.folio());
        },
      },
    );
    return {
      ...app,
      vuelve: () => {
        cayo = false;
        window.dispatchEvent(new Event('visibilitychange'));
      },
    };
  };

  it('lo dice, y reintenta el mismo', async () => {
    const { de } = conCaidas(() => undefined);
    await hacer();
    expect(await screen.findByText('No sabemos si quedó el check-out')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Listo el check-out de Luz Marina Pérez')).toBeVisible();
    const [uno, otro] = idsDe(de(SALIR));
    expect(otro).toBe(uno);
  });

  it('si al volver a leer ya estaba, quedó', async () => {
    const { vuelve } = conCaidas((id, estado) => {
      estado.cierre = cierreDe(id);
    });
    await hacer();
    expect(await screen.findByText('No sabemos si quedó el check-out')).toBeVisible();
    vuelve();
    expect(await screen.findByText('Listo el check-out de Luz Marina Pérez')).toBeVisible();
  });

  it('si quedó y después se deshizo, el siguiente es otro check-out', async () => {
    const { de, vuelve, estado } = conCaidas((id, ahora) => {
      ahora.cierre = cierreDe(id);
    });
    await hacer();
    expect(await screen.findByText('No sabemos si quedó el check-out')).toBeVisible();
    vuelve();
    expect(await screen.findByText('Listo el check-out de Luz Marina Pérez')).toBeVisible();
    estado.cierre = null;
    window.dispatchEvent(new Event('visibilitychange'));
    await hacer();
    await waitFor(() => {
      expect(de(SALIR)).toHaveLength(2);
    });
    const [uno, otro] = idsDe(de(SALIR));
    expect(otro).not.toBe(uno);
  });

  it('si al volver a leer no estaba, no quedó', async () => {
    const { vuelve } = conCaidas(() => undefined);
    await hacer();
    expect(await screen.findByText('No sabemos si quedó el check-out')).toBeVisible();
    vuelve();
    expect(await screen.findByText('No quedó el check-out')).toBeVisible();
  });
});
