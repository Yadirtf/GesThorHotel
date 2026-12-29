import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import { type Medio, MEDIOS, TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { AvisoSaldoCambio } from '@/compartido/ui/aviso-saldo-cambio';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { cifrasDeDinero, dineroDe, textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { useSaldoVisto } from '@/compartido/ui/use-saldo-visto';

import { estaDividida, soloDe } from '../dominio/cuentas';
import {
  debe,
  type Folio,
  lasQueDeben,
  type Movimiento,
  type PedidoDePago,
} from '../dominio/folio';
import { loQueEstabaBien } from './lo-que-estaba-bien';
import { QueCuenta, useQueCuenta } from './que-cuenta';
import { textoSaldo } from './textos-folio';
import { DialogoAnotar } from './dialogo-anotar';
import { textoFalloAnotar } from './textos-anotar';
import type { Anotar } from './use-anotar';

const OPCIONES = MEDIOS.map((valor) => ({ valor, texto: TEXTO_MEDIO[valor] }));

const NADA_POR_PAGAR = {
  titulo: 'Ya no falta nada por pagar',
  detalle: 'Lo registró otro equipo. No se anotó nada más.',
};

const DE_QUIEN = {
  pregunta: '¿Quién paga?',
  saldo: (saldo: Dinero) => `Falta ${textoDinero(saldo)}`,
  unica: 'Paga la',
};

const TEXTOS = {
  pago: {
    titulo: 'Registrar pago',
    pie: 'Aquí solo se anota. Confirma que ya recibiste el dinero.',
    cuanto: '¿Cuánto paga?',
    falta: 'Escribe cuánto paga',
    como: '¿Cómo paga?',
    faltaMedio: 'Elige cómo paga',
  },
  anticipo: {
    titulo: 'Registrar anticipo',
    pie: 'Aquí solo se anota. Revisa en Nequi o en el banco que el dinero sí llegó; no te fíes solo del comprobante.',
    cuanto: '¿De cuánto es el anticipo?',
    falta: 'Escribe de cuánto es',
    como: '¿Cómo lo pagó?',
    faltaMedio: 'Elige cómo lo pagó',
  },
} as const;

interface PropiedadesDialogoPago {
  /** Antes de llegar: el valor lo acuerdan, no es todo lo que falta. */
  readonly anticipo: boolean;
  readonly anotar: Anotar<PedidoDePago>;
  readonly folio: Folio;
  readonly reservaId: string;
  readonly deQuien: string;
  /** El que se anuló y se vuelve a anotar bien. */
  readonly deAntes: Movimiento | null;
}

function usePago(
  { anotar, folio, reservaId, deAntes, anticipo }: PropiedadesDialogoPago,
  cuenta: number | null,
) {
  const textos = TEXTOS[anticipo ? 'anticipo' : 'pago'];
  const previo = anotar.intento?.pedido;
  const bien = loQueEstabaBien(deAntes, folio.saldo);
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  /** null: no se ha tocado, y sigue a lo que falta. */
  const [escritas, setEscritas] = useState(previo ? cifrasDeDinero(previo.monto) : bien.cifras);
  const [medio, setMedio] = useState<Medio | null>(previo?.medio ?? bien.medio);
  const [revisar, setRevisar] = useState(false);
  const { saldo } = folio;
  const error = anotar.intento?.error;
  const visto = useSaldoVisto(saldo, {
    ...{ de: cuenta, alRetomar: previo?.saldoVisto },
    yaSeDice: anotar.enviando || error === 'saldo-cambio' || error === 'pago-mayor',
  });
  const cifras =
    escritas ?? (cuenta !== null && debe(folio) && !anticipo ? cifrasDeDinero(saldo) : '');
  const monto = dineroDe(cifras);
  // Sin saber quién paga no hay con qué comparar el valor.
  const errorMonto =
    !monto || monto.esCero()
      ? textos.falta
      : cuenta !== null && monto.esMayorQue(saldo)
        ? `${textoSaldo(folio)} Escribe ese valor o menos`
        : undefined;
  const queda =
    cuenta !== null && escritas !== null && monto && !errorMonto ? saldo.restar(monto) : null;
  const confirmar = (): boolean => {
    if (!visto.reconocer()) return false;
    if (cuenta !== null && monto && !errorMonto && medio) {
      anotar.enviar({ movimientoId, reservaId, medio, monto, cuenta, saldoVisto: saldo });
      return true;
    }
    setRevisar(true);
    return false;
  };
  return {
    textos,
    ...{ cifras, setEscritas, medio, setMedio, confirmar },
    /** Lo que se va a registrar; null si aún no se puede. */
    monto: errorMonto || cuenta === null ? null : monto,
    // De más se dice al momento; que falta escribirlo, solo al confirmar.
    errorMonto: revisar || (monto && !monto.esCero()) ? errorMonto : undefined,
    errorCuenta: revisar && cuenta === null ? 'Elige quién paga' : undefined,
    errorMedio: revisar && !medio ? textos.faltaMedio : undefined,
    ayuda:
      cuenta === null
        ? 'Primero elige quién paga.'
        : queda && !queda.esCero()
          ? `Quedan por pagar ${textoDinero(queda)}.`
          : textoSaldo(folio),
    visto,
  };
}

/** Un pago ya recibido. Viene lleno con lo que falta: lo normal son tres toques (#86). */
export function DialogoPago(propiedades: PropiedadesDialogoPago) {
  const { anotar, deQuien } = propiedades;
  const deben = lasQueDeben(propiedades.folio);
  const { cuenta, setElegida } = useQueCuenta({
    ...{ posibles: deben, deAntes: propiedades.deAntes },
    enviada: anotar.intento?.pedido.cuenta ?? null,
  });
  // Desde que se sabe quién paga, todo habla solo de lo suyo.
  const folio =
    cuenta !== null && estaDividida(propiedades.folio)
      ? soloDe(propiedades.folio, cuenta)
      : propiedades.folio;
  const pago = usePago({ ...propiedades, folio }, cuenta);
  return (
    <DialogoAnotar
      que="pago"
      titulo={pago.textos.titulo}
      deQuien={deQuien}
      pie={pago.textos.pie}
      boton={pago.monto ? `Registrar ${textoDinero(pago.monto)}` : pago.textos.titulo}
      enviando="Registrando…"
      anotar={anotar}
      folio={folio}
      yaNo={debe(folio) || deben.length > 1 ? null : NADA_POR_PAGAR}
      listo={pago.monto !== null && pago.medio !== null && !pago.visto.cambio}
      alEnviar={pago.confirmar}
    >
      <AvisoSaldoCambio saldo={pago.visto} {...textoFalloAnotar('saldo-cambio', folio)} />
      <QueCuenta
        {...{ cuenta, textos: DE_QUIEN }}
        posibles={deben}
        folio={propiedades.folio}
        alElegir={setElegida}
        error={pago.errorCuenta}
      />
      <CampoDinero
        etiqueta={pago.textos.cuanto}
        ayudaViva
        ayuda={pago.ayuda}
        cifras={pago.cifras}
        alCambiar={pago.setEscritas}
        error={pago.errorMonto}
      />
      <GrupoOpciones
        titulo={pago.textos.como}
        enDos
        opciones={OPCIONES}
        elegida={pago.medio}
        alElegir={pago.setMedio}
        error={pago.errorMedio}
      />
    </DialogoAnotar>
  );
}
