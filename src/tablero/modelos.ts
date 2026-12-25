// Modelos 3D de los equipos. Todos son propios y se arman por código con
// cajas y cilindros, a partir de las medidas del catálogo: no hay archivos de
// modelos ni piezas copiadas de un fabricante.
//
// Convención de cada modelo, en milímetros:
//   x hacia la derecha (0..w), y hacia arriba (0..h)
//   en la placa: z desde la superficie de montaje (0) hacia la puerta (d)
//   en la puerta y en la pared inferior: z = 0 es la chapa; hacia afuera es
//   positivo (hasta `frente`) y hacia adentro del gabinete, negativo (hasta -d)

import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import type { Pieza } from '../model/types';
import { COLOR_FASE, getItem, num, type Aspecto, type Dims } from './catalogo';

const CUBO = new BoxGeometry(1, 1, 1);
const CILINDRO = new CylinderGeometry(0.5, 0.5, 1, 28);
const HEXAGONO = new CylinderGeometry(0.5, 0.5, 1, 6);
const PLANO = new PlaneGeometry(1, 1);
const ARISTAS = new EdgesGeometry(CUBO);

type Acabado = 'mate' | 'brillo' | 'luz' | 'vidrio';

const materiales = new Map<string, Material>();

/** Material compartido por color y acabado. */
export function material(color: string, acabado: Acabado = 'mate'): Material {
  const clave = `${color}|${acabado}`;
  let m = materiales.get(clave);
  if (!m) {
    if (acabado === 'brillo') m = new MeshPhongMaterial({ color, shininess: 70, specular: 0x666666 });
    else if (acabado === 'luz') m = new MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.5 });
    else if (acabado === 'vidrio') m = new MeshPhongMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, shininess: 90 });
    else m = new MeshLambertMaterial({ color });
    materiales.set(clave, m);
  }
  return m;
}

const BLANCO = '#f1f2f0';
const CLARO = '#dfe2e5';
const GRIS = '#b9bec4';
const ACERO = '#c9ccd1';
const OSCURO = '#3a3f45';
const NEGRO = '#1d1f21';
const BORNERA = '#2e7d4f';
const COBRE = '#c87533';

interface Texto {
  fondo?: string;
  color?: string;
  /** Dibujo adicional sobre el lienzo, antes del texto. */
  dibujo?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

/** Textura con texto que se achica para caber. La primera línea va en negrita. */
function texturaTexto(lineas: string[], wmm: number, hmm: number, o: Texto = {}): CanvasTexture {
  const k = Math.min(10, Math.max(2.5, 384 / Math.max(wmm, hmm)));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(16, Math.round(wmm * k));
  lienzo.height = Math.max(16, Math.round(hmm * k));
  const ctx = lienzo.getContext('2d');
  if (ctx) {
    const { width: W, height: H } = lienzo;
    if (o.fondo) {
      ctx.fillStyle = o.fondo;
      ctx.fillRect(0, 0, W, H);
    }
    o.dibujo?.(ctx, W, H);
    const textos = lineas.filter((l) => l.trim());
    if (textos.length) {
      const paso = H / (textos.length + 0.35);
      ctx.fillStyle = o.color ?? '#111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      textos.forEach((l, i) => {
        const negrita = i === 0 ? 'bold ' : '';
        let px = paso * 0.8;
        ctx.font = `${negrita}${px}px Arial, Helvetica, sans-serif`;
        const ancho = ctx.measureText(l).width;
        if (ancho > W * 0.92) px *= (W * 0.92) / ancho;
        ctx.font = `${negrita}${Math.max(6, px)}px Arial, Helvetica, sans-serif`;
        ctx.fillText(l, W / 2, paso * (i + 0.68));
      });
    }
  }
  const t = new CanvasTexture(lienzo);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Va armando un equipo y recuerda lo que hay que liberar al quitarlo. */
class Armado {
  readonly grupo = new Group();
  readonly propios: { dispose(): void }[] = [];

