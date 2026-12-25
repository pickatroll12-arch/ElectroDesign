// Revisión del tablero: avisos de montaje y avisos del pliego RIC N°02
// "Tableros eléctricos" de la SEC. Son ayudas para el proyectista: nunca
// impiden guardar ni exportar.

import type { Gabinete, Pieza, Tablero } from '../model/types';
import { corrienteDe, dimsPieza, getItem, num, usoDe } from './catalogo';
import {
  cajaDe,
  caraDe,
  caraDims,
  estorbos,
  fondoLibre,
  HOLGURA_PUERTA,
  margenPlaca,
  rielDe,
  saliente,
  seSolapan,
  separacion,
  vaEnRiel,
  Z_PLACA,
  type Caja,
} from './geometria';

export interface Aviso {
  clave: string;
  tipo: 'montaje' | 'norma';
  texto: string;
  /** Punto del RIC N°02 en que se apoya. */
  ref?: string;
  /** Piezas a las que se refiere, para destacarlas en la vista. */
  piezas: string[];
}

/** Nombre corto de una pieza para los mensajes: su designación o el nombre del equipo. */
export function nombreDe(p: Pieza): string {
  const tag = p.props.tag?.trim();
  return tag || getItem(p.item).nombre;
}

function lista(nombres: string[], max = 4): string {
  const unicos = [...new Set(nombres)];
  if (unicos.length <= max) {
    return unicos.length > 1 ? `${unicos.slice(0, -1).join(', ')} y ${unicos[unicos.length - 1]}` : (unicos[0] ?? '');
  }
  return `${unicos.slice(0, max).join(', ')} y ${unicos.length - max} más`;
}

const mm = (v: number) => `${Math.round(v * 10) / 10}`.replace('.', ',');

/** Mayor tensión escrita en el dato de tensión de servicio ("380/220 V" da 380). */
export function tensionDe(g: Gabinete): number {
  const numeros = (g.datos.tension ?? '').match(/\d+([.,]\d+)?/g)?.map((v) => num(v)) ?? [];
  return numeros.length ? Math.max(...numeros) : 380;
}

/** Circuitos del tablero: protecciones marcadas como "Circuito". */
export const circuitosDe = (t: Tablero) => t.piezas.filter((p) => usoDe(p) === 'Circuito');
export const generalesDe = (t: Tablero) => t.piezas.filter((p) => usoDe(p) === 'General');

/**
 * Tabla N°2.2 del RIC N°02: distancias mínimas en mm entre partes energizadas
 * desnudas dentro de un tablero, según la tensión de servicio.
 */
export function distanciasTabla22(tension: number): { superficie: number; aire: number; tierra: number } {
  if (tension <= 200) return { superficie: 20, aire: 15, tierra: 15 };
  if (tension <= 400) return { superficie: 35, aire: 20, tierra: 15 };
  return { superficie: 50, aire: 30, tierra: 30 };
}

/** Grado IP mínimo según el lugar de instalación (RIC N°02, punto 6.1.21). */
export function ipMinimo(ubicacion: string): { solidos: number; agua: number; texto: string } {
  if (ubicacion === 'Exterior bajo techo') return { solidos: 4, agua: 4, texto: 'IP44' };
  if (ubicacion === 'Intemperie') return { solidos: 5, agua: 4, texto: 'IP54' };
  if (ubicacion === 'Lugar mojado') return { solidos: 4, agua: 4, texto: 'IPX4' };
  return { solidos: 4, agua: 1, texto: 'IP41' };
}

/** Rectángulo que ocupa el cobre de una barra, sin sus aisladores. */
function cobre(p: Pieza): Caja {
  const c = cajaDe(p);
  const a = num((p.props.seccion ?? '20x5').split('x')[0], 20);
  return p.rot === 90 ? { x: c.x + (c.w - a) / 2, y: c.y, w: a, h: c.h } : { x: c.x, y: c.y + (c.h - a) / 2, w: c.w, h: a };
}

