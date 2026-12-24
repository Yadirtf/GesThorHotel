import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroEnBase, conHoy } from './apoyo-auditoria';
import { cancelar, correr, limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  GRUPOS,
  habitaciones,
  pedidoGrupo,
  porTurnos,
  reservasEn,
  sinFuga,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { type Leido, limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import { despedir, type Empleado, enVenta, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** El nombre del responsable (#93, ADR-0015 y 0017 punto 6): hasta cuándo se ve y dónde nunca debe quedar. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let leido: Leido;
const quien = porTurnos(() => personal);

usarIpsDesde(9728);
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  leido = await ponerContacto('hotelA');
  tipo = await enVenta(await como('dueno'), 20);
  personal = await recepcionistas(6);
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

const NOMBRE = /Zenobia|Agrupada/;
/** Un grupo cuya responsable ya retiró su autorización. */
async function revocada() {
  const f = await registrar(quien(), leido, { nombres: 'Zenobia', apellidos: 'Agrupada' });
  const g = await vendido(quien(), tipo.tipoId, 2, { responsableId: f.huespedId });
  expect(g.r.json?.responsable).toBe('Zenobia Agrupada');
  sinFuga(await revocar(await como('dueno'), f.huespedId), 200, 'revocar');
  return { ...g, f };
}
async function enTodas(grupoId: string): Promise<[string, string][]> {
  const vistas: [string, string][] = [];
  for (const [donde, ruta] of [
    ['grupo', `${GRUPOS}/${grupoId}`],
    ['lista', GRUPOS],
    ['reservas', RESERVAS],
    ['calendario', `/api/v1/calendario?desde=${dia(-6)}&noches=30`],
  ] as const) {
    const r = await quien()('GET', ruta);
    expect(r.estado, donde).toBe(200);
    vistas.push([donde, r.texto]);
  }
  return vistas;
}

describe('quien retira su autorización', () => {
  it('se ve mientras falte cumplirle; cancelado todo, en ninguna parte', async () => {
    const { p, ids } = await revocada();
    for (const [donde, texto] of await enTodas(p.grupoId)) expect(texto, donde).toMatch(NOMBRE);
    for (const id of ids) sinFuga(await cancelar(quien(), id), 200, 'cancelar');
    for (const [donde, texto] of await enTodas(p.grupoId)) expect(texto, donde).not.toMatch(NOMBRE);
  });

  it('la reserva cancelada deja de nombrarla aunque el resto del grupo siga', async () => {
    const { p, ids } = await revocada();
    sinFuga(await cancelar(quien(), ids[0]!), 200, 'cancelar');
    const r = await ver(quien(), p.grupoId);
    expect(r.json?.responsable).toBe('Zenobia Agrupada');
    expect(reservasEn(r).map((x) => x.grupo?.responsable)).toEqual([null, 'Zenobia Agrupada']);
    sinFuga(await cancelar(quien(), ids[1]!), 200, 'cancelar');
  });

  it('terminado el grupo ya no se ve en ninguna parte', async () => {
    const { p, ids } = await revocada();
    for (const id of ids) await correr(id, -5, -3);
    for (const [donde, texto] of await enTodas(p.grupoId)) expect(texto, donde).not.toMatch(NOMBRE);
  });

  it('venderle más a su grupo no vuelve a usar ni a mostrar su nombre', async () => {
    const { p, ids } = await revocada();
    for (const id of ids) sinFuga(await cancelar(quien(), id), 200, 'cancelar');
    expect((await ver(quien(), p.grupoId)).texto).not.toMatch(NOMBRE);
    // Ya no hay estadía que cumplirle: lo nuevo se vende después de que retiró el permiso.
    const r = await agregar(quien(), p.grupoId, venta(habitaciones(tipo.tipoId, 1)));
    expect(r.texto, `agregar respondió ${r.estado}`).not.toMatch(NOMBRE);
    expect((await quien()('GET', GRUPOS)).texto, 'lista').not.toMatch(NOMBRE);
  });
});

describe('lo que queda escrito', () => {
  it('ni eventos, ni auditoría, ni registro guardan el nombre, documento o celular', async () => {
    const f = await registrar(quien(), leido, { nombres: 'Zenobia', apellidos: 'Agrupada' });
    const { p } = await vendido(quien(), tipo.tipoId, 2, { responsableId: f.huespedId });
    sinFuga(await agregar(quien(), p.grupoId, venta(habitaciones(tipo.tipoId, 1))), 201, 'más');
    sinFuga(
      await crear(quien(), { ...pedidoGrupo(habitaciones(tipo.tipoId, 2)), nombre: 'Zenobia' }),
      400,
      'nombre libre',
    );
    const datos = new RegExp(`Zenobia|Agrupada|${f.documento!.numero}|${f.telefono}`);
    const eventos = await consultar<{ tipo: string; carga: Record<string, unknown> }>(
      `SELECT tipo, carga FROM plataforma.outbox WHERE carga->>'grupoId' = $1`,
      [p.grupoId],
    );
    expect(eventos.map((e) => e.tipo).sort()).toEqual([
      'reservas.grupo-creado',
      ...Array.from({ length: 3 }, () => 'reservas.reserva-creada'),
    ]);
    expect(JSON.stringify(eventos)).not.toMatch(datos);
    expect(eventos.find((e) => e.tipo === 'reservas.grupo-creado')?.carga).toMatchObject({
      responsableId: f.huespedId,
      habitaciones: 2,
      total: '480000.00',
    });
    const hechos = await registroEnBase(hotelA.empresaId, 'reservas.%');
    expect(JSON.stringify(hechos)).not.toMatch(datos);
    expect((await quien()('GET', conHoy())).estado, 'recepción no ve la actividad').toBe(403);
    expect(registroDesde(marca)).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});
