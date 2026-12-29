import type { Fecha } from '@gesthor/dominio';

import { Boton } from '@/compartido/ui/boton';
import { Icono, type NombreIcono } from '@/compartido/ui/iconos';
import { nombreGrupo, quienEs } from '@/funcionalidades/reservas';

import type { EstadiaCalendario } from '../dominio/calendario';
import type { HabitacionDelDia } from '../dominio/del-dia';
import type { AccionesCalendario } from './cuadricula';
import { APARTADA, textoLibre } from './textos-calendario';

function Movimiento({
  que,
  icono,
  quien,
  alAbrir,
}: {
  readonly que: string;
  readonly icono: NombreIcono;
  readonly quien: string;
  readonly alAbrir: () => void;
}) {
  return (
    <button
      type="button"
      className="flex min-h-(--altura-control) w-full cursor-pointer items-center gap-2 rounded-control border border-borde px-3 text-left hover:bg-superficie-alterna"
      onClick={alAbrir}
    >
      <Icono nombre={icono} className="text-primario" />
      <span className="text-texto-suave">{que}</span>{' '}
      <strong className="min-w-0 flex-1 line-clamp-2 font-semibold">{quien}</strong>
      <Icono nombre="derecha" className="size-4 text-texto-suave" />
    </button>
  );
}

export function FichaDia({
  ficha,
  tipo,
  dia,
  hoy,
  alReservar,
  alRecibir,
  ...acciones
}: AccionesCalendario & {
  readonly ficha: HabitacionDelDia;
  readonly tipo: string;
  readonly dia: Fecha;
  readonly hoy: Fecha;
}) {
  const { habitacion, libre } = ficha;
  const { numero, estado } = habitacion;
  return (
    <li className="flex flex-col gap-2 rounded-tarjeta border border-borde bg-superficie p-4 shadow-reposo">
      <h3 className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-subtitulo font-semibold tabular-nums">{numero}</span>
        <span className="text-detalle text-texto-suave">
          {estado === null ? 'Ya no se vende' : tipo}
        </span>
      </h3>
      {estado === 'fuera-de-servicio' ? (
        <p className="flex items-center gap-2 text-detalle text-peligro-texto">
          <Icono nombre="prohibido" className="size-4" />
          Hoy está fuera de servicio
        </p>
      ) : null}
      <Ocupacion ficha={ficha} esHoy={dia === hoy} {...acciones} />
      {libre && estado !== null && (libre.porVender || estado !== 'fuera-de-servicio') ? (
        <p className="text-texto-suave">{textoLibre(libre, hoy)}</p>
      ) : null}
      {libre?.porVender && dia === hoy ? (
        <Boton
          variante="secundario"
          className="mt-auto"
          onClick={() => {
            alRecibir(habitacion);
          }}
        >
          Recibir en la {numero}
        </Boton>
      ) : null}
      {libre?.porVender ? (
        <Boton
          variante="secundario"
          className={dia === hoy ? undefined : 'mt-auto'}
          onClick={() => {
            alReservar(habitacion, dia);
          }}
        >
          Reservar la {numero}
        </Boton>
      ) : null}
    </li>
  );
}

/** Quién sale, llega o se queda, y para quién se guarda. */
function Ocupacion({
  ficha: { habitacion, sale, llega, sigue, apartada, dejada },
  esHoy,
  alAbrir,
  alVerApartada,
}: Pick<AccionesCalendario, 'alAbrir' | 'alVerApartada'> & {
  readonly ficha: HabitacionDelDia;
  readonly esHoy: boolean;
}) {
  const ahora = dejada?.ahora;
  const deReserva = (
    que: string,
    icono: NombreIcono,
    estadia: EstadiaCalendario | null | undefined,
    donde = habitacion,
  ) =>
    estadia ? (
      <Movimiento
        {...{ que, icono }}
        quien={quienEs(estadia)}
        alAbrir={() => {
          alAbrir(estadia, donde);
        }}
      />
    ) : null;
  return (
    <>
      {sale?.yaSalio ? deReserva('Ya salió', 'check', sale) : deReserva('Sale', 'salir', sale)}
      {llega?.alojado ? deReserva('Alojado', 'cama', llega) : deReserva('Llega', 'flecha', llega)}
      {esHoy && sigue?.alojado === false
        ? deReserva('Sin check-in', 'alerta', sigue)
        : deReserva('Se queda', 'cama', sigue)}
      {deReserva('Durmió aquí', 'cama', ahora?.estadia, ahora?.habitacion)}
      {dejada && !ahora ? (
        <p className="text-texto-suave">Quien durmió aquí pasó a otra habitación.</p>
      ) : null}
      {apartada ? (
        <Movimiento
          que={APARTADA.texto}
          icono={APARTADA.icono}
          quien={nombreGrupo(apartada.grupo)}
          alAbrir={() => {
            alVerApartada(apartada, habitacion);
          }}
        />
      ) : null}
    </>
  );
}
