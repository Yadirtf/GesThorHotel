import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type MiCaja as Mia, pareceOlvidada } from '../dominio/caja';
import { FormularioAbrir } from './formulario-abrir';
import { textoCuando } from './textos-caja';

export type EnlaceCerrar = (turnoId: string, texto: string, principal: boolean) => ReactNode;

/** Lo primero de la pantalla: abrir la mía, o contarla y cerrarla. */
export function MiCaja({
  caja: { abierta, otrasAbiertas },
  ahora,
  enlaceCerrar,
}: {
  readonly caja: Mia;
  readonly ahora: number;
  readonly enlaceCerrar: EnlaceCerrar;
}) {
  const [recien, setRecien] = useState(false);
  return (
    <Tarjeta aria-labelledby="titulo-mi-caja" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-mi-caja" className="font-titulo text-subtitulo font-semibold">
          Mi caja
        </h2>
        {abierta ? <InsigniaEstado tono="exito">Abierta</InsigniaEstado> : null}
      </div>
      {!abierta ? (
        <FormularioAbrir
          otras={otrasAbiertas}
          ahora={ahora}
          alAbrir={() => {
            setRecien(true);
          }}
        />
      ) : (
        <>
          {recien ? (
            <ZonaEnfocada>
              <Aviso tono="exito" titulo={`Tu caja está abierta con ${textoDinero(abierta.base)}`}>
                <p>Lo que registres desde ahora entra a este turno.</p>
              </Aviso>
            </ZonaEnfocada>
          ) : pareceOlvidada(abierta.abiertaEn, ahora) ? (
            <Aviso tono="advertencia" titulo="Tu caja lleva mucho tiempo abierta">
              <p>Cuéntala y ciérrala antes de empezar otro turno.</p>
            </Aviso>
          ) : null}
          <p className="text-texto-suave">
            Desde {textoCuando(abierta.abiertaEn, ahora)} Empezaste con {textoDinero(abierta.base)}.
          </p>
          <div className="flex flex-col">{enlaceCerrar(abierta.id, 'Contar y cerrar', true)}</div>
          <p className="text-detalle text-texto-suave">
            Aquí no mostramos cuánto debería haber: primero cuentas y después comparamos.
          </p>
        </>
      )}
    </Tarjeta>
  );
}
