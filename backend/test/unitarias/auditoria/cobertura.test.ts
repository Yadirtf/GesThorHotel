import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIPOS_EVENTO, type TipoEvento } from '../../../src/compartido/dominio/tipos-evento';

/** Ninguna ruta que cambia algo queda fuera del registro de actividad (#67) sin que alguien lo escriba aquí. */
const RAIZ = join(__dirname, '../../..');

/** Las que no dejan un hecho del hotel, con su razón. */
const SIN_REGISTRO: Readonly<Record<string, string>> = {
  'POST sesion/confirmar': 'ocurre sola después de renovar',
  'POST sesion/renovar': 'ocurre sola cada pocos minutos',
  'POST cuenta/segundo-factor/cambio': 'solo empieza el cambio; confirmarlo es lo que cambia algo',
  'POST invitaciones/consultar': 'lee; es POST para no dejar el token en la dirección',
  'PUT consola/oferta/borrador': 'es de la plataforma, no de un hotel; nadie lo ve sin publicar',
  'POST consola/oferta/publicaciones': 'la publicación guarda quién y cuándo, y no cambia',
  'POST consola/hoteles/consultas': 'lee; es POST para no dejar el NIT en la dirección',
  'POST ordenes-plan': 'todavía no se paga nada; pagarla es lo que deja un hecho',
  'POST ordenes-plan/{ordenId}/pagos': 'solo da a dónde ir a pagar',
  'POST conversion/pasos': 'cuenta visitas de la plataforma, sin hotel ni persona',
  'POST companias/busquedas': 'lee; es POST para no dejar el NIT en la dirección',
  'POST companias/opciones': 'lee; es POST para no dejar el NIT en la dirección',
  'POST huespedes/busquedas-por-nombre': 'lee; es POST para no dejar el nombre en la dirección',
  'POST huespedes/busquedas': 'lee; es POST para no dejar el documento en la dirección',
};
const REGISTRO: Readonly<Record<string, TipoEvento>> = {
  'POST sesion': 'identidad.sesion-abierta',
  'POST sesion/cerrar': 'identidad.sesion-cerrada',
  'POST sesion/segundo-factor': 'identidad.sesion-abierta',
  'POST sesion/segundo-factor/activar': 'identidad.segundo-factor-activado',
  'POST cuenta/segundo-factor/codigos': 'identidad.codigos-recuperacion-regenerados',
  'POST cuenta/segundo-factor/cambio/confirmar': 'identidad.segundo-factor-cambiado',
  'POST equipo/{miembroId}/segundo-factor/restablecer': 'identidad.segundo-factor-restablecido',
  'POST sesion/pin': 'identidad.sesion-abierta',
  'PUT cuenta/pin': 'identidad.pin-definido',
  'DELETE cuenta/pin': 'identidad.pin-quitado',
  'POST dispositivos': 'identidad.dispositivo-inscrito',
  'POST dispositivos/{dispositivoId}/revocar': 'identidad.dispositivo-revocado',
  'POST invitaciones/aceptar': 'empresas.invitacion-aceptada',
  'POST empresas/registro': 'empresas.empresa-registrada',
  'PUT equipo/{miembroId}/roles': 'empresas.roles-cambiados',
  'POST equipo/{miembroId}/desactivar': 'empresas.miembro-desactivado',
  'POST equipo/{miembroId}/reactivar': 'empresas.miembro-reactivado',
  'PUT equipo/{miembroId}/dueno': 'empresas.dueno-cambiado',
  'POST equipo/invitaciones': 'empresas.invitacion-creada',
  'POST equipo/invitaciones/{invitacionId}/reenviar': 'empresas.invitacion-reenviada',
  'POST equipo/invitaciones/{invitacionId}/anular': 'empresas.invitacion-anulada',
  'POST sedes': 'empresas.sede-creada',
  'PATCH sedes/{sedeId}': 'empresas.sede-actualizada',
  'POST sedes/{sedeId}/desactivar': 'empresas.sede-desactivada',
  'POST sedes/{sedeId}/reactivar': 'empresas.sede-reactivada',
  'POST habitaciones': 'habitaciones.creadas',
  // La cola deja después `habitaciones.importadas`.
  'POST habitaciones/importaciones': 'habitaciones.importacion-solicitada',
  'PATCH habitaciones/{habitacionId}': 'habitaciones.actualizada',
  'DELETE habitaciones/{habitacionId}': 'habitaciones.eliminada',
  'POST habitaciones/{habitacionId}/desactivar': 'habitaciones.desactivada',
  'POST habitaciones/{habitacionId}/reactivar': 'habitaciones.reactivada',
  'PUT habitaciones/{habitacionId}/estado': 'habitaciones.estado-cambiado',
  'PUT limpieza/reparto': 'limpieza.habitaciones-asignadas',
  'PUT limpieza/mis-tareas/{habitacionId}/estado': 'habitaciones.estado-cambiado',
  'PATCH pisos/{pisoId}': 'habitaciones.piso-actualizado',
  'DELETE pisos/{pisoId}': 'habitaciones.piso-eliminado',
  'POST tipos-habitacion': 'habitaciones.tipo-creado',
  'PATCH tipos-habitacion/{tipoId}': 'habitaciones.tipo-actualizado',
  'DELETE tipos-habitacion/{tipoId}': 'habitaciones.tipo-eliminado',
  'PATCH tarifas': 'tarifas.base-cambiada',
  'POST temporadas': 'tarifas.temporada-creada',
  'PATCH temporadas/{temporadaId}': 'tarifas.temporada-actualizada',
  'DELETE temporadas/{temporadaId}': 'tarifas.temporada-eliminada',
  'POST planes': 'tarifas.plan-creado',
  'PATCH planes/{planId}': 'tarifas.plan-actualizado',
  'POST planes/{planId}/archivar': 'tarifas.plan-archivado',
  'PUT convenios/{companiaId}': 'tarifas.convenio-cambiado',
  'POST reservas': 'reservas.reserva-creada',
  'POST reservas/con-llegada': 'reservas.llegada-registrada',
  'POST grupos': 'reservas.grupo-creado',
  'POST grupos/{grupoId}/reservas': 'reservas.reserva-creada',
  'POST bloqueos': 'reservas.habitaciones-apartadas',
  'PUT bloqueos/{bloqueoId}/plazo': 'reservas.apartadas-prorrogadas',
  'POST bloqueos/{bloqueoId}/liberacion': 'reservas.apartadas-liberadas',
  // Con motivo no-show deja `reservas.no-show-marcado`.
  'POST reservas/{reservaId}/cancelacion': 'reservas.reserva-cancelada',
  'PUT reservas/{reservaId}/estadia': 'reservas.estadia-cambiada',
  // Si solo se dice quién es deja `reservas.huesped-de-llegada-registrado`.
  'PUT reservas/{reservaId}/llegada': 'reservas.llegada-registrada',
  'PUT reservas/{reservaId}/habitacion': 'reservas.habitacion-cambiada',
  'POST reservas/{reservaId}/llegada/deshacer': 'reservas.llegada-deshecha',
  'PUT reservas/{reservaId}/llegada/firma': 'reservas.hoja-firmada',
  'POST reservas/{reservaId}/llegada/firma/ver': 'reservas.firma-vista',
  'POST reservas/{reservaId}/folio/consumos': 'folios.consumo-cargado',
  'POST reservas/{reservaId}/folio/pagos': 'folios.pago-registrado',
  'POST reservas/{reservaId}/folio/consumos/{movimientoId}/anulacion': 'folios.consumo-anulado',
  'POST reservas/{reservaId}/folio/pagos/{movimientoId}/anulacion': 'folios.pago-anulado',
  'POST reservas/{reservaId}/folio/devoluciones': 'folios.devolucion-registrada',
  'POST reservas/{reservaId}/folio/traslados': 'folios.saldo-trasladado',
  'POST reservas/{reservaId}/folio/traslados/{trasladoId}/anulacion': 'folios.traslado-deshecho',
  'PUT reservas/{reservaId}/salida': 'folios.estadia-cerrada',
  'POST reservas/{reservaId}/salida/deshacer': 'folios.salida-deshecha',
  'PUT reservas/{reservaId}/salida/anticipada': 'folios.salida-anticipada',
  // Lo retenido deja `folios.retencion-registrada`.
  'POST cartera/{companiaId}/pagos': 'folios.pago-de-empresa-registrado',
  'POST cartera/{companiaId}/pagos/{pagoId}/anulacion': 'folios.pago-de-empresa-anulado',
  'POST reservas/{reservaId}/folio/repartos': 'folios.cuenta-repartida',
  'POST caja/turnos': 'folios.caja-abierta',
  'POST cierre-dia': 'cierre.dia-cerrado',
  // Si no cuadra y no se explica, deja `folios.caja-descuadrada`.
  'POST caja/turnos/{turnoId}/cierre': 'folios.caja-cerrada',
  'PUT politicas': 'reservas.politicas-definidas',
  // Si después se devuelve el dinero deja `cobros.orden-anulada`.
  'POST ordenes-plan/{ordenId}/confirmacion': 'cobros.orden-pagada',
  'POST consola/soporte': 'identidad.soporte-iniciado',
  'POST consola/soporte/cierre': 'identidad.soporte-terminado',
  'POST consola/cortesias': 'suscripciones.modulo-encendido',
  'POST consola/cortesias/retiros': 'suscripciones.modulo-apagado',
  'POST companias': 'companias.compania-creada',
  'PATCH companias/{companiaId}': 'companias.compania-actualizada',
  'POST companias/{companiaId}/archivar': 'companias.compania-archivada',
  'POST companias/{companiaId}/reactivar': 'companias.compania-reactivada',
  'POST huespedes': 'huespedes.huesped-registrado',
  'PATCH huespedes/{huespedId}': 'huespedes.huesped-actualizado',
  'PUT huespedes/{huespedId}/compania': 'huespedes.huesped-actualizado',
  'PUT autorizacion-datos/contacto': 'huespedes.contacto-definido',
  'POST huespedes/{huespedId}/autorizaciones': 'huespedes.autorizacion-otorgada',
  'POST huespedes/{huespedId}/documento/revelar': 'huespedes.documento-revelado',
};

