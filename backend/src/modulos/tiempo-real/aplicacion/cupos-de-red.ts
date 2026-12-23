export interface TopesRed {
  /** Autorizadas en toda la instancia. */
  readonly enInstancia: number;
  /** Sin autorizar en toda la instancia, aparte de las autorizadas: quien no ha entrado no le quita el lugar a un hotel. */
  readonly esperando: number;
  readonly esperandoPorRed: number;
  /** Aperturas por red en un minuto: el límite de peticiones HTTP no ve los WebSocket. */
  readonly porMinuto: number;
}

export const TOPES_RED: TopesRed = {
  enInstancia: 500,
  esperando: 200,
  esperandoPorRed: 20,
  porMinuto: 60,
};
const MINUTO_MS = 60_000;

interface DeUnaRed {
  esperando: number;
  aperturas: number;
  desde: number;
}

/** El lugar de una conexión. Las dos llamadas se pueden repetir sin contar dos veces. */
export interface Cupo {
  /** Ya se sabe quién es: deja de contar como en espera. false: la instancia está llena. */
  autorizar(): boolean;
  soltar(): void;
}

/** Cuenta las conexiones antes de saber de quién son, para que nadie sin sesión agote el servidor. */
export class CuposDeRed {
  private autorizadas = 0;
  /** En orden de llegada, con cómo cortar cada una. */
  private readonly enEspera = new Map<Cupo, () => void>();
  private readonly redes = new Map<string, DeUnaRed>();

  constructor(
    private readonly ahora: () => number,
    private readonly topes: TopesRed = TOPES_RED,
  ) {}

  /**
   * null: esa red ya tiene demasiadas. Con la espera llena sale la más antigua: la app se presenta apenas abre, así que
   * la que lleva más tiempo callada es la que menos falta hace.
   */
  tomar(red: string, cortar: () => void): Cupo | null {
    const deLaRed = this.leer(red);
    const { esperandoPorRed, porMinuto, esperando } = this.topes;
    if (deLaRed.esperando >= esperandoPorRed || deLaRed.aperturas >= porMinuto) return null;
    if (this.enEspera.size >= esperando) this.cortarLaMasAntigua();
    deLaRed.esperando += 1;
    deLaRed.aperturas += 1;
    this.redes.set(red, deLaRed);
    const cupo = this.nuevo(deLaRed);
    this.enEspera.set(cupo, cortar);
    return cupo;
  }

  /** Olvida las redes que ya no cuentan, para que el mapa no crezca con cada visitante. */
  limpiar(): void {
    for (const [red, datos] of this.redes) {
      if (datos.esperando === 0 && this.ahora() - datos.desde >= MINUTO_MS) this.redes.delete(red);
    }
  }

  private nuevo(deLaRed: DeUnaRed): Cupo {
    let autorizada = false;
    const dejarDeEsperar = (): boolean => {
      const esperaba = this.enEspera.delete(cupo);
      if (esperaba) deLaRed.esperando -= 1;
      return esperaba;
    };
    const cupo: Cupo = {
      autorizar: () => {
        if (this.autorizadas >= this.topes.enInstancia || !dejarDeEsperar()) return false;
        this.autorizadas += 1;
        autorizada = true;
        return true;
      },
      soltar: () => {
        dejarDeEsperar();
        if (autorizada) this.autorizadas -= 1;
        autorizada = false;
      },
    };
    return cupo;
  }

  private cortarLaMasAntigua(): void {
    const [masAntigua] = this.enEspera;
    if (!masAntigua) return;
    const [cupo, cortar] = masAntigua;
    cupo.soltar();
    cortar();
  }

  private leer(red: string): DeUnaRed {
    const ahora = this.ahora();
    const previa = this.redes.get(red);
    if (!previa) return { esperando: 0, aperturas: 0, desde: ahora };
    if (ahora - previa.desde >= MINUTO_MS) {
      previa.aperturas = 0;
      previa.desde = ahora;
    }
    return previa;
  }
}