  caja(color: string, x: number, y: number, z: number, w: number, h: number, d: number, acabado: Acabado = 'mate'): Mesh {
    const m = new Mesh(CUBO, material(color, acabado));
    m.scale.set(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d));
    m.position.set(x + w / 2, y + h / 2, z + d / 2);
    this.grupo.add(m);
    return m;
  }

  /** Cilindro con el eje hacia z, desde z hasta z + largo. */
  cil(color: string, cx: number, cy: number, z: number, diametro: number, largo: number, acabado: Acabado = 'mate', geo: BufferGeometry = CILINDRO): Mesh {
    const m = new Mesh(geo, material(color, acabado));
    m.rotation.x = Math.PI / 2;
    m.scale.set(diametro, Math.max(0.01, largo), diametro);
    m.position.set(cx, cy, z + largo / 2);
    this.grupo.add(m);
    return m;
  }

  /** Plano con texto mirando hacia +z. */
  rotulo(lineas: string[], x: number, y: number, z: number, w: number, h: number, o: Texto = {}): Mesh | null {
    if (w < 2 || h < 2 || (!o.dibujo && !o.fondo && !lineas.some((l) => l.trim()))) return null;
    const mapa = texturaTexto(lineas, w, h, o);
    const mat = new MeshLambertMaterial({ map: mapa, transparent: !o.fondo, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.propios.push(mapa, mat);
    const m = new Mesh(PLANO, mat);
    m.scale.set(w, h, 1);
    m.position.set(x + w / 2, y + h / 2, z + 0.25);
    this.grupo.add(m);
    return m;
  }

  /** Caja con una textura repetida a lo largo (ranuras de canaleta, bornes). */
  cajaRayada(textura: Texture, repeticiones: number, x: number, y: number, z: number, w: number, h: number, d: number): Mesh {
    const mapa = textura.clone();
    mapa.wrapS = RepeatWrapping;
    mapa.repeat.set(Math.max(1, repeticiones), 1);
    mapa.needsUpdate = true;
    const mat = new MeshLambertMaterial({ map: mapa });
    this.propios.push(mapa, mat);
    const m = new Mesh(CUBO, mat);
    m.scale.set(w, h, d);
    m.position.set(x + w / 2, y + h / 2, z + d / 2);
    this.grupo.add(m);
    return m;
  }
}

let ranuras: CanvasTexture | null = null;
/** Un paso de ranura de canaleta: pared gris con una ventana oscura. */
function texturaRanuras(): CanvasTexture {
  if (!ranuras) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#d3d7db';
      ctx.fillRect(0, 0, 32, 64);
      ctx.fillStyle = '#6d747c';
      ctx.fillRect(9, 8, 14, 48);
    }
    ranuras = new CanvasTexture(c);
    ranuras.colorSpace = SRGBColorSpace;
  }
  return ranuras;
}

interface Ctx {
  w: number;
  h: number;
  d: number;
  frente: number;
  p: Record<string, string>;
  a: Aspecto;
  /** Texto del frente: designación y dato principal. */
  l: string[];
}

type Modelador = (A: Armado, c: Ctx) => void;

/** Cuerpo que queda detrás de la puerta o de la pared, para lo que se monta en un calado. */
const trasera = (A: Armado, c: Ctx, margen = 4, color = OSCURO) => {
  if (c.d > 0) A.caja(color, margen, margen, -c.d, c.w - 2 * margen, c.h - 2 * margen, c.d);
};

/** Aparato de 22 mm: aro, cuerpo trasero y bloque de contactos. */
const aro22 = (A: Armado, c: Ctx) => {
  const cx = c.w / 2;
  const cy = c.h / 2;
  A.cil(ACERO, cx, cy, 0, 29, 3, 'brillo');
  A.cil(NEGRO, cx, cy, -c.d * 0.45, 22, c.d * 0.45);
  A.caja(OSCURO, cx - 15, cy - 12, -c.d, 30, 24, c.d * 0.55);
  return { cx, cy };
};

