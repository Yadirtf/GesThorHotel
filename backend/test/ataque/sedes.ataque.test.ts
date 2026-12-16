import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { codigo, SIN_TRAZA } from './apoyo-invitaciones';
import { como, estadoEnBase, filasConId, idsDe, restaurarHoteles, SEDES } from './apoyo-sedes';
import { ipNueva, pedir } from './cliente';

/** Ataques a la autorización y al aislamiento de las rutas de sedes (#63): solo el dueño, solo su hotel. */
const { hotelA, hotelB } = inject('entorno');
const crear = (nombre = 'Sede Ataque') => ({
  sedeId: randomUUID(),
  nombre,
  municipioCodigo: '05001',
});
const rutas = (sedeId: string): [string, string, unknown?][] => [
  ['GET', SEDES],
  ['POST', SEDES, crear()],
  ['PATCH', `${SEDES}/${sedeId}`, { nombre: 'Tomada' }],
  ['POST', `${SEDES}/${sedeId}/desactivar`],
  ['POST', `${SEDES}/${sedeId}/reactivar`],
];

afterAll(restaurarHoteles);

describe('sedes: quién puede', () => {
  it('sin token o con un token falsificado: 401 en las cinco rutas', async () => {
    const falso = 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.';
    for (const [metodo, ruta, cuerpo] of rutas(hotelA.sedeSinRol)) {
      const sin = await pedir(metodo, ruta, { cuerpo, desde: ipNueva() });
      const conFalso = await pedir(metodo, ruta, {
        cuerpo,
        desde: ipNueva(),
        cabeceras: { Authorization: `Bearer ${falso}`, 'X-Gesthor-Sede': hotelA.sedeId },
      });
      expect([sin.estado, conFalso.estado], `${metodo} ${ruta}`).toEqual([401, 401]);
    }
    expect(await estadoEnBase(hotelA.sedeSinRol)).toBe('activa');
  });

  it('administrador y recepción del mismo hotel: 403 en las cinco rutas y nada cambia', async () => {
    for (const quien of ['administrador', 'recepcion'] as const) {
      const llamar = await como(quien);
      for (const [metodo, ruta, cuerpo] of rutas(hotelA.sedeSinRol)) {
        const r = await llamar(metodo, ruta, cuerpo);
        expect(r.estado, `${quien} ${metodo} ${ruta}`).toBe(403);
        expect(r.texto).not.toContain('Playa');
      }
    }
    expect(await estadoEnBase(hotelA.sedeSinRol)).toBe('activa');
  });

  it('el dueño de otro hotel con la sede de A en la cabecera: 403', async () => {
    const duenoB = await como('dueno', 'hotelB', hotelA.sedeId);
    for (const [metodo, ruta, cuerpo] of rutas(hotelA.sedeSinRol)) {
      expect((await duenoB(metodo, ruta, cuerpo)).estado, `${metodo} ${ruta}`).toBe(403);
    }
  });
});

describe('sedes: IDOR entre hoteles', () => {
  it('la lista solo trae sedes del propio hotel', async () => {
    const r = await (await como('dueno'))('GET', SEDES);
    expect(r.estado).toBe(200);
    expect(r.cabeceras['cache-control']).toContain('no-store');
    expect(idsDe(r)).toEqual(expect.arrayContaining([hotelA.sedeId, hotelA.sedeSinRol]));
    expect(r.texto).not.toContain(hotelB.sedeId);
    expect(r.texto).not.toContain(hotelB.empresaId);
  });

  it('editar, desactivar o reactivar una sede de B desde A: el mismo 404 que una inventada', async () => {
    const duenoA = await como('dueno');
    const inventada = randomUUID();
    for (const [metodo, sufijo, cuerpo] of [
      ['PATCH', '', { nombre: 'Robada', rnt: '999' }],
      ['POST', '/desactivar'],
      ['POST', '/reactivar'],
    ] as const) {
      const ajena = await duenoA(metodo, `${SEDES}/${hotelB.sedeSinRol}${sufijo}`, cuerpo);
      const nadie = await duenoA(metodo, `${SEDES}/${inventada}${sufijo}`, cuerpo);
      expect([ajena.estado, codigo(ajena)]).toEqual([404, 'sede.no_encontrada']);
      expect(ajena.json).toEqual(nadie.json);
    }
    expect(await estadoEnBase(hotelB.sedeSinRol)).toBe('activa');
    const listaB = await (await como('dueno', 'hotelB'))('GET', SEDES);
    expect(listaB.texto).not.toContain('Robada');
  });

  it('crear en A con el id de una sede de B no toca la de B ni delata que existe', async () => {
    const duenoA = await como('dueno');
    const conIdAjeno = await duenoA('POST', SEDES, { ...crear('Gemela'), sedeId: hotelB.sedeId });
    const conIdNuevo = await duenoA('POST', SEDES, crear('Gemela Dos'));
    expect(conIdAjeno.estado).toBeLessThan(500);
    expect(conIdAjeno.estado).toBe(conIdNuevo.estado);
    expect(conIdAjeno.texto).not.toContain('Centro');
    const filas = await filasConId(hotelB.sedeId);
    expect(filas.filter((f) => f.empresa_id === hotelB.empresaId)).toHaveLength(1);
    const listaB = await (await como('dueno', 'hotelB'))('GET', SEDES);
    expect(listaB.texto).not.toContain('Gemela');
  });

  it('un id de ruta que no es uuid, con mayúsculas o con trucos de ruta: nunca 500 ni otra sede', async () => {
    const duenoA = await como('dueno');
    const casos = ["1' OR '1'='1", '..%2F..%2Fequipo', hotelB.sedeSinRol.toUpperCase(), '%00'];
    for (const id of casos) {
      const r = await duenoA('POST', `${SEDES}/${encodeURIComponent(id)}/desactivar`);
      expect(r.estado, id).toBe(404);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
    expect(await estadoEnBase(hotelB.sedeSinRol)).toBe('activa');
  });
});
