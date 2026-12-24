import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import { apartado, eventosDe, FUGA_BLOQUEOS, liberar, niega, plazo } from './apoyo-bloqueos';
import { cancelar, limpiar } from './apoyo-cambios';
import {
  type CompaniaPedida,
  conCompania,
  FUGA_COMPANIAS,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { confirmado } from './apoyo-confirmar';
import { dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { crear, GRUPOS, habitaciones, pedidoGrupo, sinVender, vendido, ver } from './apoyo-grupos';
import { registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, sembrarFicha } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes } from './apoyo-planes';
import { despedir, enVenta, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dónde queda la empresa de un grupo (#246): respuestas, hechos, registro y lo que la base deja con el rol de la API. */
const { hotelA, hotelB } = inject('entorno');
const enCentro = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const marca = registroDesde().length;
let ana: Llamar;
let tipo: TipoSembrado;
let agencia: CompaniaPedida;
let ajena: CompaniaPedida;

usarIpsDesde(22016);
beforeAll(async () => {
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 14);
  ana = (await recepcionistas(1))[0]?.llamar ?? (await como('recepcion'));
  const jefa = (await gerentes(1))[0]?.llamar ?? (await como('dueno'));
  agencia = await conCompania(jefa, {
    ...{ razonSocial: 'Turismo Delator', correo: 'pagos-secretos@agencia.test' },
    credito: { plazoDias: 47, cupo: '7654321' },
  });
  ajena = await conCompania(await como('dueno', 'hotelB'));
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
});

const SENSIBLE = /pagos-secretos|7654321|plazoDias|deCompania/;

describe('lo que se responde', () => {
  it('nombre y NIT en el grupo; en lo demás solo el nombre; nunca contacto ni crédito', async () => {
    const { p, r, ids } = await vendido(ana, tipo.tipoId, 2, { companiaId: agencia.companiaId });
    expect(Object.keys(r.json?.empresa ?? {}).sort()).toEqual([
      ...['archivada', 'companiaId', 'nit'],
    ]);
    const calendario = `/api/v1/calendario?desde=${dia(9)}&noches=5`;
    for (const ruta of [GRUPOS, `${RESERVAS}/${ids[0]}`, RESERVAS, calendario]) {
      const v = await ana('GET', ruta);
      sinFuga(v, 200, ruta);
      expect(v.texto, ruta).toContain('Turismo Delator');
      for (const dato of [agencia.companiaId, String(agencia.nit)])
        expect(v.texto, ruta).not.toContain(dato);
      expect(v.texto, ruta).not.toMatch(SENSIBLE);
    }
    const visto = await ver(ana, p.grupoId);
    expect(visto.texto).not.toMatch(SENSIBLE);
    expect(visto.cabeceras['cache-control']).toMatch(/no-store/);
  });
});

describe('lo que queda escrito', () => {
  it('hechos, auditoría y registro: su id, sin nombre, NIT, contacto ni crédito', async () => {
    const { companiaId } = agencia;
    const { p, ids } = await vendido(ana, tipo.tipoId, 2, { companiaId });
    const { p: b } = await apartado(ana, tipo.tipoId, 2, { companiaId });
    await confirmado(ana, { ...b, tipoId: tipo.tipoId });
    sinFuga(await plazo(ana, b.bloqueoId, dia(3)), 200, 'acortar');
    sinFuga(await liberar(ana, b.bloqueoId), 200, 'liberar');
    sinFuga(await cancelar(ana, ids[0] ?? ''), 200, 'cancelar');
    const nadie = pedidoGrupo(habitaciones(tipo.tipoId, 2), { companiaId: ajena.companiaId });
    niega(await crear(ana, nadie), 409, 'reserva.compania_no_disponible');
    const eventos = [...(await eventosDe(p.grupoId)), ...(await eventosDe(b.grupoId))];
    const conElla = eventos.filter((e) => e.carga.companiaId === companiaId).map((e) => e.tipo);
    expect(conElla.sort()).toEqual(['reservas.grupo-creado', 'reservas.habitaciones-apartadas']);
    const hechos = await registroEnBase(hotelA.empresaId, 'reservas.%');
    expect(hechos.length).toBeGreaterThan(0);
    const registro = registroDesde(marca);
    for (const texto of [JSON.stringify(eventos), JSON.stringify(hechos), registro]) {
      expect(texto).not.toMatch(/Delator/);
      expect(texto).not.toMatch(SENSIBLE);
      expect(texto).not.toContain(String(agencia.nit));
    }
    expect(registro).not.toMatch(/"level":(50|60)/);
    for (const fuga of [FUGA_COMPANIAS, FUGA_BLOQUEOS]) expect(registro).not.toMatch(fuga);
  });

  it('la actividad la nombra a quien la puede ver, sin NIT; el otro hotel y recepción no', async () => {
    const dueno = await (await como('dueno'))('GET', conHoy());
    sinFuga(dueno, 200, 'actividad');
    // El alta de la empresa sí dice su crédito: aquí solo importa lo del grupo.
    const deReservas = JSON.stringify(
      movimientosDe(dueno).filter((m) => m.tipo.startsWith('reservas.')),
    );
    expect(deReservas).toContain('Turismo Delator');
    expect(deReservas).not.toMatch(SENSIBLE);
    expect(deReservas).not.toContain(String(agencia.nit));
    const vecino = await (await como('dueno', 'hotelB'))('GET', conHoy());
    sinFuga(vecino, 200, 'del vecino');
    expect(vecino.texto).not.toContain('Delator');
    sinFuga(await ana('GET', conHoy()), 403, 'recepción');
  });
});

describe('con las credenciales de la API robadas', () => {
  const GRUPO = `INSERT INTO public.grupos (empresa_id, sede_id, id, numero, huesped_id, compania_id)
                 VALUES ($1, $2, $3, 900, $4, $5)`;
  const fila = (huesped: string | null, compania: string) => [
    ...[hotelA.empresaId, hotelA.sedeId, randomUUID(), huesped, compania],
  ];

  it('no se cambia la empresa de un grupo ni se pone una ajena o junto a una persona', () =>
    sinVender(async () => {
      const cambiar = 'UPDATE public.grupos SET compania_id = NULL';
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        expect(await resultadoSql(enCentro, cambiar, [], rol), rol).toBe('42501');
      for (const id of [ajena.companiaId, randomUUID(), hotelB.empresaId])
        expect(await resultadoSql(enCentro, GRUPO, fila(null, id))).toBe('23503');
      const { huespedId } = await sembrarFicha('hotelA', await ponerContacto('hotelA'));
      const dos = fila(huespedId, agencia.companiaId);
      expect(await resultadoSql(enCentro, GRUPO, dos)).toBe('23514');
    }));

  it('una reserva de grupo no lleva además su propia empresa', async () => {
    const { p } = await vendido(ana, tipo.tipoId);
    await sinVender(async () => {
      const r = await resultadoSql(
        enCentro,
        `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica, grupo_id, compania_id)
         VALUES ($1, $2, $3, 5000, $4, 2, 1, $5, $6)`,
        [
          ...[hotelA.empresaId, hotelA.sedeId, randomUUID(), tipo.tipoId],
          ...[p.grupoId, agencia.companiaId],
        ],
      );
      expect(r).toBe('23514');
    });
  });
});
