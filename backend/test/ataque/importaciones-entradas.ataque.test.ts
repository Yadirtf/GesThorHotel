import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { FUGA, limpio, registroDesde, TIPOS } from './apoyo-habitaciones';
import { codigo } from './apoyo-invitaciones';
import {
  aceptada,
  admin,
  carga,
  conTipo,
  entregar,
  fila,
  fotoTodo,
  IMPORTACIONES,
  limpiarImportaciones,
  sinRastro,
  subir,
  TIPO,
  ver,
} from './apoyo-importaciones';
import { despedir, type Empleado } from './apoyo-reservas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos y textos hostiles en la carga desde Excel (#78): nunca un 500 ni una carga atascada. */
const { hotelA } = inject('entorno');
let yo: Empleado;

usarIpsDesde(60);
beforeEach(async () => {
  await limpiarImportaciones();
  yo = await admin();
  await conTipo(yo.llamar);
});
afterAll(async () => {
  await despedir();
  await limpiarImportaciones();
});

/** Cada cuenta sube seis por minuto. */
async function todos(cuerpos: readonly unknown[], estado: number): Promise<void> {
  const antes = await fotoTodo();
  for (let i = 0; i < cuerpos.length; i += 6) {
    const { llamar } = await admin();
    for (const cuerpo of cuerpos.slice(i, i + 6))
      sinRastro(await subir(llamar, cuerpo), estado, JSON.stringify(cuerpo).slice(0, 120));
  }
  expect(await fotoTodo()).toEqual(antes);
}
const existente = async () => {
  const id = await aceptada(yo.llamar, [fila('101')]);
  await entregar({ ...hotelA, carga: { importacionId: id } });
};

