import { useEffect, useState } from 'react';

import type { Medio } from '@/compartido/dominio/medios-pago';

import type {
  Diferencia,
  DiferenciaExplicada,
  ErrorCaja,
  Motivo,
  TurnoCaja,
} from '../dominio/caja';
import { SIN_BILLETES, sumaDe, type BilletesContados } from '../dominio/billetes';
import { type ConteoEscrito, conteoDe, hayAlgo, SIN_CONTAR } from '../dominio/conteo';
import { conservar, explicar, type MotivosElegidos, sonIguales } from '../dominio/diferencias';
import { useServicioCaja } from './contexto-caja';
import { useRefrescarCaja } from './use-caja';

interface Descuadre {
  readonly diferencias: readonly Diferencia[];
  /** Entró o se anuló un pago mientras se explicaba: ya no es la misma. */
  readonly cambio: boolean;
}

/** Lo que se cuenta, medio por medio. */
function useConteo() {
  const [escrito, setEscrito] = useState<ConteoEscrito>(SIN_CONTAR);
  const [enContra, setEnContra] = useState<ReadonlySet<Medio>>(new Set());
  const [billetes, setBilletes] = useState(SIN_BILLETES);
  return {
    ...{ escrito, enContra, billetes },
    /** Llena el efectivo, salvo que se haya escrito a mano: eso no se cambia sin pedirlo. */
    contarBilletes: (nuevos: BilletesContados) => {
      setBilletes(nuevos);
      setEscrito((previo) =>
        previo.efectivo === '' || previo.efectivo === sumaDe(billetes)
          ? { ...previo, efectivo: sumaDe(nuevos) }
          : previo,
      );
    },
    contado: conteoDe(escrito, enContra),
    contar: (medio: Medio, cifras: string) => {
      setEscrito((previo) => ({ ...previo, [medio]: cifras }));
    },
    ponerEnContra: (medio: Medio, contra: boolean) => {
      setEnContra(
        (previos) =>
          new Set(contra ? [...previos, medio] : [...previos].filter((m) => m !== medio)),
      );
    },
  };
}

/** Lo que no cuadró y por qué. */
function useExplicacion() {
  const [descuadre, setDescuadre] = useState<Descuadre | null>(null);
  const [motivos, setMotivos] = useState<MotivosElegidos>({});
  return {
    ...{ descuadre, motivos, setDescuadre },
    explicadas: descuadre && explicar(descuadre.diferencias, motivos),
    elegirMotivo: (medio: Medio, motivo: Motivo) => {
      setMotivos((previos) => ({ ...previos, [medio]: motivo }));
    },
    /** `yaExplicaba`: se mandó con motivos y volvió a no cuadrar. */
    noCuadro: (diferencias: readonly Diferencia[], yaExplicaba: boolean) => {
      const antes = descuadre?.diferencias ?? [];
      setMotivos(conservar(motivos, antes, diferencias));
      setDescuadre({ diferencias, cambio: yaExplicaba && !sonIguales(antes, diferencias) });
    },
  };
}

function usePendiente(pendiente: boolean, avisar: (pendiente: boolean) => void) {
  useEffect(() => {
    avisar(pendiente);
  }, [pendiente, avisar]);
}

/** Contar y cerrar. Primero se manda lo contado sin saber cuánto debería haber; si no cuadra, se explica. */
export function useCerrarCaja(
  turnoId: string,
  /** La cerró otra persona: lo contado ya no se pierde al salir. */
  yaCerrada: boolean,
  alPendiente: (pendiente: boolean) => void,
) {
  const servicio = useServicioCaja();
  const refrescar = useRefrescarCaja();
  const conteo = useConteo();
  const { contado } = conteo;
  const { setDescuadre, noCuadro, explicadas, ...explicacion } = useExplicacion();
  const [revisar, setRevisar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<ErrorCaja | null>(null);
  const [cerrado, setCerrado] = useState<TurnoCaja | null>(null);

  usePendiente(!yaCerrada && !cerrado && hayAlgo(conteo.escrito), alPendiente);

  const mandar = async (conMotivos: readonly DiferenciaExplicada[]) => {
    if (!contado) return;
    setEnviando(true);
    setFallo(null);
    const r = await servicio.cerrar({ turnoId, contado, diferencias: conMotivos });
    setEnviando(false);
    if (!r.ok) {
      setFallo(r.error);
      // La cerró otra persona, o ya no la puede ver: la pantalla lo dice al volver a leerla.
      if (r.error === 'ya-cerrada') void refrescar();
      return;
    }
    if (r.valor.cerrada) {
      setCerrado(r.valor.turno);
      void refrescar();
      return;
    }
    noCuadro(r.valor.diferencias, conMotivos.length > 0);
    setRevisar(false);
  };

  return {
    ...conteo,
    ...explicacion,
    ...{ revisar, enviando, fallo, cerrado },
    volverAContar: () => {
      setDescuadre(null);
      setRevisar(false);
      setFallo(null);
    },
    /** false: falta algo por llenar, y no mandó nada. */
    comparar: (): boolean => {
      setRevisar(true);
      if (!contado) return false;
      void mandar([]);
      return true;
    },
    cerrarConDiferencia: (): boolean => {
      setRevisar(true);
      if (!explicadas) return false;
      void mandar(explicadas);
      return true;
    },
  };
}
export type CerrarCaja = ReturnType<typeof useCerrarCaja>;
