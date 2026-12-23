import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, enVenta, recepcionistas, RESERVAS, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#95): qué deja hacer la base sobre lo cancelado y las noches sueltas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, SIN_LLAVE, REPETIDO] = ['42501', '23503', '23505'];
const [FUERA_DE_RANGO, CRUCE] = ['23514', '23P01'];
let mio: TipoSembrado;
let [soltada, enPie, deVecino, deAjeno] = ['', '', '', ''];

usarIpsDesde(180);
/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
const limpiar = async (): Promise<void> => {
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
};
beforeAll(async () => {
  await limpiar();
  const vender = async (llamar: Llamar, tipoId: string) =>
    (await vendida(llamar, tipoId)).p.reservaId;
  mio = await enVenta(await como('dueno'), 2);
  const [rosa] = await recepcionistas(1);
  soltada = await vender(rosa!.llamar, mio.tipoId);
  const bien = { motivo: 'huesped', penalidadVista: '0.00' };
  const r = await rosa!.llamar('POST', `${RESERVAS}/${soltada}/cancelacion`, bien);
  expect(r.estado, r.texto).toBe(200);
  enPie = await vender(rosa!.llamar, mio.tipoId);
  const vecino = await enVenta(await como('dueno', 'hotelA', playa), 1);
  const ajeno = await enVenta(await como('dueno', 'hotelB'), 1);
  const alla = (await recepcionistas(1, 'hotelA', playa))[0]!.llamar;
  const enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
  deVecino = await vender(alla, vecino.tipoId);
  deAjeno = await vender(enB, ajeno.tipoId);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

/** Lo vendido, lo cancelado y lo anotado en los dos hoteles, como superusuario. */
const foto = () =>
  consultar(
    `${['estadias', 'cancelaciones', 'reservas'].map((t) => `SELECT to_jsonb(x)::text AS fila FROM ${t} x`).join(' UNION ALL ')}
      UNION ALL SELECT id::text FROM plataforma.outbox WHERE tipo LIKE 'reservas.%' ORDER BY 1`,
    [],
  );
async function sinCambios(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
const CANCELAR = `INSERT INTO public.cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
                  VALUES ($1, $2, $3, $4, $5)`;
const mia = (motivo = 'huesped', penalidad: unknown = '0') => [
  empresaId,
  centro,
  enPie,
  motivo,
  penalidad,
];
const SOLTAR = 'UPDATE public.estadias SET liberada_por = $2 WHERE reserva_id = $1';

describe('lo cancelado', () => {
  it('no se edita, no se borra ni se le quita la protección, con ningún rol', () =>
    sinCambios(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          "UPDATE public.cancelaciones SET motivo = 'hotel'",
          'UPDATE public.cancelaciones SET penalidad = 0',
          'DELETE FROM public.cancelaciones',
          'TRUNCATE public.cancelaciones CASCADE',
          'SELECT 1 FROM public.cancelaciones FOR UPDATE',
          'ALTER TABLE public.cancelaciones DISABLE ROW LEVEL SECURITY',
          'DROP POLICY liberar_una_vez ON public.estadias',
          'ALTER TABLE public.estadias DROP CONSTRAINT estadias_sin_cruces',
          'DROP TABLE public.cancelaciones CASCADE',
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
      const cola = ' ON CONFLICT (empresa_id, sede_id, reserva_id) DO UPDATE SET penalidad = 0';
      expect(await resultadoSql(enCentro, CANCELAR + cola, mia())).toBe(SIN_PERMISO);
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        expect(await resultadoSql(enCentro, 'TABLE public.cancelaciones', [], rol)).toBe(
          SIN_PERMISO,
        );
        expect(await resultadoSql(enCentro, CANCELAR, mia(), rol)).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, SOLTAR, [enPie, enPie], rol)).toBe(SIN_PERMISO);
      }
    }));

  it('cada contexto lee solo lo suyo', async () => {
    const LEER = 'SELECT 1 FROM public.cancelaciones';
    expect(await resultadoSql(enCentro, LEER)).toBe(1);
    const mezclado = { empresaId: hotelB.empresaId, activa: centro };
    for (const contexto of [{}, { empresaId }, { empresaId, activa: playa }, deB, mezclado])
      expect(await resultadoSql(contexto, LEER), JSON.stringify(contexto)).toBe(0);
  });

  it('cancelar la de otra sede u otra empresa, una inventada o repetir: la base lo impide', () =>
    sinCambios(async () => {
      for (const [valores, esperado] of [
        [[empresaId, playa, deVecino], SIN_PERMISO],
        [[hotelB.empresaId, hotelB.sedeId, deAjeno], SIN_PERMISO],
        [[empresaId, centro, deVecino], SIN_LLAVE],
        [[empresaId, centro, deAjeno], SIN_LLAVE],
        [[empresaId, centro, randomUUID()], SIN_LLAVE],
        [[empresaId, centro, soltada], REPETIDO],
      ] as const)
        expect(await resultadoSql(ambas, CANCELAR, [...valores, 'huesped', '0'])).toBe(esperado);
    }));

  it('motivos y penalidades imposibles: fuera de rango', () =>
    sinCambios(async () => {
      for (const caso of 'otro:0 :0 hotel:1 huesped:-1 huesped:0.50 no-show:147864000001 huesped:NaN'.split(
        ' ',
      )) {
        const [motivo, penalidad] = caso.split(':');
        expect(await resultadoSql(enCentro, CANCELAR, mia(motivo, penalidad)), caso).toBe(
          FUERA_DE_RANGO,
        );
      }
      expect(await resultadoSql(enCentro, CANCELAR, mia('huesped', 'Infinity'))).toMatch(/^22/);
    }));
});