describe('forma del cuerpo', () => {
  it('campos de más, tipos cambiados y límites pasados: 400 y nada guardado', async () => {
    const f = fila('101');
    const id = randomUUID();
    await todos(
      [
        ...['empresaId', 'sedeId', 'estado', 'creadas', 'cuantas', 'usuarioId'].map((campo) => ({
          ...carga([f]),
          [campo]: hotelA.sedeSinRol,
        })),
        ...['habitacionId', 'tipoId', 'estado', 'sedeId'].map((campo) =>
          carga([{ ...f, [campo]: id }]),
        ),
        ...[101, null, ['101'], { $gt: '' }, true, '1'.repeat(201)].map((n) => carga([fila(n)])),
        carga([fila('101', { piso: undefined })]),
        carga([fila('101', { piso: 1 })]),
        carga([fila('101', { tipo: null })]),
        carga([]),
        carga(Array.from({ length: 501 }, (_, i) => fila(String(i)))),
        { importacionId: id, filas: { 0: f, length: 1 } },
        { importacionId: `${id}\u0000`, filas: [f] },
        { importacionId: [id], filas: [f] },
        [],
        null,
      ],
      400,
    );
  });

  it('__proto__, JSON roto, enorme o muy anidado: 400 o 413', async () => {
    const cabeceras = {
      Authorization: `Bearer ${yo.token}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    const id = randomUUID();
    for (const [crudo, estado] of [
      [`{"importacionId":"${id}","filas":[{"numero":"1","tipo":"x","piso":null}`, 400],
      [
        `{"importacionId":"${id}","__proto__":{"x":1},"filas":[{"numero":"1","tipo":"${TIPO}","piso":null}]}`,
        400,
      ],
      [
        `{"importacionId":"${id}","filas":[{"__proto__":{"a":1},"numero":"1","tipo":"${TIPO}","piso":null}]}`,
        400,
      ],
      [`{"importacionId":"${id}","filas":${'['.repeat(20_000)}${']'.repeat(20_000)}}`, 400],
      [JSON.stringify(carga([fila('1'.repeat(110_000))])), 413],
    ] as const) {
      const r = await pedir('POST', IMPORTACIONES, { crudo, cabeceras, desde: ipNueva() });
      sinRastro(r, estado, crudo.slice(0, 90));
    }
  });
});

describe('textos hostiles', () => {
  it('SQL, marcado, invisibles, zalgo y sustitutos sueltos: 400 por fila sin repetir el texto', async () => {
    const malos = [
      "1'); DROP TABLE habitaciones;--",
      '<img src=x>',
      '=cmd|calc',
      '1\u0000',
      '\ud800',
      '1\u202e2',
      `e${'\u0301'.repeat(150)}`,
      ' ',
      '',
    ];
    for (const campo of ['numero', 'tipo', 'piso'] as const) {
      const { llamar } = await admin();
      const filas = malos.map((m, i) => ({ ...fila(`9${i}`), [campo]: m }));
      const r = await subir(llamar, carga(filas));
      sinRastro(r, 400, campo);
      expect(codigo(r), campo).toBe('importacion.filas_invalidas');
      const campos = Object.keys(r.json?.campos as object);
      const esperados =
        campo === 'piso'
          ? malos.flatMap((_, i) => (i <= 2 ? [] : [`filas.${i}.piso`]))
          : malos.map((_, i) => `filas.${i}.${campo}`);
      expect(campos, campo).toEqual(esperados);
      expect(r.texto).not.toMatch(/DROP|<img|cmd/);
    }
  });

  it.each([
    ['NUL en el tipo', { tipo: 'Doble\u0000' }],
    ['NUL en el piso', { piso: '\u0000' }],
    ['sustituto suelto en el tipo', { tipo: '\ud800' }],
    ['sustituto suelto en el piso', { piso: 'Piso \udc00' }],
  ])('en una fila cuyo número ya existe, %s no da 500', async (_, cambios) => {
    await existente();
    const r = await subir(yo.llamar, carga([fila('101', cambios), fila('102')]));
    expect(r.texto).not.toMatch(FUGA);
    expect(r.estado, r.texto).toBeLessThan(500);
  });

  it('500 filas con espacios raros hasta el límite del cuerpo se miden bien y responden pronto', async () => {
    const relleno = '\u3000'.repeat(12);
    const filas = Array.from({ length: 500 }, (_, i) =>
      fila(`${relleno}${1000 + i}`, { tipo: `${TIPO}${relleno}`, piso: `${relleno}P${i % 50}` }),
    );
    const inicio = performance.now();
    const id = await aceptada(yo.llamar, filas);
    expect(performance.now() - inicio).toBeLessThan(3_000);
    await entregar({ ...hotelA, carga: { importacionId: id } });
    expect((await ver(yo.llamar, id)).json).toMatchObject({ estado: 'lista', creadas: 500 });
  });

  it('expresiones regulares: 500 celdas casi válidas y largas no frenan la API', async () => {
    const casi = `${'A '.repeat(60)}!`;
    const filas = Array.from({ length: 500 }, () => fila(casi, { tipo: 'x', piso: 'y' }));
    const inicio = performance.now();
    sinRastro(await subir(yo.llamar, carga(filas)), 400, 'casi válidas');
    expect(performance.now() - inicio).toBeLessThan(2_000);
  });
});

describe('nombres que JavaScript y la base comparan distinto', () => {
  it.each([
    ['dos pisos nuevos en el archivo', ['ΟΔΟΣ', 'οδοσ']],
    ['dos pisos nuevos con İ', ['İbagué', 'ibagué']],
  ])('%s: rechaza o termina, nunca queda pendiente sin fin', async (_, pisos) => {
    const c = carga(pisos.map((piso, i) => fila(`40${i}`, { piso })));
    const r = await subir(yo.llamar, c);
    expect([202, 400], r.texto).toContain(r.estado);
    if (r.estado === 400) return;
    await entregar({ ...hotelA, carga: { importacionId: c.importacionId } }).catch(() => undefined);
    expect((await ver(yo.llamar, c.importacionId)).json?.estado).not.toBe('pendiente');
  });

  it('un tipo creado como ΟΔΟΣ no confunde al que se escribió οδοσ', async () => {
    const t = { tipoId: randomUUID(), nombre: 'ΟΔΟΣ', capacidad: 2, camas: { doble: 1 } };
    limpio(await yo.llamar('POST', TIPOS, { ...t, amenidades: [] }), 201, 'tipo');
    const r = await subir(yo.llamar, carga([fila('501', { tipo: 'οδοσ' })]));
    expect([202, 400], r.texto).toContain(r.estado);
  });

  it('el registro de la API no guarda lo que se escribió en las filas', async () => {
    const marca = registroDesde().length;
    const secreto = `Privado ${randomUUID().slice(0, 8)}`;
    await existente();
    await subir(yo.llamar, carga([fila('101', { tipo: `${secreto}\u0000` }), fila('102')]));
    await new Promise((listo) => setTimeout(listo, 500));
    expect(registroDesde(marca)).not.toContain(secreto);
  });
});
