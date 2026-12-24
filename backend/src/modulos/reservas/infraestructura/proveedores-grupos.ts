import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  COMPANIAS_BREVES,
  type CompaniasBreves,
  NOMBRES_COMPANIAS,
  type NombresCompanias,
} from '../../companias';
import { SEDE_VENDIBLE, type SedeVendible } from '../../empresas';
import {
  HABITACIONES_VENDIBLES,
  type HabitacionesVendibles,
  NOMBRES_INVENTARIO,
  type NombresInventario,
} from '../../habitaciones';
import { NOMBRES_HUESPEDES, type NombresHuespedes } from '../../huespedes';
import { ConsultarGrupos } from '../aplicacion/consultar-grupos';
import { PrecioDeVenta } from '../aplicacion/precio-de-venta';
import { REPOSITORIO_BLOQUEOS, type RepositorioBloqueos } from '../aplicacion/puertos/bloqueos';
import { REPOSITORIO_GRUPOS, type RepositorioGrupos } from '../aplicacion/puertos/grupos';
import { VenderGrupo } from '../aplicacion/vender-grupo';
import { NombrarReservas } from '../aplicacion/vista-reserva';
import { RepositorioGruposPg } from './repositorio-grupos-pg';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de las reservas de grupo (#93). */
export const PROVEEDORES_GRUPOS: Provider[] = [
  {
    provide: REPOSITORIO_GRUPOS,
    inject: [EJECUTOR_EMPRESA, HABITACIONES_VENDIBLES, SEDE_VENDIBLE],
    useFactory: (
      ejecutor: EjecutorEmpresa | null,
      habitaciones: HabitacionesVendibles,
      sede: SedeVendible,
    ): RepositorioGrupos =>
      ejecutor
        ? new RepositorioGruposPg(ejecutor, habitaciones, sede)
        : { leer: sinBase, vigentes: sinBase, cambiar: sinBase },
  },
  {
    provide: VenderGrupo,
    inject: [REPOSITORIO_GRUPOS, PrecioDeVenta, RELOJ],
    useFactory: (grupos: RepositorioGrupos, precio: PrecioDeVenta, reloj: Reloj) =>
      new VenderGrupo(grupos, precio, reloj),
  },
  {
    provide: ConsultarGrupos,
    inject: [
      REPOSITORIO_GRUPOS,
      REPOSITORIO_BLOQUEOS,
      NOMBRES_INVENTARIO,
      NOMBRES_HUESPEDES,
      NOMBRES_COMPANIAS,
      COMPANIAS_BREVES,
      NombrarReservas,
      RELOJ,
    ],
    useFactory: (
      grupos: RepositorioGrupos,
      bloqueos: RepositorioBloqueos,
      inventario: NombresInventario,
      huespedes: NombresHuespedes,
      companias: NombresCompanias,
      breves: CompaniasBreves,
      nombrar: NombrarReservas,
      reloj: Reloj,
    ) =>
      new ConsultarGrupos(
        grupos,
        bloqueos,
        inventario,
        huespedes,
        companias,
        (ctx, id) => breves.leer(ctx, id),
        nombrar,
        reloj,
      ),
  },
];
