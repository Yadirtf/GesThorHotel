import { useState } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { estaDividida, type Subcuenta } from '../dominio/cuentas';
import { type Folio, lasQueDeben, type Movimiento, type PedidoDePago } from '../dominio/folio';
import { nombreCuenta, textoQuePaga } from './textos-cuentas';
import type { Anotar } from './use-anotar';

/** Quién paga: si solo una debe, es ella; si son varias, se pregunta. */
export function useQuienPaga({
  anotar,
  folio,
  deAntes,
}: {
  readonly anotar: Anotar<PedidoDePago>;
  readonly folio: Folio;
  readonly deAntes: Movimiento | null;
}) {
  const deben = lasQueDeben(folio);
  const [elegida, setElegida] = useState(
    () => anotar.intento?.pedido.cuenta ?? deAntes?.cuenta ?? null,
  );
  const sigue = elegida !== null && (anotar.intento || deben.some((c) => c.numero === elegida));
  const cuenta = sigue ? elegida : deben.length === 1 ? (deben[0]?.numero ?? 1) : null;
  return { cuenta, setElegida, deben };
}

/** De cuál de las cuentas es el pago. Sin dividir no se pregunta nada. */
export function QuienPaga({
  folio,
  deben,
  cuenta,
  alElegir,
  error,
}: {
  readonly folio: Folio;
  readonly deben: readonly Subcuenta[];
  readonly cuenta: number | null;
  readonly alElegir: (numero: number) => void;
  readonly error: string | undefined;
}) {
  if (!estaDividida(folio)) return null;
  if (deben.length > 1) {
    return (
      <GrupoOpciones
        titulo="¿Quién paga?"
        enLista
        opciones={deben.map(({ numero, saldo }) => ({
          valor: String(numero),
          texto: `${[nombreCuenta(numero), textoQuePaga(folio, numero)].filter(Boolean).join(' · ')}. Falta ${textoDinero(saldo)}`,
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
      Paga la <strong>{nombreCuenta(cuenta)}</strong>.
    </p>
  );
}
