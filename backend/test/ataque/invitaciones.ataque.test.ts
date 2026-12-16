import { readFileSync } from 'node:fs';
import { describe, expect, inject, it } from 'vitest';
import { pedir } from './cliente';
import {
  aceptarNueva,
  codigo,
  como,
  invitar,
  publica,
  RUTA,
  SIN_TRAZA,
} from './apoyo-invitaciones';

/** Ataques a la gestión de invitaciones (#61 parte B, ADR-0013): quién invita, a qué y con qué alcance. */
const { hotelA, hotelB, registro } = inject('entorno');
const INVISIBLE = ['\u0000', '\u200B', '\u202E'];
const NINGUNA = '00000000-0000-4000-8000-000000000000';

describe('invitaciones: autorización y alcance', () => {
  it('sin token, con token falsificado o como recepción: nunca crea ni lista', async () => {
    const cuerpo = { nombre: 'Intrusa', roles: [{ sedeId: hotelA.sedeId, rol: 'recepcion' }] };
    const sinToken = await pedir('POST', RUTA, { cuerpo });
    const falso = await pedir('POST', RUTA, {
      cuerpo,
      cabeceras: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.' },
    });
    expect([sinToken.estado, falso.estado]).toEqual([401, 401]);
    const recepcion = await como('recepcion');
    expect((await recepcion('POST', RUTA, cuerpo)).estado).toBe(403);
    expect((await recepcion('GET', RUTA)).estado).toBe(403);
  });

  it('el administrador no invita administradores ni contadores, ni en sedes que no administra', async () => {
    const admin = await como('administrador');
    const casos = [
      { sedeId: hotelA.sedeId, rol: 'administrador' },
      { sedeId: hotelA.sedeId, rol: 'contador' },
      { sedeId: hotelA.sedeSinRol, rol: 'recepcion' },
    ];
    for (const rol of casos) {
      const r = await admin('POST', RUTA, { nombre: 'Escalada', roles: [rol] });
      expect(r.estado, JSON.stringify(rol)).toBe(403);
      expect(r.json?.token).toBeUndefined();
    }
    const fuera = await como('administrador', 'hotelA', hotelA.sedeSinRol);
    expect((await fuera('GET', RUTA)).estado).toBe(403);
  });

  it('el administrador no ve, reenvía ni anula invitaciones fuera de su alcance', async () => {
    const dueno = await como('dueno');
    const otraSede = await invitar(dueno, hotelA.sedeSinRol);
    const deAdmin = await invitar(dueno, hotelA.sedeId, 'administrador');
    const admin = await como('administrador');
    const lista = JSON.stringify((await admin('GET', RUTA)).json);
    expect(lista).not.toContain(otraSede.invitacionId);
    expect(lista).not.toContain(deAdmin.invitacionId);
    for (const { invitacionId } of [otraSede, deAdmin]) {
      const reenvio = await admin('POST', `${RUTA}/${invitacionId}/reenviar`);
      expect([reenvio.estado, reenvio.json?.token]).toEqual([404, undefined]);
      expect((await admin('POST', `${RUTA}/${invitacionId}/anular`)).estado).toBe(404);
    }
    // Siguen vivas: el intento no las tocó.
    expect((await publica('consultar', { token: otraSede.token })).estado).toBe(200);
  });

  it('IDOR: el dueño de otro hotel no ve, reenvía ni anula; mismo 404 que un id inventado', async () => {
    const dueno = await como('dueno');
    const deA = await invitar(dueno, hotelA.sedeId);
    const duenoB = await como('dueno', 'hotelB');
    expect(JSON.stringify((await duenoB('GET', RUTA)).json)).not.toContain(deA.invitacionId);
    for (const accion of ['reenviar', 'anular']) {
      const ajena = await duenoB('POST', `${RUTA}/${deA.invitacionId}/${accion}`);
      const inventada = await duenoB('POST', `${RUTA}/${NINGUNA}/${accion}`);
      const rara = await duenoB('POST', `${RUTA}/'%20OR%201=1--/${accion}`);
      expect([ajena.estado, inventada.estado, rara.estado]).toEqual([404, 404, 404]);
      expect(ajena.json).toEqual(inventada.json);
    }
    expect((await publica('consultar', { token: deA.token })).estado).toBe(200);
    const enB = await duenoB('POST', RUTA, {
      nombre: 'Cruzada',
      roles: [{ sedeId: hotelA.sedeId, rol: 'recepcion' }],
    });
    expect([enB.estado, codigo(enB)]).toEqual([400, 'equipo.sede_invalida']);
  });
});

