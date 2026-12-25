import { beforeEach, describe, expect, it } from 'vitest';
import type { Pieza, Tablero } from '../model/types';
import { newId, newProject, parseProject, serializeProject, ArchivoInvalido } from '../model/project';
import { __reset, currentSheet, getState, proyectoNuevo, undo } from '../model/store';
import { strToU8, zipSync } from 'fflate';
import { CATEGORIAS_3D, ITEMS, dimsPieza, esEnRiel, getItem, propsIniciales } from './catalogo';
import {
  EJE_RIEL,
  GABINETES,
  ajustar,
  cajaDe,
  caraDims,
  estorbos,
  estructuraAutomatica,
  huecoEnRiel,
  margenPlaca,
  montadasEn,
  rielDe,
  saliente,
  tableroNuevo,
} from './geometria';
import { avisosMontaje, avisosNorma, capacidadCanaleta, distanciasTabla22, revisar, tensionDe } from './avisos';
import { listaMateriales, materialesCSV } from './materiales';
import {
  armarEstructura,
  colocar,
  colocarEnLibre,
  despejar,
  duplicar,
  eliminar,
  empujar,
  estirar,
  girar,
  juntarRiel,
  moverDesde,
  setDato,
  setMedidas,
  setPropPieza,
  tableroActual,
} from './acciones';

const id = () => newId('p');

function pieza(item: string, x: number, y: number, props: Record<string, string> = {}, rot: 0 | 90 = 0): Pieza {
  return { id: id(), item, x, y, rot, props: { ...propsIniciales(getItem(item)), ...props } };
}

/** Tablero de prueba con una sola fila de riel, sin canaletas. */
function tableroSimple(): Tablero {
  const t = tableroNuevo(id);
  t.piezas = [pieza('riel', 50, 400, { largo: '400' })];
  return t;
}

const claves = (t: Tablero) => revisar(t).map((a) => a.clave.split(':')[0]);

describe('catálogo de equipos', () => {
  it('tiene identificadores únicos y medidas válidas', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const item of ITEMS) {
      const d = item.dims(propsIniciales(item));
      expect(d.w, item.id).toBeGreaterThan(0);
      expect(d.h, item.id).toBeGreaterThan(0);
      expect(d.d, item.id).toBeGreaterThanOrEqual(0);
      expect(item.descripcion(propsIniciales(item)).length, item.id).toBeGreaterThan(5);
      expect(CATEGORIAS_3D).toContain(item.categoria);
    }
  });

  it('cambia las medidas con las propiedades', () => {
    const mcb = getItem('mcb');
    expect(mcb.dims({ polos: '3', in: '16' }).w).toBe(54);
    expect(mcb.dims({ polos: '3', in: '100' }).w).toBe(81);
    expect(getItem('mccb').dims({ polos: '4', marco: '250' }).w).toBe(140);
    expect(getItem('bornes').dims({ cantidad: '10', seccion: '2,5' }).w).toBeCloseTo(71, 0);
  });

  it('incluye respaldo y fotovoltaica', () => {
    for (const idItem of ['ats_modular', 'ats_motor', 'ups_riel', 'bateria', 'regulador', 'mc4', 'xt60', 'seccionador_cc', 'spd_cc']) {
      expect(getItem(idItem).id).toBe(idItem);
    }
  });

  it('un equipo desconocido se trata como equipo a medida', () => {
    expect(getItem('no-existe').id).toBe('equipo');
  });

  it('tiene enchufes industriales de panel para la puerta y la pared inferior', () => {
    const puerta = getItem('enchufe_industrial');
    const base = getItem('enchufe_industrial_base');
    expect([puerta.cara, base.cara]).toEqual(['puerta', 'base']);
    expect(getItem('prensaestopa').categoria).toBe(puerta.categoria);
    // La brida crece con la corriente y el color sigue a la tensión.
    expect(['16', '32', '63', '125'].map((i) => puerta.dims({ in: i }).w)).toEqual([70, 85, 110, 130]);
    expect(puerta.dims({ in: '32' })).toEqual(base.dims({ in: '32' }));
    const color = (tipo: string) => puerta.aspecto?.({ tipo }).acento;
    expect(color('3P+T 380 V')).toBe(color('3P+N+T 380 V'));
    expect(new Set([color('2P+T 220 V'), color('3P+T 380 V'), color('2P+T 110 V')]).size).toBe(3);
    expect(puerta.descripcion({ tipo: '2P+T 220 V', in: '16', ip: 'IP67' })).toBe(
      'Enchufe industrial hembra de panel 2P+T 220 V, 16 A, IP67, con tapa (IEC 60309)',
    );
  });

  it('describe el interruptor de caja moldeada con su regulación y su bobina de disparo', () => {
    const q = getItem('mccb');
    expect(q.descripcion(propsIniciales(q))).toBe('Interruptor de caja moldeada 3P, marco 160 A, In 125 A, 25 kA');
    expect(q.descripcion({ polos: '4', marco: '250', in: '200', icu: '36', regulacion: '0,8 In', disparo: 'Bobina de disparo' })).toBe(
      'Interruptor de caja moldeada 4P, marco 250 A, In 200 A, 36 kA, regulación 0,8 In, con bobina de disparo',
    );
  });

  it('sabe qué va en riel', () => {
    expect(esEnRiel(getItem('mcb'), {})).toBe(true);
    expect(esEnRiel(getItem('contactor'), { in: '18' })).toBe(true);
    expect(esEnRiel(getItem('contactor'), { in: '115' })).toBe(false);
    expect(esEnRiel(getItem('mccb'), {})).toBe(false);
  });
});

