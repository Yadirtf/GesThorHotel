import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { codigo, RUTA } from './apoyo-invitaciones';
import {
  como,
  estadoEnBase,
  filasConId,
  llenarHasta,
  restaurarHoteles,
  SEDES,
  sedeNueva,
} from './apoyo-sedes';

/** Carreras, tope y efecto inmediato de desactivar una sede (#63). */
const { hotelA } = inject('entorno');
const centro = hotelA.sedeId;
const playa = hotelA.sedeSinRol;
const estados = (rs: { estado: number }[]) => rs.map((r) => r.estado).sort();

beforeEach(restaurarHoteles);
afterAll(restaurarHoteles);

describe('sedes: carreras', () => {
  it('el mismo alta cinco veces en paralelo: todas 201 y una sola sede', async () => {
    const dueno = await como('dueno');
    const cuerpo = { sedeId: randomUUID(), nombre: 'Doble Envío', municipioCodigo: '05001' };
    const rs = await Promise.all(Array.from({ length: 5 }, () => dueno('POST', SEDES, cuerpo)));
    expect(estados(rs)).toEqual([201, 201, 201, 201, 201]);
    expect(await filasConId(cuerpo.sedeId)).toHaveLength(1);
  });

  it('cinco altas en paralelo con el mismo nombre o el mismo RNT: una gana, las demás 409', async () => {
    const dueno = await como('dueno');
    const nombre = await Promise.all(
      Array.from({ length: 5 }, () =>
        dueno('POST', SEDES, { sedeId: randomUUID(), nombre: 'Gemela', municipioCodigo: '05001' }),
      ),
    );
    expect(estados(nombre)).toEqual([201, 409, 409, 409, 409]);
    const rnt = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        dueno('POST', SEDES, {
          sedeId: randomUUID(),
          nombre: `Con RNT ${i}`,
          municipioCodigo: '05001',
          rnt: '777',
        }),
      ),
    );
    expect(estados(rnt)).toEqual([201, 409, 409, 409, 409]);
  });

  it('desactivar las dos únicas sedes a la vez: siempre queda una activa', async () => {
    for (let vuelta = 0; vuelta < 3; vuelta += 1) {
      await restaurarHoteles();
      const desdeCentro = await como('dueno', 'hotelA', centro);
      const desdePlaya = await como('dueno', 'hotelA', playa);
      const rs = await Promise.all([
        desdeCentro('POST', `${SEDES}/${playa}/desactivar`),
        desdePlaya('POST', `${SEDES}/${centro}/desactivar`),
      ]);
      expect(rs.filter((r) => r.estado === 204)).toHaveLength(1);
      expect(rs.every((r) => [204, 403, 409].includes(r.estado))).toBe(true);
      const activas = [await estadoEnBase(centro), await estadoEnBase(playa)];
      expect(activas).toContain('activa');
    }
  });

  it('la última sede activa no se desactiva', async () => {
    const dueno = await como('dueno', 'hotelA', centro);
    expect((await dueno('POST', `${SEDES}/${playa}/desactivar`)).estado).toBe(204);
    const ultima = await dueno('POST', `${SEDES}/${centro}/desactivar`);
    expect([ultima.estado, codigo(ultima)]).toEqual([409, 'sede.ultima_activa']);
    expect(await estadoEnBase(centro)).toBe('activa');
  });
});

describe('sedes: tope de 50', () => {
  it('con 50 sedes no se crea otra, pero el reintento de una existente responde igual', async () => {
    const dueno = await como('dueno');
    const previa = { sedeId: randomUUID(), nombre: 'Antes del Tope', municipioCodigo: '05001' };
    expect((await dueno('POST', SEDES, previa)).estado).toBe(201);
    await llenarHasta(hotelA.empresaId, 50);
    const otra = await dueno('POST', SEDES, { ...previa, sedeId: randomUUID(), nombre: 'La 51' });
    expect([otra.estado, codigo(otra)]).toEqual([409, 'sede.tope_alcanzado']);
    expect((await dueno('POST', SEDES, previa)).estado).toBe(201);
  });

  it('con 48 sedes, cinco altas en paralelo: solo entran dos', async () => {
    const dueno = await como('dueno');
    await llenarHasta(hotelA.empresaId, 48);
    const rs = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        dueno('POST', SEDES, {
          sedeId: randomUUID(),
          nombre: `Carrera ${i}`,
          municipioCodigo: '05001',
        }),
      ),
    );
    expect(estados(rs)).toEqual([201, 201, 409, 409, 409]);
  });
});

