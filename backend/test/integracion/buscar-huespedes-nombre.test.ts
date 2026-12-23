import { beforeAll, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { VERSION_VIGENTE } from '../../src/modulos/huespedes/dominio/textos-autorizacion';
import { buscarPorNombre } from '../../src/modulos/huespedes/infraestructura/leer-huespedes-pg';
import { codigo, pedido } from '../unitarias/huespedes/huespedes-en-memoria';
import { casos, documento, filas, hotelConContacto, planDe } from './apoyo-huespedes';

/** Buscar por nombre (#84) sobre la base real: tildes, comienzos de palabra, aislamiento y tiempo con 10.000. */
const c = casos();
let hotel: Awaited<ReturnType<typeof hotelConContacto>>;
let ajeno: typeof hotel;
beforeAll(async () => {
  hotel = await hotelConContacto();
  ajeno = await hotelConContacto();
});
const registrar = async (nombres: string, apellidos: string | null, quien = hotel.centro) => {
  const h = pedido({ nombres, apellidos, documento: documento() });
  expect(codigo(await c.registrar.ejecutar(quien, h))).toBe('ok');
  return h;
};
const buscar = async (nombre: string, quien: Solicitante = hotel.centro) => {
  const r = await c.porNombre.ejecutar(quien, nombre);
  return r.ok
    ? r.valor.huespedes.map((h) => `${h.nombres} ${h.apellidos ?? ''}`.trim())
    : r.error.codigo;
};

describe('buscar huéspedes por nombre sobre la base real', () => {
  it('sin tildes ni mayúsculas, por el comienzo de cualquier palabra y en cualquier orden', async () => {
    await registrar('María José', 'Gómez Ñáñez');
    await registrar('Tomás', "O'Neil-Ruiz");
    await registrar('Zoila', null);
    for (const texto of ['gomez mar', 'MARÍA', 'nan', 'ñañez', 'jos góm', 'Mari\u0301a']) {
      expect(await buscar(texto), texto).toEqual(['María José Gómez Ñáñez']);
    }
    for (const texto of ['neil', 'ruiz tom', "o'neil"]) {
      expect(await buscar(texto), texto).toEqual(["Tomás O'Neil-Ruiz"]);
    }
    expect(await buscar('zoi')).toEqual(['Zoila']);
    // El medio de una palabra no cuenta, y los comodines no son comodines.
    for (const texto of ['omez', 'ari', 'mar_ gomes']) {
      expect(await buscar(texto), texto).toEqual([]);
    }
    expect(await buscar('mar%')).toEqual(['María José Gómez Ñáñez']);
  });

  it('una palabra que la base deja sin letras no encuentra a todos', async () => {
    expect(await buscar('zoi \u0301')).toEqual([]);
  });

  it('lo ven todas las sedes del hotel; otro hotel, no', async () => {
    await registrar('Wilfrido', 'Compartido');
    expect(await buscar('wilfrido', hotel.playa)).toEqual(['Wilfrido Compartido']);
    expect(await buscar('wilfrido', ajeno.centro)).toEqual([]);
  });

  it('corregir el nombre cambia lo que se encuentra; retirar la autorización lo esconde', async () => {
    const h = await registrar('Yolandaa', 'Rincón');
    const r = await c.editar.ejecutar(hotel.centro, h.huespedId, {
      version: 1,
      nombres: 'Fabiola',
    });
    expect(codigo(r)).toBe('ok');
    expect([await buscar('yolandaa'), await buscar('fabiola')]).toEqual([[], ['Fabiola Rincón']]);
    await c.autorizacion.ejecutar(hotel.centro, h.huespedId, {
      decision: 'revocada',
      canal: 'presencial',
    });
    expect(await buscar('fabiola')).toEqual([]);
  });

  it('con 10.000 huéspedes responde en menos de 300 ms', async () => {
    const lleno = await hotelConContacto();
    const { empresaId } = lleno;
    await filas(
      `INSERT INTO huespedes (empresa_id, id, nombres, apellidos, telefono)
       SELECT $1, gen_random_uuid(),
              (ARRAY['María','José','Ana','Luis','Marta','Carlos','Sofía','Andrés'])[1 + i % 8] || ' ' || chr(65 + i % 26) || 'el',
              (ARRAY['Gómez','Pérez','Rodríguez','Martínez','López'])[1 + i % 5] || ' ' || i % 997,
              '+57300' || lpad(i::text, 7, '0')
         FROM generate_series(1, 10000) i`,
      [empresaId],
    );
    await filas(
      `INSERT INTO autorizaciones_huesped (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
       SELECT empresa_id, id, 1, 'otorgada', $2, 1, 'presencial', $3 FROM huespedes WHERE empresa_id = $1`,
      [empresaId, VERSION_VIGENTE, lleno.centro.cuentaId],
    );
    await filas('VACUUM ANALYZE huespedes', []);
    await filas('ANALYZE autorizaciones_huesped', []);
    expect(await planDe(lleno, (tx) => buscarPorNombre(tx, ['mar'], 11))).toContain(
      'huespedes_por_nombre',
    );
    await buscar('calentar', lleno.centro);
    const tiempos: number[] = [];
    for (const texto of ['mar', 'mar gom', 'zzz', 'andres lopez', 'mar per zel']) {
      const inicio = performance.now();
      await buscar(texto, lleno.centro);
      tiempos.push(Math.round(performance.now() - inicio));
    }
    expect(Math.max(...tiempos), tiempos.join()).toBeLessThan(300);
  });
});
