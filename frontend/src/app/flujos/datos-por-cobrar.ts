import { Dinero, exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, renderizarApp } from './app-falsa';
import { ABRIR, cajaAbierta, MIA, miCaja } from './datos-caja';
import { conCompanias, VIAJES } from './datos-companias';

// Datos de ejemplo de los flujos de lo que deben las empresas (#101, solo pruebas).
export const DEUDORAS = 'GET /api/v1/cartera';
export const ESTADO = 'GET /api/v1/cartera/{companiaId}';
export const PAGAR = 'POST /api/v1/cartera/{companiaId}/pagos';
export const ANULAR = 'POST /api/v1/cartera/{companiaId}/pagos/{pagoId}/anulacion';
export const RUTA = `/empresas/${VIAJES.companiaId}/cuenta`;
export const ADMINISTRADOR = [
  ...['companias.gestionar', 'cartera.ver', 'cartera.cobrar'],
  ...['folios.gestionar', 'folios.anular_pagos'],
];
export const DUENO = [...ADMINISTRADOR, 'companias.fiar', 'folios.anular_propios'];

const leer = (texto: string): Dinero => {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error(texto);
  return leido.valor;
};

interface Anotado {
  readonly id: string;
  readonly clase: string;
  readonly sedeId: string;
  readonly monto: string;
  readonly deshecho: object | null;
}
const anotado = (clase: string, cambio: object): Anotado => ({
  ...{ id: crypto.randomUUID(), clase, sedeId: 's1', monto: '100000.00' },
  ...{ registradoEn: '2026-12-23T16:02:00.000Z', porQuien: 'Laura Gómez', deshecho: null },
  ...cambio,
});
export const cuentaDe = (cambio: object = {}): Anotado =>
  anotado('cuenta', {
    ...{ reservaId: 'r1', numero: 1203, cuenta: 1, monto: '500000.00' },
    ...{ entrada: '2026-12-20', salida: '2026-12-22', ...cambio },
  });
export const pagoDe = (cambio: object = {}): Anotado =>
  anotado('pago', { medio: 'transferencia', enTuCaja: false, ...cambio });
export const retencionDe = (cambio: object = {}): Anotado =>
  anotado('retencion', { retencion: 'reteica', monto: '20000.00', ...cambio });
export const DESHECHO = {
  ...{ en: '2026-12-24T14:10:00.000Z', porQuien: 'Ana Gómez', motivo: 'repetido' },
};

/** El estado de cuenta como lo arma la API: el saldo sale de los renglones. */
export function estadoDe(renglones: readonly Anotado[], cambio: object = {}) {
  const suma = (de: readonly Anotado[]) =>
    de
      .filter((r) => !r.deshecho)
      .reduce(
        (total, r) =>
          r.clase === 'cuenta' ? total.sumar(leer(r.monto)) : total.restar(leer(r.monto)),
        Dinero.cero(),
      )
      .aTexto();
  return {
    ...{ companiaId: VIAJES.companiaId, razonSocial: VIAJES.razonSocial, nit: VIAJES.nit },
    ...{ archivada: false, credito: { plazoDias: 30, cupo: '1000000.00' } as object | null },
    ...{ saldo: suma(renglones), saldoEnSede: suma(renglones.filter((r) => r.sedeId === 's1')) },
    ...{ enOtrasSedes: '0.00', renglones, siguiente: null as string | null },
    ...cambio,
  };
}

const accesoCon = (permisos: readonly string[], sedes: readonly string[]) =>
  exito({
    ...{ miembroId: 'm1', esDueno: false },
    sedes: sedes.map((nombre, i) => ({
      ...{ sedeId: `s${i + 1}`, nombre, rol: 'administrador', permisos, modulos: [] },
    })),
  });

interface Opciones {
  readonly renglones?: readonly Anotado[];
  readonly permisos?: readonly string[];
  readonly sedes?: readonly string[];
  readonly estado?: object;
  readonly cajaCerrada?: boolean;
}
/** Una API que anota y anula de verdad, y no recibe dinero sin caja abierta. */
export function conDeuda(
  {
    renglones: iniciales = [cuentaDe()],
    permisos = ADMINISTRADOR,
    sedes = ['Centro'],
    estado = {},
    cajaCerrada = false,
  }: Opciones = {},
  cambio: Manejadores = {},
): Manejadores {
  let renglones = [...iniciales];
  let abierta = !cajaCerrada;
  const ahora = () => estadoDe(renglones, estado);
  const quedo = () => exito({ saldoEnSede: ahora().saldoEnSede });
  return {
    ...CON_SESION,
    ...conCompanias([VIAJES]),
    'GET /api/v1/mi-acceso': () => accesoCon(permisos, sedes),
    [DEUDORAS]: () => {
      const { companiaId, razonSocial, saldo } = ahora();
      return exito({ empresas: [{ companiaId, razonSocial, saldo }], hayMas: false });
    },
    [ESTADO]: () => exito(ahora()),
    [MIA]: () => exito(miCaja(abierta ? cajaAbierta() : null)),
    [ABRIR]: () => {
      abierta = true;
      return exito(miCaja(cajaAbierta()));
    },
    [PAGAR]: (cuerpo) => {
      const { clase, pagoId, monto, medio, retencion } = cuerpo as Record<string, string>;
      if (clase === 'pago' && !abierta) return error(409, 'folio.caja_cerrada');
      if (!renglones.some(({ id }) => id === pagoId)) {
        const nuevo = { id: pagoId, monto, porQuien: 'Ana Gómez' };
        renglones = [
          clase === 'pago'
            ? pagoDe({ ...nuevo, medio, enTuCaja: true })
            : retencionDe({ ...nuevo, retencion }),
          ...renglones,
        ];
      }
      return quedo();
    },
    [ANULAR]: (cuerpo, parametros) => {
      const { motivo } = cuerpo as { motivo: string };
      renglones = renglones.map((r) =>
        r.id === parametros?.pagoId ? { ...r, deshecho: { ...DESHECHO, motivo } } : r,
      );
      return quedo();
    },
    ...cambio,
  };
}
export const abrirEstado = (opciones?: Opciones, cambio?: Manejadores) =>
  renderizarApp(RUTA, conDeuda(opciones, cambio));
