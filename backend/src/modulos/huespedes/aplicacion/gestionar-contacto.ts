import { exito, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ErrorHuespedes } from '../dominio/errores-huespedes';
import { type ContactoDatos, leerContacto, type Responsable } from '../dominio/responsable';
import { textoAutorizacion, VERSION_VIGENTE } from '../dominio/textos-autorizacion';
import type { RepositorioHuespedes } from './puertos/huespedes';

/** Lo que hay que leerle al huésped hoy. Sin responsable, el dueño aún no ha puesto el contacto. */
export interface AutorizacionVigente {
  /** Si ya se pueden registrar huéspedes en este ambiente. */
  readonly abierta: boolean;
  readonly responsable: Responsable | null;
  readonly version: string;
  readonly texto: string | null;
}
export type LeerEmpresa = (
  contexto: ContextoEmpresa,
) => Promise<Pick<Responsable, 'razonSocial' | 'nit'>>;

/** El contacto del hotel para datos personales y el texto que lo lleva (#72). */
export class GestionarContacto {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly empresa: LeerEmpresa,
    private readonly reloj: Reloj,
    private readonly abierta: boolean,
  ) {}

  async consultar(solicitante: Solicitante): Promise<AutorizacionVigente> {
    return this.vigente(await this.huespedes.responsable(contextoDe(solicitante)));
  }

  /** Cambiar el contacto no toca las autorizaciones ya dadas: siguen apuntando al que se leyó. */
  async definir(
    solicitante: Solicitante,
    datos: ContactoDatos,
  ): Promise<Resultado<AutorizacionVigente, ErrorHuespedes>> {
    const contacto = leerContacto(datos);
    if (!contacto.ok) return contacto;
    const contexto = contextoDe(solicitante);
    const empresa = await this.empresa(contexto);
    return this.huespedes.cambiar(contexto, async (c) => {
      const previo = await c.responsable();
      const nuevo = { numero: (previo?.numero ?? 0) + 1, ...empresa, ...contacto.valor };
      if (previo && esElMismo(previo, nuevo)) return exito(this.vigente(previo));
      await c.definirResponsable(nuevo);
      await c.registrar({
        tipo: 'huespedes.contacto-definido',
        ocurridoEn: this.reloj.ahora(),
        carga: { numero: nuevo.numero },
      });
      return exito(this.vigente(nuevo));
    });
  }

  private vigente(responsable: Responsable | null): AutorizacionVigente {
    const version = VERSION_VIGENTE;
    const texto = responsable && textoAutorizacion(version, responsable);
    return { abierta: this.abierta, responsable, version, texto };
  }
}

const esElMismo = (a: Responsable, b: Responsable): boolean =>
  a.razonSocial === b.razonSocial &&
  a.nit === b.nit &&
  a.correo === b.correo &&
  a.telefono === b.telefono;
