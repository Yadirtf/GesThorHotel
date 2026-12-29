import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  archivar,
  compania,
  COMPANIAS,
  conCompania,
  filaDe,
  rutaDe,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { gerentes, porTurnos } from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo más grande que se admite y lo que ya no se puede cambiar de una empresa (#92). */
let alguien: () => Llamar;

usarIpsDesde(8704);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  alguien = porTurnos(await gerentes(2));
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

describe('en el límite', () => {
  it('los bordes válidos se guardan exactos', async () => {
    const c = await conCompania(await como('dueno'), {
      ...{ razonSocial: '한'.repeat(200), telefono: null },
      ...{ correo: ` ${'A'.repeat(247)}@B.CO `, credito: { plazoDias: 90, cupo: '1000000000.00' } },
    });
    const { razon_social, correo, plazo_dias, cupo } = await filaDe(c.companiaId);
    expect([Array.from(razon_social).length, correo!.length]).toEqual([200, 252]);
    expect([plazo_dias, cupo]).toEqual([90, '1000000000.00']);
    for (const razonSocial of ['𝒜'.repeat(200), 'ﷺ'.repeat(200), 'İ'.repeat(200), 'ΐ'.repeat(200)])
      await conCompania(alguien(), { razonSocial });
    for (const nit of ['123456', '9'.repeat(15)]) await conCompania(alguien(), { nit });
    const html = '<img src=x onerror=alert(1)>';
    const r = await alguien()('POST', COMPANIAS, compania({ razonSocial: html }));
    sinFuga(r, 201, html);
    expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
  });

  it('una archivada no se edita, y el NIT ocupado dice si está archivada', async () => {
    const c = await conCompania(alguien());
    sinFuga(await alguien()('POST', archivar(c.companiaId)), 204, 'archivar');
    const edita = await alguien()('PATCH', rutaDe(c.companiaId), { version: 2, correo: null });
    sinFuga(edita, 409, 'archivada');
    expect(codigo(edita)).toBe('compania.archivada');
    const otra = await alguien()('POST', COMPANIAS, compania({ nit: c.nit }));
    sinFuga(otra, 409, 'NIT de una archivada');
    expect(codigo(otra)).toBe('compania.nit_archivada');
  });

  it('el dígito separado con un espacio es el mismo NIT, no otro más largo que ya no se corrige', async () => {
    await conCompania(alguien(), { nit: '900373913-4' });
    const r = await alguien()('POST', COMPANIAS, compania({ nit: '900.373.913 4' }));
    expect([400, 409], `se registró como ${String(r.json?.nit)}`).toContain(r.estado);
  });
});
