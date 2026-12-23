import { MAXIMO_HABITACIONES, MAXIMO_SEDES } from '@gesthor/catalogo';
import { useEffect, useRef, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { Icono } from '@/compartido/ui/iconos';

import { cabeOtraSede, leerHabitaciones, type SedeEscrita } from '../dominio/plan-escrito';
import { textoHabitaciones } from './textos-armador';
import type { PlanVivo } from './use-plan';

const ERROR = `Escribe un número entre 1 y ${new Intl.NumberFormat('es-CO', { useGrouping: 'always' }).format(MAXIMO_HABITACIONES)}.`;

/** Cuántas habitaciones tiene cada sede. */
export function CamposSedes({ vivo }: { readonly vivo: PlanVivo }) {
  const { plan, quitada } = vivo;
  const refAgregar = useRef<HTMLButtonElement>(null);
  /** La que acaba de aparecer: toma el foco. */
  const [nueva, setNueva] = useState<number | null>(null);
  const varias = plan.length > 1;
  // El botón desaparece al usarlo: el foco pasa a la sede que vuelve.
  const deshacer = () => {
    setNueva(quitada?.clave ?? null);
    vivo.deshacer();
  };
  return (
    <>
      {plan.map((sede, i) => (
        <CampoSede
          key={sede.clave}
          sede={sede}
          etiqueta={varias ? `Habitaciones de la sede ${i + 1}` : 'Habitaciones'}
          enfocar={sede.clave === nueva}
          alEscribir={(texto) => {
            vivo.escribir(sede.clave, texto);
          }}
          alQuitar={
            varias
              ? () => {
                  vivo.quitarSede(sede.clave);
                  refAgregar.current?.focus();
                }
              : null
          }
          numero={i + 1}
        />
      ))}
      <SedeQuitada quitada={quitada} alDeshacer={deshacer} />
      {cabeOtraSede(plan) ? (
        <Boton
          ref={refAgregar}
          variante="secundario"
          className="max-w-full py-2 whitespace-normal"
          onClick={() => {
            vivo.agregarSede();
            setNueva(Math.max(...plan.map((s) => s.clave)) + 1);
          }}
        >
          <Icono nombre="mas" />
          Agregar otra sede
        </Boton>
      ) : (
        <p className="text-texto-suave">Para más de {MAXIMO_SEDES} sedes, escríbenos.</p>
      )}
    </>
  );
}

function SedeQuitada({
  quitada,
  alDeshacer,
}: {
  readonly quitada: PlanVivo['quitada'];
  readonly alDeshacer: () => void;
}) {
  return (
    <div role="status" className="empty:hidden">
      {quitada === null ? null : (
        <p className="flex flex-wrap items-center gap-x-3 text-texto-suave">
          {quitada.habitaciones === null
            ? 'Quitaste una sede.'
            : `Quitaste la sede de ${textoHabitaciones(quitada.habitaciones)}.`}
          <Boton variante="fantasma" className="px-2 underline" onClick={alDeshacer}>
            Deshacer
          </Boton>
        </p>
      )}
    </div>
  );
}

function CampoSede({
  sede,
  numero,
  etiqueta,
  enfocar,
  alEscribir,
  alQuitar,
}: {
  readonly sede: SedeEscrita;
  readonly numero: number;
  readonly etiqueta: string;
  readonly enfocar: boolean;
  readonly alEscribir: (texto: string) => void;
  readonly alQuitar: (() => void) | null;
}) {
  const zona = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (enfocar) zona.current?.querySelector('input')?.focus();
  }, [enfocar]);
  const mala = sede.habitaciones !== '' && leerHabitaciones(sede.habitaciones) === null;
  return (
    <div ref={zona}>
      <Campo
        etiqueta={etiqueta}
        inputMode="numeric"
        autoComplete="off"
        value={sede.habitaciones}
        error={mala ? ERROR : undefined}
        onChange={(e) => {
          alEscribir(e.target.value);
        }}
        accesorio={
          alQuitar ? (
            <Boton variante="fantasma" className="px-2 underline" onClick={alQuitar}>
              Quitar sede {numero}
            </Boton>
          ) : null
        }
      />
    </div>
  );
}
