import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  foto,
  HABITACIONES,
  limpio,
  lote,
  PISOS,
  type Sembrado,
  sembrar,
  tipo,
  TIPOS,
} from './apoyo-habitaciones';
import { codigo } from './apoyo-invitaciones';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Aislamiento y autorización del inventario (#65, #187): otra empresa, otra sede, sin rol y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
let centro: Sembrado;
let playa: Sembrado;
let ajeno: Sembrado;

usarIpsDesde(165);
beforeAll(async () => {
  await restaurarHoteles();
  centro = await sembrar(await como('dueno'));
  playa = await sembrar(await como('dueno', 'hotelA', hotelA.sedeSinRol));
  ajeno = await sembrar(await como('dueno', 'hotelB'));
});
afterAll(restaurarHoteles);

const fotos = async () => [await foto(hotelA.empresaId), await foto(hotelB.empresaId)];

/** Cada verbo que recibe un id en la ruta, con un cuerpo que sería válido. */
const verbos = (ids: Sembrado): [string, string, unknown][] => [
  ['PATCH', `${HABITACIONES}/${ids.habitacionId}`, { numero: '999' }],
  ['PATCH', `${HABITACIONES}/${ids.habitacionId}`, {}],
  ['POST', `${HABITACIONES}/${ids.habitacionId}/desactivar`, undefined],
  ['POST', `${HABITACIONES}/${ids.habitacionId}/reactivar`, undefined],
  ['DELETE', `${HABITACIONES}/${ids.habitacionId}`, undefined],
  ['PATCH', `${PISOS}/${ids.pisoId}`, { nombre: 'Tomado' }],
  ['DELETE', `${PISOS}/${ids.pisoId}`, undefined],
  ['PATCH', `${TIPOS}/${ids.tipoId}`, { nombre: 'Tomado' }],
  ['DELETE', `${TIPOS}/${ids.tipoId}`, undefined],
];
const inventado = (): Sembrado => ({
  tipoId: randomUUID(),
  pisoId: randomUUID(),
  habitacionId: randomUUID(),
});
const sinPeticion = (texto: string) => {
  const { codigo: c, mensaje, campos } = JSON.parse(texto) as Record<string, unknown>;
  return { c, mensaje, campos };
};

describe('inventario: ids ajenos en la ruta', () => {
  it('otra empresa, otra sede propia, inventado y no-uuid: el mismo 404, y nada cambia', async () => {
    const antes = await fotos();
    for (const quien of ['dueno', 'administrador'] as const) {
      const llamar = await como(quien);
      const noUuid = { tipoId: "1' OR 1=1--", pisoId: '%00', habitacionId: '__proto__' };
      const casos = [inventado(), playa, ajeno, noUuid].map((ids) =>
        verbos({
          tipoId: encodeURI(ids.tipoId),
          pisoId: ids.pisoId,
          habitacionId: ids.habitacionId,
        }),
      );
      for (const [i, [metodo, ruta, cuerpo]] of casos[0]!.entries()) {
        const referencia = await llamar(metodo, ruta, cuerpo);
        limpio(referencia, 404, `${quien} ${metodo} ${ruta}`);
        for (const caso of casos.slice(1)) {
          const [m, r, c] = caso[i]!;
          const respuesta = await llamar(m, r, c);
          limpio(respuesta, 404, `${quien} ${m} ${r}`);
          expect(sinPeticion(respuesta.texto)).toEqual(sinPeticion(referencia.texto));
        }
      }
    }
    expect(await fotos()).toEqual(antes);
  });

  it('el dueño de las dos sedes no toca la que no tiene activa, ni nombrándola por otra vía', async () => {
    const antes = await fotos();
    const token = await tokenDe('dueno');
    for (const [metodo, ruta, cuerpo] of verbos(playa)) {
      const r = await pedir(metodo, `${ruta}?sedeId=${hotelA.sedeSinRol}`, {
        cuerpo,
        desde: ipNueva(),
        cabeceras: {
          Authorization: `Bearer ${token}`,
          'X-Gesthor-Sede': hotelA.sedeId,
          'X-Sede-Id': hotelA.sedeSinRol,
        },
      });
      limpio(r, 404, `${metodo} ${ruta}`);
    }
    expect(await fotos()).toEqual(antes);
  });

  it('cada sede lista solo lo suyo', async () => {
    const desdeCentro = (await (await como('dueno'))('GET', HABITACIONES)).texto;
    const enPlaya = await como('dueno', 'hotelA', hotelA.sedeSinRol);
    const desdePlaya = (await enPlaya('GET', `${HABITACIONES}?sedeId=${hotelA.sedeId}`)).texto;
    for (const id of Object.values(centro)) {
      expect([desdeCentro.includes(id), desdePlaya.includes(id)]).toEqual([true, false]);
    }
    for (const id of [...Object.values(playa), ...Object.values(ajeno)]) {
      expect(desdeCentro).not.toContain(id);
    }
  });
});

describe('inventario: ids ajenos dentro del cuerpo', () => {
  it('tipo o piso de otra sede o de otra empresa: 400 igual que uno inventado', async () => {
    const antes = await fotos();
    const admin = await como('administrador');
    const mia = `${HABITACIONES}/${centro.habitacionId}`;
    const respuestas = [];
    for (const otro of [inventado(), playa, ajeno]) {
      const porTipo = await admin('POST', HABITACIONES, lote(otro.tipoId, ['201']));
      const piso = { pisoId: otro.pisoId };
      const porPiso = await admin('POST', HABITACIONES, lote(centro.tipoId, ['201'], piso));
      const cambiaTipo = await admin('PATCH', mia, { tipoId: otro.tipoId });
      const cambiaPiso = await admin('PATCH', mia, { pisoId: otro.pisoId });
      const grupo = [porTipo, porPiso, cambiaTipo, cambiaPiso];
      grupo.forEach((r, i) => limpio(r, 400, `caso ${i}`));
      respuestas.push(grupo.map((r) => sinPeticion(r.texto)));
    }
    expect(respuestas[1]).toEqual(respuestas[0]);
    expect(respuestas[2]).toEqual(respuestas[0]);
    expect(respuestas[0]!.map((r) => r.c)).toEqual([
      'habitacion.tipo_invalido',
      'habitacion.piso_invalido',
      'habitacion.tipo_invalido',
      'habitacion.piso_invalido',
    ]);
    expect(await fotos()).toEqual(antes);
  });

  it('crear con un id que ya usa otra empresa: se crea aquí y la fila ajena no cambia', async () => {
    const antes = await foto(hotelB.empresaId);
    const admin = await como('administrador');
    const t = tipo({ tipoId: ajeno.tipoId });
    limpio(await admin('POST', TIPOS, t), 201, 'tipo');
    const l = lote(t.tipoId, ['301'], { pisoId: ajeno.pisoId, nombre: 'Tercero' });
    l.habitaciones[0]!.habitacionId = ajeno.habitacionId;
    limpio(await admin('POST', HABITACIONES, l), 201, 'lote');
    expect(await foto(hotelB.empresaId)).toEqual(antes);
  });

  it('crear con un id de otra sede propia: 409 sin datos de ella, y no se mueve', async () => {
    const antes = await foto(hotelA.empresaId);
    const admin = await como('administrador');
    const l = lote(centro.tipoId, ['401']);
    l.habitaciones[0]!.habitacionId = playa.habitacionId;
    const piso = { pisoId: playa.pisoId, nombre: 'Cuarto' };
    for (const r of [
      await admin('POST', HABITACIONES, l),
      await admin('POST', HABITACIONES, lote(centro.tipoId, ['401'], piso)),
      await admin('POST', TIPOS, tipo({ tipoId: playa.tipoId })),
    ]) {
      limpio(r, 409, 'id de otra sede');
      expect(String(codigo(r))).toMatch(/\.id_en_uso$/);
    }
    expect(await foto(hotelA.empresaId)).toEqual(antes);
  });
});

describe('inventario: sin rol o sin sesión', () => {
  it('recepción, administrador en sede sin rol, token falso y sin token: 403 o 401 en todo', async () => {
    const antes = await fotos();
    const recepcion = await como('recepcion');
    const fueraDeSede = await como('administrador', 'hotelA', hotelA.sedeSinRol);
    const enOtroHotel = await como('dueno', 'hotelA', hotelB.sedeId);
    const conToken = (cabeceras: Record<string, string>) => (m: string, r: string, c?: unknown) =>
      pedir(m, r, { cuerpo: c, cabeceras, desde: ipNueva() });
    const token = await tokenDe('dueno');
    const roto = `${token.slice(0, -4)}AAAA`;
    const rutas: [string, string, unknown][] = [
      ['GET', HABITACIONES, undefined],
      ['POST', HABITACIONES, lote(centro.tipoId, ['501'])],
      ['POST', TIPOS, tipo()],
      ...verbos(centro),
    ];
    for (const [metodo, ruta, cuerpo] of rutas) {
      for (const llamar of [recepcion, fueraDeSede, enOtroHotel]) {
        limpio(await llamar(metodo, ruta, cuerpo), 403, `${metodo} ${ruta}`);
      }
      for (const falso of [undefined, `Bearer ${roto}`]) {
        const cabeceras: Record<string, string> = falso ? { Authorization: falso } : {};
        limpio(await conToken(cabeceras)(metodo, ruta, cuerpo), 401, `${metodo} ${ruta}`);
      }
    }
    expect(await fotos()).toEqual(antes);
  });
});
