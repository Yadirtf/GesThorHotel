import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { ConsultarCoberturas } from '../../src/modulos/suscripciones/aplicacion/consultar-coberturas';
import { ModulosActivosDeHoteles } from '../../src/modulos/suscripciones/aplicacion/modulos-activos-de-hoteles';
import { DerechosDeHotelesPg } from '../../src/modulos/suscripciones/infraestructura/derechos-de-hoteles-pg';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { s } from './apoyo-habitaciones';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';

/** Lo que la base deja fuera al leer varios hoteles (0065) no cambia qué está activo frente a la bitácora completa. */
const { duenaInscrita } = apoyoSegundoFactor(s);
const reloj = { ahora: () => new Date() };
const OPCIONALES = [
  'servicios',
  'lavanderia',
  'cadena',
  'canales',
  'restaurante',
  'eventos',
] as const;
type Modulo = (typeof OPCIONALES)[number];
let operadora: { cuentaId: string; empresaId: string; sesionId: string };
let sede: string;

async function anotar(
  modulo: Modulo,
  tipo: 'otorgar' | 'revocar',
  desde: string,
  vence: string | null,
  pago: string | null = null,
): Promise<void> {
  await s.admin.pool.query(
    `INSERT INTO movimientos_derecho
       (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, pago_ref, solicitud_id, actor_id)
     VALUES ($1, $2, $3, $4, $5, now() + $6::interval, now() + $7::interval, 'Motivo', $8, $9, $10)`,
    [
      operadora.empresaId,
      sede,
      modulo,
      tipo,
      pago ? 'suscripcion' : 'regalo',
      desde,
      vence,
      pago,
      tipo === 'otorgar' && !pago ? randomUUID() : null,
      operadora.cuentaId,
    ],
  );
}

beforeAll(async () => {
  const { activado } = await duenaInscrita();
  const sesion = await s.autenticar.ejecutar(activado.acceso.token);
  if (!sesion) throw new Error('Sin sesión');
  operadora = sesion;
  await s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [
    operadora.cuentaId,
  ]);
  const { rows } = await s.admin.pool.query<{ id: string }>(
    'SELECT id FROM sedes WHERE empresa_id = $1',
    [operadora.empresaId],
  );
  sede = rows[0]!.id;
  await anotar('servicios', 'otorgar', '-9 days', '-2 days');
  await anotar('servicios', 'otorgar', '-1 day', '9 days');
  await anotar('lavanderia', 'otorgar', '-9 days', '-12 hours');
  await anotar('cadena', 'otorgar', '-9 days', null, 'pago-1');
  await anotar('canales', 'otorgar', '-9 days', '9 days');
  await anotar('canales', 'revocar', '-1 day', null);
  await anotar('restaurante', 'otorgar', '3 days', '9 days');
  await anotar('eventos', 'otorgar', '-9 days', null, 'pago-2');
  await anotar('eventos', 'otorgar', '-8 days', '9 days', 'pago-3');
  await anotar('eventos', 'revocar', '-1 day', null, 'pago-2');
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
});

describe('los derechos de varios hoteles', () => {
  const lector = new DerechosDeHotelesPg(s.ejecutores.app);

  it('deja fuera solo lo que venció hace más de un día', async () => {
    const leidos = await lector.leer(operadora, [operadora.empresaId]);
    if (leidos === 'sin-permiso') throw new Error(leidos);
    const cuantos = (modulo: Modulo) => leidos.filter((m) => m.modulo === modulo).length;
    expect(OPCIONALES.map(cuantos)).toEqual([1, 1, 1, 2, 1, 3]);
  });

  it('dan los mismos módulos activos que la bitácora completa del hotel', async () => {
    const completa = new ConsultarCoberturas(
      new RepositorioDerechosPg({
        ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(s.app, ctx, trabajo),
      }),
      reloj,
      OPCIONALES,
    );
    const contexto = {
      empresaId: operadora.empresaId,
      sedeActivaId: sede,
      sedesPermitidas: [sede],
      usuarioId: operadora.cuentaId,
      soloLectura: true,
    };
    const activos = (await completa.ejecutar(contexto as never)).filter(
      (c) => c.estado === 'activo',
    );
    const deLaLista = await new ModulosActivosDeHoteles(lector, reloj, OPCIONALES).ejecutar(
      operadora,
      [operadora.empresaId],
    );
    if (deLaLista === 'sin-permiso') throw new Error(deLaLista);
    expect(deLaLista.get(operadora.empresaId)).toEqual(activos);
    expect(activos.map((c) => c.modulo)).toEqual(['servicios', 'cadena', 'eventos']);
  });
});
