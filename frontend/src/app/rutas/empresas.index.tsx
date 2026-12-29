import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { type HechoCompania, PaginaCompanias } from '@/funcionalidades/companias';
import {
  AvisoDeudas,
  type EmpresaQueDebe,
  LineaDeDeuda,
  ListaDeudoras,
  PaginaDeudoras,
  useLoQueDeben,
} from '@/funcionalidades/por-cobrar';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceEstadoDeCuenta } from '../componentes/enlace-estado-cuenta';
import { PantallaCompanias } from '../navegacion/pantalla-companias';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer con una empresa. Va en el historial, nunca en la URL. */
    companiaHecha?: HechoCompania;
  }
}

function RutaEmpresas() {
  const enHistorial = useRouterState({ select: (s) => s.location.state.companiaHecha });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  // Se muestra una vez: al recargar o volver atrás ya no es noticia.
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '/empresas', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return (
    <PantallaCompanias
      volver="/empresas"
      soloMira={(acceso) => <SoloDeudas key={acceso.sede.sedeId} acceso={acceso} />}
    >
      {(acceso) => <Empresas key={acceso.sede.sedeId} {...{ acceso, hecho }} />}
    </PantallaCompanias>
  );
}

const enlaceCuenta = ({ companiaId, razonSocial }: EmpresaQueDebe) => (
  <EnlaceEstadoDeCuenta {...{ companiaId, razonSocial }} />
);

function SoloDeudas({ acceso }: { readonly acceso: AccesoListo }) {
  const deudas = useLoQueDeben(acceso.sede.sedeId, true);
  const variasSedes = acceso.acceso.sedes.length > 1;
  return <PaginaDeudoras {...{ deudas, variasSedes, enlaceCuenta }} />;
}

function Empresas({
  acceso,
  hecho,
}: {
  readonly acceso: AccesoListo;
  readonly hecho: HechoCompania | undefined;
}) {
  const ve = acceso.sede.permisos.includes('cartera.ver');
  const deudas = useLoQueDeben(acceso.sede.sedeId, ve);
  const variasSedes = acceso.acceso.sedes.length > 1;
  const suDeuda = (id: string) => deudas.leidas?.empresas.find((e) => e.companiaId === id);
  return (
    <PaginaCompanias
      hecho={hecho}
      teDeben={
        ve ? <ListaDeudoras {...{ deudas, variasSedes, enlaceCuenta }} buscaLasDemas /> : null
      }
      avisoDeudas={<AvisoDeudas deudas={deudas} />}
      deudaDe={({ companiaId }) => {
        const deuda = suDeuda(companiaId);
        return deuda ? <LineaDeDeuda saldo={deuda.saldo} /> : null;
      }}
      enlaceNueva={
        <Link to="/empresas/nueva" className={clasesEnlaceBoton}>
          Registrar una empresa
        </Link>
      }
      enlaceCompania={({ companiaId, razonSocial, archivada }) => (
        <>
          {suDeuda(companiaId) || deudas.leidas?.hayMas ? (
            <EnlaceEstadoDeCuenta {...{ companiaId, razonSocial }} />
          ) : null}
          <Link
            to="/empresas/$companiaId"
            params={{ companiaId }}
            className={clasesEnlaceSecundario}
            aria-label={`${archivada ? 'Ver' : 'Editar'} ${razonSocial}`}
          >
            {archivada ? 'Ver' : 'Editar'}
          </Link>
        </>
      )}
    />
  );
}

export const Route = createFileRoute('/empresas/')({
  component: RutaEmpresas,
});
