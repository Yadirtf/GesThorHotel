import { LIMITES_OFERTA } from '@gesthor/catalogo';
import { z } from 'zod';
import type { Borrador, OfertaPublicada } from '../aplicacion/puertos/ofertas';

const pesos = (ejemplo: string) =>
  z.string({ error: 'Escribe el valor' }).max(20, { error: 'Escribe el valor' }).meta({
    description: 'Pesos al mes, sin IVA ni centavos',
    example: ejemplo,
  });
const texto = (error: string, { maximo }: { readonly maximo: number }) =>
  z.string({ error }).max(maximo * 10, { error });
const modulo = z.string({ error: 'Elige un módulo' }).max(60, { error: 'Elige un módulo' });

/** Forma y tamaños. Los límites y los nombres repetidos los revisa el catálogo, con su mensaje por campo. */
const oferta = {
  planes: z
    .array(
      z.strictObject({
        planId: z.uuid({ error: 'Id inválido' }).toLowerCase(),
        nombre: texto('Escribe el nombre del plan', LIMITES_OFERTA.nombre),
        frase: texto('Escribe la frase', LIMITES_OFERTA.frase),
        precioHabitacion: pesos('6000.00'),
        minimoSede: pesos('99000.00'),
        modulos: z
          .array(modulo, { error: 'Elige los módulos' })
          .max(60, { error: 'Son demasiados' }),
        recomendado: z.boolean({ error: 'Di si lo recomiendas' }),
      }),
      { error: 'Faltan los planes' },
    )
    .max(20, { error: `Caben hasta ${LIMITES_OFERTA.planes} planes` }),
  sueltos: z
    .array(z.strictObject({ modulo, precio: pesos('39000.00') }), { error: 'Faltan los módulos' })
    .max(60, { error: 'Son demasiados' })
    .describe('Módulos que se venden aparte del plan, por sede'),
};
const revision = z
  .int({ error: 'Vuelve a cargar los planes' })
  .positive({ error: 'Vuelve a cargar los planes' })
  .max(2_147_483_646, { error: 'Vuelve a cargar los planes' })
  .describe('La del borrador que se leyó: si ya no es la misma, no se guarda');

export const esquemaGuardarOferta = z.strictObject({ revision, ...oferta });
export type CuerpoGuardarOferta = z.output<typeof esquemaGuardarOferta>;
export const esquemaPublicarOferta = z.strictObject({ revision });
export type CuerpoPublicarOferta = z.output<typeof esquemaPublicarOferta>;

export const esquemaRevision = z.object({ revision }).meta({ id: 'RevisionOferta' });
export const esquemaPublicacion = z
  .object({ numero: z.int().describe('Número de la publicación') })
  .meta({ id: 'PublicacionOferta' });

const publicada = z.object({
  numero: z.int(),
  publicadaEn: z.iso.datetime(),
  ...oferta,
});
export const esquemaOferta = publicada.meta({ id: 'Oferta' });
export type RespuestaOferta = z.output<typeof esquemaOferta>;

export const esquemaOfertaConsola = z
  .object({
    borrador: z.object({ revision, ...oferta }),
    publicada: publicada.extend({ revision }).nullable(),
  })
  .meta({ id: 'OfertaConsola' });
export type RespuestaOfertaConsola = z.output<typeof esquemaOfertaConsola>;

const contenido = ({ planes, sueltos }: Pick<Borrador, 'planes' | 'sueltos'>) => ({
  planes: planes.map((p) => ({ ...p, modulos: [...p.modulos] })),
  sueltos: [...sueltos],
});

/** Sin la revisión: a quien mira los precios no le importa cuántas veces se editaron. */
export const aOferta = (o: OfertaPublicada): RespuestaOferta => ({
  numero: o.numero,
  publicadaEn: o.publicadaEn.toISOString(),
  ...contenido(o),
});

export const aConsola = ({
  borrador,
  publicada: vigente,
}: {
  readonly borrador: Borrador;
  readonly publicada: OfertaPublicada | null;
}): RespuestaOfertaConsola => ({
  borrador: { revision: borrador.revision, ...contenido(borrador) },
  publicada: vigente && { ...aOferta(vigente), revision: vigente.revision },
});
