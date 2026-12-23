import { CATALOGO_VIGENTE, type CodigoModulo } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import { conSueltos, type EstadoOferta } from '../dominio/oferta-editable';
import { ConOferta } from './con-oferta';
import { useCasosConsola } from './contexto-consola';
import { MarcoFormulario } from './marco-formulario';
import { estaEnCamino } from './textos-consola';
import { useFormularioConsola } from './use-formulario-consola';

export interface PropiedadesPaginaSueltos {
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}

type Precios = Readonly<Record<CodigoModulo, string>>;
const OPCIONALES = CATALOGO_VIGENTE.modulos.filter((m) => m.tipo === 'opcional');

/** Cuánto vale sumar cada módulo a un plan que no lo trae (#219). */
export function PaginaSueltos(propiedades: PropiedadesPaginaSueltos) {
  return (
    <>
      {propiedades.enlaceVolver}
      <EncabezadoPagina
        antetitulo="Planes y precios"
        titulo="Módulos aparte"
        descripcion="Precio fijo al mes por sede, en pesos y sin IVA. El que dejes vacío solo se vende dentro de un plan."
      />
      <ConOferta>{(estado) => <Formulario {...propiedades} estado={estado} />}</ConOferta>
    </>
  );
}

function Formulario({
  estado,
  alPendiente,
  alTerminar,
}: PropiedadesPaginaSueltos & { readonly estado: EstadoOferta }) {
  const casos = useCasosConsola();
  const formulario = useFormularioConsola<Precios>({
    estado,
    inicial: () =>
      Object.fromEntries(
        estado.borrador.sueltos.map(({ modulo, precio }) => [modulo, cifrasDeDinero(precio)]),
      ),
    validar: (precios) => {
      const leidos = conSueltos(estado.borrador, precios);
      return leidos.ok ? {} : leidos.error;
    },
    guardar: casos.guardarSueltos,
    guardarEncima: casos.guardarSueltosEncima,
    alGuardar: () => {
      alTerminar('Guardaste los módulos aparte en el borrador');
    },
    alPendiente,
  });
  const { escrito, errores, cambiar, alSalir } = formulario;
  return (
    <MarcoFormulario etiqueta="Precios de los módulos" formulario={formulario}>
      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {OPCIONALES.map(({ codigo, nombre }) => (
          <CampoDinero
            key={codigo}
            etiqueta={estaEnCamino({ modulos: [codigo] }) ? `${nombre} (en camino)` : nombre}
            cifras={escrito[codigo] ?? ''}
            error={errores[codigo]}
            alCambiar={(cifras) => {
              cambiar((antes) => ({ ...antes, [codigo]: cifras }), [codigo]);
            }}
            onBlur={() => {
              alSalir([codigo]);
            }}
          />
        ))}
      </div>
    </MarcoFormulario>
  );
}
