import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { estaDividida, type Subcuenta } from '../dominio/cuentas';
import type { Folio, Movimiento } from '../dominio/folio';
import { nombreCuenta, textoQuePaga } from './textos-cuentas';

/** De qué cuenta es: si solo una puede ser, es ella; si son varias, se pregunta. */
export function useQueCuenta({
  enviada,
  posibles,
  deAntes,
}: {
  /** La del intento que no se sabe si quedó. */
  readonly enviada: number | null;
  /** Las que deben, si es un pago; las que tienen a favor, si es una devolución. */
  readonly posibles: readonly Subcuenta[];
  readonly deAntes: Movimiento | null;
}) {
  const [elegida, setElegida] = useState(() => enviada ?? deAntes?.cuenta ?? null);
  const sigue =
    elegida !== null && (enviada !== null || posibles.some((c) => c.numero === elegida));
  const cuenta = sigue ? elegida : posibles.length === 1 ? (posibles[0]?.numero ?? 1) : null;
  return { cuenta, setElegida };
}

/** De cuál de las cuentas es el pago o la devolución. Sin dividir no se pregunta nada. */
export function QueCuenta({
  folio,
  posibles,
  textos,
  cuenta,
  alElegir,
  error,
}: {
  readonly folio: Folio;
  readonly posibles: readonly Subcuenta[];
  readonly textos: {
    readonly pregunta: string;
    /** «Falta $ 24.000» */
    readonly saldo: (saldo: Dinero) => string;
    /** «Paga la», y el nombre de la única posible. */
    readonly unica: string;
  };
  readonly cuenta: number | null;
  readonly alElegir: (numero: number) => void;
  readonly error: string | undefined;
}) {
  if (!estaDividida(folio)) return null;
  if (posibles.length > 1) {
    return (
      <GrupoOpciones
        titulo={textos.pregunta}
        enLista
        opciones={posibles.map(({ numero, saldo }) => ({
          valor: String(numero),
          texto: `${[nombreCuenta(numero), textoQuePaga(folio, numero)].filter(Boolean).join(' · ')}. ${textos.saldo(saldo)}`,
        }))}
        elegida={cuenta === null ? null : String(cuenta)}
        alElegir={(numero) => {
          alElegir(Number(numero));
        }}
        error={error}
      />
    );
  }
  return cuenta === null ? null : (
    <p>
      {textos.unica} <strong>{nombreCuenta(cuenta)}</strong>.
    </p>
  );
}