describe('gabinete y estructura automática', () => {
  it('un tablero nuevo trae rieles y canaletas sin avisos de montaje', () => {
    const t = tableroNuevo(id);
    expect(t.gabinete).toMatchObject({ ancho: 600, alto: 800, fondo: 250 });
    expect(t.piezas.filter((p) => p.item === 'riel')).toHaveLength(4);
    expect(t.piezas.filter((p) => p.item === 'canaleta')).toHaveLength(7);
    expect(avisosMontaje(t)).toEqual([]);
    expect(avisosNorma(t)).toEqual([]);
  });

  it('arma bien todos los gabinetes de medidas habituales', () => {
    for (const g of GABINETES) {
      const t = tableroNuevo(id, g);
      const placa = caraDims(t.gabinete, 'placa');
      expect(avisosMontaje(t), `${g.ancho}x${g.alto}`).toEqual([]);
      expect(t.piezas.some((p) => p.item === 'riel')).toBe(true);
      for (const p of t.piezas) {
        const c = cajaDe(p);
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w).toBeLessThanOrEqual(placa.w);
        expect(c.y + c.h).toBeLessThanOrEqual(placa.h);
      }
      // Entre el eje del riel y la canaleta vecina cabe un disyuntor de 85 mm.
      const canaletas = t.piezas.filter((p) => p.item === 'canaleta' && p.rot === 0).map(cajaDe);
      for (const r of t.piezas.filter((p) => p.item === 'riel')) {
        const eje = r.y + EJE_RIEL;
        for (const c of canaletas) expect(eje + 42.5 <= c.y || eje - 42.5 >= c.y + c.h, `${g.ancho}x${g.alto}`).toBe(true);
      }
    }
  });

  it('la placa deja un margen respecto de las paredes', () => {
    expect(margenPlaca({ ancho: 600, alto: 800, fondo: 250, datos: {} })).toBe(30);
    expect(margenPlaca({ ancho: 300, alto: 400, fondo: 150, datos: {} })).toBe(20);
    expect(caraDims({ ancho: 600, alto: 800, fondo: 250, datos: {} }, 'placa')).toEqual({ w: 540, h: 740 });
    expect(caraDims({ ancho: 600, alto: 800, fondo: 250, datos: {} }, 'base')).toEqual({ w: 600, h: 250 });
  });
});

describe('ajuste al riel', () => {
  it('engancha un equipo de riel al eje del riel más cercano', () => {
    const t = tableroSimple();
    const q = pieza('mcb', 0, 0);
    const pos = ajustar(t, q, 120.3, 380);
    expect(pos.y).toBe(400 + EJE_RIEL - 42.5);
    expect(pos.x).toBe(120);
  });

  it('no deja que el equipo se salga del riel', () => {
    const t = tableroSimple();
    const q = pieza('mcb', 0, 0, { polos: '3' });
    expect(ajustar(t, q, 20, 400).x).toBe(50);
    expect(ajustar(t, q, 445, 400).x).toBe(450 - 54);
  });

  it('pega el equipo al vecino', () => {
    const t = tableroSimple();
    const a = pieza('mcb', 100, 375);
    t.piezas.push(a);
    const b = pieza('mcb', 0, 0);
    expect(ajustar(t, b, 124, 380).x).toBe(118);
    expect(ajustar(t, b, 76, 380).x).toBe(82);
    expect(ajustar(t, b, 200, 380).x).toBe(200);
  });

  it('lejos de un riel usa la grilla de 5 mm', () => {
    const t = tableroSimple();
    const q = pieza('mcb', 0, 0);
    expect(ajustar(t, q, 123, 123)).toEqual({ x: 125, y: 125 });
    const vdf = pieza('vdf', 0, 0);
    expect(ajustar(t, vdf, 123, 398)).toEqual({ x: 125, y: 400 });
  });

  it('encuentra el primer hueco libre de un riel', () => {
    const t = tableroSimple();
    const riel = t.piezas[0];
    expect(huecoEnRiel(riel, t.piezas, 18)).toBe(50);
    t.piezas.push(pieza('mcb', 50, 375), pieza('mcb', 68, 375), pieza('mcb', 104, 375));
    expect(huecoEnRiel(riel, t.piezas, 18)).toBe(86);
    expect(huecoEnRiel(riel, t.piezas, 36)).toBe(122);
    expect(huecoEnRiel(riel, t.piezas, 400)).toBeNull();
    expect(montadasEn(riel, t.piezas)).toHaveLength(3);
  });

  it('suma el riel al saliente del equipo', () => {
    const t = tableroSimple();
    const q = pieza('mcb', 100, 375);
    t.piezas.push(q);
    expect(rielDe(q, t.piezas)?.id).toBe(t.piezas[0].id);
    expect(saliente(q, t.piezas)).toBe(72 + 7.5);
  });
});