describe('cobertura del registro de actividad', () => {
  it('cada ruta que cambia algo dice qué deja o por qué no deja nada', () => {
    const { paths } = JSON.parse(readFileSync(join(RAIZ, 'openapi.json'), 'utf8')) as {
      paths: Record<string, Record<string, unknown>>;
    };
    const rutas = Object.entries(paths).flatMap(([ruta, metodos]) =>
      Object.keys(metodos)
        .filter((metodo) => metodo !== 'get')
        .map((metodo) => `${metodo.toUpperCase()} ${ruta.replace('/api/v1/', '')}`),
    );
    expect(rutas.sort()).toEqual([...Object.keys(REGISTRO), ...Object.keys(SIN_REGISTRO)].sort());
  });

  const modulos = [...new Set(TIPOS_EVENTO.map((tipo) => tipo.split('.')[0]))].join('|');
  const DE_UN_MODULO = new RegExp(`'((?:${modulos})\\.[a-z-]+)'`, 'g');

  it('los eventos que escribe la base están en la lista de tipos', () => {
    const carpeta = join(RAIZ, 'migraciones');
    const enSql = readdirSync(carpeta)
      .filter((archivo) => archivo.endsWith('.sql'))
      .flatMap((archivo) =>
        [...readFileSync(join(carpeta, archivo), 'utf8').matchAll(DE_UN_MODULO)].map((m) => m[1]!),
      );
    expect(enSql.length).toBeGreaterThan(5);
    expect(enSql.filter((tipo) => !(TIPOS_EVENTO as readonly string[]).includes(tipo))).toEqual([]);
  });
});
