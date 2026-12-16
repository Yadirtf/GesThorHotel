import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, type Resultado } from '@gesthor/dominio';

import type { ServicioSesion } from '../aplicacion/puertos/servicio-sesion';
import type { ErrorSesion } from '../dominio/sesion';
import {
  esquemaSegundoFactorActivado,
  esquemaSesionVerificada,
  RUTAS_SESION,
} from './esquemas-sesion';

/** Guarda el token de una respuesta con sesión y devuelve cuándo vence, junto con lo demás que trae. */
export type GuardarToken = <T extends { tokenAcceso: string; venceEn: string }>(
  respuesta: Resultado<T, ErrorHttp>,
) => Resultado<T & { vence: Date }, ErrorSesion>;

const CON_COOKIE = { conCookie: true } as const;

/** El segundo paso de entrar (#62): ponen la cookie de sesión, así que van con ella como entrar. */
export function crearSegundoFactorHttp(
  cliente: ClienteHttp,
  guardar: GuardarToken,
): Pick<ServicioSesion, 'verificarCodigo' | 'activarSegundoFactor'> {
  return {
    async verificarCodigo(desafio, codigo) {
      const cuerpo =
        codigo.tipo === 'app'
          ? { desafio, codigo: codigo.codigo }
          : { desafio, codigoRecuperacion: codigo.codigo };
      const r = guardar(
        await cliente.enviar(
          RUTAS_SESION.segundoFactor,
          cuerpo,
          esquemaSesionVerificada,
          CON_COOKIE,
        ),
      );
      return r.ok
        ? exito({ venceEn: r.valor.vence, codigosRestantes: r.valor.codigosRestantes })
        : r;
    },
    async activarSegundoFactor(desafio, codigo) {
      const r = guardar(
        await cliente.enviar(
          RUTAS_SESION.activarSegundoFactor,
          { desafio, codigo },
          esquemaSegundoFactorActivado,
          CON_COOKIE,
        ),
      );
      return r.ok
        ? exito({ venceEn: r.valor.vence, codigosRecuperacion: r.valor.codigosRecuperacion })
        : r;
    },
  };
}
