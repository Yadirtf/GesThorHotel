import { frasesPoliticas, type NoReembolsable } from '../dominio/frases-politicas';
import type { Politicas } from '../dominio/politicas';

/** Las políticas, como se le dicen al huésped. */
export function FrasesHuesped({
  politicas,
  noReembolsable = null,
}: {
  readonly politicas: Politicas;
  readonly noReembolsable?: NoReembolsable | null;
}) {
  return (
    <ul className="space-y-2">
      {frasesPoliticas(politicas, noReembolsable).map((frase) => (
        <li key={frase}>{frase}</li>
      ))}
    </ul>
  );
}
