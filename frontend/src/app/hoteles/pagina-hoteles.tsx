import { Cierre, Pie } from './cierre';
import { Comparacion } from './comparacion';
import { Roles, UnDia } from './dia-y-roles';
import { Encabezado } from './encabezado';
import { Guiado } from './guiado';
import { Factura, Plan } from './plan-y-factura';
import { PortadaHoteles } from './portada-hoteles';
import { Pilotos, Preguntas } from './preguntas';

/**
 * Página de presentación (#69). Se convierte en HTML al compilar (plugins/pagina-estatica.ts) y llega al
 * navegador sin JavaScript: aquí no sirven estados, efectos ni manejadores de eventos.
 */
export function PaginaHoteles() {
  return (
    <>
      <a href="#contenido" className="enlace-saltar">
        Saltar al contenido
      </a>
      <Encabezado />
      <main id="contenido" tabIndex={-1}>
        <PortadaHoteles />
        <UnDia />
        <Roles />
        <Guiado />
        <Plan />
        <Factura />
        <Comparacion />
        <Pilotos />
        <Preguntas />
        <Cierre />
      </main>
      <Pie />
    </>
  );
}
