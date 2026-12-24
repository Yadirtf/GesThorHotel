import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cancelar } from './apoyo-cambios';
import { type CompaniaPedida, conCompania, sinFuga, vaciarCompanias } from './apoyo-companias';
import type { TipoSembrado } from './apoyo-disponibilidad';
import {
  asociadaEnBase,
  asociar,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  revocar,
  ruta,
  sembrarAsociada,
  sembrarFicha,
  TEXTO_ANTERIOR,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { companiaDeReserva } from './apoyo-reserva-compania';
import {
  choque,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Persona y empresa juntas en una reserva (#92, ADR-0015 punto 10): solo si lo último que aceptó lo cubre. */
const NO_CUBRE = 'reserva.huesped_no_cubre_compania';
const NO_HUESPED = 'reserva.huesped_no_disponible';
let ana: Llamar;
let leido: Leido;
let leidoB: Leido;
let tipo: TipoSembrado;
let agencia: CompaniaPedida;

usarIpsDesde(18176);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  leidoB = await ponerContacto('hotelB');
  tipo = await enVenta(await como('dueno'), 12);
  ana = (await recepcionistas(1))[0]!.llamar;
  agencia = await conCompania(await como('administrador'), { razonSocial: 'Agencia Escondida' });
});
afterAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  await despedir();
});
const con = (huespedId: string | null, cambios = {}) =>
  pedido(tipo.tipoId, { huespedId, companiaId: agencia.companiaId, ...cambios });
const nuevo = async (versionTexto = leido.versionTexto) =>
  (await sembrarFicha('hotelA', { ...leido, versionTexto })).huespedId;

describe('lo que aceptó no la nombra', () => {
  it('con el texto anterior: 409 y no se guarda; sin empresa o sin huésped sí se vende', async () => {
    const id = await nuevo(TEXTO_ANTERIOR);
    // Ni siquiera si la base ya la tuviera en su ficha.
    await sembrarAsociada(id, agencia.companiaId);
    await sinVender(async () => choque(await reservar(ana, con(id)), NO_CUBRE));
    const sinEmpresa = con(id, { companiaId: null });
    expect((await reservar(ana, sinEmpresa)).json?.compania).toBeNull();
    // La de la ficha no se copia a la reserva.
    expect(await companiaDeReserva(sinEmpresa.reservaId)).toEqual([null]);
    const sinHuesped = con(null);
    expect((await reservar(ana, sinHuesped)).json).toMatchObject({
      ...{ huesped: null, compania: 'Agencia Escondida' },
    });
    // No se cuela juntándolos después: repetir el pedido con el otro dato no cambia lo guardado.
    await sinVender(async () => {
      for (const p of [
        { ...sinEmpresa, companiaId: agencia.companiaId },
        { ...sinHuesped, huespedId: id },
      ])
        choque(await reservar(ana, p), 'reserva.id_en_uso');
    });
  });

  it('rige lo último: retirado no se usa, y al aceptar el vigente sí', async () => {
    const id = await nuevo(TEXTO_ANTERIOR);
    sinFuga(await revocar(ana, id), 200, 'retirar');
    await sinVender(async () => choque(await reservar(ana, con(id)), NO_HUESPED));
    const aceptar = { decision: 'otorgada', previa: 2, ...leido };
    sinFuga(await ana('POST', ruta(id, '/autorizaciones'), aceptar), 200, 'aceptar');
    sinFuga(await reservar(ana, con(id)), 201, 'vigente');
  });

  it('el huésped de otro hotel o retirado responde igual con empresa buena, mala o ninguna', () =>
    sinVender(async () => {
      const deB = (await sembrarFicha('hotelB', leidoB)).huespedId;
      const retirado = await nuevo();
      sinFuga(await revocar(ana, retirado), 200, 'retirar');
      for (const id of [deB, retirado])
        for (const companiaId of [agencia.companiaId, deB, null])
          choque(await reservar(ana, con(id, { companiaId })), NO_HUESPED);
    }));
});

describe('la ficha y la reserva no se mezclan', () => {
  it('reservar con empresa no la pone en la ficha, y quitarla de la ficha no toca la reserva', async () => {
    const id = await nuevo();
    const { p } = await vendida(ana, tipo.tipoId, con(id));
    expect((await asociadaEnBase(id)).compania).toBeNull();
    sinFuga(await asociar(ana, id, agencia.companiaId), 200, 'asociar');
    sinFuga(await asociar(ana, id, null, 2), 200, 'quitar');
    expect(await companiaDeReserva(p.reservaId)).toEqual([agencia.companiaId]);
  });
});

describe('retira la autorización después de reservar', () => {
  it('cancelada, su nombre y su empresa no salen juntos', async () => {
    const id = await nuevo();
    const { p } = await vendida(ana, tipo.tipoId, con(id));
    sinFuga(await revocar(ana, id), 200, 'retirar');
    sinFuga(await cancelar(ana, p.reservaId), 200, 'cancelar');
    const r = await ana('GET', `${RESERVAS}/${p.reservaId}`);
    sinFuga(r, 200, 'ver');
    expect(r.json?.huesped).toBeNull();
  });

  it('con la estadía en pie se ve su nombre para cumplirla, pero ya no por cuál empresa viene', async () => {
    const id = await nuevo();
    const { p, numero } = await vendida(ana, tipo.tipoId, con(id));
    sinFuga(await revocar(ana, id), 200, 'retirar');
    // ADR-0015, punto 10: retirar la autorización oculta la empresa. La ficha lo cumple; la reserva también debería.
    for (const r of [
      await ana('GET', `${RESERVAS}/${p.reservaId}`),
      await ana('GET', `${RESERVAS}/numero/${numero}`),
      await ana('GET', RESERVAS),
      await reservar(ana, p),
    ]) {
      const lista = (r.json?.reservas ?? [r.json]) as Record<string, unknown>[];
      const suya = lista.find((x) => x.reservaId === p.reservaId);
      expect(suya?.huesped).toContain('Sembrada');
      expect.soft(suya?.compania, 'persona y empresa juntas sin autorización').toBeNull();
    }
  });
});
