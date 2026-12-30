import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CODIGO_NUCLEO, type CodigoModulo } from '@gesthor/catalogo';
import type { Request } from 'express';
import { contextoDe } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { MODULO_DE_PERMISO, type Permiso } from '../../../compartido/dominio/permisos';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import { moduloEnSoloLectura } from '../../../compartido/presentacion/filtros/modulo-solo-lectura';
import {
  RUTA_PERMISO,
  RUTA_SOLO_SESION,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  RUTA_PUBLICA,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { EMISORES_BORDE } from '../../../compartido/presentacion/seguridad/firma-borde.guard';
import {
  RUTA_EN_SOLO_LECTURA,
  RUTA_MODULO,
} from '../../../compartido/presentacion/seguridad/requiere-modulo.decorador';
import { ConsultarDerechos } from '../aplicacion/consultar-derechos';
import type { EstadoDerecho } from '../dominio/vigencia';

type Peticion = Request & { sesion?: SesionDePeticion; acceso?: AccesoDePeticion };
const METODOS_DE_LECTURA = new Set(['GET', 'HEAD']);

const prohibido = (codigo: string, mensaje: string): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.FORBIDDEN, mensaje, { codigo });

/**
 * Guarda global de módulos (ADR-0011). Corre después de la de autorización y exige, en la sede activa, el módulo
 * del permiso de la ruta y el de @RequiereModulo. Con el módulo apagado solo deja leer, y la transacción se abre
 * en solo lectura. Las rutas del núcleo pasan sin consultar la base.
 */
@Injectable()
export class ModulosGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ConsultarDerechos) private readonly consultar: ConsultarDerechos,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const destinos = [contexto.getHandler(), contexto.getClass()];
    const de = <T>(clave: symbol): T | undefined =>
      this.reflector.getAllAndOverride<T | undefined>(clave, destinos);
    const peticion = contexto.switchToHttp().getRequest<Peticion>();
    const { acceso, sesion } = peticion;
    // Suma los de la clase y el método: ninguno reemplaza al otro.
    const propios = this.reflector
      .getAll<(CodigoModulo | undefined)[]>(RUTA_MODULO, destinos)
      .filter((modulo) => modulo !== undefined);
    const sinSede =
      de(RUTA_PUBLICA) === true ||
      de(EMISORES_BORDE) !== undefined ||
      de(RUTA_SOLO_SESION) === true;
    if (sinSede && propios.length === 0) return true;
    const permiso = de<Permiso>(RUTA_PERMISO);
    // Sin sede resuelta no se puede saber qué módulos tiene: nunca se deja pasar a ciegas.
    if (sinSede || !acceso || !sesion || permiso === undefined) {
      throw prohibido('acceso.sin_politica', 'No puedes hacer esto');
    }
    const modulos = [MODULO_DE_PERMISO[permiso], ...propios].filter(
      (modulo) => modulo !== CODIGO_NUCLEO,
    );
    if (modulos.length === 0) return true;

    const estadoDe = await this.consultar.ejecutar(contextoDe({ ...sesion, acceso }), modulos);
    const estadoEnSede = (sedeId: string): EstadoDerecho =>
      elMasCerrado(modulos.map((modulo) => estadoDe(sedeId, modulo)));
    const estado = estadoEnSede(acceso.sedeActivaId);
    if (estado === 'sin-contratar') {
      throw prohibido('modulo.no_contratado', 'Tu hotel no tiene este módulo en esta sede');
    }
    const soloLectura = estado === 'solo-lectura';
    const lee =
      METODOS_DE_LECTURA.has(peticion.method) || de<boolean>(RUTA_EN_SOLO_LECTURA) === true;
    if (soloLectura && !lee) throw moduloEnSoloLectura();
    peticion.acceso = {
      ...acceso,
      // Nunca la quita: soporte ya venía en solo lectura (ADR-0044).
      soloLectura: acceso.soloLectura || soloLectura,
      // Las demás sedes entran según su propio estado: al leer, las que lo tienen o lo tuvieron; al escribir,
      // solo las activas, para que una sede apagada no se cambie a través de otra encendida.
      sedes: acceso.sedes.filter((s) => {
        const suyo = estadoEnSede(s.sedeId);
        return suyo === 'activo' || (lee && suyo === 'solo-lectura');
      }),
    };
    return true;
  }
}

function elMasCerrado(estados: readonly EstadoDerecho[]): EstadoDerecho {
  if (estados.includes('sin-contratar')) return 'sin-contratar';
  return estados.includes('solo-lectura') ? 'solo-lectura' : 'activo';
}
