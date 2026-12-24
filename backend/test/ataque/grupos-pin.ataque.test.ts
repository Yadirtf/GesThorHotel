import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, correr, limpiar } from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import {
  agregar,
  crear,
  GRUPOS,
  habitaciones,
  niega,
  pedidoGrupo,
  reservasEn,
  sinFuga,
  sinVender,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Grupos con PIN en un equipo compartido (#93, ADR-0027 punto 8): solo mirar uno que no ha terminado. */
const { hotelA } = inject('entorno');
const playaId = hotelA.sedeSinRol;
const CON_CLAVE = 'cuenta.requiere_contrasena';
let rosa: Llamar;
let enPlaya: Llamar;
let conPin: Llamar;
let tokenPin: string;
let miembroId: string;
let tipo: TipoSembrado;
let playa: TipoSembrado;

usarIpsDesde(9984);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  tipo = await enVenta(await como('dueno'), 20);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 4);
  rosa = (await recepcionistas(1))[0]!.llamar;
  enPlaya = (await recepcionistas(1, 'hotelA', playaId))[0]!.llamar;
  const caja = await marcado((await entrarCon(hotelA)).token);
  const luis = await personaConPin();
  ({ miembroId } = luis);
  // Trabaja en las dos sedes: con PIN solo llega a la del equipo.
  await consultar(
    `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
    [hotelA.empresaId, miembroId, playaId],
  );
  tokenPin = (await abrirConPin(caja.cookie, luis)).token;
  conPin = conToken(tokenPin, hotelA.sedeId);
});
afterAll(async () => {
  await despedir();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [miembroId]);
  await limpiarPines();
  await limpiar();
});

describe('vender o recorrer', () => {
  it('crear, agregar y listar piden la contraseña, aun con el cuerpo roto', async () => {
    const { p } = await vendido(rosa, tipo.tipoId);
    await sinVender(async () => {
      for (const r of [
        await crear(conPin, pedidoGrupo(habitaciones(tipo.tipoId, 2))),
        await crear(conPin, p),
        await crear(conPin, {}),
        await agregar(conPin, p.grupoId, venta(habitaciones(tipo.tipoId, 1))),
        await agregar(conPin, randomUUID(), {}),
        await conPin('GET', GRUPOS),
        await conPin('GET', `${GRUPOS}/`),
        await conPin('GET', `${GRUPOS}?grupoId=${p.grupoId}`),
      ])
        niega(r, 403, CON_CLAVE);
    });
  });

  it('en la otra sede donde trabaja: 403', async () => {
    const { p } = await vendido(enPlaya, playa.tipoId);
    sinFuga(await ver(conToken(tokenPin, playaId), p.grupoId), 403, 'otra sede');
    niega(await ver(conPin, p.grupoId), 404, 'grupo.no_encontrado');
  });
});

describe('mirar uno', () => {
  it('el vigente sí, sin lo cancelado', async () => {
    const { p, ids } = await vendido(rosa, tipo.tipoId, 3);
    sinFuga(await cancelar(rosa, ids[0]!), 200, 'cancelar');
    const r = await ver(conPin, p.grupoId);
    sinFuga(r, 200, 'vigente');
    expect(reservasEn(r).map((x) => x.reservaId)).toEqual(ids.slice(1));
    expect(r.json?.total).toBe('480000.00');
    expect(reservasEn(await ver(rosa, p.grupoId))).toHaveLength(3);
  });

  it('las que ya salieron no se ven, ni sumadas en el total', async () => {
    const { p, ids } = await vendido(rosa, tipo.tipoId, 3);
    await correr(ids[0]!, -6, -4);
    const r = await ver(conPin, p.grupoId);
    sinFuga(r, 200, 'una terminada');
    expect(reservasEn(r).map((x) => x.reservaId)).toEqual(ids.slice(1));
    // El total es la suma de lo que se ve: con otro, quien mira cobra o informa mal, y se sabe lo que no se muestra.
    expect(r.json?.total).toBe('480000.00');
  });

  it('terminado, cancelado o inventado: el mismo 404', async () => {
    const terminado = await vendido(rosa, tipo.tipoId);
    for (const id of terminado.ids) await correr(id, -16, -11);
    const cancelado = await vendido(rosa, tipo.tipoId);
    for (const id of cancelado.ids) sinFuga(await cancelar(rosa, id), 200, 'cancelar');
    const inventado = await ver(conPin, randomUUID());
    for (const { p } of [terminado, cancelado]) {
      const r = await ver(conPin, p.grupoId);
      niega(r, 404, 'grupo.no_encontrado');
      expect(r.json).toEqual(inventado.json);
      sinFuga(await ver(rosa, p.grupoId), 200, 'con contraseña');
    }
  });
});
