import type { Oferta } from '@gesthor/catalogo';
import { fallo, type Resultado } from '@gesthor/dominio';

import { conPlanEncima, conSueltosEncima } from '../dominio/combinar';
import {
  type Campos,
  conPlan,
  conSueltos,
  type ErrorConsola,
  escribir,
  type EstadoOferta,
  moverPlan,
  type PlanDelFormulario,
  type Respuesta,
  sinPlan,
} from '../dominio/oferta-editable';
import type { ServicioOferta } from './puertos/servicio-oferta';

type Precios = Readonly<Record<string, string>>;

/** Cada cambio parte del borrador que la persona tenía a la vista. */
export interface CasosConsola extends Pick<ServicioOferta, 'consultar' | 'publicar'> {
  readonly guardarPlan: (
    estado: EstadoOferta,
    planId: string,
    escrito: PlanDelFormulario,
  ) => Respuesta<void>;
  /** Tras un cambio en otra pestaña: sobre lo último, pone solo lo que se tocó desde que se abrió `estado`. */
  readonly guardarPlanEncima: CasosConsola['guardarPlan'];
  readonly quitarPlan: (estado: EstadoOferta, planId: string) => Respuesta<void>;
  readonly moverPlan: (estado: EstadoOferta, planId: string, pasos: -1 | 1) => Respuesta<void>;
  readonly guardarSueltos: (estado: EstadoOferta, precios: Precios) => Respuesta<void>;
  readonly guardarSueltosEncima: CasosConsola['guardarSueltos'];
  /** Deja el borrador igual a lo publicado. */
  readonly descartar: (estado: EstadoOferta) => Respuesta<void>;
}

const QUITADO: ErrorConsola = {
  tipo: 'rechazada',
  mensaje: 'Este plan se quitó en otra pestaña. Si todavía lo quieres, créalo de nuevo',
};

/** Lo que no es de ningún campo del formulario (p. ej. ya hay seis planes) se dice arriba. */
function deCampos(campos: Campos): ErrorConsola {
  const general = campos['planes'] ?? campos['sueltos'] ?? campos['oferta'];
  return general ? { tipo: 'rechazada', mensaje: general } : { tipo: 'datos', campos };
}

export function crearCasosConsola(servicio: ServicioOferta): CasosConsola {
  const guardar = ({ revision }: EstadoOferta, oferta: Oferta) =>
    servicio.guardar(revision, escribir(oferta));
  const guardarSiSirve = async (estado: EstadoOferta, nueva: Resultado<Oferta, Campos>) =>
    nueva.ok ? guardar(estado, nueva.valor) : fallo(deCampos(nueva.error));
  return {
    consultar: servicio.consultar,
    publicar: servicio.publicar,
    guardarPlan: (estado, planId, escrito) =>
      guardarSiSirve(estado, conPlan(estado.borrador, planId, escrito)),
    guardarPlanEncima: async (estado, planId, escrito) => {
      const ultimo = await servicio.consultar();
      if (!ultimo.ok) return ultimo;
      const nueva = conPlanEncima(estado.borrador, ultimo.valor.borrador, planId, escrito);
      return nueva ? guardarSiSirve(ultimo.valor, nueva) : fallo(QUITADO);
    },
    quitarPlan: (estado, planId) => guardar(estado, sinPlan(estado.borrador, planId)),
    moverPlan: (estado, planId, pasos) =>
      guardar(estado, moverPlan(estado.borrador, planId, pasos)),
    guardarSueltos: (estado, precios) =>
      guardarSiSirve(estado, conSueltos(estado.borrador, precios)),
    guardarSueltosEncima: async (estado, precios) => {
      const ultimo = await servicio.consultar();
      if (!ultimo.ok) return ultimo;
      const nueva = conSueltosEncima(estado.borrador, ultimo.valor.borrador, precios);
      return guardarSiSirve(ultimo.valor, nueva);
    },
    descartar: (estado) => guardar(estado, estado.publicada?.oferta ?? estado.borrador),
  };
}
