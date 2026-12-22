import { Icono } from '@/compartido/ui/iconos';

import { EnlaceWhatsapp } from './enlaces';
import { Seccion } from './piezas';
import { PREGUNTAS } from './preguntas-frecuentes';

export function Pilotos() {
  return (
    <Seccion
      id="primeros"
      fondo="alterna"
      titulo="Sé de los primeros hoteles."
      entrada="Estamos empezando, por eso aquí no hay historias de clientes. Registra tu hotel y pruébalo con una reserva de ejemplo, o cuéntanos primero cómo trabajas."
    >
      <EnlaceWhatsapp className="w-full sm:w-auto" />
    </Seccion>
  );
}

/** Acordeón del navegador (details): funciona sin JavaScript y con teclado. */
export function Preguntas() {
  return (
    <Seccion id="preguntas" titulo="Preguntas sin letra pequeña">
      <div className="max-w-3xl divide-y divide-borde border-y border-borde">
        {PREGUNTAS.map((p, i) => (
          <details key={p.pregunta} open={i === 0} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
              {p.pregunta}
              <Icono
                nombre="abajo"
                className="text-acento-texto transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="pr-8 pb-4 text-pretty text-texto-suave">{p.respuesta}</p>
          </details>
        ))}
      </div>
    </Seccion>
  );
}
