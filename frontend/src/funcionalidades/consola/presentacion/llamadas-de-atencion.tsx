import { masBaratoPorPartes, type Oferta } from '@gesthor/catalogo';

import { Aviso } from '@/compartido/ui/aviso';

import { type Cambio, esSalto } from '../dominio/cambios';
import { estaEnCamino, nombreModulo, unir } from './textos-consola';

/** Lo que puede ser un error de digitación o un precio que se contradice. No impide publicar. */
export function LlamadasDeAtencion({
  cambios,
  borrador,
}: {
  readonly cambios: readonly Cambio[];
  readonly borrador: Oferta;
}) {
  const saltos = cambios.flatMap((c) => {
    if (c.tipo === 'suelto') return esSalto(c) ? [nombreModulo(c.modulo)] : [];
    const salta =
      c.tipo === 'cambia' &&
      c.detalles.some(
        (d) => (d.que === 'precioHabitacion' || d.que === 'minimoSede') && esSalto(d),
      );
    return salta ? [c.plan.nombre] : [];
  });
  const enCamino = borrador.planes.filter(estaEnCamino).map((p) => p.nombre);
  const notas = [
    ...saltos.map((n) => `${n} cambia de precio en más de la mitad. ¿Sobra o falta un cero?`),
    ...borrador.planes.flatMap((plan) => {
      const barato = masBaratoPorPartes(borrador, plan);
      return barato
        ? [
            `Desde ${barato.desde} habitaciones, ${plan.nombre} cuesta más que ${barato.plan} con los mismos módulos aparte.`,
          ]
        : [];
    }),
    ...(enCamino.length > 0
      ? [`${unir(enCamino)}: se verán «En camino» y nadie podrá elegirlos todavía.`]
      : []),
  ];
  return notas.length > 0 ? (
    <Aviso tono="info" titulo="Fíjate en esto">
      <ul className="list-disc space-y-1 pl-5">
        {notas.map((nota) => (
          <li key={nota}>{nota}</li>
        ))}
      </ul>
    </Aviso>
  ) : null;
}
