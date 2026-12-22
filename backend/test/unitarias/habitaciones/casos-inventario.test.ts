import { beforeEach, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ConsultarInventario } from '../../../src/modulos/habitaciones/aplicacion/consultar-inventario';
import { GestionarHabitaciones } from '../../../src/modulos/habitaciones/aplicacion/gestionar-habitaciones';
import { GestionarPisos } from '../../../src/modulos/habitaciones/aplicacion/gestionar-pisos';
import { GestionarTipos } from '../../../src/modulos/habitaciones/aplicacion/gestionar-tipos';
import { habitacion, inventarioEnMemoria, piso, tipo, uuid } from './inventario-en-memoria';

/** Casos de uso del inventario (#65): qué se guarda y qué eventos quedan. */
const quien = {
  cuentaId: uuid(900),
  empresaId: uuid(901),
  acceso: { sedeActivaId: uuid(902), sedes: [{ sedeId: uuid(902) }] },
} as unknown as Solicitante;
const reloj = { ahora: () => new Date('2026-12-22T12:00:00Z') };
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

let m: ReturnType<typeof inventarioEnMemoria>;
let habitaciones: GestionarHabitaciones;
let pisos: GestionarPisos;
let tipos: GestionarTipos;
beforeEach(() => {
  m = inventarioEnMemoria({ tipos: [tipo(1)] });
  habitaciones = new GestionarHabitaciones(m.repositorio, reloj);
  pisos = new GestionarPisos(m.repositorio, reloj);
  tipos = new GestionarTipos(m.repositorio, reloj);
});

const lote = {
  tipoId: uuid(1),
  piso: { pisoId: uuid(50), nombre: 'Piso 1' },
  habitaciones: [
    { habitacionId: uuid(110), numero: '110' },
    { habitacionId: uuid(102), numero: '102' },
  ],
};

describe('inventario de la sede', () => {
  it('agrega el piso y sus habitaciones una sola vez, y se leen en orden', async () => {
    expect(codigo(await habitaciones.agregar(quien, lote))).toBe('ok');
    expect(codigo(await habitaciones.agregar(quien, lote))).toBe('ok');
    expect(m.tipos()).toEqual(['habitaciones.piso-creado', 'habitaciones.creadas']);
    const leido = await new ConsultarInventario(m.repositorio).ejecutar(quien);
    expect(leido.pisos).toEqual([piso(50, 'Piso 1')]);
    expect(leido.habitaciones.map((h) => h.numero)).toEqual(['102', '110']);
  });

  it('pisos y tipos se leen en orden natural: el 2 antes del 10', async () => {
    const otro = inventarioEnMemoria({
      pisos: [piso(10, 'Piso 10'), piso(2, 'Piso 2')],
      tipos: [
        { ...tipo(1), nombre: 'Suite' },
        { ...tipo(2), nombre: 'Doble' },
      ],
    });
    const leido = await new ConsultarInventario(otro.repositorio).ejecutar(quien);
    expect(leido.pisos.map((p) => p.nombre)).toEqual(['Piso 2', 'Piso 10']);
    expect(leido.tipos.map((x) => x.nombre)).toEqual(['Doble', 'Suite']);
  });

  it('editar, desactivar, reactivar y eliminar dejan un evento solo si algo cambia', async () => {
    await habitaciones.agregar(quien, { ...lote, piso: null });
    m.eventos.length = 0;
    const id = uuid(102);
    await habitaciones.editar(quien, id, { numero: '102' });
    await habitaciones.cambiarEstado(quien, id, 'activa');
    expect(m.tipos()).toEqual([]);
    await habitaciones.editar(quien, id, { numero: '103' });
    await habitaciones.cambiarEstado(quien, id, 'inactiva');
    await habitaciones.cambiarEstado(quien, id, 'activa');
    await habitaciones.eliminar(quien, id);
    expect(m.tipos()).toEqual(
      ['actualizada', 'desactivada', 'reactivada', 'eliminada'].map((x) => `habitaciones.${x}`),
    );
    expect(m.eventos[3]?.carga).toEqual({ habitacionId: id, numero: '103' });
    for (const r of [
      await habitaciones.editar(quien, id, {}),
      await habitaciones.cambiarEstado(quien, id, 'activa'),
      await habitaciones.eliminar(quien, id),
    ]) {
      expect(codigo(r)).toBe('habitacion.no_encontrada');
    }
  });

  it('un piso o un tipo con habitaciones, aun inactivas, no se elimina', async () => {
    m = inventarioEnMemoria({
      pisos: [piso(50), piso(51)],
      tipos: [tipo(1), tipo(2)],
      habitaciones: [habitacion(7, { pisoId: uuid(50), estado: 'inactiva' })],
    });
    pisos = new GestionarPisos(m.repositorio, reloj);
    tipos = new GestionarTipos(m.repositorio, reloj);
    expect(codigo(await pisos.eliminar(quien, uuid(50)))).toBe('piso.con_habitaciones');
    expect(codigo(await tipos.eliminar(quien, uuid(1)))).toBe('tipo_habitacion.con_habitaciones');
    expect(codigo(await pisos.eliminar(quien, uuid(51)))).toBe('ok');
    expect(codigo(await tipos.eliminar(quien, uuid(2)))).toBe('ok');
    expect(codigo(await pisos.eliminar(quien, uuid(51)))).toBe('piso.no_encontrado');
    expect(codigo(await tipos.eliminar(quien, uuid(2)))).toBe('tipo_habitacion.no_encontrado');
    expect(m.tipos()).toEqual(['habitaciones.piso-eliminado', 'habitaciones.tipo-eliminado']);
  });

  it('renombra pisos y edita tipos sin repetir eventos', async () => {
    await habitaciones.agregar(quien, lote);
    m.eventos.length = 0;
    expect(codigo(await pisos.renombrar(quien, uuid(50), 'Piso 1'))).toBe('ok');
    expect(codigo(await pisos.renombrar(quien, uuid(50), ' '))).toBe('piso.nombre_invalido');
    expect(codigo(await pisos.renombrar(quien, uuid(9), 'Mirador'))).toBe('piso.no_encontrado');
    expect(await pisos.renombrar(quien, uuid(50), ' Mirador ')).toMatchObject({
      valor: { nombre: 'Mirador' },
    });
    expect(codigo(await tipos.crear(quien, tipo(3)))).toBe('ok');
    expect(codigo(await tipos.crear(quien, tipo(3)))).toBe('ok');
    expect(codigo(await tipos.editar(quien, uuid(3), { capacidad: 2 }))).toBe('ok');
    expect(codigo(await tipos.editar(quien, uuid(3), { capacidad: 0 }))).toBe(
      'tipo_habitacion.capacidad_invalida',
    );
    expect(codigo(await tipos.editar(quien, uuid(9), {}))).toBe('tipo_habitacion.no_encontrado');
    expect(await tipos.editar(quien, uuid(3), { capacidad: 4 })).toMatchObject({
      valor: { capacidad: 4, nombre: 'Tipo 3' },
    });
    expect(m.tipos()).toEqual(
      ['piso-actualizado', 'tipo-creado', 'tipo-actualizado'].map((x) => `habitaciones.${x}`),
    );
  });
});
