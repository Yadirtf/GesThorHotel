import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import { type Medio, MEDIOS, TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { AvisoSaldoCambio } from '@/compartido/ui/aviso-saldo-cambio';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { cifrasDeDinero, dineroDe, textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { useSaldoVisto } from '@/compartido/ui/use-saldo-visto';

import { soloDe } from '../dominio/cuentas';
import {
  conSaldoAFavor,
  type Folio,
  type Movimiento,
  type PedidoDeDevolucion,
} from '../dominio/folio';
import { DialogoAnotar } from './dialogo-anotar';
import { loQueEstabaBien } from './lo-que-estaba-bien';
import { QueCuenta, useQueCuenta } from './que-cuenta';
import { textoFalloAnotar } from './textos-anotar';
import type { Anotar } from './use-anotar';

const OPCIONES = MEDIOS.map((valor) => ({ valor, texto: TEXTO_MEDIO[valor] }));
const NADA_POR_DEVOLVER = {
  titulo: 'Ya no hay nada por devolver',
  detalle:
    'La cuenta cambió mientras la tenías abierta. Mira en Pagos si otra persona ya registró la devolución.',
};
const A_QUIEN = {
  pregunta: '¿A qué cuenta se le devolvió?',
  saldo: (saldo: Dinero) => `Tiene ${textoDinero(saldo.negar())} a favor`,
  unica: 'Se le devuelve a la',
};

interface PropiedadesDialogoDevolucion {
  readonly anotar: Anotar<PedidoDeDevolucion>;
  readonly folio: Folio;
  readonly reservaId: string;
  readonly deQuien: string;
  /** La que se anuló y se vuelve a anotar bien. */
  readonly deAntes: Movimiento | null;
}

function useDevolucion(
  { anotar, folio, reservaId, deAntes }: PropiedadesDialogoDevolucion,
  cuenta: number | null,
) {
  const previo = anotar.intento?.pedido;
  const { saldo } = folio;
  const aFavor = cuenta === null || !saldo.esNegativo() ? null : saldo.negar();
  const bien = loQueEstabaBien(deAntes, saldo.negar());
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  /** null: no se ha tocado, y sigue a lo que hay a favor. */
  const [escritas, setEscritas] = useState(previo ? cifrasDeDinero(previo.monto) : bien.cifras);
  const [medio, setMedio] = useState<Medio | null>(previo?.medio ?? bien.medio);
  const [revisar, setRevisar] = useState(false);
  const error = anotar.intento?.error;
  const visto = useSaldoVisto(saldo, {
    ...{ de: cuenta, alRetomar: previo?.aFavorVisto.negar() },
    yaSeDice: anotar.enviando || error === 'a-favor-cambio' || error === 'devolucion-mayor',
  });
  const cifras = escritas ?? (aFavor ? cifrasDeDinero(aFavor) : '');
  const monto = dineroDe(cifras);
  const tiene = aFavor ? `Tiene ${textoDinero(aFavor)} a favor.` : 'Primero elige a qué cuenta.';
  const errorMonto =
    !monto || monto.esCero()
      ? 'Escribe cuánto se le devolvió'
      : aFavor && monto.esMayorQue(aFavor)
        ? `Es más de lo que tiene a favor. Escribe ${textoDinero(aFavor)} o menos`
        : undefined;
  const queda = aFavor && escritas !== null && monto && !errorMonto ? aFavor.restar(monto) : null;
  return {
    ...{ cifras, setEscritas, medio, setMedio },
    /** Lo que se va a registrar; null si aún no se puede. */
    monto: errorMonto || !aFavor ? null : monto,
    // De más se dice al momento; que falta escribirlo, solo al confirmar.
    errorMonto: revisar || (monto && !monto.esCero()) ? errorMonto : undefined,
    errorCuenta: revisar && cuenta === null ? 'Elige a qué cuenta se le devolvió' : undefined,
    errorMedio: revisar && !medio ? 'Elige cómo se le devolvió' : undefined,
    ayuda: queda && !queda.esCero() ? `Quedarán ${textoDinero(queda)} a favor.` : tiene,
    visto,
    confirmar: (): boolean => {
      if (!visto.reconocer()) return false;
      if (cuenta !== null && aFavor && monto && !errorMonto && medio) {
        anotar.enviar({ movimientoId, reservaId, medio, monto, cuenta, aFavorVisto: aFavor });
        return true;
      }
      setRevisar(true);
      return false;
    },
  };
}

/** Dinero que ya se le entregó al huésped (#236). Viene lleno con todo lo que tiene a favor. */
export function DialogoDevolucion(propiedades: PropiedadesDialogoDevolucion) {
  const { anotar, deQuien, deAntes } = propiedades;
  const posibles = conSaldoAFavor(propiedades.folio);
  const enviada = anotar.intento?.pedido.cuenta ?? null;
  const { cuenta, setElegida } = useQueCuenta({ enviada, posibles, deAntes });
  // Desde que se sabe a quién, todo habla solo de lo suyo.
  const folio = cuenta === null ? propiedades.folio : soloDe(propiedades.folio, cuenta);
  const devolucion = useDevolucion({ ...propiedades, folio }, cuenta);
  return (
    <DialogoAnotar
      que="devolucion"
      titulo="Registrar devolución"
      deQuien={deQuien}
      pie="Aquí solo se anota: la app no envía dinero. Regístrala cuando ya lo hayas entregado o enviado."
      boton={
        devolucion.monto ? `Registrar ${textoDinero(devolucion.monto)}` : 'Registrar devolución'
      }
      enviando="Registrando…"
      anotar={anotar}
      folio={folio}
      // La cuenta ya elegida pudo quedar en cero aunque otra siga a favor.
      yaNo={conSaldoAFavor(folio).length > 0 ? null : NADA_POR_DEVOLVER}
      listo={devolucion.monto !== null && devolucion.medio !== null && !devolucion.visto.cambio}
      alEnviar={devolucion.confirmar}
    >
      <AvisoSaldoCambio saldo={devolucion.visto} {...textoFalloAnotar('a-favor-cambio', folio)} />
      <QueCuenta
        {...{ cuenta, posibles, textos: A_QUIEN }}
        folio={propiedades.folio}
        alElegir={setElegida}
        error={devolucion.errorCuenta}
      />
      <CampoDinero
        etiqueta="¿Cuánto se le devolvió?"
        ayudaViva
        ayuda={devolucion.ayuda}
        cifras={devolucion.cifras}
        alCambiar={devolucion.setEscritas}
        error={devolucion.errorMonto}
      />
      <GrupoOpciones
        titulo="¿Cómo se le devolvió?"
        enDos
        opciones={OPCIONES}
        elegida={devolucion.medio}
        alElegir={devolucion.setMedio}
        error={devolucion.errorMedio}
      />
    </DialogoAnotar>
  );
}
