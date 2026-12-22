import { Icono } from '@/compartido/ui/iconos';

import { Seccion } from './piezas';
import { COMPARACION } from './textos';

const COLUMNAS = 'lg:grid lg:grid-cols-[1fr_1.2fr_1.2fr] lg:items-start lg:gap-8';

export function Comparacion() {
  return (
    <Seccion id="comparacion" titulo="Del cuaderno a GesThorHotel: qué cambia." listo>
      <ul className="divide-y divide-borde border-y border-borde">
        {COMPARACION.map((c) => (
          <li key={c.tema} className={`space-y-1 py-4 lg:space-y-0 lg:py-5 ${COLUMNAS}`}>
            <h3 className="font-semibold">{c.tema}</h3>
            <p className="text-texto-suave">
              <span className="font-medium">Cuaderno: </span>
              {c.antes}
            </p>
            <p className="flex gap-2 font-medium text-primario">
              <Icono nombre="check" className="mt-0.5" />
              <span>
                <span className="sr-only">GesThorHotel: </span>
                {c.ahora}
              </span>
            </p>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}
