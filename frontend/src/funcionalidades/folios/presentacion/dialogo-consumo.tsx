import { leerTextoVisible } from '@gesthor/dominio';
import { useState } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { cifrasDeDinero, dineroDe, textoDinero } from '@/compartido/ui/dinero-escrito';

import { estaDividida } from '../dominio/cuentas';
import type { Folio, PedidoDeConsumo } from '../dominio/folio';
import { DialogoAnotar } from './dialogo-anotar';
import type { Anotar } from './use-anotar';

const MAXIMO_PESOS = 100_000_000n;

interface PropiedadesDialogoConsumo {
  readonly anotar: Anotar<PedidoDeConsumo>;
  readonly folio: Folio;
  readonly reservaId: string;
  readonly deQuien: string;
  /** Lo que se vuelve a anotar después de anularlo por el valor. */
  readonly concepto?: string;
}

function useConsumo({ anotar, reservaId, concepto: deAntes = '' }: PropiedadesDialogoConsumo) {
  const previo = anotar.intento?.pedido;
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  const [concepto, setConcepto] = useState(previo?.concepto ?? deAntes);
  const [cifras, setCifras] = useState(previo ? cifrasDeDinero(previo.monto) : '');
  const [revisar, setRevisar] = useState(false);
  const leido = leerTextoVisible(concepto.normalize('NFC'), { minimo: 2, maximo: 80 });
  const monto = dineroDe(cifras);
  const errorMonto =
    !monto || monto.esCero()
      ? 'Escribe el valor, mayor que cero'
      : monto.centavos > MAXIMO_PESOS * 100n
        ? 'Es demasiado: revisa si sobra un cero'
        : undefined;
  const confirmar = (): boolean => {
    if (leido && monto && !errorMonto) {
      anotar.enviar({ movimientoId, reservaId, concepto: leido, monto });
      return true;
    }
    setRevisar(true);
    return false;
  };
  return {
    ...{ concepto, setConcepto, cifras, setCifras, monto, confirmar },
    errorConcepto: revisar && !leido ? 'Escribe qué consumió' : undefined,
    errorMonto: revisar ? errorMonto : undefined,
  };
}

/** Algo que el huésped consumió: qué y cuánto vale, nada más (#86). */
export function DialogoConsumo(propiedades: PropiedadesDialogoConsumo) {
  const { anotar, folio, deQuien } = propiedades;
  const consumo = useConsumo(propiedades);
  const { monto } = consumo;
  return (
    <DialogoAnotar
      que="consumo"
      titulo="Agregar consumo"
      deQuien={deQuien}
      pie={`Revisa el valor: si queda mal, hay que anularlo.${
        estaDividida(folio) ? ' Lo pagará la Cuenta 1; después puedes cambiarlo.' : ''
      }`}
      boton={monto && !monto.esCero() ? `Agregar ${textoDinero(monto)}` : 'Agregar'}
      enviando="Agregando…"
      anotar={anotar}
      folio={folio}
      alEnviar={consumo.confirmar}
    >
      <Campo
        etiqueta="¿Qué consumió?"
        data-foco-inicial
        ayuda="Por ejemplo: 2 gaseosas"
        autoComplete="off"
        maxLength={80}
        value={consumo.concepto}
        error={consumo.errorConcepto}
        onChange={(e) => {
          consumo.setConcepto(e.target.value);
        }}
      />
      <CampoDinero
        etiqueta="Valor total"
        ayuda="Con impuestos incluidos."
        cifras={consumo.cifras}
        alCambiar={consumo.setCifras}
        error={consumo.errorMonto}
      />
    </DialogoAnotar>
  );
}
