import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { conHoy, movimientosDe } from './apoyo-auditoria';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  hechosDe,
  reactivar,
  rutaDe,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes } from './apoyo-planes';
import { despedir, enVenta } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo que la actividad cuenta de las empresas (#92): quién y qué cambió, sin NIT, correo ni teléfono. */
const { hotelA, hotelB } = inject('entorno');
const TELEFONO = '3019876543';
let admin: Llamar;
let duena: Llamar;
let deB: Llamar;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;

usarIpsDesde(8192);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  admin = (await gerentes(1))[0]!.llamar;
  duena = await como('dueno');
  deB = await como('dueno', 'hotelB');
  mia = await conCompania(admin, { razonSocial: 'Turismo Contado' });
  const cambio = {
    ...{ version: 1, razonSocial: 'Turismo Corregido', correo: 'nuevo@secreto.test' },
    ...{ telefono: TELEFONO, credito: { plazoDias: 60, cupo: null } },
  };
  sinFuga(await admin('PATCH', rutaDe(mia.companiaId), cambio), 200, 'editar');
  for (const ruta of [archivar, reactivar])
    sinFuga(await admin('POST', ruta(mia.companiaId)), 204, 'archivar');
  ajena = await conCompania(deB, { razonSocial: 'Secreto Del Vecino' });
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

const actividad = async (llamar: Llamar) => {
  const r = await llamar('GET', conHoy('grupo=companias'));
  sinFuga(r, 200, 'actividad');
  return r;
};

it('cuenta los cuatro hechos con el nombre y el crédito, sin NIT, correo ni teléfono', async () => {
  const r = await actividad(duena);
  const suyos = movimientosDe(r).filter((m) => m.detalle.referencia === 'Turismo Corregido');
  expect(suyos.map((m) => m.tipo.split('-').at(-1)).sort()).toEqual([
    ...['actualizada', 'archivada', 'creada', 'reactivada'],
  ]);
  const guardado = (await hechosDe(mia.companiaId)).map((h) => h.texto).join();
  for (const dato of [mia.nit, mia.correo, TELEFONO, mia.telefono, 'nuevo@secreto.test'])
    for (const texto of [r.texto, guardado, registroDesde()])
      expect(texto).not.toContain(String(dato));
  expect(guardado).not.toMatch(/Turismo|razon_social|"nit"/);
});

it('nada del otro hotel, ni con el mismo id', async () => {
  const r = await actividad(duena);
  expect(r.texto).not.toMatch(/Secreto Del Vecino/);
  expect(r.texto).not.toContain(ajena.companiaId);
  // El mismo id en los dos hoteles: cada uno lee el nombre que él le puso.
  await conCompania(admin, { companiaId: ajena.companiaId, razonSocial: 'Mismo Id En A' });
  expect((await actividad(duena)).texto).toMatch(/Mismo Id En A/);
  expect((await actividad(duena)).texto).not.toMatch(/Secreto Del Vecino/);
  const enB = (await actividad(deB)).texto;
  expect(enB).toMatch(/Secreto Del Vecino/);
  expect(enB).not.toMatch(/Mismo Id En A|Turismo/);
});

it('un hecho sembrado con el id de una empresa ajena no revela su nombre', async () => {
  const solo = await conCompania(deB, { razonSocial: 'Solo De B' });
  await consultar(
    `INSERT INTO auditoria (empresa_id, id, usuario_id, tipo, version, carga, ocurrido_en, registrado_en)
     SELECT $1, gen_random_uuid(), cuenta_id, 'companias.compania-archivada', 1,
            jsonb_build_object('companiaId', $3::text), now(), now() FROM miembros WHERE id = $2`,
    [hotelA.empresaId, hotelA.miembroId, solo.companiaId],
  );
  expect((await actividad(duena)).texto).not.toMatch(/Solo De B/);
  expect(hotelA.empresaId).not.toBe(hotelB.empresaId);
});

it('quien administra no la ve', async () => {
  sinFuga(await admin('GET', conHoy('grupo=companias')), 403, 'administradora');
});

it('una empresa registrada con el id de la sede no se esconde tras el nombre de la sede', async () => {
  const c = await conCompania(admin, {
    ...{ companiaId: hotelA.sedeId, razonSocial: 'Fantasma Sin Tope' },
    credito: { plazoDias: 90, cupo: null },
  });
  expect(await hechosDe(c.companiaId)).toHaveLength(1);
  const nombres = movimientosDe(await actividad(duena)).map((m) => m.detalle.referencia);
  expect(nombres).toContain('Fantasma Sin Tope');
});

it('una empresa registrada con el id de un tipo de habitación no le cambia el nombre en su historial', async () => {
  const { tipoId, nombre } = await enVenta(admin, 1);
  await conCompania(admin, { companiaId: tipoId, razonSocial: 'Nombre Suplantado' });
  const otros = movimientosDe(await duena('GET', conHoy())).filter(
    (m) => !m.tipo.startsWith('companias.'),
  );
  expect(JSON.stringify(otros)).not.toContain('Nombre Suplantado');
  expect(JSON.stringify(otros)).toContain(nombre);
});
