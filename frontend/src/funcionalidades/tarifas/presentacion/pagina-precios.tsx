import { type ReactNode, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';

import { leerPreciosEscritos } from '../dominio/precios-escritos';
import { campoPrecio } from '../dominio/tarifas';
import { CamposPrecios } from './campos-precios';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { escribirPrecios } from './escribir-precios';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioTarifas } from './use-formulario-tarifas';

export interface PropiedadesPaginaPrecios {
  readonly sedeId: string;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  /** La ruta vuelve a las tarifas con lo que se hizo; sin cambios, sin mensaje. */
  readonly alTerminar: (hecho?: string) => void;
}

/** El precio normal de cada tipo: el de cualquier noche que no sea de temporada. */
export function PaginaPrecios(propiedades: PropiedadesPaginaPrecios) {
  return (
    <ConTarifas
      sedeId={propiedades.sedeId}
      titulo="Precio normal"
      enlaceVolver={propiedades.enlaceVolver}
      alDia
    >
      {(listas) => <Formulario {...propiedades} {...listas} />}
    </ConTarifas>
  );
}

const textoHecho = (cuantos: number): string | undefined => {
  if (cuantos === 0) return undefined;
  return cuantos === 1 ? 'Guardaste el precio normal' : `Guardaste ${cuantos} precios normales`;
};

function usePrecios({
  sedeId,
  alPendiente,
  alTerminar,
  tipos,
  ...listas
}: Omit<PropiedadesPaginaPrecios, 'enlaceVolver'> & TarifasListas) {
  const casos = useCasosTarifas();
  // Contra lo que había al abrir: solo se envía lo que esta persona cambió.
  const [tarifas] = useState(listas.tarifas);
  return useFormularioTarifas({
    sedeId,
    inicial: () => escribirPrecios(tipos, tarifas.base),
    validar: (escritos) => {
      const leidos = leerPreciosEscritos(tarifas.base, escritos);
      return leidos.ok ? {} : leidos.error;
    },
    guardar: (escritos) => casos.guardarNormales(tarifas, escritos),
    alGuardar: (cuantos) => {
      alTerminar(textoHecho(cuantos));
    },
    alPendiente,
  });
}

function Formulario({
  sedeId,
  enlaceVolver,
  alPendiente,
  alTerminar,
  tipos,
  ...listas
}: PropiedadesPaginaPrecios & TarifasListas) {
  const formulario = usePrecios({ sedeId, tipos, alPendiente, alTerminar, ...listas });
  const { escrito, errores, cambiar, alSalir } = formulario;
  if (tipos.length === 0) {
    return (
      <EstadoVacio
        nivel={1}
        icono="cama"
        titulo="Primero crea tus habitaciones"
        descripcion="El precio se pone por tipo de habitación."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Tarifas"
        titulo="Precio normal"
        descripcion="El de cualquier noche que no sea de temporada."
      />
      <MarcoFormulario
        etiqueta="Precio normal por tipo"
        formulario={formulario}
        textoBoton="Guardar precios"
      >
        <GrupoCampos
          titulo="¿Cuánto vale la noche?"
          ayuda="Precio final por habitación, con impuestos incluidos. Puedes dejar vacío el que aún no sepas."
          error={errores.precios}
        >
          <CamposPrecios
            tipos={tipos}
            escritos={escrito}
            errores={errores}
            alCambiar={(tipoId, cifras) => {
              cambiar(
                (antes) => ({ ...antes, [tipoId]: cifras }),
                [campoPrecio(tipoId), 'precios'],
              );
            }}
            alSalir={alSalir}
          />
        </GrupoCampos>
      </MarcoFormulario>
    </>
  );
}
