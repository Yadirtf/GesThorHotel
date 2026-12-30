import type { Fecha } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Cierre } from '../dominio/cierre';
import { cobroDe, type Marca, type PedidoDeCierre, porRevisar } from '../dominio/marcas';
import {
  EN_DUDA,
  NO_CERRO,
  nombreDe,
  textoAlMarcar,
  textoPregunta,
  tituloPregunta,
  verboCerrar,
} from './textos-cierre';
import type { Cerrar } from './use-cerrar';

const TOQUE_EN_CAMINO_MS = 500;

/** Qué se va a cerrar y a quién se marca, con lo que cuesta. */
export function DialogoCerrar({
  pregunta,
  cierre,
  hoy,
  cerrar,
}: {
  readonly pregunta: PedidoDeCierre;
  readonly cierre: Cierre;
  readonly hoy: Fecha;
  readonly cerrar: Cerrar;
}) {
  const deliberado = useToqueDeliberado('cerrar', TOQUE_EN_CAMINO_MS);
  const { enDuda, enviando, error } = cerrar;
  const aviso = enDuda ? EN_DUDA : error === 'muy-seguido' ? NO_CERRO[error] : null;
  return (
    <DialogoConfirmar
      confirmacion={{
        titulo: tituloPregunta(pregunta, hoy),
        descripcion: textoPregunta(pregunta, cierre, hoy),
        boton: enDuda ? 'Reintentar' : verboCerrar(pregunta),
        // Quizá ya se cerró: «Cancelar» haría creer que se deshace.
        ...(enDuda && { cancelar: 'Volver' }),
        variante: pregunta.marcas.length > 0 ? 'peligro' : 'primario',
      }}
      cargando={enviando}
      alConfirmar={() => {
        deliberado(cerrar.enviar);
      }}
      alCancelar={cerrar.volver}
    >
      {pregunta.marcas.length > 0 ? <Marcadas marcas={pregunta.marcas} cierre={cierre} /> : null}
      {aviso && !enviando ? (
        <ZonaEnfocada className="mt-4">
          <Aviso tono="advertencia" titulo={aviso.titulo}>
            <p>{aviso.detalle}</p>
          </Aviso>
        </ZonaEnfocada>
      ) : null}
    </DialogoConfirmar>
  );
}

/** Todas con su nombre: a cada una se le cobra y no se deshace. */
function Marcadas({
  marcas,
  cierre,
}: {
  readonly marcas: readonly Marca[];
  readonly cierre: Cierre;
}) {
  // Ya se dijo arriba para todas.
  const nadaPorCobrar = cobroDe(marcas).esCero();
  return (
    <div className="space-y-3">
      <ul aria-label="Marcadas como que no llegaron" className="space-y-1">
        {porRevisar(marcas).map((marca) => (
          <li key={marca.reservaId}>
            <span className="font-semibold">{nombreDe(marca)}</span>
            {nadaPorCobrar
              ? ''
              : `: ${marca.penalidad.esCero() ? 'sin cobro' : textoDinero(marca.penalidad)}`}
            {marca.conSenales ? '. Quizá sí llegó' : ''}
          </li>
        ))}
      </ul>
      <p>{textoAlMarcar(marcas.length, cierre)}</p>
    </div>
  );
}
