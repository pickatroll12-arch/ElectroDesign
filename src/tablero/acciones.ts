// Cambios sobre el tablero de la hoja activa. Todos pasan por el historial
// de deshacer del proyecto.

import type { Pieza, Tablero } from '../model/types';
import { currentSheet, edit, getState, select } from '../model/store';
import { newId } from '../model/project';
import { dimsPieza, esItemConocido, getItem, propsIniciales } from './catalogo';
import {
  ajustar,
  cajaDe,
  caraDe,
  caraDims,
  EJE_RIEL,
  esRielHorizontal,
  estorbos,
  estructuraAutomatica,
  huecoEnRiel,
  medidasValidas,
  montadasEn,
  rielDe,
  soloEstructura,
  tableroNuevo,
  vaEnRiel,
  type Medidas,
} from './geometria';

const idPieza = () => newId('p');

/** Tablero de la hoja activa, o null si la hoja es de otro modo. */
export const tableroActual = (): Tablero | null => currentSheet(getState()).tablero ?? null;

function conTablero(fn: (t: Tablero) => void) {
  edit((_p, sheet) => {
    if (!sheet.tablero) sheet.tablero = tableroNuevo(idPieza);
    fn(sheet.tablero);
  });
}

/** Siguiente designación libre para un prefijo dentro del tablero: Q1, Q2... */
export function siguienteTag(t: Tablero, prefijo: string): string {
  let max = 0;
  for (const p of t.piezas) {
    const tag = p.props.tag ?? '';
    if (!tag.startsWith(prefijo)) continue;
    const resto = tag.slice(prefijo.length);
    if (/^\d+$/.test(resto)) max = Math.max(max, parseInt(resto, 10));
  }
  return `${prefijo}${max + 1}`;
}

function piezaNueva(t: Tablero, itemId: string): Pieza {
  const item = getItem(itemId);
  const props = propsIniciales(item);
  if (item.prefijo) props.tag = siguienteTag(t, item.prefijo);
  return { id: idPieza(), item: item.id, x: 0, y: 0, rot: 0, props };
}

/** Coloca un equipo con su centro en el punto dado de su cara. Devuelve su id. */
export function colocar(itemId: string, cx: number, cy: number): string | null {
  if (!esItemConocido(itemId)) return null;
  let id: string | null = null;
  conTablero((t) => {
    const p = piezaNueva(t, itemId);
    const d = dimsPieza(p);
    Object.assign(p, ajustar(t, p, cx - d.w / 2, cy - d.h / 2));
    t.piezas.push(p);
    id = p.id;
  });
  if (id) select([id]);
  return id;
}

/** Rieles horizontales de arriba hacia abajo. */
const rielesOrdenados = (t: Tablero) => t.piezas.filter(esRielHorizontal).sort((a, b) => b.y - a.y || a.x - b.x);

/**
 * Coloca un equipo en el primer lugar libre: los de riel, en el primer riel
 * con espacio; el resto, al centro de su cara.
 */
export function colocarEnLibre(itemId: string): string | null {
  if (!esItemConocido(itemId)) return null;
  let id: string | null = null;
  conTablero((t) => {
    const p = piezaNueva(t, itemId);
    const d = dimsPieza(p);
    const cara = caraDims(t.gabinete, caraDe(p));
    let pos: { x: number; y: number } | null = null;
    if (vaEnRiel(p)) {
      for (const riel of rielesOrdenados(t)) {
        const x = huecoEnRiel(riel, t.piezas, d.w);
        if (x !== null) {
          pos = { x, y: Math.round((riel.y + EJE_RIEL - d.h / 2) * 10) / 10 };
          break;
        }
      }
    }
    if (!pos) {
      // Se busca un lugar sin otros equipos, partiendo del centro de la cara.
      const otras = t.piezas.filter((o) => caraDe(o) === caraDe(p)).map(cajaDe);
      const libre = (x: number, y: number) =>
        !otras.some((o) => x < o.x + o.w && o.x < x + d.w && y < o.y + o.h && o.y < y + d.h);
      const x0 = Math.max(0, Math.round((cara.w - d.w) / 10) * 5);
      const y0 = Math.max(0, Math.round((cara.h - d.h) / 10) * 5);
      pos = { x: x0, y: y0 };
      busca: for (let r = 0; r <= 12; r++) {
        for (const dy of [0, -r, r]) {
          for (const dx of [0, r, -r]) {
            const x = x0 + dx * (d.w + 10);
            const y = y0 + dy * (d.h + 10);
            if (x < 0 || y < 0 || x + d.w > cara.w || y + d.h > cara.h) continue;
            if (libre(x, y)) {
              pos = { x, y };
              break busca;
            }
          }
        }
      }
      pos = vaEnRiel(p) ? pos : ajustar(t, p, pos.x, pos.y);
    }
    Object.assign(p, pos);
    t.piezas.push(p);
    id = p.id;
  });
  if (id) select([id]);
  return id;
}

