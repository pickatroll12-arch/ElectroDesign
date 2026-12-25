// Vista 3D interactiva del tablero. Se carga aparte del resto de la app para
// que el motor 3D solo se descargue cuando se abre un tablero.

import { useEffect, useRef } from 'react';
import type { Cara, Pieza, Tablero } from '../model/types';
import { beginTransaction, endTransaction, getState, select, useStore } from '../model/store';
import { dimsPieza, esItemConocido, getItem, propsIniciales } from './catalogo';
import { ajustar } from './geometria';
import { colocar, moverDesde, tableroActual } from './acciones';
import { avisosMontaje } from './avisos';
import { Escena } from './escena';
import { vistaActiva, type Cursor, type EstadoPuerta, type Vista } from './vista';

interface Arrastre {
  id: string;
  cara: Cara;
  z: number;
  dx: number;
  dy: number;
  base: Tablero;
  iniciado: boolean;
}

interface Props {
  tablero: Tablero;
  puerta: EstadoPuerta;
  onCursor?: (c: Cursor | null) => void;
  /** El equipo no puede dibujar en 3D: se avisa para pasar a la vista plana. */
  onSinWebGL: (motivo: string) => void;
}

const itemDeHerramienta = (tool: string) => (tool.startsWith('colocar:') && esItemConocido(tool.slice(8)) ? tool.slice(8) : null);

