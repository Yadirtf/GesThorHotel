import { Link } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';

import { BENEFICIOS, LEMA } from './beneficios';

import { clasesEnlaceBoton, clasesEnlaceTexto } from './enlace-boton';

/** Portada para quien aún no entra: qué gana el hotel y las dos salidas (registrarse o entrar). */
export function Portada() {
  return (
    <div className="space-y-14">
      <section className="max-w-3xl animate-aparecer space-y-6">
        <p className="text-etiqueta font-semibold text-acento-texto uppercase">
          Software hotelero hecho para Colombia
        </p>
        <h1 className="font-titulo text-titulo font-semibold text-balance text-texto sm:text-display">
          {LEMA}
        </h1>
        <p className="max-w-2xl text-subtitulo text-pretty text-texto-suave">
          Mira qué está libre, di el precio y crea la reserva mientras hablas con el huésped.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link to="/registro" className={clasesEnlaceBoton}>
            Registra tu hotel
            <Icono nombre="flecha" />
          </Link>
          <Link to="/entrar" className={clasesEnlaceTexto}>
            Ya tengo cuenta: entrar
          </Link>
          {/* Página estática aparte: un enlace normal, no una ruta de la aplicación. */}
          <a href="/hoteles" className={clasesEnlaceTexto}>
            Conocer GesThorHotel
          </a>
        </div>
      </section>
      <ul className="grid gap-4 sm:grid-cols-3">
        {BENEFICIOS.map((b) => (
          <li
            key={b.titulo}
            className="rounded-tarjeta border border-borde bg-superficie p-6 shadow-reposo"
          >
            <span className="mb-4 grid size-10 place-items-center rounded-full bg-superficie-alterna text-primario">
              <Icono nombre={b.icono} />
            </span>
            <p className="font-semibold text-texto">{b.titulo}</p>
            <p className="mt-1 text-detalle text-texto-suave">{b.texto}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
