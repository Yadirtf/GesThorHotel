import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { leerEstadia } from '../../dominio/estadia';
import { cuantasElegidas, noAlcanza } from '../../dominio/lineas-grupo';
import { textoHabitaciones } from './textos-grupo';
import type { VentaDeGrupo } from './use-vender-grupo';

/** Por qué todavía no hay un total. */
function sinTotal({ borrador, venta }: VentaDeGrupo): string {
  if (!leerEstadia(borrador, venta.hoy)) return 'Elige las fechas';
  if (!venta.cotizaciones.base.respuesta) return 'Buscando qué hay libre…';
  if (!venta.base) return 'No pudimos consultar el precio';
  if (venta.sinPlan) return 'Elige otro plan';
  if (cuantasElegidas(borrador.elecciones) === 0) return 'Elige las habitaciones';
  if (venta.perdidas.length > 0) return 'Quita las que ya no se ofrecen';
  if (venta.lineas.some(noAlcanza)) return 'Ajusta las que ya no alcanzan';
  return venta.cotizaciones.sinPrecio.size > 0
    ? 'No pudimos consultar el precio'
    : 'Calculando el precio…';
}

/** Lo que valen todas juntas, siempre a la vista junto al botón. */
export function BarraGrupo({
  grupo,
  agregando,
}: {
  readonly grupo: VentaDeGrupo;
  readonly agregando: boolean;
}) {
  const { borrador, venta, envio, registrando } = grupo;
  const elegidas = cuantasElegidas(borrador.elecciones);
  const total = venta.perdidas.length > 0 || venta.lineas.some(noAlcanza) ? null : venta.total;
  const { cambio } = venta.precio;
  return (
    <BarraAcciones
      fija
      className="mx-0 px-4"
      estado={
        <p aria-live="polite">
          {total ? (
            <>
              <span className="block text-subtitulo font-semibold text-texto tabular-nums">
                {textoDinero(total)}
              </span>
              {cambio
                ? `Cambió: antes ${textoDinero(cambio.antes)}`
                : `${textoHabitaciones(elegidas)}, con impuestos incluidos.`}
            </>
          ) : (
            sinTotal(grupo)
          )}
        </p>
      }
    >
      <Boton
        className="flex-1 sm:flex-none"
        variante={registrando ? 'secundario' : 'primario'}
        cargando={envio.enviando}
        onClick={grupo.reservar}
      >
        {envio.enviando ? 'Reservando…' : agregando ? 'Agregar al grupo' : 'Reservar el grupo'}
      </Boton>
    </BarraAcciones>
  );
}
