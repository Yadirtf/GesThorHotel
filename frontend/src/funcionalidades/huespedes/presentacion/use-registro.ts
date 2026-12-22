import { type SyntheticEvent, useState } from 'react';

import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { AutorizacionDatos, Huesped } from '../dominio/huespedes';
import {
  empezarCon,
  type HuespedEscrito,
  type PermisoEscrito,
  validarHuesped,
} from '../dominio/validar-huesped';
import { erroresDe } from './aviso-error-huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { useAccionHuesped, useNumeroBuscado } from './use-huespedes';

type Escrito = HuespedEscrito & PermisoEscrito;

/** El registro de un huésped: empieza con el número que se buscó. */
export function useRegistro(
  autorizacion: AutorizacionDatos,
  {
    alPendiente,
    alGuardar,
  }: {
    readonly alPendiente: (pendiente: boolean) => void;
    readonly alGuardar: (huesped: Huesped) => void;
  },
) {
  const casos = useCasosHuespedes();
  const buscado = useNumeroBuscado();
  // El mismo en cada intento: si se perdió la respuesta, reintentar no crea otra ficha.
  const [huespedId] = useState(() => crypto.randomUUID());
  const { olvidarRevision, marcar, cambiar, ...formulario } = useCamposFormulario<Escrito>({
    inicial: () => ({ ...empezarCon(buscado.leer()), canal: null, acepta: false }),
    validar: (escrito) => {
      const r = validarHuesped(escrito);
      return r.ok ? {} : r.error;
    },
    alPendiente,
  });
  const accion = useAccionHuesped((escrito: Escrito) =>
    casos.registrar(huespedId, escrito, autorizacion),
  );
  const poner = (cambio: Partial<Escrito>, campos: readonly string[]) => {
    cambiar((previo) => ({ ...previo, ...cambio }), campos);
  };
  return {
    ...formulario,
    accion,
    cambiar: poner,
    /** Dijo que no, o el texto cambió: hay que volver a preguntarle. */
    olvidarRespuesta: () => {
      buscado.poner('');
      poner({ acepta: false }, ['acepta']);
    },
    enviar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      olvidarRevision();
      accion.mutate(formulario.escrito, {
        onSuccess: (r) => {
          marcar(erroresDe(r));
          if (r.ok) {
            buscado.poner('');
            alGuardar(r.valor);
          }
          if (!r.ok && r.error.tipo === 'texto-viejo') poner({ acepta: false }, []);
        },
      });
    },
  };
}
