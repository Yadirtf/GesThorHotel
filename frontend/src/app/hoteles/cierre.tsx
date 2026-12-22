import { ENLACE_WHATSAPP, WHATSAPP_VISIBLE } from './contacto';
import { EnlaceRegistro, EnlaceWhatsapp } from './enlaces';
import { Arco, Seccion } from './piezas';

export function Cierre() {
  return (
    <Seccion
      id="empezar"
      fondo="marca"
      titulo="Mañana, la primera reserva puede quedar aquí."
      entrada="Registra tu hotel, crea tus habitaciones y ponles precio."
    >
      <div className="flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
        <EnlaceRegistro sobreMarca className="w-full sm:w-auto" />
        <EnlaceWhatsapp sobreMarca className="justify-center" />
      </div>
      <div className="flex gap-3 text-acento">
        {['a', 'b', 'c', 'd', 'e', 'f'].map((llave) => (
          <Arco key={llave} lleno className="max-[359px]:last:hidden" />
        ))}
      </div>
    </Seccion>
  );
}

export function Pie() {
  return (
    <footer className="bg-marca px-4 pb-8 text-detalle text-sobre-marca-suave sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 border-t border-sobre-marca/20 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p>GesThorHotel · Software hotelero hecho en Colombia</p>
        <a
          href={ENLACE_WHATSAPP}
          rel="noopener noreferrer"
          className="inline-flex min-h-(--altura-control) items-center underline underline-offset-4 focus-visible:outline-acento"
        >
          WhatsApp {WHATSAPP_VISIBLE}
        </a>
      </div>
    </footer>
  );
}
