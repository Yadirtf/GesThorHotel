import { Boton } from '@/compartido/ui/boton';

import type { CedulaLeida } from '../dominio/cedula-leida';
import { nombreCompleto } from '../dominio/huespedes';
import { BotonLeerCedula } from './cedula/boton-leer-cedula';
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
  /** Uno nuevo; con lo que se leyó de su cédula, si se leyó. */
  readonly alRegistrar: (leida: CedulaLeida | null) => void;
}) {
  const busqueda = useBusqueda({
    sirve: ({ estado }) => estado === 'otorgada',
    alEncontrar: (h) => {
      alElegir({ huespedId: h.huespedId, nombre: nombreCompleto(h) });
    },
    alFaltar: alRegistrar,
  });
  return (
    <>
      <FormularioBusqueda
        busqueda={busqueda}
        autoFocus={enfocar}
        secundario
        otraForma={<LeerParaBuscar busqueda={busqueda} />}
      />
      {busqueda.encontrados ? (
        <ResultadosBusqueda
          key={busqueda.envio}
          encontrados={busqueda.encontrados}
          enlaceNuevo={(texto) => (
            <Boton
              variante="secundario"
              onClick={() => {
                alRegistrar(busqueda.leida);
              }}
            >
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

function LeerParaBuscar({ busqueda }: { readonly busqueda: ReturnType<typeof useBusqueda> }) {
  return (
    <BotonLeerCedula
      ocupado={busqueda.buscando}
      alLeer={busqueda.buscarCedula}
      alEscribir={() => {
        busqueda.refFormulario.current?.querySelector('input')?.focus();
      }}
    />
  );
}
