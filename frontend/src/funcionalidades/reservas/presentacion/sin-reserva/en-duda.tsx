import { diasEntre } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoNoches, textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type DudaSinReserva, type EnvioSinReserva, yaQuedo } from '../../dominio/sin-reserva';
import { porQueSigueEnDuda } from './textos-recibir';
import type { Recibir } from './use-recibir';

const resumen = ({ numero, huesped, pedido }: EnvioSinReserva): string =>
  [
    `Habitación ${numero}`,
    huesped ?? 'sin datos del huésped',
    textoNoches(diasEntre(pedido.entrada, pedido.salida)),
    textoPersonas(pedido.personas),
    textoDinero(pedido.totalVisto),
  ].join(' · ');

/** Reemplaza el formulario: cambiar algo ahora podría chocar con lo que quizá ya quedó. */
export function EnDuda({
  duda,
  recibir: { envio, vaciar },
  enlaceLlegadas,
}: {
  readonly duda: DudaSinReserva;
  readonly recibir: Recibir;
  readonly enlaceLlegadas: ReactNode;
}) {
  if (yaQuedo(duda)) {
    return (
      <ZonaEnfocada key="quedo">
        <Aviso tono="advertencia" titulo="Este check-in sí quedó, y alguien lo cambió">
          <p>Mira en Llegadas cómo está antes de entregar la llave.</p>
          <p className="mt-2 font-medium">{resumen(duda.envio)}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {enlaceLlegadas}
            <Boton variante="fantasma" onClick={vaciar}>
              Recibir a otro huésped
            </Boton>
          </div>
        </Aviso>
      </ZonaEnfocada>
    );
  }
  const enviando = envio.enviando !== null;
  const insistio = duda.intentos > 1;
  return (
    <ZonaEnfocada key="duda">
      <Aviso tono="advertencia" titulo="No sabemos si quedó el check-in">
        <p>No entregues la llave todavía. Reintentar no lo hace dos veces.</p>
        <p className="mt-2 font-medium">{resumen(duda.envio)}</p>
        <p role="status" className="mt-2 empty:hidden">
          {insistio && !enviando ? porQueSigueEnDuda(duda.error) : null}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Boton cargando={enviando} onClick={envio.reintentar}>
            {enviando ? 'Preguntando…' : 'Reintentar'}
          </Boton>
          {enlaceLlegadas}
        </div>
        {insistio && !enviando ? (
          <Boton
            variante="fantasma"
            className="mt-3 h-auto max-w-full whitespace-normal"
            onClick={vaciar}
          >
            Ya lo busqué en Llegadas y no está: empezar otro
          </Boton>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}
