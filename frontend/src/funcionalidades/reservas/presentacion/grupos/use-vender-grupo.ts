import type { Fecha } from '@gesthor/dominio';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import { type BorradorGrupo, pedidoGrupo } from '../../dominio/borrador-grupo';
import { conConvenio } from '../../dominio/borrador';
import { conPlan, planPerdido } from '../../dominio/cotizacion';
import { hoyEnElHotel, leerEstadia } from '../../dominio/estadia';
import type { ErrorGrupo, GrupoCompleto, PedidoGrupo } from '../../dominio/grupo';
import { ajustadas, lineasDe, perdidas, PERSONAS_BASE, sumaDe } from '../../dominio/lineas-grupo';
import type { Reserva } from '../../dominio/reserva';
import {
  companiaQueResponde,
  companiaRechazada,
  conResponsable,
  type QuienResponde,
} from '../../dominio/responsable-grupo';
import { useServicioReservas } from '../contexto-reservas';
import { useEnMemoria } from '../use-en-memoria';
import { claveDelPlan, useTotalDicho } from '../use-precio-dicho';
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
function useVenta(sedeId: string, escrito: BorradorGrupo, existente: GrupoExistente | null) {
  const [hoyLocal] = useState(hoyEnElHotel);
  const { elecciones } = escrito;
  const companiaId = existente
    ? existente.companiaId
    : (companiaQueResponde(escrito)?.companiaId ?? null);
  const cotizaciones = useCotizacionesGrupo(
    sedeId,
    leerEstadia(escrito, hoyLocal),
    elecciones,
    existente?.lote ?? null,
    companiaId,
  );
  const { buscandoConvenio } = cotizaciones;
  const base = cotizaciones.porPersonas.get(PERSONAS_BASE) ?? null;
  const borrador = buscandoConvenio ? escrito : conConvenio(escrito, base?.planes ?? []);
  const { plan } = borrador;
  const hoy: Fecha = base?.hoy ?? hoyLocal;
  const lineas = lineasDe(cotizaciones.porPersonas, elecciones);
  const seFueron = perdidas(base, elecciones);
  const suma = sumaDe(lineas, base?.planes ?? []);
  const total = (!buscandoConvenio && suma && conPlan(suma, plan)?.total) || null;
  const delPlan = claveDelPlan(borrador, companiaId);
  const clave = JSON.stringify([borrador.entrada, borrador.salida, elecciones, delPlan]);
  return {
    ...{ borrador, hoy, base, lineas, suma, total, cotizaciones },
    perdidas: seFueron,
    sinPlan: base !== null && !buscandoConvenio && planPerdido(base, plan) !== null,
    precio: useTotalDicho(clave, seFueron.length > 0 ? null : total),
  };
}

type Resultado = Awaited<ReturnType<ReturnType<typeof useServicioReservas>['crearGrupo']>>;

/** Mandar el pedido, y qué contestó la API. */
function useEnvio(
  existente: GrupoExistente | null,
  alResponder: (r: Resultado, p: PedidoGrupo) => void,
) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ readonly causa: ErrorGrupo; readonly vez: number } | null>(
    null,
  );
  const enviar = async (pedido: PedidoGrupo) => {
    setEnviando(true);
    const { grupoId, responsableId, companiaId, ...venta } = pedido;
    const deEmpresa = companiaId === undefined ? {} : { companiaId };
    const deLoApartado = existente?.lote ? { bloqueoId: existente.lote.bloqueoId } : {};
    const r = await (existente
      ? servicio.agregarAlGrupo(existente.grupoId, { ...venta, ...deLoApartado })
      : servicio.crearGrupo({ grupoId, responsableId, ...deEmpresa, ...venta }));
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

const trasFallar =
  (error: ErrorGrupo, pedido: PedidoGrupo) =>
  (previo: BorradorGrupo): BorradorGrupo => ({
    // Sin esa empresa tampoco vale su convenio.
    ...(companiaRechazada(error) ? conResponsable(previo, { compania: null }) : previo),
    enDuda: sigueEnDuda(error, previo.enDuda !== null) ? pedido : null,
  });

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
  const { cambiarBorrador, setRevisar, ...llenado } = useBorradorGrupo(sedeId, existente);
  const [, anunciar] = useRecienVendidas(sedeId);
  const [registrando, setRegistrando] = useState(false);
  const { borrador, ...venta } = useVenta(sedeId, llenado.borrador, existente);
  const { lineas, precio } = venta;
  const contexto = {
    ...venta,
    ...{ registrando, hayPerdidas: venta.perdidas.length > 0, agregando: existente !== null },
  };
  const envio = useEnvio(existente, (r, pedido) => {
    if (!r.ok) {
      cambiarBorrador(trasFallar(r.error, pedido));
      return;
    }
    const { grupoId, apartadas } = r.valor;
    anunciar(() => ({ grupoId, reservas: lasNuevas(r.valor, pedido) }));
    llenado.vaciar(apartadas.find((a) => a.bloqueoId === existente?.lote?.bloqueoId));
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
    lote: existente?.lote ?? null,
    ...{ refPantalla, borrador, venta, envio, registrando, setRegistrando, cambiar, ajustar },
    /** Al cambiar de empresa cambia el convenio. */
    responder: (cambio: Partial<QuienResponde>) => {
      cambiar(conResponsable(llenado.borrador, cambio));
    },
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
      if (pedido && !precio.cambio) return void envio.enviar(pedido);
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
