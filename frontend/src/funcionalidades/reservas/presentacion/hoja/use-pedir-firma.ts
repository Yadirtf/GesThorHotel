import { useState } from 'react';

import { type ErrorHoja, type Firma, type HojaPorFirmar, seReintenta } from '../../dominio/hoja';
import { useServicioReservas } from '../contexto-reservas';
import type { AlVolver } from './hoja-del-huesped';
import { type CualHoja, useEstadoHoja } from './use-hoja';

/** Se mandó y no se sabe si quedó. */
interface EnDuda {
  readonly deCual: HojaPorFirmar;
  readonly firma: Firma;
  /** Cuántas veces se ha reintentado desde recepción, para volver a decir qué pasó. */
  readonly intentos: number;
}

function useGuardar({ reservaId, llegadaId }: CualHoja) {
  const servicio = useServicioReservas();
  return ({ huella }: HojaPorFirmar, firma: Firma) =>
    servicio.firmarHoja({ reservaId, llegadaId, huella, firma });
}

/** Prestarle el equipo al huésped, y qué hacer con lo que traiga de vuelta. */
export function usePedirFirma({
  cual,
  releer,
}: {
  readonly cual: CualHoja;
  readonly releer: () => Promise<void>;
}) {
  const guardar = useGuardar(cual);
  /** La que se está mostrando: aunque la reserva cambie, no cambia mientras se lee. */
  const [abierta, setAbierta] = useState<HojaPorFirmar | null>(null);
  const [enDuda, setEnDuda] = useState<EnDuda | null>(null);
  const [fallo, setFallo] = useState<ErrorHoja | null>(null);
  const [ultimo, setUltimo] = useState<'firmada' | 'descartada' | null>(null);
  const [ocupado, setOcupado] = useState<'abriendo' | 'guardando' | null>(null);
  const hoja = useEstadoHoja(cual, abierta !== null);

  /** Cómo terminó: se cuenta, y se vuelve a leer. */
  const terminar = async (error: ErrorHoja | null) => {
    await hoja.releer();
    setFallo(error);
    setEnDuda(null);
    // Si el check-in se deshizo, esta parte desaparece al volver a leer: primero se cuenta qué pasó.
    if (error === 'hoja-cambio') await releer();
  };
  /** La misma firma otra vez: si ya había quedado, la API lo dice y no la guarda dos veces. */
  const reintentar = async (duda: EnDuda) => {
    setEnDuda(duda);
    setOcupado('guardando');
    const r = await guardar(duda.deCual, duda.firma);
    setOcupado(null);
    if (r.ok) setUltimo('firmada');
    else if (seReintenta(r.error)) {
      setFallo(r.error);
      setEnDuda({ ...duda, intentos: duda.intentos + 1 });
      return;
    }
    await terminar(r.ok ? null : r.error);
  };
  return {
    ...{ hoja, abierta, fallo, enDuda, ultimo, guardar },
    abriendo: ocupado === 'abriendo',
    guardando: ocupado === 'guardando',
    /** Se vuelve a leer antes: el huésped nunca firma una hoja vieja. */
    abrir: async (trasPermiso = false) => {
      setFallo(null);
      setUltimo(null);
      setOcupado('abriendo');
      const estado = await hoja.releer();
      setOcupado(null);
      if (estado?.porFirmar) setAbierta(estado.porFirmar);
      else if (trasPermiso && estado?.impide === 'falta-permiso') setFallo('falta-permiso');
    },
    volver: (vuelta: AlVolver) => {
      setAbierta(null);
      if (vuelta.como === 'firmada') setUltimo('firmada');
      if (vuelta.como === 'en-duda' && abierta) {
        void reintentar({ deCual: abierta, firma: vuelta.firma, intentos: 0 });
      } else void terminar(vuelta.como === 'rechazada' ? vuelta.error : null);
    },
    guardarAhora: () => (enDuda ? reintentar(enDuda) : undefined),
    descartar: () => {
      setUltimo('descartada');
      void terminar(null);
    },
  };
}
export type PedirFirma = ReturnType<typeof usePedirFirma>;
