import type { OfertaEscrita } from '@gesthor/catalogo';
import { type SQL, sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';
import type {
  OfertaParaEditar,
  OfertaPublicada,
  RepositorioOfertas,
  ResultadoEscritura,
} from '../aplicacion/puertos/ofertas';

interface Fila extends Record<string, unknown> {
  numero: number;
  revision: number;
  publicada_en: string | null;
  planes: OfertaEscrita['planes'];
  sueltos: OfertaEscrita['sueltos'];
}
const VIGENTE = sql`o.numero = (SELECT max(numero) FROM plataforma.ofertas WHERE numero > 0)`;
const SIN_CONTEXTO = { cuentaId: null, empresaId: null };

/**
 * La oferta de planes (#219) con gesthor_app: lee las tablas y escribe solo por las funciones de la base, que vuelven a
 * comprobar que la sesión sea de un operador.
 */
export class OfertasPg implements RepositorioOfertas {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async vigente(): Promise<OfertaPublicada | null> {
    const [fila] = await this.leer(VIGENTE);
    return fila ? aPublicada(fila) : null;
  }

  async paraEditar(): Promise<OfertaParaEditar> {
    const [cero, publicada] = await this.leer(sql`o.numero = 0 OR ${VIGENTE}`);
    if (cero?.numero !== 0) throw new Error('Falta el borrador de la oferta (migración 0031)');
    const { revision, planes, sueltos } = cero;
    return {
      borrador: { revision, planes, sueltos },
      publicada: publicada ? aPublicada(publicada) : null,
    };
  }

  guardar(sesion: SesionDeOperador, revision: number, oferta: OfertaEscrita) {
    return this.escribir(
      'guardar_oferta',
      sesion,
      sql`plataforma.guardar_oferta(${sesion.sesionId}::uuid, ${revision}, ${JSON.stringify(oferta)}::jsonb)`,
    );
  }

  publicar(sesion: SesionDeOperador, revision: number) {
    return this.escribir(
      'publicar_oferta',
      sesion,
      sql`plataforma.publicar_oferta(${sesion.sesionId}::uuid, ${revision})`,
    );
  }

  /** En una sola consulta: planes y precios son siempre de la misma revisión. */
  private leer(cual: SQL): Promise<readonly Fila[]> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<Fila>(sql`
        SELECT o.numero, o.revision, o.publicada_en,
               (SELECT coalesce(json_agg(json_build_object('planId', p.plan_id, 'nombre', p.nombre, 'frase', p.frase,
                         'precioHabitacion', p.precio_habitacion::text, 'minimoSede', p.minimo_sede::text,
                         'modulos', p.modulos, 'recomendado', p.recomendado) ORDER BY p.orden), '[]')
                  FROM plataforma.oferta_planes p WHERE p.numero = o.numero) AS planes,
               (SELECT coalesce(json_agg(json_build_object('modulo', s.modulo, 'precio', s.precio::text)
                         ORDER BY s.modulo), '[]')
                  FROM plataforma.oferta_sueltos s WHERE s.numero = o.numero) AS sueltos
          FROM plataforma.ofertas o WHERE ${cual} ORDER BY o.numero`);
      return rows;
    });
  }

  private async escribir(
    funcion: string,
    { cuentaId, empresaId }: SesionDeOperador,
    llamada: SQL,
  ): Promise<ResultadoEscritura> {
    try {
      const { rows } = await this.ejecutor.ejecutar({ cuentaId, empresaId }, (tx) =>
        tx.execute<{ resultado: number | null }>(sql`SELECT ${llamada} AS resultado`),
      );
      return rows[0]?.resultado ?? 'cambio';
    } catch (causa) {
      if (esRechazoDe(funcion, causa)) return 'sin-permiso';
      throw causa;
    }
  }
}

function aPublicada({ numero, revision, planes, sueltos, publicada_en }: Fila): OfertaPublicada {
  if (publicada_en === null) throw new Error(`La oferta ${numero} no tiene fecha de publicación`);
  return { numero, revision, planes, sueltos, publicadaEn: new Date(publicada_en) };
}
