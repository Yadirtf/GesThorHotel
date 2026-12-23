import { MAXIMO_SEDES } from '@gesthor/catalogo';
import { type ReactNode, type RefObject, useRef, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';

import { cabeOtraSede, type PlanEscrito } from '../dominio/plan-escrito';
import type { SedeHotel } from '../dominio/sedes-del-plan';
import { CampoSede } from './campo-sede';
import { nombreDe, textoHabitaciones } from './textos-armador';
import type { PlanVivo } from './use-plan';

/** Cuántas habitaciones tiene cada sede y, si se va a pagar, cuál es cada una. */
export function CamposSedes({
  vivo,
  enlaceSedes,
}: {
  readonly vivo: PlanVivo;
  readonly enlaceSedes: ReactNode;
}) {
  const { plan, quitada } = vivo;
  const opciones = useOpciones(vivo);
  const [cambio, setCambio] = useState('');
  const refAgregar = useRef<HTMLButtonElement>(null);
  /** La que acaba de aparecer: toma el foco. */
  const [nueva, setNueva] = useState<number | null>(null);
  // El botón desaparece al usarlo: el foco pasa a la sede que vuelve.
  const sobran = !vivo.hotel || plan.length > vivo.hotel.length;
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
          etiqueta={etiquetaDe(i, vivo, opciones !== null)}
          enfocar={sede.clave === nueva}
          opciones={opciones}
          alElegirSede={(sedeId) => {
            const nuevo = vivo.elegirSede(sede.clave, sedeId);
            setCambio(opciones ? textoCambio(plan, nuevo, opciones) : '');
          }}
          alEscribir={(texto) => {
            vivo.escribir(sede.clave, texto);
          }}
          alQuitar={
            plan.length > 1 && sobran
              ? () => {
                  vivo.quitarSede(sede.clave);
                  refAgregar.current?.focus();
                }
              : null
          }
          numero={i + 1}
        />
      ))}
      <p role="status" className="sr-only">
        {cambio}
      </p>
      <SedeQuitada quitada={quitada} alDeshacer={deshacer} />
      <AgregarSede
        vivo={vivo}
        enlaceSedes={enlaceSedes}
        refBoton={refAgregar}
        alAgregar={() => {
          vivo.agregarSede();
          setNueva(Math.max(...plan.map((s) => s.clave)) + 1);
        }}
      />
    </>
  );
}

/**
 * Entre qué sedes elegir, o null si no hace falta: con una fila por sede desde el principio ya se sabe cuál es cada una.
 * Si se llegó a preguntar, se deja para poder corregir.
 */
function useOpciones({ plan, hotel }: PlanVivo): readonly SedeHotel[] | null {
  const [preguntadas, setPreguntadas] = useState(false);
  const falta = hotel !== null && hotel.length > 1 && plan.some((s) => s.sedeId === null);
  if (falta && !preguntadas) setPreguntadas(true);
  return falta || preguntadas ? hotel : null;
}

function etiquetaDe(i: number, { plan, nombres }: PlanVivo, seElige: boolean): string {
  if (nombres && !seElige) return `Habitaciones de ${nombreDe(i + 1, nombres)}`;
  return plan.length > 1 ? `Habitaciones de la sede ${i + 1}` : 'Habitaciones';
}

/** Al intercambiar dos sedes cambia también una fila que no se tocó: se le cuenta a quien no la ve. */
function textoCambio(antes: PlanEscrito, ahora: PlanEscrito, hotel: readonly SedeHotel[]): string {
  const partes = ahora.flatMap(({ sedeId }, i) => {
    if (antes[i]?.sedeId === sedeId) return [];
    const nombre = hotel.find((h) => h.sedeId === sedeId)?.nombre;
    return [nombre ? `La sede ${i + 1} ahora es ${nombre}.` : `Falta elegir la sede ${i + 1}.`];
  });
  return partes.join(' ');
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

/** Quien va a pagar no puede sumar más sedes de las que tiene: primero se crean. */
function AgregarSede({
  vivo: { plan, hotel },
  enlaceSedes,
  refBoton,
  alAgregar,
}: {
  readonly vivo: PlanVivo;
  readonly enlaceSedes: ReactNode;
  readonly refBoton: RefObject<HTMLButtonElement | null>;
  readonly alAgregar: () => void;
}) {
  if (hotel && plan.length >= hotel.length) {
    return (
      <p className="text-detalle text-texto-suave">
        Se paga por todas tus sedes activas. Para sumar otra, créala primero en {enlaceSedes}.
      </p>
    );
  }
  if (!cabeOtraSede(plan)) {
    return <p className="text-texto-suave">Para más de {MAXIMO_SEDES} sedes, escríbenos.</p>;
  }
  return (
    <Boton
      ref={refBoton}
      variante="secundario"
      className="max-w-full py-2 whitespace-normal"
      onClick={alAgregar}
    >
      <Icono nombre="mas" />
      Agregar otra sede
    </Boton>
  );
}
