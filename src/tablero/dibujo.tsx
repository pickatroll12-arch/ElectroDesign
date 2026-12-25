// Vista de frente de cada equipo, en SVG. La usan la vista plana del editor,
// las miniaturas del catálogo y el plano de disposición que se exporta.
// Se dibuja en milímetros reales, con el origen en la esquina superior
// izquierda del equipo y el eje y hacia abajo.

import type { ReactNode } from 'react';
import type { Cara, Gabinete, Pieza, Tablero } from '../model/types';
import { FONT } from '../symbols';
import { COLOR_FASE, dimsPieza, getItem, num, type Aspecto, type Dims } from './catalogo';
import { Z_PLACA, caraDims, margenPlaca } from './geometria';

interface Ctx {
  w: number;
  h: number;
  /** Grosor de línea en mm reales. */
  t: number;
  p: Record<string, string>;
  a: Aspecto;
}

const GRIS = '#e6e8eb';
const OSCURO = '#4a4f55';
const NEGRO = '#1d1f21';

/** Texto que se achica para caber en el ancho disponible. */
function Texto({
  x,
  y,
  texto,
  alto,
  ancho,
  negrita,
  color = '#000',
  giro,
}: {
  x: number;
  y: number;
  texto: string;
  alto: number;
  ancho: number;
  negrita?: boolean;
  color?: string;
  giro?: number;
}) {
  if (!texto) return null;
  // La negrita es más ancha: se calcula con más holgura para que no se salga.
  const s = Math.min(alto, ancho / (texto.length * (negrita ? 0.7 : 0.6)));
  if (s < 1.6) return null;
  return (
    <text
      x={x}
      y={y + s * 0.35}
      fontFamily={FONT}
      fontSize={+s.toFixed(2)}
      fontWeight={negrita ? 'bold' : 'normal'}
      textAnchor="middle"
      fill={color}
      stroke="none"
      transform={giro ? `rotate(${giro} ${x} ${y})` : undefined}
    >
      {texto}
    </text>
  );
}

/** Designación del equipo, de pie si el equipo es angosto. */
function Rotulo({ w, y, alto, lineas, color }: { w: number; y: number; alto: number; lineas: string[]; color?: string }) {
  const tag = lineas[0];
  if (!tag) return null;
  const horizontal = Math.min(alto * 0.8, (w * 0.82) / (tag.length * 0.7));
  const vertical = Math.min(w * 0.6, (alto * 0.9) / (tag.length * 0.7));
  return vertical > horizontal * 1.25 ? (
    <Texto x={w / 2} y={y + alto / 2} texto={tag} alto={vertical} ancho={alto * 0.9} negrita color={color} giro={-90} />
  ) : (
    <Texto x={w / 2} y={y + alto / 2} texto={tag} alto={alto * 0.8} ancho={w * 0.82} negrita color={color} />
  );
}

const rotuloDe = (pieza: Pieza) => (getItem(pieza.item).rotulo?.(pieza.props) ?? []).map((l) => l.trim());

type Dibujo = (c: Ctx, lineas: string[]) => ReactNode;

/** Circunferencia con su borde. */
const Circulo = ({ cx, cy, r, fill, t }: { cx: number; cy: number; r: number; fill: string; t: number }) => (
  <circle cx={cx} cy={cy} r={r} fill={fill} stroke="#000" strokeWidth={t} />
);

const Rect = ({ x, y, w, h, fill, t, r }: { x: number; y: number; w: number; h: number; fill: string; t: number; r?: number }) => (
  <rect x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} rx={r} fill={fill} stroke="#000" strokeWidth={t} />
);