const LUGAR = { placa: 'la placa de montaje', puerta: 'la puerta', base: 'la pared inferior' } as const;

export function revisar(t: Tablero): Aviso[] {
  return [...avisosMontaje(t), ...avisosNorma(t)];
}

// ---------- montaje ----------

export function avisosMontaje(t: Tablero): Aviso[] {
  const g = t.gabinete;
  const avisos: Aviso[] = [];
  const m = margenPlaca(g);

  for (const p of t.piezas) {
    const cara = caraDe(p);
    const c = cajaDe(p);
    const lim = caraDims(g, cara);
    if (c.x < -0.5 || c.y < -0.5 || c.x + c.w > lim.w + 0.5 || c.y + c.h > lim.h + 0.5) {
      avisos.push({
        clave: `fuera:${p.id}`,
        tipo: 'montaje',
        texto: `${nombreDe(p)} queda fuera de ${LUGAR[cara]}.`,
        piezas: [p.id],
      });
    }
    if (cara === 'placa') {
      if (vaEnRiel(p) && !rielDe(p, t.piezas)) {
        avisos.push({
          clave: `sinriel:${p.id}`,
          tipo: 'montaje',
          texto: `${nombreDe(p)} va en riel DIN y no tiene un riel debajo.`,
          piezas: [p.id],
        });
      }
      const s = saliente(p, t.piezas);
      const libre = fondoLibre(g);
      if (s > libre - HOLGURA_PUERTA) {
        avisos.push({
          clave: `fondo:${p.id}`,
          tipo: 'montaje',
          texto: `${nombreDe(p)} sobresale ${mm(s)} mm de la placa y el gabinete deja ${mm(libre)} mm hasta la puerta. Hace falta un gabinete más profundo.`,
          piezas: [p.id],
        });
      }
    }
    if (cara === 'base' && c.y < Z_PLACA + 2) {
      avisos.push({
        clave: `tras:${p.id}`,
        tipo: 'montaje',
        texto: `${nombreDe(p)} queda detrás de la placa de montaje: no se podría cablear.`,
        piezas: [p.id],
      });
    }
  }

  const porCara = { placa: [] as Pieza[], puerta: [] as Pieza[], base: [] as Pieza[] };
  for (const p of t.piezas) porCara[caraDe(p)].push(p);

  // Equipos puestos encima de un riel o de una canaleta: un aviso por equipo.
  const cuenta = (n: number, uno: string, varios: string) => (n === 1 ? uno : `${n} ${varios}`);
  for (const p of porCara.placa) {
    const debajo = estorbos(p, t.piezas);
    if (debajo.length === 0) continue;
    const rieles = debajo.filter((o) => o.item === 'riel').length;
    const canaletas = debajo.length - rieles;
    const partes = [
      ...(canaletas ? [cuenta(canaletas, 'una canaleta', 'canaletas')] : []),
      ...(rieles ? [cuenta(rieles, 'un riel DIN', 'rieles DIN')] : []),
    ];
    avisos.push({
      clave: `encima:${p.id}`,
      tipo: 'montaje',
      texto: `${nombreDe(p)} queda encima de ${partes.join(' y de ')}. En sus propiedades, «Hacer lugar» corta lo que estorba.`,
      piezas: [p.id],
    });
  }

  // Equipos montados uno sobre otro en la misma cara.
  const estructura = (p: Pieza) => p.item === 'riel' || p.item === 'canaleta';
  const permitido = (a: Pieza, b: Pieza) =>
    // Lo que va sobre rieles y canaletas ya se avisó arriba, por equipo.
    (estructura(a) && !estructura(b)) ||
    (a.item === 'canaleta' && b.item === 'canaleta') ||
    (a.item === 'tc' && b.item === 'barra');
  for (const piezas of Object.values(porCara)) {
    const cajas = piezas.map(cajaDe);
    for (let i = 0; i < piezas.length; i++) {
      for (let j = i + 1; j < piezas.length; j++) {
        if (!seSolapan(cajas[i], cajas[j])) continue;
        const a = piezas[i];
        const b = piezas[j];
        if (permitido(a, b) || permitido(b, a)) continue;
        avisos.push({
          clave: `solape:${a.id}:${b.id}`,
          tipo: 'montaje',
          texto: `${nombreDe(a)} y ${nombreDe(b)} ocupan el mismo lugar.`,
          piezas: [a.id, b.id],
        });
      }
    }
  }

  // Lo que va en la puerta no puede chocar con lo montado en la placa al cerrar.
  for (const dp of porCara.puerta) {
    const dd = dimsPieza(dp);
    if (dd.d <= 0) continue;
    const cd = cajaDe(dp);
    const zPuerta = g.fondo - dd.d;
    const choques = porCara.placa.filter((pp) => {
      const cp = cajaDe(pp);
      const enMundo = { x: cp.x + m, y: cp.y + m, w: cp.w, h: cp.h };
      return seSolapan(cd, enMundo) && Z_PLACA + saliente(pp, t.piezas) > zPuerta;
    });
    if (choques.length) {
      avisos.push({
        clave: `puerta:${dp.id}`,
        tipo: 'montaje',
        texto: `${nombreDe(dp)} choca con ${lista(choques.map(nombreDe))} al cerrar la puerta.`,
        piezas: [dp.id, ...choques.map((c) => c.id)],
      });
    }
  }
  return avisos;
}

