import { describe, expect, it } from 'vitest';
import { TIPOS_EVENTO } from '../../../src/compartido/dominio/tipos-evento';
import { describirEvento, idsDe } from '../../../src/modulos/auditoria/dominio/describir-evento';
import { SIN_DETALLE } from '../../../src/modulos/auditoria/dominio/movimiento';

const nombres = {
  companias: new Map(),
  porId: new Map([
    ['t1', 'Matrimonial'],
    ['m1', 'Marta Ruiz'],
    ['s1', 'Centro'],
  ]),
  modulo: (codigo: string) => (codigo === 'servicios' ? 'Servicios' : null),
};
const describir = (tipo: (typeof TIPOS_EVENTO)[number], carga: unknown) =>
  describirEvento(tipo, carga, nombres);
const ALGO = { tipoId: 't1', porPersonasAnterior: null, porPersonas: null };

describe('describir un hecho', () => {
  it('un precio, con el de antes y el tipo de habitación', () => {
    const carga = { precios: [{ ...ALGO, anterior: '180000.00', precio: '200000.00' }] };
    expect(describir('tarifas.base-cambiada', carga).cambios).toEqual([
      { campo: 'precio', de: 'Matrimonial', antes: '180000.00', despues: '200000.00' },
    ]);
  });

  it('de un tipo que ya no existe lo dice, y no confunde a dos', () => {
    const de = (...ids: string[]) =>
      describir('tarifas.base-cambiada', {
        precios: ids.map((tipoId) => ({ tipoId, anterior: '1.00', precio: '2.00' })),
      }).cambios.map((c) => c.de);
    expect(de('x')).toEqual(['un tipo eliminado']);
    expect(de('x', ALGO.tipoId, 'y')).toEqual([
      'un tipo eliminado (1)',
      'Matrimonial',
      'un tipo eliminado (2)',
    ]);
  });

  it('lo que cambia por personas, sin repetir el precio que sigue igual', () => {
    const precios = [
      {
        ...ALGO,
        anterior: '180000.00',
        precio: '180000.00',
        porPersonasAnterior: { una: '150000.00', adicional: null },
        porPersonas: { una: null, adicional: { incluidas: 2, precio: '40000.00' } },
      },
    ];
    expect(describir('tarifas.base-cambiada', { precios }).cambios).toEqual([
      { campo: 'precioUnaPersona', de: 'Matrimonial', antes: '150000.00', despues: null },
      { campo: 'precioAdicional', de: 'Matrimonial', antes: null, despues: '40000.00' },
      { campo: 'personasIncluidas', de: 'Matrimonial', antes: null, despues: '2' },
    ]);
  });

  it('el estado del día: de cuál a cuál, con el número de entonces', () => {
    const carga = { habitacionId: 'h', numero: '204', anterior: 'sucia', nuevo: 'limpia' };
    expect(describir('habitaciones.estado-cambiado', carga)).toMatchObject({
      referencia: '204',
      cambios: [{ campo: 'estadoDelDia', de: null, antes: 'sucia', despues: 'limpia' }],
    });
  });

  it('el reparto: a quién, cuáles y cuáles quedaron por limpiar de nuevo', () => {
    const carga = { fecha: '2026-12-23', numeros: ['101', '102'], ensuciadas: ['102'] };
    const dado = describir('limpieza.habitaciones-asignadas', { ...carga, miembroId: 'm1' });
    expect(dado).toMatchObject({ referencia: 'Marta Ruiz', variante: null });
    expect(dado.cambios).toEqual([
      { campo: 'habitaciones', de: null, antes: null, despues: '101, 102' },
      { campo: 'quedaronSucias', de: null, antes: null, despues: '102' },
    ]);
    const quitado = { ...carga, miembroId: null, ensuciadas: [] };
    expect(describir('limpieza.habitaciones-asignadas', quitado)).toMatchObject({
      referencia: null,
      variante: 'quitado',
      cambios: [{ campo: 'habitaciones' }],
    });
  });

  it('un plan: al crearlo, al cambiarlo y al archivarlo', () => {
    const plan = { nombre: 'Económico', suplemento: null, descuento: 10, noReembolsable: true };
    const creado = describir('tarifas.plan-creado', plan);
    expect(creado.referencia).toBe('Económico');
    expect(creado.cambios).toEqual([
      { campo: 'descuento', de: null, antes: null, despues: '10' },
      { campo: 'noReembolsable', de: null, antes: null, despues: 'true' },
    ]);
    const cambiado = describir('tarifas.plan-actualizado', {
      nombre: 'Económico',
      anterior: { suplemento: null, descuento: 10 },
      nueva: { suplemento: '20000.00', descuento: 10 },
    });
    expect(cambiado).toMatchObject({
      referencia: 'Económico',
      cambios: [{ campo: 'suplemento', de: null, antes: null, despues: '20000.00' }],
    });
    expect(describir('tarifas.plan-archivado', { nombre: 'Económico' })).toMatchObject({
      referencia: 'Económico',
      cambios: [],
    });
  });

  it('una temporada: al crearla, al cambiarla y al eliminarla', () => {
    const temporada = {
      nombre: 'Navidad',
      desde: '2026-12-15',
      hasta: '2027-01-15',
      estanciaMinima: 3,
      precios: [{ tipoId: 't1', precio: '300000.00', porPersonas: null }],
    };
    const creada = describir('tarifas.temporada-creada', temporada);
    expect(creada.referencia).toBe('Navidad');
    expect(creada.cambios.map((c) => [c.campo, c.antes, c.despues])).toEqual([
      ['desde', null, '2026-12-15'],
      ['hasta', null, '2027-01-15'],
      ['estanciaMinima', null, '3'],
      ['precio', null, '300000.00'],
    ]);
    const eliminada = describir('tarifas.temporada-eliminada', temporada);
    expect(eliminada.cambios.at(-1)).toMatchObject({ antes: '300000.00', despues: null });
    const cambiada = describir('tarifas.temporada-actualizada', {
      anterior: temporada,
      nueva: { ...temporada, nombre: 'Fin de año', estanciaMinima: null },
      precios: [],
    });
    expect(cambiada).toMatchObject({
      referencia: 'Fin de año',
      cambios: [
        { campo: 'nombre', antes: 'Navidad', despues: 'Fin de año' },
        { campo: 'estanciaMinima', antes: '3', despues: null },
      ],
    });
  });

  it('las políticas: solo lo que cambió, también si pasa a no cobrar', () => {
    const anterior = { horaEntrada: '15:00', diasCancelacionGratis: 3, recibeMascotas: false };
    const nueva = { horaEntrada: '14:00', diasCancelacionGratis: null, recibeMascotas: true };
    expect(describir('reservas.politicas-definidas', { anterior, nueva }).cambios).toEqual([
      { campo: 'horaEntrada', de: null, antes: '15:00', despues: '14:00' },
      { campo: 'diasCancelacionGratis', de: null, antes: '3', despues: null },
      { campo: 'recibeMascotas', de: null, antes: 'false', despues: 'true' },
    ]);
  });

  it('habitaciones, personas, sedes y módulos por su nombre', () => {
    const creadas = { habitaciones: [{ numero: '201' }, { numero: '202' }, { numero: '208' }] };
    expect(describir('habitaciones.creadas', creadas).referencia).toBe('201 a 208');
    const una = { habitaciones: [{ numero: '201' }] };
    expect(describir('habitaciones.creadas', una).referencia).toBe('201');
    expect(
      describir('habitaciones.tipo-eliminado', { tipoId: 'x', nombre: 'Suite' }),
    ).toMatchObject({ referencia: 'Suite' });
    expect(
      describir('empresas.roles-cambiados', {
        miembroId: 'm1',
        roles: [
          { sedeId: 's1', rol: 'recepcion' },
          { sedeId: 's9', rol: 'inventado' },
        ],
      }),
    ).toMatchObject({ referencia: 'Marta Ruiz', roles: [{ sede: 'Centro', rol: 'recepcion' }] });
    const dueno = describir('empresas.dueno-cambiado', { miembroId: 'm1', esDueno: false });
    expect(dueno.variante).toBe('quitado');
    const modulo = describir('suscripciones.modulo-encendido', { modulo: 'servicios' });
    expect(modulo).toEqual({ ...SIN_DETALLE, referencia: 'Servicios' });
    const vencida = { invitacionId: 'i1', motivo: 'vencida' };
    expect(describir('empresas.invitacion-anulada', vencida).variante).toBe('vencida');
  });

  it('un módulo de prueba o de regalo dice hasta qué día sirve', () => {
    const dado = (origen: string, venceEn: unknown) => {
      const { variante, cambios } = describir('suscripciones.modulo-encendido', {
        modulo: 'servicios',
        origen,
        venceEn,
      });
      return [variante, cambios.map((c) => `${c.campo} ${c.despues}`)];
    };
    expect(dado('prueba', '2026-12-29T05:00:00.000Z')).toEqual([
      'prueba',
      ['ultimoDia 2026-12-28'],
    ]);
    expect(dado('regalo', 'mañana')).toEqual(['regalo', []]);
    expect(dado('suscripcion', '2026-12-29T05:00:00.000Z')).toEqual([null, []]);
  });

  it('del huésped solo sale su id, aunque la carga trajera más', () => {
    const carga = { huespedId: 'h1', campos: ['telefono'], nombres: 'Ana', telefono: '300' };
    expect(describir('huespedes.huesped-actualizado', carga)).toEqual({
      ...SIN_DETALLE,
      huespedId: 'h1',
      campos: ['telefono'],
    });
  });

  it.each([null, [], 'x', 7, { precios: 3, anterior: [], roles: 'x', habitaciones: {} }])(
    'una carga rara (%j) no hace fallar ningún tipo',
    (carga) => {
      for (const tipo of TIPOS_EVENTO) expect(() => describir(tipo, carga)).not.toThrow();
    },
  );

  it('busca una sola vez cada invitación nombrada', () => {
    const cargas = [{ invitacionId: 'a' }, null, { invitacionId: 'a' }, { companiaId: 'c' }];
    expect(idsDe('invitacionId', cargas)).toEqual(['a']);
    expect(idsDe('companiaId', cargas)).toEqual(['c']);
  });
});
