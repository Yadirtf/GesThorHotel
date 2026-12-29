import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ErrorLimpieza } from '../dominio/estado-limpieza';
import type { Marca } from '../dominio/marcas';
import type { TareaPropia } from '../dominio/reparto';
import { crearColaMarcas } from './cola-marcas';

// Un celular y una API de mentira para las pruebas de la cola (solo pruebas).
type Tipo = ErrorLimpieza['tipo'] | null;
const ANA = { sedeId: 's1', miembroId: 'ana' };
const tarea = (numero: string): TareaPropia => ({
  ...{ habitacionId: `h${numero}`, numero, pisoId: null, estado: 'sucia' },
  ...{ situacion: null, yaSalio: false, cambioId: null },
});

/** Lo guardado se comparte: dos colas sobre el mismo son dos pestañas. */
export function celular({ sirve = true, turnoLibre = true } = {}) {
  const guardadas = new Map<string, Marca>();
  return {
    guardadas,
    almacen: {
      leer: () => Promise.resolve(sirve ? [...guardadas.values()] : null),
      cambiar: (quitar: readonly string[], poner: Marca | null) => {
        if (!sirve) return Promise.resolve(false);
        for (const id of quitar) guardadas.delete(id);
        if (poner) guardadas.set(poner.id, poner);
        return Promise.resolve(true);
      },
      intentar: (marca: Marca) => {
        if (!sirve) return Promise.resolve(null);
        const esta = guardadas.has(marca.id);
        if (esta) guardadas.set(marca.id, marca);
        return Promise.resolve(esta);
      },
      retirar: (id: string) => {
        if (!sirve) return Promise.resolve(null);
        const libre = guardadas.get(id)?.intentada === false;
        if (libre) guardadas.delete(id);
        return Promise.resolve(libre);
      },
      enTurno: async (trabajo: () => Promise<void>) => {
        if (turnoLibre) await trabajo();
      },
    },
  };
}

export function preparar(
  como: (marca: Marca) => Tipo = () => null,
  aparato = celular(),
  prefijo = 'id',
) {
  const mandadas: Marca[] = [];
  const activa = { sedeId: 's1' };
  const veces = { leida: 0 };
  let ids = 0;
  const cola = crearColaMarcas({
    almacen: aparato.almacen,
    mandar: (marca): Promise<Resultado<undefined, ErrorLimpieza>> => {
      mandadas.push(marca);
      const tipo = como(marca);
      return Promise.resolve(tipo ? fallo({ tipo }) : exito(undefined));
    },
    esDeAhora: ({ sedeId }) => sedeId === activa.sedeId,
    ahora: () => 1_000,
    nuevoId: () => `${prefijo}${(ids += 1)}`,
  });
  const marcar = (numero: string, nuevo: Marca['nuevo'] = 'limpia', quien = ANA) =>
    cola.marcar({ ...quien, tarea: tarea(numero), nuevo, fecha: '2026-12-23' });
  const cambio = new AbortController();
  const enviar = (quien = ANA) =>
    cola.enviar({
      ...{ quien, senal: cambio.signal, alAplicar: () => Promise.resolve() },
      alRechazar: () => {
        veces.leida += 1;
        return Promise.resolve();
      },
    });
  return { cola, mandadas, marcar, enviar, cambio, activa, veces, ...aparato };
}
export const numeros = (marcas: readonly Marca[]) => marcas.map((m) => m.numero);
