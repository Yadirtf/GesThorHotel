import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { useInventario } from '@/funcionalidades/habitaciones';

import type { ErrorTarifas, Tarifas, Tipo } from '../dominio/tarifas';
import { mensajeErrorTarifas } from './textos-tarifas';
import { useTarifas } from './use-tarifas';

export interface TarifasListas {
  readonly tarifas: Tarifas;
  readonly tipos: readonly Tipo[];
}

/**
 * Carga las tarifas de la sede y los tipos a los que se les pone precio. `alDia` espera a que lleguen de la API
 * antes de mostrar: un formulario no puede empezar con precios guardados hace rato.
 */
export function ConTarifas({
  sedeId,
  titulo,
  enlaceVolver,
  alDia = false,
  children,
}: {
  readonly sedeId: string;
  readonly titulo: string;
  readonly enlaceVolver?: ReactNode;
  readonly alDia?: boolean;
  readonly children: (listas: TarifasListas) => ReactNode;
}) {
  const consulta = useTarifas(sedeId);
  const inventario = useInventario(sedeId);
  const esperando = alDia && !consulta.isFetchedAfterMount;
  const [tarifas, tipos] = [esperando ? undefined : consulta.data, inventario.data];
  if (tarifas?.ok && tipos?.ok) {
    return children({ tarifas: tarifas.valor, tipos: tipos.valor.tipos });
  }
  const error = [tarifas, tipos].find((r) => r && !r.ok);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina titulo={titulo} />
      {error && !error.ok ? (
        <SinTarifas
          error={error.error}
          cargando={consulta.isFetching || inventario.isFetching}
          alReintentar={() => {
            void consulta.refetch();
            void inventario.refetch();
          }}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando los precios" />
      )}
    </>
  );
}

function SinTarifas({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorTarifas;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  if (error.tipo === 'sin-permiso') {
    const { titulo, detalle } = mensajeErrorTarifas(error);
    return (
      <Aviso tono="info" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    );
  }
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar los precios">
      <p>
        {error.tipo === 'sin-conexion'
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
