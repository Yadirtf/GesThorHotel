import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type {
  CodigoVerificacion,
  CredencialesEntrada,
  ErrorSesion,
  PasoPendiente,
  SesionActiva,
} from '../dominio/sesion';
import type { ServicioSesion } from './puertos/servicio-sesion';

/** Tras la contraseña: la sesión ya abierta, o el paso del código (#62). */
export type ResultadoEntrada =
  { readonly tipo: 'abierta'; readonly sesion: SesionActiva } | PasoPendiente;

/** Casos de uso de la sesión que la presentación recibe ya construidos. */
export interface CasosSesion {
  /** Entra con correo o usuario y contraseña; trae quién es, o pide el código. */
  readonly entrar: (
    credenciales: CredencialesEntrada,
  ) => Promise<Resultado<ResultadoEntrada, ErrorSesion>>;
  /** Segundo paso con el código de la app o uno de recuperación. */
  readonly verificarCodigo: (
    desafio: string,
    codigo: CodigoVerificacion,
  ) => Promise<Resultado<SesionActiva & { codigosRestantes: number | null }, ErrorSesion>>;
  /** Conecta la app con su primer código; trae los códigos de recuperación. */
  readonly activarSegundoFactor: (
    desafio: string,
    codigo: string,
  ) => Promise<Resultado<SesionActiva & { codigosRecuperacion: readonly string[] }, ErrorSesion>>;
  /** Al abrir la app: si la cookie sigue viva, recupera la sesión sin pedir la contraseña. */
  readonly recuperar: () => Promise<Resultado<SesionActiva, ErrorSesion>>;
  /** Renueva el token antes de que venza; devuelve el nuevo vencimiento. */
  readonly renovar: () => Promise<Resultado<Date, ErrorSesion>>;
  readonly salir: () => Promise<Resultado<void, ErrorSesion>>;
}

const ESPERA_OTRA_PESTANA_MS = 400;
/** Pasada la gracia de 30 s, un refresh viejo ya no es «otra pestaña»: el servidor lo trata como reuso. */
const FIN_DE_GRACIA_MS = 31_000;

export function crearCasosSesion(
  servicio: ServicioSesion,
  esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): CasosSesion {
  /**
   * Si otra pestaña acaba de renovar, su cookie nueva ya está en el navegador: basta reintentar. Si aun así la
   * cookie sigue vieja, alguien más rotó este refresh (quizá uno robado): pasada la gracia, el servidor lo
   * reconoce como reuso y revoca toda la sesión, también la del ladrón.
   */
  const renovar = async () => {
    const primero = await servicio.renovar();
    if (primero.ok || primero.error.tipo !== 'reintentar') return primero;
    await esperar(ESPERA_OTRA_PESTANA_MS);
    const segundo = await servicio.renovar();
    if (segundo.ok || segundo.error.tipo !== 'reintentar') return segundo;
    await esperar(FIN_DE_GRACIA_MS);
    return servicio.renovar();
  };

  /** Con la sesión ya abierta, trae quién es y conserva lo demás que dijo la API. */
  const conPerfil = async <T extends { venceEn: Date }>(
    abierta: Resultado<T, ErrorSesion>,
  ): Promise<Resultado<T & SesionActiva, ErrorSesion>> => {
    if (!abierta.ok) return abierta;
    const perfil = await servicio.perfil();
    return perfil.ok ? exito({ ...abierta.valor, perfil: perfil.valor }) : fallo(perfil.error);
  };

  return {
    async entrar(credenciales) {
      const paso = await servicio.entrar(credenciales);
      if (!paso.ok) return paso;
      if (paso.valor.tipo !== 'abierta') return exito(paso.valor);
      const sesion = await conPerfil(exito({ venceEn: paso.valor.venceEn }));
      return sesion.ok ? exito({ tipo: 'abierta', sesion: sesion.valor }) : sesion;
    },
    verificarCodigo: async (desafio, codigo) =>
      conPerfil(await servicio.verificarCodigo(desafio, codigo)),
    activarSegundoFactor: async (desafio, codigo) =>
      conPerfil(await servicio.activarSegundoFactor(desafio, codigo)),
    recuperar: async () => {
      const vence = await renovar();
      return conPerfil(vence.ok ? exito({ venceEn: vence.valor }) : vence);
    },
    renovar,
    salir: () => servicio.cerrar(),
  };
}
