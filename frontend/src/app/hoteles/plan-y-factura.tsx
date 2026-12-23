import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { ARMADOR_ABIERTO, RUTA_ARMADOR } from './armador';
import { EnlaceRegistro } from './enlaces';
import { Disponible, Seccion } from './piezas';
import { GRUPOS_PLAN, PASOS_FACTURA } from './textos';

/** Resumen de qué incluye. Las cantidades y los precios van en el armador (#77). */
export function Plan() {
  return (
    <Seccion
      id="plan"
      titulo="Hoy es gratis. Después pagarás solo lo que uses."
      entrada="El precio dependerá de cuántas habitaciones tengas, con un mínimo por sede. Los módulos extra se sumarán solo si los pides."
    >
      <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        {GRUPOS_PLAN.map((g) => (
          <div
            key={g.titulo}
            className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5 lg:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-subtitulo font-semibold">{g.titulo}</h3>
              <Disponible listo={g.listo} />
            </div>
            <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2 text-texto-suave lg:grid-cols-1">
              {g.incluye.map((cosa) => (
                <li key={cosa}>{cosa}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="max-w-2xl rounded-tarjeta bg-info-fondo p-4 text-texto">
        <strong className="font-semibold text-info-texto">Todavía no hay precio definitivo.</strong>{' '}
        Por ahora no se cobra nada.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <EnlaceRegistro />
        {ARMADOR_ABIERTO ? (
          <a href={RUTA_ARMADOR} className={clasesEnlaceSecundario}>
            Mira cuánto pagarías
          </a>
        ) : null}
      </div>
    </Seccion>
  );
}

export function Factura() {
  return (
    <Seccion
      id="factura"
      fondo="superficie"
      titulo="La factura saldrá de la misma cuenta."
      listo={false}
    >
      <ol className="grid gap-5 lg:grid-cols-3 lg:gap-8">
        {PASOS_FACTURA.map((paso, i) => (
          <li key={paso.titulo} className="flex gap-4">
            <span
              aria-hidden="true"
              className="font-titulo text-titulo font-semibold text-acento-texto tabular-nums"
            >
              {i + 1}
            </span>
            <div>
              <h3 className="font-semibold">{paso.titulo}</h3>
              <p className="text-texto-suave">{paso.detalle}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-texto-suave">Por ahora, sigue facturando como lo haces hoy.</p>
    </Seccion>
  );
}
