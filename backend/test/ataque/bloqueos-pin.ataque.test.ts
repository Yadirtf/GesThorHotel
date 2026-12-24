import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  apartadasEn,
  apartado,
  apartar,
  liberar,
  niega,
  pedidoBloqueo,
  plazo,
  sinFuga,
  sinTocar,
  vencer,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { ver } from './apoyo-grupos';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import {
  choque,
  conToken,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo apartado con PIN en un equipo compartido (#93, ADR-0027 punto 16): solo se mira. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let rosa: Llamar;
let conPin: Llamar;
let tipo: TipoSembrado;

usarIpsDesde(13056);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  tipo = await enVenta(await como('dueno'), 10);
  rosa = (await recepcionistas(1))[0]!.llamar;
  const caja = await marcado((await entrarCon(hotelA)).token);
  const { token } = await abrirConPin(caja.cookie, await personaConPin());
  conPin = conToken(token, hotelA.sedeId);
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiar();
});

describe('con PIN', () => {
  it('apartar, prorrogar y liberar piden la contraseña, aun con el cuerpo roto o repetido', async () => {
    const { p } = await apartado(rosa, tipo.tipoId);
    await sinTocar(async () => {
      for (const r of [
        await apartar(conPin, pedidoBloqueo(tipo.tipoId)),
        await apartar(conPin, p),
        await apartar(conPin, {}),
        await plazo(conPin, p.bloqueoId, dia(3)),
        await plazo(conPin, p.bloqueoId, dia(5)),
        await plazo(conPin, randomUUID(), 'x'),
        await liberar(conPin, p.bloqueoId),
        await liberar(conPin, randomUUID()),
      ])
        niega(r, 403, CON_CLAVE);
    });
  });

  it('se ve el grupo con algo apartado; vencido o liberado, igual que uno inventado', async () => {
    const { p } = await apartado(rosa, tipo.tipoId, 2);
    const visto = await ver(conPin, p.grupoId);
    sinFuga(visto, 200, 'vivo');
    expect(apartadasEn(visto)).toHaveLength(1);
    const { p: vencido } = await apartado(rosa, tipo.tipoId);
    await vencer(vencido.bloqueoId);
    sinFuga(await liberar(rosa, p.bloqueoId), 200, 'liberar');
    const inventado = await ver(conPin, randomUUID());
    for (const { grupoId } of [p, vencido]) {
      const r = await ver(conPin, grupoId);
      niega(r, 404, 'grupo.no_encontrado');
      expect(r.json).toEqual(inventado.json);
    }
  });

  it('tampoco puede venderlo por la reserva rápida', async () => {
    const solo = await enVenta(await como('dueno'), 1);
    await apartado(rosa, solo.tipoId);
    await sinTocar(async () => {
      const r = await reservar(conPin, pedido(solo.tipoId));
      choque(r, 'disponibilidad.agotada');
      const elegida = await reservar(conPin, { ...pedido(solo.tipoId), habitacionId: solo.ids[0] });
      choque(elegida, 'reserva.habitacion_ocupada');
    });
  });
});
