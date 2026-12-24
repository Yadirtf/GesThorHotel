import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { MOTIVOS_DE_DESHACER, type MotivoDeDeshacer, quedoEnDuda } from '../../dominio/llegada';
import type { Reserva } from '../../dominio/reserva';
import { FalloLlegada } from './fallo-llegada';
import { TEXTO_MOTIVO } from './textos-llegada';
import type { CheckIn } from './use-llegada';

function textoDelBoton(enviando: boolean, fallo: CheckIn['fallo']): string {
  if (enviando) return 'Deshaciendo…';
  return fallo && quedoEnDuda(fallo.error) ? 'Reintentar' : 'Deshacer check-in';
}

/** Se hizo en la reserva o con la persona equivocada, o al final no se quedó. */
export function DialogoDeshacer({
  checkIn: { deshacer, enviando, fallo },
  reserva,
  llegadaId,
  numero,
  alCerrar,
}: {
  readonly checkIn: CheckIn;
  readonly reserva: Reserva;
  readonly llegadaId: string;
  readonly numero: string;
  readonly alCerrar: () => void;
}) {
  const [motivo, setMotivo] = useState<MotivoDeDeshacer | null>(null);
  const [revisar, setRevisar] = useState(false);
  const confirmar = () => {
    setRevisar(true);
    if (!motivo) return;
    void deshacer(llegadaId, motivo).then((quedo) => {
      if (quedo) alCerrar();
    });
  };
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      bloqueado={enviando}
      titulo="¿Deshacer el check-in?"
      descripcion={`Reserva ${reserva.numero} · ${reserva.huesped ?? 'Sin datos del huésped'} · Habitación ${numero}.`}
      acciones={
        <>
          <Boton variante="secundario" disabled={enviando} onClick={alCerrar}>
            Volver
          </Boton>
          <Boton variante="peligro" cargando={enviando} onClick={confirmar}>
            {textoDelBoton(enviando, fallo)}
          </Boton>
        </>
      }
    >
      <GrupoOpciones
        titulo="¿Por qué?"
        enLista
        opciones={MOTIVOS_DE_DESHACER.map((valor) => ({ valor, texto: TEXTO_MOTIVO[valor] }))}
        elegida={motivo}
        alElegir={setMotivo}
        error={revisar && !motivo ? 'Elige por qué lo deshaces' : undefined}
      />
      {fallo ? (
        <ZonaEnfocada key={fallo.error}>
          <FalloLlegada {...fallo} />
        </ZonaEnfocada>
      ) : null}
      <p className="text-texto-suave">
        La reserva vuelve a quedar por llegar. Lo que esté en su cuenta no cambia.
        {motivo === 'no-se-quedo' ? ' La habitación queda por limpiar.' : ''}
      </p>
    </Dialogo>
  );
}
