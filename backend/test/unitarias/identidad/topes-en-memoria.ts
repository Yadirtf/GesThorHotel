import type { AccionVerificada } from '../../../src/compartido/aplicacion/puertos/verificador-humano';
import type { RepositorioTopes } from '../../../src/modulos/identidad/aplicacion/puertos/topes';
import { sumarIntento } from '../../../src/modulos/identidad/dominio/tope-correo';

/** Topes por correo en memoria, con la misma regla del dominio que aplica TopesPg. */
export const topesEnMemoria = (): RepositorioTopes & {
  mapa: Map<string, { intentos: number; ultimoIntento: Date }>;
} => {
  const mapa = new Map<string, { intentos: number; ultimoIntento: Date }>();
  return {
    mapa,
    contar(correo, ahora) {
      const intentos = sumarIntento(mapa.get(correo) ?? null, ahora);
      mapa.set(correo, { intentos, ultimoIntento: ahora });
      return Promise.resolve(intentos);
    },
    descontar(correo) {
      const previo = mapa.get(correo);
      if (previo && previo.intentos > 1)
        mapa.set(correo, { ...previo, intentos: previo.intentos - 1 });
      return Promise.resolve();
    },
  };
};

/** Turnstile falso: vale el token 'humano' para la acción esperada. Guarda cada llamada. */
export const verificadorFalso = () => {
  const llamadas: { token: string | null; ip: string; accion: AccionVerificada }[] = [];
  return {
    llamadas,
    verificar(token: string | null, ip: string, accion: AccionVerificada) {
      llamadas.push({ token, ip, accion });
      return Promise.resolve(token === 'humano');
    },
  };
};
