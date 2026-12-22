import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import type {
  Comparar,
  Hasheador,
} from '../../../src/modulos/identidad/aplicacion/puertos/hasheador';

export const hasheadorFalso = (): Hasheador & { ficticios: number; lleno: boolean } => {
  const h = {
    ficticios: 0,
    lleno: false,
    saturado: () => h.lleno,
    hashear: (c: string) => Promise.resolve(`h:${c}`),
    verificar: (hash: string, c: string) => Promise.resolve(hash === `h:${c}`),
    conCupo: <T>(trabajo: (comparar: Comparar) => Promise<T>): Promise<T> => {
      if (h.lleno) return Promise.reject(new ServicioSaturado(2));
      return trabajo((hash, c) => {
        if (hash === null) h.ficticios += 1;
        return hash === null ? Promise.resolve(false) : h.verificar(hash, c);
      });
    },
    compararSinCuenta: () => {
      h.ficticios += 1;
      return Promise.resolve();
    },
  };
  return h;
};
