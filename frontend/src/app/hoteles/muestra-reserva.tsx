import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

/** Dibujo de la pantalla para reservar, con datos inventados. No es interactivo: lo explica su leyenda. */
export function MuestraReserva() {
  return (
    <figure className="min-w-0">
      <div
        aria-hidden="true"
        className="space-y-4 rounded-panel border border-borde bg-superficie p-5 text-texto shadow-flotante sm:p-7"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-titulo text-subtitulo font-semibold">Nueva reserva</span>
          <InsigniaEstado tono="neutro" icono="ojo">
            Ejemplo
          </InsigniaEstado>
        </div>
        <div className="flex items-center gap-3 rounded-control bg-superficie-alterna px-4 py-3">
          <Icono nombre="calendario" className="text-primario" />
          <span className="text-detalle">
            <span className="block font-semibold">2 noches, de viernes a domingo</span>
            <span className="block text-texto-suave">4 personas</span>
          </span>
        </div>
        <div className="space-y-2">
          <Opcion
            elegida
            nombre="Familiar"
            detalle="Hasta 4 personas · Queda 1"
            total="$480.000"
            noche="$240.000 por noche"
          />
          <Opcion
            className="max-sm:hidden"
            nombre="Suite familiar"
            detalle="Hasta 5 personas · Quedan 2"
            total="$640.000"
            noche="$320.000 por noche"
          />
          <span className="flex justify-between gap-3 px-4 py-1 text-detalle text-texto-suave">
            <span>Doble</span>
            <span>Caben hasta 2 personas</span>
          </span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-borde pt-4">
          <span>
            <span className="block text-subtitulo font-semibold tabular-nums">$480.000</span>
            <span className="block text-detalle text-texto-suave">
              Total, con impuestos incluidos
            </span>
          </span>
          <span className="inline-flex min-h-11 items-center rounded-control bg-primario px-4 font-semibold text-sobre-primario">
            Crear reserva
          </span>
        </div>
      </div>
      <figcaption className="mt-3 text-detalle text-texto-suave">
        Ejemplo de la pantalla para reservar, con datos inventados.
      </figcaption>
    </figure>
  );
}

interface PropiedadesOpcion {
  readonly nombre: string;
  readonly detalle: string;
  readonly total: string;
  readonly noche: string;
  readonly elegida?: boolean;
  readonly className?: string;
}

function Opcion({ nombre, detalle, total, noche, elegida = false, className }: PropiedadesOpcion) {
  return (
    <span
      className={cn(
        'flex items-start justify-between gap-3 rounded-control border-2 px-4 py-3',
        elegida ? 'border-primario bg-exito-fondo' : 'border-borde',
        className,
      )}
    >
      <span>
        <span className="flex items-center gap-2 font-semibold">
          {nombre}
          {elegida ? <Icono nombre="check" className="text-primario" /> : null}
        </span>
        <span className="block text-detalle text-texto-suave">{detalle}</span>
      </span>
      <span className="text-right tabular-nums">
        <span className="block font-semibold">{total}</span>
        <span className="block text-detalle text-texto-suave">{noche}</span>
      </span>
    </span>
  );
}
