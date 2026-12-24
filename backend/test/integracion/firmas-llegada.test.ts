import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { sedeVendiblePg } from '../../src/modulos/empresas/infraestructura/sede-vendible-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { permisosDeFirmaPg } from '../../src/modulos/huespedes/infraestructura/permisos-de-firma-pg';
import { ConsultarHoja } from '../../src/modulos/reservas/aplicacion/consultar-hoja';
import type { Firma } from '../../src/modulos/reservas/dominio/firma';
import { FirmarLlegada } from '../../src/modulos/reservas/aplicacion/firmar-llegada';
import { VerFirma } from '../../src/modulos/reservas/aplicacion/ver-firma';
import { ProtectorFirmasNode } from '../../src/modulos/reservas/infraestructura/protector-firmas-node';
import { RepositorioFirmasPg } from '../../src/modulos/reservas/infraestructura/repositorio-firmas-pg';
import {
  codigo as codigoHuesped,
  pedido as huespedNuevo,
} from '../unitarias/huespedes/huespedes-en-memoria';
import { TRAZO } from '../unitarias/reservas/firmas-en-memoria';
import { codigo } from './apoyo-habitaciones';
import { casos, documento, filas, hotelConContacto, NUEVA, s, VIEJA } from './apoyo-huespedes';
import { alojable, deshacer, llegar } from './apoyo-llegadas';
import { otroEjecutor } from './apoyo-reservas';

/** La firma de llegada sobre la base real (#98, ADR-0032). */
const reloj = { ahora: () => new Date() };
const otros = {
  ...{ habitaciones: habitacionesVendiblesPg, sede: sedeVendiblePg },
  permisos: permisosDeFirmaPg,
};
/** Cada uno con sus turnos, como otro proceso de la API. */
const firmas = (...llaves: string[]) => {
  const repositorio = new RepositorioFirmasPg(otroEjecutor(), otros);
  const protector = new ProtectorFirmasNode(llaves.length > 0 ? llaves : [VIEJA]);
  return {
    consultar: new ConsultarHoja(repositorio, protector, reloj),
    firmar: new FirmarLlegada(repositorio, protector, reloj),
    ver: new VerFirma(repositorio, protector, reloj),
  };
};
const f = firmas();

/** Alguien alojado hoy que aceptó el texto que nombra la firma. */
async function alojado() {
  const hotel = await hotelConContacto();
  const h = huespedNuevo({ documento: documento() });
  expect(codigoHuesped(await casos().registrar.ejecutar(hotel.centro, h))).toBe('ok');
  const { huespedId } = h;
  await autorizar(huespedId, 2);
  const { id } = await alojable(0, 2, hotel.centro);
  const llegadaId = randomUUID();
  expect(codigo(await llegar(id, { llegadaId, huespedId }, hotel.centro))).toBe('ok');
  return { ...hotel, huespedId, id, llegadaId };
}
const autorizar = (huespedId: string, numero: number, decision = 'otorgada') =>
  filas(
    `INSERT INTO autorizaciones_huesped (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
     SELECT empresa_id, huesped_id, $2, $3, '2026-12-25', responsable, canal, tomada_por
       FROM autorizaciones_huesped WHERE huesped_id = $1 AND numero = 1`,
    [huespedId, numero, decision],
  );
type Alojado = Awaited<ReturnType<typeof alojado>>;
const huellaDe = async ({ id, centro }: Alojado) => {
  const r = await f.consultar.ejecutar(centro, id, false);
  if (!r.ok || !r.valor.porFirmar) throw new Error('No se puede firmar');
  return r.valor.porFirmar.huella;
};
const firmar = async (
  a: Alojado,
  huella: string,
  en = f,
  como: Solicitante = a.centro,
  firma: Firma = TRAZO,
) =>
  codigo(
    await en.firmar.ejecutar(
      como,
      { reservaId: a.id, llegadaId: a.llegadaId, huella, firma },
      false,
    ),
  );
const ver = (a: Alojado, en = f, { acceso, ...como }: Solicitante = a.centro) =>
  en.ver.ejecutar(
    { ...como, acceso: { ...acceso, permisos: [] } },
    { reservaId: a.id, llegadaId: a.llegadaId },
  );