describe('acciones sobre el tablero', () => {
  beforeEach(() => {
    __reset();
    proyectoNuevo('tablero3d');
  });

  const t = () => tableroActual() as Tablero;
  const busca = (pid: string) => t().piezas.find((p) => p.id === pid) as Pieza;

  it('un proyecto de simulador parte con una hoja de tablero', () => {
    expect(currentSheet(getState()).modo).toBe('tablero3d');
    expect(t().piezas.length).toBeGreaterThan(0);
  });

  it('coloca en el primer espacio libre y numera las designaciones', () => {
    const a = colocarEnLibre('mcb') as string;
    const b = colocarEnLibre('mcb') as string;
    const rieles = t().piezas.filter((p) => p.item === 'riel').sort((x, y) => y.y - x.y);
    expect(busca(a).x).toBe(rieles[0].x);
    expect(busca(b).x).toBe(rieles[0].x + 18);
    expect(busca(a).props.tag).toBe('Q1');
    expect(busca(b).props.tag).toBe('Q2');
    expect(rielDe(busca(b), t().piezas)?.id).toBe(rieles[0].id);
    expect(getState().selection).toEqual([b]);
    expect(avisosMontaje(t())).toEqual([]);
  });

  it('pasa al riel siguiente cuando el primero se llena', () => {
    const rieles = t().piezas.filter((p) => p.item === 'riel').sort((x, y) => y.y - x.y);
    const caben = Math.floor(Number(rieles[0].props.largo) / 72);
    for (let i = 0; i < caben; i++) colocarEnLibre('mcb_cc');
    for (let i = 0; i < caben; i++) setPropPieza(t().piezas[t().piezas.length - 1 - i].id, 'polos', '4');
    juntarRiel(rieles[0].id);
    const otro = colocarEnLibre('rcbo') as string;
    expect(avisosMontaje(t()).filter((a) => a.clave.startsWith('solape'))).toEqual([]);
    expect(rielDe(busca(otro), t().piezas)).not.toBeNull();
  });

  it('coloca con el centro en el punto indicado', () => {
    const riel = t().piezas.filter((p) => p.item === 'riel')[0];
    const q = colocar('mcb', riel.x + 100, riel.y + 20) as string;
    expect(busca(q).y).toBe(riel.y + EJE_RIEL - 42.5);
    expect(busca(q).x).toBe(riel.x + 91);
    const luz = colocar('piloto', 300, 600) as string;
    expect(busca(luz)).toMatchObject({ x: 285, y: 585 });
  });

  it('mover un riel se lleva los equipos montados', () => {
    const riel = t().piezas.filter((p) => p.item === 'riel').sort((x, y) => y.y - x.y)[0];
    const q = colocarEnLibre('mcb') as string;
    const base = t();
    moverDesde(base, [riel.id], riel.id, riel.x, riel.y - 20);
    expect(busca(riel.id).y).toBe(riel.y - 20);
    expect(rielDe(busca(q), t().piezas)?.id).toBe(riel.id);
    undo();
    expect(busca(riel.id).y).toBe(riel.y);
  });

  it('mueve un equipo a otro riel', () => {
    const rieles = t().piezas.filter((p) => p.item === 'riel').sort((x, y) => y.y - x.y);
    const q = colocarEnLibre('mcb') as string;
    moverDesde(t(), [q], q, 200, rieles[2].y);
    expect(rielDe(busca(q), t().piezas)?.id).toBe(rieles[2].id);
    empujar([q], 0, 1);
    expect(rielDe(busca(q), t().piezas)?.id).toBe(rieles[1].id);
    const x = busca(q).x;
    empujar([q], 1, 0);
    expect(busca(q).x).toBe(x + 1);
  });

  it('duplica a continuación en el mismo riel', () => {
    const a = colocarEnLibre('mcb') as string;
    duplicar([a]);
    const copia = busca(getState().selection[0]);
    expect(copia.x).toBe(busca(a).x + 18);
    expect(copia.y).toBe(busca(a).y);
    expect(copia.props.tag).toBe('Q2');
  });

  it('gira, estira y elimina', () => {
    const c = t().piezas.find((p) => p.item === 'canaleta' && p.rot === 0) as Pieza;
    girar([c.id]);
    expect(busca(c.id).rot).toBe(90);
    estirar(c.id);
    expect(busca(c.id)).toMatchObject({ y: 0, props: { largo: '740' } });
    const antes = t().piezas.length;
    eliminar([c.id]);
    expect(t().piezas).toHaveLength(antes - 1);
  });

  it('al cambiar las medidas rearma la estructura si no hay equipos', () => {
    setMedidas({ ancho: 800, alto: 1200, fondo: 300 });
    expect(t().gabinete).toMatchObject({ ancho: 800, alto: 1200, fondo: 300 });
    expect(avisosMontaje(t())).toEqual([]);
    expect(t().piezas.filter((p) => p.item === 'riel').length).toBeGreaterThan(4);
    const q = colocarEnLibre('mcb') as string;
    const n = t().piezas.length;
    setMedidas({ ancho: 1000 });
    expect(t().piezas).toHaveLength(n);
    armarEstructura();
    expect(rielDe(busca(q), t().piezas)).not.toBeNull();
    expect(avisosMontaje(t())).toEqual([]);
    setMedidas({ ancho: 5, fondo: 99999 });
    expect(t().gabinete).toMatchObject({ ancho: 200, fondo: 1000 });
  });

  it('guarda los datos del gabinete', () => {
    setDato('nombre', 'TDF 1');
    expect(t().gabinete.datos.nombre).toBe('TDF 1');
  });

  it('hace lugar a un equipo cortando los rieles y canaletas que tiene debajo', () => {
    const rieles = t().piezas.filter((p) => p.item === 'riel').sort((x, y) => y.y - x.y);
    const ultimo = rieles[rieles.length - 1];
    const montado = colocar('mcb', ultimo.x + 400, ultimo.y + EJE_RIEL) as string;
    const metros = (item: string) => t().piezas.filter((p) => p.item === item).reduce((s, p) => s + Number(p.props.largo), 0);
    const antes = { riel: metros('riel'), canaleta: metros('canaleta'), piezas: t().piezas.length };
    // Un interruptor de caja moldeada al centro de la última fila: tapa el riel y la canaleta de abajo.
    const q = colocar('mccb', 250, ultimo.y - 20) as string;
    const debajo = estorbos(busca(q), t().piezas);
    expect(debajo.map((p) => p.item).sort()).toEqual(['canaleta', 'riel']);
    expect(avisosMontaje(t()).map((a) => a.clave)).toEqual([`encima:${q}`]);
    expect(avisosMontaje(t())[0].piezas).toEqual([q]);

    despejar(q);
    expect(estorbos(busca(q), t().piezas)).toEqual([]);
    expect(avisosMontaje(t())).toEqual([]);
    // El riel y la canaleta quedaron en dos tramos cada uno, a 5 mm del equipo.
    expect(t().piezas).toHaveLength(antes.piezas + 1 + 2);
    const c = cajaDe(busca(q));
    const tramos = t().piezas.filter((p) => p.item === 'riel' && p.y === ultimo.y).sort((a, b) => a.x - b.x);
    expect(tramos).toHaveLength(2);
    expect(tramos[0].x + Number(tramos[0].props.largo)).toBe(c.x - 5);
    expect(tramos[1].x).toBe(c.x + c.w + 5);
    expect(tramos[1].x + Number(tramos[1].props.largo)).toBe(ultimo.x + Number(ultimo.props.largo));
    expect(metros('riel')).toBe(antes.riel - c.w - 10);
    expect(metros('canaleta')).toBe(antes.canaleta - c.w - 10);
    // Lo que estaba montado en el tramo que queda sigue en su riel.
    expect(rielDe(busca(montado), t().piezas)?.id).toBe(tramos[1].id);
    undo();
    expect(metros('riel')).toBe(antes.riel);
  });

  it('al hacer lugar quita los tramos que quedarían demasiado cortos', () => {
    const riel = t().piezas.filter((p) => p.item === 'riel').sort((x, y) => y.y - x.y)[0];
    // Equipo a medida que tapa casi todo el riel: solo sobra un tramo corto a la izquierda.
    const e = colocar('equipo', 0, 0) as string;
    setPropPieza(e, 'ancho', String(Number(riel.props.largo) - 30));
    setPropPieza(e, 'alto', '100');
    moverDesde(t(), [e], e, riel.x + 30, riel.y - 30);
    expect(estorbos(busca(e), t().piezas).some((p) => p.id === riel.id)).toBe(true);
    despejar(e);
    expect(t().piezas.some((p) => p.id === riel.id)).toBe(false);
    expect(estorbos(busca(e), t().piezas)).toEqual([]);
  });

  it('arma un tablero de enchufes real y solo avisa lo que le falta', () => {
    // El tablero de ejemplos/tablero-enchufes-3d.edz, armado con los mismos pasos que en pantalla.
    const pon = (item: string, cx: number, cy: number, props: Record<string, string> = {}) => {
      const nuevo = colocar(item, cx, cy) as string;
      for (const [k, v] of Object.entries(props)) setPropPieza(nuevo, k, v);
      return nuevo;
    };
    const general = pon('mccb', 105, 622.5, { tag: 'QG', icu: '16', disparo: 'Bobina de disparo' });
    expect(busca(general)).toMatchObject({ x: 60, y: 545 });
    despejar(general);
    const repartidor = pon('repartidor', 260, 632.5, { in: '125' });
    pon('portafusible', 400, 632.5, { polos: '3', in: '2' });
    for (const eje of [457.5, 282.5]) {
      pon('mcb', 80, eje, { polos: '3', in: '32', icu: '10' });
      pon('diferencial', 200, eje, { polos: '4', in: '40' });
      pon('mcb', 320, eje, { icu: '10' });
      pon('diferencial', 400, eje);
    }
    pon('barra_tierra', 120, 53, { tag: 'T.P.' });
    ['R', 'S', 'T'].forEach((fase, i) => pon('piloto', 255 + 45 * i, 695, { fase }));
    pon('parada', 300, 600);
    pon('enchufe_industrial', 202, 372);
    pon('enchufe_industrial', 400, 375, { tipo: '2P+T 220 V', in: '16' });
    pon('enchufe_industrial', 202, 212);
    pon('enchufe_industrial', 400, 215, { tipo: '2P+T 220 V', in: '16' });
    pon('prensaestopa', 300, 150, { rosca: 'M40' });
    setDato('nombre', 'T.D.F. ENCHUFES');
    setDato('corriente', '125');
    setDato('ip', 'IP44');

    // El primer riel y su canaleta empiezan a la derecha del general.
    const riel = rielDe(busca(repartidor), t().piezas) as Pieza;
    expect(riel.x).toBe(60 + 90 + 5);
    expect(t().piezas.filter((p) => p.item === 'mcb').map((p) => p.props.tag)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
    expect(t().piezas.filter((p) => p.item === 'enchufe_industrial').map((p) => p.props.tag)).toEqual(['X1', 'X2', 'X3', 'X4']);
    // Sin avisos de montaje. De la norma, lo que de verdad falta: la marca en la
    // placa de características y los instrumentos que se piden desde 100 A.
    expect(avisosMontaje(t())).toEqual([]);
    expect(revisar(t()).map((a) => a.clave)).toEqual(['placa', 'instrumentos']);
    const filas = listaMateriales(t());
    expect(filas.find((f) => f.descripcion.startsWith('Interruptor de caja moldeada'))?.descripcion).toContain('con bobina de disparo');
    expect(filas.filter((f) => f.descripcion.startsWith('Enchufe industrial')).map((f) => f.cantidad)).toEqual([2, 2]);
  });

  it('mantiene el equipo centrado en el riel cuando cambia de tamaño', () => {
    const f = colocarEnLibre('portafusible') as string;
    const riel = rielDe(busca(f), t().piezas) as Pieza;
    setPropPieza(f, 'tamano', '22x58');
    expect(dimsPieza(busca(f)).h).toBe(117);
    expect(rielDe(busca(f), t().piezas)?.id).toBe(riel.id);
  });
});

describe('avisos de montaje', () => {
  it('avisa de un equipo de riel sin riel', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('mcb', 100, 100));
    expect(claves(t)).toContain('sinriel');
  });

  it('avisa de dos equipos en el mismo lugar, pero no del riel bajo su equipo', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('mcb', 100, 375));
    expect(avisosMontaje(t)).toEqual([]);
    t.piezas.push(pieza('mcb', 110, 375));
    expect(avisosMontaje(t).map((a) => a.clave.split(':')[0])).toEqual(['solape']);
  });

  it('junta en un solo aviso lo que un equipo tiene debajo', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('canaleta', 50, 300, { largo: '400' }), pieza('vdf', 100, 280));
    const avisos = avisosMontaje(t);
    expect(avisos).toHaveLength(1);
    expect(avisos[0].texto).toContain('encima de una canaleta y de un riel DIN');
    // Un equipo de riel sí puede ir sobre su riel, pero no sobre una canaleta.
    const u = tableroSimple();
    u.piezas.push(pieza('canaleta', 50, 340, { largo: '400' }), pieza('mcb', 100, 375));
    expect(avisosMontaje(u).map((a) => a.texto)).toEqual([expect.stringContaining('encima de una canaleta.')]);
  });

  it('avisa de lo que queda fuera de su cara', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('vdf', 500, 100));
    expect(claves(t)).toContain('fuera');
  });

  it('avisa cuando el equipo no cabe en el fondo del gabinete', () => {
    const t = tableroNuevo(id, { ancho: 600, alto: 800, fondo: 150 });
    t.piezas = [pieza('vdf', 100, 100, { potencia: '45' })];
    const a = avisosMontaje(t).find((x) => x.clave.startsWith('fondo'));
    expect(a?.texto).toContain('236');
  });

  it('avisa cuando lo de la puerta choca con lo de la placa', () => {
    const t = tableroNuevo(id, { ancho: 600, alto: 800, fondo: 200 });
    t.piezas = [pieza('vdf', 100, 300, { potencia: '11' }), pieza('analizador', 140, 400)];
    expect(avisosMontaje(t).map((a) => a.clave.split(':')[0])).toContain('puerta');
    t.piezas[1].x = 450;
    expect(avisosMontaje(t).map((a) => a.clave.split(':')[0])).not.toContain('puerta');
  });

  it('avisa de una entrada de cables detrás de la placa', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('prensaestopa', 100, 5));
    expect(claves(t)).toContain('tras');
  });
});

