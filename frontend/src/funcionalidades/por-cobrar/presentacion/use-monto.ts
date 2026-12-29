import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import { cifrasDeDinero, dineroDe, textoDinero } from '@/compartido/ui/dinero-escrito';

import { type DeudaAqui, textoDebeAqui, textoEnOtras } from './textos-pago';

/** Cuánto pagó o retuvo. Empieza vacío: suele ser menos de lo que debe, y lleno borraría toda la deuda por error. */
export function useMonto(inicial: Dinero | null, aqui: DeudaAqui, falta: string, revisar: boolean) {
  const [cifras, setCifras] = useState(inicial ? cifrasDeDinero(inicial) : '');
  const monto = dineroDe(cifras);
  const hay = monto !== null && !monto.esCero();
  const enOtras = aqui.enOtras.esCero() ? '' : `. ${textoEnOtras(aqui)}`;
  const error = !hay
    ? falta
    : monto.esMayorQue(aqui.saldo)
      ? `${textoDebeAqui(aqui)} Escribe ese valor o menos${enOtras}`
      : undefined;
  const queda = hay && !error ? aqui.saldo.restar(monto) : null;
  return {
    ...{ cifras, setCifras },
    /** null: aún no se puede mandar. */
    monto: error ? null : monto,
    // De más se dice al momento; que falta escribirlo, solo al confirmar.
    error: revisar || hay ? error : undefined,
    ayuda: !queda
      ? [textoDebeAqui(aqui), aqui.enOtras.esCero() ? '' : textoEnOtras(aqui)].join(' ').trim()
      : queda.esCero()
        ? `Quedaría sin deber nada en ${aqui.sede}.`
        : `Quedaría debiendo ${textoDinero(queda)} en ${aqui.sede}.`,
  };
}
