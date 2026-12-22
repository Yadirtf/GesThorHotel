import {
  exito,
  fallo,
  finalDe,
  leerDocumento,
  leerTelefono,
  type Resultado,
} from '@gesthor/dominio';

import type {
  AutorizacionDatos,
  DatosHuesped,
  DocumentoEscrito,
  ErrorHuespedes,
  Huesped,
  Permiso,
} from '../dominio/huespedes';
import {
  esBuscable,
  type HuespedEscrito,
  type PermisoEscrito,
  validarHuesped,
  validarPermiso,
} from '../dominio/validar-huesped';
import type { ServicioHuespedes } from './puertos/servicio-huespedes';

type Respuesta<T> = Promise<Resultado<T, ErrorHuespedes>>;

export interface CasosHuespedes extends Omit<
  ServicioHuespedes,
  'registrar' | 'corregir' | 'autorizar'
> {
  readonly registrar: (
    huespedId: string,
    escrito: HuespedEscrito & PermisoEscrito,
    leida: AutorizacionDatos,
  ) => Respuesta<Huesped>;
  /** Envía solo lo que se cambió frente a la ficha que se abrió, sobre la versión que hay ahora. */
  readonly corregir: (
    abierta: Huesped,
    escrito: HuespedEscrito,
    actual: { readonly version: number; readonly cambiando: boolean },
  ) => Respuesta<Huesped>;
  readonly autorizar: (
    huesped: Huesped,
    escrito: PermisoEscrito,
    leida: AutorizacionDatos,
  ) => Respuesta<Huesped>;
}

/** Lo que cambió frente a la ficha. El documento solo si se escribió otro. */
function cambiosDe(previo: Huesped, datos: DatosHuesped): Partial<DatosHuesped> {
  const telefono = datos.telefono && leerTelefono(datos.telefono);
  return {
    ...(datos.nombres === previo.nombres ? {} : { nombres: datos.nombres }),
    ...(datos.apellidos === previo.apellidos ? {} : { apellidos: datos.apellidos }),
    ...(telefono === previo.telefono ? {} : { telefono: datos.telefono }),
    ...(datos.documento ? { documento: datos.documento } : {}),
  };
}

/** El permiso, con el texto que estaba en pantalla. */
function permisoDe({ canal }: PermisoEscrito, leida: AutorizacionDatos): Permiso | null {
  const { contacto, versionTexto } = leida;
  return canal && contacto ? { canal, versionTexto, responsable: contacto.responsable } : null;
}

/** La API decide; aquí solo se evita una llamada que de seguro fallará. */
export function crearCasosHuespedes(servicio: ServicioHuespedes): CasosHuespedes {
  /** Si el documento ya es de alguien, de quién: así se abre su ficha en vez de volver a buscar. */
  const conDueno = async (
    respuesta: Resultado<Huesped, ErrorHuespedes>,
    documento: DocumentoEscrito | null | undefined,
  ): Respuesta<Huesped> => {
    if (respuesta.ok || respuesta.error.tipo !== 'ya-registrado' || !documento) return respuesta;
    const leido = leerDocumento(documento.tipo, documento.numero);
    const r = await servicio.buscar(documento.numero);
    const dueno =
      leido && r.ok
        ? r.valor.huespedes.find(
            ({ documento: d }) => d?.tipo === leido.tipo && d.terminaEn === finalDe(leido),
          )
        : undefined;
    return fallo({ tipo: 'ya-registrado', huespedId: dueno?.huespedId ?? null });
  };
  return {
    ...servicio,
    buscar: async (texto) =>
      esBuscable(texto)
        ? servicio.buscar(texto)
        : fallo({
            tipo: 'datos',
            campos: { texto: 'Escribe el número completo del documento o los 10 del celular.' },
          }),
    async registrar(huespedId, escrito, leida) {
      const datos = validarHuesped(escrito);
      const campos = {
        ...(datos.ok ? {} : datos.error),
        ...validarPermiso(escrito, escrito.telefono.trim() || null),
      };
      const permiso = permisoDe(escrito, leida);
      if (!datos.ok || !permiso || Object.keys(campos).length > 0) {
        return fallo({ tipo: 'datos', campos });
      }
      const r = await servicio.registrar(huespedId, datos.valor, permiso);
      return !r.ok && r.error.tipo === 'ya-guardada'
        ? fallo({ tipo: 'ya-guardada', huespedId })
        : conDueno(r, datos.valor.documento);
    },
    async corregir(previo, escrito, { version, cambiando }) {
      const datos = validarHuesped(escrito, {
        conDocumento: previo.documento !== null,
        cambiando,
      });
      if (!datos.ok) return fallo({ tipo: 'datos', campos: datos.error });
      const cambios = cambiosDe(previo, datos.valor);
      if (Object.keys(cambios).length === 0) return exito(previo);
      const r = await servicio.corregir(previo.huespedId, version, cambios);
      return conDueno(r, cambios.documento);
    },
    async autorizar({ huespedId, autorizacion }, escrito, leida) {
      const campos = validarPermiso(escrito);
      const permiso = permisoDe(escrito, leida);
      if (!permiso || Object.keys(campos).length > 0) return fallo({ tipo: 'datos', campos });
      return servicio.autorizar(huespedId, { ...permiso, previa: autorizacion.numero });
    },
  };
}
