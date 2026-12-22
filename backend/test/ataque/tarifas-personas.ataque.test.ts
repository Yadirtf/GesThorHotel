import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { estados, tipo, TIPOS } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import {
  cuerpoDe,
  fotoTarifas,
  libre,
  type Peticion,
  type TarifaSembrada,
  TARIFAS,
  TEMPORADAS,
  tipoNuevo,
} from './apoyo-tarifas';
import {
  fila,
  leidoDe,
  limpia,
  SEGUN,
  SEGUN_LEIDO,
  sembrarPorPersonas,
} from './apoyo-tarifas-personas';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Precio según las personas (#194): app vieja contra nueva, aislamiento y permisos. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
let llamar: Llamar;
let mia: TarifaSembrada;

usarIpsDesde(126);
beforeEach(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
  mia = await sembrarPorPersonas(llamar);
});
afterAll(restaurarHoteles);

const laMia = () => `${TEMPORADAS}/${mia.temporadaId}`;
const segun = (precio = '120000') => ({ precios: [fila(mia.tipoId, precio, SEGUN)] });
const fijo = (precio = '130000') => ({ precios: [fila(mia.tipoId, precio, null)] });
const vieja = (precio = '130000') => ({ precios: [fila(mia.tipoId, precio)] });
const cobraPorPersonas = (r: Respuesta, muestra: string) => {
  limpia(r, 409, muestra);
  expect(codigo(r), muestra).toBe('tarifa.cobra_por_personas');
};
const intacta = async (trabajo: () => Promise<void>) => {
  const fotos = async () => [await fotoTarifas(empresaId), await fotoTarifas(hotelB.empresaId)];
  const antes = await fotos();
  await trabajo();
  expect(await fotos()).toEqual(antes);
};

describe('por personas: una app anterior', () => {
  it('no borra el esquema en ninguna ruta, ni metida entre precios que sí lo dicen', () =>
    intacta(async () => {
      const otro = tipo();
      expect((await llamar('POST', TIPOS, otro)).estado).toBe(201);
      const mezcla = { precios: [fila(otro.tipoId, '99000', SEGUN), ...vieja().precios] };
      for (const cuerpo of [vieja(), vieja('120000'), mezcla]) {
        cobraPorPersonas(await llamar('PATCH', TARIFAS, cuerpo), 'base');
        cobraPorPersonas(await llamar('PATCH', laMia(), { nombre: 'X1', ...cuerpo }), 'editar');
        cobraPorPersonas(await llamar('POST', TEMPORADAS, libre(mia.tipoId, cuerpo)), 'crear');
      }
    }));

  it('sí cambia nombre y fechas sin perder el esquema, y quita el precio de la temporada', async () => {
    const r = await llamar('PATCH', laMia(), { nombre: 'Renombrada', hasta: '2028-01-20' });
    limpia(r, 200, 'renombrar');
    expect((await leidoDe(llamar, mia)).temporada).toMatchObject({ porPersonas: SEGUN_LEIDO });
    // Con otro tipo al lado: una temporada no puede quedar sin precios.
    const quitar = { precios: [fila(mia.tipoId, null), fila(await tipoNuevo(llamar), '99000')] };
    limpia(await llamar('PATCH', laMia(), quitar), 200, 'quitar');
    const { base, temporada } = await leidoDe(llamar, mia);
    expect(temporada).toBeUndefined();
    expect(base).toMatchObject({ porPersonas: SEGUN_LEIDO });
    // Volver a ponerlo sin decirlo taparía el esquema base.
    cobraPorPersonas(await llamar('PATCH', laMia(), vieja()), 'reponer');
  });

  it('veinte a la vez, vieja y nueva: la vieja nunca gana al esquema ya puesto', async () => {
    for (const ruta of [TARIFAS, laMia()]) {
      limpia(await llamar('PATCH', TARIFAS, fijo('100000')), 200, 'base fija');
      limpia(await llamar('PATCH', ruta, fijo('100000')), 200, 'fijo');
      const rs = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          llamar('PATCH', ruta, i % 2 ? segun(`${120 + i}000`) : vieja(`${200 + i}000`)),
        ),
      );
      rs.forEach((r, i) => {
        if (i % 2 || r.estado === 200) limpia(r, 200, `${ruta} ${i}`);
        else cobraPorPersonas(r, `${ruta} ${i}`);
      });
      const leido = await leidoDe(llamar, mia);
      const final = ruta === TARIFAS ? leido.base : leido.temporada;
      expect(final).toMatchObject({ porPersonas: SEGUN_LEIDO });
      // Nunca un precio de una petición con el esquema de otra.
      expect(Number.parseInt((final as unknown as { precio: string }).precio)).toBeLessThan(200000);
    }
  });

  it('crear la misma temporada a la vez con y sin esquema: queda una sola versión', async () => {
    limpia(await llamar('PATCH', TARIFAS, fijo()), 200, 'base fija');
    const nueva = libre(mia.tipoId, segun());
    const antigua = { ...nueva, ...vieja('120000') };
    const rs = await Promise.all(
      Array.from({ length: 20 }, (_, i) => llamar('POST', TEMPORADAS, i % 2 ? nueva : antigua)),
    );
    expect(estados(rs)).toEqual({ 201: 10, 409: 10 });
    const creadas = rs.filter((r) => r.estado === 201);
    expect(new Set(creadas.map((r) => r.texto)).size).toBe(1);
    const { temporada } = await leidoDe(llamar, { ...mia, temporadaId: nueva.temporadaId });
    expect(creadas[0]!.json?.precios).toEqual([temporada]);
  });
});

