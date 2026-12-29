import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cursor } from './apoyo-auditoria';
import { correr } from './apoyo-cambios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  CARTERA,
  conRoles,
  deshacerPase,
  estadoDe,
  fiada,
  hotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  sinFuga,
  traslado,
} from './apoyo-traslados';
import type { Respuesta } from './cliente';
import { usarIpsDesde } from './cliente';

/** Lo que deben las empresas (#101): cada quien ve las sedes donde cobra y el cursor no abre nada más. */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
let dueno: Llamar;
let enPlaya: Llamar;
let ana: Awaited<ReturnType<typeof conRoles>>;
let empresa: string;
let aqui: string;
let alla: string;

usarIpsDesde(33280);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  enPlaya = await como('dueno', 'hotelA', playa);
  ana = await conRoles('recepcion', 'recepcion');
  const [uno, dos] = [await hotelListo(dueno, 2), await hotelListo(enPlaya, 2)];
  empresa = await fiada();
  aqui = (await uno.conLlegada(ana.llamar, { companiaId: empresa })).id;
  alla = (await dos.conLlegada(ana.enOtra, { companiaId: empresa })).id;
  const errado = await pasada(ana.llamar, aqui, empresa);
  sinFuga(await deshacerPase(dueno, aqui, errado.trasladoId), 200, 'deshacer');
  await pasada(ana.llamar, aqui, empresa);
  await pasada(ana.enOtra, alla, empresa);
});
afterAll(async () => {
  await consultar("UPDATE sedes SET estado = 'activa' WHERE empresa_id = $1", [empresaId]);
  await despedir();
  await limpiarTraslados();
});

const resumen = (r: Respuesta) => {
  sinFuga(r, 200, 'estado de cuenta');
  const sedes = new Set((r.json!.renglones as { sedeId: string }[]).map((c) => c.sedeId));
  return [r.json!.saldo, r.json!.enOtrasSedes, [...sedes].sort()];
};
const enLista = async (llamar: Llamar) => {
  const r = await llamar('GET', CARTERA);
  sinFuga(r, 200, 'cartera');
  return (r.json!.empresas as { companiaId: string; saldo: string }[]).find(
    (e) => e.companiaId === empresa,
  )?.saldo;
};

describe('las sedes donde cobra', () => {
  it('dueño: las dos. Contador en una y otro oficio en la otra: su sede y, de la demás, solo el total', async () => {
    expect(resumen(await estadoDe(dueno, empresa))).toEqual([
      ...['480000.00', '0.00', [centro, playa].sort()],
    ]);
    expect(await enLista(dueno)).toBe('480000.00');
    for (const [primera, segunda] of [
      ...[['contador', 'recepcion'] as const, ['administrador', 'ama-de-llaves'] as const],
      ...[['administrador', null] as const, ['contador', 'mantenimiento'] as const],
    ]) {
      const e = await conRoles(primera, segunda);
      const r = await estadoDe(e.llamar, empresa);
      expect(resumen(r), `${primera}/${segunda}`).toEqual(['240000.00', '240000.00', [centro]]);
      for (const dato of [alla, playa]) expect(r.texto).not.toContain(dato);
      expect(await enLista(e.llamar)).toBe('240000.00');
      // Y parado en la otra, nada.
      sinFuga(await e.enOtra('GET', CARTERA), 403, 'en la otra');
      sinFuga(await estadoDe(e.enOtra, empresa), 403, 'en la otra');
    }
  });

  it('administradora aquí y contadora allá: las dos, desde cualquiera', async () => {
    const e = await conRoles('administrador', 'contador');
    for (const llamar of [e.llamar, e.enOtra])
      expect(resumen(await estadoDe(llamar, empresa)).slice(0, 2)).toEqual(['480000.00', '0.00']);
  });

  it('quitarle el rol se nota en la siguiente llamada', async () => {
    const e = await conRoles('contador', 'contador');
    expect(await enLista(e.llamar)).toBe('480000.00');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1 AND sede_id = $2', [
      ...[e.miembroId, playa],
    ]);
    expect(await enLista(e.llamar)).toBe('240000.00');
  });

  it('una sede con algo por cobrar no se desactiva, ni pasando la cuenta en ese momento', async () => {
    await correr(alla, -4, -2);
    const cerrar = () => dueno('POST', `/api/v1/sedes/${playa}/desactivar`);
    niega(await cerrar(), 409, 'sede.con_cuentas_por_cobrar');
    const [vivo] = await consultar<{ id: string }>(
      'SELECT id FROM traslados_folio WHERE reserva_id = $1',
      [alla],
    );
    sinFuga(await deshacerPase(enPlaya, alla, vivo!.id), 200, 'deshacer');
    try {
      const [paso, cerro] = await Promise.all([
        pasar(ana.enOtra, alla, traslado(empresa)),
        cerrar(),
      ]);
      // Gana una sola: o la debe y sigue abierta, o se cerró y ya no se pasa.
      const quedo = [paso.estado === 200, cerro.estado < 300];
      expect(quedo[0], `${paso.texto} ${cerro.texto}`).toBe(!quedo[1]);
    } finally {
      await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [playa]);
    }
    if ((await estadoDe(dueno, empresa)).json!.saldo === '240000.00')
      await pasada(ana.enOtra, alla, empresa);
  });
});

