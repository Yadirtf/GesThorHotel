import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaEntrar } from '@/funcionalidades/sesion';

/**
 * Solo se acepta un correo razonable en la URL; cualquier otra cosa se ignora. Se devuelve la clave aunque
 * sea undefined: el enrutador mezcla la búsqueda cruda con la validada y, sin ella, el valor crudo pasaría.
 */
function leerBusqueda(busqueda: Record<string, unknown>): { correo?: string | undefined } {
  const correo = busqueda['correo'];
  const valido =
    typeof correo === 'string' && correo.length <= 254 && /^[^\s@<>]+@[^\s@<>]+$/.test(correo);
  return { correo: valido ? correo : undefined };
}

function RutaEntrar() {
  const { correo } = Route.useSearch();
  const navegar = useNavigate();
  return (
    <PaginaEntrar
      correoInicial={correo ?? ''}
      alEntrar={() => void navegar({ to: '/', replace: true })}
      pie={
        <p className="text-center text-texto-suave">
          ¿Tu hotel aún no usa GesThorHotel?{' '}
          <Link to="/registro" className="font-semibold text-primario underline underline-offset-4">
            Regístralo gratis
          </Link>
        </p>
      }
    />
  );
}

export const Route = createFileRoute('/entrar')({
  validateSearch: leerBusqueda,
  component: RutaEntrar,
});
