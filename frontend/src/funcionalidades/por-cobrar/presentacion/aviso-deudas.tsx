import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import { detalleDeLista } from './textos-estado';
import type { Deudas } from './use-por-cobrar';

/** No se sabe cuánto deben, que no es lo mismo que no deber. */
export function AvisoDeudas({
  deudas: { error, desactualizada, cargando, reintentar },
}: {
  readonly deudas: Deudas;
}) {
  if (!error && !desactualizada) return null;
  const [tono, titulo, detalle] = error
    ? (['peligro', 'No pudimos traer lo que te deben', detalleDeLista(error)] as const)
    : (['advertencia', 'No pudimos actualizar lo que te deben', 'Puede haber cambiado.'] as const);
  return (
    <Aviso tono={tono} titulo={titulo}>
      <p>{detalle}</p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={reintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
