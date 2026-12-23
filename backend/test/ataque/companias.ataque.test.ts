import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  buscar,
  BUSQUEDAS,
  compania,
  type CompaniaPedida,
  COMPANIAS,
  companiasEnBase,
  conCompania,
  filaDe,
  hallados,
  reactivar,
  rutaDe,
  sinFuga,
  sinTocar,
  vaciarCompanias,
} from './apoyo-companias';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { gerentes } from './apoyo-planes';
import { conToken, despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Empresas y agencias (#92): otro hotel, otra sede, sin rol, con PIN y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
let admin: Llamar;
let recepcion: Llamar;
let deB: Llamar;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;

usarIpsDesde(6912);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await vaciarCompanias();
  admin = (await gerentes(1))[0]!.llamar;
  recepcion = (await recepcionistas(1))[0]!.llamar;
  deB = await como('dueno', 'hotelB');
  mia = await conCompania(admin, { razonSocial: 'Viajes Propios' });
  ajena = await conCompania(deB, { razonSocial: 'Secreto Del Vecino' });
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await limpiarPines();
  await restaurarHoteles();
});

/** Todas las rutas, con cuerpos que servirían a quien sí puede. */
const intentos = (id: string) =>
  [
    ['POST', BUSQUEDAS, { texto: '', archivadas: false }],
    ['POST', COMPANIAS, compania()],
    ['GET', rutaDe(id), undefined],
    ['PATCH', rutaDe(id), { version: 1, razonSocial: 'Robada' }],
    ['POST', archivar(id), undefined],
    ['POST', reactivar(id), undefined],
  ] as const;

describe('ids de otro hotel', () => {
  it('leer, editar, archivar y reactivar: el mismo 404 que uno inventado, y nada cambia', () =>
    sinTocar(async () => {
      const inventada = cuerpoDe(await admin('GET', rutaDe(randomUUID())));
      for (const id of [
        ...[ajena.companiaId, ajena.companiaId.toUpperCase(), '%00', '__proto__', 'busquedas'],
        ...[encodeURIComponent("' OR 1=1--"), `${mia.companiaId}%20`, `{${mia.companiaId}}`],
      ])
        for (const [metodo, ruta, cuerpo] of intentos(id).slice(2)) {
          const r = await admin(metodo, ruta, cuerpo);
          sinFuga(r, 404, `${metodo} ${ruta}`);
          expect(cuerpoDe(r), `${metodo} ${ruta}`).toEqual(inventada);
        }
    }));

  it('buscar por su nombre, su NIT o vacío no la trae ni la insinúa', async () => {
    for (const texto of ['', 'Secreto', String(ajena.nit), String(ajena.nit).slice(0, 5)])
      for (const archivadas of [false, true]) {
        const r = await buscar(admin, texto, archivadas);
        sinFuga(r, 200, texto);
        expect(r.texto).not.toContain(ajena.companiaId);
        expect(r.texto).not.toContain('Secreto');
      }
    // Que el otro hotel archive no enciende el filtro de este.
    sinFuga(await deB('POST', archivar(ajena.companiaId)), 204, 'archiva B');
    expect((await buscar(admin)).json?.hayArchivadas).toBe(false);
    sinFuga(await deB('POST', reactivar(ajena.companiaId)), 204, 'reactiva B');
  });

  it('registrar con el id y el NIT ajenos crea una propia, sin avisar que existen ni tocar la otra', async () => {
    const antes = (await companiasEnBase()).filter((f) => f.empresa_id === hotelB.empresaId);
    const mismo = { companiaId: ajena.companiaId, nit: ajena.nit };
    const propia = await conCompania(admin, { ...mismo, razonSocial: 'Mismo Id' });
    const cambio = { version: 1, razonSocial: 'Cambiada', credito: null };
    sinFuga(await admin('PATCH', rutaDe(propia.companiaId), cambio), 200, 'editar la mía');
    sinFuga(await admin('POST', archivar(propia.companiaId)), 204, 'archivar la mía');
    expect((await companiasEnBase()).filter((f) => f.empresa_id === hotelB.empresaId)).toEqual(
      antes,
    );
    expect((await deB('GET', rutaDe(ajena.companiaId))).json).toMatchObject({
      ...{ razonSocial: 'Secreto Del Vecino', archivada: false },
    });
  });

  it('la sede de la cabecera: ajena, sin rol o rota no abre nada', () =>
    sinTocar(async () => {
      const [e] = await gerentes(1);
      for (const sede of [hotelA.sedeSinRol, hotelB.sedeId, randomUUID(), 'x', "' OR 1=1--"])
        for (const [metodo, ruta, cuerpo] of intentos(ajena.companiaId)) {
          const r = await conToken(e!.token, sede)(metodo, ruta, cuerpo);
          expect([400, 403], `${sede} ${metodo} ${ruta}`).toContain(r.estado);
          sinFuga(r, r.estado, sede);
        }
    }));

  it('son de toda la cadena: la otra sede del mismo hotel la ve y la cambia', async () => {
    const playa = await como('dueno', 'hotelA', hotelA.sedeSinRol);
    expect(await hallados(playa, 'Viajes Propios')).toEqual([mia.companiaId]);
    const cambio = { version: 1, telefono: '3017654321' };
    sinFuga(await playa('PATCH', rutaDe(mia.companiaId), cambio), 200, 'desde la playa');
    expect((await filaDe(mia.companiaId)).telefono).toBe('+573017654321');
  });
});