describe('invitaciones: cuerpo hostil y asignación masiva', () => {
  it('campos de más (empresaId, estado, usuario, token) dan 400', async () => {
    const dueno = await como('dueno');
    const rol = { sedeId: hotelA.sedeId, rol: 'recepcion' };
    const cuerpos = [
      { nombre: 'Masiva', roles: [rol], empresaId: hotelB.empresaId },
      { nombre: 'Masiva', roles: [rol], estado: 'aceptada' },
      { nombre: 'Masiva', roles: [rol], usuario: 'admin.centro' },
      { nombre: 'Masiva', roles: [{ ...rol, empresaId: hotelB.empresaId }] },
      { nombre: 'Masiva', roles: [{ sedeId: hotelA.sedeId, rol: 'dueno' }] },
      { nombre: ['Masiva'], roles: [rol] },
      { nombre: 'Masiva', roles: [] },
    ];
    for (const cuerpo of cuerpos) {
      const r = await dueno('POST', RUTA, cuerpo);
      expect(r.estado, JSON.stringify(cuerpo).slice(0, 90)).toBe(400);
    }
  });

  it('nombre con SQL, HTML, unicode raro, NUL o 10 KB: 201 o 4xx, nunca 500 ni traza', async () => {
    const dueno = await como('dueno');
    const nombres = [
      "Robert'); DROP TABLE public.invitaciones; --",
      '<img src=x onerror=alert(1)>',
      '‮anilorac‬ Ñáñez 👩‍👩‍👧',
      '​​​',
      'Ana\u0000Nul',
      '\uD800 rota',
      'x'.repeat(10_240),
      '   ',
    ];
    const creadas: string[] = [];
    for (const nombre of nombres) {
      const r = await dueno('POST', RUTA, {
        nombre,
        roles: [{ sedeId: hotelA.sedeId, rol: 'recepcion' }],
      });
      expect(r.estado, JSON.stringify(nombre).slice(0, 40)).toBeLessThan(500);
      if (INVISIBLE.some((c) => nombre.includes(c)) || !nombre.trim()) expect(r.estado).toBe(400);
      expect(r.texto).not.toMatch(SIN_TRAZA);
      if (r.estado === 201) {
        expect(r.json?.usuario).toMatch(/^[a-z][a-z0-9]{0,19}\.[a-z0-9]{2,24}$/);
        creadas.push(r.json?.invitacionId as string);
      }
    }
    for (const id of creadas) await dueno('POST', `${RUTA}/${id}/anular`);
  });
});

describe('invitaciones: el enlace como llave', () => {
  it('el token no aparece en el listado ni en los registros de la API', async () => {
    const dueno = await como('dueno');
    const inv = await invitar(dueno, hotelA.sedeId);
    const reenvio = await dueno('POST', `${RUTA}/${inv.invitacionId}/reenviar`);
    expect(reenvio.cabeceras['cache-control']).toBe('no-store');
    const lista = await dueno('GET', RUTA);
    expect(lista.texto).toContain(inv.invitacionId);
    expect(lista.texto).not.toContain(inv.token);
    expect(lista.texto).not.toContain(reenvio.json?.token as string);
    expect(lista.texto).not.toMatch(/"token"|"hash"/);
    await aceptarNueva(reenvio.json?.token as string);
    await new Promise((r) => setTimeout(r, 300));
    const log = readFileSync(registro, 'utf8');
    expect(log).not.toContain(inv.token);
    expect(log).not.toContain(reenvio.json?.token as string);
  });

  it('reenviar invalida el enlace anterior; anular invalida el vigente', async () => {
    const dueno = await como('dueno');
    const inv = await invitar(dueno, hotelA.sedeId);
    const nuevo = (await dueno('POST', `${RUTA}/${inv.invitacionId}/reenviar`)).json
      ?.token as string;
    expect(nuevo).not.toBe(inv.token);
    expect((await publica('consultar', { token: inv.token })).estado).toBe(410);
    expect((await aceptarNueva(inv.token)).estado).toBe(410);
    expect((await dueno('POST', `${RUTA}/${inv.invitacionId}/anular`)).estado).toBe(204);
    expect((await publica('consultar', { token: nuevo })).estado).toBe(410);
    expect((await aceptarNueva(nuevo)).estado).toBe(410);
    const otra = await dueno('POST', `${RUTA}/${inv.invitacionId}/reenviar`);
    expect([otra.estado, otra.json?.token]).toEqual([409, undefined]);
  });

  it('el tope de 50 pendientes no se rompe con invitaciones en paralelo', async () => {
    const duenoB = await como('dueno', 'hotelB');
    const respuestas = await Promise.all(
      Array.from({ length: 60 }, (_, i) =>
        duenoB('POST', RUTA, {
          nombre: `Rafaga ${i}`,
          roles: [{ sedeId: hotelB.sedeId, rol: 'recepcion' }],
        }),
      ),
    );
    const estados = respuestas.map((r) => r.estado);
    expect(estados.filter((e) => e >= 500)).toEqual([]);
    expect(estados.filter((e) => e === 201).length).toBeLessThanOrEqual(50);
    const lista = (await duenoB('GET', RUTA)).json?.invitaciones as { invitacionId: string }[];
    expect(lista.length).toBeLessThanOrEqual(50);
    for (const { invitacionId } of lista) await duenoB('POST', `${RUTA}/${invitacionId}/anular`);
  });
});