/**
 * Mueve la selección respecto de una foto del tablero tomada al empezar el
 * arrastre. (x, y) es la esquina inferior izquierda deseada para la pieza que
 * se tomó; las demás la acompañan. Un riel se lleva los equipos que tiene montados.
 */
export function moverDesde(base: Tablero, ids: string[], principal: string, x: number, y: number) {
  const tomada = base.piezas.find((p) => p.id === principal);
  if (!tomada) return;
  const mueven = new Set(ids.includes(principal) ? ids : [principal]);
  for (const id of [...mueven]) {
    const p = base.piezas.find((q) => q.id === id);
    if (p && esRielHorizontal(p)) for (const m of montadasEn(p, base.piezas)) mueven.add(m.id);
  }
  const cara = caraDe(tomada);
  const destino = ajustar(base, tomada, x, y, mueven);
  const dx = destino.x - tomada.x;
  const dy = destino.y - tomada.y;
  conTablero((t) => {
    for (const p of t.piezas) {
      if (!mueven.has(p.id)) continue;
      const o = base.piezas.find((q) => q.id === p.id);
      if (!o || caraDe(o) !== cara) continue;
      p.x = Math.round((o.x + dx) * 10) / 10;
      p.y = Math.round((o.y + dy) * 10) / 10;
    }
  });
}

/** Desplaza la selección con el teclado. Los equipos de riel saltan al riel vecino. */
export function empujar(ids: string[], dx: number, dy: number) {
  const t = tableroActual();
  if (!t || ids.length === 0) return;
  const p = t.piezas.find((q) => q.id === ids[0]);
  if (!p) return;
  const riel = rielDe(p, t.piezas);
  if (riel && dy !== 0) {
    const d = dimsPieza(p);
    const rieles = rielesOrdenados(t);
    const i = rieles.findIndex((r) => r.id === riel.id);
    const otro = rieles[i + (dy > 0 ? -1 : 1)];
    if (otro) moverDesde(t, ids, p.id, p.x, otro.y + EJE_RIEL - d.h / 2);
    return;
  }
  if (riel) {
    // Sobre el riel se avanza sin el imán que pega un equipo al vecino.
    const cr = cajaDe(riel);
    const d = dimsPieza(p);
    const nx = Math.min(Math.max(p.x + dx, cr.x), cr.x + cr.w - d.w);
    conTablero((n) => {
      for (const q of n.piezas) if (ids.includes(q.id) && rielDe(q, t.piezas)?.id === riel.id) q.x = Math.round((q.x + nx - p.x) * 10) / 10;
    });
    return;
  }
  const mueven = new Set(ids);
  for (const id of ids) {
    const q = t.piezas.find((r) => r.id === id);
    if (q && esRielHorizontal(q)) for (const m of montadasEn(q, t.piezas)) mueven.add(m.id);
  }
  const lim = caraDims(t.gabinete, caraDe(p));
  const d = dimsPieza(p);
  const nx = Math.min(Math.max(p.x + dx, 0), Math.max(0, lim.w - d.w));
  const ny = Math.min(Math.max(p.y + dy, 0), Math.max(0, lim.h - d.h));
  conTablero((n) => {
    for (const q of n.piezas) {
      if (!mueven.has(q.id) || caraDe(q) !== caraDe(p)) continue;
      q.x = Math.round((q.x + nx - p.x) * 10) / 10;
      q.y = Math.round((q.y + ny - p.y) * 10) / 10;
    }
  });
}

