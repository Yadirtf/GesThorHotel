import type { ReactNode } from 'react';

import { Esqueleto } from '@/compartido/ui/esqueleto';

import { type Paso, siguienteTras } from '../dominio/pasos';
import { useMarca } from './contexto-primer-dia';
import type { QuienPrepara } from './primer-dia';
import { textoSeguir } from './textos-pasos';
import { type LecturaPasos, usePasosDelDueno, usePasosDeSede } from './use-pasos';

export interface PropiedadesEnlaceSiguiente extends QuienPrepara {
  /** El paso que se acaba de hacer. */
  readonly tras: Paso;
  readonly enlace: (paso: Paso, texto: string) => ReactNode;
  /** Si ya no se está preparando el hotel, o no se pudo saber. */
  readonly habitual: ReactNode;
  /** Si con esto quedó listo. */
  readonly alCompletar?: ReactNode;
}

/** Al terminar un paso, el enlace al que sigue: así se prepara el hotel sin volver a Inicio cada vez (#91). */
export function EnlaceSiguiente(propiedades: PropiedadesEnlaceSiguiente) {
  const [marca] = useMarca(propiedades.miembroId, propiedades.sede.sedeId);
  if (marca === 'listo') return propiedades.habitual;
  const Lector = propiedades.esDueno ? TrasDelDueno : TrasDelAdministrador;
  return <Lector {...propiedades} />;
}

const TrasDelDueno = (p: PropiedadesEnlaceSiguiente) => (
  <Elegido {...p} lectura={usePasosDelDueno(p.sede.sedeId, p.miembroId)} />
);
const TrasDelAdministrador = (p: PropiedadesEnlaceSiguiente) => (
  <Elegido {...p} lectura={usePasosDeSede(p.sede.sedeId)} />
);

function Elegido({
  tras,
  enlace,
  habitual,
  alCompletar = habitual,
  lectura,
}: PropiedadesEnlaceSiguiente & { readonly lectura: LecturaPasos }) {
  // Con su alto reservado: el enlace no cambia debajo del dedo.
  if (lectura.estado === 'cargando') return <Esqueleto className="h-(--altura-control) w-56" />;
  if (lectura.estado === 'fallo') return habitual;
  const paso = siguienteTras(lectura.pasos, tras)?.paso;
  return paso ? enlace(paso, textoSeguir(paso, tras)) : alCompletar;
}
