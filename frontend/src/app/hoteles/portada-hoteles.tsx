import { cn } from '@/compartido/ui/cn';

import { LEMA } from '../componentes/beneficios';
import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { EnlaceRegistro } from './enlaces';
import { MuestraReserva } from './muestra-reserva';
import { Arco } from './piezas';

/** Cuatro llaves en su sitio y dos huecos por llenar: lo que ya funciona y lo que viene. */
const CASILLERO = [true, true, false, true, false, true] as const;

export function PortadaHoteles() {
  return (
    <section aria-labelledby="portada-titulo" className="px-4 pt-6 pb-10 sm:px-6 lg:pt-14 lg:pb-20">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[5fr_6fr] lg:items-center lg:gap-12">
        <div className="space-y-5 lg:space-y-6">
          <p className="text-etiqueta font-semibold text-acento-texto uppercase">
            Software hotelero hecho para Colombia
          </p>
          <h1
            id="portada-titulo"
            className="font-titulo text-display font-semibold text-balance lg:text-portada"
          >
            {LEMA}
          </h1>
          <p className="max-w-xl text-cuerpo text-pretty text-texto-suave lg:text-subtitulo">
            Mira qué está libre, di el precio y crea la reserva mientras hablas con el huésped.
            Desde el computador o el celular.
          </p>
          <div className="flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-start">
            <div className="space-y-2 max-sm:text-center">
              <EnlaceRegistro className="w-full sm:w-auto" />
              <p className="text-detalle text-texto-suave">Gratis hoy. Sin tarjeta.</p>
            </div>
            <a href="/entrar" className={cn(clasesEnlaceTexto, 'justify-center')}>
              Ya tengo cuenta: entrar
            </a>
          </div>
          <div className="hidden gap-3 text-primario lg:flex">
            {CASILLERO.map((lleno, i) => (
              <Arco key={i} lleno={lleno} />
            ))}
          </div>
        </div>
        <MuestraReserva />
      </div>
    </section>
  );
}