const DIBUJOS: Record<string, Dibujo> = {
  riel: ({ w, h, t }) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill={GRIS} t={t} />
      <path d={`M0 4H${w}M0 ${h - 4}H${w}`} stroke="#000" strokeWidth={t * 0.7} fill="none" />
      <path d={`M10 ${h / 2}H${w - 6}`} stroke="#8a9097" strokeWidth={5} strokeDasharray="12 13" fill="none" />
    </>
  ),
  canaleta: ({ w, h, t }) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#f3f4f6" t={t} />
      <path
        d={`M3 ${h * 0.09}H${w - 3}M3 ${h * 0.91}H${w - 3}`}
        stroke="#b9bec4"
        strokeWidth={h * 0.14}
        strokeDasharray="5 7.5"
        fill="none"
      />
      <path d={`M0 ${h * 0.18}H${w}M0 ${h * 0.82}H${w}`} stroke="#000" strokeWidth={t * 0.6} fill="none" />
    </>
  ),
  barra: ({ w, h, t, p }, lineas) => {
    const alto = Math.min(h, num((p.seccion ?? '20x5').split('x')[0], 20));
    const y = (h - alto) / 2;
    const color = COLOR_FASE[p.fase ?? 'R'] ?? COLOR_FASE.R;
    const apoyos = w > 500 ? [25, w / 2, w - 25] : [Math.min(25, w / 2), Math.max(w - 25, w / 2)];
    return (
      <>
        {apoyos.map((x, i) => (
          <Circulo key={i} cx={x} cy={h / 2} r={Math.min(9, h * 0.55)} fill="#b5523f" t={t} />
        ))}
        <Rect x={0} y={y} w={w} h={alto} fill="#dd9a55" t={t} />
        {p.barrera === 'Sí' && (
          <rect x={-4} y={-8} width={w + 8} height={h + 16} fill="none" stroke="#2f6fd0" strokeWidth={t} strokeDasharray="6 4" />
        )}
        <Rect x={Math.min(40, w * 0.2)} y={y} w={Math.min(14, w * 0.2)} h={alto} fill={color} t={t} />
        <Texto x={Math.min(40, w * 0.2) + 26} y={h / 2} texto={lineas[0] ?? ''} alto={alto * 0.8} ancho={24} negrita />
      </>
    );
  },
  regleta: ({ w, h, t, a }, lineas) => {
    const n = Math.max(1, Math.round((w - 24) / 8));
    return (
      <>
        <Rect x={0} y={0} w={12} h={h} fill={a.acento ?? GRIS} t={t} />
        <Rect x={w - 12} y={0} w={12} h={h} fill={a.acento ?? GRIS} t={t} />
        <Rect x={10} y={h * 0.2} w={w - 20} h={h * 0.6} fill="#d8bf6a" t={t} />
        {Array.from({ length: n }, (_, i) => (
          <circle key={i} cx={16 + i * 8} cy={h / 2} r={2.2} fill="#8c7a3c" stroke="none" />
        ))}
        <Texto x={6} y={h / 2} texto={lineas[0] ?? ''} alto={6} ancho={11} negrita color={a.acento === COLOR_FASE.N ? '#000' : '#fff'} />
      </>
    );
  },
  repartidor: ({ w, h, t }, lineas) => {
    const n = Math.max(1, Math.round(w / 22));
    return (
      <>
        <Rect x={0} y={0} w={w} h={h} fill="#d9dcdf" t={t} />
        {Array.from({ length: n }, (_, i) => (
          <Rect key={i} x={(w / n) * i + 3} y={h * 0.12} w={w / n - 6} h={h * 0.76} fill="#dd9a55" t={t * 0.7} />
        ))}
        <Rotulo w={w} y={h * 0.38} alto={h * 0.24} lineas={lineas} />
      </>
    );
  },
  modular: ({ w, h, t, a }, lineas) => {
    const polos = Math.max(1, a.polos ?? 1);
    const paso = w / polos;
    const nariz = Math.min(45, h * 0.55);
    const yn = (h - nariz) / 2;
    return (
      <>
        <Rect x={0} y={0} w={w} h={h} fill={a.cuerpo ?? '#f4f4f2'} t={t} />
        <Rect x={0} y={yn} w={w} h={nariz} fill="#e4e5e3" t={t * 0.7} />
        {Array.from({ length: polos - 1 }, (_, i) => (
          <path key={i} d={`M${paso * (i + 1)} 0V${h}`} stroke="#000" strokeWidth={t * 0.6} />
        ))}
        {a.mando === 'palanca' &&
          Array.from({ length: polos }, (_, i) => (
            <Rect key={i} x={paso * i + paso * 0.28} y={h / 2 - 8} w={paso * 0.44} h={16} fill={a.acento ?? NEGRO} t={t * 0.7} />
          ))}
        {a.mando === 'ventana' && <Rect x={w * 0.2} y={h / 2 - 7} w={w * 0.6} h={14} fill={a.acento ?? OSCURO} t={t * 0.7} />}
        {(a.mando === 'rotativo' || a.mando === 'dial' || a.mando === 'boton') && (
          <Circulo cx={w / 2} cy={h / 2 + 2} r={Math.min(w * 0.3, a.mando === 'rotativo' ? 14 : 7)} fill={a.acento ?? NEGRO} t={t * 0.7} />
        )}
        <Rotulo w={w} y={2} alto={yn - 3} lineas={lineas} />
        <Texto x={w / 2} y={h - (h - yn - nariz) / 2} texto={lineas[1] ?? ''} alto={6} ancho={w * 0.92} />
      </>
    );
  },
  mccb: ({ w, h, t, a }, lineas) => {
    const polos = Math.max(1, a.polos ?? 3);
    return (
      <>
        <Rect x={0} y={0} w={w} h={h} fill="#c9cdd2" t={t} />
        {Array.from({ length: polos }, (_, i) => (
          <g key={i}>
            <Circulo cx={(w / polos) * (i + 0.5)} cy={h * 0.07} r={Math.min(5, w / polos / 4)} fill="#f4f4f2" t={t * 0.7} />
            <Circulo cx={(w / polos) * (i + 0.5)} cy={h * 0.93} r={Math.min(5, w / polos / 4)} fill="#f4f4f2" t={t * 0.7} />
          </g>
        ))}
        <Rect x={w * 0.08} y={h * 0.2} w={w * 0.84} h={h * 0.6} fill="#f4f4f2" t={t * 0.7} />
        <Rect x={w * 0.4} y={h * 0.4} w={w * 0.2} h={h * 0.2} fill={NEGRO} t={t * 0.7} />
        <Rotulo w={w * 0.84} y={h * 0.22} alto={h * 0.14} lineas={lineas} />
        <Texto x={w / 2} y={h * 0.7} texto={lineas[1] ?? ''} alto={h * 0.07} ancho={w * 0.78} />
      </>
    );
  },
  contactor: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#e3e5e8" t={t} />
      {[0.2, 0.5, 0.8].map((k) => (
        <g key={k}>
          <Circulo cx={w * k} cy={h * 0.08} r={Math.min(4, w * 0.08)} fill="#9aa0a6" t={t * 0.6} />
          <Circulo cx={w * k} cy={h * 0.92} r={Math.min(4, w * 0.08)} fill="#9aa0a6" t={t * 0.6} />
        </g>
      ))}
      <Rect x={w * 0.08} y={h * 0.18} w={w * 0.84} h={h * 0.64} fill="#f4f4f2" t={t * 0.7} />
      <Rect x={w * 0.3} y={h * 0.5} w={w * 0.4} h={h * 0.14} fill={OSCURO} t={t * 0.6} />
      <Rotulo w={w} y={h * 0.22} alto={h * 0.22} lineas={lineas} />
    </>
  ),
  rele: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#5b6570" t={t} />
      <Rect x={w * 0.1} y={h * 0.2} w={w * 0.8} h={h * 0.55} fill="#eef1f5" t={t * 0.7} />
      <Rotulo w={w} y={h * 0.25} alto={h * 0.45} lineas={lineas} />
    </>
  ),
  bornes: ({ w, h, t, a }, lineas) => {
    const n = Math.max(1, a.polos ?? 10);
    const util = w - 16;
    return (
      <>
        <Rect x={0} y={h * 0.1} w={8} h={h * 0.8} fill="#6b7178" t={t} />
        <Rect x={w - 8} y={h * 0.1} w={8} h={h * 0.8} fill="#6b7178" t={t} />
        <Rect x={8} y={0} w={util} h={h} fill={a.cuerpo ?? '#aeb4ba'} t={t} />
        <path
          d={Array.from({ length: n - 1 }, (_, i) => `M${8 + (util / n) * (i + 1)} 0V${h}`).join('')}
          stroke="#000"
          strokeWidth={t * 0.5}
          fill="none"
        />
        <Rect x={8} y={h * 0.4} w={util} h={h * 0.2} fill="#f4f4f2" t={t * 0.5} />
        <Texto x={w / 2} y={h / 2} texto={lineas[0] ?? ''} alto={h * 0.17} ancho={util * 0.9} negrita />
      </>
    );
  },
  fuente: ({ w, h, t, a }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill={a.cuerpo ?? '#cfd3d7'} t={t} />
      <Rect x={w * 0.08} y={h * 0.04} w={w * 0.84} h={h * 0.1} fill="#2e7d4f" t={t * 0.6} />
      <Rect x={w * 0.08} y={h * 0.86} w={w * 0.84} h={h * 0.1} fill="#2e7d4f" t={t * 0.6} />
      <Rect x={w * 0.08} y={h * 0.2} w={w * 0.84} h={h * 0.6} fill="#f4f4f2" t={t * 0.6} />
      <Rotulo w={w} y={h * 0.24} alto={h * 0.2} lineas={lineas} />
      <Texto x={w / 2} y={h * 0.56} texto={lineas[1] ?? ''} alto={h * 0.09} ancho={w * 0.78} />
      <Texto x={w / 2} y={h * 0.7} texto={lineas[2] ?? ''} alto={h * 0.09} ancho={w * 0.78} />
    </>
  ),
  transformador: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={h * 0.12} w={w} h={h * 0.76} fill="#8a9097" t={t} />
      <Rect x={w * 0.16} y={0} w={w * 0.68} h={h} fill="#c98a4b" t={t} r={4} />
      <Rect x={w * 0.22} y={h * 0.3} w={w * 0.56} h={h * 0.4} fill="#f4f4f2" t={t * 0.6} />
      <Rotulo w={w} y={h * 0.32} alto={h * 0.18} lineas={lineas} />
      <Texto x={w / 2} y={h * 0.6} texto={lineas[1] ?? ''} alto={h * 0.1} ancho={w * 0.5} />
    </>
  ),
  vdf: ({ w, h, t, a }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill={a.cuerpo ?? '#9aa0a6'} t={t} />
      <Rect x={w * 0.14} y={h * 0.08} w={w * 0.72} h={h * 0.3} fill="#f4f4f2" t={t * 0.7} />
      <Rect x={w * 0.24} y={h * 0.11} w={w * 0.52} h={h * 0.1} fill="#27323d" t={t * 0.6} />
      {[0.32, 0.5, 0.68].map((k) => (
        <Circulo key={k} cx={w * k} cy={h * 0.3} r={Math.min(5, w * 0.05)} fill="#c9cdd2" t={t * 0.6} />
      ))}
      <path
        d={[0.82, 0.86, 0.9, 0.94].map((k) => `M${w * 0.1} ${h * k}H${w * 0.9}`).join('')}
        stroke="#000"
        strokeWidth={t * 0.6}
        fill="none"
      />
      <Rotulo w={w} y={h * 0.44} alto={h * 0.16} lineas={lineas} color="#000" />
      <Texto x={w / 2} y={h * 0.68} texto={lineas[1] ?? ''} alto={h * 0.08} ancho={w * 0.8} />
    </>
  ),
  plc: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#dfe2e5" t={t} />
      <Rect x={w * 0.04} y={h * 0.04} w={w * 0.92} h={h * 0.14} fill="#2e7d4f" t={t * 0.6} />
      <Rect x={w * 0.04} y={h * 0.82} w={w * 0.92} h={h * 0.14} fill="#2e7d4f" t={t * 0.6} />
      <Rect x={w * 0.1} y={h * 0.32} w={Math.min(w * 0.4, 40)} h={h * 0.3} fill="#27323d" t={t * 0.6} />
      <Texto x={w * 0.74} y={h * 0.4} texto={lineas[0] ?? ''} alto={h * 0.14} ancho={w * 0.4} negrita />
      <Texto x={w * 0.74} y={h * 0.58} texto={lineas[1] ?? ''} alto={h * 0.1} ancho={w * 0.4} />
    </>
  ),
  tc: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#6b7178" t={t} r={3} />
      <Rect x={w * 0.25} y={h * 0.4} w={w * 0.5} h={h * 0.38} fill="#fff" t={t * 0.7} />
      <Rotulo w={w} y={h * 0.06} alto={h * 0.18} lineas={lineas} color="#fff" />
      <Texto x={w / 2} y={h * 0.31} texto={lineas[1] ?? ''} alto={h * 0.1} ancho={w * 0.9} color="#fff" />
    </>
  ),
  base_nh: ({ w, h, t, a }, lineas) => {
    const polos = Math.max(1, a.polos ?? 3);
    const paso = w / polos;
    return (
      <>
        {Array.from({ length: polos }, (_, i) => (
          <g key={i}>
            <Rect x={paso * i} y={0} w={paso} h={h} fill="#e8e2d0" t={t} />
            <Rect x={paso * i + paso * 0.38} y={h * 0.06} w={paso * 0.24} h={h * 0.88} fill="#9aa0a6" t={t * 0.6} />
            <Rect x={paso * i + paso * 0.2} y={h * 0.26} w={paso * 0.6} h={h * 0.48} fill="#f4f1e6" t={t * 0.7} />
          </g>
        ))}
        <Rotulo w={paso} y={h * 0.3} alto={h * 0.4} lineas={lineas} />
      </>
    );
  },
  ats: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#f4f4f2" t={t} />
      <Rect x={0} y={h * 0.29} w={w} h={h * 0.42} fill="#e4e5e3" t={t * 0.7} />
      <Rect x={w * 0.1} y={h * 0.42} w={w * 0.2} h={h * 0.16} fill="#1f9d45" t={t * 0.7} />
      <Rect x={w * 0.7} y={h * 0.42} w={w * 0.2} h={h * 0.16} fill="#d92b21" t={t * 0.7} />
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w * 0.11, h * 0.14)} fill={OSCURO} t={t * 0.7} />
      <Rotulo w={w} y={h * 0.04} alto={h * 0.2} lineas={lineas} />
      <Texto x={w / 2} y={h * 0.86} texto={lineas[1] ?? ''} alto={h * 0.09} ancho={w * 0.9} />
    </>
  ),
  ats_motor: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#c9cdd2" t={t} />
      <Rect x={w * 0.06} y={h * 0.14} w={w * 0.88} h={h * 0.72} fill="#f4f4f2" t={t * 0.7} />
      <Circulo cx={w / 2} cy={h * 0.56} r={Math.min(w, h) * 0.16} fill={OSCURO} t={t * 0.7} />
      <Rect x={w / 2 - Math.min(w, h) * 0.04} y={h * 0.56 - Math.min(w, h) * 0.26} w={Math.min(w, h) * 0.08} h={Math.min(w, h) * 0.3} fill={NEGRO} t={t * 0.6} />
      <Texto x={w * 0.2} y={h * 0.56} texto="I" alto={h * 0.14} ancho={w * 0.2} negrita />
      <Texto x={w * 0.8} y={h * 0.56} texto="II" alto={h * 0.14} ancho={w * 0.2} negrita />
      <Rotulo w={w} y={h * 0.17} alto={h * 0.14} lineas={lineas} />
      <Texto x={w / 2} y={h * 0.8} texto={lineas[1] ?? ''} alto={h * 0.07} ancho={w * 0.8} />
    </>
  ),
  bateria: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={h * 0.08} w={w} h={h * 0.92} fill="#6b7178" t={t} />
      <Rect x={0} y={h * 0.08} w={w} h={h * 0.16} fill="#3a6ea5" t={t * 0.7} />
      <Rect x={w * 0.12} y={0} w={w * 0.1} h={h * 0.08} fill="#d92b21" t={t * 0.6} />
      <Rect x={w * 0.78} y={0} w={w * 0.1} h={h * 0.08} fill={NEGRO} t={t * 0.6} />
      <Rotulo w={w} y={h * 0.34} alto={h * 0.2} lineas={lineas} color="#fff" />
      <Texto x={w / 2} y={h * 0.72} texto={lineas[1] ?? ''} alto={h * 0.11} ancho={w * 0.9} color="#fff" />
    </>
  ),
  regulador: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#5d7396" t={t} r={3} />
      <Rect x={w * 0.2} y={h * 0.12} w={w * 0.6} h={h * 0.3} fill="#27323d" t={t * 0.7} />
      <Rect x={w * 0.06} y={h * 0.84} w={w * 0.88} h={h * 0.12} fill="#2e7d4f" t={t * 0.6} />
      <Rotulo w={w} y={h * 0.48} alto={h * 0.16} lineas={lineas} color="#fff" />
      <Texto x={w / 2} y={h * 0.73} texto={lineas[1] ?? ''} alto={h * 0.09} ancho={w * 0.9} color="#fff" />
    </>
  ),
  bloque: ({ w, h, t, a }, lineas) => {
    const claro = a.cuerpo !== '#2b2f33' && a.cuerpo !== '#2f6fd0' && a.cuerpo !== '#2e9f4d';
    return (
      <>
        <Rect x={0} y={0} w={w} h={h} fill={a.cuerpo ?? '#b9bec4'} t={t} />
        <path d={`M0 0L${w} ${h}M${w} 0L0 ${h}`} stroke="#000" strokeWidth={t * 0.4} opacity={0.25} />
        <Rotulo w={w} y={h * 0.18} alto={h * 0.26} lineas={lineas} color={claro ? '#000' : '#fff'} />
        <Texto x={w / 2} y={h * 0.66} texto={lineas[1] ?? ''} alto={h * 0.14} ancho={w * 0.9} color={claro ? '#000' : '#fff'} />
      </>
    );
  },

  // ----- puerta -----
  piloto: ({ w, h, t, a }, lineas) => (
    <>
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.48} fill="#d5d8dc" t={t} />
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.36} fill={a.acento ?? '#d92b21'} t={t * 0.7} />
      <Texto x={w / 2} y={-5} texto={lineas[0] ?? ''} alto={7} ancho={w * 1.6} negrita />
    </>
  ),
  pulsador: ({ w, h, t, a }, lineas) => (
    <>
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.48} fill="#d5d8dc" t={t} />
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.36} fill={a.acento ?? '#1f9d45'} t={t * 0.7} />
      <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.2} fill="none" stroke="#000" strokeWidth={t * 0.6} opacity={0.5} />
      <Texto x={w / 2} y={-5} texto={lineas[0] ?? ''} alto={7} ancho={w * 1.6} negrita />
    </>
  ),
  selector: ({ w, h, t }, lineas) => {
    const r = Math.min(w, h);
    return (
      <>
        <Circulo cx={w / 2} cy={h / 2} r={r * 0.48} fill="#d5d8dc" t={t} />
        <Circulo cx={w / 2} cy={h / 2} r={r * 0.36} fill={OSCURO} t={t * 0.7} />
        <rect x={w / 2 - r * 0.09} y={h / 2 - r * 0.42} width={r * 0.18} height={r * 0.84} fill={NEGRO} stroke="#000" strokeWidth={t * 0.6} transform={`rotate(-35 ${w / 2} ${h / 2})`} />
        <Texto x={w / 2} y={-5} texto={lineas[0] ?? ''} alto={7} ancho={w * 1.6} negrita />
      </>
    );
  },
  parada: ({ w, h, t }, lineas) => (
    <>
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.5} fill="#f2c200" t={t} />
      <Circulo cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.33} fill="#d92b21" t={t} />
      <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.18} fill="none" stroke="#000" strokeWidth={t * 0.6} opacity={0.5} />
      <Texto x={w / 2} y={-5} texto={lineas[0] ?? ''} alto={7} ancho={w * 1.2} negrita />
    </>
  ),
  instrumento: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill={OSCURO} t={t} r={2} />
      <Rect x={w * 0.08} y={h * 0.08} w={w * 0.84} h={h * 0.84} fill="#fff" t={t * 0.7} />
      <path d={`M${w * 0.2} ${h * 0.56}A${w * 0.36} ${h * 0.36} 0 0 1 ${w * 0.8} ${h * 0.56}`} fill="none" stroke="#000" strokeWidth={t} />
      <path d={`M${w * 0.5} ${h * 0.8}L${w * 0.66} ${h * 0.3}`} stroke="#d92b21" strokeWidth={t * 1.2} />
      <Texto x={w / 2} y={h * 0.7} texto={lineas[0] ?? ''} alto={h * 0.16} ancho={w * 0.4} negrita />
    </>
  ),
  pantalla: ({ w, h, t, a }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill={OSCURO} t={t} r={2} />
      <Rect x={w * 0.08} y={h * 0.1} w={w * 0.84} h={h * 0.6} fill={a.acento ?? '#9fd3a8'} t={t * 0.7} />
      {[0.2, 0.4, 0.6, 0.8].map((k) => (
        <rect key={k} x={w * k - w * 0.05} y={h * 0.78} width={w * 0.1} height={h * 0.1} fill="#c9cdd2" stroke="none" />
      ))}
      <Texto x={w / 2} y={h * 0.4} texto={lineas.filter(Boolean).pop() ?? ''} alto={h * 0.16} ancho={w * 0.76} negrita />
    </>
  ),
  ventilador: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill="#e3e5e8" t={t} r={4} />
      <path
        d={Array.from({ length: 9 }, (_, i) => `M${w * 0.1} ${h * (0.14 + i * 0.09)}H${w * 0.9}`).join('')}
        stroke="#000"
        strokeWidth={t * 0.8}
        fill="none"
      />
      <Texto x={w / 2} y={-5} texto={lineas[0] ?? ''} alto={8} ancho={w} negrita />
    </>
  ),

  // ----- puerta o pared inferior -----
  enchufe: ({ w, h, t, a }, lineas) => {
    const r = Math.min(w, h) / 2;
    const color = a.acento ?? '#d92b21';
    const texto = color === '#f2c200' ? '#000' : '#fff';
    return (
      <>
        <Rect x={0} y={0} w={w} h={h} fill={GRIS} t={t} r={r * 0.16} />
        {[
          [0.1, 0.1],
          [0.9, 0.1],
          [0.1, 0.9],
          [0.9, 0.9],
        ].map(([kx, ky]) => (
          <circle key={`${kx}-${ky}`} cx={w * kx} cy={h * ky} r={r * 0.07} fill="#8d949b" stroke="#000" strokeWidth={t * 0.4} />
        ))}
        <rect x={w / 2 - r * 0.34} y={h / 2 - r * 0.92} width={r * 0.68} height={r * 0.24} fill="#b9bec4" stroke="#000" strokeWidth={t * 0.6} />
        <Circulo cx={w / 2} cy={h / 2} r={r * 0.84} fill={color} t={t} />
        <circle cx={w / 2} cy={h / 2} r={r * 0.68} fill="none" stroke="#000" strokeWidth={t * 0.6} opacity={0.45} />
        <Texto x={w / 2} y={h / 2 - r * 0.14} texto={lineas[0] ?? ''} alto={r * 0.4} ancho={r * 1.1} negrita color={texto} />
        <Texto x={w / 2} y={h / 2 + (lineas[0] ? r * 0.3 : 0)} texto={lineas[1] ?? ''} alto={r * 0.3} ancho={r * 1.1} color={texto} />
      </>
    );
  },

  // ----- pared inferior -----
  prensaestopa: ({ w, h, t, a }) => {
    const r = Math.min(w, h) / 2;
    const hex = Array.from({ length: 6 }, (_, i) => {
      const ang = (Math.PI / 3) * i;
      return `${(w / 2 + r * Math.cos(ang)).toFixed(2)},${(h / 2 + r * Math.sin(ang)).toFixed(2)}`;
    }).join(' ');
    return (
      <>
        <polygon points={hex} fill={a.cuerpo ?? '#d9dbdd'} stroke="#000" strokeWidth={t} />
        <Circulo cx={w / 2} cy={h / 2} r={r * 0.62} fill="#f4f4f2" t={t * 0.7} />
        <Circulo cx={w / 2} cy={h / 2} r={r * 0.36} fill={NEGRO} t={t * 0.6} />
      </>
    );
  },
  mc4: ({ w, h, t, p }, lineas) => {
    const par = (p.polaridad ?? 'Par').startsWith('Par');
    const signos = par ? ['+', '−'] : [(p.polaridad ?? '').includes('+') ? '+' : '−'];
    return (
      <>
        {signos.map((s, i) => {
          const cx = par ? w * (0.25 + i * 0.5) : w / 2;
          return (
            <g key={i}>
              <Circulo cx={cx} cy={h / 2} r={h * 0.46} fill="#6b7178" t={t} />
              <Circulo cx={cx} cy={h / 2} r={h * 0.3} fill={s === '+' ? '#d92b21' : NEGRO} t={t * 0.7} />
              <Texto x={cx} y={h / 2} texto={s} alto={h * 0.4} ancho={h} negrita color="#fff" />
            </g>
          );
        })}
        <Texto x={w / 2} y={-4} texto={lineas[0] ?? ''} alto={6} ancho={w * 1.4} negrita />
      </>
    );
  },
  xt60: ({ w, h, t }, lineas) => (
    <>
      <Rect x={0} y={0} w={w} h={h} fill={OSCURO} t={t} r={1.5} />
      <Rect x={w * 0.2} y={h * 0.14} w={w * 0.6} h={h * 0.72} fill="#f2c200" t={t * 0.7} r={1.5} />
      <Circulo cx={w * 0.38} cy={h / 2} r={h * 0.16} fill="#c9a227" t={t * 0.6} />
      <Circulo cx={w * 0.62} cy={h / 2} r={h * 0.16} fill="#c9a227" t={t * 0.6} />
      <Texto x={w / 2} y={-4} texto={lineas[0] ?? ''} alto={6} ancho={w * 1.4} negrita />
    </>
  ),
};

