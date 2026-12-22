import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { sinFuga } from './apoyo-disponibilidad';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import { despedir, enVenta, recepcionistas, RESERVAS, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo que queda del huésped después de cancelar (#95, ADR-0017 punto 6): en las respuestas, el evento y el registro. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let tipoId: string;

usarIpsDesde(75);
/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
const limpiar = async (): Promise<void> => {
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
};
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  ({ tipoId } = await enVenta(await como('dueno'), 1));
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

const BIEN = { motivo: 'huesped', penalidadVista: '0.00' };
const ruta = (id: string) => `${RESERVAS}/${id}/cancelacion`;
const porNumero = (n: number) => `${RESERVAS}/numero/${n}`;

describe('datos del huésped', () => {
  it('si retiró su permiso, su nombre sale mientras está en pie y deja de salir al cancelar', async () => {
    const { llamar } = (await recepcionistas(1))[0]!;
    const f = await registrar(llamar, await ponerContacto('hotelA'), {
      nombres: 'Zenaida',
      apellidos: 'Oculta',
    });
    const { p, numero: n } = await vendida(llamar, tipoId, { huespedId: f.huespedId });
    sinFuga(await revocar(await como('dueno'), f.huespedId), 200, 'revocar');
    expect((await llamar('GET', porNumero(n))).texto).toContain('Zenaida');
    const hecha = await llamar('POST', ruta(p.reservaId), BIEN);
    sinFuga(hecha, 200, 'cancelar');
    const despues = [
      hecha,
      await llamar('POST', ruta(p.reservaId), BIEN),
      await llamar('GET', porNumero(n)),
      await llamar('GET', RESERVAS),
      await llamar('POST', RESERVAS, p),
    ];
    for (const r of despues) expect(r.texto).not.toMatch(/Zenaida|Oculta/);
    expect(hecha.cabeceras['cache-control']).toContain('no-store');
    const eventos = await consultar<{ carga: object }>(
      "SELECT carga FROM plataforma.outbox WHERE tipo = 'reservas.reserva-cancelada' AND carga->>'reservaId' = $1",
      [p.reservaId],
    );
    expect(eventos).toHaveLength(1);
    const datos = new RegExp(`Zenaida|Oculta|${f.documento!.numero}|${f.telefono}`);
    expect(JSON.stringify(eventos)).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(datos);
  });

  it('nada de esto dejó errores del servidor en el registro', () =>
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/));
});