describe('avisos del RIC N°02', () => {
  /** Tablero con n circuitos sobre rieles largos. */
  function conCircuitos(n: number): Tablero {
    const t = tableroNuevo(id, { ancho: 1200, alto: 2000, fondo: 400 });
    t.gabinete.datos = { ...t.gabinete.datos, nombre: 'TDA', marca: 'Propia', corriente: '63', montaje: 'Autosoportado' };
    t.piezas = [];
    for (let fila = 0; fila * 50 < n; fila++) {
      t.piezas.push(pieza('riel', 0, 1700 - fila * 200, { largo: '1100' }));
      for (let i = 0; i < 50 && fila * 50 + i < n; i++) t.piezas.push(pieza('mcb', i * 18, 1700 - fila * 200 + EJE_RIEL - 42.5));
    }
    return t;
  }
  const refs = (t: Tablero) => avisosNorma(t).map((a) => a.clave.split(':')[0]);

  it('un tablero vacío no molesta con avisos de norma', () => {
    expect(avisosNorma(tableroNuevo(id))).toEqual([]);
  });

  it('pide los datos de la placa de características (5.3.5)', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('mcb', 100, 375));
    const a = avisosNorma(t).find((x) => x.clave === 'placa');
    expect(a?.ref).toBe('RIC N°02, punto 5.3.5');
    expect(a?.texto).toContain('nombre del tablero');
    expect(a?.texto).toContain('corriente nominal');
    t.gabinete.datos = { ...t.gabinete.datos, nombre: 'TDF', marca: 'X', corriente: '40' };
    expect(refs(t)).not.toContain('placa');
  });

  it('con 8 circuitos o más pide canaletas y regletas (6.1.16.1 y 6.2.12)', () => {
    expect(refs(conCircuitos(7))).not.toContain('canaletas');
    const t = conCircuitos(8);
    expect(refs(t)).toEqual(expect.arrayContaining(['canaletas', 'regletas']));
    t.piezas.push(pieza('canaleta', 0, 1900, { largo: '1000' }), pieza('riel', 0, 300, { largo: '400' }), pieza('bornes', 0, 300 + EJE_RIEL - 23));
    expect(refs(t)).not.toContain('canaletas');
    expect(refs(t)).not.toContain('regletas');
  });

  it('pide dejar un 25 % de riel libre (6.1.16.3)', () => {
    const t = tableroSimple();
    for (let i = 0; i < 18; i++) t.piezas.push(pieza('mcb', 50 + i * 18, 375));
    // 324 mm ocupados de 400: quedan 76 y hacen falta 81.
    expect(avisosNorma(t).find((a) => a.clave === 'reserva')?.texto).toContain('76');
    t.piezas.pop();
    expect(refs(t)).not.toContain('reserva');
  });

  it('aplica las distancias de la tabla N°2.2 (6.1.20)', () => {
    expect(distanciasTabla22(220)).toEqual({ superficie: 35, aire: 20, tierra: 15 });
    expect(distanciasTabla22(110)).toEqual({ superficie: 20, aire: 15, tierra: 15 });
    expect(distanciasTabla22(690)).toEqual({ superficie: 50, aire: 30, tierra: 30 });
    expect(tensionDe({ ancho: 1, alto: 1, fondo: 1, datos: { tension: '380/220 V' } })).toBe(380);

    const t = tableroSimple();
    const barra = (fase: string, y: number) => pieza('barra', 50, y, { fase, barrera: 'Sí', seccion: '20x5' });
    // Barras de 20 mm de alto: el cobre queda separado 15 mm.
    t.piezas.push(barra('R', 200), barra('S', 165));
    const cerca = avisosNorma(t).find((a) => a.clave.startsWith('dist'));
    expect(cerca?.texto).toContain('15 mm');
    expect(cerca?.texto).toContain('20 mm al aire');
    t.piezas[2].y = 150;
    expect(avisosNorma(t).find((a) => a.clave.startsWith('dist'))?.texto).toContain('mismo soporte');
    t.piezas[2].y = 100;
    expect(refs(t)).not.toContain('dist');
    t.piezas.push(pieza('barra_tierra', 50, 90));
    expect(refs(t)).toContain('tierra');
  });

  it('revisa el grado IP según el lugar (6.1.21)', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('mcb', 100, 375));
    expect(refs(t)).not.toContain('ip');
    t.gabinete.datos.ubicacion = 'Intemperie';
    expect(avisosNorma(t).find((a) => a.clave === 'ip')?.texto).toContain('IP54');
    t.gabinete.datos.ip = 'IP65';
    expect(refs(t)).not.toContain('ip');
    t.gabinete.datos.ip = '';
    expect(refs(t)).toContain('ip');
  });

  it('revisa la altura de los dispositivos de comando (6.1.22)', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('mcb', 100, 375, { tag: 'Q1' }));
    expect(refs(t)).not.toContain('altura-baja');
    t.gabinete.datos.alturaBase = '0';
    expect(avisosNorma(t).find((a) => a.clave === 'altura-baja')?.texto).toContain('Q1');
    t.gabinete.datos.alturaBase = '1700';
    expect(refs(t)).toContain('altura-alta');
    t.gabinete.datos.montaje = 'Autosoportado';
    expect(refs(t)).not.toContain('altura-alta');
  });

  it('pide barrera y secuencia R-S-T en las barras (6.2.3 y 6.2.9)', () => {
    const t = tableroSimple();
    t.piezas.push(pieza('barra', 50, 300, { fase: 'R' }), pieza('barra', 50, 200, { fase: 'S' }), pieza('barra', 50, 100, { fase: 'T' }));
    expect(refs(t)).toContain('barrera');
    expect(refs(t)).not.toContain('secuencia');
    t.piezas[1].props.fase = 'T';
    t.piezas[3].props.fase = 'R';
    expect(refs(t)).toContain('secuencia');
    for (const p of t.piezas) if (p.item === 'barra') p.props.barrera = 'Sí';
    expect(refs(t)).not.toContain('barrera');
    // Barras verticales lado a lado: R a la izquierda.
    const v = tableroSimple();
    v.piezas.push(pieza('barra', 300, 0, { fase: 'R' }, 90), pieza('barra', 200, 0, { fase: 'S' }, 90));
    expect(refs(v)).toContain('secuencia');
  });

  it('desde 100 A pide instrumentos (6.2.13)', () => {
    const t = conCircuitos(4);
    expect(refs(t)).not.toContain('instrumentos');
    t.gabinete.datos.corriente = '160';
    expect(avisosNorma(t).find((a) => a.clave === 'instrumentos')?.texto).toContain('de tensión y de corriente');
    t.piezas.push(pieza('instrumento', 100, 100, { magnitud: 'V' }));
    expect(avisosNorma(t).find((a) => a.clave === 'instrumentos')?.texto).toContain('de corriente');
    t.piezas.push(pieza('analizador', 300, 100));
    expect(refs(t)).not.toContain('instrumentos');
  });

  it('pide luces piloto por fase y su protección de 10 A (6.2.14 y 6.2.15)', () => {
    const t = conCircuitos(4);
    expect(avisosNorma(t).find((a) => a.clave === 'pilotos')?.texto).toContain('0 de las 3');
    expect(refs(conCircuitos(3))).not.toContain('pilotos');
    for (const fase of ['R', 'S', 'T']) t.piezas.push(pieza('piloto', 100, 100, { fase }));
    expect(refs(t)).not.toContain('pilotos');
    expect(refs(t)).toContain('auxiliar');
    const aux = pieza('portafusible', 900, 1700 + EJE_RIEL - 40.5, { in: '16', tag: 'F1' });
    t.piezas.push(aux);
    expect(refs(t)).not.toContain('auxiliar');
    expect(avisosNorma(t).find((a) => a.clave === 'auxiliar-10a')?.texto).toContain('F1');
    aux.props.in = '6';
    expect(refs(t)).not.toContain('auxiliar-10a');
  });

  it('pide barra de tierra y protección general (6.1.15, 6.4.1 y 6.6.2)', () => {
    const t = conCircuitos(4);
    expect(refs(t)).toEqual(expect.arrayContaining(['tierra', 'general']));
    t.piezas.push(pieza('barra_tierra', 0, 100), pieza('mccb', 300, 100));
    expect(refs(t)).not.toContain('tierra');
    expect(refs(t)).not.toContain('general');
  });

  it('limita a 25 circuitos por protección general (6.6.1)', () => {
    const t = conCircuitos(26);
    t.piezas.push(pieza('mccb', 300, 100));
    const a = avisosNorma(t).find((x) => x.clave === 'circuitos');
    expect(a?.ref).toBe('RIC N°02, punto 6.6.1');
    expect(a?.texto).toContain('26 circuitos');
    t.piezas.push(pieza('mccb', 500, 100));
    expect(refs(t)).not.toContain('circuitos');
    expect(refs(conCircuitos(25))).not.toContain('circuitos');
  });

  it('calcula cuántos conductores caben en una canaleta al 50 %', () => {
    const c = capacidadCanaleta(pieza('canaleta', 0, 0, { seccion: '40x60' }));
    expect(c.util).toBe((38 * 58) / 2);
    expect(c.conductores[0]).toEqual({ seccion: '1,5', cantidad: 128 });
  });
});

