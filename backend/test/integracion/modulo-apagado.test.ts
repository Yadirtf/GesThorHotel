import { randomUUID } from 'node:crypto';
import { Controller, Get, Inject, type INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { AccesoDePeticion } from '../../src/compartido/dominio/acceso';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  AccesoActual,
  Requiere,
} from '../../src/compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../src/compartido/presentacion/seguridad/con-sesion.decorador';
import { RequiereModulo } from '../../src/compartido/presentacion/seguridad/requiere-modulo.decorador';
import { armarAutorizacion, MIEMBRO } from '../e2e/apoyo-autorizacion';
import { EMPRESA as empresaId } from '../unitarias/identidad/sesiones-en-memoria';
import { conectarBasePrueba } from './base-datos-prueba';
import { conectarComoApp } from './rls/conexion-como-app';

/** Un GET con efectos: con el módulo apagado, la base misma impide que escriba (ADR-0011). */
@RequiereModulo('lavanderia')
@Controller({ path: 'lavanderia', version: '1' })
class LecturaQueEscribe {
  constructor(@Inject(EJECUTOR_EMPRESA) private readonly ejecutor: EjecutorEmpresa) {}

  @Requiere('equipo.ver')
  @Get()
  ver(@SesionActual() sesion: SesionDePeticion, @AccesoActual() acceso: AccesoDePeticion) {
    return this.ejecutor.ejecutar(contextoDe({ ...sesion, acceso }), async (tx) => {
      const { rowCount } = await tx.execute(sql`UPDATE sedes SET nombre = nombre || '!'`);
      return { cambiadas: rowCount };
    });
  }
}

const admin = conectarBasePrueba();
const sedeId = randomUUID();
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;

const otorgar = (vence: string | null) =>
  admin.pool.query(
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref, actor_id)
     VALUES ($1, $2, 'lavanderia', 'otorgar', 'suscripcion', '2026-01-01', $3, $4, $1)`,
    [empresaId, sedeId, vence, randomUUID()],
  );
const nombre = async () =>
  (await admin.pool.query<{ nombre: string }>('SELECT nombre FROM sedes WHERE id = $1', [sedeId]))
    .rows[0]?.nombre;
const pedir = () => a.con(a.api.get('/api/v1/lavanderia'), sedeId);

beforeAll(async () => {
  a = await armarAutorizacion([LecturaQueEscribe], () => [], conectarComoApp());
  app = a.app;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId, nombre: 'Centro', rol: 'dueno' }],
  });
  await admin.pool.query(
    `INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
     VALUES ($1, $1, $2, 0, 'Hotel apagado') ON CONFLICT DO NOTHING`,
    [empresaId, String(100_000_000 + Math.floor(Math.random() * 800_000_000))],
  );
  await admin.pool.query(
    `INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, $3, 'Cali')`,
    [empresaId, sedeId, sedeId],
  );
});
afterAll(async () => {
  await app.close();
  await admin.pool.end();
});

describe('módulo apagado, de la petición a la base', () => {
  it('sin contratar: 403 antes de tocar los datos', async () => {
    const r = await pedir().expect(403);
    expect(r.body).toMatchObject({ codigo: 'modulo.no_contratado' });
  });

  it('vencido: un GET que intenta escribir responde 403 y no cambia nada', async () => {
    await otorgar('2026-02-01');
    const r = await pedir().expect(403);
    expect(r.body).toMatchObject({ codigo: 'modulo.solo_lectura' });
    expect(await nombre()).toBe(sedeId);
  });

  it('pagado de nuevo: vuelve a escribir en la siguiente petición', async () => {
    await otorgar(null);
    await pedir().expect(200);
    expect(await nombre()).toBe(`${sedeId}!`);
  });
});
