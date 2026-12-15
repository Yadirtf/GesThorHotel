import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Nit } from '@gesthor/dominio';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { RepositorioRegistroPg } from '../../src/modulos/empresas/infraestructura/repositorio-registro-pg';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { CerrarSesion } from '../../src/modulos/identidad/aplicacion/cerrar-sesion';
import {
  IniciarSesion,
  type SolicitudInicio,
} from '../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { RenovarSesion } from '../../src/modulos/identidad/aplicacion/renovar-sesion';
import { componerSesiones } from '../../src/modulos/identidad/infraestructura/componer-sesiones';
import { Semaforo } from '../../src/compartido/infraestructura/concurrencia/semaforo';
import {
  HasheadorArgon2,
  LIMITES_ARGON2,
} from '../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { SecretosNode } from '../../src/modulos/identidad/infraestructura/secretos-node';
import { verificadorFalso } from '../unitarias/identidad/topes-en-memoria';
import { conectarBasePrueba } from './base-datos-prueba';
import { conectarComoApp } from './rls/conexion-como-app';

export const CONTRASENA = 'una frase muy segura';

/**
 * La capa de sesión real (#59) sobre PostgreSQL, igual que en producción: gesthor_sesion emite y rota las
 * sesiones; gesthor_app solo comprueba la del token. `admin` sirve para preparar y envejecer filas.
 */
export function armarSesionesPg() {
  const app = conectarComoApp();
  const conexionSesion = conectarComoApp('gesthor_sesion');
  const admin = conectarBasePrueba();
  const ejecutores = {
    sesion: crearEjecutorIdentidad(conexionSesion),
    app: crearEjecutorIdentidad(app),
  };
  const reloj = { ahora: () => new Date() };
  const repos = componerSesiones.repositorios(ejecutores);
  const firmador = componerSesiones.firmador([randomBytes(32).toString('hex')], reloj, ejecutores);
  const hasheador = new HasheadorArgon2(new Semaforo(LIMITES_ARGON2));
  const secretos = new SecretosNode();
  const verificador = verificadorFalso();
  return {
    app,
    conexionSesion,
    admin,
    ejecutores,
    repos,
    firmador,
    hasheador,
    secretos,
    verificador,
    iniciar: new IniciarSesion({ ...repos, hasheador, firmador, secretos, reloj, verificador }),
    renovar: new RenovarSesion(repos.sesiones, firmador, secretos),
    cerrar: new CerrarSesion(repos.sesiones),
    autenticar: new AutenticarAcceso(firmador, repos.sesiones),
    cerrarConexiones: () =>
      Promise.all([app.pool.end(), conexionSesion.pool.end(), admin.pool.end()]),
    /** Registra un hotel con su dueña y devuelve con qué entrar. */
    async registrarCuenta() {
      const correo = `ana-${randomUUID()}@gesthor.test`;
      const nit = Nit.deTexto(String(randomInt(100_000_000, 999_999_999)));
      if (!nit.ok) throw new Error('NIT');
      const registro = new RepositorioRegistroPg({
        ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
      });
      const r = await registro.guardar(
        {
          nit: nit.valor,
          razonSocial: 'Hotel Sesión SAS',
          nombreSede: 'Centro',
          ciudad: 'Cali',
          habitaciones: 10,
        },
        { correo, nombre: 'Ana Gómez', hash: await hasheador.hashear(CONTRASENA) },
      );
      if (!r.ok) throw new Error(r.error.mensaje);
      return { correo, ...r.valor };
    },
  };
}

export const solicitudPara = (
  correo: string,
  cambios: Partial<SolicitudInicio> = {},
): SolicitudInicio => ({
  correo,
  contrasena: CONTRASENA,
  empresaId: null,
  ip: `203.0.113.${randomInt(1, 250)}`,
  ipAproximada: '203.0.113.0/24',
  ipCliente: '203.0.113.9',
  verificacionHumana: null,
  agente: 'Prueba',
  refreshAnterior: null,
  ...cambios,
});

export const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : (r.error?.codigo ?? '');