/** Equipo visto de frente, ocupando su rectángulo (ancho x alto ya girados). */
export function FrentePieza({ pieza, trazo = 0.6 }: { pieza: Pieza; trazo?: number }) {
  const item = getItem(pieza.item);
  const d: Dims = item.dims(pieza.props);
  const ctx: Ctx = { w: d.w, h: d.h, t: trazo, p: pieza.props, a: item.aspecto?.(pieza.props) ?? {} };
  const dibujo = (DIBUJOS[item.modelo] ?? DIBUJOS.bloque)(ctx, rotuloDe(pieza));
  // Girada 90° a la izquierda: lo que estaba a la derecha queda arriba.
  return pieza.rot === 90 ? <g transform={`translate(0 ${d.w}) rotate(-90)`}>{dibujo}</g> : <g>{dibujo}</g>;
}

/** Miniatura de un equipo del catálogo, encuadrada en un recuadro fijo. */
export function MiniaturaItem({ pieza, lado = 40 }: { pieza: Pieza; lado?: number }) {
  const d = dimsPieza(pieza);
  // Los rieles, canaletas y barras se muestran como un tramo corto.
  const w = Math.min(d.w, Math.max(d.h * 3, 60));
  const dim = Math.max(w, d.h) * 1.16;
  return (
    <svg width={lado} height={lado} viewBox={`${w / 2 - dim / 2} ${d.h / 2 - dim / 2} ${dim} ${dim}`} aria-hidden="true">
      <FrentePieza pieza={pieza} trazo={dim / 60} />
    </svg>
  );
}

