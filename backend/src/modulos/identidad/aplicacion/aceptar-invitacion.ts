import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { leerNombrePersona } from '../../../compartido/dominio/nombre-persona';
import { type ErrorContrasena, validarContrasena } from '../dominio/contrasena';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { Hasheador } from './puertos/hasheador';
import type { InvitacionesPublicas, VistaInvitacion } from './puertos/invitaciones-publicas';
import type { IntentoCredencial, VerificarCredencial } from './verificar-credencial';

/** El token del enlace: 32 bytes en base64url. Otra forma no puede existir y ni se consulta. */
const FORMA_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type ErrorInvitacionPublica = ErrorDominio<
  'invitacion.invalida' | 'invitacion.ya_miembro' | 'invitacion.sin_verificar'
>;
type ErrorAceptar =
  ErrorInvitacionPublica | ErrorContrasena | ErrorSesion | ErrorDominio<'nombre.invalido'>;

const invalida = (): ErrorInvitacionPublica =>
  errorDominio(
    'invitacion.invalida',
    'Este enlace ya no sirve: venció, se usó o lo anularon. Pídele uno nuevo a quien te invitó',
  );

/** Aceptar como alguien nuevo (con usuario) o con una cuenta que ya tiene, probando su contraseña. */
export type Aceptacion =
  | {
      readonly token: string;
      readonly tipo: 'nueva';
      readonly nombre: string;
      readonly contrasena: string;
    }
  | ({ readonly token: string; readonly tipo: 'existente' } & IntentoCredencial);

/**
 * Ver y aceptar una invitación por su enlace (#61 parte B, ADR-0013). Todo enlace que no sirve da el mismo
 * error, exista o no. La vista previa va antes del hash: un enlace inventado no gasta Argon2.
 */
export class AceptarInvitacion {
  constructor(
    private readonly invitaciones: InvitacionesPublicas,
    private readonly hasheador: Pick<Hasheador, 'hashear'>,
    private readonly verificar: Pick<VerificarCredencial, 'ejecutar'>,
    private readonly nuevoId: () => string,
  ) {}

  async consultar(token: string): Promise<Resultado<VistaInvitacion, ErrorInvitacionPublica>> {
    const vista = FORMA_TOKEN.test(token) ? await this.invitaciones.ver(token) : null;
    return vista ? exito(vista) : fallo(invalida());
  }

  async aceptar(
    solicitud: Aceptacion,
  ): Promise<Resultado<{ readonly usuario: string | null }, ErrorAceptar>> {
    const vista = await this.consultar(solicitud.token);
    if (!vista.ok) return vista;
    const cuenta = await this.cuenta(solicitud, vista.valor);
    if (!cuenta.ok) return cuenta;
    const r = await this.invitaciones.aceptar(solicitud.token, cuenta.valor);
    if (r.resultado === 'aceptada') return exito({ usuario: r.usuario });
    if (r.resultado === 'ya_miembro') {
      return fallo(
        errorDominio('invitacion.ya_miembro', 'Ya eres parte de este hotel: entra con tu cuenta'),
      );
    }
    if (r.resultado === 'sin_verificar') {
      return fallo(
        errorDominio(
          'invitacion.sin_verificar',
          'Confirma primero el correo de tu cuenta; luego vuelve a abrir este enlace',
        ),
      );
    }
    return fallo(r.resultado === 'suspendida' ? erroresSesion.sinAcceso() : invalida());
  }

  private async cuenta(solicitud: Aceptacion, vista: VistaInvitacion) {
    if (solicitud.tipo === 'existente') {
      const credencial = await this.verificar.ejecutar(solicitud);
      if (!credencial.ok) return credencial;
      return exito({ tipo: 'existente', cuentaId: credencial.valor.cuentaId } as const);
    }
    const nombre = leerNombrePersona(solicitud.nombre);
    if (nombre === null) {
      return fallo(errorDominio('nombre.invalido', 'Escribe tu nombre (de 2 a 120 caracteres)'));
    }
    const contrasena = validarContrasena(solicitud.contrasena, vista.usuario);
    if (!contrasena.ok) return contrasena;
    const hash = await this.hasheador.hashear(contrasena.valor);
    return exito({ tipo: 'nueva', cuentaId: this.nuevoId(), nombre, hash } as const);
  }
}
