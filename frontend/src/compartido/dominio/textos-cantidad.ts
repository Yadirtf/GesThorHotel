export const textoNoches = (n: number): string => (n === 1 ? '1 noche' : `${n} noches`);

export const textoPersonas = (n: number): string => (n === 1 ? '1 persona' : `${n} personas`);

export const textoHabitaciones = (n: number): string =>
  n === 1 ? '1 habitación' : `${n} habitaciones`;
