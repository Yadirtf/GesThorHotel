import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { conectarComoApp, contexto } from '../integracion/rls/conexion-como-app';
import { codigo, SIN_TRAZA } from './apoyo-invitaciones';
import { idsDe, restaurarHoteles, SEDES, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir } from './cliente';

/**
 * Ataques a los derechos por módulo (#64, ADR-0011): nadie del hotel enciende un módulo ni ve su estado por la
 * API, y con gesthor_app la bitácora solo crece, en la sede activa y firmada por quien actúa.
 */
const { hotelA, hotelB } = inject('entorno');
const app = conectarComoApp();
const admin = conectarBasePrueba();
const PERSONAS = ['dueno', 'administrador', 'recepcion'] as const;
type Quien = (typeof PERSONAS)[number];

const llamar = async (
  quien: Quien,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
  extra: Record<string, string> = {},
) =>
  pedir(metodo, ruta, {
    cuerpo,
    desde: ipNueva(),
    cabeceras: {
      Authorization: `Bearer ${await tokenDe(quien)}`,
      'X-Gesthor-Sede': hotelA.sedeId,
      ...extra,
    },
  });
const movimientos = async (): Promise<number> => {
  const { rows } = await admin.pool.query(
    'SELECT 1 FROM movimientos_derecho WHERE empresa_id = ANY($1)',
    [[hotelA.empresaId, hotelB.empresaId]],
  );
  return rows.length;
};

afterAll(async () => {
  await restaurarHoteles();
  await Promise.all([app.pool.end(), admin.pool.end()]);
});

describe('derechos: la API no los enciende, apaga ni prorroga', () => {
  it('el contrato publicado no trae ninguna ruta de módulos, derechos o suscripción', () => {
    const contrato = JSON.parse(readFileSync('openapi.json', 'utf8')) as { paths: object };
    // Los planes de la noche (#79) no son los de GesThorHotel, que el dueño solo paga (#75) y mira (#82).
    // La consola pone precios (#219) y da y retira pruebas y regalos (#74, #112), mira la conversión (#83) y entra a dar soporte (#118): solo un operador, y el dueño solo ve los avisos.
    const rutas = Object.keys(contrato.paths).filter(
      (ruta) =>
        !/^\/api\/v1\/(planes\b|consola\/(oferta(\/borrador|\/publicaciones)?|hoteles(\/consultas|\/\{hotelId\})?|cortesias(\/retiros)?|soporte(\/cierre)?|conversion)$|ordenes-plan\b|mi-plan$|avisos-de-modulos$)/.test(
          ruta,
        ),
    );
    expect(rutas).toContain(SEDES);
    const sospechosa = /modul|derecho|suscrip|plan|prueba|prorrog|regalo|consola|plataforma/i;
    expect(rutas.filter((ruta) => sospechosa.test(ruta))).toEqual([]);
  });

  it('las rutas adivinadas dan 404 a dueño, administrador y recepción, con cualquier método', async () => {
    const cuerpo = { modulo: 'servicios', tipo: 'otorgar', origen: 'regalo', motivo: 'x' };
    const rutas = [
      'modulos/servicios/encender',
      'modulos/servicios/apagar',
      'modulos/servicios/prorrogar',
      'derechos',
      'suscripciones',
      'suscripciones/derechos',
      'plataforma/derechos',
      `sedes/${hotelA.sedeId}/modulos`,
      `sedes/${hotelA.sedeId}/derechos`,
      `empresas/${hotelA.empresaId}/modulos`,
    ];
    for (const quien of PERSONAS) {
      for (const ruta of rutas) {
        for (const metodo of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
          const r = await llamar(quien, metodo, `/api/v1/${ruta}`, cuerpo);
          expect(r.estado, `${quien} ${metodo} ${ruta}`).toBe(404);
          expect(r.texto).not.toMatch(SIN_TRAZA);
        }
      }
    }
  });

  it('colar módulos o derechos al crear o editar una sede: 400', async () => {
    const nueva = { sedeId: randomUUID(), nombre: 'Colada', municipioCodigo: '05001' };
    for (const extra of [{ modulos: ['servicios'] }, { derechos: [{}] }, { soloLectura: false }]) {
      const crear = await llamar('dueno', 'POST', SEDES, { ...nueva, ...extra });
      const editar = await llamar('dueno', 'PATCH', `${SEDES}/${hotelA.sedeId}`, extra);
      expect([crear.estado, editar.estado], JSON.stringify(extra)).toEqual([400, 400]);
    }
  });
});

