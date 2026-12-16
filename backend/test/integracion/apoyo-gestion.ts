import { randomUUID } from 'node:crypto';
import { CambiarCelular } from '../../src/modulos/identidad/aplicacion/cambiar-celular';
import { GestionarSegundoFactor } from '../../src/modulos/identidad/aplicacion/gestionar-segundo-factor';
import type { ContextoCuenta } from '../../src/modulos/identidad/aplicacion/puertos/gestion-segundo-factor';
import type { Credenciales } from '../../src/modulos/identidad/aplicacion/reautenticar';
import { TotpNode } from '../../src/modulos/identidad/infraestructura/totp-node';
import { RED, apoyoSegundoFactor, bytesDe, codigoDe } from './apoyo-segundo-factor';
import { type armarSesionesPg, CONTRASENA } from './apoyo-sesiones';
import { sembrarMiembro } from './rls/semillas';

type Entorno = ReturnType<typeof armarSesionesPg>;

/** Gestionar la verificación (#176) sobre la base real, con los mismos casos de uso que la API. */
export function apoyoGestion(s: Entorno) {
  const f = apoyoSegundoFactor(s);
  const d = {
    gestion: s.repos.gestion,
    totp: new TotpNode(),
    cifrador: s.cifrador,
    hasheador: s.hasheador,
    secretos: s.secretos,
    reloj: { ahora: () => new Date() },
  };
  const gestionar = new GestionarSegundoFactor(d);
  const cambiar = new CambiarCelular(d);

  /** Contexto del token de una sesión recién abierta. */
  const contextoDe = async (token: string): Promise<ContextoCuenta> => {
    const r = await s.firmador?.verificar(token);
    if (!r) throw new Error('token');
    return { cuentaId: r.cuentaId, empresaId: r.empresaId, sesionId: r.sesionId };
  };

  /** Contraseña y el código de la app en el paso indicado (0 = el actual). */
  const conApp = (secreto: Buffer, desfase = 0, contrasena = CONTRASENA): Credenciales => ({
    contrasena,
    codigo: { tipo: 'app', codigo: codigoDe(secreto, desfase) },
  });

  return {
    f,
    gestionar,
    cambiar,
    conApp,
    /** Dueña con su app conectada (en el paso anterior) y el contexto de su sesión. */
    async duena() {
      const duena = await f.duenaInscrita();
      return { ...duena, ctx: await contextoDe(duena.activado.acceso.token) };
    },
    /** Administrador de la empresa con su app conectada, que solo pertenece a esta empresa. */
    async administrador(empresaId: string) {
      const hash = await s.hasheador.hashear(CONTRASENA);
      const correo = `admin-${randomUUID()}@gesthor.test`;
      const cuentaId = await sembrarMiembro(empresaId, { correo, hash });
      const { rows } = await s.admin.pool.query<{ id: string; sede: string }>(
        `SELECT m.id, (SELECT id FROM sedes WHERE empresa_id = $1 LIMIT 1) AS sede
           FROM miembros m WHERE m.empresa_id = $1 AND m.cuenta_id = $2`,
        [empresaId, cuentaId],
      );
      const { id: miembroId, sede } = rows[0]!;
      await s.admin.pool.query(
        `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'administrador')`,
        [empresaId, miembroId, sede],
      );
      const entrada = await f.entrarConContrasena(correo);
      if (entrada.tipo !== 'inscribir-segundo-factor') throw new Error(entrada.tipo);
      const secreto = bytesDe(entrada.secreto);
      const activado = await s.activar.ejecutar({
        desafio: entrada.desafio,
        codigo: codigoDe(secreto, -1),
        ...RED,
      });
      if (!activado.ok) throw new Error(activado.error.codigo);
      const token = activado.valor.acceso.token;
      return { correo, cuentaId, miembroId, secreto, token, ctx: await contextoDe(token) };
    },
  };
}
