// Vista plana del tablero: las tres caras de frente, sin 3D. Sirve para
// trabajar con precisión y es la que queda cuando el equipo no puede dibujar
// en 3D (por ejemplo, un computador sin aceleración gráfica).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Cara, Pieza, Tablero } from '../model/types';
import { beginTransaction, endTransaction, getState, select, useStore } from '../model/store';
import { FONT } from '../symbols';
import { dimsPieza, esItemConocido, getItem, propsIniciales } from './catalogo';
import { ajustar } from './geometria';
import { colocar, moverDesde, tableroActual } from './acciones';
import { avisosMontaje } from './avisos';
import { CaraDibujada, deRecuadro, recuadroCara } from './dibujo';
import type { Cursor } from './vista';

interface View {
  x: number;
  y: number;
  /** Píxeles por milímetro. */
  k: number;
}

const SEPARACION = 90;
const TITULOS: Record<Cara, string> = {
  placa: 'Interior',
  puerta: 'Puerta por fuera',
  base: 'Pared inferior',
};

/** Dónde se dibuja cada cara: una al lado de la otra, alineadas por abajo. */
export function disposicion(t: Tablero): Record<Cara, { x: number; y: number; w: number; h: number }> {
  const g = t.gabinete;
  const base = recuadroCara(g, 'base');
  return {
    placa: { x: 0, y: 0, w: g.ancho, h: g.alto },
    puerta: { x: g.ancho + SEPARACION, y: 0, w: g.ancho, h: g.alto },
    base: { x: 2 * (g.ancho + SEPARACION), y: g.alto - base.h, w: base.w, h: base.h },
  };
}

const itemDeHerramienta = (tool: string) => (tool.startsWith('colocar:') && esItemConocido(tool.slice(8)) ? tool.slice(8) : null);

interface Arrastre {
  id: string;
  cara: Cara;
  dx: number;
  dy: number;
  base: Tablero;
  iniciado: boolean;
}

