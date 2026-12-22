import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import { Seccion } from './piezas';
import { PUNTOS_GUIADO } from './textos';

const BOTON =
  'inline-flex items-center justify-center rounded-control bg-primario font-semibold text-sobre-primario';

/** El mismo botón en los dos tamaños: se entiende sin leer. */
function MuestraGuiada() {
  return (
    <div
      aria-hidden="true"
      className="space-y-6 rounded-panel border border-borde bg-superficie p-6 shadow-elevada sm:p-8"
    >
      <div className="space-y-2">
        <span className="block text-detalle text-texto-suave">Normal</span>
        <span className={cn(BOTON, 'h-11 px-4 text-base')}>Crear una reserva</span>
      </div>
      <div className="space-y-2">
        <span className="block text-detalle text-texto-suave">Modo guiado</span>
        <span className={cn(BOTON, 'h-14 w-full px-6 text-xl sm:w-auto')}>Crear una reserva</span>
      </div>
    </div>
  );
}

export function Guiado() {
  return (
    <Seccion
      id="guiado"
      fondo="alterna"
      antetitulo="Para quien prefiere el papel"
      titulo="Si puede leerlo, puede usarlo."
      entrada="Un toque agranda la letra y los botones. Para la noche, hay modo oscuro."
      listo
    >
      <div className="grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-12">
        <ul className="space-y-3">
          {PUNTOS_GUIADO.map((punto) => (
            <li key={punto} className="flex gap-3">
              <Icono nombre="check" className="mt-1 text-primario" />
              {punto}
            </li>
          ))}
        </ul>
        <MuestraGuiada />
      </div>
    </Seccion>
  );
}
