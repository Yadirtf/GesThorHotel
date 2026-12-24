import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { Plan } from '../dominio/planes';
import { leerPreciosEscritos } from '../dominio/precios-escritos';
import {
  campoPrecio,
  type ErrorTarifas,
  type PreciosEscritos,
  sinTemporada,
  type Tarifas,
  type Temporada,
} from '../dominio/tarifas';
import {
  type AjustesEscritos,
  leerAjustes,
  type PlanEscrito,
  validarPlan,
} from '../dominio/validar-plan';
import { type TemporadaEscrita, validarTemporada } from '../dominio/validar-temporada';
import type { ServicioTarifas } from './puertos/servicio-tarifas';

type Respuesta<T> = Promise<Resultado<T, ErrorTarifas>>;

export interface CasosTarifas extends Pick<
  ServicioTarifas,
  'consultar' | 'eliminarTemporada' | 'archivarPlan' | 'convenioDe' | 'cambiarConvenio'
> {
  /** Guarda los precios normales que cambiaron y dice cuántos fueron. */
  readonly guardarNormales: (tarifas: Tarifas, escritos: PreciosEscritos) => Respuesta<number>;
  readonly crearTemporada: (
    temporadaId: string,
    escrita: TemporadaEscrita,
    tarifas: Tarifas,
  ) => Respuesta<Temporada>;
  readonly editarTemporada: (
    previa: Temporada,
    escrita: TemporadaEscrita,
    tarifas: Tarifas,
  ) => Respuesta<Temporada>;
  readonly crearPlan: (planId: string, escrito: PlanEscrito, tarifas: Tarifas) => Respuesta<Plan>;
  readonly ajustarPlan: (planId: string, escritos: AjustesEscritos) => Respuesta<Plan>;
}

const DE_LISTA = /^precios\.(\d+)\.(.+)$/;
/** De la ruta en la API al campo del tipo; lo demás se marca en el precio principal. */
const CAMPO_DE_TIPO: Readonly<Record<string, string>> = {
  'porPersonas.una': '.una',
  'porPersonas.adicional.precio': '.adicional',
  'porPersonas.adicional.incluidas': '.incluidas',
};

/** La API marca los precios por su posición en lo enviado; la pantalla los conoce por tipo. */
function porTipo<T>(
  respuesta: Resultado<T, ErrorTarifas>,
  enviados: readonly { readonly tipoId: string }[],
): Resultado<T, ErrorTarifas> {
  if (respuesta.ok || respuesta.error.tipo !== 'datos') return respuesta;
  const campos = Object.entries(respuesta.error.campos).map(([campo, mensaje]) => {
    const [, fila = '-1', ruta = ''] = DE_LISTA.exec(campo) ?? [];
    const enviado = enviados[Number(fila)];
    const suyo = enviado && `${campoPrecio(enviado.tipoId)}${CAMPO_DE_TIPO[ruta] ?? ''}`;
    return [suyo ?? campo, mensaje] as const;
  });
  return fallo({ tipo: 'datos', campos: Object.fromEntries(campos) });
}

/** La API decide; aquí solo se evita una llamada que de seguro fallará. */
export function crearCasosTarifas(servicio: ServicioTarifas): CasosTarifas {
  return {
    consultar: servicio.consultar,
    eliminarTemporada: servicio.eliminarTemporada,
    archivarPlan: servicio.archivarPlan,
    convenioDe: servicio.convenioDe,
    cambiarConvenio: servicio.cambiarConvenio,
    async guardarNormales({ base }, escritos) {
      const leidos = leerPreciosEscritos(base, escritos, {
        alVaciar: 'Escribe un precio: el normal se cambia, pero no se quita.',
      });
      if (!leidos.ok) return fallo({ tipo: 'datos', campos: leidos.error });
      const { cambios } = leidos.valor;
      if (cambios.length === 0) return exito(0);
      const r = porTipo(await servicio.cambiarBase(cambios), cambios);
      return r.ok ? exito(cambios.length) : r;
    },
    async crearTemporada(temporadaId, escrita, tarifas) {
      // Si se perdió la respuesta, al reintentar ya puede estar en la lista: la API la devuelve sin repetirla.
      const leida = validarTemporada(escrita, null, sinTemporada(tarifas, temporadaId));
      if (!leida.ok) return fallo({ tipo: 'datos', campos: leida.error });
      const { datos } = leida.valor;
      return porTipo(await servicio.crearTemporada({ temporadaId, ...datos }), datos.precios);
    },
    async editarTemporada(previa, escrita, tarifas) {
      const leida = validarTemporada(escrita, previa, tarifas);
      if (!leida.ok) return fallo({ tipo: 'datos', campos: leida.error });
      const { cambios } = leida.valor;
      if (Object.keys(cambios).length === 0) return exito(previa);
      return porTipo(
        await servicio.editarTemporada(previa.temporadaId, cambios),
        cambios.precios ?? [],
      );
    },
    async crearPlan(planId, escrito, { planes }) {
      // Al reintentar, el que se perdió puede estar ya en la lista: no se choca consigo mismo.
      const leido = validarPlan(
        escrito,
        planes.filter((p) => p.planId !== planId),
      );
      if (!leido.ok) return fallo({ tipo: 'datos', campos: leido.error });
      return servicio.crearPlan({ planId, ...leido.valor });
    },
    async ajustarPlan(planId, escritos) {
      const leidos = leerAjustes(escritos);
      if (!leidos.ok) return fallo({ tipo: 'datos', campos: leidos.error });
      return servicio.ajustarPlan(planId, leidos.valor);
    },
  };
}
