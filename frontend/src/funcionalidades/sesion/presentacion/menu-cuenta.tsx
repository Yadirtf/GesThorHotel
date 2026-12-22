import { useState, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';

import type { Perfil } from '../dominio/sesion';
import { useSesion } from './contexto-sesion';

export interface PropiedadesMenuCuenta {
  /** Enlace a la página para entrar, que pone la ruta (la presentación no conoce el enrutador). */
  readonly enlaceEntrar: ReactNode;
  /** Qué hacer después de salir (la ruta lleva a la página para entrar). */
  readonly alSalir?: () => void;
  /** Enlace a Tu cuenta con el nombre de la persona (#176); lo pone la ruta. */
  readonly enlaceCuenta?: (perfil: Perfil) => ReactNode;
  /** En la hoja del celular ocupa todo el ancho: la cuenta a un lado y Salir al otro. */
  readonly enHoja?: boolean;
}

/**
 * En el encabezado: quién tiene la sesión y «Salir», o el enlace para entrar. Mientras se comprueba la sesión
 * deja el hueco reservado para que el encabezado no salte. Si no se pudo cerrar la sesión en el servidor lo
 * dice: en un equipo compartido, creer que se salió sin haberlo hecho deja la cuenta abierta al siguiente.
 */
export function MenuCuenta({
  enlaceEntrar,
  alSalir,
  enlaceCuenta,
  enHoja = false,
}: PropiedadesMenuCuenta) {
  const { sesion, salir } = useSesion();
  const [saliendo, setSaliendo] = useState(false);
  const [fallo, setFallo] = useState(false);
  if (sesion.estado === 'comprobando') {
    return <span aria-hidden="true" className="inline-block min-h-(--altura-control) w-20" />;
  }
  if (sesion.estado === 'anonima') return enlaceEntrar;

  const alTocarSalir = () => {
    if (saliendo) return;
    setSaliendo(true);
    setFallo(false);
    void salir().then((r) => {
      setSaliendo(false);
      if (r.ok) alSalir?.();
      else setFallo(true);
    });
  };

  return (
    <div className={cn('flex flex-col gap-2', !enHoja && 'items-end')}>
      <div
        className={cn(
          'flex items-center gap-3 [&>button]:shrink-0',
          enHoja && 'min-w-0 justify-between',
        )}
      >
        {enlaceCuenta ? (
          enlaceCuenta(sesion.perfil)
        ) : (
          <span
            className="max-w-48 truncate text-texto-suave max-sm:sr-only"
            title={sesion.perfil.correo}
          >
            {sesion.perfil.nombre}
          </span>
        )}
        <Boton variante="secundario" aria-disabled={saliendo} onClick={alTocarSalir}>
          {saliendo ? 'Saliendo…' : 'Salir'}
        </Boton>
      </div>
      {fallo ? (
        <Aviso tono="peligro" titulo="No pudimos cerrar tu sesión">
          <p>Revisa tu internet y vuelve a tocar «Salir».</p>
        </Aviso>
      ) : null}
    </div>
  );
}
