import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado, sinTocar } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import {
  confirmado,
  confirmar,
  enBase,
  integros,
  type Lote,
  lote,
  niega,
  otroId,
  pedidoDe,
  sinFuga,
} from './apoyo-confirmar';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { agregar, porTurnos, reservasDe, ver } from './apoyo-grupos';
import type { Llamar } from './apoyo-invitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede confirmar y qué lote (#93): otra sede, otra empresa, otro grupo, otro rol, con PIN. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let personal: Empleado[];
let centro: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let enPlaya: Llamar;
let enB: Llamar;
const quien = porTurnos(() => personal);

usarIpsDesde(14336);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  centro = await enVenta(await como('dueno'), 30);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 8);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 8);
  personal = await recepcionistas(10);
  const [suya] = await recepcionistas(1, 'hotelA', playaId);
  const [extraña] = await recepcionistas(1, 'hotelB');
  if (!suya || !extraña) throw new Error('sin personal');
  [enPlaya, enB] = [suya.llamar, extraña.llamar];
});
afterAll(async () => {
  await quitarOperadores();
  await despedir();
  await limpiarPines();
  await limpiar();
});

describe('un lote que no es suyo', () => {
  it('de otra empresa, otra sede u otro grupo: idéntico a uno inventado, y no se toca', async () => {
    const mio = await lote(quien(), centro.tipoId, 2);
    const otros = [
      await lote(enB, ajeno.tipoId, 2),
      await lote(enPlaya, playa.tipoId, 2),
      await lote(quien(), centro.tipoId, 2),
    ];
    await sinTocar(async () => {
      const inventado = await confirmar(quien(), { ...mio, bloqueoId: otroId() });
      niega(inventado, 404, 'bloqueo.no_encontrado');
      for (const { bloqueoId } of otros) {
        const r = await confirmar(quien(), { ...mio, bloqueoId });
        expect([r.estado, cuerpoDe(r)]).toEqual([404, cuerpoDe(inventado)]);
      }
    });
  });

  it('confirmar en el grupo del otro, con todo lo suyo: el grupo no existe', async () => {
    const [vecino, extraño] = [
      await lote(enPlaya, playa.tipoId),
      await lote(enB, ajeno.tipoId),
    ] as const;
    await sinTocar(async () => {
      const inventado = await confirmar(quien(), {
        ...{ bloqueoId: otroId(), grupoId: otroId(), tipoId: otroId() },
      });
      niega(inventado, 404, 'grupo.no_encontrado');
      for (const l of [vecino, extraño])
        for (const tipoId of [l.tipoId, centro.tipoId]) {
          const r = await confirmar(quien(), { ...l, tipoId });
          expect([r.estado, cuerpoDe(r)]).toEqual([404, cuerpoDe(inventado)]);
        }
    });
  });

  it('un tipo de otra sede o empresa, con su propio lote: igual que uno inventado', async () => {
    const mio = await lote(quien(), centro.tipoId);
    await sinTocar(async () => {
      const inventado = await confirmar(quien(), { ...mio, tipoId: otroId() });
      niega(inventado, 409, 'disponibilidad.agotada');
      for (const { tipoId } of [playa, ajeno]) {
        const r = await confirmar(quien(), { ...mio, tipoId });
        expect([r.estado, cuerpoDe(r)]).toEqual([409, cuerpoDe(inventado)]);
      }
    });
  });

  it('con los mismos ids en las dos sedes y en otra empresa, cada quien confirma lo suyo', async () => {
    const { p } = await apartado(enB, ajeno.tipoId, 2);
    const ids = { bloqueoId: p.bloqueoId, grupoId: p.grupoId };
    const mio = await lote(quien(), centro.tipoId, 2, ids);
    await apartado(enPlaya, playa.tipoId, 2, ids);
    const [antesB, antesPlaya] = [await ver(enB, p.grupoId), await ver(enPlaya, p.grupoId)];
    const { p: hecho } = await confirmado(quien(), mio, 2);
    expect((await ver(enB, p.grupoId)).json).toEqual(antesB.json);
    expect((await ver(enPlaya, p.grupoId)).json).toEqual(antesPlaya.json);
    // Los ids de reserva ya usados aquí tampoco estorban ni delatan nada allá.
    const suyas = hecho.habitaciones.map((h) => ({ ...(h as object), tipoId: ajeno.tipoId }));
    sinFuga(await agregar(enB, p.grupoId, { ...hecho, habitaciones: suyas }), 201, 'en B');
  });
});

describe('sin permiso', () => {
  let mio: Lote;
  beforeAll(async () => {
    mio = await lote(quien(), centro.tipoId, 2);
  });

  it('sin token o con uno roto: 401; con la sede de otro: 403', () =>
    sinTocar(async () => {
      const token = personal[0]?.token ?? '';
      const [cabeza, cuerpo] = token.split('.');
      const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${cuerpo}.`;
      for (const t of [undefined, 'x', `${cabeza}.${cuerpo}.AAAA`, sinFirma]) {
        const cabeceras = {
          'X-Gesthor-Sede': hotelA.sedeId,
          ...(t === undefined ? {} : { Authorization: `Bearer ${t}` }),
        };
        const opciones = { cuerpo: pedidoDe(mio), cabeceras, desde: ipNueva() };
        sinFuga(await pedir('POST', reservasDe(mio.grupoId), opciones), 401, `token ${t}`);
      }
      for (const sede of [playaId, hotelB.sedeId, otroId()])
        sinFuga(await confirmar(conToken(token, sede), mio), 403, `sede ${sede}`);
    }));

  it('camarera, mantenimiento, contador y la operadora de la plataforma: no', () =>
    sinTocar(async () => {
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        sinFuga(await confirmar(llamar, mio), 403, rol);
        sinFuga(await agregar(llamar, mio.grupoId, {}), 403, `${rol} vacío`);
      }
      const { token } = await operador(hotelB);
      sinFuga(await confirmar(conToken(token, hotelA.sedeId), mio), 403, 'operadora en A');
      const enSuSede = await confirmar(conToken(token, hotelB.sedeId), mio);
      niega(enSuSede, 404, 'grupo.no_encontrado', 'operadora en B');
    }));

  it('con PIN pide la contraseña, también repetido o mal escrito', async () => {
    const { p } = await confirmado(quien(), mio);
    const caja = await marcado((await entrarCon(hotelA)).token);
    const { token } = await abrirConPin(caja.cookie, await personaConPin());
    const conPin = conToken(token, hotelA.sedeId);
    await sinTocar(async () => {
      for (const r of [
        await confirmar(conPin, mio),
        await agregar(conPin, mio.grupoId, p),
        await confirmar(conPin, { ...mio, bloqueoId: otroId() }),
        await agregar(conPin, mio.grupoId, {}),
      ])
        niega(r, 403, 'cuenta.requiere_contrasena');
    });
    expect((await enBase(mio.bloqueoId)).apartadas).toHaveLength(1);
  });
});

it('todo lo confirmado quedó completo', integros);
