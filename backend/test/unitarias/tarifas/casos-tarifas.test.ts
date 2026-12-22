import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CambiarTarifasBase } from '../../../src/modulos/tarifas/aplicacion/cambiar-tarifas-base';
import { ConsultarTarifas } from '../../../src/modulos/tarifas/aplicacion/consultar-tarifas';
import { GestionarTemporadas } from '../../../src/modulos/tarifas/aplicacion/gestionar-temporadas';
import { precio, tarifasEnMemoria, temporada, uuid } from './tarifas-en-memoria';

const reloj = { ahora: () => new Date('2026-12-22T03:00:00Z') };
const quien = {
  cuentaId: uuid(900),
  empresaId: uuid(901),
  acceso: { sedeActivaId: uuid(902), sedes: [{ sedeId: uuid(902) }] },
} as unknown as Solicitante;

describe('tarifas de la sede', () => {
  it('cambia varios precios base de una vez y deja un evento con lo que había', async () => {
    const m = tarifasEnMemoria({ base: [precio(1, 120_000n)] });
    const caso = new CambiarTarifasBase(m.repositorio, reloj);
    const pedidos = [
      { tipoId: uuid(1), precio: '130000' },
      { tipoId: uuid(2), precio: '210000.00' },
    ];
    expect(await caso.ejecutar(quien, pedidos)).toMatchObject({ ok: true });
    expect(await caso.ejecutar(quien, pedidos)).toMatchObject({ ok: true });
    expect(m.eventos).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(m.eventos[0]?.carga))).toEqual({
      precios: [
        {
          tipoId: uuid(1),
          anterior: '120000.00',
          precio: '130000.00',
          porPersonasAnterior: null,
          porPersonas: null,
        },
        {
          tipoId: uuid(2),
          anterior: null,
          precio: '210000.00',
          porPersonasAnterior: null,
          porPersonas: null,
        },
      ],
    });
    const malo = await caso.ejecutar(quien, [{ tipoId: uuid(1), precio: '130' }]);
    expect(malo).toMatchObject({
      error: { codigo: 'tarifa.precio_invalido', campos: ['0.precio'] },
    });
  });

  it('crea, edita y elimina una temporada; lo que no cambia nada no deja evento', async () => {
    const m = tarifasEnMemoria();
    const caso = new GestionarTemporadas(m.repositorio, reloj);
    const nueva = {
      temporadaId: uuid(10),
      nombre: 'Fin de año',
      desde: '2026-12-15',
      hasta: '2027-01-15',
      precios: [{ tipoId: uuid(1), precio: '180000' }],
    };
    await caso.crear(quien, nueva);
    await caso.crear(quien, nueva);
    await caso.editar(quien, uuid(10), { nombre: 'Fin de año' });
    await caso.editar(quien, uuid(10), {
      nombre: 'Navidad',
      precios: [{ tipoId: uuid(1), precio: '190000' }],
    });
    expect(m.actual().temporadas).toMatchObject([{ nombre: 'Navidad' }]);
    expect(await caso.eliminar(quien, uuid(10))).toMatchObject({ ok: true });
    expect(await caso.eliminar(quien, uuid(10))).toMatchObject({
      error: { codigo: 'temporada.no_encontrada' },
    });
    expect(m.eventos.map((e) => e.tipo)).toEqual([
      'tarifas.temporada-creada',
      'tarifas.temporada-actualizada',
      'tarifas.temporada-eliminada',
    ]);
    expect(m.eventos[1]?.carga).toMatchObject({
      anterior: { nombre: 'Fin de año' },
      nueva: { nombre: 'Navidad', hasta: '2027-01-15' },
    });
  });

  it('consulta en orden de fecha y con el día de Colombia', async () => {
    const m = tarifasEnMemoria({
      temporadas: [
        temporada(11, '2027-03-20', '2027-03-28'),
        temporada(10, '2026-12-15', '2027-01-15'),
      ],
    });
    const r = await new ConsultarTarifas(m.repositorio, reloj).ejecutar(quien);
    expect(r.hoy).toBe('2026-12-21');
    expect(r.temporadas.map((t) => t.temporadaId)).toEqual([uuid(10), uuid(11)]);
  });
});
