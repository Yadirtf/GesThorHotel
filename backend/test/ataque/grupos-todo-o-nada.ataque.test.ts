import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { limpiar } from './apoyo-cambios';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  habitaciones,
  integros,
  niega,
  pedidoGrupo,
  porTurnos,
  reservasEn,
  sinFuga,
  sinVender,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import { registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes } from './apoyo-huespedes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Un grupo se vende entero o no se vende (#93): cupo, capacidad, precio y total dicho. */
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let chico: TipoSembrado;
const quien = porTurnos(() => personal);

usarIpsDesde(11264);
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  tipo = await enVenta(await como('dueno'), 30);
  chico = await enVenta(await como('dueno'), 3);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

describe('todo o nada', () => {
  it('si no alcanza un tipo, no se vende ninguno, y dice cuántas quedan', () =>
    sinVender(async () => {
      const mezcla = [...habitaciones(tipo.tipoId, 2), ...habitaciones(chico.tipoId, 4)];
      const r = await crear(quien(), pedidoGrupo(mezcla));
      niega(r, 409, 'grupo.sin_cupo');
      expect(r.json?.mensaje).toBe(
        `De ${chico.nombre} solo quedan 3 y pediste 4. No se reservó ninguna`,
      );
    }));

  it('si una no cabe o no tiene precio, ninguna', async () => {
    const sinPrecio = await tipoCon(await como('dueno'), 2);
    await sinVender(async () => {
      const [a, b] = habitaciones(tipo.tipoId, 2);
      const llena = await crear(quien(), pedidoGrupo([a, { ...b, personas: 3 }]));
      sinFuga(llena, 400, 'no caben');
      const r = await crear(quien(), pedidoGrupo([a, ...habitaciones(sinPrecio.tipoId, 1)]));
      expect([400, 409], r.texto).toContain(r.estado);
      expect(r.json?.codigo).toBe('estadia.sin_precio');
    });
  });

  it('un total falso, el de una sola o el de otras noches: 409, también al agregar', async () => {
    const { p } = await vendido(quien(), tipo.tipoId);
    await sinVender(async () => {
      for (const totalVisto of ['0.00', '1.00', '240000.00', '479999.99', '48000000.00']) {
        const cuerpo = venta(habitaciones(tipo.tipoId, 2), { totalVisto });
        const r = await crear(quien(), { ...pedidoGrupo([]), ...cuerpo });
        niega(r, 409, 'reserva.precio_cambio', totalVisto);
        niega(await agregar(quien(), p.grupoId, cuerpo), 409, 'reserva.precio_cambio', totalVisto);
      }
    });
    expect(reservasEn(await ver(quien(), p.grupoId))).toHaveLength(2);
  });
});

it('al final no queda nada a medias ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
