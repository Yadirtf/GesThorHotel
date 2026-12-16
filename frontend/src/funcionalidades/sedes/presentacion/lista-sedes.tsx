import type { ReactNode } from 'react';

import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { Sede } from '../dominio/sede';
import { textoMunicipio, textoRnt } from './textos-sedes';

export interface PropiedadesListaSedes {
  readonly sedes: readonly Sede[];
  /** La sede en la que trabaja quien mira. */
  readonly sedeActiva: string;
  readonly enlaceSede: (sede: Sede) => ReactNode;
}

/** Una ficha por sede, activas primero (así llegan de la API). Lo que falta completar se ve en la ficha. */
export function ListaSedes({ sedes, sedeActiva, enlaceSede }: PropiedadesListaSedes) {
  return (
    <section aria-labelledby="titulo-lista-sedes" className="space-y-3">
      <h2 id="titulo-lista-sedes" className="font-titulo text-subtitulo font-semibold">
        Sedes ({sedes.length})
      </h2>
      <ListaFichas etiqueta="Sedes del hotel">
        {sedes.map((s) => (
          <Ficha
            key={s.sedeId}
            titulo={s.nombre}
            atenuada={s.estado === 'inactiva'}
            insignias={
              <>
                {s.sedeId === sedeActiva ? (
                  <InsigniaEstado tono="neutro" icono="sede">
                    Aquí trabajas
                  </InsigniaEstado>
                ) : null}
                {s.estado === 'inactiva' ? (
                  <InsigniaEstado tono="neutro">Inactiva</InsigniaEstado>
                ) : null}
                {s.municipio ? null : (
                  <InsigniaEstado tono="advertencia">Falta el municipio</InsigniaEstado>
                )}
              </>
            }
            detalles={[
              textoMunicipio(s),
              <span key="rnt" className="tabular-nums">
                {textoRnt(s)}
              </span>,
            ]}
            accion={enlaceSede(s)}
          />
        ))}
      </ListaFichas>
    </section>
  );
}
