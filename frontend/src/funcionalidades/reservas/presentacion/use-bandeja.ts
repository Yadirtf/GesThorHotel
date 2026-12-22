import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import { alResponder, enEspera, type Envio, esperaDe, reintentar } from '../dominio/bandeja';
import { useServicioReservas } from './contexto-reservas';
import { useEnMemoria } from './use-en-memoria';

const NINGUNO = (): readonly Envio[] => [];
/** Una reserva sin confirmar no caduca: solo se va al confirmarse, al descartarla o al cerrar la sesión. */
const SIN_CADUCAR = Infinity;

/** Las reservas pedidas en esta sede que aún no se confirman, y lo que se puede hacer con ellas. */
export function useBandeja(sedeId: string) {
  const [envios, cambiar] = useEnMemoria(`bandeja/${sedeId}`, NINGUNO, SIN_CADUCAR);
  const quitar = useCallback(
    (reservaId: string) => {
      cambiar((previos) => previos.filter(({ pedido }) => pedido.reservaId !== reservaId));
    },
    [cambiar],
  );
  return {
    envios,
    cambiar,
    quitar,
    agregar: (envio: Envio) => {
      cambiar((previos) => [
        // La que ya se confirmó dejó de ser noticia.
        ...previos.filter(({ estado }) => estado.fase !== 'quedo'),
        envio,
      ]);
    },
    olvidarConfirmadas: useCallback(() => {
      cambiar((previos) =>
        previos.some(({ estado }) => estado.fase === 'quedo')
          ? previos.filter(({ estado }) => estado.fase !== 'quedo')
          : previos,
      );
    }, [cambiar]),
    reintentar: useCallback(() => {
      cambiar((previos) => previos.map(reintentar));
    }, [cambiar]),
  };
}

/**
 * Manda lo que haya en la bandeja e insiste mientras no haya respuesta. Va una sola vez, en la raíz, para que cambiar
 * de pantalla no lo detenga; solo con la sede donde se pidió, que es la que viaja en la petición.
 */
export function useEnvios(sedeId: string) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const { envios, cambiar, reintentar: insistir } = useBandeja(sedeId);
  const enCurso = useRef(new Set<string>());

  useEffect(() => {
    for (const { estado, pedido } of envios) {
      if (estado.fase !== 'enviando' || enCurso.current.has(pedido.reservaId)) continue;
      enCurso.current.add(pedido.reservaId);
      void servicio.crear(pedido).then((r) => {
        enCurso.current.delete(pedido.reservaId);
        cambiar((previos) =>
          previos.map((e) => (e.pedido.reservaId === pedido.reservaId ? alResponder(e, r) : e)),
        );
        if (r.ok) void consultas.invalidateQueries({ queryKey: ['reservas'] });
      });
    }
  }, [envios, servicio, cambiar, consultas]);

  useEffect(() => {
    const esperas = envios.flatMap((envio) => esperaDe(envio) ?? []);
    if (esperas.length === 0) return;
    const alarma = window.setTimeout(insistir, Math.min(...esperas));
    return () => {
      window.clearTimeout(alarma);
    };
  }, [envios, insistir]);

  useEffect(() => {
    window.addEventListener('online', insistir);
    return () => {
      window.removeEventListener('online', insistir);
    };
  }, [insistir]);

  const pendientes = envios.some(enEspera);
  useEffect(() => {
    if (!pendientes) return;
    const alCerrar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
    };
    window.addEventListener('beforeunload', alCerrar);
    return () => {
      window.removeEventListener('beforeunload', alCerrar);
    };
  }, [pendientes]);
  return { envios, pendientes };
}
