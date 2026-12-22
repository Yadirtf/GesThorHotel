import { randomUUID } from 'node:crypto';
import { type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { crearContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CuentaDueno } from '../aplicacion/puertos/preparador-cuenta';
import type {
  ErrorGuardarRegistro,
  IdsRegistro,
  RepositorioRegistro,
} from '../aplicacion/puertos/repositorio-registro';
import type { EmpresaYSede } from '../dominio/solicitud-registro';

// Restricciones de la migración 0003 que delatan un NIT o un correo ya registrados.
const RESTRICCION_NIT_UNICO = 'nits_registrados_unico';
const RESTRICCION_CORREO_UNICO = 'cuentas_correo_unico';

/**
 * Registro en PostgreSQL. Los ids se generan aquí para fijar el contexto antes de insertar: así cada fila
 * pasa el WITH CHECK de RLS como cualquier escritura de la empresa (ADR-0005), y la cuenta del dueño es
 * el usuario del contexto, como exige plataforma.crear_cuenta.
 */
export class RepositorioRegistroPg implements RepositorioRegistro {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  async guardar(
    empresa: EmpresaYSede,
    dueno: CuentaDueno,
  ): Promise<Resultado<IdsRegistro, ErrorGuardarRegistro>> {
    const ids: IdsRegistro = {
      empresaId: randomUUID(),
      sedeId: randomUUID(),
      cuentaId: randomUUID(),
    };
    const contexto = crearContextoEmpresa({
      empresaId: ids.empresaId,
      sedeActivaId: ids.sedeId,
      sedesPermitidas: [ids.sedeId],
      usuarioId: ids.cuentaId,
      soloLectura: false,
    });
    if (!contexto.ok) throw new Error(contexto.error.mensaje);
    try {
      await this.ejecutor.ejecutar(contexto.valor, async (tx) => {
        // gesthor_app no escribe plataforma.cuentas: la crea la función de gesthor_identidad (ADR-0012).
        await tx.execute(sql`
          SELECT plataforma.crear_cuenta(${ids.cuentaId}::uuid, ${dueno.correo}, ${dueno.nombre}, ${dueno.hash})`);
        await tx.execute(sql`
          INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
          VALUES (${ids.empresaId}, ${ids.empresaId}, ${empresa.nit.base}, ${empresa.nit.digito}, ${empresa.razonSocial})`);
        await tx.execute(sql`
          INSERT INTO sedes (empresa_id, id, nombre, municipio_codigo, ciudad)
          VALUES (${ids.empresaId}, ${ids.sedeId}, ${empresa.nombreSede}, ${empresa.municipioCodigo},
                  ${empresa.ciudad})`);
        await tx.execute(sql`
          INSERT INTO miembros (empresa_id, cuenta_id, es_dueno)
          VALUES (${ids.empresaId}, ${ids.cuentaId}, true)`);
        // Sin datos personales en la carga: los consumidores leen lo que necesiten con su permiso.
        await registrarEventos(tx, [
          { tipo: 'empresas.empresa-registrada', ocurridoEn: new Date(), carga: ids },
        ]);
      });
    } catch (causa) {
      const conflicto = conflictoConocido(causa);
      if (conflicto !== null) return fallo(conflicto);
      throw causa;
    }
    return exito(ids);
  }
}

/** Traduce las violaciones de unicidad esperables; cualquier otra falla sigue siendo un error técnico. */
function conflictoConocido(causa: unknown): ErrorGuardarRegistro | null {
  const origen = (causa as { cause?: { code?: unknown; constraint?: unknown } }).cause;
  if (origen?.code !== '23505') return null;
  if (origen.constraint === RESTRICCION_NIT_UNICO) {
    return errorDominio(
      'registro.nit_registrado',
      'Este NIT ya está registrado en GesThorHotel. Si la empresa es tuya, escríbenos a soporte y lo revisamos.',
    );
  }
  if (origen.constraint === RESTRICCION_CORREO_UNICO) {
    return errorDominio(
      'registro.correo_registrado',
      'Este correo ya tiene una cuenta en GesThorHotel. Usa otro correo para registrar este hotel.',
    );
  }
  return null;
}
