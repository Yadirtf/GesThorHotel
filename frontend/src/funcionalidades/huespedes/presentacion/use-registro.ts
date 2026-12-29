import { type SyntheticEvent, useState } from 'react';

import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import type { DocumentoLeido } from '../dominio/documento-leido';
import type { AutorizacionDatos, Huesped } from '../dominio/huespedes';
import {
  deLoLeido,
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

const soloDe = (leida: DocumentoLeido) => ({ ...empezarCon(''), ...deLoLeido(leida) });

/** Lo que cambia al leer un documento. Su respuesta se le vuelve a preguntar. */
function cambioDe(leido: DocumentoLeido, previo: Escrito, desdeCero: boolean): Partial<Escrito> {
  if (desdeCero) return { ...soloDe(leido), canal: null, acepta: false };
  const cambio = { ...deLoLeido(leido), acepta: false };
  if (!leido.deFranja) return cambio;
  // Lo escrito es de la misma persona y puede traer las tildes que a la franja le faltan.
  return {
    ...cambio,
    nombres: previo.nombres.trim() || leido.nombres,
    apellidos: previo.apellidos.trim() || leido.apellidos,
  };
}

/** El registro de un huésped: empieza con el número que se buscó o con el documento que se leyó. */
export function useRegistro(
  autorizacion: AutorizacionDatos,
  {
    alPendiente,
    alGuardar,
    leida = null,
  }: {
    readonly alPendiente: (pendiente: boolean) => void;
    readonly alGuardar: (huesped: Huesped) => void;
    readonly leida?: DocumentoLeido | null;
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
    /** Lo leído manda, y su respuesta se le pregunta a la persona de ese documento. */
    ponerLeido: (leido: DocumentoLeido, { desdeCero }: { readonly desdeCero: boolean }) => {
      cambiar((previo) => ({ ...previo, ...cambioDe(leido, previo, desdeCero) }), TODOS);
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
