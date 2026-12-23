import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { consultar, HABITACIONES } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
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
  ver,
} from './apoyo-importaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir } from './apoyo-reservas';
import { como, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede subir y ver una carga desde Excel (#78), y qué se sabe de las ajenas. */
const { hotelA, hotelB } = inject('entorno');
let centro: Llamar;
let playa: Llamar;
let deB: Llamar;
let mia: string;
let dePlaya: string;
let ajena: string;

usarIpsDesde(20);
beforeAll(async () => {
  await limpiarPines();
  await limpiarImportaciones();
  centro = (await admin()).llamar;
  playa = (await admin('hotelA', hotelA.sedeSinRol)).llamar;
  deB = (await admin('hotelB')).llamar;
  for (const llamar of [centro, playa, deB]) await conTipo(llamar);
  mia = await aceptada(centro, [fila('101')]);
  dePlaya = await aceptada(playa, [fila('201', { piso: 'Piso Playa' })]);
  ajena = await aceptada(deB, [fila('301', { piso: 'Piso Ajeno' })]);
});
afterAll(async () => {
  await limpiarPines();
  await despedir();
  await limpiarImportaciones();
});

const ultimaDe = async (llamar: Llamar) =>
  (await llamar('GET', `${IMPORTACIONES}/ultima`)).json?.importacion as {
    importacionId: string;
  } | null;

describe('sin permiso', () => {
  it('sin token, falsificado o de un rol sin permiso: 401 o 403 y nada cambia', async () => {
    const antes = await fotoTodo();
    const rutas = [
      ['POST', IMPORTACIONES],
      ['GET', `${IMPORTACIONES}/${mia}`],
      ['GET', `${IMPORTACIONES}/ultima`],
    ] as const;
    const token = await tokenDe('administrador');
    const [cabeza, , firma] = token.split('.');
    const otroCuerpo = Buffer.from('{"sub":"x","sid":"y"}').toString('base64url');
    for (const Authorization of [undefined, 'Bearer x', `Bearer ${cabeza}.${otroCuerpo}.${firma}`])
      for (const [metodo, ruta] of rutas) {
        const cabeceras = {
          'X-Gesthor-Sede': hotelA.sedeId,
          ...(Authorization ? { Authorization } : {}),
        };
        const cuerpo = metodo === 'POST' ? carga([fila('109')]) : undefined;
        const r = await pedir(metodo, ruta, { cabeceras, cuerpo, desde: ipNueva() });
        sinRastro(r, 401, `${metodo} ${ruta}`);
      }
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      const { llamar } = await personalCon(rol);
      for (const [metodo, ruta] of rutas) {
        const r = await llamar(metodo, ruta, metodo === 'POST' ? carga([fila('109')]) : undefined);
        sinRastro(r, 403, `${rol} ${metodo} ${ruta}`);
      }
    }
    expect(await fotoTodo()).toEqual(antes);
  });

  it('una sesión con PIN no sube ni ve; si la persona asciende a administradora, deja de valer', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const p = await personaConPin();
    const llamar = conToken((await abrirConPin(caja.cookie, p)).token, hotelA.sedeId);
    for (const estado of [403, 401]) {
      sinRastro(await subir(llamar, carga([fila('109')])), estado, 'subir con PIN');
      sinRastro(await ver(llamar, mia), estado, 'ver con PIN');
      sinRastro(await llamar('GET', `${IMPORTACIONES}/ultima`), estado, 'última con PIN');
      await consultar(`UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1`, [
        p.miembroId,
      ]);
    }
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [p.miembroId]);
  });

  it('con la cabecera de una sede o empresa ajena: 403', async () => {
    const { token } = await admin();
    for (const sede of [hotelA.sedeSinRol, hotelB.sedeId, randomUUID()]) {
      const llamar = conToken(token, sede);
      sinRastro(await subir(llamar, carga([fila('109')])), 403, sede);
      sinRastro(await ver(llamar, dePlaya), 403, sede);
    }
  });
});

describe('ids ajenos', () => {
  it('ver una de otra empresa o de otra sede responde igual que una inventada', async () => {
    const inventada = await ver(centro, randomUUID());
    sinRastro(inventada, 404, 'inventada');
    for (const id of [ajena, dePlaya, ajena.toUpperCase(), 'x', '%00', `${mia}'--`]) {
      const r = await ver(centro, id);
      expect([r.estado, r.texto], id).toEqual([404, inventada.texto]);
    }
    const duena = await como('dueno');
    expect((await ver(duena, dePlaya)).texto).toBe(inventada.texto);
    expect((await ultimaDe(duena))?.importacionId).toBe(mia);
    expect((await ultimaDe(playa))?.importacionId).toBe(dePlaya);
    expect((await ultimaDe(deB))?.importacionId).toBe(ajena);
  });

  it('subir con el id de otra empresa crea la propia sin tocar ni revelar la ajena', async () => {
    const guardada = () =>
      consultar(
        'SELECT to_jsonb(i)::text AS f FROM importaciones_habitaciones i WHERE empresa_id = $1',
        [hotelB.empresaId],
      );
    const antes = await guardada();
    await entregar({ ...hotelA, carga: { importacionId: mia } });
    const { llamar } = await admin();
    const r = await subir(llamar, carga([fila('102')], ajena));
    sinRastro(r, 202, 'id de otra empresa');
    expect(r.json).toMatchObject({ estado: 'pendiente', cuantas: 1, fallos: [] });
    await entregar({ ...hotelA, carga: { importacionId: ajena } });
    expect((await ver(llamar, ajena)).json).toMatchObject({ estado: 'lista', creadas: 1 });
    expect((await ver(deB, ajena)).json).toMatchObject({ estado: 'pendiente' });
    expect(await guardada()).toEqual(antes);
  });

  it('subir con el id de otra sede: 409 sin datos de ella, y no se queda nada', async () => {
    const { llamar } = await admin();
    const antes = await fotoTodo();
    for (const numero of ['201', '103']) {
      const r = await subir(llamar, carga([fila(numero)], dePlaya));
      sinRastro(r, 409, numero);
      expect(codigo(r)).toBe('importacion.id_en_uso');
      expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    }
    expect(await fotoTodo()).toEqual(antes);
  });

  it('un tipo que solo existe en otra sede es desconocido, sin decir que existe allá', async () => {
    const nombre = `Secreto ${randomUUID().slice(0, 8)}`;
    await consultar(
      `INSERT INTO tipos_habitacion (empresa_id, sede_id, id, nombre, capacidad, camas, amenidades)
       VALUES ($1, $2, gen_random_uuid(), $3, 2, '{"doble":1}', '{}')`,
      [hotelA.empresaId, hotelA.sedeSinRol, nombre],
    );
    const { llamar } = await admin();
    const [real, inventado] = [
      await subir(llamar, carga([fila('104', { tipo: nombre })])),
      await subir(llamar, carga([fila('104', { tipo: 'Inventado' })])),
    ];
    sinRastro(real, 400, 'tipo de otra sede');
    expect(real.texto).toBe(inventado.texto);
  });

  it('«importaciones» no se cuela por las rutas de una habitación', async () => {
    for (const [metodo, ruta] of [
      ['DELETE', IMPORTACIONES],
      ['DELETE', `${IMPORTACIONES}/${mia}`],
      ['PUT', `${IMPORTACIONES}/${mia}`],
      ['POST', `${IMPORTACIONES}/desactivar`],
      ['GET', `${HABITACIONES}/${mia}`],
    ] as const)
      sinRastro(await centro(metodo, ruta), 404, `${metodo} ${ruta}`);
  });
});
