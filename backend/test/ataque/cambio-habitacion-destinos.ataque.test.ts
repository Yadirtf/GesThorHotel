import { afterAll, beforeAll, expect, it } from 'vitest';
import { apartado, liberar } from './apoyo-bloqueos';
import {
  enOrden,
  intacto,
  limpiasDe,
  type Limpias,
  niega,
  pasar,
  paso,
  primero,
  sinFuga,
  ver,
} from './apoyo-cambio-habitacion';
import { cancelar } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { turnos } from './apoyo-folios';
import { HABITACIONES, registroDesde, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer, limpias, limpiasEnVenta } from './apoyo-llegadas';
import {
  despedir,
  type Empleado,
  pedido as venta,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { quienesSalen, salio } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** A qué habitaciones no se pasa, quién no puede cambiar y qué pasa después con cada una (#103). */
const marca = registroDesde().length;
let personal: Empleado[];
let dueno: Llamar;
let h: Limpias;
const alguien = turnos(() => personal);
const vender = (habitacionId: string, desde: number, hasta: number, tipoId = h.tipoId) =>
  reservar(
    alguien(),
    venta(tipoId, {
      ...{ habitacionId, entrada: dia(desde), salida: dia(hasta) },
      totalVisto: `${120_000 * (hasta - desde)}.00`,
    }),
  );

usarIpsDesde(48640);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  h = await limpiasDe(dueno, 50);
  personal = await recepcionistas(6);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

it('ni sucia, ni fuera de servicio, ni archivada, ni chica, ni apartada, ni vendida aunque sea una noche', async () => {
  const { id } = await h.adentro(alguien(), -1, 3);
  const [sucia, cerrada, archivada, futura] = [h.libre(), h.libre(), h.libre(), h.libre()];
  await limpias([sucia], 'sucia');
  await limpias([cerrada], 'fuera-de-servicio');
  expect((await dueno('POST', `${HABITACIONES}/${archivada}/desactivar`)).estado).toBe(204);
  sinFuga(await vender(futura, 2, 4), 201, 'futura');
  const chica = await limpiasEnVenta(dueno, 1);
  const editada = await dueno('PATCH', `${TIPOS}/${chica.tipoId}`, { capacidad: 1 });
  expect(editada.estado, editada.texto).toBe(200);
  const aparte = await limpiasEnVenta(dueno, 1);
  const { p } = await apartado(dueno, aparte.tipoId, 1, {
    ...{ entrada: dia(2), salida: dia(3), hasta: dia(1) },
  });
  const casos = [
    [sucia, 'llegada.habitacion_no_lista'],
    [cerrada, 'reserva.habitacion_fuera_de_servicio'],
    [archivada, 'reserva.habitacion_no_disponible'],
    [primero(chica.ids), 'reserva.no_caben_en_habitacion'],
    [primero(aparte.ids), 'reserva.habitacion_ocupada'],
    [futura, 'reserva.habitacion_ocupada'],
  ] as const;
  await intacto(async () => {
    for (const [a, codigo] of casos) niega(await pasar(alguien(), id, a), 409, codigo);
    const r = await ver(alguien(), id);
    const libres = r.json?.libres as { habitacionId: string; lista: boolean }[];
    const vistas = casos.map(([a]) => libres.find((l) => l.habitacionId === a)?.lista);
    expect(vistas.slice(2)).toEqual([undefined, undefined, undefined, undefined]);
    expect(vistas.slice(0, 2)).not.toContain(true);
  });
  // Liberada, sí; de otro tipo y por el mismo precio.
  expect((await liberar(dueno, p.bloqueoId)).estado).toBeLessThan(300);
  const r = await paso(alguien(), id, primero(aparte.ids));
  expect(r.json).toMatchObject({ total: '480000.00' });
  await enOrden();
});

it('sin check-in, con check-out, el que se va hoy y el que se deshizo: no', async () => {
  const salen = await quienesSalen(dueno, 2);
  const c = h.libre();
  const [sinLlegar, cancelada] = [await h.reservada(alguien()), await h.reservada(alguien(), 0, 2)];
  sinFuga(await cancelar(alguien(), cancelada.id), 200, 'cancelar');
  const [seVa, cerrada] = [await salen.debiendo(alguien()), await salen.pagada(alguien())];
  await salio(alguien(), cerrada.id);
  const deshecha = await h.adentro(alguien());
  sinFuga(await deshacer(alguien(), deshecha.id, deshecha.llegadaId), 200, 'deshacer');
  await intacto(async () => {
    for (const [id, versionVista, codigo] of [
      [sinLlegar.id, 1, 'reserva.sin_llegada'],
      [cancelada.id, 1, 'reserva.ya_cancelada'],
      [seVa.id, 2, 'reserva.sale_hoy'],
      [cerrada.id, 3, 'reserva.ya_salio'],
      [deshecha.id, 3, 'reserva.sin_llegada'],
    ] as const) {
      niega(await pasar(alguien(), id, c, { versionVista }), 409, codigo);
      niega(await ver(alguien(), id), 409, codigo);
    }
  });
});

it('ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