describe('por personas: aislamiento y permisos', () => {
  it('un tipo ajeno que cobra por personas responde igual que uno inventado', async () => {
    const enPlaya = await sembrarPorPersonas(await como('dueno', 'hotelA', playa));
    const enB = await sembrarPorPersonas(await como('dueno', 'hotelB'));
    await intacta(async () => {
      const vistas: unknown[] = [];
      for (const tipoId of [randomUUID(), enPlaya.tipoId, enB.tipoId]) {
        for (const p of [fila(tipoId, '130000'), fila(tipoId, '130000', SEGUN)]) {
          const cuerpo = { precios: [p] };
          const rs = [
            await llamar('PATCH', TARIFAS, cuerpo),
            await llamar('POST', TEMPORADAS, libre(tipoId, cuerpo)),
            await llamar('PATCH', laMia(), cuerpo),
          ];
          rs.forEach((r) => limpia(r, 400, 'ajeno'));
          vistas.push(...rs.map(cuerpoDe));
        }
      }
      expect(new Set(vistas.map((v) => JSON.stringify(v))).size).toBe(1);
      expect(vistas[0]).toMatchObject({ codigo: 'tarifa.tipo_invalido' });
    });
  });

  it('el mismo id de tipo en otra empresa: sus esquemas no se mezclan', async () => {
    const enB = await como('dueno', 'hotelB');
    expect((await enB('POST', TIPOS, tipo({ tipoId: mia.tipoId }))).estado).toBe(201);
    const deA = await fotoTarifas(empresaId);
    const r = await enB('PATCH', TARIFAS, vieja());
    limpia(r, 200, 'fijo en B');
    expect(r.json?.base).toEqual([{ tipoId: mia.tipoId, precio: '130000.00', porPersonas: null }]);
    expect(await fotoTarifas(empresaId)).toEqual(deA);
  });

  it('sin permiso, en sede ajena o sin sesión: 403 y 401 antes de mirar el cuerpo', () =>
    intacta(async () => {
      const sinPermiso = [
        await como('recepcion'),
        await como('administrador', 'hotelA', playa),
        await como('dueno', 'hotelB', centro),
      ];
      const roto = { precios: [fila(mia.tipoId, '1', { una: -1 })] };
      for (const cuerpo of [segun('125000'), fijo(), vieja(), roto]) {
        const peticiones: Peticion[] = [
          ['PATCH', TARIFAS, cuerpo],
          ['POST', TEMPORADAS, libre(mia.tipoId, cuerpo)],
          ['PATCH', laMia(), cuerpo],
        ];
        for (const [metodo, ruta, c] of peticiones) {
          for (const otro of sinPermiso) limpia(await otro(metodo, ruta, c), 403, ruta);
          const cabeceras = { 'X-Gesthor-Sede': centro };
          const anonima = await pedir(metodo, ruta, { cuerpo: c, cabeceras, desde: ipNueva() });
          limpia(anonima, 401, ruta);
        }
      }
    }));
});
