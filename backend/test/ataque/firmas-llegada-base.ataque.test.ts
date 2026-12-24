import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import {
  alojado,
  decidir,
  firmada,
  firmar,
  hoja,
  limpiarFirmas,
  pedidoDe,
  type PorFirmar,
  quienFirma,
  sinFirmar,
  sinFuga,
  verFirma,
} from './apoyo-firmas';
import { consultar } from './apoyo-habitaciones';
import { type Leido, ponerContacto } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, deshacer, entraHoy, limpiasEnVenta } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#98): qué deja hacer la base con las firmas; y lo guardado, alterado. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, NO_ES_SUYA, REPETIDA] = ['42501', '23514', '23505'];
let rosa: Llamar;
let t: TipoSembrado;
let leido: Leido;
let turno = 0;
let [una, otra, libre, enPlaya, enB]: PorFirmar[] = [];

usarIpsDesde(32512);
const nuevo = async () => alojado(rosa, t.tipoId, t.ids[(turno += 1)]!, await quienFirma(leido));
beforeAll(async () => {
  await limpiarFirmas();
  t = await limpiasEnVenta(await como('dueno'), 16);
  rosa = (await recepcionistas(1))[0]!.llamar;
  leido = await ponerContacto('hotelA');
  const deB = await ponerContacto('hotelB');
  [una, otra, libre] = [await nuevo(), await nuevo(), await nuevo()];
  for (const a of [una, otra]) await firmada(rosa, a);
  const [luz] = (await recepcionistas(1, 'hotelA', playa)) as [Empleado];
  const [leo] = (await recepcionistas(1, 'hotelB')) as [Empleado];
  const alla = await limpiasEnVenta(await como('dueno', 'hotelA', playa), 1);
  enPlaya = await alojado(luz.llamar, alla.tipoId, alla.ids[0]!, await quienFirma(leido));
  const enOtro = await limpiasEnVenta(await como('dueno', 'hotelB'), 1);
  const suyo = await quienFirma(deB, 'Ajenoqx', 'hotelB');
  enB = await alojado(leo.llamar, enOtro.tipoId, enOtro.ids[0]!, suyo);
  await firmada(luz.llamar, enPlaya);
  await firmada(leo.llamar, enB);
});
afterAll(async () => {
  await despedir();
  await limpiarFirmas();
});

const GUARDAR = `INSERT INTO public.firmas_llegada (empresa_id, sede_id, llegada_id, autorizacion, cifrado, llave)
  VALUES ($1, $2, $3, $4, decode(repeat('07', 120), 'hex'), '0123456789abcdef')`;
const fila = (llegadaId: string, cambios: { e?: string; s?: string; n?: number } = {}) => {
  const { e = empresaId, s = centro, n = 2 } = cambios;
  return [e, s, llegadaId, n];
};

describe('con el rol de la API', () => {
  it('una firma no se cambia, no se borra y su hora no se elige', () =>
    sinFirmar(async () => {
      const columnas = ['empresa_id', 'sede_id', 'llegada_id', 'autorizacion', 'cifrado', 'llave'];
      for (const sql of [
        'DELETE FROM public.firmas_llegada',
        'TRUNCATE public.firmas_llegada',
        'SELECT 1 FROM public.firmas_llegada FOR UPDATE',
        ...[...columnas, 'registrada_en'].map(
          (c) => `UPDATE public.firmas_llegada SET ${c} = ${c}`,
        ),
        'INSERT INTO public.firmas_llegada (registrada_en) VALUES (now())',
        'ALTER TABLE public.firmas_llegada DISABLE ROW LEVEL SECURITY',
        'ALTER TABLE public.firmas_llegada DISABLE TRIGGER firma_de_quien_llego',
        'DROP TRIGGER firma_de_quien_llego ON public.firmas_llegada',
        'DROP POLICY aislamiento ON public.firmas_llegada',
        'SET LOCAL session_replication_role = replica',
        `DELETE FROM public.llegadas WHERE id = '${una!.llegadaId}'`,
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      const encima = `${GUARDAR} ON CONFLICT (empresa_id, llegada_id) DO UPDATE SET llave = excluded.llave`;
      expect(await resultadoSql(enCentro, encima, fila(una!.llegadaId))).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, GUARDAR, fila(una!.llegadaId))).toBe(REPETIDA);
    }));

  it('los demás roles ni las leen ni las escriben', () =>
    sinFirmar(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_sesion', 'gesthor_lectura'])
        for (const [sql, valores] of [
          ['SELECT 1 FROM public.firmas_llegada', []],
          [GUARDAR, fila(libre!.llegadaId)],
        ] as const)
          expect(await resultadoSql(enCentro, sql, [...valores], rol), rol).toBe(SIN_PERMISO);
    }));
});

