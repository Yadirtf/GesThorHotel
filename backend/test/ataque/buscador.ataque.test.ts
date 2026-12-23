import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga, type TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  BUSQUEDAS,
  HUESPEDES,
  idsDe,
  iguales,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  revocar,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Buscar por nombre y las reservas de un huésped (#84): otra empresa, otra sede, otro rol, PIN y autorización retirada. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
const POR_NOMBRE = `${BUSQUEDAS}-por-nombre`;
const historial = (id: string): string => `${RESERVAS}/de-huesped/${id}`;
const porNombre = (llamar: Llamar, nombre: string) => llamar('POST', POR_NOMBRE, { nombre });
const sedes = (r: { json: Record<string, unknown> | null }) =>
  ((r.json?.reservas ?? []) as { sede: string }[]).map((x) => x.sede);

let leidoA: Leido;
let centro: TipoSembrado;
let playa: TipoSembrado;
let rosa: Empleado;
let dueno: Llamar;
let mio: string;
let ajeno: string;

async function llamado(hotel: 'hotelA' | 'hotelB', leido: Leido, nombres: string) {
  const { huespedId } = await sembrarFicha(hotel, leido);
  await consultar('UPDATE huespedes SET nombres = $1 WHERE id = $2', [nombres, huespedId]);
  return huespedId;
}

usarIpsDesde(52);
beforeAll(async () => {
  await limpiarPines();
  await limpiarHuespedes();
  await restaurarHoteles();
  leidoA = await ponerContacto('hotelA');
  const leidoB = await ponerContacto('hotelB');
  dueno = await como('dueno');
  centro = await enVenta(dueno, 3);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 3);
  rosa = (await recepcionistas(1))[0]!;
  const tipoB = await enVenta(await como('dueno', 'hotelB'), 1);
  mio = await llamado('hotelA', leidoA, 'Zulema Propia');
  ajeno = await llamado('hotelB', leidoB, 'Zulema Ajena');
  await vendida(rosa.llamar, centro.tipoId, { huespedId: mio });
  await vendida(await como('dueno', 'hotelA', playaId), playa.tipoId, {
    huespedId: mio,
    entrada: dia(30),
    salida: dia(32),
  });
  await vendida(await como('dueno', 'hotelB'), tipoB.tipoId, { huespedId: ajeno });
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await restaurarHoteles();
  await limpiarHuespedes();
});

describe('buscador: otra empresa', () => {
  it('por nombre solo salen los propios', async () => {
    const r = await porNombre(rosa.llamar, 'zulema');
    sinFuga(r, 200, 'propios');
    expect(idsDe(r)).toEqual([mio]);
    expect(r.texto).not.toContain('Ajena');
    expect(r.cabeceras['cache-control']).toMatch(/no-store/);
  });

  it('el historial de un huésped ajeno, inventado o mal escrito: el mismo 404', async () => {
    const referencia = await dueno('GET', historial(randomUUID()));
    sinFuga(referencia, 404, 'inventado');
    const raros = [
      '__proto__',
      '%00',
      '1%27',
      `${mio}%00`,
      `${mio}%20`,
      `{${mio}}`,
      '%F0%9F%92%A9',
    ];
    for (const id of [ajeno, ajeno.toUpperCase(), hotelA.miembroId, ...raros])
      iguales(await dueno('GET', historial(id)), referencia, id);
    sinFuga(await dueno('GET', historial('%ff')), 400, 'ruta que no es UTF-8');
    const mayusculas = await dueno('GET', historial(mio.toUpperCase()));
    expect(sedes(mayusculas)).toEqual(['Playa', 'Centro']);
  });

  it('una empresa o una sede pedidas por fuera del token no cambian nada', async () => {
    const fuera = `?empresaId=${hotelB.empresaId}&sedeId=${playaId}`;
    sinFuga(await rosa.llamar('GET', historial(ajeno) + fuera), 404, 'empresa en la consulta');
    expect(sedes(await rosa.llamar('GET', historial(mio) + fuera))).toEqual(['Centro']);
    for (const extra of [{ empresaId: hotelB.empresaId }, { sedeId: playaId }, { maximo: 500 }])
      sinFuga(await dueno('POST', POR_NOMBRE, { nombre: 'zulema', ...extra }), 400, 'campo extra');
  });
});

