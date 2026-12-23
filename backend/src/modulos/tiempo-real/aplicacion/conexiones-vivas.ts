import type { AvisoCambio } from '../../../compartido/aplicacion/puertos/avisos';
import type { TemaAviso } from '../../../compartido/dominio/temas-de-evento';
import type { Suscripcion } from './autorizar-conexion';

/** Lo que hace falta de una conexión para avisarle. */
export interface Destinataria {
  avisar(tema: TemaAviso): void;
}

export interface TopesVivas {
  readonly porSesion: number;
  readonly porSede: number;
  /** Un hotel con muchas sedes no puede llenar la instancia él solo. */
  readonly porEmpresa: number;
}

export const TOPES_VIVAS: TopesVivas = { porSesion: 5, porSede: 50, porEmpresa: 150 };

/** Las conexiones ya autorizadas, agrupadas por sede: un aviso solo recorre las de su hotel y su sede. */
export class ConexionesVivas {
  private readonly porSede = new Map<string, Map<Destinataria, Suscripcion>>();

  constructor(private readonly topes: TopesVivas = TOPES_VIVAS) {}

  /** false: esa sesión, esa sede o ese hotel ya tienen demasiadas. */
  agregar(conexion: Destinataria, suscripcion: Suscripcion): boolean {
    const llave = llaveDe(suscripcion);
    const deLaSede = this.porSede.get(llave) ?? new Map<Destinataria, Suscripcion>();
    if (deLaSede.size >= this.topes.porSede) return false;
    const { sesionId, empresaId } = suscripcion;
    if (this.cuantas((s) => s.sesionId === sesionId) >= this.topes.porSesion) return false;
    if (this.cuantas((s) => s.empresaId === empresaId) >= this.topes.porEmpresa) return false;
    deLaSede.set(conexion, suscripcion);
    this.porSede.set(llave, deLaSede);
    return true;
  }

  quitar(conexion: Destinataria): void {
    for (const [llave, conexiones] of this.porSede) {
      if (!conexiones.delete(conexion)) continue;
      if (conexiones.size === 0) this.porSede.delete(llave);
      return;
    }
  }

  repartir(aviso: AvisoCambio): void {
    for (const [conexion, { temas }] of this.porSede.get(llaveDe(aviso)) ?? []) {
      for (const tema of aviso.temas) if (temas.includes(tema)) conexion.avisar(tema);
    }
  }

  private cuantas(cumple: (suscripcion: Suscripcion) => boolean): number {
    let cuantas = 0;
    for (const conexiones of this.porSede.values()) {
      for (const suscripcion of conexiones.values()) {
        if (cumple(suscripcion)) cuantas += 1;
      }
    }
    return cuantas;
  }
}

const llaveDe = ({ empresaId, sedeId }: { empresaId: string; sedeId: string }): string =>
  `${empresaId}/${sedeId}`;
