import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import { AbrirCaja } from '../../../src/modulos/folios/aplicacion/abrir-caja';
import { CerrarCaja } from '../../../src/modulos/folios/aplicacion/cerrar-caja';
import { ConsultarCaja } from '../../../src/modulos/folios/aplicacion/consultar-caja';
import type { RepositorioCaja } from '../../../src/modulos/folios/aplicacion/puertos/caja';
import { type PorMedio, porMedio } from '../../../src/modulos/folios/dominio/arqueo';
import type { Medio } from '../../../src/modulos/folios/dominio/movimiento';
import type { TurnoCaja } from '../../../src/modulos/folios/dominio/turno-caja';
import { pesos } from './folios-en-memoria';

export const montos = (de: Partial<Record<Medio, bigint>> = {}): PorMedio =>
  porMedio((medio) => pesos(de[medio] ?? 0n));

/** Las cajas de una sede en memoria. `recibido` es lo que la base sumaría de sus pagos. */
export function cajaEnMemoria(
  personas: readonly { miembroId: string; cuentaId: string; nombre: string }[],
  ahora = '2026-12-22T17:00:00.000Z',
) {
  const turnos = new Map<string, TurnoCaja>();
  const recibido = new Map<string, PorMedio>();
  const eventos: EventoDominio[] = [];
  const estado = { usuario: '', ahora };
  const reloj = { ahora: () => new Date(estado.ahora) };
  const con = (turno: TurnoCaja) => ({ turno, recibido: recibido.get(turno.id) ?? montos() });
  const uno = (id: string) => {
    const turno = turnos.get(id);
    return Promise.resolve(turno ? con(turno) : null);
  };
  const abiertos = () => [...turnos.values()].filter((t) => !t.cierre);
  const repositorio: RepositorioCaja = {
    abiertos: () => Promise.resolve(abiertos()),
    uno: (_, id) => uno(id),
    listar: (_, { estado: cual, de, cuantos }) =>
      Promise.resolve(
        [...turnos.values()]
          .filter((t) => (cual === 'abiertas') === !t.cierre && (!de || t.abiertoPor === de))
          .slice(0, cuantos)
          .map(con),
      ),
    cambiar: (contexto, trabajo) => {
      estado.usuario = contexto.usuarioId;
      return trabajo({
        turno: uno,
        abierto: (cuentaId) =>
          Promise.resolve(abiertos().find((t) => t.abiertoPor === cuentaId) ?? null),
        abrir: (id, base) => {
          const turno = { id, base, abiertoPor: contexto.usuarioId, abiertoEn: reloj.ahora() };
          return Promise.resolve(void turnos.set(id, { ...turno, cierre: null }));
        },
        cerrar: (id, renglones) => {
          const cierre = { cerradoPor: contexto.usuarioId, cerradoEn: reloj.ahora(), renglones };
          return Promise.resolve(void turnos.set(id, { ...turnos.get(id)!, cierre }));
        },
        registrar: (evento) => Promise.resolve(void eventos.push(evento)),
      });
    },
  };
  const equipo = { leer: () => Promise.resolve({ personas }) };
  return {
    ...{ turnos, recibido, eventos, estado },
    abrir: new AbrirCaja(repositorio, reloj),
    cerrar: new CerrarCaja(repositorio, equipo, reloj),
    consultar: new ConsultarCaja(repositorio, equipo),
  };
}