const MODELOS: Record<string, Modelador> = {
  riel: (A, { w, d }) => {
    const zinc = '#e3e6ea';
    A.caja('#c4c9cf', 0, 4, 0, w, 27, 1, 'brillo');
    A.caja('#8d949b', 0, 4, 0, w, 1, d);
    A.caja('#8d949b', 0, 30, 0, w, 1, d);
    A.caja(zinc, 0, 0, d - 1, w, 5, 1, 'brillo');
    A.caja(zinc, 0, 30, d - 1, w, 5, 1, 'brillo');
    // Perforaciones alargadas cada 25 mm.
    const n = Math.max(1, Math.floor((w - 10) / 25));
    A.rotulo([], 5, 14.5, 1, n * 25, 6, {
      dibujo: (ctx, W, H) => {
        ctx.fillStyle = '#6b7279';
        for (let i = 0; i < n; i++) ctx.fillRect((W / n) * (i + 0.2), H * 0.15, (W / n) * 0.6, H * 0.7);
      },
    });
  },

  canaleta: (A, { w, h, d }) => {
    A.cajaRayada(texturaRanuras(), Math.round(w / 12.5), 0, 0, 0, w, h, d - 2.5);
    A.caja('#dfe2e5', -0.4, -0.8, d - 2.5, w + 0.8, h + 1.6, 2.5);
  },

  barra: (A, { w, h, d, p, l }) => {
    const [alto, espesor] = (p.seccion ?? '20x5').split('x').map((v) => num(v, 5));
    const y = (h - Math.min(alto, h)) / 2;
    const apoyos = w > 500 ? [25, w / 2, w - 25] : [Math.min(25, w / 2), Math.max(w - 25, w / 2)];
    for (const x of apoyos) {
      A.cil('#a23b2a', x, h / 2, 0, Math.min(18, h * 1.1), d - espesor);
      A.cil(ACERO, x, h / 2, d - 0.5, 8, 3, 'brillo', HEXAGONO);
    }
    A.caja(COBRE, 0, y, d - espesor, w, Math.min(alto, h), espesor, 'brillo');
    const color = COLOR_FASE[p.fase ?? 'R'] ?? COLOR_FASE.R;
    const x0 = Math.min(40, w * 0.2);
    A.caja(color, x0, y - 0.3, d - espesor - 0.3, Math.min(16, w * 0.2), Math.min(alto, h) + 0.6, espesor + 0.6);
    A.rotulo([l[0] ?? ''], x0 + 20, y, d, Math.min(24, w * 0.3), Math.min(alto, h), { fondo: '#f1f2f0' });
    if (p.barrera === 'Sí') A.caja('#9fd0ff', -6, -12, d + 12, w + 12, h + 24, 2, 'vidrio');
  },

  regleta: (A, { w, h, d, a, l }) => {
    const color = a.acento ?? GRIS;
    A.caja(color, 0, 0, 0, 12, h, d);
    A.caja(color, w - 12, 0, 0, 12, h, d);
    A.caja('#c9a227', 10, h * 0.2, d * 0.45, w - 20, h * 0.6, d * 0.4, 'brillo');
    const n = Math.max(1, Math.round((w - 24) / 8));
    A.rotulo([], 12, h * 0.2, d * 0.85, w - 24, h * 0.6, {
      dibujo: (ctx, W, H) => {
        ctx.fillStyle = '#5d5222';
        for (let i = 0; i < n; i++) {
          ctx.beginPath();
          ctx.arc((W / n) * (i + 0.5), H / 2, Math.min(H * 0.3, W / n / 3), 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
    A.rotulo([l[0] ?? ''], 0.5, 1, d, 11, h - 2, { color: color === COLOR_FASE.N ? '#111' : '#fff' });
  },

  repartidor: (A, { w, h, d, l }) => {
    A.caja(OSCURO, 0, 0, 0, w, h, d * 0.5);
    const n = Math.max(1, Math.round(w / 22));
    for (let i = 0; i < n; i++) A.caja(COBRE, (w / n) * i + 4, h * 0.1, d * 0.5, w / n - 8, h * 0.8, d * 0.25, 'brillo');
    A.caja('#cfe3f2', 0, 0, d * 0.5, w, h, d * 0.5, 'vidrio');
    A.rotulo(l, w * 0.1, h * 0.38, d, w * 0.8, h * 0.24, { fondo: '#f1f2f0' });
  },

  modular: (A, { w, h, d, a, l }) => {
    const cuerpo = a.cuerpo ?? BLANCO;
    const polos = Math.max(1, a.polos ?? 1);
    const base = d * 0.62;
    const nariz = Math.min(45, h * 0.55);
    const yn = (h - nariz) / 2;
    A.caja(cuerpo, 0, 0, 0, w, h, base);
    A.caja(cuerpo, 0, yn, base, w, nariz, d - base);
    for (let i = 1; i < polos; i++) A.caja('#8a9097', (w / polos) * i - 0.3, 0, 0, 0.6, h, base + 0.3);
    const acento = a.acento ?? NEGRO;
    if (a.mando === 'palanca') {
      A.caja(acento, 2.5, h / 2 - 2, d, w - 5, 8, 9);
      A.caja('#8a9097', 2, h / 2 - 9, d, w - 4, 18, 0.6);
    } else if (a.mando === 'ventana') {
      A.caja(acento, w * 0.2, h / 2 - 6, d, w * 0.6, 12, 0.8, 'brillo');
    } else if (a.mando === 'rotativo') {
      const r = Math.min(w * 0.6, 28);
      A.cil(acento, w / 2, h / 2, d, r, 9);
      A.caja(BLANCO, w / 2 - 1.5, h / 2 - r / 2, d + 9, 3, r, 4);
    } else if (a.mando === 'dial' || a.mando === 'boton') {
      A.cil(acento, w / 2, h / 2 - 2, d, Math.min(w * 0.5, 12), 2.5);
    }
    // Bornes arriba y abajo.
    A.caja('#8a9097', w * 0.12, h - 5, base, w * 0.76, 3, 0.8);
    A.caja('#8a9097', w * 0.12, 2, base, w * 0.76, 3, 0.8);
    const alto = (nariz - 22) / 2;
    A.rotulo([l[0] ?? ''], 0.8, yn + nariz - alto - 1, d, w - 1.6, alto);
    A.rotulo([l[1] ?? ''], 0.8, yn + 1, d, w - 1.6, alto * 0.8, { color: '#333' });
  },

  mccb: (A, { w, h, d, a, l }) => {
    const polos = Math.max(1, a.polos ?? 3);
    A.caja('#30343a', 0, 0, 0, w, h, d * 0.72);
    A.caja(CLARO, w * 0.07, h * 0.2, d * 0.72, w * 0.86, h * 0.6, d * 0.2);
    A.caja(NEGRO, w * 0.4, h * 0.42, d * 0.92, w * 0.2, h * 0.2, d * 0.08 + 12);
    for (let i = 0; i < polos; i++) {
      const cx = (w / polos) * (i + 0.5);
      const r = Math.min(12, (w / polos) * 0.45);
      A.cil(ACERO, cx, h * 0.07, d * 0.5, r, d * 0.22 + 1, 'brillo', HEXAGONO);
      A.cil(ACERO, cx, h * 0.93, d * 0.5, r, d * 0.22 + 1, 'brillo', HEXAGONO);
    }
    A.rotulo(l, w * 0.1, h * 0.64, d * 0.92, w * 0.8, h * 0.14);
  },

  contactor: (A, { w, h, d, l }) => {
    A.caja(CLARO, 0, 0, 0, w, h, d * 0.6);
    A.caja(BLANCO, w * 0.06, h * 0.18, d * 0.6, w * 0.88, h * 0.64, d * 0.4);
    A.caja(OSCURO, w * 0.3, h * 0.3, d, w * 0.4, h * 0.14, 1.2);
    for (const k of [0.2, 0.5, 0.8]) {
      A.cil(ACERO, w * k, h * 0.08, d * 0.6, Math.min(8, w * 0.16), 1.5, 'brillo');
      A.cil(ACERO, w * k, h * 0.92, d * 0.6, Math.min(8, w * 0.16), 1.5, 'brillo');
    }
    A.rotulo(l, w * 0.1, h * 0.52, d, w * 0.8, h * 0.24);
  },

  rele: (A, { w, h, d, l }) => {
    A.caja('#56616c', 0, 0, 0, w, h, d * 0.38);
    A.caja('#e9edf2', w * 0.08, h * 0.22, d * 0.38, w * 0.84, h * 0.5, d * 0.62);
    A.caja('#f0a202', w * 0.3, h * 0.72, d * 0.38, w * 0.4, 3, d * 0.3);
    A.rotulo([l[0] ?? ''], w * 0.1, h * 0.32, d, w * 0.8, h * 0.3);
  },

  bornes: (A, { w, h, d, a, l }) => {
    const n = Math.max(1, a.polos ?? 10);
    const color = a.cuerpo ?? '#aeb4ba';
    A.caja('#6b7178', 0, h * 0.1, 0, 8, h * 0.8, d * 0.9);
    A.caja('#6b7178', w - 8, h * 0.1, 0, 8, h * 0.8, d * 0.9);
    A.caja(color, 8, 0, 0, w - 16, h, d * 0.62);
    A.caja(color, 8, h * 0.22, d * 0.62, w - 16, h * 0.56, d * 0.38);
    const rayas = (ctx: CanvasRenderingContext2D, W: number, H: number, tornillos: boolean) => {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = Math.max(1, W / n / 14);
      for (let i = 1; i < n; i++) {
        ctx.beginPath();
        ctx.moveTo((W / n) * i, 0);
        ctx.lineTo((W / n) * i, H);
        ctx.stroke();
      }
      if (tornillos) {
        ctx.fillStyle = '#5b6168';
        for (let i = 0; i < n; i++) {
          ctx.beginPath();
          ctx.arc((W / n) * (i + 0.5), H / 2, Math.min(H * 0.32, W / n / 3.2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    A.rotulo([], 8, h * 0.78, d * 0.62, w - 16, h * 0.22, { dibujo: (c, W, H) => rayas(c, W, H, true) });
    A.rotulo([], 8, 0, d * 0.62, w - 16, h * 0.22, { dibujo: (c, W, H) => rayas(c, W, H, true) });
    A.rotulo([], 8, h * 0.22, d, w - 16, h * 0.56, { dibujo: (c, W, H) => rayas(c, W, H, false) });
    A.rotulo([l[0] ?? ''], 8 + (w - 16) * 0.05, h * 0.4, d + 0.2, Math.min(w - 16, 60) * 0.9, h * 0.2, { fondo: '#f1f2f0' });
  },

  fuente: (A, { w, h, d, a, l }) => {
    const cuerpo = a.cuerpo ?? ACERO;
    A.caja(cuerpo, 0, 0, 0, w, h, d, cuerpo === ACERO ? 'brillo' : 'mate');
    A.caja(BORNERA, w * 0.08, h * 0.88, d, w * 0.84, h * 0.09, 5);
    A.caja(BORNERA, w * 0.08, h * 0.03, d, w * 0.84, h * 0.09, 5);
    A.cil(a.acento ?? '#1f9d45', w * 0.82, h * 0.79, d, 4, 1.5, 'luz');
    A.rotulo(l, w * 0.1, h * 0.26, d, w * 0.8, h * 0.44, { fondo: '#f1f2f0' });
  },

  transformador: (A, { w, h, d, l }) => {
    A.caja('#4a4f55', 0, h * 0.12, 0, w, h * 0.76, d * 0.55);
    A.caja('#b5651d', w * 0.16, 0, 0, w * 0.68, h, d);
    A.caja(BORNERA, w * 0.2, h * 0.84, d, w * 0.6, h * 0.1, 6);
    A.caja(BORNERA, w * 0.2, h * 0.06, d, w * 0.6, h * 0.1, 6);
    A.rotulo(l, w * 0.22, h * 0.32, d, w * 0.56, h * 0.36, { fondo: '#f1f2f0' });
  },

  vdf: (A, { w, h, d, a, l }) => {
    const cuerpo = a.cuerpo ?? '#3d4248';
    A.caja(cuerpo, 0, 0, 0, w, h, d * 0.9);
    A.caja(cuerpo === '#3d4248' ? '#4d535a' : CLARO, w * 0.06, h * 0.14, d * 0.9, w * 0.88, h * 0.8, d * 0.1);
    // Panel de operación: pantalla y teclas.
    A.caja(BLANCO, w * 0.14, h * 0.6, d, w * 0.72, h * 0.3, 2);
    A.caja('#16324a', w * 0.24, h * 0.76, d + 2, w * 0.52, h * 0.1, 0.6, 'brillo');
    for (const k of [0.32, 0.5, 0.68]) A.cil('#c9cdd2', w * k, h * 0.67, d + 2, Math.min(10, w * 0.1), 1.2);
    // Rejilla de ventilación y bornes de potencia.
    for (let i = 0; i < 4; i++) A.caja(NEGRO, w * 0.12, h * (0.02 + i * 0.028), d * 0.9, w * 0.76, h * 0.012, 0.6);
    A.rotulo(l, w * 0.14, h * 0.3, d, w * 0.72, h * 0.22, { fondo: '#f1f2f0' });
  },

  plc: (A, { w, h, d, l }) => {
    A.caja(CLARO, 0, 0, 0, w, h, d * 0.8);
    A.caja(BLANCO, 0, h * 0.2, d * 0.8, w, h * 0.6, d * 0.2);
    A.caja(BORNERA, w * 0.04, h * 0.84, d * 0.8, w * 0.92, h * 0.12, 4);
    A.caja(BORNERA, w * 0.04, h * 0.04, d * 0.8, w * 0.92, h * 0.12, 4);
    const pantalla = Math.min(w * 0.4, 40);
    A.caja('#16324a', w * 0.08, h * 0.34, d, pantalla, h * 0.3, 0.6, 'brillo');
    for (let i = 0; i < 4; i++) A.cil('#1f9d45', w * 0.1 + pantalla + 8 + i * 5, h * 0.7, d, 2.4, 0.8, 'luz');
    A.rotulo(l, w * 0.1 + pantalla + 2, h * 0.32, d, w * 0.86 - pantalla, h * 0.3);
  },

  tc: (A, { w, h, d, l }) => {
    const vx = w * 0.25;
    const vy = h * 0.22;
    A.caja('#2f3338', 0, 0, 0, vx, h, d);
    A.caja('#2f3338', w - vx, 0, 0, vx, h, d);
    A.caja('#2f3338', vx, 0, 0, w - 2 * vx, vy, d);
    A.caja('#2f3338', vx, h * 0.6, 0, w - 2 * vx, h * 0.4, d);
    A.caja(BORNERA, w * 0.3, h, d * 0.2, w * 0.4, 6, d * 0.6);
    A.rotulo(l, w * 0.08, h * 0.66, d, w * 0.84, h * 0.28, { fondo: '#f1f2f0' });
  },

  base_nh: (A, { w, h, d, a, l }) => {
    const polos = Math.max(1, a.polos ?? 3);
    const paso = w / polos;
    for (let i = 0; i < polos; i++) {
      const x = paso * i;
      A.caja('#e8e2d0', x + 1, 0, 0, paso - 2, h, d * 0.38);
      A.caja(ACERO, x + paso * 0.4, h * 0.05, d * 0.38, paso * 0.2, h * 0.9, d * 0.3, 'brillo');
      A.caja('#f4f1e6', x + paso * 0.2, h * 0.26, d * 0.38, paso * 0.6, h * 0.48, d * 0.62);
    }
    A.rotulo(l, paso * 0.24, h * 0.36, d, paso * 0.52, h * 0.28);
  },

  ats: (A, { w, h, d, l }) => {
    const base = d * 0.62;
    const nariz = Math.min(48, h * 0.5);
    const yn = (h - nariz) / 2;
    A.caja(BLANCO, 0, 0, 0, w, h, base);
    A.caja(BLANCO, 0, yn, base, w, nariz, d - base);
    A.caja('#8a9097', w * 0.34, 0, 0, 0.6, h, base + 0.3);
    A.caja('#8a9097', w * 0.66, 0, 0, 0.6, h, base + 0.3);
    A.caja('#1f9d45', w * 0.06, h / 2 - 2, d, w * 0.22, 8, 9);
    A.caja('#d92b21', w * 0.72, h / 2 - 2, d, w * 0.22, 8, 9);
    A.cil(OSCURO, w / 2, h / 2, d, Math.min(w * 0.22, nariz * 0.6), 7);
    A.caja(BLANCO, w / 2 - 1.5, h / 2 - 9, d + 7, 3, 18, 3);
    A.rotulo(l, w * 0.36, yn + nariz * 0.72, d, w * 0.28, nariz * 0.26);
    A.rotulo(['I'], w * 0.08, yn + nariz * 0.7, d, w * 0.18, nariz * 0.26, { color: '#1f6b34' });
    A.rotulo(['II'], w * 0.74, yn + nariz * 0.7, d, w * 0.18, nariz * 0.26, { color: '#a31e17' });
  },

  ats_motor: (A, { w, h, d, l }) => {
    A.caja('#30343a', 0, 0, 0, w, h, d * 0.75);
    A.caja(CLARO, w * 0.05, h * 0.12, d * 0.75, w * 0.9, h * 0.76, d * 0.25);
    const r = Math.min(w, h) * 0.3;
    A.cil(OSCURO, w / 2, h * 0.46, d, r, 12);
    A.caja(NEGRO, w / 2 - r * 0.12, h * 0.46 - r * 0.2, d + 12, r * 0.24, r * 0.95, 14);
    A.rotulo(['I'], w * 0.1, h * 0.36, d, w * 0.18, h * 0.2, { color: '#1f6b34' });
    A.rotulo(['II'], w * 0.72, h * 0.36, d, w * 0.18, h * 0.2, { color: '#a31e17' });
    A.rotulo(l, w * 0.2, h * 0.68, d, w * 0.6, h * 0.16, { fondo: '#f1f2f0' });
  },

  bateria: (A, { w, h, d, l }) => {
    A.caja('#25282c', 0, 0, 0, w, h * 0.9, d);
    A.caja('#3a6ea5', -0.5, h * 0.78, -0.5, w + 1, h * 0.12, d + 1);
    A.caja('#d92b21', w * 0.12, h * 0.9, d * 0.35, w * 0.1, h * 0.1, d * 0.3, 'brillo');
    A.caja(NEGRO, w * 0.78, h * 0.9, d * 0.35, w * 0.1, h * 0.1, d * 0.3, 'brillo');
    A.rotulo(l, w * 0.1, h * 0.22, d, w * 0.8, h * 0.4, { fondo: '#f1f2f0' });
  },

  regulador: (A, { w, h, d, l }) => {
    A.caja('#2a3f5f', 0, 0, 0, w, h, d * 0.85);
    // Aletas del disipador en los costados.
    for (let i = 0; i < 6; i++) A.caja('#1f2f48', -2, h * (0.1 + i * 0.14), d * 0.1, w + 4, h * 0.05, d * 0.6);
    A.caja('#34496b', w * 0.08, h * 0.2, d * 0.85, w * 0.84, h * 0.72, d * 0.15);
    A.caja('#16324a', w * 0.22, h * 0.6, d, w * 0.56, h * 0.24, 0.8, 'brillo');
    A.caja(BORNERA, w * 0.08, h * 0.03, d * 0.85, w * 0.84, h * 0.12, 5);
    A.rotulo(l, w * 0.14, h * 0.28, d, w * 0.72, h * 0.24, { color: '#fff' });
  },

  bloque: (A, { w, h, d, a, l }) => {
    const cuerpo = a.cuerpo ?? GRIS;
    A.caja(cuerpo, 0, 0, 0, w, h, d);
    A.rotulo(l, w * 0.08, h * 0.3, d, w * 0.84, Math.min(h * 0.4, w * 0.5), { fondo: '#f1f2f0' });
  },

  // ----- puerta -----
  piloto: (A, c) => {
    const { cx, cy } = aro22(A, c);
    A.cil(c.a.acento ?? '#d92b21', cx, cy, 3, 22, c.frente - 3, 'luz');
    A.rotulo([c.l[0] ?? ''], cx - 16, c.h + 2, 0, 32, 9, { fondo: '#f1f2f0' });
  },
  pulsador: (A, c) => {
    const { cx, cy } = aro22(A, c);
    A.cil(c.a.acento ?? '#1f9d45', cx, cy, 3, 21, c.frente - 3, c.p.luminoso === 'Sí' ? 'luz' : 'brillo');
    A.rotulo([c.l[0] ?? ''], cx - 16, c.h + 2, 0, 32, 9, { fondo: '#f1f2f0' });
  },
  selector: (A, c) => {
    const { cx, cy } = aro22(A, c);
    const lado = Math.min(c.w, c.h);
    A.cil(NEGRO, cx, cy, 3, lado * 0.72, c.frente * 0.45);
    const maneta = A.caja(NEGRO, cx - lado * 0.09, cy - lado * 0.4, 3 + c.frente * 0.45, lado * 0.18, lado * 0.8, c.frente * 0.5);
    maneta.rotation.z = 0.6;
    maneta.position.set(cx, cy, maneta.position.z);
    A.rotulo([c.l[0] ?? ''], cx - 16, c.h + 2, 0, 32, 9, { fondo: '#f1f2f0' });
  },
  parada: (A, c) => {
    const cx = c.w / 2;
    const cy = c.h / 2;
    A.cil('#f2c200', cx, cy, 0, Math.min(c.w, c.h), 1.2);
    A.cil(ACERO, cx, cy, 1.2, 30, 5, 'brillo');
    A.cil('#a31e17', cx, cy, 6, 22, c.frente - 20);
    A.cil('#d92b21', cx, cy, c.frente - 14, 40, 14, 'brillo');
    A.cil(NEGRO, cx, cy, -c.d * 0.45, 22, c.d * 0.45);
    A.caja(OSCURO, cx - 15, cy - 12, -c.d, 30, 24, c.d * 0.55);
    A.rotulo([c.l[0] ?? ''], cx - 16, c.h + 2, 0, 32, 9, { fondo: '#f1f2f0' });
  },
  instrumento: (A, c) => {
    const { w, h, frente } = c;
    A.caja(NEGRO, 0, 0, 0, w, h, frente);
    trasera(A, c);
    A.rotulo([], w * 0.07, h * 0.07, frente, w * 0.86, h * 0.86, {
      fondo: '#fbfbf7',
      dibujo: (ctx, W, H) => {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = W * 0.012;
        ctx.beginPath();
        ctx.arc(W / 2, H * 0.82, W * 0.5, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
        for (let i = 0; i <= 10; i++) {
          const ang = Math.PI * (1.18 + (0.64 * i) / 10);
          ctx.beginPath();
          ctx.moveTo(W / 2 + Math.cos(ang) * W * 0.5, H * 0.82 + Math.sin(ang) * W * 0.5);
          ctx.lineTo(W / 2 + Math.cos(ang) * W * (i % 5 ? 0.46 : 0.42), H * 0.82 + Math.sin(ang) * W * (i % 5 ? 0.46 : 0.42));
          ctx.stroke();
        }
        ctx.strokeStyle = '#c0261d';
        ctx.lineWidth = W * 0.016;
        ctx.beginPath();
        ctx.moveTo(W / 2, H * 0.82);
        ctx.lineTo(W / 2 + Math.cos(Math.PI * 1.62) * W * 0.46, H * 0.82 + Math.sin(Math.PI * 1.62) * W * 0.46);
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.font = `bold ${H * 0.16}px Arial, Helvetica, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(c.l[0] ?? '', W / 2, H * 0.72);
      },
    });
  },
  pantalla: (A, c) => {
    const { w, h, frente, a, l } = c;
    A.caja(NEGRO, 0, 0, 0, w, h, frente);
    trasera(A, c);
    const chico = Math.max(w, h) <= 110;
    A.rotulo(chico ? l.filter((t) => t.trim()).slice(-1) : l, w * 0.08, h * (chico ? 0.3 : 0.1), frente, w * 0.84, h * (chico ? 0.6 : 0.8), {
      fondo: a.acento ?? '#9fd3a8',
    });
    if (chico) for (const k of [0.2, 0.4, 0.6, 0.8]) A.caja('#c9cdd2', w * k - w * 0.05, h * 0.1, frente, w * 0.1, h * 0.1, 0.8);
  },
  ventilador: (A, c) => {
    const { w, h, d, frente } = c;
    A.caja('#d7dadd', 0, 0, 0, w, h, frente);
    A.rotulo([], w * 0.08, h * 0.08, frente, w * 0.84, h * 0.84, {
      fondo: '#c9cdd2',
      dibujo: (ctx, W, H) => {
        ctx.fillStyle = '#5b6168';
        for (let i = 0; i < 11; i++) ctx.fillRect(0, (H / 11) * i + H / 44, W, H / 26);
      },
    });
    if (d > 25) A.cil(NEGRO, w / 2, h / 2, -d, Math.min(w, h) * 0.84, d);
    else trasera(A, c, w * 0.08, '#9aa0a6');
  },

  // ----- puerta o pared inferior -----
  // Enchufe industrial de panel: brida, cuerpo y tapa con bisagra, del color de su tensión.
  enchufe: (A, { w, h, d, frente, a, l }) => {
    const lado = Math.min(w, h);
    const cx = w / 2;
    const cy = h / 2;
    const color = a.acento ?? '#d92b21';
    A.caja(CLARO, 0, 0, 0, w, h, 4);
    for (const [kx, ky] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) A.cil(ACERO, w * kx, h * ky, 4, lado * 0.07, 1.2, 'brillo');
    A.cil(color, cx, cy, 4, lado * 0.74, frente * 0.72 - 4);
    A.cil(color, cx, cy, frente * 0.72, lado * 0.84, frente * 0.28, 'brillo');
    // Bisagra de la tapa arriba y pestaña para abrirla abajo.
    A.caja(GRIS, cx - lado * 0.17, cy + lado * 0.33, 4, lado * 0.34, lado * 0.12, frente * 0.86 - 4);
    A.caja(color, cx - lado * 0.08, cy - lado * 0.47, frente * 0.8, lado * 0.16, lado * 0.08, frente * 0.2);
    A.cil(OSCURO, cx, cy, -d, lado * 0.68, d);
    A.rotulo(l, cx - lado * 0.3, cy - lado * 0.22, frente, lado * 0.6, lado * 0.44, { color: color === '#f2c200' ? '#111' : '#fff' });
  },

  // ----- pared inferior -----
  prensaestopa: (A, { w, h, d, frente, a }) => {
    const lado = Math.min(w, h);
    const cuerpo = a.cuerpo ?? '#d9dbdd';
    const brillo = cuerpo === '#c2c5c9' ? 'brillo' : 'mate';
    A.cil(cuerpo, w / 2, h / 2, -d, lado * 0.72, d * 0.5, brillo);
    A.cil(cuerpo, w / 2, h / 2, -d * 0.6, lado, d * 0.6, brillo, HEXAGONO);
    A.cil(cuerpo, w / 2, h / 2, 0, lado, frente * 0.42, brillo, HEXAGONO);
    A.cil(cuerpo, w / 2, h / 2, frente * 0.42, lado * 0.86, frente * 0.45, brillo);
    A.cil(NEGRO, w / 2, h / 2, -d - 12, lado * 0.42, frente + d + 30);
  },
  mc4: (A, { w, h, d, frente, p }) => {
    const par = (p.polaridad ?? 'Par').startsWith('Par');
    const signos = par ? ['+', '−'] : [(p.polaridad ?? '').includes('+') ? '+' : '−'];
    signos.forEach((s, i) => {
      const cx = par ? w * (0.25 + i * 0.5) : w / 2;
      A.cil(OSCURO, cx, h / 2, 0, h * 0.92, 5, 'mate', HEXAGONO);
      A.cil(NEGRO, cx, h / 2, 5, h * 0.66, frente - 5);
      A.cil(s === '+' ? '#d92b21' : '#2f6fd0', cx, h / 2, frente - 12, h * 0.7, 4);
      A.cil(NEGRO, cx, h / 2, -d, h * 0.5, d);
      A.cil(OSCURO, cx, h / 2, -6, h * 0.86, 5, 'mate', HEXAGONO);
    });
  },
  xt60: (A, { w, h, d, frente }) => {
    A.caja(NEGRO, 0, 0, 0, w, h, 2);
    A.caja('#f2c200', w * 0.2, h * 0.14, 2, w * 0.6, h * 0.72, frente - 2);
    A.cil('#c9a227', w * 0.38, h / 2, frente - 1, h * 0.3, 1.6, 'brillo');
    A.cil('#c9a227', w * 0.62, h / 2, frente - 1, h * 0.3, 1.6, 'brillo');
    A.caja(NEGRO, w * 0.24, h * 0.2, -d, w * 0.52, h * 0.6, d);
  },
};

export interface ModeloPieza {
  grupo: Group;
  /** Medidas sin girar. */
  dims: Dims;
  liberar: () => void;
}

/** Arma el modelo de un equipo, sin girar y con el origen en su esquina inferior izquierda. */
export function construir(pieza: Pieza): ModeloPieza {
  const item = getItem(pieza.item);
  const dims = item.dims(pieza.props);
  const A = new Armado();
  const ctx: Ctx = {
    ...dims,
    p: pieza.props,
    a: item.aspecto?.(pieza.props) ?? {},
    l: (item.rotulo?.(pieza.props) ?? []).map((t) => t.trim()),
  };
  (MODELOS[item.modelo] ?? MODELOS.bloque)(A, ctx);
  return { grupo: A.grupo, dims, liberar: () => A.propios.forEach((x) => x.dispose()) };
}

const lineas = new Map<string, LineBasicMaterial>();
const velos = new Map<string, MeshBasicMaterial>();

/** Caja de realce alrededor de un equipo: selección, aviso o vista previa. */
export function realce(color: string, x: number, y: number, z: number, w: number, h: number, d: number, relleno = 0.16): Group {
  let linea = lineas.get(color);
  if (!linea) {
    linea = new LineBasicMaterial({ color, depthTest: false, transparent: true });
    lineas.set(color, linea);
  }
  const clave = `${color}|${relleno}`;
  let velo = velos.get(clave);
  if (!velo) {
    velo = new MeshBasicMaterial({ color, transparent: true, opacity: relleno, depthWrite: false });
    velos.set(clave, velo);
  }
  const g = new Group();
  const holgura = 1.5;
  const escala: [number, number, number] = [w + 2 * holgura, h + 2 * holgura, Math.max(1, d) + 2 * holgura];
  const borde = new LineSegments(ARISTAS, linea);
  borde.scale.set(...escala);
  borde.renderOrder = 10;
  const caja = new Mesh(CUBO, velo);
  caja.scale.set(...escala);
  caja.renderOrder = 9;
  g.add(caja, borde);
  g.position.set(x + w / 2, y + h / 2, z + d / 2);
  return g;
}

export { CUBO, PLANO, CILINDRO };