describe('de quién es cada una', () => {
  it('sin contexto no hay ninguna, y con el suyo solo las de sus sedes', async () => {
    const leidas = (contexto: Parameters<typeof comoRol>[0]) =>
      comoRol(contexto, async (c) =>
        (await c.query<{ id: string }>('SELECT llegada_id AS id FROM public.firmas_llegada')).rows
          .map((f) => f.id)
          .sort(),
      );
    const [deUna, deOtra, dePlaya] = [una!.llegadaId, otra!.llegadaId, enPlaya!.llegadaId];
    for (const nada of [
      ...[{}, { empresaId }, { empresaId, activa: hotelB.sedeId }],
      { empresaId: hotelB.empresaId, activa: centro },
    ])
      expect(await leidas(nada)).toEqual([]);
    expect(await leidas(enCentro)).toEqual([deUna, deOtra].sort());
    expect(await leidas(ambas)).toEqual([deUna, deOtra, dePlaya].sort());
  });

  it('no se guarda en otra sede u hotel, ni para quien no se aloja o no la autorizó', async () => {
    const [deshecha, retirado] = [await nuevo(), await nuevo()];
    sinFuga(await deshacer(rosa, deshecha.id, deshecha.llegadaId), 200, 'deshacer');
    await decidir(retirado.huespedId, 'revocada');
    const sinHuesped = await alojada(rosa, await entraHoy(rosa, t.tipoId, t.ids[(turno += 1)]!));
    await sinFirmar(async () => {
      for (const valores of [
        fila(libre!.llegadaId, { s: playa }),
        fila(enPlaya!.llegadaId, { s: playa }),
        fila(enB!.llegadaId, { e: hotelB.empresaId, s: hotelB.sedeId }),
      ])
        expect(await resultadoSql(ambas, GUARDAR, valores), String(valores)).toBe(SIN_PERMISO);
      for (const valores of [
        fila(enB!.llegadaId),
        ...[fila(deshecha.llegadaId), fila(sinHuesped), fila(sinHuesped, { n: 1 })],
        ...[fila(randomUUID()), fila(libre!.llegadaId, { n: 1 }), fila(libre!.llegadaId, { n: 3 })],
        ...[2, 3].map((n) => fila(retirado.llegadaId, { n })),
      ])
        // La de una inexistente la frena la llave foránea o el disparador: las dos sirven.
        expect([NO_ES_SUYA, '23503'], String(valores)).toContain(
          await resultadoSql(ambas, GUARDAR, valores),
        );
    });
    // La de otra sede, dicha como de esta.
    await consultar('DELETE FROM firmas_llegada WHERE llegada_id = $1', [enPlaya!.llegadaId]);
    await sinFirmar(async () =>
      expect(await resultadoSql(ambas, GUARDAR, fila(enPlaya!.llegadaId))).toBe(NO_ES_SUYA),
    );
  });
});

describe('lo guardado, alterado', () => {
  const noSeAbre = (a: PorFirmar) =>
    sinFirmar(async () => {
      const r = await verFirma(rosa, a.id, a.llegadaId);
      sinFuga(r, 503, 'alterada');
      expect(r.json?.codigo).toBe('firma.no_disponible');
      expect(r.texto).not.toMatch(/qx/);
    });
  const deUna = `(SELECT cifrado FROM firmas_llegada WHERE llegada_id = $2)`;

  it('un byte cambiado, recortada, con otra llave o copiada de otra: 503, sin constancia ni contenido', async () => {
    for (const cambio of [
      'cifrado = set_byte(cifrado, 0, get_byte(cifrado, 0) # 1)',
      'cifrado = set_byte(cifrado, 40, get_byte(cifrado, 40) # 1)',
      'cifrado = set_byte(cifrado, octet_length(cifrado) - 1, get_byte(cifrado, octet_length(cifrado) - 1) # 1)',
      'cifrado = substring(cifrado FROM 1 FOR octet_length(cifrado) - 1)',
      "llave = 'ffffffffffffffff'",
      `cifrado = ${deUna}`,
    ]) {
      const a = await nuevo();
      const { cuerpo } = await firmada(rosa, a);
      const valores = cambio.includes('$2') ? [a.llegadaId, una!.llegadaId] : [a.llegadaId];
      await consultar(`UPDATE firmas_llegada SET ${cambio} WHERE llegada_id = $1`, valores);
      await noSeAbre(a);
      // Repetir la firma no la da por buena ni la reemplaza.
      const r = await firmar(rosa, a.id, cuerpo);
      sinFuga(r, 503, 'repetir');
      sinFuga(await hoja(rosa, a.id), 200, 'hoja');
      sinFuga(await deshacer(rosa, a.id, a.llegadaId), 200, 'liberar');
    }
  });

  it('una plantada con las credenciales de la API no se abre como buena', async () => {
    const a = libre!;
    const { cuerpo } = await pedidoDe(rosa, a);
    const plantar = `INSERT INTO public.firmas_llegada (empresa_id, sede_id, llegada_id, autorizacion, cifrado, llave)
      SELECT empresa_id, sede_id, $1, autorizacion, cifrado, llave FROM public.firmas_llegada WHERE llegada_id = $2`;
    expect(await resultadoSql(enCentro, plantar, [a.llegadaId, una!.llegadaId])).toBe(1);
    await noSeAbre(a);
    sinFuga(await firmar(rosa, a.id, cuerpo), 503, 'la buena ya no entra');
  });
});
