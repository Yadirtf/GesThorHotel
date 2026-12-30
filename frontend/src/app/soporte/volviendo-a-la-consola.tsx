import { useMutation } from '@tanstack/react-query';
import { type RouterHistory, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Pagina } from '@/compartido/ui/pagina';
import { useSesion } from '@/funcionalidades/sesion';
import { type MotivoFin, useSoporte } from '@/funcionalidades/soporte';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Por qué terminó la visita de soporte. Va en el historial, nunca en la URL. */
    soporteTermino?: MotivoFin;
  }
}

type Saliendo = Extract<ReturnType<typeof useSoporte>['visita'], { estado: 'saliendo' }>;

/** Las pantallas miradas quedan detrás: con «Atrás» se abrirían otra vez, ya con el hotel propio. */
const deshacerCamino = (historial: RouterHistory, desde: number | null) =>
  new Promise<void>((listo) => {
    const pasos = desde === null ? 0 : desde - historial.location.state.__TSR_index;
    // Una entrada ajena al enrutador no trae posición: go(NaN) recargaría la página.
    if (!(pasos < 0)) {
      listo();
      return;
    }
    const seguir = () => {
      dejar();
      clearTimeout(tope);
      listo();
    };
    const dejar = historial.subscribe(seguir);
    const tope = setTimeout(seguir, 1000);
    historial.go(pasos, { ignoreBlocker: true });
  });

/** Ya no se lee nada del hotel. Cierra el acceso, si aún sirve, y lleva a la ficha del cliente. */
export function VolviendoALaConsola({ visita }: { readonly visita: Saliendo }) {
  const { accesoId, hotelId, desde, motivo } = visita;
  const { cerrar, olvidar } = useSoporte();
  const { sesion } = useSesion();
  const navegar = useNavigate();
  const enrutador = useRouter();
  const { mutate: volver, data: cerrado } = useMutation({
    mutationFn: async () => {
      const sigueAbierto = motivo === 'salio' || motivo === 'recargo';
      const cierre = sigueAbierto ? await cerrar(accesoId) : 'cerrado';
      if (cierre === 'sin-red') return false;
      await deshacerCamino(enrutador.history, desde);
      await navegar({
        to: '/consola/clientes/$hotelId',
        params: { hotelId },
        state: { soporteTermino: cierre === 'sin-saber' ? 'sin-cerrar' : motivo },
        replace: true,
        ignoreBlocker: true,
      });
      olvidar();
      return true;
    },
    // Sin señal también se intenta: así se sabe y se puede reintentar.
    networkMode: 'always',
  });
  const sinRed = cerrado === false;

  const { estado } = sesion;
  const sinSenal = estado === 'anonima' && sesion.sinComprobar !== undefined;
  useEffect(() => {
    // Al recargar, primero se recupera la sesión: con ella se cierra el acceso. Si terminó, el acceso murió con ella.
    if (estado === 'activa') volver();
    else if (estado === 'anonima' && !sinSenal) olvidar();
  }, [estado, sinSenal, volver, olvidar]);

  return (
    <Pagina>
      {sinRed || sinSenal ? (
        <EstadoVacio
          nivel={1}
          icono="alerta"
          titulo="No hay conexión"
          descripcion={`Ya no estás viendo ${visita.hotel ? `a ${visita.hotel}` : 'al hotel'}. Revisa tu internet para volver a la consola.`}
          accion={
            // Sin sesión todavía, la app sigue intentando sola.
            sinRed ? (
              <Boton
                onClick={() => {
                  volver();
                }}
              >
                Reintentar
              </Boton>
            ) : undefined
          }
        />
      ) : (
        <p role="status" className="py-12 text-center text-texto-suave">
          Volviendo a la consola…
        </p>
      )}
    </Pagina>
  );
}
