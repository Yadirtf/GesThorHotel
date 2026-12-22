import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';

declare const marcaContexto: unique symbol;

/**
 * Quién actúa y sobre qué empresa y sedes. Solo se obtiene con crearContextoEmpresa,
 * que lo valida; por eso nadie puede armar uno a mano con datos sin revisar (ADR-0005).
 */
export interface ContextoEmpresa {
  readonly empresaId: string;
  readonly sedeActivaId: string;
  readonly sedesPermitidas: readonly string[];
  readonly usuarioId: string;
  readonly soloLectura: boolean;
  readonly [marcaContexto]: true;
}

export interface DatosContextoEmpresa {
  readonly empresaId: string;
  readonly sedeActivaId: string;
  readonly sedesPermitidas: readonly string[];
  readonly usuarioId: string;
  /** Obligatorio: quien arma el contexto decide si la transacción puede escribir. */
  readonly soloLectura: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esUuid = (valor: string): boolean => UUID.test(valor);

export function crearContextoEmpresa(
  datos: DatosContextoEmpresa,
): Resultado<ContextoEmpresa, ErrorDominio> {
  const ids = [datos.empresaId, datos.sedeActivaId, datos.usuarioId, ...datos.sedesPermitidas];
  if (!ids.every(esUuid)) {
    return fallo(
      errorDominio('contexto.id_invalido', 'El contexto tiene identificadores inválidos'),
    );
  }
  if (!datos.sedesPermitidas.includes(datos.sedeActivaId)) {
    return fallo(
      errorDominio(
        'contexto.sede_no_permitida',
        'La sede activa no está entre las sedes del usuario',
      ),
    );
  }
  return exito({
    empresaId: datos.empresaId.toLowerCase(),
    sedeActivaId: datos.sedeActivaId.toLowerCase(),
    sedesPermitidas: [...new Set(datos.sedesPermitidas.map((sede) => sede.toLowerCase()))],
    usuarioId: datos.usuarioId.toLowerCase(),
    soloLectura: datos.soloLectura,
  } as Omit<ContextoEmpresa, typeof marcaContexto> as ContextoEmpresa);
}