const eventos = async ({ id }: Alojado) =>
  (
    await filas<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox WHERE carga->>'reservaId' = $1 AND tipo LIKE 'reservas.%firm%' ORDER BY registrado_en`,
      [id],
    )
  ).map((e) => e.tipo);

it('se firma, se guarda cifrada y se ve como se mostró', async () => {
  const a = await alojado();
  expect(await firmar(a, await huellaDe(a))).toBe('ok');
  expect(await f.consultar.ejecutar(a.centro, a.id, false)).toMatchObject({
    valor: { porFirmar: null, firmada: { seVe: true } },
  });
  expect(await ver(a)).toMatchObject({ valor: { firma: TRAZO, hoja: { sede: 'Centro' } } });
  expect(await eventos(a)).toEqual(['reservas.hoja-firmada', 'reservas.firma-vista']);
  const [fila] = await filas<{ cifrado: Buffer; autorizacion: number }>(
    'SELECT cifrado, autorizacion FROM firmas_llegada WHERE llegada_id = $1',
    [a.llegadaId],
  );
  expect(fila?.autorizacion).toBe(2);
  expect(fila?.cifrado.toString('latin1')).not.toMatch(/trazo|hoja|Centro/);
  // Otra sede del mismo hotel no la encuentra.
  expect(codigo(await ver(a, f, a.playa))).toBe('firma.no_encontrada');
  expect(await firmar(a, '0'.repeat(64), f, a.playa)).toBe('reserva.no_encontrada');
});

it('con la llave rotada se sigue viendo; sin ella o copiada a otra llegada, no', async () => {
  const [a, b] = [await alojado(), await alojado()];
  for (const x of [a, b]) expect(await firmar(x, await huellaDe(x))).toBe('ok');
  expect(codigo(await ver(a, firmas(NUEVA, VIEJA)))).toBe('ok');
  expect(codigo(await ver(a, firmas(NUEVA)))).toBe('firma.no_disponible');
  await filas(
    `UPDATE firmas_llegada SET cifrado = (SELECT cifrado FROM firmas_llegada WHERE llegada_id = $2)
      WHERE llegada_id = $1`,
    [a.llegadaId, b.llegadaId],
  );
  expect(codigo(await ver(a))).toBe('firma.no_disponible');
});

it('dos equipos a la vez: una sola firma', async () => {
  const a = await alojado();
  const huella = await huellaDe(a);
  const rs = await Promise.all([firmar(a, huella), firmar(a, huella, firmas())]);
  expect(rs).toEqual(['ok', 'ok']);
  expect(await eventos(a)).toEqual(['reservas.hoja-firmada']);
});

it('dos firmas distintas a la vez, la más grande: queda una', async () => {
  const a = await alojado();
  const huella = await huellaDe(a);
  const llena = (x: number): Firma => ({
    tipo: 'trazo',
    trazos: Array.from({ length: 60 }, () =>
      Array.from({ length: 50 }, (_, i) => (i % 2 ? 400 + 2 * i : x)),
    ),
  });
  const rs = await Promise.all([
    firmar(a, huella, f, a.centro, llena(1000)),
    firmar(a, huella, firmas(), a.centro, llena(999)),
  ]);
  expect(rs.sort()).toEqual(['firma.ya_registrada', 'ok']);
  expect(codigo(await ver(a))).toBe('ok');
});

it('verla no espera a las ventas de la sede', async () => {
  const a = await alojado();
  expect(await firmar(a, await huellaDe(a))).toBe('ok');
  const otra = await s.admin.pool.connect();
  try {
    await otra.query('BEGIN');
    // El turno que toman las ventas, en otra instancia.
    const turno = `reservas:${a.empresaId}:${a.centro.acceso.sedeActivaId}`;
    await otra.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [turno]);
    expect(codigo(await ver(a))).toBe('ok');
  } finally {
    await otra.query('ROLLBACK');
    otra.release();
  }
});

it('firmar mientras se deshace: o queda con su llegada, o no queda', async () => {
  const a = await alojado();
  const huella = await huellaDe(a);
  const [firmada] = await Promise.all([
    firmar(a, huella),
    deshacer(a.id, a.llegadaId, a.centro).then((r) => expect(codigo(r)).toBe('ok')),
  ]);
  expect(['ok', 'llegada.no_registrada']).toContain(firmada);
  const guardadas = await filas('SELECT 1 FROM firmas_llegada WHERE llegada_id = $1', [
    a.llegadaId,
  ]);
  expect(guardadas).toHaveLength(firmada === 'ok' ? 1 : 0);
});

it('mientras se retira el permiso: espera a que termine y ya no se guarda', async () => {
  const a = await alojado();
  const huella = await huellaDe(a);
  const otra = await s.admin.pool.connect();
  try {
    await otra.query('BEGIN');
    await otra.query('SELECT 1 FROM huespedes WHERE id = $1 FOR UPDATE', [a.huespedId]);
    const firmando = firmar(a, huella);
    await new Promise((listo) => setTimeout(listo, 150));
    await otra.query(
      `INSERT INTO autorizaciones_huesped (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
       SELECT empresa_id, huesped_id, 3, 'revocada', version_texto, responsable, canal, tomada_por
         FROM autorizaciones_huesped WHERE huesped_id = $1 AND numero = 2`,
      [a.huespedId],
    );
    await otra.query('COMMIT');
    expect(await firmando).toBe('firma.sin_autorizacion');
  } finally {
    otra.release();
  }
});

it('la base no guarda la de quien retiró su permiso, ni una que cite otra autorización', async () => {
  const a = await alojado();
  const directo = (autorizacion: number) =>
    filas(
      `INSERT INTO firmas_llegada (empresa_id, sede_id, llegada_id, autorizacion, cifrado, llave)
       SELECT empresa_id, sede_id, id, $2, decode(repeat('07', 120), 'hex'), '0123456789abcdef'
         FROM llegadas WHERE id = $1`,
      [a.llegadaId, autorizacion],
    );
  await expect(directo(1)).rejects.toThrow(/no la autorizó/);
  await autorizar(a.huespedId, 3, 'revocada');
  await expect(directo(2)).rejects.toThrow(/no la autorizó/);
  await expect(directo(3)).rejects.toThrow(/no la autorizó/);
});
