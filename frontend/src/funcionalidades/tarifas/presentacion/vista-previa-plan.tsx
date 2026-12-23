import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { cuentaConPlan } from '../dominio/planes';
import { precioPara } from '../dominio/precio-por-personas';
import { precioDeHoy, type Tarifas, type Tipo } from '../dominio/tarifas';
import { type AjustesEscritos, leerAjustes } from '../dominio/validar-plan';
import { FilasPrecio } from './filas-precio';
import { textoDescuento } from './textos-planes';

/** El primer tipo con precio esta noche, para dos si caben. */
function ejemploDe(tarifas: Tarifas, tipos: readonly Tipo[]) {
  for (const { tipoId, nombre, capacidad } of tipos) {
    const { rige } = precioDeHoy(tarifas, tipoId);
    const personas = Math.min(2, capacidad);
    if (rige) return { nombre, personas, noche: precioPara(personas, rige) };
  }
  return null;
}

/** La cuenta de una noche real, para ver el plan antes de ofrecerlo. */
export function VistaPreviaPlan({
  escritos,
  tarifas,
  tipos,
}: {
  readonly escritos: AjustesEscritos;
  readonly tarifas: Tarifas;
  readonly tipos: readonly Tipo[];
}) {
  const ejemplo = ejemploDe(tarifas, tipos);
  const leidos = leerAjustes(escritos);
  if (!ejemplo || !leidos.ok) {
    const texto = !ejemplo
      ? 'Cuando pongas los precios, aquí verás un ejemplo.'
      : !leidos.ok && 'ajustes' in leidos.error
        ? 'Escribe cuánto suma o descuenta y aquí verás un ejemplo.'
        : 'Con los valores completos, aquí verás un ejemplo.';
    return <p className="text-detalle text-texto-suave">{texto}</p>;
  }
  const { nombre, personas, noche } = ejemplo;
  const { suplemento, descuento } = leidos.valor;
  const { baja, sube, total } = cuentaConPlan(noche, leidos.valor, personas);
  return (
    <FilasPrecio
      titulo={`Así se cobra: ${nombre}, ${textoPersonas(personas)}, esta noche`}
      filas={[
        { texto: 'Precio de esta noche', valor: textoDinero(noche) },
        ...(baja && descuento !== null
          ? [{ texto: textoDescuento(descuento), valor: `−\u00a0${textoDinero(baja)}` }]
          : []),
        ...(sube && suplemento
          ? [
              {
                texto: `${textoPersonas(personas)} × ${textoDinero(suplemento)}`,
                valor: `+\u00a0${textoDinero(sube)}`,
              },
            ]
          : []),
        { texto: 'Total de la noche', valor: textoDinero(total), total: true },
      ]}
    />
  );
}
