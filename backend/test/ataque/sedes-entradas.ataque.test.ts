import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { codigo, SIN_TRAZA } from './apoyo-invitaciones';
import { como, tokenDe, estadoEnBase, restaurarHoteles, SEDES, sedeNueva } from './apoyo-sedes';
import { ipNueva, pedir } from './cliente';

/** Entradas hostiles y asignación masiva en las rutas de sedes (#63). */
const { hotelA, hotelB } = inject('entorno');
const crear = (nombre = 'Sede Ataque') => ({
  sedeId: randomUUID(),
  nombre,
  municipioCodigo: '05001',
});

afterAll(restaurarHoteles);

describe('sedes: asignación masiva y entradas hostiles', () => {
  it('campos de más al crear o editar: 400, sin cambiar estado ni empresa', async () => {
    const dueno = await como('dueno');
    const extras = [
      { estado: 'inactiva' },
      { empresaId: hotelB.empresaId },
      { zonaHoraria: 'Europe/Madrid' },
      { habitaciones: 5000 },
      { ciudad: 'Bogotá' },
    ];
    for (const extra of extras) {
      const alta = await dueno('POST', SEDES, { ...crear(), ...extra });
      const cambio = await dueno('PATCH', `${SEDES}/${hotelA.sedeSinRol}`, extra);
      expect([alta.estado, cambio.estado], JSON.stringify(extra)).toEqual([400, 400]);
    }
    expect(await estadoEnBase(hotelA.sedeSinRol)).toBe('activa');
  });

  it('__proto__ y constructor en el cuerpo: 400 y sin contaminar objetos', async () => {
    const dueno = await como('dueno');
    const base = JSON.stringify(crear()).slice(0, -1);
    for (const crudo of [
      `${base},"__proto__":{"esDueno":true,"estado":"inactiva"}}`,
      `${base},"constructor":{"prototype":{"estado":"inactiva"}}}`,
    ]) {
      const r = await pedir('POST', SEDES, {
        crudo,
        desde: ipNueva(),
        cabeceras: await cabecerasDe(),
      });
      expect(r.estado, crudo).toBe(400);
    }
    const lista = await dueno('GET', SEDES);
    expect(lista.estado).toBe(200);
  });

  it('nombre, municipio y RNT malformados: 400 con código, nunca 500', async () => {
    const dueno = await como('dueno');
    const malos: [Record<string, unknown>, number][] = [
      [{ nombre: 'Sede\u0000Nul' }, 400],
      [{ nombre: 'Sede​Invisible' }, 400],
      [{ nombre: '‮etneserp' }, 400],
      [{ nombre: 'ㅤㅤㅤ' }, 400],
      [{ nombre: 'a'.repeat(121) }, 400],
      [{ nombre: 'a'.repeat(100_000) }, 400],
      [{ nombre: 'Ź̂̃̄alg' }, 400],
      [{ nombre: 12345 }, 400],
      [{ nombre: null }, 400],
      [{ municipioCodigo: '00000' }, 400],
      [{ municipioCodigo: 76001 }, 400],
      [{ municipioCodigo: '７６００１' }, 400],
      [{ municipioCodigo: "76001' OR 1=1--" }, 400],
      [{ rnt: '12345678901' }, 400],
      [{ rnt: '-123' }, 400],
      [{ rnt: '1e3' }, 400],
      [{ rnt: '' }, 400],
      [{ rnt: 123 }, 400],
      [{ rnt: '١٢٣' }, 400],
      [{ sedeId: 'no-es-uuid' }, 400],
      [{ sedeId: null }, 400],
    ];
    for (const [cambio, esperado] of malos) {
      const r = await dueno('POST', SEDES, { ...crear(), ...cambio });
      const muestra = JSON.stringify(cambio).slice(0, 60);
      expect(r.estado, muestra).toBe(esperado);
      expect(r.texto, muestra).not.toMatch(SIN_TRAZA);
    }
  });

  it('JSON roto, un arreglo o un cuerpo enorme: 4xx sin traza', async () => {
    const cabeceras = await cabecerasDe();
    for (const crudo of ['{"sedeId":', '[]', 'null', `{"nombre":"${'x'.repeat(2_000_000)}"}`]) {
      const r = await pedir('POST', SEDES, { crudo, cabeceras, desde: ipNueva() });
      expect(r.estado, crudo.slice(0, 20)).toBeGreaterThanOrEqual(400);
      expect(r.estado, crudo.slice(0, 20)).toBeLessThan(500);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
  });

  it('inyección SQL en el nombre se guarda tal cual y no rompe nada', async () => {
    const dueno = await como('dueno');
    const nombre = "Sede'); UPDATE sedes SET estado='inactiva';--";
    const sedeId = await sedeNueva(dueno, nombre);
    const lista = await dueno('GET', SEDES);
    expect(lista.json?.sedes).toContainEqual(expect.objectContaining({ sedeId, nombre }));
    expect(await estadoEnBase(hotelB.sedeId)).toBe('activa');
    expect(await estadoEnBase(hotelA.sedeId)).toBe('activa');
  });
});

describe('sedes: nombres que difieren solo en mayúsculas raras', () => {
  // La API compara con toLocaleLowerCase de JavaScript y el índice único con lower() de PostgreSQL: donde no
  // coinciden (sigma final griega, İ turca), el dominio deja pasar el nombre y el índice lo rechaza.
  for (const [primero, segundo] of [
    ['ΟΔΟΣ Norte', 'οδοσ Norte'],
    ['İbagué Sur', 'ibagué Sur'],
  ] as const) {
    it(`crear «${segundo}» después de «${primero}»: 409 nombre repetido, nunca 500`, async () => {
      const dueno = await como('dueno');
      await sedeNueva(dueno, primero);
      const r = await dueno('POST', SEDES, crear(segundo));
      expect([r.estado, codigo(r)]).toEqual([409, 'sede.nombre_repetido']);
    });
  }

  it('renombrar una sede a la variante de otra: 409, nunca 500', async () => {
    const dueno = await como('dueno');
    await sedeNueva(dueno, 'ΚΑΦΕΣ Cafetal');
    const otra = await sedeNueva(dueno, 'Cafetal Dos');
    const r = await dueno('PATCH', `${SEDES}/${otra}`, { nombre: 'καφεσ Cafetal' });
    expect([r.estado, codigo(r)]).toEqual([409, 'sede.nombre_repetido']);
  });
});

/** Cabeceras del dueño de A para mandar cuerpos crudos. */
async function cabecerasDe(): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await tokenDe('dueno')}`, 'X-Gesthor-Sede': hotelA.sedeId };
}
