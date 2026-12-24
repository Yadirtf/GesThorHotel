import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { HabitacionQueEspera, Preparacion } from '../../dominio/llegada';
import { SeccionQuien } from '../seccion-quien';
import { textoFalloCambio } from '../textos-cambio';
import { porQueNoEstaLista } from './textos-llegada';
import { quizaQuedo, useDarOtra } from './use-dar-otra';

/** «Ya está limpia», de quien puede marcarla. Lo pone la ruta: es de otra funcionalidad. */
export type MarcarLimpia = (
  habitacion: HabitacionQueEspera,
  alQuedar: () => Promise<void>,
) => ReactNode;

interface PropiedadesSeccionHabitacion {
  readonly preparacion: Preparacion;
  readonly hoy: Fecha;
  /** Ya duerme ahí: cómo esté la habitación no importa. */
  readonly sinMirar: boolean;
  readonly error: string | undefined;
  readonly marcarLimpia: MarcarLimpia | null;
  readonly releer: () => Promise<void>;
}

/** En cuál se va a quedar, si ya se le puede entregar y qué hacer si no. */
export function SeccionHabitacion({ sinMirar, error, ...resto }: PropiedadesSeccionHabitacion) {
  const { preparacion, releer } = resto;
  const { habitacion } = preparacion;
  const [eligiendo, setEligiendo] = useState(false);
  const otra = useDarOtra(preparacion, releer);
  const cual = <Cual habitacion={habitacion} sinMirar={sinMirar} />;
  const cerrar = () => {
    setEligiendo(false);
  };
  return (
    <SeccionQuien titulo="Habitación" error={error}>
      {otra.dada ? <ZonaEnfocada key={habitacion.numero}>{cual}</ZonaEnfocada> : cual}
      {sinMirar ? null : (
        <QueHacer
          {...resto}
          alPedirOtra={() => {
            otra.olvidarError();
            setEligiendo(true);
          }}
        />
      )}
      <HojaInferior
        abierto={eligiendo}
        alCerrar={cerrar}
        titulo="Dar otra habitación"
        centradaEnEscritorio
      >
        <Otras {...{ preparacion, otra }} alDar={cerrar} />
      </HojaInferior>
    </SeccionQuien>
  );
}

const Cual = ({
  habitacion,
  sinMirar,
}: {
  readonly habitacion: HabitacionQueEspera;
  readonly sinMirar: boolean;
}) => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <strong className="font-titulo text-titulo font-semibold tabular-nums">
      {habitacion.numero}
    </strong>
    {sinMirar ? null : habitacion.lista ? (
      <InsigniaEstado tono="exito" icono="check">
        Lista
      </InsigniaEstado>
    ) : (
      <InsigniaEstado tono="advertencia">{porQueNoEstaLista(habitacion).titulo}</InsigniaEstado>
    )}
  </p>
);

/** Si no se puede entregar, por qué y cómo seguir. Si se puede, todavía se le puede dar otra. */
function QueHacer({
  preparacion: { habitacion, reserva },
  hoy,
  marcarLimpia,
  releer,
  alPedirOtra,
}: Omit<PropiedadesSeccionHabitacion, 'sinMirar' | 'error'> & {
  readonly alPedirOtra: () => void;
}) {
  const { estado, lista } = habitacion;
  const seLimpia = !lista && estado !== null && estado !== 'fuera-de-servicio';
  // Desde el día siguiente la reserva ya no se cambia de habitación.
  const cambiable = reserva.entrada === hoy;
  return (
    <>
      {lista ? null : (
        <p className="text-texto-suave">
          {porQueNoEstaLista(habitacion).detalle}
          {cambiable || seLimpia ? '' : ' Pide que la habiliten para seguir.'}
        </p>
      )}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {seLimpia ? marcarLimpia?.(habitacion, releer) : null}
        {cambiable ? (
          <Boton
            variante={lista ? 'fantasma' : 'secundario'}
            className="h-auto max-w-full py-2 whitespace-normal"
            onClick={alPedirOtra}
          >
            Dar otra habitación
          </Boton>
        ) : null}
      </div>
    </>
  );
}

/** Las que están listas y libres. Elegir una la cambia de una vez: se puede volver a cambiar. */
function Otras({
  preparacion: { otras, hayMas },
  otra: { enviando, error, dar },
  alDar,
}: {
  readonly preparacion: Preparacion;
  readonly otra: ReturnType<typeof useDarOtra>;
  readonly alDar: () => void;
}) {
  return (
    <>
      {error ? (
        <ZonaEnfocada key={error}>
          {quizaQuedo(error) ? (
            <Aviso tono="advertencia" titulo="No sabemos si quedó el cambio">
              Vuelve a tocarla: repetirlo no lo hace dos veces.
            </Aviso>
          ) : (
            <Aviso tono="advertencia" titulo={textoFalloCambio(error).titulo}>
              Elige otra de la lista o ciérrala y revisa la reserva.
            </Aviso>
          )}
        </ZonaEnfocada>
      ) : null}
      {otras.length === 0 ? (
        <p>
          No hay otra lista y libre para esas noches. Pide que limpien una, o cámbiala en el
          calendario.
        </p>
      ) : (
        <>
          <p className="text-texto-suave">Están listas y libres. El precio no cambia.</p>
          <ul className="grid gap-2">
            {otras.map((habitacion) => (
              <li key={habitacion.habitacionId}>
                <Boton
                  variante="secundario"
                  className="w-full justify-start"
                  cargando={enviando === habitacion.habitacionId}
                  disabled={enviando !== null}
                  onClick={() => {
                    void dar(habitacion).then((quedo) => {
                      if (quedo) alDar();
                    });
                  }}
                >
                  {habitacion.numero} · {habitacion.tipo}
                </Boton>
              </li>
            ))}
          </ul>
          {hayMas ? <p className="text-texto-suave">En el calendario ves las demás.</p> : null}
        </>
      )}
    </>
  );
}
