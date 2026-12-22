import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';

import type { Perfil } from '../dominio/sesion';
import { useSesion } from './contexto-sesion';
import type { Salida } from './use-salida';

export interface PropiedadesMenuCuenta {
  readonly salida: Salida;
  /** Enlace a la página para entrar, que pone la ruta (la presentación no conoce el enrutador). */
  readonly enlaceEntrar: ReactNode;
  /** Enlace a Tu cuenta con el nombre de la persona (#176); lo pone la ruta. */
  readonly enlaceCuenta: (perfil: Perfil) => ReactNode;
  /** En la hoja del celular ocupa todo el ancho: la cuenta a un lado y Salir al otro. */
  readonly enHoja?: boolean;
}

/**
 * Quién tiene la sesión y «Salir» (o «Cambiar de persona»), o el enlace para entrar. Mientras se comprueba
 * la sesión deja el hueco reservado para que el encabezado no salte.
 */
export function MenuCuenta({
  salida,
  enlaceEntrar,
  enlaceCuenta,
  enHoja = false,
}: PropiedadesMenuCuenta) {
  const { sesion } = useSesion();
  if (sesion.estado === 'comprobando') {
    return <span aria-hidden="true" className="inline-block min-h-(--altura-control) w-20" />;
  }
  if (sesion.estado === 'anonima') return enlaceEntrar;
  return (
    <div
      className={cn(
        'flex items-center gap-3 [&>button]:shrink-0',
        enHoja && 'min-w-0 flex-wrap justify-between',
      )}
    >
      {enlaceCuenta(sesion.perfil)}
      <Boton variante="secundario" aria-disabled={salida.saliendo} onClick={salida.alTocar}>
        {salida.saliendo ? 'Saliendo…' : salida.boton}
      </Boton>
    </div>
  );
}

/**
 * No se pudo cerrar la sesión en el servidor: en un equipo compartido, creer que se salió sin haberlo hecho deja
 * la cuenta abierta al siguiente.
 */
export function AvisoSalida({
  salida,
  boton = salida.boton,
}: {
  readonly salida: Salida;
  /** Cómo se llama el botón que hay que volver a tocar. */
  readonly boton?: string;
}) {
  return salida.fallo ? (
    <Aviso tono="peligro" titulo="No pudimos cerrar tu sesión">
      <p>Revisa tu internet y vuelve a tocar «{boton}».</p>
    </Aviso>
  ) : null;
}
