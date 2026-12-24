import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apartar, guardado, liberar, pedidoBloqueo, plazo } from './apoyo-bloqueos';
import { cancelar, cuerpo, limpiar, mover } from './apoyo-cambios';
import {
  confirmado,
  confirmar,
  enBase,
  integros,
  lote,
  niega,
  pedidoDe,
  sinFuga,
} from './apoyo-confirmar';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { agregar, porTurnos } from './apoyo-grupos';
import { estados, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Confirmar a la vez que otros confirman, liberan, prorrogan, venden o apagan (#93): cada habitación, un solo dueño. */
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let tipo: TipoSembrado;
const quien = porTurnos(() => personal);

usarIpsDesde(15104);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  tipo = await enVenta(dueno, 40);
  personal = await recepcionistas(24);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Los 503 son la cola llena: reintentables y sin efecto. */
const soloEstos = (rs: readonly Respuesta[], permitidos: readonly number[]) => {
  for (const r of rs) {
    expect(permitidos, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
};

describe('dos personas confirmando', () => {
  it('ocho piden una de cinco: cinco sí, tres no', async () => {
    const l = await lote(quien(), tipo.tipoId, 5);
    const rs = await Promise.all(veces(8, () => confirmar(quien(), l)));
    soloEstos(rs, [201, 409]);
    expect(estados(rs)).toEqual({ 201: 5, 409: 3 });
    expect(await enBase(l.bloqueoId)).toMatchObject({ soltado: true, apartadas: [] });
    await integros();
  });

  it('el lote completo dos veces a la vez, y una parte: gana uno entero', async () => {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const l = await lote(quien(), tipo.tipoId, 2);
      const rs = await Promise.all([2, 2, 1].map((n) => confirmar(quien(), l, n)));
      expect(estados(rs)).toEqual({ 201: 1, 409: 2 });
    }
  });

  it('el mismo envío doce veces a la vez: una venta', async () => {
    const l = await lote(quien(), tipo.tipoId, 3);
    const p = pedidoDe(l, 2);
    const rs = await Promise.all(veces(12, () => agregar(quien(), l.grupoId, p)));
    expect(estados(rs)).toEqual({ 201: 12 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect((await enBase(l.bloqueoId)).confirmadas).toHaveLength(2);
  });
});

describe('contra otra cosa', () => {
  it('liberar: o se venden las dos, o vuelven las dos a la venta', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const l = await lote(quien(), tipo.tipoId, 2);
      const [venta, suelta] = await Promise.all([
        esperar(vuelta % 3).then(() => confirmar(quien(), l, 2)),
        liberar(quien(), l.bloqueoId),
      ]);
      sinFuga(suelta, 200, 'liberar');
      if (venta.estado !== 201) niega(venta, 409, 'bloqueo.ya_liberado');
      const { soltado, confirmadas } = await enBase(l.bloqueoId);
      expect([soltado, confirmadas.length]).toEqual([true, venta.estado === 201 ? 2 : 0]);
    }
    await integros();
  });

  it('prorrogar o acortar: el lote cerrado no vuelve a abrirse', async () => {
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const l = await lote(quien(), tipo.tipoId);
      const [venta, ...plazos] = await Promise.all([
        esperar(vuelta).then(() => confirmar(quien(), l)),
        plazo(quien(), l.bloqueoId, dia(8)),
        esperar(3).then(() => plazo(quien(), l.bloqueoId, dia(2))),
      ]);
      sinFuga(venta, 201, 'confirmar');
      soloEstos(plazos, [200, 409]);
      expect((await guardado(l.bloqueoId))?.soltado).toBe(true);
    }
  });

  it('quien compra suelta, aparta o mueve la suya ahí: nunca la que se confirma', async () => {
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const unico = await enVenta(dueno, 1);
      const { p } = await vendida(quien(), tipo.tipoId);
      const l = await lote(quien(), unico.tipoId);
      const [venta, ...otros] = await Promise.all([
        esperar(vuelta).then(() => confirmar(quien(), l)),
        ...veces(3, () => reservar(quien(), pedido(unico.tipoId))),
        apartar(quien(), pedidoBloqueo(unico.tipoId)),
        mover(quien(), p.reservaId, cuerpo(unico.ids[0] ?? '')),
      ]);
      sinFuga(venta, 201, 'confirmar');
      expect(estados(otros)).toEqual({ 409: 5 });
    }
    await integros();
  });

  it('liberar y comprar a la vez que se confirma: un solo dueño', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const unico = await enVenta(dueno, 1);
      const l = await lote(quien(), unico.tipoId);
      const [suelta, ...rs] = await Promise.all([
        liberar(quien(), l.bloqueoId),
        esperar(vuelta).then(() => confirmar(quien(), l)),
        ...veces(3, (i) => esperar(i * 3).then(() => reservar(quien(), pedido(unico.tipoId)))),
      ]);
      sinFuga(suelta, 200, 'liberar');
      soloEstos(rs, [201, 409]);
      expect(rs.filter((r) => r.estado === 201).length).toBeLessThanOrEqual(1);
    }
    await integros();
  });

  it('desactivar la habitación: siempre se vende y nunca se apaga', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const unico = await enVenta(dueno, 1);
      const l = await lote(quien(), unico.tipoId);
      const [venta, ...apagar] = await Promise.all([
        confirmar(quien(), l),
        ...veces(3, (i) =>
          esperar(i * vuelta).then(() =>
            dueno('POST', `${HABITACIONES}/${unico.ids[0]}/desactivar`),
          ),
        ),
      ]);
      sinFuga(venta, 201, 'confirmar');
      expect(estados(apagar)).toEqual({ 409: 3 });
    }
  });

  it('cancelar la confirmada mientras se confirma otra y alguien compra: sin cruces', async () => {
    const dos = await enVenta(dueno, 2);
    const l = await lote(quien(), dos.tipoId, 2);
    const { ids } = await confirmado(quien(), l);
    const [cancelada, segunda, ...ventas] = await Promise.all([
      cancelar(quien(), ids[0] ?? ''),
      confirmar(quien(), l),
      ...veces(4, (i) => esperar(i * 4).then(() => reservar(quien(), pedido(dos.tipoId)))),
    ]);
    sinFuga(cancelada, 200, 'cancelar');
    sinFuga(segunda, 201, 'la otra');
    soloEstos(ventas, [201, 409]);
    expect(ventas.filter((r) => r.estado === 201).length).toBeLessThanOrEqual(1);
  });
});

it('ninguna carrera dejó dobles dueños, lotes a medias ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
