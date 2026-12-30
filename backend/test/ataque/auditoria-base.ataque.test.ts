import { afterAll, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { comoRolApp, cuentaDe, rechazo, registroEnBase } from './apoyo-auditoria';
import { consultar, limpio } from './apoyo-habitaciones';
import { conCookie, deLaApp, entrarComo, ipNueva, pedir, usarIpsDesde } from './cliente';

/** El registro de actividad (#67) frente a quien ya logró SQL con el rol de la API, y la sesión que depende de él. */
const { hotelA, hotelB } = inject('entorno');
const enA = { 'app.empresa_id': hotelA.empresaId, 'app.sede_id': hotelA.sedeId };
usarIpsDesde(215);
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const sesiones = async () =>
  (await registroEnBase(hotelA.empresaId, 'identidad.sesion-%')).map((f) =>
    f.tipo.replace('identidad.sesion-', ''),
  );
const conSesion = (accion: 'renovar' | 'cerrar', refresh: string) =>
  pedir('POST', `/api/v1/sesion/${accion}`, {
    cabeceras: { ...deLaApp(), ...conCookie(refresh) },
    desde: ipNueva(),
  });

describe('con SQL como gesthor_app', () => {
  it('no cambia, borra, vacía, inserta ni desarma el registro', async () => {
    const id = (await registroEnBase(hotelA.empresaId))[0]!.id;
    const antes = await registroEnBase(hotelA.empresaId);
    const ataques = [
      `UPDATE auditoria SET usuario_id = gen_random_uuid() WHERE id = '${id}'`,
      `DELETE FROM auditoria WHERE id = '${id}'`,
      'TRUNCATE auditoria',
      `INSERT INTO auditoria SELECT * FROM auditoria WHERE id = '${id}'`,
      `SELECT 1 FROM auditoria FOR UPDATE`,
      'LOCK TABLE auditoria IN SHARE MODE',
      'ALTER TABLE auditoria DISABLE TRIGGER ALL',
      'DROP TRIGGER auditar_evento ON plataforma.outbox',
      'ALTER TABLE auditoria DISABLE ROW LEVEL SECURITY',
      'DROP TABLE auditoria',
      'SET LOCAL session_replication_role = replica',
      'DELETE FROM plataforma.outbox',
      "SELECT plataforma.evento_segundo_factor(gen_random_uuid(), gen_random_uuid(), 'a.b', '{}')",
    ];
    for (const ataque of ataques)
      expect(await rechazo(comoRolApp(ataque, enA)), ataque).toBe('42501');
    expect(await registroEnBase(hotelA.empresaId)).toEqual(antes);
  });

  it('no escribe a nombre de otra empresa ni elige autor o sede en la fila', async () => {
    const usuario = await cuentaDe(hotelA.miembroId);
    for (const [columna, valor] of [
      ['empresa_id', hotelB.empresaId],
      ['usuario_id', await cuentaDe(hotelA.recepcion.miembroId)],
      ['sede_id', hotelB.sedeId],
      ['id', usuario],
    ]) {
      const consulta = `INSERT INTO plataforma.outbox (tipo, carga, ocurrido_en, ${columna})
        VALUES ('empresas.sede-creada', '{}', now(), '${valor}')`;
      const r = await rechazo(comoRolApp(consulta, { ...enA, 'app.usuario_id': usuario }));
      expect(r, columna).toBe('42501');
    }
  });

  it('no fabrica entradas ni salidas: los hechos de la cuenta solo los escribe identidad', async () => {
    const usuario = await cuentaDe(hotelA.recepcion.miembroId);
    const antes = await sesiones();
    // Se deshace siempre: si la base lo admite, no debe quedar un hecho falso en el registro.
    const cliente = await admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('SET LOCAL ROLE gesthor_app');
      for (const [llave, valor] of Object.entries({ ...enA, 'app.usuario_id': usuario }))
        await cliente.query('SELECT set_config($1, $2, true)', [llave, valor]);
      await expect(
        cliente.query(`INSERT INTO plataforma.outbox (tipo, carga, ocurrido_en)
          VALUES ('identidad.sesion-abierta', '{"metodo":"otp"}', now() - interval '3 days')`),
        'gesthor_app dejó un «entró» falso a nombre de recepción',
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
    expect(await sesiones()).toEqual(antes);
  });

  it('ningún rol de la API puede tomar los roles que escriben el registro', async () => {
    // Por catálogo: aquí se baja de superusuario, así que un SET ROLE pasaría aunque en producción no pueda.
    const filas = await consultar(
      `SELECT r.rolname, d.rolname AS destino FROM pg_roles r, pg_roles d
        WHERE r.rolname IN ('gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura')
          AND d.rolname IN ('gesthor_auditoria', 'gesthor_identidad')
          AND (pg_has_role(r.oid, d.oid, 'MEMBER') OR pg_has_role(r.oid, d.oid, 'SET'))`,
      [],
    );
    expect(filas).toEqual([]);
  });

  it('sin contexto o con otro rol no se lee nada', async () => {
    expect(await comoRolApp('SELECT id FROM auditoria')).toEqual([]);
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      expect(
        await consultar("SELECT has_table_privilege($1, 'public.auditoria', 'SELECT') AS lee", [
          rol,
        ]),
        rol,
      ).toEqual([{ lee: false }]);
  });
});

describe('la sesión y su registro', () => {
  it('entrar, salir y reusar un token robado quedan una vez cada uno, también en paralelo', async () => {
    const antes = (await sesiones()).length;
    const { refresh } = await entrarComo('hotelA', ipNueva(), 'recepcion');
    expect((await sesiones()).slice(antes)).toEqual(['abierta']);
    const cierres = await Promise.all([1, 2, 3, 4].map(() => conSesion('cerrar', refresh)));
    expect(cierres.every((r) => r.estado < 500)).toBe(true);
    expect((await sesiones()).slice(antes)).toEqual(['abierta', 'cerrada']);

    const robada = (await entrarComo('hotelA', ipNueva(), 'recepcion')).refresh;
    limpio(await conSesion('renovar', robada), 200, 'renovar');
    await consultar(
      "UPDATE plataforma.refresh_usados SET usado_en = usado_en - interval '1 minute' WHERE hash = sha256($1::bytea)",
      [robada],
    );
    // La cookie nueva ya se usó: sin eso sería una respuesta perdida, no un robo (#282).
    await consultar(
      `UPDATE plataforma.sesiones SET confirmada = true, usada_en = usada_en - interval '1 minute'
        WHERE hash_anterior = sha256($1::bytea)`,
      [robada],
    );
    const reusos = await Promise.all([1, 2, 3, 4].map(() => conSesion('renovar', robada)));
    expect(reusos.map((r) => r.estado)).toEqual([401, 401, 401, 401]);
    expect((await sesiones()).slice(antes)).toEqual(['abierta', 'cerrada', 'abierta', 'reusada']);
  });

  it('con todas las sedes desactivadas el dueño entra igual y queda registrado', async () => {
    const antes = (await registroEnBase(hotelB.empresaId, 'identidad.sesion-abierta')).length;
    const poner = (estado: string) =>
      consultar('UPDATE sedes SET estado = $2 WHERE empresa_id = $1', [hotelB.empresaId, estado]);
    await poner('inactiva');
    try {
      await entrarComo('hotelB');
    } finally {
      await poner('activa');
    }
    const despues = await registroEnBase(hotelB.empresaId, 'identidad.sesion-abierta');
    expect(despues).toHaveLength(antes + 1);
  });

  it('la API no puede dejar una empresa sin sedes, que es lo que impediría entrar', async () => {
    expect(await rechazo(comoRolApp('DELETE FROM sedes', enA))).toBe('42501');
  });

  describe('si el registro no se puede escribir', () => {
    const { correo, contrasena, miembroId } = hotelA.recepcion;
    const abiertas = async () =>
      (
        await consultar('SELECT id FROM plataforma.sesiones WHERE cuenta_id = $1', [
          await cuentaDe(miembroId),
        ])
      ).length;
    const entrarSinRegistro = async () => {
      await admin.pool.query('REVOKE INSERT ON auditoria FROM gesthor_auditoria');
      try {
        return await pedir('POST', '/api/v1/sesion', {
          cuerpo: { correo, contrasena },
          cabeceras: deLaApp(),
          desde: ipNueva(),
        });
      } finally {
        await admin.pool.query('GRANT INSERT ON auditoria TO gesthor_auditoria');
      }
    };

    it('no se entra a escondidas: ni sesión, ni cookie, ni detalle interno', async () => {
      const antes = await abiertas();
      const r = await entrarSinRegistro();
      expect(r.estado).toBeGreaterThanOrEqual(400);
      expect([r.refresh, r.texto.includes('auditoria')]).toEqual([null, false]);
      expect(await abiertas()).toBe(antes);
    });

    it('la avería se ve como avería, no como «tu acceso está desactivado»', async () => {
      const r = await entrarSinRegistro();
      expect([r.estado, r.json?.codigo], r.texto).not.toEqual([403, 'sesion.sin_acceso']);
      expect(r.estado).toBeGreaterThanOrEqual(500);
    });
  });
});
