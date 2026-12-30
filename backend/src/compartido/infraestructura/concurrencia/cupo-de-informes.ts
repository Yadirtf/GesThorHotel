import { type OpcionesSemaforo, Semaforo } from './semaforo';
import { SemaforoPorLlave } from './semaforo-por-llave';

const EN_TOTAL: OpcionesSemaforo = { maximo: 2, enEspera: 60, esperaMs: 10_000 };
/** Los de un hotel van uno tras otro: así no llena la fila de los demás. */
const POR_EMPRESA: OpcionesSemaforo = { ...EN_TOTAL, maximo: 1 };

const total = new Semaforo(EN_TOTAL);
const porEmpresa = new SemaforoPorLlave(POR_EMPRESA);

/**
 * Un informe cuesta más que vender: en cada proceso se calculan pocos a la vez, sean del que sean, para que siempre
 * queden conexiones libres para recepción (ADR-0043).
 */
export const conCupoDeInformes = <T>(empresaId: string, trabajo: () => Promise<T>): Promise<T> =>
  porEmpresa.ejecutar(empresaId, () => total.ejecutar(trabajo));
