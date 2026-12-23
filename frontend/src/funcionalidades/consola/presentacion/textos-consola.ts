import { CATALOGO_VIGENTE, type CodigoModulo, enCamino, type PlanOferta } from '@gesthor/catalogo';
import type { Dinero } from '@gesthor/dominio';

import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Cambio, CambioPrecio, DetalleCambio } from '../dominio/cambios';

const LISTA = new Intl.ListFormat('es-CO');
const FECHA = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});
export const textoFecha = (fecha: Date): string => FECHA.format(fecha);

export const unir = (nombres: readonly string[]): string => LISTA.format(nombres);

export const nombreModulo = (codigo: CodigoModulo): string =>
  CATALOGO_VIGENTE.buscar(codigo)?.nombre ?? codigo;
export const listaModulos = (codigos: readonly CodigoModulo[]): string =>
  unir(codigos.map((c) => nombreModulo(c)));
export const estaEnCamino = ({ modulos }: Pick<PlanOferta, 'modulos'>): boolean =>
  enCamino(CATALOGO_VIGENTE, modulos).length > 0;

export const textoPrecio = ({ precioHabitacion, minimoSede }: PlanOferta): string =>
  `${textoDinero(precioHabitacion)} por habitación al mes, mínimo ${textoDinero(minimoSede)} por sede`;

export const textoSinPublicar = (cambios: number): string =>
  cambios === 1 ? '1 cambio sin publicar' : `${cambios} cambios sin publicar`;

const precio = (dinero: Dinero | null): string => (dinero ? textoDinero(dinero) : 'sin precio');

function textoSuelto({ antes, ahora }: CambioPrecio): string {
  return ahora
    ? `${antes ? `${precio(antes)} → ` : ''}${precio(ahora)} al mes por sede`
    : 'Ya no se vende aparte';
}

function textoDetalle(detalle: DetalleCambio): string {
  switch (detalle.que) {
    case 'nombre':
      return `Nombre: ${detalle.antes} → ${detalle.ahora}`;
    case 'frase':
      return `Frase: ${detalle.ahora}`;
    case 'precioHabitacion':
      return `Por habitación: ${precio(detalle.antes)} → ${precio(detalle.ahora)}`;
    case 'minimoSede':
      return `Mínimo por sede: ${precio(detalle.antes)} → ${precio(detalle.ahora)}`;
    case 'modulos':
      return [
        ...(detalle.suma.length > 0 ? [`Ahora trae ${listaModulos(detalle.suma)}`] : []),
        ...(detalle.quita.length > 0 ? [`Ya no trae ${listaModulos(detalle.quita)}`] : []),
      ].join('. ');
    case 'recomendado':
      return detalle.ahora ? 'Ahora es el recomendado' : 'Deja de ser el recomendado';
  }
}

/** Un cambio como se lee al revisar. */
export function contarCambio(cambio: Cambio): {
  readonly clave: string;
  readonly insignia: string;
  readonly titulo: string;
  readonly detalles: readonly string[];
} {
  switch (cambio.tipo) {
    case 'nuevo': {
      const { planId, nombre, frase, modulos, recomendado } = cambio.plan;
      const trae = modulos.length > 0 ? [`Trae además ${listaModulos(modulos)}`] : [];
      return {
        clave: planId,
        insignia: 'Nuevo',
        titulo: nombre,
        detalles: [
          frase,
          textoPrecio(cambio.plan),
          ...trae,
          ...(recomendado ? ['Es el recomendado'] : []),
        ],
      };
    }
    case 'sale':
      return {
        clave: cambio.plan.planId,
        insignia: 'Sale',
        titulo: cambio.plan.nombre,
        detalles: ['Ya no se podrá elegir. Quien lo contrató lo conserva.'],
      };
    case 'cambia':
      return {
        clave: cambio.plan.planId,
        insignia: 'Cambia',
        titulo: cambio.plan.nombre,
        detalles: cambio.detalles.map(textoDetalle),
      };
    case 'suelto':
      return {
        clave: cambio.modulo,
        insignia: 'Aparte',
        titulo: nombreModulo(cambio.modulo),
        detalles: [textoSuelto(cambio)],
      };
    case 'orden':
      return {
        clave: 'orden',
        insignia: 'Orden',
        titulo: 'Los planes se muestran en otro orden',
        detalles: [],
      };
  }
}
