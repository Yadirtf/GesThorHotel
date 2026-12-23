import { describe, expect, it } from 'vitest';

import { type Cambio, TIPOS } from './actividad';
import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';
import { contar } from './frases';
import { hoyEnColombia, porDia } from './por-dia';

const HOY = hoyEnColombia(new Date('2026-12-22T15:00:00Z'));
type Parcial = Parameters<typeof movimientoDe>[0];
const frase = (m: Parcial) => {
  const { quien, que } = contar(movimientoDe(m));
  return [quien, que].filter(Boolean).join(' ');
};
const detalle = (cambios: readonly Cambio[], campos: readonly string[] = []) =>
  detallesDe(movimientoDe({ detalle: { cambios, campos } }), HOY).map((l) =>
    l.replace(/\u00a0/g, ' '),
  );

describe('frases de la actividad', () => {
  it.each(TIPOS)('%s se cuenta con y sin nombre, sin huecos ni datos internos', (tipo) => {
    for (const referencia of ['Suite', null]) {
      const texto = frase({ tipo, detalle: { referencia } });
      expect(texto).toMatch(/^Luis Pérez \p{Ll}/u);
      expect(texto).not.toMatch(/null|undefined| {2}|-/);
      expect(frase({ tipo, autor: null, detalle: { referencia } })).toMatch(/^\p{Lu}/u);
    }
  });

  it.each<[string, Parcial]>([
    [
      'Luis Pérez agregó las habitaciones 201 a 208',
      { tipo: 'habitaciones.creadas', detalle: { referencia: '201 a 208' } },
    ],
    [
      'Luis Pérez agregó la habitación 201',
      { tipo: 'habitaciones.creadas', detalle: { referencia: '201' } },
    ],
    [
      'Luis Pérez dejó a Marta como Recepción en Centro y Administrador en Playa',
      {
        tipo: 'empresas.roles-cambiados',
        detalle: {
          referencia: 'Marta',
          roles: [
            { sede: 'Centro', rol: 'recepcion' },
            { sede: 'Playa', rol: 'administrador' },
          ],
        },
      },
    ],
    [
      'Luis Pérez dejó a Marta sin sedes',
      { tipo: 'empresas.roles-cambiados', detalle: { referencia: 'Marta' } },
    ],
    [
      'Luis Pérez dio el acceso de dueño a Marta',
      { tipo: 'empresas.dueno-cambiado', detalle: { referencia: 'Marta', variante: 'dado' } },
    ],
    [
      'La invitación de Rosa venció y se retiró',
      {
        tipo: 'empresas.invitacion-anulada',
        autor: null,
        detalle: { referencia: 'Rosa', variante: 'vencida' },
      },
    ],
    [
      'Se encendió el módulo Restaurante',
      {
        tipo: 'suscripciones.modulo-encendido',
        autor: null,
        detalle: { referencia: 'Restaurante' },
      },
    ],
  ])('%s', (esperada, movimiento) => {
    expect(frase(movimiento)).toBe(esperada);
  });

  it('el precio dice de qué tipo es, o de cuántos', () => {
    const de = (nombre: string): Cambio => ({
      campo: 'precio',
      de: nombre,
      antes: '1.00',
      despues: '2.00',
    });
    const con = (...cambios: Cambio[]) =>
      contar(movimientoDe({ tipo: 'tarifas.base-cambiada', detalle: { cambios } })).que;
    expect(con(de('Suite'))).toBe('cambió el precio normal de Suite');
    expect(con(de('Suite'), de('Doble'))).toBe('cambió el precio normal de 2 tipos de habitación');
  });
});

