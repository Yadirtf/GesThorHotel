import { createContext, useContext, useState, type ReactNode } from 'react';

import type { Marca, MarcaPrimerDia } from '../aplicacion/puertos/marca-primer-dia';

const ContextoPrimerDia = createContext<MarcaPrimerDia | null>(null);

/** Punto de inyección: app/ entrega aquí el almacén ya construido. */
export function ProveedorPrimerDia({
  dependencias,
  children,
}: {
  readonly dependencias: MarcaPrimerDia;
  readonly children: ReactNode;
}) {
  return <ContextoPrimerDia value={dependencias}>{children}</ContextoPrimerDia>;
}

/** La marca de esa persona en esa sede. Quien lo usa se monta de nuevo al cambiar de sede. */
export function useMarca(miembroId: string | null, sedeId: string) {
  const almacen = useContext(ContextoPrimerDia);
  if (!almacen) throw new Error('Falta <ProveedorPrimerDia>: inyecta el almacén desde app/.');
  const [marca, setMarca] = useState(() => almacen.leer(miembroId, sedeId));
  const fijar = (nueva: Marca | null) => {
    almacen.fijar(miembroId, sedeId, nueva);
    setMarca(nueva);
  };
  return [marca, fijar] as const;
}
