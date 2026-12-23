import { Dinero, type Resultado, exito, fallo, leerTextoVisible } from '@gesthor/dominio';
import { type Catalogo } from './catalogo.js';
import { esObjeto } from './es-objeto.js';
import { type CodigoModulo } from './modulo.js';
import { LIMITES_OFERTA, type ModuloSuelto, type Oferta, type PlanOferta } from './oferta.js';
import { ordenarModulos } from './seleccion.js';

/** Qué está mal y dónde: `planes.0.nombre`, para marcarlo en el formulario. */
export interface ProblemaOferta {
  readonly campo: string;
  readonly mensaje: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const enPesos = (pesos: bigint): string =>
  `$\u00a0${pesos.toString().replace(/\B(?=(\d{3})+$)/g, '.')}`;
/** «Básico» y «basico» son el mismo nombre para quien compara. */
const paraComparar = (nombre: string): string =>
  nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Lee una oferta que llega sin tipar (JSON de la consola, de la base o de la API) y devuelve todos sus problemas
 * juntos. Un borrador válido puede no estar listo para publicarse: eso lo dice `faltaParaPublicar`.
 */
export function leerOferta(
  catalogo: Catalogo,
  entrada: unknown,
): Resultado<Oferta, readonly ProblemaOferta[]> {
  const lector = new LectorOferta(catalogo);
  const { planes, sueltos } = esObjeto(entrada) ? entrada : {};
  if (!Array.isArray(planes) || !Array.isArray(sueltos)) {
    return fallo([{ campo: 'oferta', mensaje: 'La oferta no tiene la forma esperada' }]);
  }
  if (planes.length > LIMITES_OFERTA.planes) {
    return fallo([{ campo: 'planes', mensaje: `Caben hasta ${LIMITES_OFERTA.planes} planes` }]);
  }
  if (sueltos.length > catalogo.modulos.length) {
    return fallo([{ campo: 'sueltos', mensaje: 'Hay módulos repetidos' }]);
  }
  const oferta: Oferta = {
    catalogo,
    planes: planes.map((plan: unknown, i) => lector.plan(plan, `planes.${i}`)),
    sueltos: sueltos.map((suelto: unknown, i) => lector.suelto(suelto, `sueltos.${i}`)),
  };
  lector.repetidos(oferta);
  return lector.problemas.length > 0 ? fallo(lector.problemas) : exito(oferta);
}

/** Lo que no se entiende queda anotado y se reemplaza por un valor vacío: la oferta se descarta al final. */
class LectorOferta {
  readonly problemas: ProblemaOferta[] = [];
  constructor(private readonly catalogo: Catalogo) {}

  plan(entrada: unknown, en: string): PlanOferta {
    const plan = esObjeto(entrada) ? entrada : {};
    const { planId, recomendado } = plan;
    const { nombre, frase, precioHabitacion, minimoSede } = LIMITES_OFERTA;
    if (typeof planId !== 'string' || !UUID.test(planId))
      this.anotar(`${en}.planId`, 'Id inválido');
    if (typeof recomendado !== 'boolean') this.anotar(`${en}.recomendado`, 'Di si lo recomiendas');
    const leido: PlanOferta = {
      planId: String(planId),
      nombre: this.texto(plan['nombre'], `${en}.nombre`, nombre),
      frase: this.texto(plan['frase'], `${en}.frase`, frase),
      precioHabitacion: this.precio(
        plan['precioHabitacion'],
        `${en}.precioHabitacion`,
        precioHabitacion,
      ),
      minimoSede: this.precio(plan['minimoSede'], `${en}.minimoSede`, minimoSede),
      modulos: this.modulos(plan['modulos'], `${en}.modulos`),
      recomendado: recomendado === true,
    };
    if (leido.minimoSede.esMenorQue(leido.precioHabitacion) && !leido.minimoSede.esCero()) {
      this.anotar(`${en}.minimoSede`, 'No puede ser menor que el precio de una habitación');
    }
    return leido;
  }

  suelto(entrada: unknown, en: string): ModuloSuelto {
    const { modulo, precio } = esObjeto(entrada) ? entrada : {};
    if (!this.esOpcional(modulo)) this.anotar(`${en}.modulo`, 'No es un módulo del catálogo');
    return {
      modulo: String(modulo),
      precio: this.precio(precio, `${en}.precio`, LIMITES_OFERTA.suelto),
    };
  }

  repetidos({ planes, sueltos }: Oferta): void {
    planes.forEach((plan, i) => {
      const antes = planes.slice(0, i);
      if (antes.some((p) => p.planId === plan.planId)) {
        this.anotar(`planes.${i}.planId`, 'Id repetido');
      }
      if (antes.some((p) => paraComparar(p.nombre) === paraComparar(plan.nombre))) {
        this.anotar(`planes.${i}.nombre`, 'Ya hay un plan con ese nombre');
      }
      if (plan.recomendado && antes.some((p) => p.recomendado)) {
        this.anotar(`planes.${i}.recomendado`, 'Solo uno puede ser el recomendado');
      }
    });
    sueltos.forEach(({ modulo }, i) => {
      if (sueltos.slice(0, i).some((s) => s.modulo === modulo)) {
        this.anotar(`sueltos.${i}.modulo`, 'Ese módulo ya tiene precio');
      }
    });
  }

  private modulos(entrada: unknown, campo: string): readonly CodigoModulo[] {
    if (!Array.isArray(entrada) || entrada.length > this.catalogo.modulos.length) {
      this.anotar(campo, 'La lista de módulos no es válida');
      return [];
    }
    const codigos = entrada.filter((codigo: unknown) => this.esOpcional(codigo));
    if (codigos.length !== entrada.length || new Set(codigos).size !== codigos.length) {
      this.anotar(campo, 'Hay un módulo repetido o que no está en el catálogo');
      return [];
    }
    for (const { codigo, nombre } of this.catalogo.modulos.filter((m) =>
      codigos.includes(m.codigo),
    )) {
      const falta = this.catalogo.dependenciasDe(codigo).find((d) => !codigos.includes(d.codigo));
      if (falta) this.anotar(campo, `${nombre} necesita ${falta.nombre}`);
    }
    return ordenarModulos(this.catalogo, codigos);
  }

  private esOpcional(codigo: unknown): codigo is CodigoModulo {
    return typeof codigo === 'string' && this.catalogo.buscar(codigo)?.tipo === 'opcional';
  }

  private texto(entrada: unknown, campo: string, largo: { minimo: number; maximo: number }) {
    const texto =
      typeof entrada === 'string' && entrada.length <= largo.maximo * 10
        ? leerTextoVisible(entrada.normalize('NFC'), largo)
        : null;
    if (texto === null) this.anotar(campo, `Usa de ${largo.minimo} a ${largo.maximo} caracteres`);
    return texto ?? '';
  }

  private precio(entrada: unknown, campo: string, { minimo, maximo }: Rango): Dinero {
    const leido =
      typeof entrada === 'string' && entrada.length <= 20 ? Dinero.deTexto(entrada) : null;
    if (leido?.ok) {
      const { centavos } = leido.valor;
      const cabe = centavos >= minimo * 100n && centavos <= maximo * 100n && centavos % 100n === 0n;
      if (cabe) return leido.valor;
    }
    this.anotar(
      campo,
      `Escribe un valor entre ${enPesos(minimo)} y ${enPesos(maximo)}, sin centavos`,
    );
    return Dinero.cero();
  }

  private anotar(campo: string, mensaje: string): void {
    this.problemas.push({ campo, mensaje });
  }
}
type Rango = { readonly minimo: bigint; readonly maximo: bigint };
