import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import {
  asociadaEnBase,
  asociar,
  buscar,
  eventosDeFicha,
  ficha,
  HUESPEDES,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  revocar,
  ruta,
  sembrarAsociada,
  sembrarFicha,
  TEXTO_ANTERIOR,
} from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** La empresa del huésped (#92) solo se guarda y se ve si lo último que autorizó la nombra. */
let leido: Leido;
let ana: Llamar;
let admin: Llamar;
let agencia: CompaniaPedida;

usarIpsDesde(16128);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  ana = (await recepcionistas(1))[0]!.llamar;
  admin = await como('administrador');
  agencia = await conCompania(admin, { razonSocial: 'Agencia Escondida' });
});
afterAll(async () => {
  await limpiarHuespedes();
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

const conTextoAnterior = () =>
  sembrarFicha('hotelA', { ...leido, versionTexto: TEXTO_ANTERIOR }).then((f) => f.huespedId);
const aceptar = (huespedId: string, previa: number, cambios = {}) =>
  ana('POST', ruta(huespedId, '/autorizaciones'), {
    ...{ decision: 'otorgada', previa, ...leido },
    ...cambios,
  });
const callada = (r: Respuesta, estado: number, muestra: string) => {
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(/Escondida/);
  expect(r.texto, muestra).not.toContain(agencia.companiaId);
  expect(r.texto, muestra).not.toContain(String(agencia.nit));
};

describe('aceptó el texto anterior', () => {
  it('no se asocia por ningún camino, y la ficha avisa que falta el texto nuevo', async () => {
    const id = await conTextoAnterior();
    const vista = await ana('GET', ruta(id));
    expect(vista.json?.autorizacion).toMatchObject({ cubreCompania: false, estado: 'otorgada' });
    for (const version of [1, 2, 2_147_483_647]) {
      const r = await asociar(ana, id, agencia.companiaId, version);
      callada(r, 409, `versión ${version}`);
      expect(codigo(r)).toBe('autorizacion.no_cubre_compania');
    }
    for (const [metodo, r, cuerpo] of [
      ['PATCH', ruta(id), { version: 1, companiaId: agencia.companiaId }],
      ['PATCH', ruta(id), { version: 1, autorizacion: leido }],
      ['PUT', ruta(id, '/compania'), { companiaId: agencia.companiaId, version: 1, ...leido }],
    ] as const)
      callada(await ana(metodo, r, cuerpo), 400, `${metodo} ${r}`);
    expect(await asociadaEnBase(id)).toEqual({ compania: null, version: 1, decisiones: 1 });
    expect(await eventosDeFicha(id)).toEqual([]);
  });

  it('volver a aceptar el anterior no sirve; con el vigente sí', async () => {
    const id = await conTextoAnterior();
    callada(await aceptar(id, 1, { versionTexto: TEXTO_ANTERIOR }), 409, 'el anterior');
    const f = ficha({ ...leido, versionTexto: TEXTO_ANTERIOR });
    callada(await ana('POST', HUESPEDES, f), 409, 'registrar con el anterior');
    const r = await aceptar(id, 1);
    expect(r.json?.autorizacion).toMatchObject({ cubreCompania: true, numero: 2 });
    expect((await asociar(ana, id, agencia.companiaId)).json?.compania).toMatchObject({
      razonSocial: 'Agencia Escondida',
    });
  });

  it('si la base ya tuviera una, ni la ficha, ni corregir, ni quitarla la muestran', async () => {
    const id = await conTextoAnterior();
    await sembrarAsociada(id, agencia.companiaId);
    callada(await ana('GET', ruta(id)), 200, 'ficha');
    callada(await ana('PATCH', ruta(id), { version: 1, nombres: 'Corregida' }), 200, 'corregir');
    callada(await asociar(ana, id, agencia.companiaId, 2), 409, 'repetir la oculta');
    callada(await asociar(ana, id, null, 2), 200, 'quitar');
    expect((await asociadaEnBase(id)).compania).toBeNull();
  });
});

describe('retiró la autorización', () => {
  it('ninguna respuesta la muestra ni la cambia, pero quitarla sí se puede', async () => {
    const f = await registrar(admin, leido);
    const id = f.huespedId;
    sinFuga(await asociar(ana, id, agencia.companiaId), 200, 'asociar');
    callada(await revocar(ana, id), 200, 'retirar');
    callada(await ana('GET', ruta(id)), 200, 'ficha');
    callada(await admin('POST', HUESPEDES, f), 201, 'repetir el registro');
    callada(await buscar(ana, f.telefono!), 200, 'buscar');
    callada(await ana('PATCH', ruta(id), { version: 2, nombres: 'X' }), 409, 'corregir');
    const otra = await conCompania(admin);
    for (const companiaId of [agencia.companiaId, otra.companiaId, id])
      for (const version of [1, 2]) {
        const r = await asociar(ana, id, companiaId, version);
        callada(r, 409, `${companiaId} v${version}`);
        // Igual para la guardada, otra y una que no existe: no sirve para adivinar cuál era.
        expect(codigo(r)).toBe('huesped.sin_autorizacion');
      }
    expect((await asociadaEnBase(id)).compania).toBe(agencia.companiaId);
    callada(await asociar(ana, id, null, 2), 200, 'quitar');
    expect(await asociadaEnBase(id)).toEqual({ compania: null, version: 3, decisiones: 2 });
    // Ya quitada, autorizar otra vez no la revive.
    callada(await aceptar(id, 2), 200, 'autorizar de nuevo');
  });

  it('sin quitarla, vuelve a verse solo cuando acepta el texto vigente (ADR-0015, punto 10)', async () => {
    const { huespedId: id } = await sembrarFicha('hotelA', leido);
    sinFuga(await asociar(ana, id, agencia.companiaId), 200, 'asociar');
    callada(await revocar(ana, id), 200, 'retirar');
    callada(await aceptar(id, 1), 409, 'un sí de antes de retirarse');
    const r = await aceptar(id, 2);
    expect(r.json?.compania).toMatchObject({ companiaId: agencia.companiaId });
  });
});

it('quitar con una versión vieja delata que hay una oculta, pero nunca cuál', async () => {
  // Deja constancia de lo que pasa hoy (gravedad baja): si se cierra, los dos casos deben responder igual.
  const [con, sin] = [await conTextoAnterior(), await conTextoAnterior()];
  await sembrarAsociada(con, agencia.companiaId);
  const vieja = await asociar(ana, con, null, 9);
  callada(vieja, 409, 'con una oculta');
  expect(codigo(vieja)).toBe('huesped.version_vieja');
  callada(await asociar(ana, sin, null, 9), 200, 'sin ninguna');
});

describe('empresa archivada', () => {
  it('no se elige, pero quien ya la tenía la conserva y puede repetir el cambio', async () => {
    const vieja = await conCompania(admin);
    const [una, otra] = [await sembrarFicha('hotelA', leido), await sembrarFicha('hotelA', leido)];
    sinFuga(await asociar(ana, una.huespedId, vieja.companiaId), 200, 'asociar');
    sinFuga(await admin('POST', archivar(vieja.companiaId)), 204, 'archivar');
    const r = await asociar(ana, otra.huespedId, vieja.companiaId);
    sinFuga(r, 409, 'archivada');
    expect(codigo(r)).toBe('huesped.compania_archivada');
    const repetida = await asociar(ana, una.huespedId, vieja.companiaId);
    expect(repetida.json).toMatchObject({ version: 2, compania: { archivada: true } });
  });
});