/** Gira 90° manteniendo el centro. Un equipo de riel girado pasa a montaje libre. */
export function girar(ids: string[]) {
  if (ids.length === 0) return;
  conTablero((t) => {
    for (const p of t.piezas) {
      if (!ids.includes(p.id)) continue;
      const antes = dimsPieza(p);
      const cx = p.x + antes.w / 2;
      const cy = p.y + antes.h / 2;
      p.rot = p.rot === 0 ? 90 : 0;
      const d = dimsPieza(p);
      Object.assign(p, ajustar(t, p, cx - d.w / 2, cy - d.h / 2));
    }
  });
}

export function eliminar(ids: string[]) {
  if (ids.length === 0) return;
  conTablero((t) => {
    t.piezas = t.piezas.filter((p) => !ids.includes(p.id));
  });
  select([]);
}

/** Copia los equipos: los de riel quedan a continuación en el mismo riel. */
export function duplicar(ids: string[]) {
  if (ids.length === 0) return;
  const nuevos: string[] = [];
  conTablero((t) => {
    for (const o of t.piezas.filter((p) => ids.includes(p.id))) {
      const item = getItem(o.item);
      const copia: Pieza = { ...structuredClone(o), id: idPieza() };
      if (item.prefijo && o.props.tag) copia.props.tag = siguienteTag(t, item.prefijo);
      const d = dimsPieza(copia);
      const riel = rielDe(o, t.piezas);
      const hueco = riel ? huecoDesde(riel, t.piezas, d.w, o.x + d.w) : null;
      if (riel && hueco !== null) copia.x = hueco;
      else Object.assign(copia, ajustar(t, copia, o.x + (riel ? 0 : 20), o.y - (riel ? 0 : 20), new Set([o.id])));
      t.piezas.push(copia);
      nuevos.push(copia.id);
    }
  });
  select(nuevos);
}

/** Primer hueco del riel a partir de una posición; si no hay, el primero desde el inicio. */
function huecoDesde(riel: Pieza, piezas: readonly Pieza[], ancho: number, desde: number): number | null {
  const cr = cajaDe(riel);
  const ocupadas = montadasEn(riel, piezas)
    .map(cajaDe)
    .sort((a, b) => a.x - b.x);
  let x = Math.max(cr.x, desde);
  for (const o of ocupadas) {
    if (o.x + o.w <= x + 0.05) continue;
    if (o.x - x >= ancho - 0.05) break;
    x = o.x + o.w;
  }
  if (x + ancho <= cr.x + cr.w + 0.05) return Math.round(x * 10) / 10;
  return huecoEnRiel(riel, piezas, ancho);
}

export function setPropPieza(id: string, key: string, value: string) {
  conTablero((t) => {
    const p = t.piezas.find((q) => q.id === id);
    if (!p) return;
    const riel = rielDe(p, t.piezas);
    p.props[key] = value;
    // Si cambió de tamaño, un equipo de riel sigue centrado en su riel.
    if (riel && vaEnRiel(p)) {
      const d = dimsPieza(p);
      const cr = cajaDe(riel);
      p.y = Math.round((riel.y + EJE_RIEL - d.h / 2) * 10) / 10;
      p.x = Math.round(Math.min(Math.max(p.x, cr.x), Math.max(cr.x, cr.x + cr.w - d.w)) * 10) / 10;
    }
  });
}

/** Estira un riel, una canaleta o una barra hasta ocupar todo el ancho o el alto de la placa. */
export function estirar(id: string) {
  conTablero((t) => {
    const p = t.piezas.find((q) => q.id === id);
    if (!p || !getItem(p.item).lineal) return;
    const lim = caraDims(t.gabinete, caraDe(p));
    if (p.rot === 90) {
      p.y = 0;
      p.props.largo = String(Math.floor(lim.h));
    } else {
      p.x = 0;
      p.props.largo = String(Math.floor(lim.w));
    }
  });
}

