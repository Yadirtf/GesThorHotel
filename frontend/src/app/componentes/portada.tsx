import { Link } from '@tanstack/react-router';

import { Icono, type NombreIcono } from '@/compartido/ui/iconos';

import { clasesEnlaceBoton, clasesEnlaceTexto } from './enlace-boton';

const BENEFICIOS: readonly { icono: NombreIcono; titulo: string; texto: string }[] = [
  {
    icono: 'cama',
    titulo: 'Recepción sin vueltas',
    texto: 'Reservas, llegadas y salidas en pocos toques, también desde el celular.',
  },
  {
    icono: 'recibo',
    titulo: 'Factura electrónica al salir',
    texto: 'El folio se cierra y la factura sale con los datos que ya tienes.',
  },
  {
    icono: 'escudo',
    titulo: 'Tus datos, solo tuyos',
    texto: 'Cada hotel ve únicamente su información, con acceso por roles.',
  },
];

/** Portada para quien aún no entra: qué gana el hotel y las dos salidas (registrarse o entrar). */
export function Portada() {
  return (
    <div className="space-y-14">
      <section className="max-w-3xl animate-aparecer space-y-6">
        <p className="text-etiqueta font-semibold text-enlace uppercase">
          Software hotelero hecho para Colombia
        </p>
        <h1 className="font-titulo text-titulo font-semibold text-balance text-texto sm:text-display">
          Tu hotel en orden, de la reserva a la factura.
        </h1>
        <p className="max-w-2xl text-subtitulo text-pretty text-texto-suave">
          Reservas, recepción, caja y facturación electrónica en un solo lugar, pensado para el
          ritmo de un hotel pequeño o mediano.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link to="/registro" className={clasesEnlaceBoton}>
            Registra tu hotel
            <Icono nombre="flecha" />
          </Link>
          <Link to="/entrar" className={clasesEnlaceTexto}>
            Ya tengo cuenta: entrar
          </Link>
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
