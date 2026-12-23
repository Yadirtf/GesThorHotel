import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';

import type { HabitacionReparto, PersonaAsignable } from '../dominio/reparto';

const ESPERA_MS = 300;

/** A quién se le pasa una habitación. Un toque basta: nada se guarda hasta «Guardar reparto». */
export function HojaMover({
  habitacion,
  laTiene,
  todas,
  personas,
  alMover,
  alCerrar,
}: {
  /** null: no hay ninguna abierta. */
  readonly habitacion: HabitacionReparto | null;
  readonly laTiene: string | null;
  readonly todas: readonly PersonaAsignable[];
  /** Quienes limpian hoy. */
  readonly personas: readonly PersonaAsignable[];
  readonly alMover: (miembroId: string | null) => void;
  readonly alCerrar: () => void;
}) {
  const siEsDeliberado = useToqueDeliberado(habitacion?.habitacionId ?? '', ESPERA_MS);
  const actual = todas.find((p) => p.miembroId === laTiene);
  const otras = personas.filter((p) => p.miembroId !== laTiene);
  const pasar = (miembroId: string | null) => {
    siEsDeliberado(() => {
      alMover(miembroId);
    });
  };
  return (
    <HojaInferior
      abierto={habitacion !== null}
      alCerrar={alCerrar}
      titulo={`¿Quién limpia la ${habitacion?.numero ?? ''}?`}
      centradaEnEscritorio
    >
      {actual ? <p className="text-texto-suave">Ahora la tiene {actual.nombre}.</p> : null}
      <div className="flex flex-col gap-3">
        {otras.map(({ miembroId, nombre }) => (
          <Boton
            key={miembroId}
            variante="secundario"
            className="whitespace-normal"
            onClick={() => {
              pasar(miembroId);
            }}
          >
            {nombre}
          </Boton>
        ))}
        {laTiene === null ? null : (
          <Boton
            variante="fantasma"
            onClick={() => {
              pasar(null);
            }}
          >
            Dejar sin asignar
          </Boton>
        )}
        {laTiene === null && otras.length === 0 ? <p>Marca primero quiénes limpian hoy.</p> : null}
      </div>
    </HojaInferior>
  );
}
