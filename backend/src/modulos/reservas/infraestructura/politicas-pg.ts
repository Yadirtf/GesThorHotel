import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { RepositorioPoliticas } from '../aplicacion/puertos/politicas';
import { POLITICA_POR_DEFECTO, type PoliticaVigente } from '../dominio/politica-sede';

/** Políticas de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005): solo se insertan. */
export class RepositorioPoliticasPg implements RepositorioPoliticas {
  private readonly escrituras: EscriturasPorSede;

  constructor(private readonly ejecutor: EjecutorEmpresa) {
    // El mismo turno que las ventas: una reserva toma la política de antes o la nueva, nunca una a medias.
    this.escrituras = new EscriturasPorSede(ejecutor, 'reservas');
  }

  leer(contexto: ContextoEmpresa): Promise<PoliticaVigente> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, leerVigente);
  }

  cambiar(
    contexto: ContextoEmpresa,
    trabajo: Parameters<RepositorioPoliticas['cambiar']>[1],
  ): ReturnType<RepositorioPoliticas['cambiar']> {
    return this.escrituras.ejecutar(contexto, async (tx) =>
      trabajo(
        {
          guardar: (politica) => guardar(tx, politica),
          registrar: (evento) => registrarEventos(tx, [evento]),
        },
        await leerVigente(tx),
      ),
    );
  }
}

/**
 * La política que la reserva guarda al crearse (#80), con número de 1 en adelante. Si la sede nunca guardó una,
 * deja escritas las de por defecto: cambiar después la constante no toca lo ya reservado. Pide tener el turno de
 * reservas de la sede.
 */
export async function fijarPoliticaVigente(tx: Transaccion): Promise<PoliticaVigente> {
  const vigente = await leerVigente(tx);
  if (vigente.numero > 0) return vigente;
  const primera = { ...vigente, numero: 1 };
  await guardar(tx, primera);
  return primera;
}

async function leerVigente(tx: Transaccion): Promise<PoliticaVigente> {
  const { rows } = await tx.execute<PoliticaVigente & Record<string, unknown>>(sql`
    SELECT numero, to_char(hora_entrada, 'HH24:MI') AS "horaEntrada",
           to_char(hora_salida, 'HH24:MI') AS "horaSalida",
           dias_cancelacion_gratis AS "diasCancelacionGratis",
           recibe_ninos AS "recibeNinos", recibe_mascotas AS "recibeMascotas"
      FROM politicas_sede WHERE ${EN_SEDE} ORDER BY numero DESC LIMIT 1`);
  return rows[0] ?? { ...POLITICA_POR_DEFECTO, numero: 0 };
}

async function guardar(tx: Transaccion, p: PoliticaVigente): Promise<void> {
  await tx.execute(sql`
    INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida,
                                dias_cancelacion_gratis, recibe_ninos, recibe_mascotas)
    VALUES (${LLAVE_SEDE}, ${p.numero}, ${p.horaEntrada}, ${p.horaSalida},
            ${p.diasCancelacionGratis}, ${p.recibeNinos}, ${p.recibeMascotas})`);
}
