import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  apartadasEn,
  apartado,
  apartar,
  eventosDe,
  guardado,
  integros,
  liberar,
  masPara,
  pedidoBloqueo,
  plazo,
  sinFuga,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { porTurnos } from './apoyo-grupos';
import { consultar, estados, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Prorrogar, liberar, repetir y llenar el mismo bloqueo a la vez (#93): ni revive, ni se aparta dos veces. */
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
const quien = porTurnos(() => personal);

usarIpsDesde(13824);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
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

describe('sobre lo mismo', () => {
  let tipo: TipoSembrado;
  beforeAll(async () => {
    tipo = await enVenta(dueno, 40);
  });

  it('liberar mientras otros la compran: se vende una sola vez', async () => {
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const { tipoId } = await enVenta(dueno, 1);
      const { p } = await apartado(quien(), tipoId);
      const [suelta, ...ventas] = await Promise.all([
        liberar(quien(), p.bloqueoId),
        ...veces(3, (i) => esperar(i * 3).then(() => reservar(quien(), pedido(tipoId)))),
        esperar(4).then(() => apartar(quien(), pedidoBloqueo(tipoId))),
      ]);
      sinFuga(suelta, 200, 'liberar');
      soloEstos(ventas, [201, 409]);
      expect(ventas.filter((r) => r.estado === 201).length).toBeLessThanOrEqual(1);
    }
    await integros();
  });

  it('acortar y liberar a la vez: liberado una vez, y nunca revive', async () => {
    const { p } = await apartado(quien(), tipo.tipoId, 2);
    const rs = await Promise.all(
      veces(12, (i) =>
        i % 2 ? liberar(quien(), p.bloqueoId) : plazo(quien(), p.bloqueoId, dia(3)),
      ),
    );
    soloEstos(rs, [200, 409]);
    expect((await guardado(p.bloqueoId))?.soltado).toBe(true);
    const tipos = (await eventosDe(p.bloqueoId)).map((e) => e.tipo);
    expect(tipos.filter((t) => t === 'reservas.apartadas-liberadas')).toHaveLength(1);
    expect(tipos.length).toBeLessThanOrEqual(3);
  });

  it('alargar y liberar a la vez: ni error del servidor ni bloqueo revivido', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    const rs = await Promise.all(
      veces(8, (i) =>
        i % 2 ? liberar(quien(), p.bloqueoId) : plazo(quien(), p.bloqueoId, dia(8)),
      ),
    );
    soloEstos(rs, [200, 409]);
    expect((await guardado(p.bloqueoId))?.soltado).toBe(true);
  });

  it('dos fechas distintas a la vez: queda una y la otra se entera', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    const rs = await Promise.all([1, 2, 3, 4].map((n) => plazo(quien(), p.bloqueoId, dia(n))));
    expect(estados(rs)).toEqual({ 200: 1, 409: 3 });
    const gano = rs.find((r) => r.estado === 200);
    expect(gano && apartadasEn(gano)[0]?.hasta).toBe((await guardado(p.bloqueoId))?.hasta);
  });

  it('el mismo envío quince veces a la vez: se aparta una', async () => {
    const p = pedidoBloqueo(tipo.tipoId, 3);
    const rs = await Promise.all(veces(15, () => apartar(quien(), p)));
    expect(estados(rs)).toEqual({ 201: 15 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect((await guardado(p.bloqueoId))?.habitaciones).toBe(3);
  });

  it('apartar mientras apagan la habitación: apartada o apagada, no las dos', async () => {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const { tipoId, ids } = await enVenta(dueno, 1);
      await Promise.all([
        esperar(vuelta).then(() => apartar(quien(), pedidoBloqueo(tipoId))),
        dueno('POST', `${HABITACIONES}/${ids[0]}/desactivar`),
      ]);
      const mal = await consultar(
        `SELECT 1 FROM habitaciones h JOIN habitaciones_apartadas a ON a.habitacion_id = h.id
          WHERE h.id = $1 AND h.estado <> 'activa'`,
        [ids[0]],
      );
      expect(mal).toEqual([]);
    }
  });

  it('veinticuatro envíos a un grupo, de a doce a la vez: 20 y ni uno más', async () => {
    const { p } = await apartado(quien(), tipo.tipoId);
    const oleada = () =>
      Promise.all(veces(12, () => apartar(quien(), masPara(p.grupoId, tipo.tipoId))));
    const rs = [...(await oleada()), ...(await oleada())];
    expect(estados(rs)).toEqual({ 201: 19, 409: 5 });
  });
});

it('ninguna carrera dejó dobles dueños, bloqueos a medias ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
