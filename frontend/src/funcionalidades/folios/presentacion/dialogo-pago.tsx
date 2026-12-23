import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { cifrasDeDinero, dineroDe, textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import {
  debe,
  type Folio,
  type Medio,
  MEDIOS,
  type Movimiento,
  type PedidoDePago,
} from '../dominio/folio';
import { TEXTO_MEDIO, textoSaldo } from './textos-folio';
import { DialogoAnotar } from './dialogo-anotar';
import { textoFalloAnotar } from './textos-anotar';
import type { Anotar } from './use-anotar';

const OPCIONES = MEDIOS.map((valor) => ({ valor, texto: TEXTO_MEDIO[valor] }));

const NADA_POR_PAGAR = {
  titulo: 'Ya no falta nada por pagar',
  detalle: 'Lo registró otro equipo. No se anotó nada más.',
};

interface PropiedadesDialogoPago {
  readonly anotar: Anotar<PedidoDePago>;
  readonly folio: Folio;
  readonly reservaId: string;
  readonly deQuien: string;
  /** El que se anuló y se vuelve a anotar bien. */
  readonly deAntes: Movimiento | null;
}

/** Se conserva lo que estaba bien. El valor correcto no se sabe: proponer todo lo que falta sería otro error. */
function loQueEstabaBien(deAntes: Movimiento | null, { saldo }: Folio) {
  if (!deAntes) return { cifras: null, medio: null };
  if (deAntes.anulado?.motivo !== 'medio-equivocado') return { cifras: '', medio: deAntes.medio };
  const { monto } = deAntes;
  return { cifras: cifrasDeDinero(monto.esMayorQue(saldo) ? saldo : monto), medio: null };
}

function usePago({ anotar, folio, reservaId, deAntes }: PropiedadesDialogoPago) {
  const previo = anotar.intento?.pedido;
  const bien = loQueEstabaBien(deAntes, folio);
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  /** null: no se ha tocado, y sigue a lo que falta. */
  const [escritas, setEscritas] = useState(previo ? cifrasDeDinero(previo.monto) : bien.cifras);
  const [medio, setMedio] = useState<Medio | null>(previo?.medio ?? bien.medio);
  const [revisar, setRevisar] = useState(false);
  const [alAbrir] = useState(folio.saldo);
  const { saldo } = folio;
  const cifras = escritas ?? (debe(folio) ? cifrasDeDinero(saldo) : '');
  const monto = dineroDe(cifras);
  const errorMonto =
    !monto || monto.esCero()
      ? 'Escribe cuánto paga'
      : monto.esMayorQue(saldo)
        ? `${textoSaldo(folio)} Escribe ese valor o menos`
        : undefined;
  const queda = escritas !== null && monto && !errorMonto ? saldo.restar(monto) : null;
  const confirmar = (): boolean => {
    if (monto && !errorMonto && medio) {
      anotar.enviar({ movimientoId, reservaId, medio, monto, saldoVisto: saldo });
      return true;
    }
    setRevisar(true);
    return false;
  };
  return {
    ...{ cifras, setEscritas, medio, setMedio, confirmar },
    /** Lo que se va a registrar; null si aún no se puede. */
    monto: errorMonto ? null : monto,
    // De más se dice al momento; que falta escribirlo, solo al confirmar.
    errorMonto: revisar || (monto && !monto.esCero()) ? errorMonto : undefined,
    errorMedio: revisar && !medio ? 'Elige cómo paga' : undefined,
    ayuda: queda && !queda.esCero() ? `Quedan por pagar ${textoDinero(queda)}.` : textoSaldo(folio),
    /** Otro equipo anotó algo con el diálogo abierto. */
    cambio:
      !anotar.intento && !saldo.esIgualA(alAbrir) ? textoFalloAnotar('saldo-cambio', folio) : null,
  };
}

/** Un pago ya recibido. Viene lleno con lo que falta: lo normal son tres toques (#86). */
export function DialogoPago(propiedades: PropiedadesDialogoPago) {
  const { anotar, folio, deQuien } = propiedades;
  const pago = usePago(propiedades);
  return (
    <DialogoAnotar
      que="pago"
      titulo="Registrar pago"
      deQuien={deQuien}
      pie="Aquí solo se anota. Confirma que ya recibiste el dinero."
      boton={pago.monto ? `Registrar ${textoDinero(pago.monto)}` : 'Registrar pago'}
      enviando="Registrando…"
      anotar={anotar}
      folio={folio}
      yaNo={debe(folio) ? null : NADA_POR_PAGAR}
      alEnviar={pago.confirmar}
    >
      {pago.cambio ? (
        <Aviso tono="advertencia" titulo={pago.cambio.titulo}>
          <p>{pago.cambio.detalle}</p>
        </Aviso>
      ) : null}
      <CampoDinero
        etiqueta="¿Cuánto paga?"
        ayudaViva
        ayuda={pago.ayuda}
        cifras={pago.cifras}
        alCambiar={pago.setEscritas}
        error={pago.errorMonto}
      />
      <GrupoOpciones
        titulo="¿Cómo paga?"
        enDos
        opciones={OPCIONES}
        elegida={pago.medio}
        alElegir={pago.setMedio}
        error={pago.errorMedio}
      />
    </DialogoAnotar>
  );
}