export function Vista2D({ tablero, onCursor }: { tablero: Tablero; onCursor?: (c: Cursor | null) => void }) {
  const selection = useStore((s) => s.selection);
  const tool = useStore((s) => s.tool);
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: -40, y: -60, k: 0.5 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [previa, setPrevia] = useState<Pieza | null>(null);
  const cajas = disposicion(tablero);
  const { ancho, alto, fondo } = tablero.gabinete;

  const encuadrar = useCallback(() => {
    const el = svgRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const total = { x: -30, y: -70, w: 3 * ancho + 2 * SEPARACION + 60, h: alto + 110 };
    // En pantallas angostas se parte mostrando solo el interior, que es donde más se trabaja.
    const w = r.width < 700 ? ancho + 60 : total.w;
    const k = Math.min(r.width / w, r.height / total.h);
    setView({ k, x: total.x - (r.width / k - w) / 2, y: total.y - (r.height / k - total.h) / 2 });
  }, [ancho, alto]);

  useLayoutEffect(() => {
    encuadrar();
  }, [encuadrar, fondo]);

  useEffect(() => {
    const alPedir = () => encuadrar();
    window.addEventListener('ed:vista3d', alPedir);
    window.addEventListener('resize', alPedir);
    return () => {
      window.removeEventListener('ed:vista3d', alPedir);
      window.removeEventListener('resize', alPedir);
    };
  }, [encuadrar]);

  // Gestos del puntero, con el estado más reciente siempre a mano.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const punteros = new Map<number, { x: number; y: number }>();
    let inicio = { x: 0, y: 0 };
    let movido = false;
    let arrastre: Arrastre | null = null;
    let paneo: { vx: number; vy: number } | null = null;
    let pellizco: { d: number; cx: number; cy: number; view: View } | null = null;
    let toque: string | null = null;

    const aMundo = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      const v = viewRef.current;
      return { x: (cx - r.left) / v.k + v.x, y: (cy - r.top) / v.k + v.y };
    };
    /** Punto del puntero en las coordenadas de una cara. */
    const enCara = (cara: Cara, cx: number, cy: number) => {
      const t = tableroActual();
      if (!t) return null;
      const m = aMundo(cx, cy);
      const c = disposicion(t)[cara];
      return deRecuadro(t.gabinete, cara, m.x - c.x, m.y - c.y);
    };
    const zoomEn = (cx: number, cy: number, factor: number, base: View) => {
      const r = el.getBoundingClientRect();
      const k = Math.min(20, Math.max(0.05, base.k * factor));
      const mx = (cx - r.left) / base.k + base.x;
      const my = (cy - r.top) / base.k + base.y;
      setView({ k, x: mx - (cx - r.left) / k, y: my - (cy - r.top) / k });
    };
    const soltar = () => {
      if (arrastre?.iniciado) endTransaction();
      arrastre = null;
      paneo = null;
    };

    const abajo = (ev: PointerEvent) => {
      punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      el.setPointerCapture(ev.pointerId);
      toque = null;
      if (punteros.size === 2) {
        soltar();
        movido = true;
        const [a, b] = [...punteros.values()];
        pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, view: viewRef.current };
        return;
      }
      inicio = { x: ev.clientX, y: ev.clientY };
      movido = false;
      const libre = () => (paneo = { vx: viewRef.current.x, vy: viewRef.current.y });
      if (ev.pointerType === 'mouse' && ev.button !== 0) return libre();
      if (itemDeHerramienta(getState().tool)) return libre();
      const id = (ev.target as Element).closest('[data-id]')?.getAttribute('data-id');
      const t = tableroActual();
      const p = id ? t?.piezas.find((q) => q.id === id) : null;
      if (!t || !p) return libre();
      const sel = getState().selection;
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
        select(sel.includes(p.id) ? sel.filter((i) => i !== p.id) : [...sel, p.id]);
        movido = true;
        return;
      }
      if (ev.pointerType !== 'mouse' && !sel.includes(p.id)) {
        toque = p.id;
        return libre();
      }
      const cara = getItem(p.item).cara;
      const pt = enCara(cara, ev.clientX, ev.clientY);
      if (!pt) return;
      if (!sel.includes(p.id)) select([p.id]);
      arrastre = { id: p.id, cara, dx: pt.x - p.x, dy: pt.y - p.y, base: t, iniciado: false };
    };

    const mover = (ev: PointerEvent) => {
      if (punteros.has(ev.pointerId)) punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pellizco && punteros.size >= 2) {
        const [a, b] = [...punteros.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const base = pellizco.view;
        const v = { ...base, x: base.x - (cx - pellizco.cx) / base.k, y: base.y - (cy - pellizco.cy) / base.k };
        zoomEn(cx, cy, d / Math.max(1, pellizco.d), v);
        return;
      }
      if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) > 5) movido = true;
      if (arrastre) {
        if (!arrastre.iniciado) {
          if (!movido) return;
          arrastre.iniciado = true;
          beginTransaction();
        }
        const pt = enCara(arrastre.cara, ev.clientX, ev.clientY);
        if (pt) {
          // En la pared inferior la pieza se toma por su borde más cercano al fondo.
          moverDesde(arrastre.base, getState().selection, arrastre.id, pt.x - arrastre.dx, pt.y - arrastre.dy);
          onCursorRef.current?.({ cara: arrastre.cara, x: pt.x - arrastre.dx, y: pt.y - arrastre.dy });
        }
        return;
      }
      if (paneo && punteros.size === 1 && movido) {
        const k = viewRef.current.k;
        setView({ k, x: paneo.vx - (ev.clientX - inicio.x) / k, y: paneo.vy - (ev.clientY - inicio.y) / k });
        return;
      }
      if (ev.pointerType !== 'mouse' || ev.buttons !== 0) return;
      const item = itemDeHerramienta(getState().tool);
      const t = tableroActual();
      if (!t) return;
      if (!item) {
        const pt = enCara('placa', ev.clientX, ev.clientY);
        onCursorRef.current?.(pt ? { cara: 'placa', ...pt } : null);
        return;
      }
      const def = getItem(item);
      const pt = enCara(def.cara, ev.clientX, ev.clientY);
      if (!pt) return;
      const nueva: Pieza = { id: '~previa', item, x: 0, y: 0, rot: 0, props: propsIniciales(def) };
      const d = dimsPieza(nueva);
      Object.assign(nueva, ajustar(t, nueva, pt.x - d.w / 2, pt.y - d.h / 2));
      setPrevia(nueva);
      onCursorRef.current?.({ cara: def.cara, x: nueva.x, y: nueva.y });
    };

    const arriba = (ev: PointerEvent) => {
      const estaba = punteros.delete(ev.pointerId);
      if (punteros.size < 2) pellizco = null;
      const eraArrastre = !!arrastre?.iniciado;
      soltar();
      if (!estaba || movido || eraArrastre || punteros.size > 0) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const item = itemDeHerramienta(getState().tool);
      if (item) {
        const pt = enCara(getItem(item).cara, ev.clientX, ev.clientY);
        if (pt) colocar(item, pt.x, pt.y);
      } else if (toque) select([toque]);
      else if (!(ev.target as Element).closest('[data-id]')) select([]);
    };

    const cancelar = (ev: PointerEvent) => {
      punteros.delete(ev.pointerId);
      pellizco = null;
      movido = true;
      soltar();
    };
    const rueda = (ev: WheelEvent) => {
      ev.preventDefault();
      zoomEn(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0015), viewRef.current);
    };
    const fuera = () => {
      setPrevia(null);
      onCursorRef.current?.(null);
    };

    el.addEventListener('pointerdown', abajo);
    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerup', arriba);
    el.addEventListener('pointercancel', cancelar);
    el.addEventListener('pointerleave', fuera);
    el.addEventListener('wheel', rueda, { passive: false });
    return () => {
      soltar();
      el.removeEventListener('pointerdown', abajo);
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerup', arriba);
      el.removeEventListener('pointercancel', cancelar);
      el.removeEventListener('pointerleave', fuera);
      el.removeEventListener('wheel', rueda);
    };
  }, []);

  const onCursorRef = useRef(onCursor);
  onCursorRef.current = onCursor;

  useEffect(() => {
    if (!itemDeHerramienta(tool)) setPrevia(null);
  }, [tool]);

  const [size, setSize] = useState({ w: 800, h: 600 });
  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const seleccion = new Set(selection);
  const problemas = new Set(avisosMontaje(tablero).flatMap((a) => a.piezas));
  const trazo = Math.max(0.3, 1 / view.k);
  const letra = Math.max(9, 13 / view.k);
  const medida = (cara: Cara) => {
    const g = tablero.gabinete;
    return cara === 'base' ? `${g.ancho} x ${g.fondo} mm` : `${g.ancho} x ${g.alto} mm`;
  };

  return (
    <svg
      ref={svgRef}
      className={`lienzo vista2d ${itemDeHerramienta(tool) ? 'colocando' : ''}`}
      viewBox={`${view.x} ${view.y} ${size.w / view.k} ${size.h / view.k}`}
    >
      {(['placa', 'puerta', 'base'] as Cara[]).map((cara) => {
        const c = cajas[cara];
        return (
          <g key={cara} transform={`translate(${c.x} ${c.y})`}>
            <text x={0} y={-letra * 0.6} fontFamily={FONT} fontSize={letra} fill="#fff" stroke="none">
              {TITULOS[cara]} · {medida(cara)}
            </text>
            <CaraDibujada tablero={tablero} cara={cara} trazo={trazo} seleccion={seleccion} problemas={problemas} previa={previa} />
          </g>
        );
      })}
    </svg>
  );
}
