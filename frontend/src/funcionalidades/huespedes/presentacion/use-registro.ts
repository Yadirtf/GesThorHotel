import { type SyntheticEvent, useState } from 'react';

import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { CedulaLeida } from '../dominio/cedula-leida';
import type { AutorizacionDatos, Huesped } from '../dominio/huespedes';
import {
  deLaCedula,
  empezarCon,
  type HuespedEscrito,
  type PermisoEscrito,
  validarHuesped,
} from '../dominio/validar-huesped';
import { erroresDe } from './aviso-error-huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { useAccionHuesped, useNumeroBuscado } from './use-huespedes';

type Escrito = HuespedEscrito & PermisoEscrito;

const TODOS = [
  ...['documento.tipo', 'documento.numero', 'nombres', 'apellidos', 'telefono'],
  ...['canal', 'acepta'],
];

const soloDe = (leida: CedulaLeida) => ({ ...empezarCon(''), ...deLaCedula(leida) });

/** El registro de un huésped: empieza con el número que se buscó o con la cédula que se leyó. */
export function useRegistro(
  autorizacion: AutorizacionDatos,
  {
    alPendiente,
    alGuardar,
    leida = null,
  }: {
    readonly alPendiente: (pendiente: boolean) => void;
    readonly alGuardar: (huesped: Huesped) => void;
    readonly leida?: CedulaLeida | null;
  },
) {
  const casos = useCasosHuespedes();
  const buscado = useNumeroBuscado();
  // El mismo en cada intento: si se perdió la respuesta, reintentar no crea otra ficha.
  const [huespedId] = useState(() => crypto.randomUUID());
  const { olvidarRevision, marcar, cambiar, ...formulario } = useCamposFormulario<Escrito>({
    inicial: () => ({
      ...(leida ? soloDe(leida) : empezarCon(buscado.leer())),
      ...{ canal: null, acepta: false },
    }),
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
    /** Lo leído manda, y su respuesta se le pregunta a la persona de esa cédula. */
    ponerCedula: (cedula: CedulaLeida, { desdeCero }: { readonly desdeCero: boolean }) => {
      const cambio = desdeCero ? { ...soloDe(cedula), canal: null } : deLaCedula(cedula);
      poner({ ...cambio, acepta: false }, TODOS);
    },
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
