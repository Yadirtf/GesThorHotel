import { frasesPoliticas } from '../dominio/frases-politicas';
import type { Politicas } from '../dominio/politicas';

/** Las políticas, como se le dicen al huésped. */
export function FrasesHuesped({ politicas }: { readonly politicas: Politicas }) {
  return (
    <ul className="space-y-2">
      {frasesPoliticas(politicas).map((frase) => (
        <li key={frase}>{frase}</li>
      ))}
    </ul>
  );
}
