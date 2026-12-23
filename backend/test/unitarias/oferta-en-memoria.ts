import type { OfertaEscrita } from '@gesthor/catalogo';
import type {
  OfertaPublicada,
  RepositorioOfertas,
} from '../../src/modulos/oferta/aplicacion/puertos/ofertas';

export const ESENCIAL = {
  planId: 'aaaaaaaa-0000-4000-8000-000000000001',
  nombre: 'Esencial',
  frase: 'Lo de siempre',
  precioHabitacion: '6000.00',
  minimoSede: '99000.00',
  modulos: [] as string[],
  recomendado: true,
};
export const CON_FACTURA = {
  ...ESENCIAL,
  planId: 'aaaaaaaa-0000-4000-8000-000000000002',
  nombre: 'Con factura',
  modulos: ['facturacion-electronica'],
  recomendado: false,
};

/** La oferta de planes en memoria, con las mismas reglas de revisión que las funciones de la base. */
export function ofertasEnMemoria(inicial: OfertaEscrita = { planes: [ESENCIAL], sueltos: [] }) {
  let borrador = { revision: 1, ...inicial };
  const publicadas: OfertaPublicada[] = [];
  const repositorio: RepositorioOfertas = {
    vigente: () => Promise.resolve(publicadas.at(-1) ?? null),
    paraEditar: () => Promise.resolve({ borrador, publicada: publicadas.at(-1) ?? null }),
    guardar: (_sesion, revision, oferta) => {
      if (revision !== borrador.revision) return Promise.resolve('cambio');
      borrador = { revision: revision + 1, ...oferta };
      return Promise.resolve(borrador.revision);
    },
    publicar: (_sesion, revision) => {
      if (revision !== borrador.revision) return Promise.resolve('cambio');
      const previa = publicadas.find((p) => p.revision === revision);
      if (previa) return Promise.resolve(previa.numero);
      const numero = publicadas.length + 1;
      publicadas.push({ ...borrador, numero, publicadaEn: new Date('2026-12-23T15:00:00Z') });
      return Promise.resolve(numero);
    },
  };
  return { repositorio, publicadas };
}
