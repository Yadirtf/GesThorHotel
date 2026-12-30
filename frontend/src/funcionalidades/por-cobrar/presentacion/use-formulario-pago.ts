import { useState } from 'react';

import { type Medio, MEDIOS, TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { type Retencion, RETENCIONES, TEXTO_RETENCION } from '@/compartido/dominio/retenciones';
import type { Anotar } from '@/compartido/ui/use-anotar';
import { useSaldoVisto } from '@/compartido/ui/use-saldo-visto';

import type { LoPagado } from '../dominio/estado-de-cuenta';
import type { Clase, ErrorAnotar, PedidoDePago } from '../dominio/pago-de-empresa';
import type { DeudaAqui } from './textos-pago';
import { useMonto } from './use-monto';

export const TEXTOS = {
  pago: {
    titulo: 'Registrar pago',
    pie: 'Entra a tu caja de este turno. Antes de registrarlo, revisa que el dinero sí llegó.',
    cuanto: '¿Cuánto pagó?',
    falta: 'Escribe cuánto pagó',
    como: '¿Cómo pagó?',
    faltaComo: 'Elige cómo pagó',
  },
  retencion: {
    titulo: 'Registrar retención',
    pie: 'No entra a ninguna caja. Guarda el certificado que te da la empresa. Si retuvo varios impuestos, registra cada uno.',
    cuanto: '¿Cuánto retuvo?',
    falta: 'Escribe cuánto retuvo',
    como: '¿Qué impuesto retuvo?',
    faltaComo: 'Elige qué impuesto retuvo',
  },
} as const;

export const OPCIONES = {
  pago: MEDIOS.map((valor) => ({ valor, texto: TEXTO_MEDIO[valor] })),
  retencion: RETENCIONES.map((valor) => ({ valor, texto: TEXTO_RETENCION[valor] })),
} satisfies Record<Clase, readonly { valor: Medio | Retencion; texto: string }[]>;

/** El medio o el impuesto que ya se sabía: del intento que se retoma o de lo que se anuló. */
const comoFue = (de: PedidoDePago['por'] | LoPagado | null): Medio | Retencion | null =>
  de ? (de.clase === 'pago' ? de.medio : de.retencion) : null;
/** Lo que se vuelve a registrar bien trae lo que no estaba mal. */
function loQueEstabaBien(deAntes: LoPagado | null) {
  const motivo = deAntes?.deshecho?.motivo;
  return {
    monto: !deAntes || motivo === 'valor-equivocado' ? null : deAntes.monto,
    como:
      motivo === 'medio-equivocado' || motivo === 'impuesto-equivocado' ? null : comoFue(deAntes),
  };
}

export interface LoQueSeRegistra {
  readonly clase: Clase;
  readonly anotar: Anotar<PedidoDePago, ErrorAnotar>;
  readonly aqui: DeudaAqui;
  readonly companiaId: string;
  readonly deAntes: LoPagado | null;
}

/** Lo que se escribe de un pago o una retención, y mandarlo si está completo. */
export function useFormularioPago({ clase, anotar, aqui, companiaId, deAntes }: LoQueSeRegistra) {
  const previo = anotar.intento?.pedido;
  const bien = loQueEstabaBien(deAntes);
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  const [como, setComo] = useState(previo ? comoFue(previo.por) : bien.como);
  const [revisar, setRevisar] = useState(false);
  const error = anotar.intento?.error;
  const visto = useSaldoVisto(aqui.saldo, {
    alRetomar: previo?.saldoVisto,
    yaSeDice: anotar.enviando || error === 'deuda-cambio' || error === 'pago-mayor',
  });
  const valor = useMonto(previo?.monto ?? bien.monto, aqui, TEXTOS[clase].falta, revisar);
  const medio = MEDIOS.find((m) => m === como);
  const retencion = RETENCIONES.find((r) => r === como);
  const por: PedidoDePago['por'] | null =
    clase === 'pago' ? (medio ? { clase, medio } : null) : retencion ? { clase, retencion } : null;
  return {
    ...{ por, como, setComo, valor, visto, revisar },
    alEnviar: (): boolean => {
      if (!visto.reconocer()) return false;
      setRevisar(true);
      if (!valor.monto || !por) return false;
      anotar.enviar({
        ...{ movimientoId, companiaId, por },
        ...{ monto: valor.monto, saldoVisto: aqui.saldo },
      });
      return true;
    },
  };
}