describe('las noches', () => {
  it('no se sueltan sin cancelación ni con la de otra reserva, sede o empresa', () =>
    sinCambios(async () => {
      expect(await resultadoSql(enCentro, SOLTAR, [enPie, enPie])).toBe(SIN_LLAVE);
      for (const otra of [soltada, deVecino, deAjeno, randomUUID()])
        expect(await resultadoSql(enCentro, SOLTAR, [enPie, otra])).toBe(FUERA_DE_RANGO);
      for (const id of [deVecino, deAjeno])
        expect(await resultadoSql(ambas, SOLTAR, [id, id]), 'otra sede').toBe(0);
      const todas = 'UPDATE public.estadias SET liberada_por = reserva_id';
      expect(await resultadoSql(ambas, todas)).toBe(SIN_LLAVE);
    }));

  it('las sueltas no se vuelven a ocupar, ni se mueven ni se borran', () =>
    sinCambios(async () => {
      expect(await resultadoSql(enCentro, SOLTAR, [soltada, null])).toBe(0);
      expect(await resultadoSql(enCentro, 'UPDATE public.estadias SET liberada_por = NULL')).toBe(
        1,
      );
      for (const campo of ['id = id', 'reserva_id = reserva_id', 'sede_id = sede_id'])
        expect(await resultadoSql(enCentro, `UPDATE public.estadias SET ${campo}`), campo).toBe(
          SIN_PERMISO,
        );
      // Moverla sí tiene permiso (#85), pero la política no deja tocar una ya suelta.
      const mover = 'UPDATE public.estadias SET entrada = entrada, habitacion_id = habitacion_id';
      expect(await resultadoSql(enCentro, `${mover} WHERE liberada_por IS NOT NULL`)).toBe(0);
      expect(await resultadoSql(enCentro, 'DELETE FROM public.estadias')).toBe(SIN_PERMISO);
    }));

  it('nadie inserta una estadía ya suelta, ni una segunda para la reserva, ni encima de una en pie', () =>
    sinCambios(async () => {
      const insertar = (columna: string) =>
        `INSERT INTO public.estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id${columna})
         VALUES ($1, $2, $3, $4, $5, $6, $7${columna && ', $7'})`;
      const valores = (id: string, desde: number) => [
        empresaId,
        centro,
        randomUUID(),
        mio.ids[0],
        dia(desde),
        dia(desde + 2),
        id,
      ];
      expect(await resultadoSql(enCentro, insertar(', liberada_por'), valores(soltada, 50))).toBe(
        SIN_PERMISO,
      );
      expect(await resultadoSql(enCentro, insertar(''), valores(soltada, 50))).toBe(REPETIDO);
      // La reserva en pie ocupa las mismas noches que tuvo la suelta: el candado sigue para lo que está en pie.
      const intento = comoRol(enCentro, async (c) => {
        const id = randomUUID();
        await c.query(
          `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
           SELECT empresa_id, sede_id, $1, 9000, tipo_id, 1, politica FROM public.reservas WHERE id = $2`,
          [id, enPie],
        );
        await c.query(insertar(''), valores(id, 10));
      });
      await expect(intento).rejects.toMatchObject({ code: CRUCE });
    }));
});
