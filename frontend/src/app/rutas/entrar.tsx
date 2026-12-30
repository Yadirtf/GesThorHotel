import {
  createFileRoute,
  Link,
  Navigate,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';

import { Aviso } from '@/compartido/ui/aviso';
import { AvisoPorEnviar } from '@/funcionalidades/limpieza';
import { PaginaEntrar, useSesion } from '@/funcionalidades/sesion';

import { Acceso } from '../componentes/acceso';
import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { AvisoSinSenal } from '../navegacion/aviso-sin-senal';
import { PlanGuardado } from '../navegacion/plan-guardado';
import { destinoSeguro, leerVolver } from '../navegacion/volver';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Correo o usuario con el que entrar, al llegar del registro o de una invitación. Va en el historial, nunca en la URL. */
    identificador?: string;
    /** Venía con su lista guardada y, al volver la señal, la sesión ya no servía. */
    terminoSinSenal?: boolean;
  }
}

/** Solo algo con forma de correo o de usuario (ana.centro): el historial lo puede escribir otra pestaña. */
const IDENTIFICADOR = /^(?:[^\s@<>]+@[^\s@<>]+|[a-z][a-z0-9]{0,19}\.[a-z0-9]{2,24})$/;

function RutaEntrar() {
  const { sesion } = useSesion();
  const navegar = useNavigate();
  const busqueda = Route.useSearch();
  const destino = destinoSeguro(busqueda.volver);
  const identificador = useRouterState({ select: (s) => s.location.state.identificador });
  const termino = useRouterState({ select: (s) => s.location.state.terminoSinSenal === true });
  if (sesion.estado === 'activa') return <Navigate to="/" href={destino} replace />;
  const sinSenal = sesion.estado === 'anonima' && sesion.sinComprobar === 'sin-senal';
  const valido =
    typeof identificador === 'string' &&
    identificador.length <= 254 &&
    IDENTIFICADOR.test(identificador);
  return (
    <Acceso>
      {termino ? (
        <Aviso tono="info" titulo="Tu sesión terminó" className="mb-6">
          <p>Vuelve a entrar para ver tu lista de ahora.</p>
        </Aviso>
      ) : null}
      {sinSenal ? <AvisoSinSenal /> : <AvisoPorEnviar />}
      <PlanGuardado volver={busqueda.volver} />
      <PaginaEntrar
        identificadorInicial={valido ? identificador : ''}
        alEntrar={() => void navegar({ href: destino, replace: true })}
        pie={
          <p className="text-center text-texto-suave">
            ¿Tu hotel aún no usa GesThorHotel?{' '}
            <Link to="/registro" search={busqueda} className={clasesEnlaceTexto}>
              Regístralo gratis
            </Link>
          </p>
        }
      />
    </Acceso>
  );
}

export const Route = createFileRoute('/entrar')({
  validateSearch: leerVolver,
  component: RutaEntrar,
});
