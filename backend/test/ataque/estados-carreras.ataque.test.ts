import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { tipoCon } from './apoyo-disponibilidad';
import {
  cambiosDe,
  cuadran,
  dejar,
  type Estado,
  FUGA_ESTADOS,
  guardado,
  marcar,
  personalCon,
  sinRastro,
  tablero,
} from './apoyo-estados';
import { consultar, estados, FUGA, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles, sedeNueva, SEDES } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Marcar a la vez (#81): dos personas, reintentos, y mientras la habitación o la sede cambian. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let admin: Llamar;

usarIpsDesde(42);
beforeAll(async () => {
  await restaurarHoteles();
  admin = await como('administrador');
  personal = [];
  for (let i = 0; i < 4; i += 1) personal.push(await personalCon('ama-de-llaves'));
});
beforeEach(async () => {
  // Cada caso con su cupo: 60 cambios por minuto y cuenta.
  admin = await como('administrador');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const quien = (i: number): Llamar => personal[i % personal.length]!.llamar;
const nueva = async (): Promise<string> => (await tipoCon(admin, 1)).ids[0]!;
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const solo = (rs: readonly Respuesta[], permitidos: readonly number[]): void => {
  for (const r of rs) {
    expect(permitidos, r.texto).toContain(r.estado);
    expect(r.texto).not.toMatch(FUGA);
    expect(r.texto).not.toMatch(FUGA_ESTADOS);
  }
};

describe('la misma habitación a la vez', () => {
  it('veinte veces lo mismo: todas 204, un solo evento y una fila', async () => {
    const id = await nueva();
    const rs = await Promise.all(veces(20, (i) => marcar(quien(i), id, 'limpia')));
    expect(estados(rs)).toEqual({ 204: 20 });
    expect(await cambiosDe(id)).toEqual([{ anterior: 'sucia', nuevo: 'limpia' }]);
    expect(await guardado(id)).toBe('limpia');
  });

  it('tres destinos distintos desde lo mismo: gana uno y los demás reciben 409 sin decir quién', async () => {
    const id = await nueva();
    const destinos: Estado[] = ['limpia', 'inspeccionada', 'fuera-de-servicio'];
    const rs = await Promise.all(veces(24, (i) => marcar(quien(i), id, destinos[i % 3]!)));
    expect(estados(rs)).toEqual({ 204: 8, 409: 16 });
    for (const r of rs.filter((x) => x.estado === 409)) {
      expect(r.json?.codigo).toBe('habitacion.estado_cambio');
      expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    }
    const cambios = await cambiosDe(id);
    expect(cambios).toHaveLength(1);
    cuadran(cambios, (await guardado(id))!);
  });

  it('idas y vueltas cruzadas: los eventos cuadran con lo que quedó, sin cambios perdidos', async () => {
    const id = await nueva();
    const pasos: [Estado, Estado][] = [
      ['limpia', 'sucia'],
      ['inspeccionada', 'limpia'],
      ['sucia', 'inspeccionada'],
      ['sucia', 'limpia'],
    ];
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const rs = await Promise.all(veces(16, (i) => marcar(quien(i), id, ...pasos[i % 4]!)));
      solo(rs, [204, 409]);
    }
    const cambios = await cambiosDe(id);
    expect(cambios.length).toBeGreaterThan(0);
    cuadran(cambios, (await guardado(id))!);
  });
});

describe('mientras cambia el inventario', () => {
  it('desactivar y reactivar: nunca 500, y reactivada no queda limpia sin que alguien la marcara', async () => {
    for (let ronda = 0; ronda < 4; ronda += 1) {
      const id = await nueva();
      await dejar(quien(ronda), id, 'inspeccionada');
      const rs = await Promise.all([
        admin('POST', `${HABITACIONES}/${id}/desactivar`),
        ...veces(4, (i) => marcar(quien(i), id, 'limpia', 'inspeccionada')),
      ]);
      expect(rs[0].estado).toBe(204);
      solo(rs.slice(1), [204, 409]);
      const inactiva = await marcar(quien(0), id, 'sucia', 'limpia');
      expect(inactiva.json?.codigo).toBe('habitacion.inactiva');
      expect((await tablero(quien(0)))[id]).toBeUndefined();
      const vuelta = await Promise.all([
        admin('POST', `${HABITACIONES}/${id}/reactivar`),
        ...veces(3, (i) => marcar(quien(i), id, 'fuera-de-servicio')),
      ]);
      solo(vuelta, [204, 409]);
      expect(['sucia', 'fuera-de-servicio']).toContain((await tablero(quien(0)))[id]);
    }
  });

  it('eliminar: 204 o 404, y no queda estado huérfano ni evento después de eliminada', async () => {
    for (let ronda = 0; ronda < 5; ronda += 1) {
      const id = await nueva();
      const rs = await Promise.all([
        marcar(quien(0), id, 'limpia'),
        admin('DELETE', `${HABITACIONES}/${id}`),
        marcar(quien(1), id, 'fuera-de-servicio'),
        marcar(quien(2), id, 'inspeccionada'),
      ]);
      expect(rs[1].estado, rs[1].texto).toBe(204);
      solo(rs, [204, 404, 409]);
      expect(await guardado(id)).toBeUndefined();
      const logradas = [rs[0], rs[2], rs[3]].filter((r) => r.estado === 204).length;
      expect(await cambiosDe(id)).toHaveLength(logradas);
      expect((await marcar(quien(3), id, 'sucia')).estado).toBe(404);
    }
  });

  it('editar, agregar y marcar varias a la vez: nada se interbloquea', async () => {
    const { ids, tipoId } = await tipoCon(admin, 6);
    const rs = await Promise.all([
      ...ids.map((id, i) =>
        admin('PATCH', `${HABITACIONES}/${id}`, { numero: `E${i}-${id.slice(0, 4)}` }),
      ),
      ...ids.map((id, i) => marcar(quien(i), id, 'limpia')),
      ...[...ids].reverse().map((id, i) => marcar(quien(i), id, 'fuera-de-servicio')),
      admin('PATCH', `/api/v1/tipos-habitacion/${tipoId}`, { capacidad: 3 }),
    ]);
    solo(rs, [200, 204, 409]);
    expect(rs.slice(0, 6).map((r) => r.estado)).toEqual(veces(6, () => 200));
    for (const id of ids) expect(await cambiosDe(id)).toHaveLength(1);
  });

  it('desactivar la sede mientras se marca: sin 500 y, ya inactiva, nadie cambia nada', async () => {
    const dueno = await como('dueno');
    const sede = await sedeNueva(dueno);
    const alli = await como('dueno', 'hotelA', sede);
    const { ids } = await tipoCon(alli, 6);
    const [apagada, ...rs] = await Promise.all([
      dueno('POST', `${SEDES}/${sede}/desactivar`),
      ...ids.map((id) => marcar(alli, id, 'limpia')),
    ]);
    expect(apagada.estado, apagada.texto).toBeLessThan(300);
    solo(rs, [204, 403, 409]);
    const despues = await marcar(
      alli,
      ids[0]!,
      'fuera-de-servicio',
      (await guardado(ids[0]!)) ?? 'sucia',
    );
    sinRastro(despues, 403, 'sede inactiva');
  });
});

describe('después de todas las carreras', () => {
  it('ni interbloqueos, ni errores, ni SQL en el registro', async () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_ESTADOS);
    expect(registro).not.toMatch(/"level":(50|60)/);
    const sueltas = await consultar(
      `SELECT 1 FROM estados_habitacion e LEFT JOIN habitaciones h
          ON h.empresa_id = e.empresa_id AND h.sede_id = e.sede_id AND h.id = e.habitacion_id
        WHERE e.empresa_id = $1 AND h.id IS NULL`,
      [hotelA.empresaId],
    );
    expect(sueltas).toEqual([]);
  });
});
