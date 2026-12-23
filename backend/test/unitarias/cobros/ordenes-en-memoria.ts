import { CATALOGO_VIGENTE, leerOferta } from '@gesthor/catalogo';
import { fechaEn } from '@gesthor/dominio';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type { RepositorioOrdenes } from '../../../src/modulos/cobros/aplicacion/puertos/ordenes';
import type { Pasarela } from '../../../src/modulos/cobros/aplicacion/puertos/pasarela';
import type { Venta } from '../../../src/modulos/cobros/aplicacion/puertos/venta';
import type { Orden, Pago } from '../../../src/modulos/cobros/dominio/orden';
import type { ModoPago, Transaccion } from '../../../src/modulos/cobros/dominio/pago';
import { ESENCIAL } from '../oferta-en-memoria';

/** Órdenes en memoria, una lista por empresa. */
export function ordenesEnMemoria() {
  const ordenes = new Map<string, Orden>();
  const eventos: EventoDominio[] = [];
  const llave = (empresaId: string, ordenId: string) => `${empresaId}/${ordenId}`;
  const repositorio: RepositorioOrdenes = {
    crear: ({ empresaId }, nueva) => {
      const cual = llave(empresaId, nueva.ordenId);
      const orden = ordenes.get(cual) ?? {
        ...nueva,
        planNombre: ESENCIAL.nombre,
        total: nueva.subtotal.sumar(nueva.iva),
        estado: 'pendiente',
        modulosDelPlan: ESENCIAL.modulos,
        vigencia: null,
        pagos: [],
      };
      ordenes.set(cual, orden);
      return Promise.resolve(orden);
    },
    leer: ({ empresaId }, ordenId) =>
      Promise.resolve(ordenes.get(llave(empresaId, ordenId)) ?? null),
    cambiar: async ({ empresaId }, ordenId, trabajo) => {
      const cual = llave(empresaId, ordenId);
      const orden = ordenes.get(cual);
      if (!orden) return null;
      const poner = (cambios: Partial<Orden>) => {
        const actual = ordenes.get(cual);
        if (actual) ordenes.set(cual, { ...actual, ...cambios });
        return Promise.resolve();
      };
      const pagos = (): readonly Pago[] => ordenes.get(cual)?.pagos ?? [];
      return trabajo({
        orden,
        otras: (modo, ahora) => {
          const otras = [...ordenes].filter(([k]) => k.startsWith(`${empresaId}/`) && k !== cual);
          const viva = (p: Pago) =>
            p.modo === modo &&
            (p.estado === 'pendiente' || (p.estado === 'creado' && p.venceEn > ahora));
          const hoy = fechaEn(ahora, 'America/Bogota');
          return Promise.resolve({
            conPlan:
              modo === 'real' &&
              otras.some(([, o]) => o.estado === 'pagada' && (o.vigencia?.hasta ?? '') > hoy),
            conPagoVivo: otras.some(([, o]) => o.estado === 'pendiente' && o.pagos.some(viva)),
          });
        },
        abrirPago: ({ referencia, modo, venceEn }) =>
          poner({
            pagos: [
              { referencia, modo, venceEn, estado: 'creado', transaccionId: null },
              ...pagos(),
            ],
          }),
        resolverPago: ({ referencia, estado, id }) =>
          poner({
            pagos: pagos().map((p) =>
              p.referencia === referencia ? { ...p, estado, transaccionId: id } : p,
            ),
          }),
        cambiarEstado: (estado, vigencia) => poner({ estado, vigencia }),
        registrar: (evento) => {
          eventos.push(evento);
          return Promise.resolve();
        },
      });
    },
  };
  return { repositorio, ordenes, eventos };
}

/** La oferta con solo el plan Esencial. `numero` null: nada publicado. */
export function ventaDe(estado: { numero: number | null }): Venta {
  const leida = leerOferta(CATALOGO_VIGENTE, { planes: [ESENCIAL], sueltos: [] });
  if (!leida.ok) throw new Error('La oferta de prueba no se lee');
  const oferta = leida.valor;
  return {
    vigente: () =>
      Promise.resolve(estado.numero === null ? null : { numero: estado.numero, oferta }),
  };
}

/** La pasarela responde lo que la prueba haya puesto. */
export function pasarelaFalsa(modo: ModoPago = 'prueba') {
  const transacciones = new Map<string, Transaccion>();
  const estado = { caida: false, consultas: 0 };
  const pasarela: Pasarela = {
    modo,
    consultar: (id) => {
      estado.consultas += 1;
      return estado.caida
        ? Promise.reject(new Error('sin respuesta'))
        : Promise.resolve(transacciones.get(id) ?? null);
    },
    enlazar: ({ referencia, venceEn }) => ({
      enlace: `https://checkout.wompi.co/p/?reference=${referencia}`,
      venceEn,
    }),
  };
  return { pasarela, transacciones, estado };
}
