import { TEXTO_RETENCION } from '@/compartido/dominio/retenciones';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { textoNit } from '@/compartido/ui/texto-nit';

import type { RetencionDeEmpresa } from '../../dominio/informe';
import { Seccion } from './seccion';
import { textoAnotadas } from './textos-informe-caja';

export function Retenciones({
  retenciones,
  hayMas,
}: {
  readonly retenciones: readonly RetencionDeEmpresa[];
  readonly hayMas: boolean;
}) {
  return (
    <Seccion
      id="titulo-retenciones"
      titulo="Retenciones de empresas"
      descripcion="Lo que las empresas descontaron al pagar, por el día en que se anotó. Sirve para compararlo con sus certificados."
    >
      <ListaFichas etiqueta="Retenciones de empresas" className="lg:grid-cols-2">
        {retenciones.map((r) => (
          <Ficha
            accionDebajo
            key={`${r.empresa.companiaId}${r.retencion}${r.persona?.miembroId ?? ''}`}
            titulo={`${TEXTO_RETENCION[r.retencion]}: ${textoDinero(r.vigente)}`}
            detalles={[
              r.empresa.razonSocial,
              // Dando soporte la API no lo manda (#118).
              ...(r.empresa.nit === null ? [] : [textoNit(r.empresa.nit)]),
              textoAnotadas(r),
              ...(r.anulado.esCero() ? [] : [`Además se anularon ${textoDinero(r.anulado)}`]),
            ]}
          />
        ))}
      </ListaFichas>
      {hayMas ? (
        <p className="text-texto-suave">Hay más. Elige menos días para verlas todas.</p>
      ) : null}
    </Seccion>
  );
}
