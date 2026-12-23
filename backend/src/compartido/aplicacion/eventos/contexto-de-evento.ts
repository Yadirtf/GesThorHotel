import { crearContextoEmpresa, type ContextoEmpresa } from '../../dominio/contexto-empresa';
import type { EventoPublicado } from '../puertos/eventos';

/**
 * Contexto con el que un manejador actúa sobre los datos de su módulo: la empresa, la sede y el usuario
 * que produjeron el evento (los fijó la base, no la cola). Solo esa sede. También sirve para un pago que se
 * confirma sin sesión (#76), con los que la base guardó al abrirlo.
 */
export function contextoDeEvento(
  evento: Pick<EventoPublicado, 'empresaId' | 'sedeId' | 'usuarioId'>,
): ContextoEmpresa {
  const resultado = crearContextoEmpresa({
    empresaId: evento.empresaId,
    sedeActivaId: evento.sedeId,
    sedesPermitidas: [evento.sedeId],
    usuarioId: evento.usuarioId,
    soloLectura: false,
  });
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
}