describe('sedes: una sede inactiva no da acceso', () => {
  it('el personal pierde la sede al instante y la recupera con sus roles al reactivarla', async () => {
    const admin = await como('administrador', 'hotelA', centro);
    const recepcion = await como('recepcion', 'hotelA', centro);
    const duenoEnCentro = await como('dueno', 'hotelA', centro);
    const dueno = await como('dueno', 'hotelA', playa);
    expect((await admin('GET', '/api/v1/equipo')).estado).toBe(200);
    expect((await dueno('POST', `${SEDES}/${centro}/desactivar`)).estado).toBe(204);
    expect((await admin('GET', '/api/v1/equipo')).estado).toBe(403);
    expect((await duenoEnCentro('GET', SEDES)).estado).toBe(403);
    const acceso = await recepcion('GET', '/api/v1/mi-acceso');
    expect(acceso.estado).toBe(200);
    expect(acceso.texto).not.toContain(centro);
    const lista = await dueno('GET', SEDES);
    expect(lista.json?.sedes).toContainEqual(
      expect.objectContaining({ sedeId: centro, estado: 'inactiva' }),
    );
    expect((await dueno('POST', `${SEDES}/${centro}/reactivar`)).estado).toBe(204);
    expect((await admin('GET', '/api/v1/equipo')).estado).toBe(200);
  });

  it('con una invitación pendiente a la sede no se desactiva hasta anularla', async () => {
    const dueno = await como('dueno', 'hotelA', centro);
    const nueva = await sedeNueva(dueno, 'Con Invitada');
    const roles = [{ sedeId: nueva, rol: 'recepcion' }];
    const inv = await dueno('POST', RUTA, { nombre: 'Juana Invitada', roles });
    const { invitacionId } = inv.json as { invitacionId: string };
    const r = await dueno('POST', `${SEDES}/${nueva}/desactivar`);
    expect([r.estado, codigo(r)]).toEqual([409, 'sede.invitaciones_pendientes']);
    expect((await dueno('POST', `${RUTA}/${invitacionId}/anular`)).estado).toBe(204);
    expect((await dueno('POST', `${SEDES}/${nueva}/desactivar`)).estado).toBe(204);
  });

  it('no se invita a una sede inactiva, ni mezclándola con una activa', async () => {
    const dueno = await como('dueno', 'hotelA', centro);
    const cerrada = await sedeNueva(dueno, 'Cerrada');
    expect((await dueno('POST', `${SEDES}/${cerrada}/desactivar`)).estado).toBe(204);
    for (const roles of [
      [{ sedeId: cerrada, rol: 'recepcion' }],
      [
        { sedeId: centro, rol: 'recepcion' },
        { sedeId: cerrada, rol: 'administrador' },
      ],
    ]) {
      const r = await dueno('POST', RUTA, { nombre: 'Persona Invitada', roles });
      expect([r.estado, codigo(r)]).toEqual([400, 'equipo.sede_invalida']);
    }
  });

  it('asignar roles en una sede inactiva se rechaza, y sus roles previos no dan acceso', async () => {
    const dueno = await como('dueno', 'hotelA', centro);
    const cerrada = await sedeNueva(dueno, 'Cerrada Roles');
    expect((await dueno('POST', `${SEDES}/${cerrada}/desactivar`)).estado).toBe(204);
    const rec = hotelA.recepcion.miembroId;
    const roles = [
      { sedeId: centro, rol: 'recepcion' },
      { sedeId: cerrada, rol: 'recepcion' },
    ];
    const r = await dueno('PUT', `/api/v1/equipo/${rec}/roles`, { roles });
    expect([r.estado, codigo(r)]).toEqual([400, 'equipo.sede_invalida']);
    const enCerrada = await como('recepcion', 'hotelA', cerrada);
    const acceso = await enCerrada('GET', '/api/v1/mi-acceso');
    expect([acceso.estado, acceso.texto.includes(cerrada)]).toEqual([200, false]);
    expect((await enCerrada('GET', '/api/v1/equipo')).estado).toBe(403);
  });
});
