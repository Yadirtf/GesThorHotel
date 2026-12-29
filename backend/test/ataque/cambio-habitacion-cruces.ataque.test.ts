import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  enOrden,
  estadoDe,
  estancia,
  limpiasDe,
  type Limpias,
  pasar,
  sinFuga,
  tramo,
} from './apoyo-cambio-habitacion';
import { cancelar, cuerpo, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { cajasAbiertas, pagar, pago, turnos } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import { alojada, anotado, deshacer, limpias, llegar, pedido } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas, vendida } from './apoyo-reservas';
import { quienesSalen, rutaSalida, salio, salir, volver } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { FALLO_DEL_SERVIDOR } from './apoyo-sin-reserva';
import { limpiarTraslados } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cambiar de habitación contra lo que cambia la misma reserva (#103). */
const marca = registroDesde().length;
let personal: Empleado[];
let h: Limpias;
const alguien = turnos(() => personal);

usarIpsDesde(49152);
beforeAll(async () => {
  await limpiarTraslados();
  h = await limpiasDe(await como('dueno'), 130);
  personal = await recepcionistas(14);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

/** Los dos a la vez, con desfases distintos. Ninguno falla feo y si no cambió, no queda ni un rastro. */
async function cruce(i: number, x: { id: string; a: string }, lo: () => Promise<Respuesta>) {
  const c = h.libre();
  const [pasa, otro] = await Promise.all([
    esperar((i % 4) * 2).then(() => pasar(alguien(), x.id, c)),
    esperar((i * 7) % 5).then(lo),
  ]);
  for (const r of [pasa, otro]) {
    expect([200, 409], r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'cruce');
  }
  const queda = await estancia(x.id);
  const paso = pasa.estado === 200;
  expect([queda.habitacion, queda.avisos]).toEqual(paso ? [c, 1] : [x.a, 0]);
  if (!paso) expect([queda.desde, queda.dejadas]).toEqual([null, []]);
  return { c, pasa, otro, paso, queda };
}

it('irse antes: o cambia y se va desde la nueva, o ya no cambia', async () => {
  for (let i = 0; i < 12; i += 1) {
    const x = await h.adentro(alguien());
    const { pasa, otro, paso } = await cruce(i, x, () =>
      alguien()('PUT', `${rutaSalida(x.id)}/anticipada`, {
        ...{ salida: dia(0), totalVisto: '120000.00', versionVista: 2 },
      }),
    );
    expect([pasa.estado, otro.estado].sort(), `${pasa.texto} ${otro.texto}`).toEqual([200, 409]);
    if (!paso)
      expect(['reserva.sale_hoy', 'reserva.cambio_entretanto']).toContain(pasa.json?.codigo);
  }
  await enOrden();
});

it('alargarla en el calendario: uno de los dos', async () => {
  for (let i = 0; i < 10; i += 1) {
    const x = await h.adentro(alguien());
    const alargar = cuerpo(x.a, [-1, 3], { versionVista: 2, totalVisto: '480000.00' });
    const { pasa, otro } = await cruce(i, x, () => mover(alguien(), x.id, alargar));
    expect([pasa.estado, otro.estado].sort(), `${pasa.texto} ${otro.texto}`).toEqual([200, 409]);
  }
  await enOrden();
});

it('deshacer el check-in: nunca cambia después de deshacerlo', async () => {
  for (let i = 0; i < 12; i += 1) {
    const x = await h.adentro(alguien(), i % 2 ? 0 : -1);
    const { pasa, otro, queda } = await cruce(i, x, () =>
      deshacer(alguien(), x.id, x.llegadaId, 'no-se-quedo'),
    );
    sinFuga(otro, 200, 'deshacer');
    if (pasa.estado === 409)
      expect(['reserva.sin_llegada', 'reserva.cambio_entretanto']).toContain(pasa.json?.codigo);
    expect((await anotado(x.id)).vigente).toBeNull();
    // Entró y salió: ni donde estaba ni donde quedó se entregan sin limpiarlas.
    expect(await estadoDe(queda.habitacion)).toBe('sucia');
    expect(await estadoDe(x.a)).toBe('sucia');
  }
  await enOrden();
});

it('el check-out de quien llegó hoy: ni sale y cambia, ni queda limpia la que usó', async () => {
  for (let i = 0; i < 12; i += 1) {
    const x = await h.adentro(alguien(), 0, 1);
    await cajasAbiertas(x.id);
    const todo = pago({ monto: '120000.00', saldoVisto: '120000.00' });
    sinFuga(await pagar(alguien(), x.id, todo), 200, 'pagar');
    const { pasa, otro, queda } = await cruce(i, x, () => salir(alguien(), x.id, randomUUID()));
    sinFuga(otro, 200, 'salir');
    if (pasa.estado === 409)
      expect(['reserva.ya_salio', 'reserva.cambio_entretanto']).toContain(pasa.json?.codigo);
    expect(await estadoDe(queda.habitacion)).toBe('sucia');
    expect(await estadoDe(x.a)).toBe('sucia');
  }
});

it('cancelarla: quien está adentro no se cancela, y el cambio queda', async () => {
  for (let i = 0; i < 4; i += 1) {
    const x = await h.adentro(alguien(), 0);
    const { pasa, otro, queda } = await cruce(i, x, () => cancelar(alguien(), x.id));
    expect([pasa.estado, otro.estado]).toEqual([200, 409]);
    expect(queda.dejadas).toEqual([]);
  }
});

it('contra quien vuelve o quien llega a esa habitación: nunca los dos adentro', async () => {
  const salen = await quienesSalen(await como('dueno'), 16);
  for (let i = 0; i < 12; i += 1) {
    const otra = await salen.pagada(alguien());
    const salidaId = await salio(alguien(), otra.id);
    await limpias([otra.habitacionId]);
    const x = await h.adentro(alguien(), -1, 1);
    let lo = () => volver(alguien(), otra.id, salidaId);
    if (i % 2) {
      const noche = { habitacionId: otra.habitacionId, entrada: dia(0), salida: dia(1) };
      const { p } = await vendida(alguien(), salen.tipoId, { ...noche, totalVisto: '120000.00' });
      lo = () => llegar(alguien(), p.reservaId, pedido());
    }
    const [pasa, r] = await Promise.all([
      esperar((i % 4) * 2).then(() => pasar(alguien(), x.id, otra.habitacionId)),
      esperar((i * 7) % 5).then(lo),
    ]);
    expect([pasa.estado, r.estado].sort(), `${pasa.texto} ${r.texto}`).toEqual([200, 409]);
    expect((await estancia(x.id)).dejadas).toEqual(pasa.estado === 200 ? [tramo(x.a, -1, 0)] : []);
  }
  await enOrden();
});

it('después de deshacer y volver a recibirlo sigue en la nueva, con lo que durmió anotado', async () => {
  const x = await h.adentro(alguien());
  const c = h.libre();
  sinFuga(await pasar(alguien(), x.id, c), 200, 'pasar');
  sinFuga(await deshacer(alguien(), x.id, x.llegadaId), 200, 'deshacer');
  await alojada(alguien(), x.id, { versionVista: 4, yaEstaba: true });
  expect(await estancia(x.id)).toMatchObject({
    ...{ habitacion: c, desde: dia(0), dejadas: [tramo(x.a, -1, 0)] },
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FALLO_DEL_SERVIDOR);
});
