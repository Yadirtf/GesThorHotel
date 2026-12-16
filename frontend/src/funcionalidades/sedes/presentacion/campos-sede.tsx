import { Campo } from '@/compartido/ui/campo';
import { SelectorLugar } from '@/compartido/ui/selector-lugar';

import type { CamposSede } from './use-campos-sede';

/**
 * Los tres datos de una sede. El municipio sale de la DIVIPOLA: lo pedirán la facturación electrónica y el
 * reporte al MinCIT. El RNT es opcional porque muchos hoteles lo tramitan después de abrir.
 */
export function CamposDeSede({ campos }: { readonly campos: CamposSede }) {
  const { departamento, municipio, nombre, rnt } = campos;
  return (
    <>
      <Campo
        etiqueta="Nombre de la sede"
        ayuda="Como la conocen tus huéspedes y tu equipo, por ejemplo «Centro» o «Playa Blanca»."
        autoComplete="off"
        maxLength={120}
        aria-required
        {...nombre}
      />
      <SelectorLugar departamento={departamento} municipio={municipio} />
      <Campo
        etiqueta="RNT (opcional)"
        ayuda="Número del Registro Nacional de Turismo de esta sede. Si aún no lo tienes, déjalo vacío."
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        className="sm:max-w-60"
        {...rnt}
      />
    </>
  );
}
