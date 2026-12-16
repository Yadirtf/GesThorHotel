import {
  createFileRoute,
  Link,
  Navigate,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';

import { PaginaEntrar, useSesion } from '@/funcionalidades/sesion';

import { Acceso } from '../componentes/acceso';
import { clasesEnlaceTexto } from '../componentes/enlace-boton';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Correo con el que entrar, al llegar desde el registro. Va en el historial, nunca en la URL. */
    correo?: string;
  }
}

const CORREO = /^[^\s@<>]+@[^\s@<>]+$/;

function RutaEntrar() {
  const { sesion } = useSesion();
  const navegar = useNavigate();
  const correo = useRouterState({ select: (s) => s.location.state.correo });
  if (sesion.estado === 'activa') return <Navigate to="/" replace />;
  const valido = typeof correo === 'string' && correo.length <= 254 && CORREO.test(correo);
  return (
    <Acceso>
      <PaginaEntrar
        identificadorInicial={valido ? correo : ''}
        alEntrar={() => void navegar({ to: '/', replace: true })}
        pie={
          <p className="text-center text-texto-suave">
            ¿Tu hotel aún no usa GesThorHotel?{' '}
            <Link to="/registro" className={clasesEnlaceTexto}>
              Regístralo gratis
            </Link>
          </p>
        }
      />
    </Acceso>
  );
}

export const Route = createFileRoute('/entrar')({
  component: RutaEntrar,
});