/** Junta los equipos de un riel, de izquierda a derecha y sin espacios entre ellos. */
export function juntarRiel(rielId: string) {
  conTablero((t) => {
    const riel = t.piezas.find((q) => q.id === rielId);
    if (!riel) return;
    const montadas = montadasEn(riel, t.piezas).sort((a, b) => a.x - b.x);
    let x = montadas.length ? Math.max(riel.x, Math.min(montadas[0].x, riel.x + 10)) : riel.x;
    for (const p of montadas) {
      p.x = Math.round(x * 10) / 10;
      x += dimsPieza(p).w;
    }
  });
}

/** Tramo más corto de riel o canaleta que se conserva al cortar. */
const TRAMO_MINIMO = 40;
/** Espacio que se deja entre el equipo y el corte. */
const HOLGURA_CORTE = 5;

/**
 * Hace lugar a un equipo que va sobre la placa: corta los rieles y las
 * canaletas que pasan por debajo. Los tramos que quedarían muy cortos se quitan.
 */
export function despejar(id: string) {
  conTablero((t) => {
    const p = t.piezas.find((q) => q.id === id);
    if (!p) return;
    const cortar = new Set(estorbos(p, t.piezas).map((o) => o.id));
    if (cortar.size === 0) return;
    const c = cajaDe(p);
    const salida: Pieza[] = [];
    for (const o of t.piezas) {
      if (!cortar.has(o.id)) {
        salida.push(o);
        continue;
      }
      const b = cajaDe(o);
      const horizontal = o.rot === 0;
      const ini = horizontal ? b.x : b.y;
      const fin = ini + (horizontal ? b.w : b.h);
      const z0 = (horizontal ? c.x : c.y) - HOLGURA_CORTE;
      const z1 = (horizontal ? c.x + c.w : c.y + c.h) + HOLGURA_CORTE;
      const tramos: [number, number][] = [];
      if (z0 - ini >= TRAMO_MINIMO) tramos.push([ini, Math.floor(z0 - ini)]);
      if (fin - z1 >= TRAMO_MINIMO) tramos.push([Math.ceil(z1), Math.floor(fin - Math.ceil(z1))]);
      tramos.forEach(([desde, largo], i) => {
        // El primer tramo conserva la pieza original; el segundo es una pieza nueva.
        const tramo: Pieza = i === 0 ? o : { ...structuredClone(o), id: idPieza() };
        if (horizontal) tramo.x = desde;
        else tramo.y = desde;
        tramo.props.largo = String(largo);
        salida.push(tramo);
      });
    }
    t.piezas = salida;
  });
}

export function setDato(key: string, value: string) {
  conTablero((t) => {
    t.gabinete.datos[key] = value;
  });
}

/** Vuelve a enganchar los equipos de riel al riel más cercano. */
function reenganchar(t: Tablero) {
  for (const p of t.piezas) {
    if (!vaEnRiel(p) || p.item === 'riel') continue;
    Object.assign(p, ajustar(t, p, p.x, p.y));
  }
}

/** Cambia las medidas del gabinete. Si aún no hay equipos, rearma rieles y canaletas. */
export function setMedidas(m: Partial<Medidas>, datos: Record<string, string> = {}) {
  conTablero((t) => {
    const rearmar = soloEstructura(t);
    Object.assign(t.gabinete, medidasValidas({ ...t.gabinete, ...m }));
    Object.assign(t.gabinete.datos, datos);
    if (rearmar) t.piezas = estructuraAutomatica(t.gabinete, idPieza);
  });
}

/** Reemplaza rieles y canaletas por los que propone la app para el gabinete. */
export function armarEstructura() {
  conTablero((t) => {
    t.piezas = [...estructuraAutomatica(t.gabinete, idPieza), ...t.piezas.filter((p) => p.item !== 'riel' && p.item !== 'canaleta')];
    reenganchar(t);
  });
  select([]);
}
