import { Aviso } from '@/compartido/ui/aviso';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { InformeCaja } from '../../dominio/informe';
import { nombreDe } from '../textos-caja';
import { RecaudoBreve, RecaudoMedios } from './recaudo-medios';
import { Retenciones } from './retenciones';
import { Seccion } from './seccion';
import { textoAbiertas, textoAnuladoDeAntes, textoCajas } from './textos-informe-caja';

export function ResumenCaja({
  informe,
  ahora,
}: {
  readonly informe: InformeCaja;
  readonly ahora: number;
}) {
  const { abiertas, medios, personas, retenciones, hayMasRetenciones, anuladoDeAntes } = informe;
  return (
    <>
      {abiertas.cuantas > 0 ? <Abiertas abiertas={abiertas} ahora={ahora} /> : null}
      {personas.length === 0 ? (
        <EstadoVacio
          icono="caja"
          titulo="No hay cajas cerradas de estas fechas"
          descripcion="Aquí verás lo que se recibió por cada forma de pago. Cada caja cuenta en el día en que se abrió."
        />
      ) : (
        <Seccion
          id="titulo-medios"
          titulo="Lo que quedó por forma de pago"
          descripcion="Lo recibido menos lo devuelto y lo anulado, sin la base. Lo que faltó o sobró al contar va aparte: no está restado ni sumado."
        >
          <RecaudoMedios medios={medios} />
        </Seccion>
      )}
      {anuladoDeAntes.length > 0 ? (
        <p className="text-pretty text-texto-suave">{textoAnuladoDeAntes(anuladoDeAntes)}</p>
      ) : null}
      {/* Con una sola persona sería lo mismo dos veces. */}
      {personas.length > 1 ? <PorPersona personas={personas} /> : null}
      {retenciones.length > 0 ? (
        <Retenciones retenciones={retenciones} hayMas={hayMasRetenciones} />
      ) : null}
    </>
  );
}

function Abiertas({ abiertas, ahora }: { abiertas: InformeCaja['abiertas']; ahora: number }) {
  const { titulo, desde, detalle } = textoAbiertas(abiertas, ahora);
  return (
    <Aviso tono="info" titulo={titulo}>
      {desde} {detalle}
    </Aviso>
  );
}

function PorPersona({ personas }: Pick<InformeCaja, 'personas'>) {
  return (
    <Seccion id="titulo-personas" titulo="Por persona">
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {personas.map(({ persona, turnos, medios }) => (
          <li key={persona?.miembroId ?? 'nadie'}>
            <Tarjeta className="h-full space-y-3">
              <div>
                <h3 className="font-semibold break-words">{nombreDe({ persona })}</h3>
                <p className="text-texto-suave">{textoCajas(turnos)}</p>
              </div>
              <RecaudoBreve medios={medios} />
            </Tarjeta>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}
