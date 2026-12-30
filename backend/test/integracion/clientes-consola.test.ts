import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ListarClientes } from '../../src/modulos/consola/aplicacion/listar-clientes';
import { PlanesDeHoteles } from '../../src/modulos/cobros/aplicacion/planes-de-hoteles';
import { MiPlanPg } from '../../src/modulos/cobros/infraestructura/mi-plan-pg';
import { PlanesDeHotelesPg } from '../../src/modulos/cobros/infraestructura/planes-de-hoteles-pg';
import { ListaHotelesPg } from '../../src/modulos/empresas/infraestructura/lista-hoteles-pg';
import { ModulosActivosDeHoteles } from '../../src/modulos/suscripciones/aplicacion/modulos-activos-de-hoteles';
import { DerechosDeHotelesPg } from '../../src/modulos/suscripciones/infraestructura/derechos-de-hoteles-pg';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { realConServicios } from './apoyo-activar-plan';
import { s } from './apoyo-habitaciones';
import { prepararCobros } from './apoyo-ordenes-plan';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';
import { sembrarOrden } from './rls/semillas-cobros';

/** La lista de clientes de la consola (#112) sobre PostgreSQL, con los roles de producción. */
const { duenaInscrita } = apoyoSegundoFactor(s);
type Sesion = { cuentaId: string; empresaId: string; sesionId: string };
const reloj = { ahora: () => new Date('2026-12-30T15:00:00Z') };
const hoteles = new ListaHotelesPg(s.ejecutores.app);
const planes = new PlanesDeHotelesPg(s.ejecutores.app);
const derechos = new DerechosDeHotelesPg(s.ejecutores.app);
const listar = new ListarClientes(
  hoteles,
  new PlanesDeHoteles(planes, reloj),
  new ModulosActivosDeHoteles(derechos, reloj, ['servicios', 'lavanderia']),
);

async function duena(): Promise<Sesion> {
  const { activado } = await duenaInscrita();
  const sesion = await s.autenticar.ejecutar(activado.acceso.token);
  if (!sesion) throw new Error('Sin sesión');
  return sesion;
}
let operadora: Sesion;
/** Dueña de su hotel, con contraseña y código, pero no operadora. */
let otra: Sesion;
let hotel: string;
let sedes: string[];

/** Un plan de antes, por defecto ya vencido: la orden con su pago aprobado, puestos a mano. */
async function planPagado(
  empresaId: string,
  desde: string | null = '2026-11-20',
  hasta: string | null = '2026-12-20',
): Promise<void> {
  const id = await sembrarOrden(empresaId);
  // La referencia se anota con quien paga y su sede.
  await s.admin.pool
    .query(`SELECT set_config('app.sede_id', id::text, false), set_config('app.usuario_id', '${otra.cuentaId}', false) FROM sedes
     WHERE empresa_id = '${empresaId}' LIMIT 1;
    INSERT INTO pagos_plan (empresa_id, orden_id, referencia, modo, estado, transaccion_id, creado_en, vence_en)
    VALUES ('${empresaId}', '${id}', 'gta-${randomUUID().replaceAll('-', '')}', 'real', 'aprobado',
            '${randomUUID()}', now(), now() + interval '30 minutes');
    RESET app.sede_id; RESET app.usuario_id`);
  await s.admin.pool.query(
    `UPDATE ordenes_plan SET estado = 'pagada', vigente_desde = $2, vigente_hasta = $3 WHERE id = $1`,
    [id, desde, hasta],
  );
}

