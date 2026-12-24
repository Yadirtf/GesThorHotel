import type { Fecha } from '@gesthor/dominio';

import { Boton } from '@/compartido/ui/boton';
import { Icono, type NombreIcono } from '@/compartido/ui/iconos';
import { quienEs } from '@/funcionalidades/reservas';

import type { EstadiaCalendario } from '../dominio/calendario';
import type { HabitacionDelDia } from '../dominio/del-dia';
import type { AccionesCalendario } from './cuadricula';
import { textoLibre } from './textos-calendario';

function Movimiento({
  que,
  icono,
  estadia,
  alAbrir,
}: {
  readonly que: string;
  readonly icono: NombreIcono;
  readonly estadia: EstadiaCalendario | null;
  readonly alAbrir: (estadia: EstadiaCalendario) => void;
}) {
  if (!estadia) return null;
  return (
    <button
      type="button"
      className="flex min-h-(--altura-control) w-full cursor-pointer items-center gap-2 rounded-control border border-borde px-3 text-left hover:bg-superficie-alterna"
      onClick={() => {
        alAbrir(estadia);
      }}
    >
      <Icono nombre={icono} className="text-primario" />
      <span className="text-texto-suave">{que}</span>{' '}
      <strong className="min-w-0 flex-1 line-clamp-2 font-semibold">{quienEs(estadia)}</strong>
      <Icono nombre="derecha" className="size-4 text-texto-suave" />
    </button>
  );
}

export function FichaDia({
  ficha: { habitacion, sale, llega, sigue, libre },
  tipo,
  dia,
  hoy,
  alAbrir,
  alReservar,
}: AccionesCalendario & {
  readonly ficha: HabitacionDelDia;
  readonly tipo: string;
  readonly dia: Fecha;
  readonly hoy: Fecha;
}) {
  const { numero, estado } = habitacion;
  const abrir = (estadia: EstadiaCalendario) => {
    alAbrir(estadia, habitacion);
  };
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
      <Movimiento que="Sale" icono="salir" estadia={sale} alAbrir={abrir} />
      <Movimiento que="Llega" icono="flecha" estadia={llega} alAbrir={abrir} />
      <Movimiento que="Se queda" icono="cama" estadia={sigue} alAbrir={abrir} />
      {libre && estado !== null && (libre.porVender || estado !== 'fuera-de-servicio') ? (
        <p className="text-texto-suave">{textoLibre(libre, hoy)}</p>
      ) : null}
      {libre?.porVender ? (
        <Boton
          variante="secundario"
          className="mt-auto"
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
