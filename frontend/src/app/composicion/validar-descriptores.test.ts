import { describe, expect, it } from 'vitest';

import { funcionalidadesRegistradas } from './funcionalidades-registradas';
import { validarDescriptores } from './validar-descriptores';

const componer = () => () => null;
const ruta = (carpeta: string) => `../../funcionalidades/${carpeta}/composicion.ts`;

describe('validarDescriptores', () => {
  it('ordena por nombre para que la anidación no dependa del sistema de archivos', () => {
    const descriptores = validarDescriptores({
      [ruta('reservas')]: { nombre: 'reservas', componer },
      [ruta('caja')]: { nombre: 'caja', componer },
    });
    expect(descriptores.map((d) => d.nombre)).toEqual(['caja', 'reservas']);
  });

  it.each([undefined, null, 'texto', { nombre: 'caja' }, { componer }])(
    'falla si composicion.ts no exporta un descriptor (%o)',
    (valor) => {
      expect(() => validarDescriptores({ [ruta('caja')]: valor })).toThrow(
        /debe exportar "funcionalidad"/,
      );
    },
  );

  it.each(['otra', 'Caja', '../caja'])('falla si el nombre %s no es el de su carpeta', (nombre) => {
    expect(() => validarDescriptores({ [ruta('caja')]: { nombre, componer } })).toThrow(
      /debe ser el de su carpeta/,
    );
  });

  it('falla si la composición está en un .tsx', () => {
    expect(() =>
      validarDescriptores({
        '../../funcionalidades/caja/composicion.tsx': { nombre: 'caja', componer },
      }),
    ).toThrow(/va en composicion.ts/);
  });

  it('descubre las funcionalidades reales sin registrarlas a mano', () => {
    expect(funcionalidadesRegistradas.map((d) => d.nombre)).toContain('estado-servicio');
  });
});
