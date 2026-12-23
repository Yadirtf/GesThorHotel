import type { EstadoPaso, Paso } from '../dominio/pasos';

export const NOMBRE: Readonly<Record<Paso, string>> = {
  sede: 'Tu sede',
  habitaciones: 'Tus habitaciones',
  precios: 'Tus precios',
  equipo: 'Tu equipo',
};

export const BOTON: Readonly<Record<Paso, string>> = {
  sede: 'Completar mi sede',
  habitaciones: 'Crear mis habitaciones',
  precios: 'Poner mis precios',
  equipo: 'Invitar a mi equipo',
};

const SEGUIR: Readonly<Record<Paso, string>> = {
  ...BOTON,
  habitaciones: 'Seguir con las habitaciones',
  precios: 'Seguir con los precios',
};

/** Al terminar un paso, hacia dónde se sigue; o lo que quedó a medias en el mismo. */
export const textoSeguir = (paso: Paso, tras: Paso): string =>
  paso === 'precios' && tras === 'precios' ? 'Poner los precios que faltan' : SEGUIR[paso];

/** Lo que ya hay, para que note si falta algo. */
export function textoHecho(paso: EstadoPaso): string {
  switch (paso.paso) {
    case 'sede':
      return paso.municipio ?? '';
    case 'habitaciones':
      return paso.activas === 1 ? '1 habitación' : `${paso.activas} habitaciones`;
    case 'precios':
      return 'Todos los tipos tienen precio';
    case 'equipo':
      return paso.personas === 1 ? '1 persona más' : `${paso.personas} personas más`;
  }
}

/** Qué hacer y para qué. */
export function textoPendiente(paso: EstadoPaso): string {
  switch (paso.paso) {
    case 'sede':
      return 'Falta el municipio. Lo pedirán las facturas y los reportes de turismo.';
    case 'habitaciones':
      return 'Di cómo es cada tipo y agrégalas por piso, o súbelas desde Excel.';
    case 'precios':
      if (paso.bloqueado) return 'Después de las habitaciones';
      if (!paso.yaHayAlguno) {
        return 'Pon cuánto vale la noche de cada tipo. Sin precio no se puede reservar.';
      }
      return paso.faltan === 1
        ? 'Falta el precio de 1 tipo. Sin precio no se puede reservar.'
        : `Faltan los precios de ${paso.faltan} tipos. Sin precio no se puede reservar.`;
    case 'equipo':
      return 'Cada persona entra con su usuario y ve solo lo que le toca.';
  }
}

export const textoFaltan = (n: number): string =>
  n === 1 ? 'Te falta 1 paso para recibir reservas' : `Te faltan ${n} pasos para recibir reservas`;