// ---------- caras del gabinete ----------

/** Tamaño del recuadro con que se dibuja cada cara: el interior del gabinete visto de frente o desde arriba. */
export function recuadroCara(g: Gabinete, cara: Cara): { w: number; h: number } {
  return cara === 'base' ? { w: g.ancho, h: g.fondo } : { w: g.ancho, h: g.alto };
}

/** Esquina superior izquierda de una pieza dentro del recuadro de su cara, con y hacia abajo. */
export function posEnRecuadro(g: Gabinete, cara: Cara, x: number, y: number, alto: number): { x: number; y: number } {
  if (cara === 'placa') {
    const m = margenPlaca(g);
    return { x: m + x, y: g.alto - m - y - alto };
  }
  if (cara === 'puerta') return { x, y: g.alto - y - alto };
  // La pared inferior se dibuja vista desde arriba: el fondo del gabinete queda arriba.
  return { x, y };
}

/** Punto del recuadro llevado a las coordenadas en que se guardan las piezas. */
export function deRecuadro(g: Gabinete, cara: Cara, X: number, Y: number): { x: number; y: number } {
  if (cara === 'placa') {
    const m = margenPlaca(g);
    return { x: X - m, y: g.alto - m - Y };
  }
  if (cara === 'puerta') return { x: X, y: g.alto - Y };
  return { x: X, y: Y };
}

