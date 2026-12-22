import { Boton } from '@/compartido/ui/boton';

import { nombreCompleto } from '../dominio/huespedes';
import type { HuespedElegido } from './elegir-huesped';
import { FormularioBusqueda } from './formulario-busqueda';
import { ResultadosBusqueda } from './resultados-busqueda';
import { useBusqueda } from './use-busqueda';

/** Buscar a quien se hospeda y elegirlo ahí mismo; a quien no autoriza sus datos no se le puede elegir. */
export function BuscarParaElegir({
  enfocar,
  alElegir,
  alRegistrar,
}: {
  readonly enfocar: boolean;
  readonly alElegir: (huesped: HuespedElegido) => void;
  readonly alRegistrar: () => void;
}) {
  const busqueda = useBusqueda({
    sirve: ({ estado }) => estado === 'otorgada',
    alEncontrar: (h) => {
      alElegir({ huespedId: h.huespedId, nombre: nombreCompleto(h) });
    },
  });
  return (
    <>
      <FormularioBusqueda busqueda={busqueda} autoFocus={enfocar} secundario />
      {busqueda.encontrados ? (
        <ResultadosBusqueda
          key={busqueda.envio}
          encontrados={busqueda.encontrados}
          enlaceNuevo={(texto) => (
            <Boton variante="secundario" onClick={alRegistrar}>
              {texto}
            </Boton>
          )}
          enlaceFicha={(huespedId, nombre, estado) =>
            estado === 'otorgada' ? (
              <Boton
                variante="secundario"
                aria-label={`Es esta persona: ${nombre}`}
                onClick={() => {
                  alElegir({ huespedId, nombre });
                }}
              >
                Es esta persona
              </Boton>
            ) : null
          }
        />
      ) : null}
    </>
  );
}