describe('lista de materiales', () => {
  it('agrupa equipos iguales, suma metros y cuenta bornes', () => {
    const t = tableroNuevo(id);
    t.gabinete.datos.nombre = 'TDF 1';
    const riel = t.piezas.filter((p) => p.item === 'riel').sort((a, b) => b.y - a.y)[0];
    const y = riel.y + EJE_RIEL - 42.5;
    t.piezas.push(
      pieza('mcb', riel.x + 36, y, { tag: 'Q10' }),
      pieza('mcb', riel.x, y, { tag: 'Q2' }),
      pieza('mcb', riel.x + 18, y, { tag: 'Q3', in: '10' }),
      pieza('bornes', riel.x + 100, riel.y + EJE_RIEL - 23, { tag: 'X1', cantidad: '12' }),
    );
    const filas = listaMateriales(t);
    expect(filas[0]).toMatchObject({ cantidad: 1, designacion: 'TDF 1' });
    expect(filas[0].descripcion).toContain('600 x 800 x 250 mm');
    const rieles = filas.find((f) => f.descripcion.startsWith('Riel DIN'));
    expect(rieles).toMatchObject({ unidad: 'm', cantidad: 1.76 });
    const canaleta = filas.filter((f) => f.descripcion.startsWith('Canaleta'));
    expect(canaleta).toHaveLength(1);
    expect(canaleta[0].cantidad).toBeCloseTo(0.54 * 2 + 0.66 * 2 + 0.46 * 3, 2);
    const q16 = filas.find((f) => f.descripcion.includes('16 A, curva C'));
    expect(q16).toMatchObject({ cantidad: 2, designacion: 'Q2, Q10' });
    expect(filas.find((f) => f.descripcion.startsWith('Borne'))).toMatchObject({ cantidad: 12, designacion: 'X1' });
  });

  it('exporta la lista como CSV para planillas', () => {
    const t = tableroNuevo(id);
    t.piezas.push(pieza('equipo', 100, 100, { nombre: 'Router "4G"; exterior', tag: 'A1' }));
    const csv = materialesCSV(t);
    expect(csv.startsWith('\ufeffÍtem;Cantidad;Unidad;Descripción;Designación;Marca y modelo\r\n')).toBe(true);
    expect(csv).toContain('"Router ""4G""; exterior (100 x 100 x 80 mm)"');
    expect(csv).toContain(';1,76;m;Riel DIN');
    expect(csv.trimEnd().split('\r\n')).toHaveLength(listaMateriales(t).length + 1);
  });
});