const ORDEN: Record<string, number> = { canaleta: 0, riel: 1 };

/** Una cara del gabinete con todo lo que lleva montado. El origen es su esquina superior izquierda. */
export function CaraDibujada({
  tablero,
  cara,
  trazo,
  seleccion,
  problemas,
  previa,
}: {
  tablero: Tablero;
  cara: Cara;
  trazo: number;
  seleccion?: ReadonlySet<string>;
  problemas?: ReadonlySet<string>;
  /** Equipo que se está por colocar. */
  previa?: Pieza | null;
}) {
  const g = tablero.gabinete;
  const r = recuadroCara(g, cara);
  const m = margenPlaca(g);
  const placa = caraDims(g, 'placa');
  const piezas = tablero.piezas
    .filter((p) => getItem(p.item).cara === cara)
    .sort((a, b) => (ORDEN[a.item] ?? 2) - (ORDEN[b.item] ?? 2));
  const colocada = (p: Pieza, extra?: ReactNode, atributos: Record<string, string> = {}) => {
    const d = dimsPieza(p);
    const pos = posEnRecuadro(g, cara, p.x, p.y, d.h);
    return (
      <g key={p.id} transform={`translate(${+pos.x.toFixed(2)} ${+pos.y.toFixed(2)})`} {...atributos}>
        <FrentePieza pieza={p} trazo={trazo} />
        {extra}
      </g>
    );
  };
  return (
    <g>
      <rect x={0} y={0} width={r.w} height={r.h} fill={cara === 'puerta' ? '#f6f7f9' : '#fcfcfd'} stroke="#000" strokeWidth={trazo * 1.8} />
      {cara === 'placa' && <rect x={m} y={m} width={placa.w} height={placa.h} fill="#eceef1" stroke="#000" strokeWidth={trazo} />}
      {cara === 'base' && (
        <path d={`M0 ${Z_PLACA}H${r.w}`} stroke="#000" strokeWidth={trazo} strokeDasharray={`${trazo * 8} ${trazo * 5}`} fill="none" />
      )}
      {piezas.map((p) => {
        const d = dimsPieza(p);
        const sel = seleccion?.has(p.id);
        const mal = problemas?.has(p.id);
        return colocada(
          p,
          (sel || mal) && (
            <rect
              data-ui="1"
              x={-2}
              y={-2}
              width={d.w + 4}
              height={d.h + 4}
              fill={sel ? 'rgba(242,182,50,0.28)' : 'none'}
              stroke={sel ? '#e09a00' : '#e5484d'}
              strokeWidth={trazo * 3}
              pointerEvents="none"
            />
          ),
          { 'data-id': p.id },
        );
      })}
      {previa && getItem(previa.item).cara === cara && <g opacity={0.6} pointerEvents="none">{colocada(previa)}</g>}
    </g>
  );
}
