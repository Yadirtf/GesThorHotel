import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type {
  CodigoVerificacion,
  CredencialesEntrada,
  DispositivoCompartido,
  ErrorSesion,
  PasoPendiente,
  Perfil,
  SesionActiva,
} from '../dominio/sesion';
import type { Pestanas } from './puertos/pestanas';
import { crearCierre } from './cierre';
import { enFila } from './en-fila';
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
  /** Si alguna vez hubo aquí una sesión de dispositivo compartido: solo entonces vale la pena preguntar por las personas. */
  readonly pareceCompartido: () => boolean;
  /** Quiénes entran con PIN; null si no es compartido. */
  readonly personas: () => Promise<Resultado<DispositivoCompartido | null, ErrorSesion>>;
  /** Cambia de persona en un dispositivo compartido (#66). */
  readonly entrarConPin: (
    miembroId: string,
    pin: string,
  ) => Promise<Resultado<SesionActiva, ErrorSesion>>;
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
  /** Quién es ahora mismo. Pedirlo cuenta como uso en un dispositivo compartido (#203). */
  readonly perfil: () => Promise<Resultado<Perfil, ErrorSesion>>;
  /** Cierra por falta de uso. La persona ya no está para reintentar: si la API no confirma, queda pendiente. */
  readonly abandonar: () => void;
  /** Otra pestaña la cerró: esta la olvida sin pedir nada, porque la cookie ya puede ser de otra persona. */
  readonly olvidar: () => void;
}

const ESPERA_OTRA_PESTANA_MS = 400;
/** Pasada la gracia de 30 s, el servidor decide sobre un refresh viejo: respuesta perdida o robo. */
const FIN_DE_GRACIA_MS = 31_000;

export function crearCasosSesion(
  servicioSinOrden: ServicioSesion,
  pestanas: Pestanas,
  esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): CasosSesion {
  const servicio = enFila(servicioSinOrden);
  const renovar = crearRenovar(servicio, esperar);
  const { cerrar, abandonar, olvidada } = crearCierre(servicio, pestanas);

  /** Con la sesión ya abierta, trae quién es y conserva lo demás que dijo la API. */
  const conPerfil = async <T extends { venceEn: Date }>(
    abierta: Resultado<T, ErrorSesion>,
  ): Promise<Resultado<T & SesionActiva, ErrorSesion>> => {
    if (!abierta.ok) return abierta;
    // La cookie ya es de quien acaba de entrar: un cierre viejo sin confirmar no debe tocarla.
    pestanas.fijarCierrePendiente(false);
    const perfil = await servicio.perfil();
    return perfil.ok ? exito({ ...abierta.valor, perfil: perfil.valor }) : fallo(perfil.error);
  };

  /** Alguien acaba de entrar: las demás pestañas sueltan lo de quien estaba antes, que la API ya cerró. */
  const abrir: typeof conPerfil = (abierta) => {
    if (abierta.ok) pestanas.avisarCierre();
    return conPerfil(abierta);
  };

  return {
    async entrar(credenciales) {
      const paso = await servicio.entrar(credenciales);
      if (!paso.ok) return paso;
      if (paso.valor.tipo !== 'abierta') return exito(paso.valor);
      const sesion = await abrir(exito({ venceEn: paso.valor.venceEn }));
      return sesion.ok ? exito({ tipo: 'abierta', sesion: sesion.valor }) : sesion;
    },
    pareceCompartido: () => pestanas.ultimoUso() !== null,
    personas: () => servicio.personas(),
    entrarConPin: async (miembroId, pin) => {
      const vence = await servicio.entrarConPin(miembroId, pin);
      return abrir(vence.ok ? exito({ venceEn: vence.valor }) : vence);
    },
    verificarCodigo: async (desafio, codigo) =>
      abrir(await servicio.verificarCodigo(desafio, codigo)),
    activarSegundoFactor: async (desafio, codigo) =>
      abrir(await servicio.activarSegundoFactor(desafio, codigo)),
    recuperar: async () => {
      if (pestanas.cierrePendiente()) {
        await cerrar();
        return fallo({ tipo: 'terminada' });
      }
      const vence = await renovar();
      const r = await conPerfil(vence.ok ? exito({ venceEn: vence.valor }) : vence);
      if (!r.ok || r.valor.perfil.dispositivo === null || !olvidada()) return r;
      abandonar();
      return fallo({ tipo: 'terminada' });
    },
    renovar: () => renovarYConfirmar(renovar, servicio),
    salir: async () => {
      const r = await servicio.cerrar();
      if (r.ok) pestanas.avisarCierre();
      return r;
    },
    perfil: () => servicio.perfil(),
    abandonar,
    olvidar: servicio.olvidar,
  };
}

/** Con la app quieta no saldría otra petición: sin confirmar, la cookie anterior seguiría sirviendo (ADR-0040). */
async function renovarYConfirmar(renovar: ServicioSesion['renovar'], servicio: ServicioSesion) {
  const r = await renovar();
  if (r.ok) servicio.confirmar();
  return r;
}

/**
 * Si otra pestaña acaba de renovar, su cookie nueva ya está en el navegador: basta reintentar. Si aun así la
 * cookie sigue vieja, la respuesta anterior se perdió o alguien más usó esta cookie. Pasada la gracia el servidor lo
 * distingue: emite otra si la nueva nunca se usó (ADR-0040), o cierra la sesión para todos.
 */
function crearRenovar(
  servicio: ServicioSesion,
  esperar: (ms: number) => Promise<void>,
): ServicioSesion['renovar'] {
  return async () => {
    const primero = await servicio.renovar();
    if (primero.ok || primero.error.tipo !== 'reintentar') return primero;
    await esperar(ESPERA_OTRA_PESTANA_MS);
    const segundo = await servicio.renovar();
    if (segundo.ok || segundo.error.tipo !== 'reintentar') return segundo;
    await esperar(FIN_DE_GRACIA_MS);
    return servicio.renovar();
  };
}