beforeAll(async () => {
  operadora = await duena();
  otra = await duena();
  const c = await prepararCobros();
  const pago = await realConServicios(c);
  hotel = c.hotel.empresaId;
  await pago.resuelve('aprobado');
  await pago.activar.ejecutar(c.hotel, pago.ordenId);
  await planPagado(hotel);
  await s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [
    operadora.cuentaId,
  ]);
  await s.admin.pool.query(`UPDATE sedes SET estado = 'inactiva' WHERE empresa_id = $1`, [hotel]);
  sedes = [randomUUID(), randomUUID()];
  await s.admin.pool.query(
    `INSERT INTO sedes (empresa_id, id, nombre, ciudad, creada_en)
     VALUES ($1, $2, 'Bahía', 'Cali', now()), ($1, $3, 'Norte', 'Cali', now() + interval '1 second')`,
    [hotel, ...sedes],
  );
  await s.admin.pool.query(
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, solicitud_id, actor_id)
     SELECT $1, sede, 'servicios', 'otorgar', 'regalo', '2026-12-20', now() + interval '90 days', 'Motivo', gen_random_uuid(), $2
       FROM unnest($3::uuid[]) AS sede`,
    [hotel, operadora.cuentaId, sedes],
  );
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
});

describe('la lista de clientes de la consola', () => {
  it('trae sedes activas, plan y módulos de cada hotel, sin su NIT', async () => {
    const r = await listar.ejecutar(operadora, null);
    if (!r.ok) throw new Error(r.error.codigo);
    const suya = r.valor.clientes.find((c) => c.hotelId === hotel);
    expect(suya).toMatchObject({
      sedes: [{ nombre: 'Bahía' }, { nombre: 'Norte' }],
      plan: { estado: 'vigente', ultimoDia: '2027-01-22' },
      modulos: [{ modulo: 'servicios', sedes: 2 }],
    });
    const propia = r.valor.clientes.find((c) => c.hotelId === operadora.empresaId);
    expect(propia).toMatchObject({ plan: null, modulos: [] });
    const { rows } = await s.admin.pool.query<{ nit: string }>('SELECT nit FROM empresas');
    for (const { nit } of rows) expect(JSON.stringify(r.valor)).not.toContain(nit);
  });

  it('el plan es el mismo que el hotel ve en «Mi plan»', async () => {
    const lector = new MiPlanPg({
      ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(s.app, ctx, trabajo),
    });
    const contexto = {
      empresaId: hotel,
      sedeActivaId: sedes[0]!,
      sedesPermitidas: sedes,
      usuarioId: otra.cuentaId,
      soloLectura: true,
    };
    const { contratada } = await lector.leer(contexto as never, null, reloj.ahora());
    expect(await planes.leer(operadora, [hotel])).toEqual([
      {
        hotelId: hotel,
        nombre: contratada?.planNombre,
        hasta: contratada?.vigencia?.hasta,
      },
    ]);
  });

  it('una orden pagada que aún no se activa no cambia el plan que se muestra', async () => {
    const antes = await planes.leer(operadora, [hotel]);
    await planPagado(hotel, null, null);
    expect(await planes.leer(operadora, [hotel])).toEqual(antes);
  });

  it('página a página no repite ni salta, aun con hoteles registrados en el mismo instante', async () => {
    await Promise.all([duenaInscrita(), duenaInscrita()]);
    await s.admin.pool
      .query(`UPDATE plataforma.nits_registrados SET registrado_en = '2026-12-01 10:00:00.123456+00'
       WHERE empresa_id IN (SELECT empresa_id FROM plataforma.nits_registrados ORDER BY registrado_en DESC LIMIT 3)`);
    const vistos: string[] = [];
    for (let despuesDe: string | null = null; ;) {
      const pagina = await hoteles.leer(operadora, { despuesDe, cuantos: 2 });
      if (pagina === 'sin-permiso') throw new Error(pagina);
      if (pagina.length === 0) break;
      vistos.push(...pagina.map((h) => h.hotelId));
      despuesDe = vistos.at(-1)!;
    }
    const { rows } = await s.admin.pool.query<{ id: string }>(
      'SELECT empresa_id AS id FROM plataforma.nits_registrados ORDER BY registrado_en DESC, empresa_id DESC',
    );
    expect(vistos).toEqual(rows.map((f) => f.id));
    expect(await hoteles.leer(operadora, { despuesDe: randomUUID(), cuantos: 2 })).toEqual([]);
  });

  it('para quien no es operador no hay hoteles, planes ni módulos', async () => {
    const pedido = { despuesDe: null, cuantos: 2 };
    for (const sesion of [otra, { ...operadora, sesionId: otra.sesionId }]) {
      expect(await hoteles.leer(sesion, pedido)).toBe('sin-permiso');
      expect(await planes.leer(sesion, [hotel])).toBe('sin-permiso');
      expect(await derechos.leer(sesion, [hotel])).toBe('sin-permiso');
    }
  });

  it('un NIT reservado sin su empresa sale, y no tapa a los que siguen', async () => {
    const huerfano = randomUUID();
    await s.admin.pool.query(
      `INSERT INTO plataforma.nits_registrados (nit, empresa_id) VALUES ('800000000', $1)`,
      [huerfano],
    );
    const pagina = await hoteles.leer(operadora, { despuesDe: null, cuantos: 2 });
    await s.admin.pool.query('DELETE FROM plataforma.nits_registrados WHERE empresa_id = $1', [
      huerfano,
    ]);
    expect(pagina).toHaveLength(2);
    expect(pagina[0]).toMatchObject({
      hotelId: huerfano,
      razonSocial: 'Hotel sin datos',
      sedes: [],
    });
  });

  it('las funciones dejan el contexto como estaba: después no se ve ningún otro hotel', async () => {
    const { cuentaId, empresaId, sesionId } = operadora;
    const filas = await s.ejecutores.app.ejecutar({ cuentaId, empresaId }, async (tx) => {
      await tx.execute(`SELECT set_config('app.sedes', '${sedes[0]!}', true)`);
      await tx.execute(`SELECT * FROM plataforma.hoteles_para_operador('${sesionId}', NULL, 10)`);
      await tx.execute(
        `SELECT * FROM plataforma.derechos_para_operador('${sesionId}', ARRAY['${hotel}']::uuid[])`,
      );
      await tx.execute(
        `SELECT * FROM plataforma.planes_para_operador('${sesionId}', ARRAY['${hotel}']::uuid[])`,
      );
      const { rows } = await tx.execute<{ empresa_id: string }>(
        `SELECT empresa_id, current_setting('app.sedes') AS sedes FROM empresas`,
      );
      return rows;
    });
    expect(filas).toEqual([{ empresa_id: empresaId, sedes: sedes[0] }]);
  });
});