describe('el cursor', () => {
  it('roto, repetido, con llaves de más o fuera de rango: 400 limpio', async () => {
    const bueno = { e: '2026-01-01T00:00:00.000Z', i: randomUUID() };
    for (const contenido of [
      ...['x', '', 'null', '[]', '{}', '{"e":1}', '\u0000', '{"__proto__":{"e":"x"}}'],
      ...[
        { ...bueno, s: playa },
        { ...bueno, i: "' OR 1=1--" },
        { ...bueno, i: null },
      ],
      ...[
        { ...bueno, e: '2024-12-31T23:59:59.999Z' },
        { ...bueno, e: '9999-12-31T00:00:00.000Z' },
      ],
      ...[
        { ...bueno, e: '2026-02-30T00:00:00.000Z' },
        { ...bueno, e: 'infinity' },
      ],
      ...[
        { ...bueno, e: '2026-01-01' },
        { ...bueno, e: '2026-01-01T00:00:00.000-05:00' },
      ],
    ])
      sinFuga(await estadoDe(dueno, empresa, cursor(contenido)), 400, JSON.stringify(contenido));
    const c = cursor(bueno);
    for (const resto of [`${c}&cursor=${c}`, `${c}&sedes=${playa}`, 'A'.repeat(5_000)])
      sinFuga(await estadoDe(dueno, empresa, resto), 400, resto.slice(0, 40));
    sinFuga(await dueno('GET', `${CARTERA}/${empresa}?cursor[e]=1`), 400, 'objeto');
  });

  it('uno inventado, incluso con un id de la otra sede, no muestra más de lo suyo', async () => {
    const e = await conRoles('contador', 'recepcion');
    const [t] = await consultar<{ id: string }>(
      'SELECT id FROM traslados_folio WHERE reserva_id = $1',
      [alla],
    );
    const lejos = { e: '2199-12-31T23:59:59.999Z', i: t!.id };
    const r = await estadoDe(e.llamar, empresa, cursor(lejos));
    expect(resumen(r)).toEqual(['240000.00', '240000.00', [centro]]);
    expect(r.texto).not.toContain(t!.id);
  });
});

it('no dice quién se alojó, no se guarda en el navegador y un id roto es 404', async () => {
  for (const r of [await dueno('GET', CARTERA), await estadoDe(dueno, empresa)]) {
    expect(r.texto).not.toMatch(/huesped|correo|telefono|empresaId/i);
    expect(r.cabeceras['cache-control']).toContain('no-store');
  }
  for (const id of ['x', `${empresa}x`, "' OR 1=1", '..%2fcartera'])
    sinFuga(await dueno('GET', `${CARTERA}/${encodeURIComponent(id)}`), 404, id);
  sinFuga(await dueno('GET', `${CARTERA}/${empresa.toUpperCase()}`), 200, 'mayúsculas');
});