describe('quién puede', () => {
  it('sin sesión, con el token roto o de otro hotel: 401 o 403 en todas las rutas', () =>
    sinTocar(async () => {
      const token = await tokenDe('dueno', 'hotelB');
      const roto = conToken(`${token.slice(0, -4)}AAAA`, hotelA.sedeId);
      const cruzado = conToken(token, hotelA.sedeId);
      for (const [metodo, ruta, cuerpo] of intentos(mia.companiaId)) {
        sinFuga(await pedir(metodo, ruta, { cuerpo, desde: ipNueva() }), 401, 'sin sesión');
        sinFuga(await roto(metodo, ruta, cuerpo), 401, 'token roto');
        sinFuga(await cruzado(metodo, ruta, cuerpo), 403, 'de B con la sede de A');
      }
    }));

  it('recepción, y el PIN aunque sea de quien administra: 403 en todas', () =>
    sinTocar(async () => {
      const caja = await marcado((await entrarCon(hotelA)).token);
      const luis = await personaConPin();
      const conPin = conToken((await abrirConPin(caja.cookie, luis)).token, hotelA.sedeId);
      for (const llamar of [recepcion, conPin])
        for (const [metodo, ruta, cuerpo] of intentos(mia.companiaId))
          sinFuga(await llamar(metodo, ruta, cuerpo), 403, `${metodo} ${ruta}`);
      await consultar("UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1", [
        luis.miembroId,
      ]);
      for (const [metodo, ruta, cuerpo] of intentos(mia.companiaId)) {
        const r = await conPin(metodo, ruta, cuerpo);
        expect([401, 403], `${metodo} ${ruta} con PIN de administrador`).toContain(r.estado);
        sinFuga(r, r.estado, ruta);
      }
      await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
    }));

  it('sin rutas de más: ni listar por GET, ni borrar, ni reemplazar', () =>
    sinTocar(async () => {
      const id = mia.companiaId;
      for (const [metodo, ruta] of [
        ...[['GET', COMPANIAS] as const, ['DELETE', rutaDe(id)] as const],
        ...[['PUT', rutaDe(id)] as const, ['GET', archivar(id)] as const],
      ])
        sinFuga(await admin(metodo, ruta), 404, `${metodo} ${ruta}`);
    }));

  it('nada queda en caché: ficha, búsqueda, alta y edición llevan no-store', async () => {
    for (const [metodo, ruta, cuerpo] of intentos(mia.companiaId).slice(0, 4)) {
      const r = await admin(metodo, ruta, cuerpo);
      expect(r.cabeceras['cache-control'], `${metodo} ${ruta}`).toMatch(/no-store/);
    }
  });
});
