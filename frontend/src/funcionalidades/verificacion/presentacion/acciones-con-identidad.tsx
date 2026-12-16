import type { CambioCelular, Identidad } from '../dominio/verificacion';
import { useCasosVerificacion } from './contexto-verificacion';
import { DialogoIdentidad } from './dialogo-identidad';
import { useAccionVerificacion } from './use-verificacion';

/** Qué pidió la persona desde Tu cuenta; las dos piden confirmar que es ella. */
export type Pedido = 'codigos' | 'cambio';

const TEXTOS: Readonly<Record<Pedido, { titulo: string; descripcion: string; boton: string }>> = {
  codigos: {
    titulo: 'Confirma que eres tú',
    descripcion:
      'Vas a generar 10 códigos de recuperación nuevos. Los que tienes ahora dejarán de servir.',
    boton: 'Generar códigos',
  },
  cambio: {
    titulo: 'Confirma que eres tú',
    descripcion:
      'Para cambiar de celular escribe tu contraseña y el código de tu celular actual. Si ya no lo tienes, usa un código de recuperación.',
    boton: 'Continuar',
  },
};

export interface PropiedadesAccionesConIdentidad {
  readonly pedido: Pedido | null;
  readonly alCerrar: () => void;
  readonly alCodigos: (codigos: readonly string[]) => void;
  readonly alCambio: (cambio: CambioCelular) => void;
}

/** El diálogo «Confirma que eres tú» y lo que pasa al confirmar cada pedido (#176). */
export function AccionesConIdentidad({
  pedido,
  alCerrar,
  alCodigos,
  alCambio,
}: PropiedadesAccionesConIdentidad) {
  const casos = useCasosVerificacion();
  const codigos = useAccionVerificacion((i: Identidad) => casos.regenerarCodigos(i));
  const cambio = useAccionVerificacion((i: Identidad) => casos.iniciarCambio(i));
  const accion = pedido === 'cambio' ? cambio : codigos;
  const error = accion.data?.ok === false ? accion.data.error : null;
  const textos = TEXTOS[pedido ?? 'codigos'];
  const cerrar = () => {
    codigos.reset();
    cambio.reset();
    alCerrar();
  };
  const confirmar = (identidad: Identidad) => {
    if (pedido === 'cambio') {
      cambio.mutate(identidad, {
        onSuccess: (r) => {
          if (!r.ok) return;
          cerrar();
          alCambio(r.valor);
        },
      });
    } else {
      codigos.mutate(identidad, {
        onSuccess: (r) => {
          if (!r.ok) return;
          cerrar();
          alCodigos(r.valor);
        },
      });
    }
  };
  return (
    <DialogoIdentidad
      // Cada pedido empieza con el formulario vacío.
      key={pedido ?? 'cerrado'}
      abierto={pedido !== null}
      {...textos}
      cargando={accion.isPending}
      error={error}
      alConfirmar={confirmar}
      alCancelar={cerrar}
    />
  );
}
