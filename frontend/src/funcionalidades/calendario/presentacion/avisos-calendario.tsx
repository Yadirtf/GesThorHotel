import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { Calendario, ErrorCalendario } from '../dominio/calendario';
import type { PropiedadesPaginaCalendario } from './pagina-calendario';
import { textoVentana } from './textos-calendario';

const DETALLE: Readonly<Record<ErrorCalendario, string>> = {
  'sin-conexion': 'Revisa tu internet y vuelve a intentarlo.',
  'sin-permiso': 'Tu rol ya no ve las reservas. Pídele al dueño que lo revise.',
  'pide-contrasena': 'Con PIN no se ven esos días. Vuelve a hoy o entra con tu contraseña.',
  fechas: 'Esa fecha está muy lejos. Vuelve a hoy.',
  inesperado: 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.',
};

/** Por qué no están los días que se pidieron, y qué hacer. Si había otros a la vista, siguen y se dice cuáles son. */
export function NoCargo({
  error,
  siguen,
  cargando,
  reintentar,
  irAHoy,
}: {
  readonly error: ErrorCalendario | null;
  readonly siguen?: Calendario;
  readonly cargando: boolean;
  readonly reintentar: () => void;
  readonly irAHoy: () => void;
}) {
  // Reintentar esos mismos días daría lo mismo.
  const otroDia = error === 'pide-contrasena' || error === 'fechas';
  return (
    <Aviso
      tono={siguen ? 'advertencia' : 'peligro'}
      titulo={siguen ? 'No pudimos cargar esos días' : 'No pudimos cargar el calendario'}
    >
      <p>
        {DETALLE[error ?? 'inesperado']}
        {siguen
          ? ` Abajo sigue lo último que se cargó: ${textoVentana(siguen.desde, siguen.hasta, siguen.hoy)}.`
          : ''}
      </p>
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={cargando}
        onClick={otroDia ? irAHoy : reintentar}
      >
        {otroDia ? 'Ir a hoy' : 'Reintentar'}
      </Boton>
    </Aviso>
  );
}

export function SinHabitaciones({
  sede,
  enlaceAgregar,
  queVera = 'quién está en cada una y qué queda libre',
}: Pick<PropiedadesPaginaCalendario, 'sede' | 'enlaceAgregar'> & { readonly queVera?: string }) {
  const puedeAgregar = sede.permisos.includes('habitaciones.gestionar');
  return (
    <EstadoVacio
      icono="cama"
      titulo={`Aún no hay habitaciones en ${sede.nombre}`}
      descripcion={
        puedeAgregar
          ? `Cuando las agregues, aquí verás ${queVera}.`
          : 'Las agrega el administrador. Cuando estén, las verás aquí.'
      }
      accion={puedeAgregar ? enlaceAgregar : undefined}
    />
  );
}
