import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioCredenciales } from '../aplicacion/puertos/credenciales';
import type { RepositorioDispositivos } from '../aplicacion/puertos/dispositivos';
import type { FirmadorTokens } from '../aplicacion/puertos/firmador';
import type { InvitacionesPublicas } from '../aplicacion/puertos/invitaciones-publicas';
import type { RepositorioFrenos } from '../aplicacion/puertos/frenos';
import type { RepositorioGestionSegundoFactor } from '../aplicacion/puertos/gestion-segundo-factor';
import type { RepositorioPerfil } from '../aplicacion/puertos/perfil';
import type { RepositorioPines } from '../aplicacion/puertos/pines';
import type { RepositorioPurga } from '../aplicacion/puertos/purga';
import type { RepositorioSegundoFactor } from '../aplicacion/puertos/segundo-factor';
import type { RepositorioSesiones } from '../aplicacion/puertos/sesiones';
import type { RepositorioSoportes } from '../aplicacion/puertos/soportes';
import type { RepositorioTopes } from '../aplicacion/puertos/topes';
import { CredencialesPg } from './credenciales-pg';
import { DispositivosPg } from './dispositivos-pg';
import { FirmadorJose } from './firmador-jose';
import { FrenosPg } from './frenos-pg';
import { GestionSegundoFactorPg } from './gestion-segundo-factor-pg';
import { InvitacionesPublicasPg } from './invitaciones-publicas-pg';
import { llaveDeSemilla } from './llaves-ed25519';
import { PerfilPg } from './perfil-pg';
import { PinesPg } from './pines-pg';
import { PurgaPg } from './purga-pg';
import { SegundoFactorPg } from './segundo-factor-pg';
import { SesionesPg } from './sesiones-pg';
import { SoportesPg } from './soportes-pg';
import { TopesPg } from './topes-pg';

export interface RepositoriosIdentidad {
  readonly credenciales: RepositorioCredenciales;
  readonly frenos: RepositorioFrenos;
  readonly topes: RepositorioTopes;
  readonly sesiones: RepositorioSesiones;
  readonly perfil: RepositorioPerfil;
  readonly invitaciones: InvitacionesPublicas;
  readonly segundoFactor: RepositorioSegundoFactor;
  readonly gestion: RepositorioGestionSegundoFactor;
  readonly dispositivos: RepositorioDispositivos;
  readonly pines: RepositorioPines;
  readonly soportes: RepositorioSoportes;
}

const sinBase = (): never => {
  throw new Error('Sin DATABASE_URL no hay sesiones');
};

/** Sin base de datos los casos de uso no llegan a usarlos: el firmador queda en null y responden 503. */
const REPOSITORIOS_SIN_BASE: RepositoriosIdentidad = {
  credenciales: { leer: sinBase },
  frenos: { leer: sinBase, contarIntento: sinBase, limpiar: sinBase },
  topes: { contar: sinBase, descontar: sinBase },
  sesiones: { abrir: sinBase, rotar: sinBase, cerrar: sinBase, enCurso: sinBase },
  perfil: { leer: sinBase },
  invitaciones: { ver: sinBase, aceptar: sinBase },
  segundoFactor: {
    crearDesafio: sinBase,
    contarIntento: sinBase,
    registrarFallo: sinBase,
    consumir: sinBase,
    usarCodigoRecuperacion: sinBase,
    activar: sinBase,
  },
  gestion: {
    estado: sinBase,
    contarReautenticacion: sinBase,
    registrarFalloReautenticacion: sinBase,
    regenerarCodigos: sinBase,
    iniciarCambio: sinBase,
    contarIntentoCambio: sinBase,
    confirmarCambio: sinBase,
    restablecer: sinBase,
  },
  dispositivos: { inscribir: sinBase, deSede: sinBase, revocar: sinBase },
  pines: {
    personas: sinBase,
    contarIntento: sinBase,
    registrarFallo: sinBase,
    abrir: sinBase,
    mio: sinBase,
    guardar: sinBase,
  },
  soportes: { abrir: sinBase, cerrar: sinBase, enCurso: sinBase },
};

/** Las dos conexiones de identidad: gesthor_sesion emite sesiones; gesthor_app solo las consulta. */
export interface EjecutoresIdentidad {
  readonly sesion: EjecutorIdentidad | null;
  readonly app: EjecutorIdentidad | null;
}

/** Arma las piezas de infraestructura de las sesiones. Lo usa solo identidad.module.ts. */
export const componerSesiones = {
  /**
   * null sin llave (producción sin CLAVE_SESION) o sin alguna de las dos conexiones (producción sin
   * DATABASE_URL_SESION): entonces no se abren sesiones y las rutas responden 503.
   */
  firmador(
    llaves: readonly string[],
    reloj: Reloj,
    ejecutores: EjecutoresIdentidad,
  ): FirmadorTokens | null {
    const [vigente, ...anteriores] = llaves.map(llaveDeSemilla);
    if (!vigente || ejecutores.sesion === null || ejecutores.app === null) return null;
    return new FirmadorJose([vigente, ...anteriores], () => reloj.ahora());
  },

  repositorios({ sesion, app }: EjecutoresIdentidad): RepositoriosIdentidad {
    if (sesion === null || app === null) return REPOSITORIOS_SIN_BASE;
    return {
      credenciales: new CredencialesPg(sesion),
      frenos: new FrenosPg(sesion),
      topes: new TopesPg(sesion),
      sesiones: new SesionesPg(sesion, app),
      perfil: new PerfilPg(app),
      invitaciones: new InvitacionesPublicasPg(sesion),
      segundoFactor: new SegundoFactorPg(sesion),
      gestion: new GestionSegundoFactorPg(sesion),
      dispositivos: new DispositivosPg(sesion),
      pines: new PinesPg(sesion),
      soportes: new SoportesPg(sesion, app),
    };
  },

  /** null sin la conexión de gesthor_sesion: entonces no hay nada que purgar ni quién pueda hacerlo. */
  purga({ sesion }: EjecutoresIdentidad): RepositorioPurga | null {
    return sesion === null ? null : new PurgaPg(sesion);
  },
};
