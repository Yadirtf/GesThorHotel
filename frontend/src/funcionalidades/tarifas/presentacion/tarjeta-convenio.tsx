import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { mensajeErrorTarifas } from './textos-tarifas';
import { reglaPlan } from './textos-planes';
import { useConvenio } from './use-tarifas';

/** En la ficha de una empresa, con qué tarifa se le vende en la sede (#92). */
export function TarjetaConvenio({
  sede,
  companiaId,
  hecho,
  enlaceCambiar,
}: {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  readonly companiaId: string;
  /** Se acaba de cambiar en la otra pantalla. */
  readonly hecho: 'puesto' | 'quitado' | null;
  readonly enlaceCambiar: (texto: string) => ReactNode;
}) {
  const { data, isFetching, refetch } = useConvenio(sede.sedeId, companiaId);
  return (
    <Tarjeta aria-labelledby="titulo-convenio" className="space-y-3">
      <h2 id="titulo-convenio" className="font-titulo text-subtitulo font-semibold">
        Tarifa de convenio en {sede.nombre}
      </h2>
      {hecho ? (
        <ZonaEnfocada>
          <Aviso
            tono="exito"
            titulo={
              hecho === 'puesto'
                ? 'Guardaste su tarifa de convenio'
                : 'Le quitaste la tarifa de convenio'
            }
          />
        </ZonaEnfocada>
      ) : null}
      {!data ? (
        <p className="text-texto-suave">Consultando…</p>
      ) : !data.ok ? (
        <>
          <p>No pudimos consultarla. {mensajeErrorTarifas(data.error).detalle}</p>
          <Boton variante="secundario" cargando={isFetching} onClick={() => void refetch()}>
            Reintentar
          </Boton>
        </>
      ) : data.valor ? (
        <>
          <p>
            <span className="block font-semibold break-words">{data.valor.nombre}</span>
            <span className="text-texto-suave">{reglaPlan(data.valor)}</span>
          </p>
          {enlaceCambiar('Cambiar convenio')}
        </>
      ) : (
        <>
          <p className="text-texto-suave">No tiene: se le cobra como a todos.</p>
          {enlaceCambiar('Poner una tarifa de convenio')}
        </>
      )}
    </Tarjeta>
  );
}