// ---------- RIC N°02 ----------

export function avisosNorma(t: Tablero): Aviso[] {
  const g = t.gabinete;
  const d = g.datos;
  const avisos: Aviso[] = [];
  const norma = (clave: string, ref: string, texto: string, piezas: string[] = []) =>
    avisos.push({ clave, tipo: 'norma', ref: `RIC N°02, ${ref}`, texto, piezas });

  const circuitos = circuitosDe(t);
  const generales = generalesDe(t);
  const n = circuitos.length;
  const hayEquipos = t.piezas.some((p) => !['riel', 'canaleta'].includes(p.item));
  if (!hayEquipos) return avisos;

  // 5.3.5: datos de la placa de características.
  const faltan = [
    !d.nombre?.trim() && 'nombre del tablero',
    !d.marca?.trim() && 'marca de fabricación',
    !d.tension?.trim() && 'tensión de servicio',
    !d.corriente?.trim() && 'corriente nominal',
    !d.fases?.trim() && 'número de fases',
  ].filter(Boolean) as string[];
  if (faltan.length) {
    norma('placa', 'punto 5.3.5', `Faltan datos para la placa de características: ${lista(faltan, 5)}.`);
  }

  // 6.1.3: cubierta cubre equipos y puerta exterior.
  if (d.cubierta === 'No') {
    norma('cubierta', 'punto 6.1.3', 'Todos los tableros llevan una cubierta cubre equipos además de la puerta exterior.');
  }

  // 6.1.16.1: cableado interior en bandejas portaconductores no metálicas.
  if (n >= 8 && !t.piezas.some((p) => p.item === 'canaleta')) {
    norma(
      'canaletas',
      'punto 6.1.16.1',
      `Con ${n} circuitos, el cableado entre equipos va en canaletas no metálicas, ocupadas como máximo al 50 % de su sección.`,
    );
  }

  // 6.1.16.3: reserva del 25 % en riel DIN para ampliaciones.
  const rieles = t.piezas.filter((p) => p.item === 'riel');
  const enRiel = t.piezas.filter((p) => rielDe(p, t.piezas));
  const totalRiel = rieles.reduce((s, r) => s + num(r.props.largo, 0), 0);
  const ocupado = enRiel.reduce((s, p) => s + dimsPieza(p).w, 0);
  if (ocupado > 0 && totalRiel - ocupado < 0.25 * ocupado) {
    norma(
      'reserva',
      'punto 6.1.16.3',
      `Quedan ${mm(Math.max(0, totalRiel - ocupado))} mm libres de riel DIN. Para dejar la ampliación del 25 % se necesitan al menos ${mm(0.25 * ocupado)} mm.`,
    );
  }

  // 6.1.20 y tabla N°2.2: distancias entre partes energizadas desnudas.
  const tension = tensionDe(g);
  const dist = distanciasTabla22(tension);
  const barras = t.piezas.filter((p) => p.item === 'barra');
  const vivas = barras.filter((b) => b.props.fase !== 'T.P.');
  const tierras = [...barras.filter((b) => b.props.fase === 'T.P.'), ...t.piezas.filter((p) => p.item === 'barra_tierra')];
  for (let i = 0; i < vivas.length; i++) {
    for (let j = i + 1; j < vivas.length; j++) {
      const a = vivas[i];
      const b = vivas[j];
      if ((a.props.fase || 'R') === (b.props.fase || 'R')) continue;
      const s = separacion(cobre(a), cobre(b));
      const par = `las barras ${a.props.fase || 'R'} y ${b.props.fase || 'R'}`;
      if (s < dist.aire) {
        norma(
          `dist:${a.id}:${b.id}`,
          'punto 6.1.20 y tabla N°2.2',
          `Entre ${par} hay ${mm(s)} mm. Para ${tension} V la tabla pide ${dist.aire} mm al aire entre partes de distinta polaridad.`,
          [a.id, b.id],
        );
      } else if (s < dist.superficie) {
        norma(
          `dist:${a.id}:${b.id}`,
          'punto 6.1.20 y tabla N°2.2',
          `Entre ${par} hay ${mm(s)} mm: cumple al aire (${dist.aire} mm), pero si comparten un mismo soporte aislante la tabla pide ${dist.superficie} mm.`,
          [a.id, b.id],
        );
      }
    }
    for (const tp of tierras) {
      const s = separacion(cobre(vivas[i]), tp.item === 'barra' ? cobre(tp) : cajaDe(tp));
      if (s < dist.tierra) {
        norma(
          `tierra:${vivas[i].id}:${tp.id}`,
          'punto 6.1.20 y tabla N°2.2',
          `La barra ${vivas[i].props.fase || 'R'} queda a ${mm(s)} mm de la barra de tierra. Para ${tension} V la tabla pide ${dist.tierra} mm respecto de tierra.`,
          [vivas[i].id, tp.id],
        );
      }
    }
  }

  // 6.1.21: grado de protección según el lugar.
  const ip = /IP\s*([0-9X])([0-9X])/i.exec(d.ip ?? '');
  const minimo = ipMinimo(d.ubicacion ?? 'Interior');
  if (!ip) {
    norma('ip', 'punto 6.1.21', `Indica el grado IP del gabinete. Para ${lugarIP(d.ubicacion)} el mínimo es ${minimo.texto}.`);
  } else {
    const solidos = ip[1].toUpperCase() === 'X' ? 0 : Number(ip[1]);
    const agua = ip[2].toUpperCase() === 'X' ? 0 : Number(ip[2]);
    const soloAgua = d.ubicacion === 'Lugar mojado';
    if ((!soloAgua && solidos < minimo.solidos) || agua < minimo.agua) {
      norma('ip', 'punto 6.1.21', `El gabinete es ${d.ip} y para ${lugarIP(d.ubicacion)} el mínimo es ${minimo.texto}.`);
    }
  }

  // 6.1.22: altura de los dispositivos de comando o accionamiento.
  const base = num(d.alturaBase, NaN);
  if (d.montaje !== 'Autosoportado' && Number.isFinite(base)) {
    const m = margenPlaca(g);
    const bajos: Pieza[] = [];
    const altos: Pieza[] = [];
    for (const p of t.piezas) {
      if (getItem(p.item).rol !== 'comando') continue;
      const cara = caraDe(p);
      if (cara === 'base') continue;
      const altura = base + (cara === 'placa' ? m + p.y : p.y);
      if (altura < 450) bajos.push(p);
      else if (altura > 2000) altos.push(p);
    }
    if (bajos.length) {
      norma(
        'altura-baja',
        'punto 6.1.22',
        `${lista(bajos.map(nombreDe))} ${bajos.length > 1 ? 'quedan' : 'queda'} a menos de 0,45 m del piso terminado, medido a la base del dispositivo.`,
        bajos.map((p) => p.id),
      );
    }
    if (altos.length) {
      norma(
        'altura-alta',
        'punto 6.1.22',
        `${lista(altos.map(nombreDe))} ${altos.length > 1 ? 'quedan' : 'queda'} a más de 2,0 m del piso terminado, medido a la base del dispositivo.`,
        altos.map((p) => p.id),
      );
    }
  }

  // 6.2.3: barras desnudas con barrera contra contacto directo.
  const sinBarrera = vivas.filter((b) => b.props.barrera !== 'Sí');
  if (sinBarrera.length) {
    norma(
      'barrera',
      'punto 6.2.3',
      'Las barras desnudas llevan una barrera contra contacto directo y el símbolo de riesgo eléctrico. La cubierta cubre equipos no cuenta como única protección.',
      sinBarrera.map((b) => b.id),
    );
  }

  // 6.2.9: secuencia R-S-T de izquierda a derecha y de arriba hacia abajo.
  const orden = ['R', 'S', 'T'];
  const fases = barras.filter((b) => orden.includes(b.props.fase || 'R'));
  let invertidas = false;
  for (const a of fases) {
    for (const b of fases) {
      if (orden.indexOf(a.props.fase || 'R') >= orden.indexOf(b.props.fase || 'R')) continue;
      const ca = cajaDe(a);
      const cb = cajaDe(b);
      const apiladas = ca.y >= cb.y + cb.h - 0.5 || cb.y >= ca.y + ca.h - 0.5;
      const alLado = ca.x >= cb.x + cb.w - 0.5 || cb.x >= ca.x + ca.w - 0.5;
      // "a" va antes que "b": debe quedar más arriba o, si están lado a lado, más a la izquierda.
      if (apiladas ? ca.y < cb.y : alLado && ca.x > cb.x) invertidas = true;
    }
  }
  if (invertidas) {
    norma(
      'secuencia',
      'punto 6.2.9',
      'Las barras van en secuencia R, S, T de izquierda a derecha, de arriba hacia abajo y de adelante hacia atrás, con colores azul, negro y rojo.',
      fases.map((b) => b.id),
    );
  }

  // 6.2.12: regletas de conexión para los consumos externos.
  if (n >= 8 && !t.piezas.some((p) => getItem(p.item).rol === 'bornes')) {
    norma(
      'regletas',
      'punto 6.2.12',
      `Con ${n} circuitos, las salidas hacia los consumos externos se conectan en regletas de bornes.`,
    );
  }

  // 6.2.13: instrumentos de tensión y corriente desde 100 A.
  const corrienteTablero = Math.max(num(d.corriente, 0), ...generales.map(corrienteDe));
  if (corrienteTablero >= 100) {
    const hayAnalizador = t.piezas.some((p) => p.item === 'analizador');
    const hayV = t.piezas.some((p) => p.item === 'instrumento' && (p.props.magnitud || 'V') === 'V');
    const hayA = t.piezas.some((p) => p.item === 'instrumento' && p.props.magnitud === 'A');
    if (!hayAnalizador && !(hayV && hayA)) {
      const falta = hayV ? 'de corriente' : hayA ? 'de tensión' : 'de tensión y de corriente';
      norma(
        'instrumentos',
        'punto 6.2.13',
        `El tablero es de ${mm(corrienteTablero)} A: desde 100 A lleva instrumentos que midan tensión y corriente en cada fase. Falta el instrumento ${falta}.`,
      );
    }
  }

  // 6.2.14: indicador de presencia de energía en cada fase.
  const pilotos = t.piezas.filter((p) => getItem(p.item).rol === 'piloto');
  const nFases = d.fases === '1' ? 1 : d.fases === '2' ? 2 : 3;
  if (n > 3 && pilotos.length < nFases) {
    norma(
      'pilotos',
      'punto 6.2.14',
      nFases === 1
        ? 'Falta la luz piloto que indique presencia de energía a la entrada del alimentador.'
        : `Hay ${pilotos.length} de las ${nFases} luces piloto que indican presencia de energía en cada fase a la entrada del alimentador.`,
    );
  }

  // 6.2.15: control, luces piloto e instrumentos en circuitos propios de 10 A como máximo.
  const instrumentos = t.piezas.filter((p) => getItem(p.item).rol === 'instrumento');
  const auxiliares = t.piezas.filter((p) => usoDe(p) === 'Auxiliar');
  if (pilotos.length + instrumentos.length > 0 && auxiliares.length === 0) {
    norma(
      'auxiliar',
      'punto 6.2.15',
      'Las luces piloto y los instrumentos se alimentan desde circuitos independientes con una protección de 10 A como máximo. Agrega un disyuntor o un portafusible y márcalo como Auxiliar.',
    );
  }
  const grandes = auxiliares.filter((p) => corrienteDe(p) > 10);
  if (grandes.length) {
    norma(
      'auxiliar-10a',
      'punto 6.2.15',
      `${lista(grandes.map(nombreDe))} ${grandes.length > 1 ? 'protegen' : 'protege'} circuitos de control o medida con más de 10 A.`,
      grandes.map((p) => p.id),
    );
  }

  // 6.1.15 y 6.4.1: puesta a tierra de las partes metálicas.
  const hayTierra =
    tierras.length > 0 || t.piezas.some((p) => p.item === 'bornes' && p.props.tipo === 'Tierra');
  if (!hayTierra) {
    norma(
      'tierra',
      'puntos 6.1.15 y 6.4.1',
      'Falta la barra o regleta de tierra de protección, donde se conectan las partes metálicas del tablero y los conductores de protección.',
    );
  }

  // 6.6.1 y 6.6.2: protección general de los tableros de distribución.
  if (n > 3 && generales.length === 0) {
    norma(
      'general',
      'punto 6.6.2',
      'Falta el interruptor o disyuntor general de corte omnipolar. Agrégalo y márcalo como General.',
    );
  }
  if (n > 25 * Math.max(1, generales.length)) {
    norma(
      'circuitos',
      'punto 6.6.1',
      `Hay ${n} circuitos para ${generales.length || 1} protección general: en un tablero de distribución el máximo es 25 circuitos por cada protección general.`,
    );
  }

  return avisos;
}

function lugarIP(ubicacion: string | undefined): string {
  if (ubicacion === 'Exterior bajo techo') return 'exterior bajo techo';
  if (ubicacion === 'Intemperie') return 'la intemperie';
  if (ubicacion === 'Lugar mojado') return 'lugares mojados';
  return 'interior';
}

// ---------- canaletas ----------

/** Área aproximada de un conductor flexible de aislación simple, con su aislación, en mm². */
const AREA_CONDUCTOR: [string, number][] = [
  ['1,5', 8.6],
  ['2,5', 11.9],
  ['4', 15.2],
  ['6', 19.6],
  ['10', 33.2],
];

/** Cuántos conductores caben en una canaleta ocupándola al 50 % (RIC N°02, 6.1.16.1). */
export function capacidadCanaleta(p: Pieza): { util: number; conductores: { seccion: string; cantidad: number }[] } {
  const [a, b] = (p.props.seccion || '40x60').split('x').map((v) => num(v, 40));
  const util = (Math.max(0, a - 2) * Math.max(0, b - 2)) / 2;
  return { util, conductores: AREA_CONDUCTOR.map(([seccion, area]) => ({ seccion, cantidad: Math.floor(util / area) })) };
}