describe('archivo de proyecto con tablero 3D', () => {
  it('guarda y vuelve a abrir el tablero', () => {
    const p = newProject('tablero3d');
    const t = p.sheets[0].tablero as Tablero;
    t.gabinete.datos.nombre = 'TDA Bombas';
    t.piezas.push(pieza('mcb', 100, 100, { tag: 'Q1', in: '25' }), pieza('piloto', 200, 500, { color: 'Verde' }));
    const leido = parseProject(serializeProject(p));
    expect(leido.formato).toBe(2);
    expect(leido.sheets[0].modo).toBe('tablero3d');
    expect(leido.sheets[0].tablero).toEqual(t);
  });

  it('un proyecto sin tablero sigue siendo formato 1', () => {
    const leido = parseProject(serializeProject(newProject('unifilar')));
    expect(leido.formato).toBe(1);
    expect(leido.sheets[0].tablero).toBeUndefined();
  });

  it('repara un tablero incompleto y rechaza formatos más nuevos', () => {
    const crudo = (obj: unknown) => zipSync({ 'proyecto.json': strToU8(JSON.stringify(obj)) });
    const base = { app: 'ElectroDesign', norma: 'SEC-RIC', info: {} };
    const roto = parseProject(
      crudo({
        ...base,
        formato: 2,
        sheets: [
          {
            id: 'h1',
            name: 'T',
            modo: 'tablero3d',
            tablero: {
              gabinete: { ancho: 'x', alto: 900, fondo: 1e9, datos: { nombre: 'A', raro: 5 } },
              piezas: [{ id: 'p1', item: 'mcb', x: '12', y: null, rot: 45, props: { tag: 'Q1', n: 3 } }, { item: 'sin-id' }, null],
            },
          },
          { id: 'h2', name: 'T2', modo: 'tablero3d' },
        ],
      }),
    );
    const t = roto.sheets[0].tablero as Tablero;
    expect(t.gabinete).toMatchObject({ ancho: 200, alto: 900, fondo: 1000 });
    expect(t.gabinete.datos).toMatchObject({ nombre: 'A', ip: 'IP41' });
    expect(t.gabinete.datos.raro).toBeUndefined();
    expect(t.piezas).toEqual([{ id: 'p1', item: 'mcb', x: 12, y: 0, rot: 0, props: { tag: 'Q1' } }]);
    expect(roto.sheets[1].tablero?.piezas.length).toBeGreaterThan(0);
    expect(() => parseProject(crudo({ ...base, formato: 3, sheets: [] }))).toThrow(ArchivoInvalido);
  });

  it('la estructura automática es estable para un mismo gabinete', () => {
    const g = { ancho: 600, alto: 800, fondo: 250, datos: {} };
    const sinId = (ps: Pieza[]) => ps.map(({ id: _id, ...resto }) => resto);
    expect(sinId(estructuraAutomatica(g, id))).toEqual(sinId(estructuraAutomatica(g, id)));
  });
});
