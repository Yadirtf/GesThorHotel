import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { leerEstadia } from '../../dominio/estadia';
import { cuantasElegidas, noAlcanza } from '../../dominio/lineas-grupo';
import { textoHabitaciones } from './textos-grupo';
import type { VentaDeGrupo } from './use-vender-grupo';

/** Por qué todavía no hay un total. */
function sinTotal({ borrador, venta, lote }: VentaDeGrupo): string {
  if (!leerEstadia(borrador, venta.hoy)) return 'Elige las fechas';
  if (venta.cotizaciones.buscandoConvenio) return 'Buscando su tarifa de convenio…';
  if (!venta.cotizaciones.base.respuesta) {
    return lote ? 'Calculando el precio…' : 'Buscando qué hay libre…';
  }
  if (!venta.base) return 'No pudimos consultar el precio';
  if (venta.sinPlan) return 'Elige otro plan';
  if (cuantasElegidas(borrador.elecciones) === 0) return 'Elige las habitaciones';
  if (lote && venta.lineas.length === 0) return 'Faltan los precios';
  if (venta.perdidas.length > 0) {
    return lote ? 'Deja para después las que no tienen precio' : 'Quita las que ya no se ofrecen';
  }
  if (venta.lineas.some(noAlcanza)) return 'Ajusta las que ya no alcanzan';
  return venta.cotizaciones.sinPrecio.size > 0
    ? 'No pudimos consultar el precio'
    : 'Calculando el precio…';
}

/** Al confirmar nadie tocó las personas, y de ellas depende el precio: se dicen junto al total. */
function cuantas({ borrador, venta, lote }: VentaDeGrupo): string {
  const habitaciones = textoHabitaciones(cuantasElegidas(borrador.elecciones));
  if (!lote) return habitaciones;
  const personas = venta.lineas.reduce((suma, l) => suma + l.cuantas * l.personas, 0);
  return `${habitaciones} para ${textoPersonas(personas)}`;
}

function textoBoton({ lote, envio: { enviando } }: VentaDeGrupo, agregando: boolean): string {
  if (lote) return enviando ? 'Confirmando…' : 'Confirmar';
  if (enviando) return 'Reservando…';
  return agregando ? 'Agregar al grupo' : 'Reservar el grupo';
}

/** Lo que valen todas juntas, siempre a la vista junto al botón. */
export function BarraGrupo({
  grupo,
  agregando,
}: {
  readonly grupo: VentaDeGrupo;
  readonly agregando: boolean;
}) {
  const { venta, envio } = grupo;
  const registrando = grupo.registrando && grupo.borrador.responde === 'persona';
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
                : `${cuantas(grupo)}, con impuestos incluidos.`}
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
        {textoBoton(grupo, agregando)}
      </Boton>
    </BarraAcciones>
  );
}
