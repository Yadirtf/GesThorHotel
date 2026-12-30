import { type Fecha, sumarDias } from '@gesthor/dominio';
import { useState } from 'react';

import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { hoyEnElHotel } from '@/funcionalidades/reservas';

import { conFacturaAfuera } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import { MOTIVOS_DE_REABRIR, type MotivoDeReabrir, type PedidoDeReabrir } from '../dominio/salida';
import { DialogoAnotar } from './dialogo-anotar';
import { SI_YA_SE_FACTURO, TEXTO_MOTIVO_REABRIR } from './textos-salida';
import type { Anotar } from './use-anotar';

const OPCIONES = MOTIVOS_DE_REABRIR.map((valor) => ({
  valor,
  texto: TEXTO_MOTIVO_REABRIR[valor],
}));

/** El check-out se hizo por error: el huésped vuelve a quedar alojado (#102). */
export function DialogoReabrir({
  salidaId,
  reserva: { reservaId, salida },
  ...de
}: {
  readonly salidaId: string;
  readonly anotar: Anotar<PedidoDeReabrir>;
  readonly folio: Folio;
  readonly reserva: { readonly reservaId: string; readonly salida: Fecha };
  readonly deQuien: string;
}) {
  const { anotar } = de;
  const [motivo, setMotivo] = useState<MotivoDeReabrir | null>(
    anotar.intento?.pedido.motivo ?? null,
  );
  // Los consumos se anotan hasta el día siguiente a su salida.
  const seAgregan = hoyEnElHotel() <= sumarDias(salida, 1);
  const [revisar, setRevisar] = useState(false);
  return (
    <DialogoAnotar
      {...de}
      que="reabrir"
      titulo={'¿Deshacer el check\u2011out?'}
      pie="El huésped vuelve a quedar alojado y la habitación, por limpiar."
      boton="Deshacer check-out"
      enviando="Deshaciendo…"
      peligro
      alEnviar={() => {
        if (motivo) anotar.enviar({ movimientoId: salidaId, reservaId, motivo });
        else setRevisar(true);
        return motivo !== null;
      }}
    >
      {conFacturaAfuera(de.folio).length > 0 ? <p>{SI_YA_SE_FACTURO}</p> : null}
      <GrupoOpciones
        titulo="¿Por qué?"
        enLista
        opciones={OPCIONES.filter(({ valor }) => seAgregan || valor !== 'falta-un-consumo')}
        elegida={motivo}
        alElegir={setMotivo}
        error={revisar && !motivo ? 'Elige por qué lo deshaces' : undefined}
      />
    </DialogoAnotar>
  );
}
