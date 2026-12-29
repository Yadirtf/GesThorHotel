import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, correr } from './apoyo-cambios';
import {
  archivar,
  conCompania,
  FUGA_COMPANIAS,
  type CompaniaPedida,
  vaciarCompanias,
} from './apoyo-companias';
import { dia } from './apoyo-disponibilidad';
import { limpiarFolios, sinFuga } from './apoyo-folios';
import { vendido } from './apoyo-grupos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { type Leido, limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Qué dice la lista de reservas sin anticipo (#94): nombres con permiso, y nunca a quién se le fía ni cuánto. */
const LISTA = '/api/v1/folios/sin-garantia';
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let dueno: Llamar;
let tipoId: string;
let leido: Leido;
let conPlazo: CompaniaPedida;
let deContado: CompaniaPedida;
let turno = 0;
const quien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;

usarIpsDesde(22784);
beforeAll(async () => {
  await limpiarFolios();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  dueno = await como('dueno');
  ({ tipoId } = await enVenta(dueno, 25));
  personal = await recepcionistas(4);
  conPlazo = await conCompania(dueno, {
    ...{ razonSocial: 'Turismo Fiado', correo: 'cartera-secreta@agencia.test' },
    credito: { plazoDias: 47, cupo: '7654321' },
  });
  deContado = await conCompania(dueno, { razonSocial: 'Turismo Contado', credito: null });
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
  await limpiarHuespedes();
  await vaciarCompanias();
});

interface Fila {
  readonly reservaId: string;
  readonly huesped: string | null;
  readonly grupo: { readonly responsable: string | null } | null;
}
async function lista() {
  const r = await quien()('GET', LISTA);
  sinFuga(r, 200, 'lista');
  expect(r.texto).not.toMatch(FUGA_COMPANIAS);
  expect(r.cabeceras['cache-control']).toContain('no-store');
  const filas = r.json!.reservas as Fila[];
  return { r, filas, de: (id: string) => filas.find(({ reservaId }) => reservaId === id) };
}
const NOMBRE = /Zenobia|Morosa/;
const zenobia = () => registrar(quien(), leido, { nombres: 'Zenobia', apellidos: 'Morosa' });

describe('quien retira su autorización', () => {
  it('mientras falte cumplirle sale igual que en la reserva; cancelada o terminada, en ninguna', async () => {
    const { huespedId } = await zenobia();
    const [una, otra] = [
      (await vendida(quien(), tipoId, { huespedId })).p.reservaId,
      (await vendida(quien(), tipoId, { huespedId })).p.reservaId,
    ];
    expect((await lista()).de(una)?.huesped).toBe('Zenobia Morosa');
    sinFuga(await revocar(dueno, huespedId), 200, 'revocar');
    // ADR-0017, punto 6: el hotel conserva el nombre hasta la salida. La lista no dice más que la reserva.
    const enReserva = await quien()('GET', `${RESERVAS}/${una}`);
    expect((await lista()).de(una)?.huesped).toBe(enReserva.json?.huesped);
    sinFuga(await cancelar(quien(), una), 200, 'cancelar');
    await correr(otra, -3, -1);
    expect((await lista()).r.texto).not.toMatch(NOMBRE);
  });

  it('responsable de un grupo: canceladas todas, tampoco sale', async () => {
    const f = await zenobia();
    const { ids } = await vendido(quien(), tipoId, 2, { responsableId: f.huespedId });
    sinFuga(await revocar(dueno, f.huespedId), 200, 'revocar');
    expect((await lista()).de(ids[0]!)?.grupo?.responsable).toBe('Zenobia Morosa');
    sinFuga(await cancelar(quien(), ids[0]!), 200, 'cancelar una');
    const parcial = await lista();
    expect(parcial.de(ids[0]!)).toBeUndefined();
    expect(parcial.de(ids[1]!)).toBeDefined();
    sinFuga(await cancelar(quien(), ids[1]!), 200, 'cancelar otra');
    expect((await lista()).r.texto).not.toMatch(NOMBRE);
  });

  it('ni documento ni celular ni el id de su ficha salen en la lista', async () => {
    const f = await zenobia();
    const { p } = await vendida(quien(), tipoId, { huespedId: f.huespedId });
    const { r, de } = await lista();
    expect(de(p.reservaId)).toBeDefined();
    for (const dato of [f.huespedId, f.telefono!, f.documento!.numero])
      expect(r.texto).not.toContain(dato);
  });
});

describe('el crédito de las empresas', () => {
  it('ni plazo, ni cupo, ni NIT, ni contacto, ni un campo que lo diga', async () => {
    const suelta = (await vendida(quien(), tipoId, { companiaId: deContado.companiaId })).p;
    const grupo = await vendido(quien(), tipoId, 2, { companiaId: deContado.companiaId });
    const fiada = (await vendida(quien(), tipoId, { companiaId: conPlazo.companiaId })).p;
    const fiado = await vendido(quien(), tipoId, 2, { companiaId: conPlazo.companiaId });
    const { r, de } = await lista();
    for (const id of [suelta.reservaId, ...grupo.ids])
      expect(Object.keys(de(id) ?? {}).sort()).toEqual([
        ...['entrada', 'grupo', 'huesped', 'numero', 'reservaId', 'salida', 'total'],
      ]);
    expect(Object.keys(de(grupo.ids[0]!)!.grupo!).sort()).toEqual([
      ...['grupoId', 'numero', 'responsable'],
    ]);
    for (const id of [fiada.reservaId, ...fiado.ids]) expect(de(id), id).toBeUndefined();
    expect(r.texto).not.toMatch(/Fiado|secreta|7654321|credito|plazo|cupo|compania/i);
    for (const { nit, companiaId } of [conPlazo, deContado])
      for (const dato of [String(nit), companiaId]) expect(r.texto).not.toContain(dato);
  });

  it('quitarle el crédito devuelve sus reservas a la lista; archivarla no cambia nada', async () => {
    const c = await conCompania(dueno, { credito: { plazoDias: 30, cupo: null } });
    const { p } = await vendida(quien(), tipoId, { companiaId: c.companiaId });
    expect((await lista()).de(p.reservaId)).toBeUndefined();
    sinFuga(await dueno('POST', archivar(c.companiaId), { version: 1 }), 204, 'archivar');
    expect((await lista()).de(p.reservaId)).toBeUndefined();
    await consultar('UPDATE companias SET plazo_dias = NULL, cupo = NULL WHERE id = $1', [
      c.companiaId,
    ]);
    expect((await lista()).de(p.reservaId)).toBeDefined();
  });
});

it('mover la entrada a ayer la saca, y a hoy la devuelve', async () => {
  const { p } = await vendida(quien(), tipoId, { entrada: dia(1), salida: dia(3) });
  expect((await lista()).de(p.reservaId)).toBeDefined();
  await correr(p.reservaId, -1, 2);
  expect((await lista()).de(p.reservaId)).toBeUndefined();
  await correr(p.reservaId, 0, 2);
  expect((await lista()).de(p.reservaId)).toBeDefined();
});

it('la lista no deja nombres, crédito ni tablas en el registro, ni eventos de lectura', async () => {
  const contar = () =>
    consultar<{ n: number }>(
      'SELECT count(*)::int AS n FROM plataforma.outbox WHERE empresa_id = $1',
      [hotelA.empresaId],
    );
  const antes = await contar();
  await lista();
  expect(await contar()).toEqual(antes);
  expect(registroDesde(marca)).not.toMatch(
    /Zenobia|Morosa|Turismo Fiado|cartera-secreta|7654321|movimientos_folio|plazo_dias/,
  );
});
