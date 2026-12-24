import type { Fecha } from '@gesthor/dominio';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import { type BorradorGrupo, pedidoGrupo } from '../../dominio/borrador-grupo';
import { conPlan, planPerdido } from '../../dominio/cotizacion';
import { hoyEnElHotel, leerEstadia } from '../../dominio/estadia';
import type { ErrorGrupo, GrupoCompleto, PedidoGrupo } from '../../dominio/grupo';
import { ajustadas, lineasDe, perdidas, sumaDe } from '../../dominio/lineas-grupo';
import type { Reserva } from '../../dominio/reserva';
import { useServicioReservas } from '../contexto-reservas';
import { useEnMemoria } from '../use-en-memoria';
import { useTotalDicho } from '../use-precio-dicho';
import { type GrupoExistente, useBorradorGrupo } from './use-borrador-grupo';
import { useCotizacionesGrupo } from './use-cotizaciones-grupo';

/** Lo que acaba de quedar, para decirlo en el grupo. */
export interface RecienVendidas {
  readonly grupoId: string;
  readonly reservas: readonly Pick<Reserva, 'numero'>[];
}
export const useRecienVendidas = (sedeId: string) =>
  useEnMemoria<RecienVendidas | null>(`recien-vendidas/${sedeId}`, () => null, 5);

/** Lo que hay libre y lo que vale lo elegido. */
function useVenta(sedeId: string, borrador: BorradorGrupo) {
  const [hoyLocal] = useState(hoyEnElHotel);
  const { elecciones, plan } = borrador;
  const estadia = leerEstadia(borrador, hoyLocal);
  const cotizaciones = useCotizacionesGrupo(sedeId, estadia, elecciones);
  const { respuesta } = cotizaciones.base;
  const base = respuesta?.ok ? respuesta.valor : null;
  const hoy: Fecha = base?.hoy ?? hoyLocal;
  const lineas = lineasDe(cotizaciones.porPersonas, elecciones);
  const seFueron = perdidas(base, elecciones);
  const suma = sumaDe(lineas, base?.planes ?? []);
  const total = (suma && conPlan(suma, plan)?.total) ?? null;
  const clave = JSON.stringify([borrador.entrada, borrador.salida, elecciones, plan?.planId]);
  return {
    ...{ hoy, base, lineas, suma, total, cotizaciones },
    perdidas: seFueron,
    sinPlan: base !== null && planPerdido(base, plan) !== null,
    precio: useTotalDicho(clave, seFueron.length > 0 ? null : total),
  };
}

type Resultado = Awaited<ReturnType<ReturnType<typeof useServicioReservas>['crearGrupo']>>;

/** Mandar el pedido, y qué contestó la API. */
function useEnvio(agregarA: string | null, alResponder: (r: Resultado, p: PedidoGrupo) => void) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ readonly causa: ErrorGrupo; readonly vez: number } | null>(
    null,
  );
  const enviar = async (pedido: PedidoGrupo) => {
    setEnviando(true);
    const { grupoId, responsableId, ...venta } = pedido;
    const r = await (agregarA
      ? servicio.agregarAlGrupo(agregarA, venta)
      : servicio.crearGrupo({ grupoId, responsableId, ...venta }));
    setEnviando(false);
    // Quedara o no, lo que hay libre ya no es lo que se veía.
    void consultas.invalidateQueries({ queryKey: ['reservas'] });
    setError((previo) => (r.ok ? null : { causa: r.error, vez: (previo?.vez ?? 0) + 1 }));
    alResponder(r, pedido);
  };
  return {
    enviando,
    error,
    enviar,
    olvidarError: () => {
      setError(null);
    },
  };
}

/** Sin respuesta clara, pudo quedar. Si ya se dudaba, un «no» que la API da sin mirar lo anterior no lo aclara. */
export const sigueEnDuda = (
  error: { readonly tipo: string; readonly rechazo?: string },
  dudaba: boolean,
): boolean =>
  error.tipo === 'rechazada'
    ? dudaba && (error.rechazo === 'sin-permiso' || error.rechazo === 'datos')
    : error.tipo !== 'muy-seguido' || dudaba;

const lasNuevas = ({ reservas }: GrupoCompleto, { habitaciones }: PedidoGrupo) => {
  const pedidas = new Set(habitaciones.map(({ reservaId }) => reservaId));
  return reservas.filter(({ reservaId }) => pedidas.has(reservaId));
};

/** Reservar varias habitaciones con quien responda por ellas, o agregarle más a un grupo (#93). */
export function useVenderGrupo(
  sedeId: string,
  existente: GrupoExistente | null,
  alQuedar: (grupoId: string) => void,
) {
  const refPantalla = useRef<HTMLDivElement>(null);
  const { borrador, cambiarBorrador, setRevisar, ...llenado } = useBorradorGrupo(sedeId, existente);
  const [, anunciar] = useRecienVendidas(sedeId);
  const [registrando, setRegistrando] = useState(false);
  const venta = useVenta(sedeId, borrador);
  const { lineas, precio } = venta;
  const contexto = {
    ...{ hoy: venta.hoy, lineas, sinPlan: venta.sinPlan, registrando, total: venta.total },
    ...{ hayPerdidas: venta.perdidas.length > 0, agregando: existente !== null },
  };
  const envio = useEnvio(existente?.grupoId ?? null, (r, pedido) => {
    if (!r.ok) {
      cambiarBorrador((previo) => ({
        ...previo,
        enDuda: sigueEnDuda(r.error, previo.enDuda !== null) ? pedido : null,
      }));
      return;
    }
    const { grupoId } = r.valor;
    anunciar(() => ({ grupoId, reservas: lasNuevas(r.valor, pedido) }));
    llenado.vaciar();
    alQuedar(grupoId);
  });
  const cambiar = (cambio: Partial<BorradorGrupo>) => {
    envio.olvidarError();
    llenado.cambiar(cambio);
  };
  /** Todas a la vez, a las que quedan. */
  const ajustar = () => {
    cambiar({ elecciones: ajustadas(lineas, borrador.elecciones) });
  };
  return {
    ...{ refPantalla, borrador, venta, envio, registrando, setRegistrando, cambiar, ajustar },
    errores: llenado.erroresDe(contexto),
    vaciar: () => {
      envio.olvidarError();
      llenado.vaciar();
    },
    revisarFechas: () => {
      setRevisar((previo) => (previo === 'todo' ? previo : 'fechas'));
    },
    reservar: () => {
      if (envio.enviando) return;
      const pedido = pedidoGrupo(borrador, contexto);
      if (pedido && !precio.cambio) {
        void envio.enviar(pedido);
        return;
      }
      setRevisar('todo');
      enfocarPrimerError(refPantalla.current);
    },
    /** Lo mismo, tal cual: la API devuelve lo que ya quedó o lo vende ahora. */
    repetir: () => {
      if (borrador.enDuda && !envio.enviando) void envio.enviar(borrador.enDuda);
    },
  };
}
export type VentaDeGrupo = ReturnType<typeof useVenderGrupo>;
