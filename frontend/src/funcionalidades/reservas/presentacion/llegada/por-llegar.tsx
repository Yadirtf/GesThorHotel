import type { Fecha } from '@gesthor/dominio';
import { useRef, useState } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';
import type { PropiedadesElegirHuesped, TextosElegir } from '@/funcionalidades/huespedes';

import {
  type Preparacion,
  quedoEnDuda,
  type Recibimiento,
  recibimientoInicial,
  seOlvido,
  validarRecibimiento,
} from '../../dominio/llegada';
import { SeccionHuesped } from '../seccion-huesped';
import { type MarcarLimpia, SeccionHabitacion } from './seccion-habitacion';
import type { CheckIn } from './use-llegada';

export type EnlacesDeHuesped = Pick<
  PropiedadesElegirHuesped,
  'enlaceContacto' | 'claseEnlace' | 'alPendiente'
>;

export const SIN_SUS_DATOS: TextosElegir = {
  sinDatos: 'Sin datos del huésped',
  buscar: 'Buscar al huésped',
  alConfirmar: 'Se aloja igual. Si después los autoriza, puedes agregarlos aquí.',
};

const SE_FUE_SIN_SUS_DATOS: TextosElegir = {
  ...SIN_SUS_DATOS,
  alConfirmar: 'Puedes anotarlo sin sus datos.',
};

/** La habitación cambia bajo el dedo: un toque que ya iba en camino no entrega la nueva. */
const TOQUE_EN_CAMINO_MS = 500;

interface PropiedadesPorLlegar extends EnlacesDeHuesped {
  readonly preparacion: Preparacion;
  readonly hoy: Fecha;
  /** La noche en curso: de madrugada es la de ayer. */
  readonly noche: Fecha;
  readonly checkIn: CheckIn;
  readonly releer: () => Promise<void>;
  readonly marcarLimpia: MarcarLimpia | null;
}

/** Lo que se va llenando y qué pasa al confirmar. */
function useRecibir({
  preparacion,
  hoy,
  noche,
  checkIn: { registrar, olvidar },
}: Pick<PropiedadesPorLlegar, 'preparacion' | 'hoy' | 'noche' | 'checkIn'>) {
  const pantalla = useRef<HTMLDivElement>(null);
  const [recibimiento, setRecibimiento] = useState<Recibimiento>(() =>
    recibimientoInicial(preparacion, noche, seOlvido(preparacion.reserva, hoy)),
  );
  const [registrando, setRegistrando] = useState(false);
  const [intentado, setIntentado] = useState(false);
  const deliberado = useToqueDeliberado(preparacion.habitacion.habitacionId, TOQUE_EN_CAMINO_MS);
  const falta = validarRecibimiento(preparacion, recibimiento, registrando);
  const { huesped, cuando } = recibimiento;
  const confirmar = () => {
    if (Object.keys(falta).length > 0) {
      setIntentado(true);
      olvidar();
      enfocarPrimerError(pantalla.current);
      return;
    }
    void registrar({
      huespedId: huesped?.huespedId ?? null,
      versionVista: preparacion.version,
      yaEstaba: cuando === 'ya-estaba',
    });
  };
  return {
    ...{ pantalla, recibimiento, registrando, setRegistrando },
    errores: intentado ? falta : {},
    cambiar: (cambio: Partial<Recibimiento>) => {
      setIntentado(false);
      setRecibimiento((previo) => ({ ...previo, ...cambio }));
    },
    confirmar: () => {
      deliberado(confirmar);
    },
  };
}

/** Quién llega, a cuál habitación, y listo. Con todo en orden es un solo botón. */
export function PorLlegar(propiedades: PropiedadesPorLlegar) {
  const { preparacion, hoy, noche, checkIn, releer, marcarLimpia, ...enlaces } = propiedades;
  const { pantalla, recibimiento, registrando, setRegistrando, errores, cambiar, confirmar } =
    useRecibir(propiedades);
  const { entrada } = preparacion.reserva;
  const olvidada = seOlvido(preparacion.reserva, hoy);
  // Lo que falta va primero. Se decide al entrar: la pantalla no se mueve mientras se lee.
  const [urgeLaHabitacion] = useState(!preparacion.habitacion.lista);
  // Si ya se fue, cómo está la habitación no importa.
  const habitacion = olvidada ? null : (
    <SeccionHabitacion
      key="habitacion"
      {...{ preparacion, hoy, marcarLimpia, releer }}
      sinMirar={recibimiento.cuando === 'ya-estaba'}
      error={errores.habitacion}
    />
  );
  return (
    <div ref={pantalla} className="space-y-6">
      {olvidada ? (
        <Aviso tono="info" titulo="Esta reserva terminó sin check-in">
          {'Si el huésped sí se alojó, anótalo para poder hacer el check\u2011out.'}
        </Aviso>
      ) : entrada < noche ? (
        <CuandoLlego
          {...{ entrada, hoy }}
          elegido={recibimiento.cuando}
          error={errores.cuando}
          alElegir={(cuando) => {
            cambiar({ cuando });
          }}
        />
      ) : null}
      {urgeLaHabitacion ? habitacion : null}
      <SeccionHuesped
        {...enlaces}
        titulo={olvidada ? '¿Quién se alojó?' : '¿Quién se aloja?'}
        textos={olvidada ? SE_FUE_SIN_SUS_DATOS : SIN_SUS_DATOS}
        elegido={recibimiento}
        error={errores.huesped}
        alElegir={cambiar}
        alRegistrar={setRegistrando}
      />
      {urgeLaHabitacion ? null : habitacion}
      <Confirmar
        checkIn={checkIn}
        // Mientras se registra al huésped, lo que sigue es guardarlo.
        principal={!registrando}
        texto={`${olvidada ? 'Anotar que se alojó' : recibimiento.cuando === 'ya-estaba' ? 'Anotar que está' : 'Hacer check-in'} en la ${preparacion.habitacion.numero}`}
        alConfirmar={confirmar}
      />
    </div>
  );
}

/** Desde el día siguiente a su entrada: o se olvidó anotarlo, o llega con retraso. */
const CuandoLlego = ({
  entrada,
  hoy,
  elegido,
  error,
  alElegir,
}: {
  readonly entrada: Fecha;
  readonly hoy: Fecha;
  readonly elegido: Recibimiento['cuando'];
  readonly error: string | undefined;
  readonly alElegir: (cuando: NonNullable<Recibimiento['cuando']>) => void;
}) => (
  <Tarjeta>
    <GrupoOpciones
      titulo="¿Cuándo llegó?"
      ayuda="Su día de entrada ya pasó."
      enLista
      opciones={[
        { valor: 'ya-estaba', texto: `El ${textoDiaSemana(entrada, hoy)}: ya está alojado` },
        { valor: 'hoy', texto: 'Está llegando ahora' },
      ]}
      elegida={elegido}
      alElegir={alElegir}
      error={error}
    />
  </Tarjeta>
);

const Confirmar = ({
  checkIn: { enviando, fallo },
  principal,
  texto,
  alConfirmar,
}: {
  readonly checkIn: CheckIn;
  readonly principal: boolean;
  readonly texto: string;
  readonly alConfirmar: () => void;
}) => (
  <BarraAcciones fija className="mx-0 px-4">
    <Boton
      className="h-auto flex-1 py-2 whitespace-normal sm:flex-none"
      variante={principal ? 'primario' : 'secundario'}
      cargando={enviando}
      onClick={alConfirmar}
    >
      {enviando ? 'Guardando…' : fallo && quedoEnDuda(fallo.error) ? 'Reintentar' : texto}
    </Boton>
  </BarraAcciones>
);
