import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

/** Eligió de un tipo que no se le puede ofrecer. Lo apartado sigue ahí: solo le falta el precio. */
export const Perdida = ({
  nombre,
  deLoApartado,
  enlaceTarifas,
  alQuitar,
}: {
  readonly nombre: string;
  readonly deLoApartado: boolean;
  readonly enlaceTarifas: ReactNode;
  readonly alQuitar: () => void;
}) => (
  <Aviso
    tono="advertencia"
    titulo={
      deLoApartado ? `Todavía no se puede confirmar: ${nombre}` : `Ya no puedes ofrecer: ${nombre}`
    }
  >
    {deLoApartado ? <p>{textoSinPrecio(enlaceTarifas)}</p> : null}
    <div className="mt-3 flex flex-wrap gap-3">
      <Boton variante="secundario" onClick={alQuitar}>
        {deLoApartado ? 'Dejarla para después' : 'Quitar del grupo'}
      </Boton>
      {deLoApartado ? enlaceTarifas : null}
    </div>
  </Aviso>
);

const textoSinPrecio = (enlaceTarifas: ReactNode): string =>
  `Sigue apartada, pero no tiene precio para esas noches.${enlaceTarifas ? '' : ' Pídeselo al administrador.'}`;

/** Nada de lo apartado tiene precio. */
export const ApartadasSinPrecio = ({ enlaceTarifas }: { readonly enlaceTarifas: ReactNode }) => (
  <EstadoVacio
    nivel={3}
    icono="cama"
    titulo="Faltan los precios"
    descripcion={`Siguen apartadas, pero no tienen precio para esas noches.${enlaceTarifas ? '' : ' Pídeselo al administrador.'}`}
    accion={enlaceTarifas}
  />
);