describe('buscador: sedes y roles', () => {
  const ponerRol = (rol: string, sede: string) =>
    consultar(
      `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, $4)
         ON CONFLICT (empresa_id, miembro_id, sede_id) DO UPDATE SET rol = excluded.rol`,
      [hotelA.empresaId, rosa.miembroId, sede, rol],
    );

  it('las reservas de otra sede solo salen si ahí también lleva reservas', async () => {
    expect(sedes(await rosa.llamar('GET', historial(mio)))).toEqual(['Centro']);
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador']) {
      await ponerRol(rol, playaId);
      const r = await rosa.llamar('GET', historial(mio));
      sinFuga(r, 200, rol);
      expect(sedes(r), rol).toEqual(['Centro']);
      expect(r.texto, rol).not.toContain(playa.nombre);
      const enPlaya = conToken(rosa.token, playaId);
      sinFuga(await enPlaya('GET', historial(mio)), 403, `${rol} desde Playa`);
      sinFuga(await porNombre(enPlaya, 'zulema'), 403, `${rol} desde Playa`);
    }
    await ponerRol('recepcion', playaId);
    expect(sedes(await rosa.llamar('GET', historial(mio)))).toEqual(['Playa', 'Centro']);
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1 AND sede_id = $2', [
      rosa.miembroId,
      playaId,
    ]);
  });

  it('sin token, con token falso, en una sede ajena o sin permiso: 401 o 403', async () => {
    const token = await tokenDe('recepcion');
    const falso = token.slice(0, -6) + [...token.slice(-6)].reverse().join('');
    const con = (t: string, sede: string) => ({
      Authorization: `Bearer ${t}`,
      'X-Gesthor-Sede': sede,
    });
    for (const [estado, cabeceras] of [
      [401, {}],
      [401, con(falso, hotelA.sedeId)],
      [403, con(token, playaId)],
      [403, con(token, hotelB.sedeId)],
    ] as [number, Record<string, string>][]) {
      const desde = ipNueva();
      const cuerpo = { nombre: 'zulema' };
      sinFuga(await pedir('POST', POR_NOMBRE, { cuerpo, cabeceras, desde }), estado, 'nombre');
      sinFuga(await pedir('GET', historial(mio), { cabeceras, desde }), estado, 'historial');
    }
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador']) {
      await ponerRol(rol, hotelA.sedeId);
      sinFuga(await porNombre(rosa.llamar, 'zulema'), 403, rol);
      sinFuga(await rosa.llamar('GET', historial(mio)), 403, rol);
    }
    await ponerRol('recepcion', hotelA.sedeId);
  });

  it('con PIN no se recorre la lista ni el historial', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const conPin = conToken(
      (await abrirConPin(caja.cookie, await personaConPin())).token,
      hotelA.sedeId,
    );
    for (const r of [
      await porNombre(conPin, 'zulema'),
      await conPin('POST', `${POR_NOMBRE}/`, { nombre: 'zulema' }),
      await conPin('POST', `${HUESPEDES}/Busquedas-Por-Nombre`, { nombre: 'zulema' }),
      await conPin('GET', historial(mio)),
    ]) {
      expect(r.texto).not.toMatch(/Zulema|Centro/);
      sinFuga(r, 403, 'con PIN');
      expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
    }
  });
});

describe('buscador: quien retiró su autorización', () => {
  it('no aparece, no cuenta en «hay más» y su historial se cierra sin decir qué hay', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 11; i += 1)
      ids.push(await llamado('hotelA', leidoA, `Quiteria ${'abcdefghijk'[i]}`));
    const antes = await porNombre(dueno, 'quiteria');
    expect([idsDe(antes), antes.json?.hayMas]).toEqual([ids.slice(0, 10), true]);
    await vendida(rosa.llamar, centro.tipoId, {
      huespedId: ids[0],
      entrada: dia(40),
      salida: dia(42),
    });
    sinFuga(await revocar(dueno, ids[0]!), 200, 'revocar');
    const despues = await porNombre(dueno, 'quiteria');
    expect([idsDe(despues), despues.json?.hayMas]).toEqual([ids.slice(1), false]);
    const r = await rosa.llamar('GET', historial(ids[0]!));
    sinFuga(r, 409, 'historial cerrado');
    expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    expect(r.texto).not.toMatch(/Quiteria|Centro/);
  });
});