describe('derechos: no se filtran ni se salta la guarda', () => {
  it('con un derecho real en la base, ninguna respuesta del hotel lo menciona', async () => {
    const pago = `ataque-${randomUUID()}`;
    await admin.pool.query(
      `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref, actor_id)
       VALUES ($1, $2, 'servicios', 'otorgar', 'suscripcion', now(), $3, $4)`,
      [hotelA.empresaId, hotelA.sedeId, pago, randomUUID()],
    );
    try {
      for (const quien of PERSONAS) {
        for (const ruta of ['mi-acceso', 'sesion/yo', 'sedes', 'equipo', 'equipo/invitaciones']) {
          const r = await llamar(quien, 'GET', `/api/v1/${ruta}?incluir=derechos&modulos=1`);
          expect([200, 403], `${quien} ${ruta}`).toContain(r.estado);
          expect(r.texto).not.toContain(pago);
          // Mi acceso sí tiene la lista (#68), pero vacía: ningún permiso de hoy es de un módulo opcional.
          const resto = r.texto.replaceAll('"modulos":[]', '');
          expect(resto).not.toMatch(/derecho|modulo|servicios|solo-?lectura|sin-contratar/i);
        }
      }
    } finally {
      await admin.pool.query('DELETE FROM movimientos_derecho WHERE pago_ref = $1', [pago]);
    }
  });

  it('cambiar el método por cabecera o consulta no convierte una petición en otra', async () => {
    const nueva = { sedeId: randomUUID(), nombre: 'Por Método', municipioCodigo: '05001' };
    for (const nombre of ['X-HTTP-Method-Override', 'X-HTTP-Method', 'X-Method-Override']) {
      const disfraz = await llamar('recepcion', 'POST', SEDES, nueva, { [nombre]: 'GET' });
      expect([disfraz.estado, codigo(disfraz)], nombre).toEqual([403, 'acceso.denegado']);
      const lectura = await llamar('dueno', 'GET', `${SEDES}?_method=POST`, undefined, {
        [nombre]: 'POST',
      });
      expect(lectura.estado, nombre).toBe(200);
      expect(idsDe(lectura)).not.toContain(nueva.sedeId);
    }
  });

  it('una sede ajena, sin rol, repetida o por otra vía no cambia la sede que mira la guarda', async () => {
    const { sedeId, sedeSinRol } = hotelA;
    const malas = [sedeSinRol, hotelB.sedeId, `${sedeId},${sedeSinRol}`, `{${sedeId}}`, '*', ''];
    for (const sede of malas) {
      const r = await llamar('administrador', 'GET', '/api/v1/equipo', undefined, {
        'X-Gesthor-Sede': sede,
      });
      expect([r.estado, codigo(r)], sede).toEqual([403, 'acceso.denegado']);
    }
    const otraVia = await llamar(
      'administrador',
      'GET',
      `/api/v1/equipo?sedeId=${sedeId}&x-gesthor-sede=${sedeId}`,
      undefined,
      { 'X-Gesthor-Sede': sedeSinRol, 'X-Sede': sedeId, 'X-Sede-Id': sedeId },
    );
    expect(otraVia.estado).toBe(403);
  });
});

describe('derechos: la bitácora con gesthor_app', () => {
  const enA = contexto(hotelA.empresaId, hotelA.sedeId, [hotelA.sedeId, hotelA.sedeSinRol]);
  const correr = (...sentencias: string[]) =>
    ejecutarEnEmpresa(app, enA, async (tx) => {
      for (const sentencia of sentencias) await tx.execute(sql.raw(sentencia));
    });
  const fila = (empresa: string, sede: string, extra = '') =>
    `('${empresa}', '${sede}', 'servicios', 'otorgar', 'suscripcion', now(), 'ataque'${extra})`;
  const insertar = (columna = '') =>
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref${columna}) VALUES `;
  const propia = fila(hotelA.empresaId, hotelA.sedeId);
  const negado = { cause: { code: '42501' } };

  it('control: el INSERT legítimo sí pasa (y se deshace), así que lo que sigue lo frena la base', async () => {
    await expect(correr(insertar() + propia, 'SELECT 1/0')).rejects.toMatchObject({
      cause: { code: '22012' },
    });
  });

  it.each([
    ['upsert', `${insertar()}${propia} ON CONFLICT (empresa_id, id) DO UPDATE SET vence_en = NULL`],
    ['MERGE', 'MERGE INTO movimientos_derecho m USING sedes s ON true WHEN MATCHED THEN DELETE'],
    ['bloquear filas', 'SELECT 1 FROM movimientos_derecho FOR UPDATE'],
    ['vaciar en cascada', 'TRUNCATE movimientos_derecho RESTART IDENTITY CASCADE'],
    ['quitar RLS', 'ALTER TABLE movimientos_derecho DISABLE ROW LEVEL SECURITY'],
    ['borrar la política', 'DROP POLICY aislamiento ON movimientos_derecho'],
    ['borrar la tabla', 'DROP TABLE movimientos_derecho'],
    ['darse permisos', 'ALTER TABLE movimientos_derecho OWNER TO gesthor_app'],
    ['apagar disparadores y llaves', 'SET LOCAL session_replication_role = replica'],
    ['mover el consecutivo', "SELECT setval('movimientos_derecho_id_seq', 1)"],
  ])('no se reescribe la bitácora: %s', async (_nombre, sentencia) => {
    await expect(correr(sentencia)).rejects.toMatchObject(negado);
  });

  it('no se firma por otro, ni sin actor, ni con fecha u orden inventados', async () => {
    const con = (columna: string, valor: string) =>
      insertar(`, ${columna}`) + fila(hotelA.empresaId, hotelA.sedeId, `, ${valor}`);
    for (const sentencia of [
      con('actor_id', `'${hotelA.miembroId}'`),
      con('actor_id', 'NULL'),
      con('creado_en', "now() - interval '1 year'"),
      con('id', '1').replace('VALUES', 'OVERRIDING SYSTEM VALUE VALUES'),
    ]) {
      await expect(correr(sentencia), sentencia).rejects.toMatchObject(negado);
    }
    const sinActor = correr("SELECT set_config('app.usuario_id', '', true)", insertar() + propia);
    await expect(sinActor).rejects.toMatchObject({ cause: { code: '23502' } });
  });

  it('una fila ajena entre filas propias, o sin contexto, tumba todo el INSERT', async () => {
    for (const ajena of [
      fila(hotelB.empresaId, hotelB.sedeId),
      fila(hotelA.empresaId, hotelB.sedeId),
      fila(hotelA.empresaId, hotelA.sedeSinRol),
    ]) {
      await expect(correr(`${insertar()}${propia}, ${ajena}`)).rejects.toMatchObject(negado);
    }
    await expect(app.pool.query(insertar() + propia)).rejects.toMatchObject({ code: '42501' });
  });

  it('tras los ataques, la bitácora de los dos hoteles queda sin filas', async () => {
    expect(await movimientos()).toBe(0);
  });
});
