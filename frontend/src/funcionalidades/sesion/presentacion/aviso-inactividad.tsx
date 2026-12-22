import { useCallback, useEffect, useRef, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';

import { useSesion } from './contexto-sesion';
import { AvisoSalida } from './menu-cuenta';
import { useInactividad } from './use-inactividad';
import { useSalida } from './use-salida';

export interface PropiedadesAvisoInactividad {
  /** Hay algo escrito sin guardar en la pantalla abierta. Debe ser estable. */
  readonly hayPendientes: () => boolean;
  readonly alSalir: () => void;
}

/**
 * En un dispositivo compartido (#203), pregunta en el último minuto antes de cerrar por falta de uso. Vive en la raíz:
 * vale en cualquier pantalla. Escape y «✕» siguen trabajando, que es lo que no pierde nada.
 */
export function AvisoInactividad({ hayPendientes, alSalir }: PropiedadesAvisoInactividad) {
  const { sesion, pestanas, actualizarPerfil, cerrarPorFaltaDeUso } = useSesion();
  const alAgotar = useCallback(() => {
    cerrarPorFaltaDeUso(hayPendientes());
  }, [cerrarPorFaltaDeUso, hayPendientes]);
  const { segundos, seguir } = useInactividad({
    activa: sesion.estado === 'activa' && sesion.perfil.dispositivo !== null,
    pestanas,
    contarUso: actualizarPerfil,
    alAgotar,
  });
  const salida = useSalida({ alSalir });
  const continuar = () => {
    salida.olvidar();
    seguir();
  };
  const refSeguir = useRef<HTMLButtonElement>(null);
  const abierto = segundos !== null;
  useEffect(() => {
    if (abierto) refSeguir.current?.focus();
  }, [abierto]);

  return (
    <Dialogo
      abierto={abierto}
      alCerrar={continuar}
      titulo="¿Sigues ahí?"
      descripcion="Cerraremos tu sesión para que nadie más use tu cuenta. Lo que no hayas guardado se perderá."
      acciones={
        <>
          <Boton variante="secundario" cargando={salida.saliendo} onClick={salida.alTocar}>
            {salida.saliendo ? 'Saliendo…' : 'Cambiar de persona'}
          </Boton>
          <Boton ref={refSeguir} onClick={continuar}>
            Seguir trabajando
          </Boton>
        </>
      }
    >
      <p role="timer" className="font-titulo text-subtitulo font-semibold tabular-nums">
        {segundos === 1 ? 'Queda 1 segundo' : `Quedan ${segundos ?? 0} segundos`}
      </p>
      {abierto ? <AvisoSinGuardar hayPendientes={hayPendientes} /> : null}
      <AvisoSalida salida={salida} boton="Cambiar de persona" />
    </Dialogo>
  );
}

function AvisoSinGuardar({ hayPendientes }: Pick<PropiedadesAvisoInactividad, 'hayPendientes'>) {
  // Se mira al abrir: con el aviso encima, la pantalla no cambia.
  const [sinGuardar] = useState(hayPendientes);
  if (!sinGuardar) return null;
  return (
    <Aviso tono="advertencia" titulo="Tienes cambios sin guardar">
      <p>Toca «Seguir trabajando» y guárdalos.</p>
    </Aviso>
  );
}
