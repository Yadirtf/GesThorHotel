import { useMutation } from '@tanstack/react-query';

import { useRetoEntrada, useSesion } from '@/funcionalidades/sesion';
import { exito } from '@gesthor/dominio';

import { useCasosInvitacion } from './contexto-invitacion';

export interface Credenciales {
  readonly identificador: string;
  readonly contrasena: string;
}

export interface AccionesUnion {
  /** Se unió y ya entró. */
  readonly alEntrar: () => void;
  /** Se unió pero no pudo entrar sola: que entre a mano. */
  readonly alIrAEntrar: (identificador: string) => void;
  /** La contraseña no coincide: se borra para escribirla de nuevo. */
  readonly alNoCoincidir: () => void;
}

/**
 * Se une con la cuenta que ya tiene y entra de una vez, como quien crea una cuenta nueva. Prueba una
 * contraseña, así que cuenta en el tope de intentos de esa cuenta: pasado el tope, la API pide Turnstile y
 * el intento se repite solo en cuanto se resuelve, igual que al entrar (#170).
 */
export function useUnirse(token: string, credenciales: Credenciales, acciones: AccionesUnion) {
  const casos = useCasosInvitacion();
  const { entrar } = useSesion();
  const mutacion = useMutation({
    mutationFn: async (datos: Credenciales & { readonly verificacionHumana?: string }) => {
      const unida = await casos.aceptar({ tipo: 'existente', token, ...datos });
      if (!unida.ok) return unida;
      const { identificador, contrasena } = datos;
      const sesion = await entrar({ identificador, contrasena });
      // Si su rol pide el código del celular (#62), lo da en la pantalla de entrar.
      return exito(sesion.ok && sesion.valor.tipo === 'abierta');
    },
    onSuccess: (r, datos) => {
      if (r.ok && r.valor) acciones.alEntrar();
      else if (r.ok) acciones.alIrAEntrar(datos.identificador);
      else {
        reto.alFallar(r.error);
        if (r.error.tipo === 'credenciales') acciones.alNoCoincidir();
      }
    },
  });
  const reto = useRetoEntrada((verificacion) => {
    const datos = {
      identificador: credenciales.identificador.trim(),
      contrasena: credenciales.contrasena,
    };
    mutacion.mutate(verificacion ? { ...datos, verificacionHumana: verificacion } : datos);
  });
  return { mutacion, reto, ocupado: mutacion.isPending || reto.reto.esperando };
}
