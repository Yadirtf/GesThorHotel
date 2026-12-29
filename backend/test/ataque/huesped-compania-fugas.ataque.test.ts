import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  OPCIONES,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { registroDesde } from './apoyo-habitaciones';
import {
  asociar,
  buscar,
  eventosDeFicha,
  type Ficha,
  HUESPEDES,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  revocar,
  ruta,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Qué se escapa al asociar una empresa (#92): su contacto y su crédito, o que esta persona viene por ella. */
const { hotelA } = inject('entorno');
const [CORREO, TELEFONO] = ['pagos-secretos@agencia.test', '3019876543'];
const NO_VE = /pagos-secretos|3019876543|7654321|"?(correo|credito|cupo|plazoDias)"?:|"plazo/;
let ana: Llamar;
let admin: Llamar;
let leido: Leido;
let agencia: CompaniaPedida;
let f: Ficha;
let marca: number;

usarIpsDesde(16896);
beforeAll(async () => {
  marca = registroDesde().length;
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  ana = (await recepcionistas(1))[0]!.llamar;
  admin = await como('administrador');
  agencia = await conCompania(await como('dueno'), {
    ...{ razonSocial: 'Turismo Delator', correo: CORREO, telefono: TELEFONO },
    credito: { plazoDias: 47, cupo: '7654321' },
  });
  f = await registrar(ana, leido, { nombres: 'Zunilda Sintética' });
});
afterAll(async () => {
  await limpiarHuespedes();
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});
const callaSecretos = (r: Respuesta, estado: number, que: string) => {
  sinFuga(r, estado, que);
  expect(r.texto, que).not.toMatch(NO_VE);
  expect(r.cabeceras['cache-control'], que).toMatch(/no-store/);
};

it('la ficha y las opciones traen solo nombre, NIT y si está archivada, sin caché', async () => {
  const puesta = await asociar(ana, f.huespedId, agencia.companiaId);
  const vistas: [string, number, Respuesta][] = [
    ['asociar', 200, puesta],
    ['repetir', 200, await asociar(ana, f.huespedId, agencia.companiaId)],
    ['ficha', 200, await ana('GET', ruta(f.huespedId))],
    ['corregir', 200, await ana('PATCH', ruta(f.huespedId), { version: 2, apellidos: 'Otra' })],
    ['volver', 200, await ana('PATCH', ruta(f.huespedId), { version: 3, apellidos: f.apellidos })],
    ['registrar', 201, await ana('POST', HUESPEDES, f)],
    [
      'autorizar',
      200,
      await ana('POST', ruta(f.huespedId, '/autorizaciones'), {
        ...{ decision: 'otorgada', previa: 1, ...leido, canal: 'telefono' },
      }),
    ],
  ];
  const { companiaId, nit, razonSocial } = agencia;
  for (const [que, estado, r] of vistas) {
    callaSecretos(r, estado, que);
    const compania = r.json?.compania as Record<string, unknown>;
    expect(Object.keys(compania).sort(), que).toEqual([
      ...['archivada', 'companiaId', 'nit', 'razonSocial'],
    ]);
    expect(compania, que).toMatchObject({ companiaId, razonSocial, archivada: false });
    expect(String(compania.nit)).toMatch(new RegExp(`^${String(nit)}-\\d$`));
  }
  for (const texto of ['', 'delator', String(nit)]) {
    const r = await ana('POST', OPCIONES, { texto });
    callaSecretos(r, 200, `opciones ${texto}`);
    for (const o of r.json!.companias as object[])
      expect(Object.keys(o).sort()).toEqual(['companiaId', 'nit', 'razonSocial']);
  }
});

it('buscar por un dato de contacto o de crédito no la encuentra', async () => {
  for (const texto of [CORREO, 'secretos', TELEFONO, `+57${TELEFONO}`, '7654321', '47'])
    expect((await ana('POST', OPCIONES, { texto })).json?.companias, texto).toEqual([]);
});

it('las búsquedas de huéspedes no dicen su empresa', async () => {
  for (const r of [
    await buscar(ana, f.documento!.numero),
    await buscar(ana, f.telefono!),
    await ana('POST', `${HUESPEDES}/busquedas-por-nombre`, { nombre: 'Zunilda' }),
  ]) {
    sinFuga(r, 200, 'buscar');
    expect(r.texto).toContain(f.huespedId);
    expect(r.texto).not.toMatch(/compania|Delator/i);
    expect(r.texto).not.toContain(String(agencia.nit));
  }
});

it('los eventos, la actividad y el registro dicen que cambió, nunca cuál', async () => {
  const otra = await conCompania(admin, { razonSocial: 'Segunda Delatora' });
  const { version } = (await ana('GET', ruta(f.huespedId))).json as { version: number };
  sinFuga(await asociar(ana, f.huespedId, otra.companiaId, version), 200, 'cambiar');
  sinFuga(await asociar(ana, f.huespedId, null, version + 1), 200, 'quitar');
  sinFuga(await asociar(ana, f.huespedId, agencia.companiaId, version + 2), 200, 'volver');
  sinFuga(await admin('POST', archivar(otra.companiaId)), 204, 'archivar');
  sinFuga(await asociar(ana, f.huespedId, otra.companiaId, version + 3), 409, 'archivada');
  sinFuga(await revocar(ana, f.huespedId), 200, 'retirar');
  sinFuga(await asociar(ana, f.huespedId, agencia.companiaId, version + 3), 409, 'retirada');

  const eventos = await eventosDeFicha(f.huespedId);
  const deCompania = eventos.filter((e) => e.todo.includes('"compania"'));
  expect(deCompania).toHaveLength(4);
  const auditados = (await registroEnBase(hotelA.empresaId, 'huespedes.%')).filter((a) =>
    a.todo.includes(f.huespedId),
  );
  expect(auditados.length).toBe(eventos.length);
  const r = await (await como('dueno'))('GET', conHoy());
  const suyos = movimientosDe(r).filter((m) => m.detalle.huespedId === f.huespedId);
  expect(suyos.length).toBeGreaterThanOrEqual(4);
  const nombrados = [agencia.companiaId, otra.companiaId, String(agencia.nit), String(otra.nit)];
  for (const texto of [
    ...[...eventos, ...auditados].map((e) => e.todo),
    JSON.stringify(suyos),
    registroDesde(marca),
  ]) {
    expect(texto).not.toMatch(/Delator|pagos-secretos|7654321/);
    for (const dato of nombrados) expect(texto).not.toContain(dato);
  }
});
