import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  AMENIDADES,
  type Camas,
  CLASES_CAMA,
} from '../../src/modulos/habitaciones/dominio/inventario';
import {
  codigo,
  consultar,
  eventos,
  habitaciones,
  type Hotel,
  hotelNuevo,
  lote,
  pisos,
  s,
  tipoNuevo,
  tipos,
} from './apoyo-habitaciones';

/** El inventario sobre la base real (#65): RLS, bloqueo por sede y choques traducidos. */
let hotel: Hotel;
let tipoId = '';
beforeAll(async () => {
  hotel = await hotelNuevo();
  const t = tipoNuevo('Matrimonial');
  tipoId = t.tipoId;
  expect(codigo(await tipos.crear(hotel.centro, t))).toBe('ok');
});

describe('inventario en PostgreSQL', () => {
  it('la base acepta todas las clases de cama y amenidades del dominio, y las devuelve igual', async () => {
    const camas = Object.fromEntries(CLASES_CAMA.map((c) => [c, 1])) as Camas;
    const completo = { ...tipoNuevo('Completo', camas), amenidades: AMENIDADES };
    expect(codigo(await tipos.crear(hotel.centro, completo))).toBe('ok');
    const { tipos: leidos } = await consultar.ejecutar(hotel.centro);
    expect(leidos.find((t) => t.tipoId === completo.tipoId)).toEqual(completo);
    const editado = await tipos.editar(hotel.centro, completo.tipoId, {
      camas: { king: 2 },
      amenidades: ['vista'],
      capacidad: 4,
    });
    expect(editado.ok && editado.valor).toMatchObject({ camas: { king: 2 }, capacidad: 4 });
    expect(codigo(await tipos.eliminar(hotel.centro, completo.tipoId))).toBe('ok');
  });

  it('agrega 50 con su piso en una transacción; el reintento no repite filas ni eventos', async () => {
    const h = await hotelNuevo();
    const t = tipoNuevo();
    await tipos.crear(h.centro, t);
    const numeros = Array.from({ length: 50 }, (_, i) => String(101 + i));
    const l = lote(t.tipoId, numeros, { pisoId: randomUUID(), nombre: 'Piso 1' });
    expect(codigo(await habitaciones.agregar(h.centro, l))).toBe('ok');
    expect(codigo(await habitaciones.agregar(h.centro, l))).toBe('ok');
    const leido = await consultar.ejecutar(h.centro);
    expect(leido.habitaciones.map((x) => x.numero)).toEqual(numeros);
    expect((await eventos(h.empresaId)).sort()).toEqual([
      'habitaciones.creadas',
      'habitaciones.piso-creado',
      'habitaciones.tipo-creado',
    ]);
  });

  it('el dueño solo ve y cambia la sede en la que está, aunque pueda entrar a las dos', async () => {
    const l = lote(tipoId, ['S1']);
    const id = l.habitaciones[0]!.habitacionId;
    expect(codigo(await habitaciones.agregar(hotel.centro, l))).toBe('ok');
    expect(await consultar.ejecutar(hotel.playa)).toEqual({
      pisos: [],
      tipos: [],
      habitaciones: [],
    });
    expect(codigo(await habitaciones.eliminar(hotel.playa, id))).toBe('habitacion.no_encontrada');
    expect(codigo(await habitaciones.agregar(hotel.playa, lote(tipoId, ['S1'])))).toBe(
      'habitacion.tipo_invalido',
    );
    // El mismo id en otra sede de la empresa choca en la base y vuelve como error, no como 500.
    const deAlla = tipoNuevo();
    await tipos.crear(hotel.playa, deAlla);
    expect(codigo(await habitaciones.agregar(hotel.playa, { ...l, tipoId: deAlla.tipoId }))).toBe(
      'habitacion.id_en_uso',
    );
    expect(codigo(await tipos.crear(hotel.playa, { ...tipoNuevo(), tipoId }))).toBe(
      'tipo_habitacion.id_en_uso',
    );
  });

  it('si algo falla a mitad del lote, no queda ni el piso', async () => {
    const usado = lote(tipoId, ['F1']);
    await habitaciones.agregar(hotel.centro, usado);
    const deAlla = tipoNuevo();
    await tipos.crear(hotel.playa, deAlla);
    const l = lote(deAlla.tipoId, ['F2', 'F3'], { pisoId: randomUUID(), nombre: 'Fantasma' });
    const choca = {
      ...l,
      habitaciones: [l.habitaciones[0]!, { ...usado.habitaciones[0]!, numero: 'F3' }],
    };
    expect(codigo(await habitaciones.agregar(hotel.playa, choca))).toBe('habitacion.id_en_uso');
    const leido = await consultar.ejecutar(hotel.playa);
    expect([leido.pisos, leido.habitaciones]).toEqual([[], []]);
  });

  it('veinte personas creando la misma habitación a la vez: una gana y las demás lo saben', async () => {
    const r = await Promise.all(
      Array.from({ length: 20 }, () => habitaciones.agregar(hotel.centro, lote(tipoId, ['C1']))),
    );
    const codigos = r.map(codigo);
    expect(codigos.filter((c) => c === 'ok')).toHaveLength(1);
    expect(codigos.filter((c) => c === 'habitacion.numero_repetido')).toHaveLength(19);
  });

  it('eliminar un piso mientras se le agregan habitaciones nunca deja una huérfana', async () => {
    for (let i = 0; i < 5; i++) {
      const pisoId = randomUUID();
      const primera = lote(tipoId, [`H${i}`], { pisoId, nombre: `Carrera ${i}` });
      await habitaciones.agregar(hotel.centro, primera);
      await habitaciones.eliminar(hotel.centro, primera.habitaciones[0]!.habitacionId);
      const [borrado, agregado] = await Promise.all([
        pisos.eliminar(hotel.centro, pisoId),
        habitaciones.agregar(hotel.centro, lote(tipoId, [`H${i}`], { pisoId })),
      ]);
      expect([
        ['ok', 'habitacion.piso_invalido'],
        ['piso.con_habitaciones', 'ok'],
      ]).toContainEqual([codigo(borrado), codigo(agregado)]);
    }
  });

  it('una habitación con historia no se elimina: la llave foránea de otra tabla lo impide', async () => {
    const l = lote(tipoId, ['K1']);
    const id = l.habitaciones[0]!.habitacionId;
    await habitaciones.agregar(hotel.centro, l);
    await s.admin.pool.query(`
      CREATE TABLE prueba_historia (empresa_id uuid, sede_id uuid, habitacion_id uuid,
        FOREIGN KEY (empresa_id, sede_id, habitacion_id) REFERENCES habitaciones (empresa_id, sede_id, id))`);
    try {
      await s.admin.pool.query(
        'INSERT INTO prueba_historia SELECT empresa_id, sede_id, id FROM habitaciones WHERE id = $1',
        [id],
      );
      expect(codigo(await habitaciones.eliminar(hotel.centro, id))).toBe('habitacion.con_historia');
      expect(codigo(await habitaciones.cambiarEstado(hotel.centro, id, 'inactiva'))).toBe('ok');
    } finally {
      await s.admin.pool.query('DROP TABLE prueba_historia');
    }
    expect(codigo(await habitaciones.eliminar(hotel.centro, id))).toBe('ok');
  });

  it('renombrar un piso y mover habitaciones entre pisos', async () => {
    const pisoId = randomUUID();
    const l = lote(tipoId, ['M1'], { pisoId, nombre: 'Mirador' });
    const id = l.habitaciones[0]!.habitacionId;
    await habitaciones.agregar(hotel.centro, l);
    expect(codigo(await pisos.eliminar(hotel.centro, pisoId))).toBe('piso.con_habitaciones');
    expect(codigo(await pisos.renombrar(hotel.centro, pisoId, 'Terraza'))).toBe('ok');
    expect(codigo(await habitaciones.editar(hotel.centro, id, { pisoId: null }))).toBe('ok');
    expect(codigo(await pisos.eliminar(hotel.centro, pisoId))).toBe('ok');
  });

  it('la base también frena un tipo con más de 20 camas, aunque cada clase quepa', async () => {
    const poner = (camas: Camas) =>
      s.admin.pool.query('UPDATE tipos_habitacion SET camas = $2 WHERE id = $1', [
        tipoId,
        JSON.stringify(camas),
      ]);
    await expect(poner({ doble: 10, sencilla: 10, king: 1 })).rejects.toMatchObject({
      constraint: 'tipos_habitacion_total_camas',
    });
    await poner({ doble: 10, sencilla: 10 });
  });

  it('una sede ocupada no frena a la otra', async () => {
    const enPlaya = tipoNuevo('Playera', { doble: 1 });
    const cliente = await s.admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `habitaciones:${hotel.empresaId}:${hotel.centro.acceso.sedeActivaId}`,
      ]);
      const esperando = habitaciones.agregar(hotel.centro, lote(tipoId, ['Z1']));
      expect(codigo(await tipos.crear(hotel.playa, enPlaya))).toBe('ok');
      await cliente.query('ROLLBACK');
      expect(codigo(await esperando)).toBe('ok');
    } finally {
      cliente.release();
    }
  });
});