describe('qué cambió', () => {
  it('muestra antes y después como se leen en la app', () => {
    expect(
      detalle([
        { campo: 'precio', de: 'Suite', antes: '180000.00', despues: '200000.00' },
        { campo: 'precioAdicional', de: 'Suite', antes: null, despues: '30000.00' },
        { campo: 'horaEntrada', de: null, antes: '15:00', despues: '14:00' },
        { campo: 'recibeMascotas', de: null, antes: 'false', despues: 'true' },
        { campo: 'diasCancelacionGratis', de: null, antes: null, despues: '3' },
      ]),
    ).toEqual([
      'Suite: antes $ 180.000, ahora $ 200.000',
      'Suite, Persona adicional: antes sin costo, ahora $ 30.000',
      'Check-in: antes 3:00 p. m., ahora 2:00 p. m.',
      'Mascotas: antes no, ahora sí',
      'Cancelación gratis: antes siempre, ahora 3 días antes',
    ]);
  });

  it('la primera vez que se dice algo no hay un antes', () => {
    expect(
      detalle([
        { campo: 'precio', de: 'un tipo eliminado', antes: null, despues: '1000.00' },
        { campo: 'horaEntrada', de: null, antes: null, despues: '15:00' },
        { campo: 'recibeNinos', de: null, antes: null, despues: 'true' },
      ]),
    ).toEqual(['Un tipo eliminado: $ 1.000', 'Check-in: 3:00 p. m.', 'Niños: sí']);
  });

  it('lo que se crea o se elimina entero no tiene un antes y un después', () => {
    const fecha = (antes: string | null, despues: string | null): Cambio[] => [
      { campo: 'desde', de: null, antes, despues },
      { campo: 'precio', de: 'Suite', antes: antes && '1000.00', despues: despues && '1000.00' },
    ];
    expect(detalle(fecha(null, '2026-12-28'))).toEqual([
      'Primera noche: 28 de diciembre',
      'Suite: $ 1.000',
    ]);
    expect(detalle(fecha('2026-12-28', null))).toEqual([
      'Primera noche: 28 de diciembre',
      'Suite: $ 1.000',
    ]);
  });

  it('un plan nuevo dice cómo es; al cambiarlo, qué tenía antes', () => {
    const lineas = (tipo: 'tarifas.plan-creado' | 'tarifas.plan-actualizado', cambios: Cambio[]) =>
      detallesDe(movimientoDe({ tipo, detalle: { cambios } }), HOY).map((l) =>
        l.replace(/\u00a0/g, ' '),
      );
    expect(
      lineas('tarifas.plan-creado', [
        { campo: 'descuento', de: null, antes: null, despues: '10' },
        { campo: 'noReembolsable', de: null, antes: null, despues: 'true' },
      ]),
    ).toEqual(['Descuento: 10 %', 'No reembolsable: sí']);
    expect(
      lineas('tarifas.plan-actualizado', [
        { campo: 'suplemento', de: null, antes: null, despues: '20000.00' },
        { campo: 'descuento', de: null, antes: '10', despues: null },
      ]),
    ).toEqual([
      'Suplemento por persona: antes sin suplemento, ahora $ 20.000',
      'Descuento: antes 10 %, ahora sin descuento',
    ]);
  });

  it('con un solo tipo no repite cuál es', () => {
    const cambios: Cambio[] = [
      { campo: 'precio', de: 'Suite', antes: '1000.00', despues: '2000.00' },
      { campo: 'personasIncluidas', de: 'Suite', antes: '1', despues: '2' },
    ];
    const lineas = detallesDe(
      movimientoDe({ tipo: 'tarifas.base-cambiada', detalle: { cambios } }),
      HOY,
    );
    expect(lineas.map((l) => l.replace(/\u00a0/g, ' '))).toEqual([
      'Antes $ 1.000, ahora $ 2.000',
      'El precio cubre a: antes 1 persona, ahora 2 personas',
    ]);
  });

  it('nombra los datos cambiados y calla los que no conoce', () => {
    expect(detalle([], ['telefono', 'apellidos', 'algoNuevo'])).toEqual([
      'Cambió el celular y los apellidos',
    ]);
    expect(detalle([], ['algoNuevo'])).toEqual([]);
  });
});

describe('por día', () => {
  it('agrupa por el día de Colombia, no por el de UTC', () => {
    const dias = porDia(
      [
        movimientoDe({ id: 'a', ocurridoEn: '2026-12-22T05:00:00.000Z' }),
        movimientoDe({ id: 'b', ocurridoEn: '2026-12-22T04:59:00.000Z' }),
        movimientoDe({ id: 'c', ocurridoEn: '2026-12-20T15:00:00.000Z' }),
      ],
      HOY,
    );
    expect(dias.map((d) => [d.titulo, d.filas.flat().map((m) => m.id)])).toEqual([
      ['Hoy, martes 22 de diciembre', ['a']],
      ['Ayer, lunes 21 de diciembre', ['b']],
      ['Domingo 20 de diciembre', ['c']],
    ]);
  });

  it('junta tres o más entradas y salidas seguidas, y nada más', () => {
    const tipos = [
      'sesion-abierta',
      'sesion-cerrada',
      'sesion-abierta',
      'sesion-reusada',
      'sesion-abierta',
      'sesion-cerrada',
      'codigo-recuperacion-usado',
    ] as const;
    const [dia] = porDia(
      tipos.map((t, i) => movimientoDe({ id: String(i), tipo: `identidad.${t}` })),
      HOY,
    );
    expect(dia?.filas.map((f) => f.length)).toEqual([3, 1, 1, 1, 1]);
  });
});

describe('reservas canceladas (#95)', () => {
  it('dice si fue decisión del hotel, si no llegó y cuánto quedó por cobrar', () => {
    const referencia = '1042';
    const cancelada = 'reservas.reserva-cancelada';
    expect(frase({ tipo: cancelada, detalle: { referencia } })).toBe(
      'Luis Pérez canceló la reserva 1042',
    );
    expect(frase({ tipo: cancelada, detalle: { referencia, variante: 'por-el-hotel' } })).toBe(
      'Luis Pérez canceló la reserva 1042 por un error o problema del hotel, sin cobro',
    );
    expect(frase({ tipo: 'reservas.no-show-marcado', detalle: { referencia } })).toBe(
      'Luis Pérez marcó que no llegó el huésped de la reserva 1042',
    );
    expect(detalle([{ campo: 'penalidad', de: null, antes: null, despues: '84000.00' }])).toEqual([
      'Por cobrar: $ 84.000',
    ]);
  });
});
