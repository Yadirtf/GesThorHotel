import { describe, expect, it } from 'vitest';
import {
  baseDeUsuario,
  esUsuarioValido,
  leerIdentificador,
} from '../../../src/compartido/dominio/usuario';

describe('usuario corto para personal sin correo (#61)', () => {
  it('primer nombre y sede, sin tildes ni eñes ni espacios', () => {
    expect(baseDeUsuario('Ana María Gómez', 'Las Brisas')).toBe('ana.lasbrisas');
    expect(baseDeUsuario('  Íñigo ', 'Peñón del Río')).toBe('inigo.penondelrio');
    expect(baseDeUsuario('Ñañá', 'Centro')).toBe('nana.centro');
  });

  it('nombres raros dan una base válida, nunca una que la base de datos rechace', () => {
    expect(baseDeUsuario('J', 'Mar')).toBe('j.mar');
    expect(baseDeUsuario('!!!', 'Mar')).toBe('equipo.mar');
    expect(baseDeUsuario('2Pac', 'X')).toBe('pac.hotel');
    const larga = baseDeUsuario(
      'Maximilianoalejandrooo',
      'Sede con un nombre larguísimo de verdad',
    );
    expect(larga).toBe('maximilianoalejandro.sedeconunnombrelargu');
    for (const b of ['ana.lasbrisas', 'j.mar', larga, 'ana.lasbrisas99', 'ana.lasbrisas4821']) {
      expect(esUsuarioValido(b)).toBe(true);
    }
  });

  it('con @ es correo, sin @ es usuario; los dos en minúscula y sin espacios alrededor', () => {
    expect(leerIdentificador(' Ana@Hotel.CO ')).toEqual({ tipo: 'correo', valor: 'ana@hotel.co' });
    expect(leerIdentificador(' Ana.Brisas ')).toEqual({ tipo: 'usuario', valor: 'ana.brisas' });
    expect(esUsuarioValido('ana brisas')).toBe(false);
    expect(esUsuarioValido("ana.brisas'--")).toBe(false);
  });
});
