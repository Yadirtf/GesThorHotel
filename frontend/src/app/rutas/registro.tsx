import { createFileRoute, Link } from '@tanstack/react-router';

import { useEffect } from 'react';

import { PaginaRegistro } from '@/funcionalidades/registro-empresa';

import { Acceso } from '../componentes/acceso';
import { clasesEnlaceBoton } from '../componentes/enlace-boton';
import { PlanGuardado } from '../navegacion/plan-guardado';
import { useContarVisita } from '../navegacion/use-contar-visita';
import { type Destino, leerVolver } from '../navegacion/volver';

function RutaRegistro() {
  const { volver } = Route.useSearch();
  return (
    <Acceso>
      <PlanGuardado volver={volver} />
      <PaginaRegistro
        despuesDeRegistrar={({ correo }) => <EntrarAMiHotel correo={correo} volver={volver} />}
      />
    </Acceso>
  );
}

/** Aparece cuando la cuenta ya quedó creada. */
function EntrarAMiHotel({
  correo,
  volver,
}: {
  readonly correo: string;
  readonly volver: Destino | undefined;
}) {
  const contar = useContarVisita();
  const armoSuPlan = volver?.startsWith('/arma-tu-plan') ?? false;
  useEffect(() => {
    if (armoSuPlan) contar('cuenta-creada');
  }, [armoSuPlan, contar]);
  return (
    <Link
      to="/entrar"
      search={volver ? { volver } : {}}
      state={{ identificador: correo }}
      className={clasesEnlaceBoton}
    >
      Entrar a mi hotel
    </Link>
  );
}

export const Route = createFileRoute('/registro')({
  validateSearch: leerVolver,
  component: RutaRegistro,
});
