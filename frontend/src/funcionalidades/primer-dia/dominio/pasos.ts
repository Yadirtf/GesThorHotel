/** Lo que un hotel necesita para recibir su primera reserva (#91). El avance se deduce de lo que ya existe: nunca se guarda. */
export type Paso = 'sede' | 'habitaciones' | 'precios' | 'equipo';

/** Lo que solo gestiona el dueño. */
export interface LoDelDueno {
  /** Nombre del municipio de la sede; null en las creadas antes de que se pidiera. */
  readonly municipio: string | null;
  readonly miembroId: string | null;
  readonly personas: readonly {
    readonly miembroId: string;
    readonly esDueno: boolean;
    readonly estado: 'activo' | 'inactivo';
    readonly roles: readonly { readonly sedeId: string }[];
  }[];
  readonly invitaciones: readonly {
    readonly vencida: boolean;
    readonly roles: readonly { readonly sedeId: string }[];
  }[];
}

export interface LoQueHay {
  readonly sedeId: string;
  readonly habitaciones: readonly {
    readonly tipoId: string;
    readonly estado: 'activa' | 'inactiva';
  }[];
  /** Los tipos con precio normal: una temporada sola no cubre el año. */
  readonly conPrecio: readonly { readonly tipoId: string }[];
  /** null para el administrador, que no ve ni la sede ni a los dueños. */
  readonly dueno: LoDelDueno | null;
}

export type EstadoPaso = { readonly hecho: boolean } & (
  | { readonly paso: 'sede'; readonly municipio: string | null }
  | { readonly paso: 'habitaciones'; readonly activas: number }
  | {
      readonly paso: 'precios';
      /** Sin habitaciones no hay a qué ponerle precio. */
      readonly bloqueado: boolean;
      readonly faltan: number;
      readonly yaHayAlguno: boolean;
    }
  | { readonly paso: 'equipo'; readonly personas: number }
);

export function pasosDe({
  sedeId,
  habitaciones,
  conPrecio,
  dueno,
}: LoQueHay): readonly EstadoPaso[] {
  const activas = habitaciones.filter((h) => h.estado === 'activa');
  const tipos = [...new Set(activas.map((h) => h.tipoId))];
  const faltan = tipos.filter((id) => !conPrecio.some((p) => p.tipoId === id)).length;
  const operacion: readonly EstadoPaso[] = [
    { paso: 'habitaciones', hecho: activas.length > 0, activas: activas.length },
    {
      paso: 'precios',
      hecho: tipos.length > 0 && faltan === 0,
      bloqueado: tipos.length === 0,
      faltan,
      yaHayAlguno: faltan < tipos.length,
    },
  ];
  if (!dueno) return operacion;
  const personas = cuantasMas(sedeId, dueno);
  return [
    { paso: 'sede', hecho: dueno.municipio !== null, municipio: dueno.municipio },
    ...operacion,
    { paso: 'equipo', hecho: personas > 0, personas },
  ];
}

/** Quienes entran a esta sede además de quien mira, contando a quien ya tiene su enlace. */
function cuantasMas(sedeId: string, { miembroId, personas, invitaciones }: LoDelDueno): number {
  const deAqui = ({ roles }: { readonly roles: readonly { readonly sedeId: string }[] }) =>
    roles.some((r) => r.sedeId === sedeId);
  return (
    personas.filter(
      (p) => p.miembroId !== miembroId && p.estado === 'activo' && (p.esDueno || deAqui(p)),
    ).length + invitaciones.filter((i) => !i.vencida && deAqui(i)).length
  );
}

/** Un hotel de una sola persona opera sin equipo: es el único paso que se puede dejar. */
export const esOpcional = ({ paso }: EstadoPaso): boolean => paso === 'equipo';

const sePuedeHacer = (p: EstadoPaso): boolean => !p.hecho && !(p.paso === 'precios' && p.bloqueado);

export const siguiente = (pasos: readonly EstadoPaso[]): EstadoPaso | null =>
  pasos.find(sePuedeHacer) ?? null;

/**
 * Al terminar uno, a dónde seguir. La sede no entra: no se llega a ella desde otro paso. Los precios se pueden guardar a
 * medias y siguen siendo lo que toca; y tras las habitaciones van ellos, aunque el inventario aún no haya llegado.
 */
export function siguienteTras(pasos: readonly EstadoPaso[], tras: Paso): EstadoPaso | null {
  const precios = pasos.find((p) => p.paso === 'precios' && !p.hecho);
  if (tras === 'habitaciones' && precios) return precios;
  return siguiente(
    pasos.filter((p) => p.paso !== 'sede' && (p.paso !== tras || p.paso === 'precios')),
  );
}

export const obligatoriosPendientes = (pasos: readonly EstadoPaso[]): number =>
  pasos.filter((p) => !p.hecho && !esOpcional(p)).length;

export const estaCompleto = (pasos: readonly EstadoPaso[]): boolean => pasos.every((p) => p.hecho);