export default function Vista3D({ tablero, puerta, onCursor, onSinWebGL }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const escena = useRef<Escena | null>(null);
  const selection = useStore((s) => s.selection);
  const tool = useStore((s) => s.tool);
  const cursor = useRef(onCursor);
  cursor.current = onCursor;
  const sinWebGL = useRef(onSinWebGL);
  sinWebGL.current = onSinWebGL;

  // Crea la escena y conecta los gestos del puntero.
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    let e: Escena;
    try {
      e = new Escena(el);
    } catch (err) {
      sinWebGL.current(err instanceof Error ? err.message : String(err));
      return;
    }
    escena.current = e;
    vistaActiva.escena = e;
    (el as unknown as { __escena?: Escena }).__escena = e;

    const medir = () => {
      const r = el.getBoundingClientRect();
      e.tamano(r.width, r.height);
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    medir();
    const t0 = tableroActual();
    if (t0) e.sincronizar(t0);

    const punteros = new Set<number>();
    let inicio = { x: 0, y: 0 };
    let movido = false;
    let arrastre: Arrastre | null = null;
    let toque: string | null = null;
    let enVacio = false;
    /** El gesto en curso empezó dentro de la vista. */
    let presionado = false;

    const soltarArrastre = () => {
      if (arrastre?.iniciado) endTransaction();
      arrastre = null;
      e.controles.enabled = true;
    };

    const abajo = (ev: PointerEvent) => {
      punteros.add(ev.pointerId);
      toque = null;
      enVacio = false;
      if (punteros.size > 1) {
        // Dos dedos: es zoom o desplazamiento de la vista, no un arrastre.
        soltarArrastre();
        movido = true;
        return;
      }
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      presionado = true;
      inicio = { x: ev.clientX, y: ev.clientY };
      movido = false;
      if (itemDeHerramienta(getState().tool)) return;
      const hit = e.elegir(ev.clientX, ev.clientY);
      if (!hit) {
        enVacio = true;
        return;
      }
      const sel = getState().selection;
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
        select(sel.includes(hit.id) ? sel.filter((i) => i !== hit.id) : [...sel, hit.id]);
        movido = true;
        e.controles.enabled = false;
        return;
      }
      // Con el dedo, un equipo solo se arrastra si ya estaba seleccionado: así
      // girar la vista no mueve nada por accidente.
      if (ev.pointerType !== 'mouse' && !sel.includes(hit.id)) {
        toque = hit.id;
        return;
      }
      const t = tableroActual();
      const p = t?.piezas.find((q) => q.id === hit.id);
      const pt = e.puntoEnCara(hit.cara, ev.clientX, ev.clientY, hit.z);
      if (!t || !p || !pt) return;
      if (!sel.includes(hit.id)) select([hit.id]);
      arrastre = { id: hit.id, cara: hit.cara, z: hit.z, dx: pt.x - p.x, dy: pt.y - p.y, base: t, iniciado: false };
      e.controles.enabled = false;
    };

    const mover = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) > 5) movido = true;
      if (arrastre) {
        if (!arrastre.iniciado) {
          if (!movido) return;
          arrastre.iniciado = true;
          beginTransaction();
        }
        const pt = e.puntoEnCara(arrastre.cara, ev.clientX, ev.clientY, arrastre.z);
        if (pt) {
          moverDesde(arrastre.base, getState().selection, arrastre.id, pt.x - arrastre.dx, pt.y - arrastre.dy);
          cursor.current?.({ cara: arrastre.cara, x: pt.x - arrastre.dx, y: pt.y - arrastre.dy });
        }
        return;
      }
      if (ev.pointerType !== 'mouse' || ev.buttons !== 0 || !el.contains(ev.target as Node)) return;
      const item = itemDeHerramienta(getState().tool);
      const t = tableroActual();
      if (!t) return;
      if (!item) {
        const pt = e.puntoEnCara('placa', ev.clientX, ev.clientY);
        cursor.current?.(pt ? { cara: 'placa', ...pt } : null);
        return;
      }
      // Vista previa del equipo en el lugar donde quedaría.
      const def = getItem(item);
      const pt = e.puntoEnCara(def.cara, ev.clientX, ev.clientY);
      if (!pt) {
        e.mostrarFantasma(null);
        return;
      }
      const previa: Pieza = { id: '~previa', item, x: 0, y: 0, rot: 0, props: propsIniciales(def) };
      const d = dimsPieza(previa);
      Object.assign(previa, ajustar(t, previa, pt.x - d.w / 2, pt.y - d.h / 2));
      e.mostrarFantasma(previa, t.piezas);
      cursor.current?.({ cara: def.cara, x: previa.x, y: previa.y });
    };

    const arriba = (ev: PointerEvent) => {
      punteros.delete(ev.pointerId);
      const eraArrastre = !!arrastre?.iniciado;
      soltarArrastre();
      if (!presionado) return;
      if (punteros.size === 0) presionado = false;
      if (movido || eraArrastre || punteros.size > 0) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const item = itemDeHerramienta(getState().tool);
      if (item) {
        const pt = e.puntoEnCara(getItem(item).cara, ev.clientX, ev.clientY);
        if (pt) colocar(item, pt.x, pt.y);
      } else if (toque) select([toque]);
      else if (enVacio) select([]);
    };

    const cancelar = (ev: PointerEvent) => {
      punteros.delete(ev.pointerId);
      if (punteros.size === 0) presionado = false;
      movido = true;
      soltarArrastre();
    };
    const fuera = () => {
      e.mostrarFantasma(null);
      cursor.current?.(null);
    };
    const vista = (ev: Event) => {
      const v = (ev as CustomEvent<Vista | 'encuadrar'>).detail;
      if (v === 'encuadrar') e.encuadrar();
      else e.vista(v);
    };

    // En la fase de captura, para decidir antes que los controles de la cámara.
    el.addEventListener('pointerdown', abajo, true);
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', arriba);
    window.addEventListener('pointercancel', cancelar);
    el.addEventListener('pointerleave', fuera);
    window.addEventListener('ed:vista3d', vista);

    return () => {
      soltarArrastre();
      ro.disconnect();
      el.removeEventListener('pointerdown', abajo, true);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', arriba);
      window.removeEventListener('pointercancel', cancelar);
      el.removeEventListener('pointerleave', fuera);
      window.removeEventListener('ed:vista3d', vista);
      if (vistaActiva.escena === e) vistaActiva.escena = null;
      escena.current = null;
      e.liberar();
    };
  }, []);

  useEffect(() => {
    const e = escena.current;
    if (!e) return;
    e.sincronizar(tablero);
    e.marcar(tablero, new Set(selection), new Set(avisosMontaje(tablero).flatMap((a) => a.piezas)));
  }, [tablero, selection]);

  useEffect(() => {
    escena.current?.setPuerta(puerta);
  }, [puerta]);

  useEffect(() => {
    if (!itemDeHerramienta(tool)) escena.current?.mostrarFantasma(null);
  }, [tool]);

  return <div ref={caja} className={`vista3d ${itemDeHerramienta(tool) ? 'colocando' : ''}`} />;
}
