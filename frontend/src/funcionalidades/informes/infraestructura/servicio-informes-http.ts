import { exito, fallo } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { aErrorInforme } from '@/compartido/infraestructura/http/error-informe';

import type { ServicioInformes } from '../aplicacion/puertos/servicio-informes';
import { aOcupacion, DatoIlegible, esquemaOcupacion } from './leer-ocupacion';

export const crearServicioInformesHttp = (cliente: ClienteHttp): ServicioInformes => ({
  async ocupacion({ desde, hasta }) {
    const r = await cliente.obtener('/api/v1/informes/ocupacion', esquemaOcupacion, {
      consulta: { desde, hasta },
    });
    if (!r.ok) return fallo(aErrorInforme(r.error));
    try {
      return exito(aOcupacion(r.valor));
    } catch (error) {
      if (error instanceof DatoIlegible) return fallo('inesperado');
      throw error;
    }
  },
});
