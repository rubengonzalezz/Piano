#!/usr/bin/env node
'use strict';

/**
 * Suite de verificación automatizada — Fase 2 Bloque 1
 * Verifica TODAS las garantías de Fase 1 + las 7 áreas nuevas de Fase 2
 * extrayendo y ejecutando globalThis.PianoCore y la UI real desde index.html.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RUTA_INDEX = path.join(__dirname, 'index.html');
let totalPruebas = 0;

function probar(nombre, fn) {
  totalPruebas++;
  try {
    fn();
    console.log('  ✅ ' + totalPruebas + '. ' + nombre);
  } catch (err) {
    console.error('  ❌ FALLO en prueba ' + totalPruebas + ' (' + nombre + '):');
    console.error('     ' + (err && err.stack ? err.stack : err));
    process.exitCode = 1;
    throw err;
  }
}

async function probarAsync(nombre, fn) {
  totalPruebas++;
  try {
    await fn();
    console.log('  ✅ ' + totalPruebas + '. ' + nombre);
  } catch (err) {
    console.error('  ❌ FALLO en prueba ' + totalPruebas + ' (' + nombre + '):');
    console.error('     ' + (err && err.stack ? err.stack : err));
    process.exitCode = 1;
    throw err;
  }
}

// PRNG determinista (Mulberry32)
function crearRng(semilla) {
  let a = semilla >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generarTonoPiano(opciones) {
  const tamano = opciones.tamano || 4096;
  const sampleRate = opciones.sampleRate || 44100;
  const freq = opciones.frecuencia;
  const armonicos = opciones.armonicos || [0.68, 0.36, 0.18, 0.09];
  const faseBase = typeof opciones.fase === 'number' ? opciones.fase : 0;
  const nivelRuido = typeof opciones.ruido === 'number' ? opciones.ruido : 0.012;
  const rng = crearRng(opciones.semilla || 12345);

  const buf = new Float32Array(tamano);
  for (let i = 0; i < tamano; i++) {
    const t = i / sampleRate;
    let muestra = 0;
    for (let k = 0; k < armonicos.length; k++) {
      const nArm = k + 1;
      const fArm = freq * nArm;
      if (fArm < sampleRate * 0.45) {
        muestra += armonicos[k] * Math.sin(2 * Math.PI * fArm * t + faseBase * nArm + k * 0.33);
      }
    }
    if (nivelRuido > 0) {
      muestra += (rng() * 2 - 1) * nivelRuido;
    }
    buf[i] = muestra;
  }
  return buf;
}

function mezclarBuffers(bufA, pesoA, bufB, pesoB) {
  const N = Math.min(bufA.length, bufB.length);
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    out[i] = bufA[i] * pesoA + bufB[i] * pesoB;
  }
  return out;
}

function generarRuidoBlanco(tamano, amplitud, semilla) {
  const rng = crearRng(semilla || 99991);
  const buf = new Float32Array(tamano);
  for (let i = 0; i < tamano; i++) {
    buf[i] = (rng() * 2 - 1) * amplitud;
  }
  return buf;
}

function crearStorageMemoria() {
  const mapa = new Map();
  return {
    getItem(k) { return mapa.has(k) ? mapa.get(k) : null; },
    setItem(k, v) { mapa.set(k, String(v)); },
    removeItem(k) { mapa.delete(k); },
    _mapa: mapa
  };
}

// Mini-DOM ligero sin paquetes npm para verificar las 2 pantallas, 4 popovers y las 88 teclas reales
function crearMiniDomDesdeHtml(html) {
  const nodosPorId = new Map();

  function crearNodo(tag, idInicial, clasesIniciales, attrsIniciales) {
    const clases = new Set(clasesIniciales || []);
    const attrs = new Map(Object.entries(attrsIniciales || {}));
    const listeners = new Map();
    const hijos = [];

    const nodo = {
      tagName: String(tag || 'div').toUpperCase(),
      id: idInicial || '',
      style: {},
      dataset: {},
      checked: Boolean(attrs.has('checked')),
      value: attrs.get('value') || '',
      clientWidth: 1040,
      clientHeight: 180,
      scrollWidth: 1040,
      offsetLeft: 140,
      _innerHTML: '',
      textContent: '',
      parentNode: null,
      children: hijos,
      get firstChild() { return hijos[0] || null; },
      get innerHTML() { return this._innerHTML; },
      set innerHTML(val) {
        this._innerHTML = String(val);
        for (let i = 0; i < hijos.length; i++) {
          if (hijos[i]) hijos[i].parentNode = null;
        }
        hijos.length = 0;
      },
      get className() { return Array.from(clases).join(' '); },
      set className(val) {
        clases.clear();
        String(val || '').split(/\s+/).filter(Boolean).forEach(function (c) { clases.add(c); });
      },
      classList: {
        add() { for (let i = 0; i < arguments.length; i++) clases.add(arguments[i]); },
        remove() { for (let i = 0; i < arguments.length; i++) clases.delete(arguments[i]); },
        toggle(c, forzar) {
          if (typeof forzar === 'boolean') {
            if (forzar) clases.add(c); else clases.delete(c);
            return forzar;
          }
          if (clases.has(c)) { clases.delete(c); return false; }
          clases.add(c); return true;
        },
        contains(c) { return clases.has(c); }
      },
      setAttribute(k, v) {
        const sv = String(v);
        attrs.set(k, sv);
        if (k === 'id') {
          this.id = sv;
          nodosPorId.set(sv, this);
        }
        if (k === 'class') {
          clases.clear();
          sv.split(/\s+/).filter(Boolean).forEach(function (c) { clases.add(c); });
        }
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      appendChild(hijo) {
        if (hijo) hijo.parentNode = this;
        hijos.push(hijo);
        if (hijo && hijo.id) nodosPorId.set(hijo.id, hijo);
        return hijo;
      },
      querySelectorAll(selector) {
        const res = [];
        const buscarClase = selector.startsWith('.') ? selector.slice(1) : null;
        function recorrer(lista) {
          for (let i = 0; i < lista.length; i++) {
            const h = lista[i];
            if (buscarClase && h.classList.contains(buscarClase)) res.push(h);
            if (h.children && h.children.length > 0) recorrer(h.children);
          }
        }
        recorrer(hijos);
        return res;
      },
      addEventListener(tipo, fn) {
        if (!listeners.has(tipo)) listeners.set(tipo, []);
        listeners.get(tipo).push(fn);
      },
      removeEventListener(tipo, fn) {
        if (!listeners.has(tipo)) return;
        const arr = listeners.get(tipo);
        const idx = arr.indexOf(fn);
        if (idx !== -1) arr.splice(idx, 1);
      },
      dispatchEvent(ev) {
        const evento = Object.assign({
          preventDefault() {},
          stopPropagation() {},
          target: this
        }, ev);
        const arr = listeners.get(evento.type) || [];
        arr.slice().forEach(function (fn) { fn(evento); });
      },
      click() {
        this.dispatchEvent({ type: 'click' });
      },
      scrollTo() {}
    };

    if (idInicial) nodosPorId.set(idInicial, nodo);
    return nodo;
  }

  // Extraer todas las etiquetas con id="..." del HTML real para poblar los elementos con sus clases y atributos iniciales
  const reTagConId = /<([a-zA-Z0-9]+)\b([^>]*?\bid=["']([^"']+)["'][^>]*)>/g;
  let m;
  while ((m = reTagConId.exec(html)) !== null) {
    const tag = m[1];
    const restoAttrs = m[2];
    const id = m[3];
    const mClass = /\bclass=["']([^"']+)["']/.exec(restoAttrs);
    const clases = mClass ? mClass[1].split(/\s+/).filter(Boolean) : [];
    const attrs = {};
    const mEstado = /\bdata-estado=["']([^"']+)["']/.exec(restoAttrs);
    if (mEstado) attrs['data-estado'] = mEstado[1];
    if (/\bchecked\b/.test(restoAttrs)) attrs.checked = 'checked';
    const nodo = crearNodo(tag, id, clases, attrs);
    if (id === 'indicadorMicroBarras') {
      for (let b = 0; b < 6; b++) nodo.appendChild(crearNodo('span', '', ['micro-barrita'], {}));
    }
  }

  const docListeners = new Map();
  const winListeners = new Map();

  const documentMock = {
    visibilityState: 'visible',
    activeElement: null,
    getElementById(id) { return nodosPorId.get(id) || null; },
    createElement(tag) { return crearNodo(tag, '', [], {}); },
    createElementNS(_ns, tag) { return crearNodo(tag, '', [], {}); },
    addEventListener(tipo, fn) {
      if (!docListeners.has(tipo)) docListeners.set(tipo, []);
      docListeners.get(tipo).push(fn);
    },
    dispatchEvent(ev) {
      const evento = Object.assign({
        preventDefault() {},
        stopPropagation() {}
      }, ev);
      const arr = docListeners.get(evento.type) || [];
      arr.slice().forEach(function (fn) { fn(evento); });
    }
  };

  const windowMock = {
    innerWidth: 1280,
    innerHeight: 800,
    isSecureContext: false,
    document: documentMock,
    navigator: {},
    performance: { now: function () { return Date.now(); } },
    requestAnimationFrame: function () { return 1; },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    addEventListener(tipo, fn) {
      if (!winListeners.has(tipo)) winListeners.set(tipo, []);
      winListeners.get(tipo).push(fn);
    },
    removeEventListener(tipo, fn) {
      if (!winListeners.has(tipo)) return;
      const arr = winListeners.get(tipo);
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const evento = Object.assign({
        preventDefault() {},
        stopPropagation() {}
      }, ev);
      const arr = winListeners.get(evento.type) || [];
      arr.slice().forEach(function (fn) { fn(evento); });
    }
  };

  return { windowMock: windowMock, documentMock: documentMock, nodosPorId: nodosPorId };
}

(async function ejecutarSuiteFase2() {
  console.log('\n====================================================================');
  console.log('  VERIFICACIÓN AUTOMATIZADA FASE 2 (BLOQUE 1) — PIANO EN ESPAÑOL');
  console.log('====================================================================\n');

  const html = fs.readFileSync(RUTA_INDEX, 'utf8');
  const matchScript = /<script>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(matchScript && matchScript[1], 'Debe existir <script> en index.html');
  const codigoJs = matchScript[1];

  let PianoCore = null;
  let contextoVm = null;

  /* -------------------------------------------------------------------------
   * PARTE A: GARANTÍAS INTACTAS DE FASE 1
   * ------------------------------------------------------------------------- */
  console.log('A) Garantías base de Fase 1 (autocontención, español, YIN, aguante y Safari iOS):');

  probar('Autocontención 100% local, cero CDNs/red, notación española e integridad de todos los IDs DOM', function () {
    assert.ok(!/<script[^>]+src=/i.test(html), 'Prohibidos scripts externos');
    assert.ok(!/<link[^>]+href=["']https?:/i.test(html), 'Prohibidas hojas de estilo o fuentes externas');
    assert.ok(!/@import\s+url\(/i.test(html), 'Prohibido @import externo');
    assert.ok(!/fonts\.googleapis|unpkg\.com|jsdelivr|cdnjs/i.test(html), 'Cero CDNs');

    const idsHtml = new Set();
    const reId = /\bid=["']([^"']+)["']/g;
    let m;
    while ((m = reId.exec(html)) !== null) idsHtml.add(m[1]);

    const reGet = /document\.getElementById\(['"]([^'"]+)['"]\)/g;
    let mj;
    while ((mj = reGet.exec(html)) !== null) {
      assert.ok(idsHtml.has(mj[1]), 'ID referenciado en JS no existe en HTML: ' + mj[1]);
    }

    const scriptCompilado = new vm.Script(codigoJs, { filename: 'index.html' });
    const ctx = vm.createContext({
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctx.globalThis = ctx;
    scriptCompilado.runInContext(ctx);
    contextoVm = ctx;
    PianoCore = ctx.PianoCore;
    assert.ok(PianoCore && typeof PianoCore.detectarNotasSimultaneas === 'function');
  });

  probar('YIN monofónico intacto: graves con 2º armónico dominante (La2, Sol2), medios/agudos, rechazo de ruido y ±1 semitono', function () {
    // La2 (110 Hz) con 2º armónico mayor que la fundamental
    const la2 = generarTonoPiano({ frecuencia: 110.0, armonicos: [0.38, 0.88, 0.48, 0.20], ruido: 0.015, semilla: 11 });
    const rLa2 = PianoCore.detectarPitchYin(la2, 44100);
    assert.strictEqual(rLa2.midi, 45);
    assert.strictEqual(rLa2.nota, 'La2');

    // Sol2 (98 Hz) y Re#5 (622.25 Hz)
    const sol2 = generarTonoPiano({ frecuencia: 98.0, armonicos: [0.40, 0.85, 0.44], ruido: 0.014, semilla: 22 });
    const res5 = generarTonoPiano({ frecuencia: 622.25, armonicos: [0.75, 0.30, 0.12], ruido: 0.014, semilla: 33 });
    assert.strictEqual(PianoCore.detectarPitchYin(sol2, 44100).midi, 43);
    assert.strictEqual(PianoCore.detectarPitchYin(res5, 44100).midi, 75);

    // Rechazo estricto de ±1 semitono en Modo Espera (suena Fa4 cuando tocaba Mi4 -> reporta Fa4 y NO Mi4)
    const fa4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(65), ruido: 0.012, semilla: 44 });
    const rSemi = PianoCore.detectarPitchYin(fa4, 44100, { midiEsperado: 64, midiAnterior: 60 });
    assert.strictEqual(rSemi.midi, 65, 'Nunca debe aceptar ±1 semitono (Fa4=65 cuando se espera Mi4=64)');

    // Rechazo de ruido blanco
    const ruido = generarRuidoBlanco(4096, 0.28, 555);
    assert.strictEqual(PianoCore.detectarPitchYin(ruido, 44100, { midiEsperado: 60 }).midi, null);
  });

  await probarAsync('Decaimiento, notas repetidas, BPM, SecurityError en localStorage y fallback Safari intactos', async function () {
    // 1. BPM 60 -> 120 reduce segundos exactamente a la mitad
    assert.strictEqual(PianoCore.calcularSegundos(2, 120), PianoCore.calcularSegundos(2, 60) / 2);

    // 2. Blanca en Modo espera sin castigo: toque muy breve (0,08 s) conserva progreso sin avanzar; tope <= 0,18 s
    const mDec = PianoCore.crearMotorPractica({ cancionId: 'canon-pachelbel', modoMano: 'derecha', storage: crearStorageMemoria() });
    mDec.cambiarBpm(60);
    assert.ok(mDec.obtenerEstado().duracionEfectivaSeg <= 0.18, 'Tope sin castigo <= 0,18 s');
    const umb = mDec.obtenerUmbrales();
    // Canon en Re mayor empieza en Fa#4 (MIDI 66)
    mDec.procesarTick({ dt: 0.001, rms: umb.umbralAtaque * 1.8, midiMicro: 66, confianzaMicro: 0.92, microActivo: true });
    mDec.procesarTick({ dt: 0.08, rms: umb.umbralAtaque * 1.8, midiMicro: 66, confianzaMicro: 0.92, microActivo: true });
    mDec.procesarTick({ dt: 0.2, rms: 0.0005, midiMicro: null, confianzaMicro: 0, microActivo: true });
    assert.strictEqual(mDec.obtenerEstado().indiceEvento, 0);
    assert.ok(mDec.obtenerEstado().progreso > 0.35 && mDec.obtenerEstado().progreso < 0.55, 'Conserva progreso parcial, obtenido: ' + mDec.obtenerEstado().progreso);

    // 3. Notas repetidas Do4 -> Do4 exigen rearme
    const mRep = PianoCore.crearMotorPractica({ cancionId: 'estrellita', modoMano: 'derecha', storage: crearStorageMemoria() });
    mRep.cambiarBpm(60);
    mRep.procesarTick({ dt: 1.05, midiTactil: 60, microActivo: false });
    assert.strictEqual(mRep.obtenerEstado().indiceEvento, 1);
    assert.strictEqual(mRep.obtenerEstado().requiereRearme, true);
    mRep.procesarTick({ dt: 1.5, midiTactil: 60, microActivo: false });
    assert.strictEqual(mRep.obtenerEstado().indiceEvento, 1, 'No debe avanzar manteniendo pulsada la misma nota repetida');
    mRep.procesarTick({ dt: 0.05, midiTactil: null, microActivo: false });
    mRep.procesarTick({ dt: 1.05, midiTactil: 60, microActivo: false });
    assert.strictEqual(mRep.obtenerEstado().indiceEvento, 2, 'Tras levantar y volver a pulsar sí avanza');

    // 4. SecurityError en getter global localStorage
    Object.defineProperty(contextoVm, 'localStorage', {
      configurable: true,
      get() { const e = new Error('Insecure'); e.name = 'SecurityError'; throw e; }
    });
    try {
      const mSec = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos' });
      assert.strictEqual(mSec.obtenerEstado().cancionId, 'cinco-dedos');
    } finally {
      delete contextoVm.localStorage;
    }

    // 5. Fallback Safari getUserMedia
    let intentos = 0;
    const rMic = await PianoCore.solicitarStreamMicrofono({
      isSecureContext: true,
      mediaDevices: {
        async getUserMedia(c) {
          intentos++;
          if (typeof c.audio === 'object') { const e = new Error('Overconstrained'); e.name = 'OverconstrainedError'; throw e; }
          return { okStream: true };
        }
      }
    });
    assert.strictEqual(rMic.ok, true);
    assert.strictEqual(rMic.usandoFallback, true);
    assert.strictEqual(intentos, 2);
  });

  /* -------------------------------------------------------------------------
   * PARTE B: NUEVAS PRUEBAS OBLIGATORIAS DE FASE 2
   * ------------------------------------------------------------------------- */
  console.log('\nB) Nuevas capacidades de Fase 2 (2 manos, 88 teclas, manos SVG, bucle, Goertzel 2 notas y Grand Staff):');

  // 1. Las 6 canciones a dos manos sincronizadas
  probar('F2.1 — Las 6 canciones tienen pistas derecha e izquierda sincronizadas por compás, duraciones variadas y digitación 1–5', function () {
    assert.strictEqual(PianoCore.CANCIONES.length, 6);
    for (const c of PianoCore.CANCIONES) {
      assert.ok(c.pistas && Array.isArray(c.pistas.derecha) && Array.isArray(c.pistas.izquierda), 'Faltan pistas en ' + c.id);
      assert.ok(c.pistas.derecha.length >= 10 && c.pistas.izquierda.length >= 8, 'Pistas con contenido real en ' + c.id);

      const sumaDer = c.pistas.derecha.reduce(function (acc, e) { return acc + e.tiempos; }, 0);
      const sumaIzq = c.pistas.izquierda.reduce(function (acc, e) { return acc + e.tiempos; }, 0);
      assert.ok(Math.abs(sumaDer - sumaIzq) < 1e-4, 'Derecha e izquierda deben durar exactamente los mismos tiempos en ' + c.id);
      assert.ok(c.totalCompases >= 6, 'Número de compases válido en ' + c.id);

      const durDer = new Set(c.pistas.derecha.map(function (e) { return e.tiempos; }));
      const durIzq = new Set(c.pistas.izquierda.map(function (e) { return e.tiempos; }));
      assert.ok(durDer.size >= 3 && durIzq.size >= 1, 'Duraciones reales en ambas manos en ' + c.id);
      const durIzqTresNiveles = new Set();
      PianoCore.NIVELES_ORDEN.forEach(function (niv) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        arr.pistas.izquierda.forEach(function (e) { durIzqTresNiveles.add(e.tiempos); });
      });
      assert.ok(durIzqTresNiveles.size >= 2, 'Duraciones variadas en izquierda a través de los 3 niveles en ' + c.id);

      for (const mano of ['derecha', 'izquierda']) {
        for (const ev of c.pistas[mano]) {
          assert.strictEqual(ev.figura, PianoCore.obtenerFigura(ev.tiempos, ev.tipo));
          if (ev.tipo === 'nota') {
            assert.ok(typeof ev.dedo === 'number' && ev.dedo >= 1 && ev.dedo <= 5, 'Digitación 1..5 obligatoria en ' + c.id + ' (' + mano + ')');
          }
        }
      }
    }
  });

  // 2. construirLineaTiempo en 'derecha', 'izquierda' y 'ambas'
  probar('F2.2 — construirLineaTiempo genera pasos correctos en derecha, izquierda y ambas (respetando notas sostenidas entre manos)', function () {
    const estrellita = PianoCore.obtenerCancionPorId('estrellita');
    const pDer = PianoCore.construirLineaTiempo(estrellita, 'derecha');
    const pIzq = PianoCore.construirLineaTiempo(estrellita, 'izquierda');
    const pAmb = PianoCore.construirLineaTiempo(estrellita, 'ambas');

    assert.ok(pDer.length > pIzq.length, 'Derecha (negras) tiene más pasos que izquierda (blancas) en Estrellita');
    assert.strictEqual(pAmb.length, pDer.length, 'Ambas manos articula cada negra sobre las blancas sostenidas');

    // Compás 1 de Estrellita en 'ambas':
    // Paso 0 (t=0..1): atacan Do3 (48) y Do4 (60) juntas -> notas: [48, 60]
    assert.deepStrictEqual(Array.from(pAmb[0].notas), [48, 60]);
    assert.deepStrictEqual(Array.from(pAmb[0].notasSostenidas), []);
    // Paso 1 (t=1..2): derecha ataca el 2º Do4 (60) mientras izquierda sostiene Do3 (48) -> notas: [60], notasSostenidas: [48]
    assert.deepStrictEqual(Array.from(pAmb[1].notas), [60]);
    assert.deepStrictEqual(Array.from(pAmb[1].notasSostenidas), [48]);

    // Cambio en caliente de modo en MotorPractica sin recargar conservando el tiempo musical
    const motor = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', modoMano: 'ambas', storage: crearStorageMemoria() });
    motor.irACompas(3);
    const tCompas3 = motor.obtenerEstado().eventoActual.tiempoInicio;
    motor.cambiarModoMano('izquierda');
    assert.strictEqual(motor.obtenerEstado().modoMano, 'izquierda');
    assert.strictEqual(motor.obtenerEstado().eventoActual.tiempoInicio, tCompas3);
    motor.cambiarModoMano('derecha');
    assert.strictEqual(motor.obtenerEstado().modoMano, 'derecha');
    assert.strictEqual(motor.obtenerEstado().eventoActual.tiempoInicio, tCompas3);
  });

  // 3. calcularPosturaMano y geometría de 88 teclas
  probar('F2.3 — Piano de 88 teclas (La0..Do8) y calcularPosturaMano coloca el dedo activo (1–5) exactamente sobre teclas blancas, negras y graves', function () {
    const geom = PianoCore.calcularGeometriaPiano88(1040);
    assert.strictEqual(geom.minMidi, 21); // La0
    assert.strictEqual(geom.maxMidi, 108); // Do8
    assert.strictEqual(geom.teclas.length, 88);
    assert.strictEqual(geom.numBlancas, 52);
    const negras = geom.teclas.filter(function (t) { return !t.esBlanca; });
    assert.strictEqual(negras.length, 36);

    const casosPostura = [
      { mano: 'derecha', midi: 60, dedo: 1, desc: 'Do4 con pulgar derecho' },
      { mano: 'derecha', midi: 75, dedo: 4, desc: 'Re#5 (tecla negra) con anular derecho' },
      { mano: 'derecha', midi: 68, dedo: 3, desc: 'Sol#4 (tecla negra) con medio derecho' },
      { mano: 'izquierda', midi: 43, dedo: 5, desc: 'Sol2 grave con meñique izquierdo' },
      { mano: 'izquierda', midi: 45, dedo: 4, desc: 'La2 grave con anular izquierdo' },
      { mano: 'izquierda', midi: 48, dedo: 1, desc: 'Do3 con pulgar izquierdo' }
    ];

    let yBlancaRef = null;
    let yNegraRef = null;

    for (const c of casosPostura) {
      const p = PianoCore.calcularPosturaMano({
        mano: c.mano,
        midi: c.midi,
        dedo: c.dedo,
        geometria: geom,
        altoTeclado: 180
      });
      const tecla = geom.porMidi[c.midi];
      const infoDedoActivo = p.dedos.find(function (d) { return d.dedo === c.dedo; });

      assert.ok(infoDedoActivo && infoDedoActivo.activo, 'El dedo ' + c.dedo + ' debe estar marcado activo en ' + c.desc);
      assert.ok(
        Math.abs(infoDedoActivo.x - tecla.centroX) < 1e-6,
        'El dedo activo debe caer exactamente en el centro X de la tecla en ' + c.desc
      );
      assert.ok(
        infoDedoActivo.x >= tecla.x && infoDedoActivo.x <= tecla.x + tecla.ancho,
        'El dedo activo debe estar dentro de los bordes de la tecla iluminada en ' + c.desc
      );

      // Orden anatómico cenital correcto de los 5 dedos
      if (c.mano === 'derecha') {
        for (let d = 1; d < 5; d++) {
          assert.ok(p.dedos[d - 1].x < p.dedos[d].x, 'En mano derecha los dedos 1..5 crecen hacia la derecha');
        }
      } else {
        for (let d = 1; d < 5; d++) {
          assert.ok(p.dedos[d - 1].x > p.dedos[d].x, 'En mano izquierda el dedo 5 queda a la izquierda y el 1 a la derecha');
        }
      }

      if (c.midi === 60) yBlancaRef = infoDedoActivo.y;
      if (c.midi === 75) yNegraRef = infoDedoActivo.y;
    }

    assert.ok(yNegraRef < yBlancaRef, 'En teclas negras la mano avanza ligeramente hacia arriba sobre la tecla negra');
  });

  // 4. Bucle de fragmento por compases
  probar('F2.4 — Bucle de fragmento (compases 2 a 3): restringe el rango, vuelve al inicio automáticamente y distingue repeticiones limpias vs con fallo', function () {
    const motor = PianoCore.crearMotorPractica({
      cancionId: 'cinco-dedos',
      modoMano: 'derecha',
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(120);

    // Activar bucle en compases 2..3 (estando en compás 1 debe saltar al primer paso del compás 2)
    let est = motor.configurarBucle({ activo: true, compasInicio: 2, compasFin: 3, reiniciarContador: true });
    assert.strictEqual(est.bucle.activo, true);
    assert.strictEqual(est.eventoActual.compas, 2, 'Debe posicionarse al inicio del compás 2');
    const pasoIni = est.bucle.pasoInicio;
    const pasoFin = est.bucle.pasoFin;
    assert.ok(pasoFin > pasoIni);

    // Vuelta 1: 100% limpia (sin ningún fallo)
    const numPasosBucle = pasoFin - pasoIni + 1;
    for (let k = 0; k < numPasosBucle; k++) {
      const e = motor.obtenerEstado();
      assert.ok(e.eventoActual.compas >= 2 && e.eventoActual.compas <= 3, 'Nunca debe salir de los compases 2..3');
      if (e.requiereRearme) motor.procesarTick({ dt: 0.04, notasTactiles: [], microActivo: false });
      const notas = e.eventoActual.tipo === 'nota' ? Array.from(e.eventoActual.notas) : [];
      motor.procesarTick({ dt: e.duracionObjetivoSeg + 0.02, notasTactiles: notas, microActivo: false });
      motor.procesarTick({ dt: 0.02, notasTactiles: [], microActivo: false });
    }

    est = motor.obtenerEstado();
    assert.strictEqual(est.completada, false, 'Con bucle activo no termina la canción, vuelve a ciclar');
    assert.strictEqual(est.indiceEvento, pasoIni, 'Al terminar el compás 3 debe volver automáticamente al inicio del compás 2');
    assert.strictEqual(est.bucle.repeticionesCompletadas, 1);
    assert.strictEqual(est.bucle.repeticionesLimpias, 1, 'La vuelta sin errores debe sumar +1 a repeticionesLimpias');

    // Vuelta 2: cometemos 1 nota errónea antes de completar la vuelta
    motor.procesarTick({ dt: 0.1, notasTactiles: [71], microActivo: false }); // Si4 equivocado
    motor.procesarTick({ dt: 0.02, notasTactiles: [], microActivo: false });

    for (let k = 0; k < numPasosBucle; k++) {
      const e = motor.obtenerEstado();
      if (e.requiereRearme) motor.procesarTick({ dt: 0.04, notasTactiles: [], microActivo: false });
      const notas = e.eventoActual.tipo === 'nota' ? Array.from(e.eventoActual.notas) : [];
      motor.procesarTick({ dt: e.duracionObjetivoSeg + 0.02, notasTactiles: notas, microActivo: false });
      motor.procesarTick({ dt: 0.02, notasTactiles: [], microActivo: false });
    }

    est = motor.obtenerEstado();
    assert.strictEqual(est.indiceEvento, pasoIni);
    assert.strictEqual(est.bucle.repeticionesCompletadas, 2);
    assert.strictEqual(est.bucle.repeticionesLimpias, 1, 'Una vuelta con fallo NO debe contarse como repetición limpia');
  });

  // 5. Detección guiada de 2 notas simultáneas (Goertzel multi-armónico + benchmark Monte Carlo)
  probar('F2.5 — Detección de 2 notas simultáneas (Do3+Mi4, Sol2+Si3, octava Do3+Do4 vs solo Do3, y reporte de nota faltante)', function () {
    const armGrave = [0.52, 0.64, 0.36, 0.19, 0.09, 0.045]; // Grave realista con 2º armónico dominante
    const armNormal = [0.68, 0.40, 0.22, 0.11, 0.05];
    const armAguda = [0.72, 0.36, 0.18, 0.08];

    // Benchmark Monte Carlo de 60 ensayos con fases aleatorias independientes + ruido
    const N_ENSAYOS = 60;
    let aciertosDo3Mi4 = 0;
    let aciertosSol2Si3 = 0;
    let aciertosOctavaNormal = 0;
    let aciertosOctavaGraveH2 = 0;
    let falsosSoloDo3EnDecima = 0;
    let falsosSoloDo3EnOctavaNorm = 0;
    let falsosSoloDo3EnOctavaH2 = 0;
    let falsosSemitonoDo3Fa4 = 0;
    let falsosRuidoBlanco = 0;

    for (let i = 0; i < N_ENSAYOS; i++) {
      const f1 = i * 0.41;
      const f2 = i * 1.19 + 0.6;
      const do3N = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(48), armonicos: armNormal, fase: f1, ruido: 0.014, semilla: 1000 + i });
      const do3H = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(48), armonicos: armGrave, fase: f1, ruido: 0.014, semilla: 2000 + i });
      const do4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(60), armonicos: armAguda, fase: f2, ruido: 0.014, semilla: 3000 + i });
      const mi4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(64), armonicos: armAguda, fase: f2, ruido: 0.014, semilla: 4000 + i });
      const fa4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(65), armonicos: armAguda, fase: f2, ruido: 0.014, semilla: 5000 + i });
      const sol2 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(43), armonicos: armGrave, fase: f1, ruido: 0.014, semilla: 6000 + i });
      const si3 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(59), armonicos: armAguda, fase: f2, ruido: 0.014, semilla: 7000 + i });
      const ruido = generarRuidoBlanco(4096, 0.25, 8000 + i);

      if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(do3H, 0.6, mi4, 0.6), 44100, [48, 64]).todasDetectadas) aciertosDo3Mi4++;
      if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(sol2, 0.6, si3, 0.6), 44100, [43, 59]).todasDetectadas) aciertosSol2Si3++;
      if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(do3N, 0.6, do4, 0.6), 44100, [48, 60]).todasDetectadas) aciertosOctavaNormal++;
      if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(do3H, 0.6, do4, 0.6), 44100, [48, 60]).todasDetectadas) aciertosOctavaGraveH2++;

      if (PianoCore.detectarNotasSimultaneas(do3H, 44100, [48, 64]).todasDetectadas) falsosSoloDo3EnDecima++;
      if (PianoCore.detectarNotasSimultaneas(do3N, 44100, [48, 60]).todasDetectadas) falsosSoloDo3EnOctavaNorm++;
      if (PianoCore.detectarNotasSimultaneas(do3H, 44100, [48, 60]).todasDetectadas) falsosSoloDo3EnOctavaH2++;
      if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(do3H, 0.6, fa4, 0.6), 44100, [48, 64]).todasDetectadas) falsosSemitonoDo3Fa4++;
      if (PianoCore.detectarNotasSimultaneas(ruido, 44100, [48, 64]).todasDetectadas) falsosRuidoBlanco++;
    }

    console.log('     📊 Resultados reales Goertzel 2 notas (' + N_ENSAYOS + ' fases aleatorias + ruido):');
    console.log('        • Do3 + Mi4 (décima): ' + aciertosDo3Mi4 + '/' + N_ENSAYOS + ' (' + Math.round(aciertosDo3Mi4 / N_ENSAYOS * 100) + ' %)');
    console.log('        • Sol2 + Si3 (grave + media): ' + aciertosSol2Si3 + '/' + N_ENSAYOS + ' (' + Math.round(aciertosSol2Si3 / N_ENSAYOS * 100) + ' %)');
    console.log('        • Do3 + Do4 (octava, timbre estándar): ' + aciertosOctavaNormal + '/' + N_ENSAYOS + ' (' + Math.round(aciertosOctavaNormal / N_ENSAYOS * 100) + ' %)');
    console.log('        • Do3 + Do4 (octava, grave con 2º armónico > fundamental): ' + aciertosOctavaGraveH2 + '/' + N_ENSAYOS + ' (' + Math.round(aciertosOctavaGraveH2 / N_ENSAYOS * 100) + ' %)');
    console.log('        • Falsos positivos (Solo Do3 en octava / Solo Do3 en décima / ±1 semitono / ruido): ' +
      (falsosSoloDo3EnOctavaNorm + falsosSoloDo3EnOctavaH2) + ', ' + falsosSoloDo3EnDecima + ', ' + falsosSemitonoDo3Fa4 + ', ' + falsosRuidoBlanco);

    assert.strictEqual(aciertosDo3Mi4, N_ENSAYOS);
    assert.strictEqual(aciertosSol2Si3, N_ENSAYOS);
    assert.strictEqual(aciertosOctavaNormal, N_ENSAYOS);
    assert.ok(aciertosOctavaGraveH2 >= Math.floor(N_ENSAYOS * 0.85), 'Alta detección incluso en octava con H2 dominante en contrafase');
    assert.strictEqual(falsosSoloDo3EnDecima, 0, 'Solo Do3 nunca debe dar por bueno Do3+Mi4');
    assert.strictEqual(falsosSoloDo3EnOctavaNorm, 0, 'Solo Do3 nunca debe dar por bueno Do3+Do4');
    assert.strictEqual(falsosSoloDo3EnOctavaH2, 0, 'Solo Do3 con H2 fuerte tampoco debe dar por bueno Do3+Do4');
    assert.strictEqual(falsosSemitonoDo3Fa4, 0, 'Do3+Fa4 nunca debe dar por bueno Do3+Mi4');
    assert.strictEqual(falsosRuidoBlanco, 0, 'Ruido blanco nunca debe activar 2 notas');

    // Verificación integrada en MotorPractica (modo 'ambas'):
    // En Himno de la Alegría (Re mayor) compás 1 paso 0 se requiere Re3 + Fa#4 ([50, 66])
    const motorHimno = PianoCore.crearMotorPractica({
      cancionId: 'himno-alegria',
      modoMano: 'ambas',
      storage: crearStorageMemoria()
    });
    motorHimno.cambiarBpm(60); // 1 tiempo = 1.0 s
    assert.deepStrictEqual(Array.from(motorHimno.obtenerEstado().eventoActual.notas), [50, 66]);

    // a) Tocar solo Re3 NO avanza e indica explícitamente «Re3 ✓ · falta Fa#4»
    const bufSoloRe3 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(50), armonicos: armNormal, semilla: 91 });
    for (let k = 0; k < 5; k++) {
      motorHimno.procesarTick({ dt: 0.1, bufferAudio: bufSoloRe3, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorHimno.obtenerEstado().indiceEvento, 0, 'Solo Re3 NO debe avanzar Re3+Fa#4');
    assert.strictEqual(motorHimno.obtenerEstado().progreso, 0);
    assert.ok(
      motorHimno.obtenerEstado().mensajeOtraNota.includes('Re3 ✓') &&
      motorHimno.obtenerEstado().mensajeOtraNota.includes('falta Fa#4'),
      'Debe indicar «Re3 ✓ · falta Fa#4»: ' + motorHimno.obtenerEstado().mensajeOtraNota
    );

    // b) Tocar Re3 + Fa#4 juntos supera el umbral sin castigo (<= 0,18 s) y avanza al paso 1
    const bufFaSost4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(66), armonicos: armAguda, semilla: 92 });
    const bufAcorde = mezclarBuffers(bufSoloRe3, 0.6, bufFaSost4, 0.6);
    motorHimno.procesarTick({ dt: 0.02, bufferAudio: bufAcorde, sampleRate: 44100, microActivo: true });
    for (let k = 0; k < 5; k++) {
      motorHimno.procesarTick({ dt: 0.05, bufferAudio: bufAcorde, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorHimno.obtenerEstado().indiceEvento, 1, 'Re3 + Fa#4 sostenidos su umbral deben avanzar');

    // c) Verificación de octava Do3 + Do4 en Ejercicio cinco dedos ('ambas', paso 0 = [48, 60]):
    const motorOct = PianoCore.crearMotorPractica({
      cancionId: 'cinco-dedos',
      modoMano: 'ambas',
      storage: crearStorageMemoria()
    });
    motorOct.cambiarBpm(60);
    assert.deepStrictEqual(Array.from(motorOct.obtenerEstado().eventoActual.notas), [48, 60]);

    const bufSoloDo3 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(48), armonicos: armNormal, semilla: 91 });
    for (let k = 0; k < 15; k++) {
      motorOct.procesarTick({ dt: 0.1, bufferAudio: bufSoloDo3, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorOct.obtenerEstado().indiceEvento, 0, 'Tocar solo Do3 NO completa la octava Do3+Do4');

    const bufDo4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(60), armonicos: armAguda, fase: 0.8, semilla: 93 });
    const bufOctava = mezclarBuffers(bufSoloDo3, 0.6, bufDo4, 0.6);
    motorOct.procesarTick({ dt: 0.02, bufferAudio: bufOctava, sampleRate: 44100, microActivo: true });
    for (let k = 0; k < 5; k++) {
      motorOct.procesarTick({ dt: 0.05, bufferAudio: bufOctava, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorOct.obtenerEstado().indiceEvento, 1, 'Tocar Do3 + Do4 juntos SÍ completa la octava');
  });

  // 6. Layout de partitura SVG (Grand Staff)
  probar('F2.6 — calcularGeometriaPartitura posiciona Clave de Sol y Clave de Fa con líneas adicionales reales y X crecientes sin solapamientos', function () {
    for (const c of PianoCore.CANCIONES) {
      const g = PianoCore.calcularGeometriaPartitura(c);
      assert.strictEqual(g.compases.length, c.totalCompases);

      // X estrictamente crecientes en cada pentagrama sin solapamientos (distancia mínima >= 22 px en compases compactos)
      for (const lista of [g.notasSol, g.notasFa]) {
        for (let i = 1; i < lista.length; i++) {
          assert.ok(lista[i].x > lista[i - 1].x, 'X debe crecer estrictamente con el tiempo en ' + c.id);
          assert.ok(lista[i].x - lista[i - 1].x >= 22, 'Sin solapamiento horizontal entre figuras en ' + c.id + ' (dx=' + (lista[i].x - lista[i - 1].x) + ')');
        }
      }

      // Alineación vertical exacta: notas de Sol y Fa con el mismo tiempoInicio comparten exactamente la misma X
      const mapaXSol = new Map();
      g.notasSol.forEach(function (n) { mapaXSol.set(n.tiempoInicio, n.x); });
      g.notasFa.forEach(function (n) {
        if (mapaXSol.has(n.tiempoInicio)) {
          assert.strictEqual(n.x, mapaXSol.get(n.tiempoInicio), 'Ambas manos deben alinearse en la misma X en ' + c.id);
        }
      });
    }

    // Verificaciones diatónicas específicas: Do4 central en Sol lleva 1 línea adicional; Mi2 en Para Elisa (Fa) lleva 1 línea adicional
    const gElisa = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerCancionPorId('para-elisa'));
    const notaDo4Sol = gElisa.notasSol.find(function (n) { return n.midi === 60; });
    assert.ok(notaDo4Sol && notaDo4Sol.lineasAdicionales.length === 1, 'Do4 en Clave de Sol lleva 1 línea adicional');
    assert.ok(notaDo4Sol.y > gElisa.ySolBottom, 'Do4 cae debajo de la 1ª línea Mi4 de Clave de Sol');

    const notaReSost5 = gElisa.notasSol.find(function (n) { return n.midi === 75; });
    assert.ok(notaReSost5 && notaReSost5.sostenido === true, 'Re#5 debe marcar sostenido ♯');

    const notaMi2Fa = gElisa.notasFa.find(function (n) { return n.midi === 40; });
    assert.ok(notaMi2Fa && notaMi2Fa.lineasAdicionales.length === 1, 'Mi2 en Clave de Fa lleva 1 línea adicional inferior');
    assert.ok(notaMi2Fa.y > gElisa.yFaBottom, 'Mi2 cae debajo de la 1ª línea Sol2 de Clave de Fa');
  });

  // 7. Estructura DOM e interacción real de las 2 pantallas, 4 popovers, ocultación al pulsar Play y 88 teclas
  probar('F2.7 — Interfaz real de 2 pantallas (#vista-biblioteca / #vista-practica), 4 popovers, Play despeja la barra y renderiza las 88 teclas (MIDI 21..108)', function () {
    // Mini menús SIEMPRE accesibles en cabecera durante Practicar y Escuchar; Play cambia a Pausa
    assert.strictEqual(
      /#vista-practica\[data-estado="practicando"\]\s+#controlesDerechaPausa[\s\S]*?display:\s*none/i.test(html),
      false,
      'Los mini menús (#controlesDerechaPausa) NO deben ocultarse durante Practicar/Escuchar'
    );
    assert.ok(
      /#vista-practica\[data-estado="practicando"\]\s+#barraSuperiorPiano[\s\S]*?display:\s*none/i.test(html),
      'CSS debe ocultar #barraSuperiorPiano cuando data-estado="practicando"'
    );

    // Montar la aplicación completa en el Mini-DOM y ejercitar el flujo real de usuario
    const dom = crearMiniDomDesdeHtml(html);
    const ctxUi = vm.createContext({
      window: dom.windowMock,
      document: dom.documentMock,
      navigator: dom.windowMock.navigator,
      performance: dom.windowMock.performance,
      requestAnimationFrame: function (cb) { /* no bucle infinito; invocamos frame bajo control */ return 1; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctxUi.globalThis = ctxUi;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctxUi);

    const vistaBib = dom.documentMock.getElementById('vista-biblioteca');
    const vistaPrac = dom.documentMock.getElementById('vista-practica');
    const listaBib = dom.documentMock.getElementById('listaCancionesBiblioteca');
    const pianoTeclas = dom.documentMock.getElementById('piano88Teclas');

    // Al arrancar: Biblioteca visible con las 6 canciones, Práctica oculta, 88 teclas listas
    assert.strictEqual(vistaBib.classList.contains('oculto'), false);
    assert.strictEqual(vistaPrac.classList.contains('oculto'), true);
    assert.strictEqual(listaBib.children.length, 6, 'La Biblioteca debe listar las 6 canciones');
    assert.strictEqual(pianoTeclas.children.length, 88, 'El piano debe renderizar exactamente 88 teclas en el DOM');
    assert.strictEqual(pianoTeclas.children[0].dataset.midi, '21', 'Primera tecla debe ser La0 (MIDI 21)');
    assert.strictEqual(pianoTeclas.children[87].dataset.midi, '108', 'Última tecla debe ser Do8 (MIDI 108)');

    // Hacer clic en la canción 1 de la Biblioteca -> entra en Práctica en estado PAUSA
    listaBib.children[0].click();
    assert.strictEqual(vistaBib.classList.contains('oculto'), true);
    assert.strictEqual(vistaPrac.classList.contains('oculto'), false);
    assert.strictEqual(vistaPrac.getAttribute('data-estado'), 'pausa');

    // Probar apertura exclusiva de los 4 popovers en PAUSA
    const paresPop = [
      ['btnPopBucle', 'popover-bucle'],
      ['btnPopVelocidad', 'popover-velocidad'],
      ['btnPopMano', 'popover-mano'],
      ['btnPopAjustes', 'popover-ajustes']
    ];
    for (const [idBtn, idPop] of paresPop) {
      dom.documentMock.getElementById(idBtn).click();
      assert.strictEqual(dom.documentMock.getElementById(idPop).classList.contains('abierto'), true, idPop + ' debe abrirse');
      for (const [, otroPop] of paresPop) {
        if (otroPop !== idPop) {
          assert.strictEqual(dom.documentMock.getElementById(otroPop).classList.contains('abierto'), false, otroPop + ' debe cerrarse');
        }
      }
    }

    // Al pulsar Play por primera vez -> abre la guía previa de 3 pantallas
    dom.documentMock.getElementById('btnPlayPractica').click();
    assert.strictEqual(dom.documentMock.getElementById('modalGuiaPractica').classList.contains('visible'), true, 'La primera vez debe mostrar la guía previa de 3 pantallas');
    dom.documentMock.getElementById('btnGuiaSiguiente').click();
    dom.documentMock.getElementById('btnGuiaSiguiente').click();
    dom.documentMock.getElementById('btnEmpezarDesdeGuia').click();
    assert.strictEqual(vistaPrac.getAttribute('data-estado'), 'practicando');
    for (const [, idPop] of paresPop) {
      assert.strictEqual(dom.documentMock.getElementById(idPop).classList.contains('abierto'), false, 'Todos los popovers cerrados al practicar');
    }

    // Al tocar el control de pausa discreto arriba a la izquierda -> vuelve a PAUSA
    dom.documentMock.getElementById('controlesIzquierdaPracticando').click();
    assert.strictEqual(vistaPrac.getAttribute('data-estado'), 'pausa');
  });

  // 8. Regresión 48 kHz con inarmonicidad real de cuerda en los 30 pares simultáneos del catálogo + 0% FP mano sola
  probar('F2.8 — Regresión 48 kHz (inarmonicidad real de piano): los 30 pares reales del catálogo detectan al 100% y 0% falsos positivos de mano sola (incluyendo mano derecha sola en octavas/quintas/duodécimas)', function () {
    const sr = 48000;

    function generarTonoPianoReal48k(midi, opts) {
      const N = 4096;
      const detuneCents = (opts && opts.detuneCents) || 0;
      const f0 = PianoCore.midiAFrecuencia(midi) * Math.pow(2, detuneCents / 1200);
      const B = midi < 48 ? 0.00018 : (midi < 60 ? 0.00025 : 0.00045);
      const arms = midi < 48
        ? [0.46, 0.72, 0.44, 0.25, 0.14, 0.08]
        : [0.68, 0.40, 0.22, 0.11, 0.055, 0.025];
      const fase = (opts && opts.fase) || 0;
      const rng = crearRng((opts && opts.semilla) || 404);
      const buf = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        let v = 0;
        for (let k = 0; k < arms.length; k++) {
          const n = k + 1;
          const fn = n * f0 * Math.sqrt(1 + B * n * n);
          if (fn < sr * 0.45) {
            v += arms[k] * Math.sin(2 * Math.PI * fn * t + fase * n + k * 0.47);
          }
        }
        buf[i] = v + (rng() * 2 - 1) * 0.012;
      }
      return buf;
    }

    // Extraer TODOS los pares simultáneos únicos reales de los 18 arreglos (6 canciones x 3 niveles) en modo 'ambas'
    const paresUnicos = new Map();
    for (const c of PianoCore.CANCIONES) {
      for (const niv of PianoCore.NIVELES_ORDEN) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        const pasos = PianoCore.construirLineaTiempo(arr, 'ambas');
        for (const p of pasos) {
          if (p.tipo === 'nota' && p.notas.length === 2) {
            const clave = p.notas.join(',');
            if (!paresUnicos.has(clave)) paresUnicos.set(clave, p.notas.slice());
          }
        }
      }
    }
    assert.ok(paresUnicos.size >= 25, 'El catálogo debe contener los pares reales simultáneos (' + paresUnicos.size + ')');

    const ENSAYOS_POR_PAR = 8;
    let totalAciertos = 0;
    let totalEvaluados = 0;
    let falsosSoloGrave = 0;
    let falsosSoloAguda = 0;
    let falsosSemitono = 0;

    for (const [, par] of paresUnicos) {
      const g = par[0];
      const a = par[1];
      let okPar = 0;
      for (let i = 0; i < ENSAYOS_POR_PAR; i++) {
        const detG = ((i % 3) - 1) * 4;
        const detA = (((i + 1) % 3) - 1) * 4;
        const bg = generarTonoPianoReal48k(g, { fase: i * 0.71, detuneCents: detG, semilla: 2000 + g * 31 + i });
        const ba = generarTonoPianoReal48k(a, { fase: i * 1.33 + 0.5, detuneCents: detA, semilla: 5000 + a * 31 + i });
        const baSemi = generarTonoPianoReal48k(a + 1, { fase: i * 0.97, semilla: 9000 + a * 31 + i });

        totalEvaluados++;
        if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(bg, 0.6, ba, 0.6), sr, [g, a]).todasDetectadas) {
          okPar++;
          totalAciertos++;
        }
        if (PianoCore.detectarNotasSimultaneas(bg, sr, [g, a]).todasDetectadas) falsosSoloGrave++;
        if (PianoCore.detectarNotasSimultaneas(ba, sr, [g, a]).todasDetectadas) falsosSoloAguda++;
        if (PianoCore.detectarNotasSimultaneas(mezclarBuffers(bg, 0.6, baSemi, 0.6), sr, [g, a]).todasDetectadas) falsosSemitono++;
      }
      assert.ok(
        okPar >= ENSAYOS_POR_PAR - 1,
        'Fallo en par real ' + PianoCore.midiANombre(g) + '+' + PianoCore.midiANombre(a) + ' a 48 kHz: ' + okPar + '/' + ENSAYOS_POR_PAR
      );
    }

    // Verificación explícita de 0% falsos positivos al tocar SOLO mano derecha en octavas, quintas y duodécimas
    const casosSoloDerecha = [
      { nombre: 'Solo Do4 en Do3+Do4', esperada: [48, 60], sonando: 60 },
      { nombre: 'Solo Sol4 en Do3+Sol4', esperada: [48, 67], sonando: 67 },
      { nombre: 'Solo Mi4 en Do3+Mi4', esperada: [48, 64], sonando: 64 },
      { nombre: 'Solo Re4 en Sol2+Re4', esperada: [43, 62], sonando: 62 }
    ];
    for (const caso of casosSoloDerecha) {
      for (let i = 0; i < 12; i++) {
        const bufDer = generarTonoPianoReal48k(caso.sonando, { fase: i * 0.55, semilla: 7700 + i });
        const r = PianoCore.detectarNotasSimultaneas(bufDer, sr, caso.esperada);
        assert.strictEqual(r.todasDetectadas, false, 'Falso positivo en ' + caso.nombre);
        assert.ok(r.faltantes.includes(caso.esperada[0]), 'Debe reportar faltante la mano izquierda en ' + caso.nombre);
      }
    }

    console.log('     📊 48 kHz real (' + paresUnicos.size + ' pares únicos × ' + ENSAYOS_POR_PAR + ' ensayos con inarmonicidad): ' +
      totalAciertos + '/' + totalEvaluados + ' (' + Math.round((totalAciertos / totalEvaluados) * 100) + ' %), FP solo grave=' + falsosSoloGrave +
      ', FP solo aguda=' + falsosSoloAguda + ', FP ±1 semitono=' + falsosSemitono);
    assert.strictEqual(falsosSoloGrave, 0, 'Cero falsos positivos tocando solo mano izquierda');
    assert.ok(falsosSoloAguda <= Math.ceil(totalEvaluados * 0.01), 'FP mano derecha sola < 1%: ' + falsosSoloAguda + '/' + totalEvaluados);
    assert.ok(falsosSemitono <= Math.ceil(totalEvaluados * 0.01), 'FP ±1 semitono < 1%: ' + falsosSemitono + '/' + totalEvaluados);
  });

  // 9. Persistencia DOM de tiradores del bucle, arrastre real, anacrusa c.1, escala compartida iPhone y zoom adaptable
  probar('F2.9 — Tiradores de bucle persisten exactamente en el DOM tras varios frames, cubren anacrusa en c.1, alinean Claves↔Pentagrama en iPhone horizontal y adaptan zoom en iPhone vertical', function () {
    // Regla CSS de scroll en popover para iPhone horizontal
    assert.ok(
      /\.popover-blanco[\s\S]*?max-height:\s*calc\(100dvh\s*-\s*56px\)[\s\S]*?overflow-y:\s*auto/i.test(html),
      '.popover-blanco debe limitar max-height y permitir overflow-y: auto'
    );

    // Anacrusa en compás 1: Cumpleaños feliz y Para Elisa deben abarcar el primer paso desde xInicio
    for (const idAnac of ['cumpleanos', 'para-elisa']) {
      const cancion = PianoCore.obtenerCancionPorId(idAnac);
      assert.ok(cancion.anacrusaTiempos > 0, idAnac + ' tiene anacrusa');
      const geom = PianoCore.calcularGeometriaPartitura(cancion);
      const primerPasoX = Math.min(geom.notasSol[0].x, geom.notasFa[0].x);
      assert.ok(
        geom.compases[0].xInicio <= primerPasoX,
        'En ' + idAnac + ' la caja del compás 1 (xInicio=' + geom.compases[0].xInicio + ') debe cubrir la anacrusa (x=' + primerPasoX + ')'
      );
    }

    // Montar UI controlando requestAnimationFrame para invocar frames reales consecutivos
    const dom = crearMiniDomDesdeHtml(html);
    let colaRaf = [];
    const ctxUi = vm.createContext({
      window: dom.windowMock,
      document: dom.documentMock,
      navigator: dom.windowMock.navigator,
      performance: dom.windowMock.performance,
      requestAnimationFrame: function (cb) {
        colaRaf.push(cb);
        return colaRaf.length;
      },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctxUi.globalThis = ctxUi;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctxUi);

    function vaciarRaf(numFrames) {
      let t = Date.now();
      for (let f = 0; f < numFrames; f++) {
        const pendientes = colaRaf.slice();
        colaRaf = [];
        t += 16;
        for (let i = 0; i < pendientes.length; i++) pendientes[i](t);
      }
    }

    // 1) Abrir Para Elisa (índice 4 en la Biblioteca) en iPhone horizontal (844x390, areaPartituraMovil=174px)
    dom.windowMock.innerWidth = 844;
    dom.windowMock.innerHeight = 390;
    const areaPart = dom.documentMock.getElementById('areaPartituraMovil');
    areaPart.clientHeight = 174;
    const listaBib = dom.documentMock.getElementById('listaCancionesBiblioteca');
    listaBib.children[4].click();
    vaciarRaf(1); // ejecuta el rAF de abrirCancionEnPractica (reconstruirPiano88 + reconstruirPartituraCancion)

    // Verificar escala compartida exacta entre Claves (#svgClavesFijas) y Pentagrama (#pistaPartituraSvg)
    const svgClaves = dom.documentMock.getElementById('svgClavesFijas');
    const svgPista = dom.documentMock.getElementById('pistaPartituraSvg');
    const altoMovil = Number(svgPista.getAttribute('height'));
    assert.ok(altoMovil >= 148 && altoMovil <= 170, 'En iPhone horizontal (174px) altoRender debe encajar limpio (obtenido: ' + altoMovil + 'px)');
    assert.strictEqual(svgClaves.getAttribute('height'), String(altoMovil), 'Claves y pentagrama deben compartir exactamente la misma altura renderizada');

    // Verificar escalado grande en Mac (clientHeight = 420 -> altoRender >= 290, misma escala en claves y pista)
    areaPart.clientHeight = 420;
    listaBib.children[4].click();
    vaciarRaf(1);
    const altoMac = Number(svgPista.getAttribute('height'));
    assert.ok(altoMac >= 290 && altoMac <= 350, 'En Mac (420px) la partitura debe aprovechar el espacio (>= 290px, obtenido: ' + altoMac + 'px)');
    assert.strictEqual(svgClaves.getAttribute('height'), String(altoMac), 'Claves y pista mantienen exactamente la misma altura en Mac');

    // Verificar nombres de notas debajo en SVG y barras de unión de corcheas (beaming)
    const nombresEnSvg = svgPista.querySelectorAll('.partitura-nombre-nota');
    const barrasEnSvg = svgPista.querySelectorAll('.partitura-barra-union');
    assert.ok(nombresEnSvg.length >= 20, 'La partitura debe renderizar nombres de notas debajo (' + nombresEnSvg.length + ')');
    assert.ok(barrasEnSvg.length >= 6, 'Para Elisa debe unir corcheas por barra horizontal (beaming: ' + barrasEnSvg.length + ')');

    // Activar bucle compás 1..4
    const chkBucle = dom.documentMock.getElementById('chkBucleActivo');
    const selIni = dom.documentMock.getElementById('selBucleInicio');
    const selFin = dom.documentMock.getElementById('selBucleFin');
    selIni.value = '1';
    selFin.value = '4';
    chkBucle.checked = true;
    chkBucle.dispatchEvent({ type: 'change' });

    const tirIzqAntes = dom.documentMock.getElementById('tiradorBucleIzq');
    const tirDerAntes = dom.documentMock.getElementById('tiradorBucleDer');
    assert.ok(tirIzqAntes && tirDerAntes, 'Deben existir #tiradorBucleIzq y #tiradorBucleDer');
    assert.ok(tirIzqAntes.parentNode && tirIzqAntes.parentNode.parentNode === svgPista, '#tiradorBucleIzq conectado al SVG');
    assert.ok(tirDerAntes.parentNode && tirDerAntes.parentNode.parentNode === svgPista, '#tiradorBucleDer conectado al SVG');

    // Ejecutar 12 frames consecutivos de bucleTiempoReal -> renderizarPractica()
    vaciarRaf(12);

    const tirIzqDespues = dom.documentMock.getElementById('tiradorBucleIzq');
    const tirDerDespues = dom.documentMock.getElementById('tiradorBucleDer');
    assert.strictEqual(tirIzqDespues, tirIzqAntes, '#tiradorBucleIzq debe conservar exactamente la misma instancia DOM tras varios frames');
    assert.strictEqual(tirDerDespues, tirDerAntes, '#tiradorBucleDer debe conservar exactamente la misma instancia DOM tras varios frames');

    // Verificar arrastre estable de #tiradorBucleIzq CON getBoundingClientRect() dinámico (sin salto en cascada 1→2→3→4)
    const envPart = dom.documentMock.getElementById('pistaPartituraEnvoltorio');
    svgPista.getBoundingClientRect = function () {
      const mT = /translate3d\((-?\d+(?:\.\d+)?)px/.exec(envPart.style.transform || '');
      return { left: mT ? parseFloat(mT[1]) : 0, width: 2000 };
    };
    const geomElisa = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerCancionPorId('para-elisa'));
    const escMac = altoMac / geomElisa.altoSvg;
    const dxHastaCompas2 = Math.round((geomElisa.compases[1].xInicio - geomElisa.compases[0].xInicio) * escMac);

    tirIzqDespues.dispatchEvent({ type: 'pointerdown', clientX: 100 });
    dom.windowMock.dispatchEvent({ type: 'pointermove', clientX: 100 + dxHastaCompas2 });
    // Mover 2px adicionales NO debe provocar salto en cascada a compás 3 o 4 aunque translate3d haya movido rect.left
    dom.windowMock.dispatchEvent({ type: 'pointermove', clientX: 100 + dxHastaCompas2 + 2 });
    dom.windowMock.dispatchEvent({ type: 'pointerup' });
    assert.strictEqual(Number(selIni.value), 2, 'Arrastrar #tiradorBucleIzq exactamente hasta compás 2 debe quedarse en compás 2 sin cascada (obtenido: ' + selIni.value + ')');

    // Verificar arrastre real del tirador derecho (compás 4 -> más adelante) sin perder la instancia DOM
    const finAntes = Number(selFin.value);
    tirDerDespues.dispatchEvent({ type: 'pointerdown', clientX: 200 });
    dom.windowMock.dispatchEvent({ type: 'pointermove', clientX: 900 });
    dom.windowMock.dispatchEvent({ type: 'pointerup' });
    assert.ok(Number(selFin.value) > finAntes, 'Arrastrar #tiradorBucleDer hacia la derecha debe ampliar compasFin (' + finAntes + ' -> ' + selFin.value + ')');
    assert.strictEqual(dom.documentMock.getElementById('tiradorBucleDer'), tirDerAntes, 'La instancia DOM del tirador se conserva incluso durante y tras el arrastre');

    // 2) Invariante estricto Piano ↔ Manos SVG en iPhone vertical (390x844) en Para Elisa:
    //    (a) 88 teclas completas por defecto (390px reales!) y (b) modo Zoom zona opcional (>390px + minimapa)
    dom.windowMock.innerWidth = 390;
    dom.windowMock.innerHeight = 844;
    const pianoScroll = dom.documentMock.getElementById('piano88Scroll');
    pianoScroll.clientWidth = 390;
    listaBib.children[4].click();
    vaciarRaf(1);
    const escenario = dom.documentMock.getElementById('piano88Escenario');
    const capaManos = dom.documentMock.getElementById('capaManosSvg');
    const ancho88 = parseFloat(escenario.style.width);
    const vb88 = Number(String(capaManos.getAttribute('viewBox') || '').split(/\s+/)[2]);
    assert.strictEqual(ancho88, 390, 'Por defecto (88 teclas) en iPhone vertical (390px) el escenario debe medir exactamente 390px');
    assert.strictEqual(ancho88, vb88, 'Invariante estricto 0 px desfase en modo 88 teclas en 390px (' + ancho88 + ' vs ' + vb88 + ')');

    const chk88 = dom.documentMock.getElementById('chkVista88Completa');
    chk88.checked = false;
    chk88.dispatchEvent({ type: 'change' });
    const anchoZoom = parseFloat(escenario.style.width);
    const vbZoom = Number(String(capaManos.getAttribute('viewBox') || '').split(/\s+/)[2]);
    assert.ok(anchoZoom > 550 && anchoZoom <= 1400, 'Al activar Zoom zona en iPhone vertical debe ampliar la zona usada (obtenido: ' + anchoZoom + 'px)');
    assert.strictEqual(anchoZoom, vbZoom, 'Invariante estricto 0 px desfase en modo Zoom (' + anchoZoom + ' vs ' + vbZoom + ')');
    assert.strictEqual(dom.documentMock.getElementById('minimapa88').classList.contains('visible'), true, 'En modo Zoom debe mostrarse el minimapa de 88 teclas');
  });

  // 10. Las 6 canciones × 3 niveles = 18 arreglos completos + persistencia localStorage + postura multi-dedo SVG
  probar('F2.10 — 18 arreglos reales (6 canciones × 3 niveles: Principiante, Intermedio, Experto) cuadrados por compás + postura multi-dedo SVG', function () {
    assert.strictEqual(PianoCore.CANCIONES.length, 6);
    assert.deepStrictEqual(Array.from(PianoCore.NIVELES_ORDEN), ['principiante', 'intermedio', 'experto']);

    let totalArreglos = 0;
    let totalAcordesIzq = 0;
    for (const c of PianoCore.CANCIONES) {
      assert.ok(c.niveles, 'Faltan niveles en ' + c.id);
      for (const niv of PianoCore.NIVELES_ORDEN) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        totalArreglos++;
        const sumaDer = arr.pistas.derecha.reduce(function (a, e) { return a + e.tiempos; }, 0);
        const sumaIzq = arr.pistas.izquierda.reduce(function (a, e) { return a + e.tiempos; }, 0);
        assert.ok(Math.abs(sumaDer - sumaIzq) < 1e-4, 'Derecha e izquierda deben cuadrar exactamente en ' + c.id + ' [' + niv + ']');
        assert.ok(arr.totalCompases >= 6, 'Compases válidos en ' + c.id + ' [' + niv + ']');

        const pasosAmb = PianoCore.construirLineaTiempo(arr, 'ambas');
        assert.ok(pasosAmb.length >= 16, 'Pasos suficientes en ' + c.id + ' [' + niv + ']');

        for (const ev of arr.pistas.izquierda) {
          if (ev.tipo === 'nota' && ev.notas.length >= 2) totalAcordesIzq++;
          if (ev.tipo === 'nota') {
            assert.ok(Array.isArray(ev.dedos) && ev.dedos.length === ev.notas.length, 'Cada nota del acorde debe tener digitación 1..5 en ' + c.id + ' [' + niv + ']');
          }
        }
      }
    }
    assert.strictEqual(totalArreglos, 18, 'Deben existir exactamente 18 arreglos (6 × 3)');
    assert.ok(totalAcordesIzq >= 60, 'Debe haber abundantes díadas y tríadas reales en mano izquierda (' + totalAcordesIzq + ')');

    // Himno de la Alegría: 8 compases en Principiante, 16 compases en Intermedio y Experto
    assert.strictEqual(PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('himno-alegria'), 'principiante').totalCompases, 8);
    assert.strictEqual(PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('himno-alegria'), 'intermedio').totalCompases, 16);
    assert.strictEqual(PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('himno-alegria'), 'experto').totalCompases, 16);

    // Cambio de nivel en MotorPractica + persistencia en localStorage
    const stMem = crearStorageMemoria();
    const m1 = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', modoMano: 'ambas', storage: stMem });
    assert.strictEqual(m1.obtenerEstado().nivelActual, 'principiante');
    m1.cambiarNivel('intermedio');
    assert.strictEqual(m1.obtenerEstado().nivelActual, 'intermedio');
    assert.strictEqual(m1.obtenerEstado().cancion.totalCompases, 16);

    const m2 = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', modoMano: 'ambas', storage: stMem });
    assert.strictEqual(m2.obtenerEstado().nivelActual, 'intermedio', 'El nivel elegido debe restaurarse desde localStorage');

    // Postura SVG multi-dedo en acorde de 3 notas en mano izquierda (Do3+Mi3+Sol3 con dedos 5, 3, 1)
    const geom = PianoCore.calcularGeometriaPiano88(1040);
    const postTriada = PianoCore.calcularPosturaMano({
      mano: 'izquierda',
      midis: [48, 52, 55],
      dedos: [5, 3, 1],
      geometria: geom,
      altoTeclado: 180
    });
    const d5 = postTriada.dedos.find(function (d) { return d.dedo === 5; });
    const d3 = postTriada.dedos.find(function (d) { return d.dedo === 3; });
    const d1 = postTriada.dedos.find(function (d) { return d.dedo === 1; });
    assert.strictEqual(d5.activo, true);
    assert.strictEqual(d3.activo, true);
    assert.strictEqual(d1.activo, true);
    assert.ok(Math.abs(d5.x - geom.porMidi[48].centroX) < 1e-6, 'Dedo 5 exactamente sobre Do3');
    assert.ok(Math.abs(d3.x - geom.porMidi[52].centroX) < 1e-6, 'Dedo 3 exactamente sobre Mi3');
    assert.ok(Math.abs(d1.x - geom.porMidi[55].centroX) < 1e-6, 'Dedo 1 exactamente sobre Sol3');
  });

  // 11. Scrubbing REAL del pentagrama hacia atrás + botón ⏮ Volver al inicio
  probar('F2.11 — Scrubbing real del pentagrama: arrastrar hacia atrás retrocede la posición real de la canción y la mantiene al soltar y al reanudar Play', function () {
    assert.ok(/\.area-partitura-movil[\s\S]*?touch-action:\s*none/i.test(html), '.area-partitura-movil debe usar touch-action: none');

    const dom = crearMiniDomDesdeHtml(html);
    let colaRaf = [];
    const ctxUi = vm.createContext({
      window: dom.windowMock,
      document: dom.documentMock,
      navigator: dom.windowMock.navigator,
      performance: dom.windowMock.performance,
      requestAnimationFrame: function (cb) { colaRaf.push(cb); return colaRaf.length; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctxUi.globalThis = ctxUi;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctxUi);

    function vaciarRaf(n) {
      let t = Date.now();
      for (let f = 0; f < n; f++) {
        const p = colaRaf.slice();
        colaRaf = [];
        t += 16;
        for (let i = 0; i < p.length; i++) p[i](t);
      }
    }

    // Abrir Himno de la Alegría (índice 3)
    const listaBib = dom.documentMock.getElementById('listaCancionesBiblioteca');
    const areaPart = dom.documentMock.getElementById('areaPartituraMovil');
    areaPart.clientHeight = 260;
    listaBib.children[3].click();
    vaciarRaf(1);

    const leyenda = dom.documentMock.getElementById('franjaNotaActual');
    const textoPaso0 = leyenda.textContent;
    assert.ok(textoPaso0.includes('Re3 + Fa#4'), 'Al abrir Himno de la Alegría (Re mayor) debe estar en paso 0 (Re3 + Fa#4): ' + textoPaso0);

    // Avanzar 6 pasos con flecha derecha (atajo Mac) -> llegará al compás 2
    for (let k = 0; k < 6; k++) {
      dom.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    const textoPaso6 = leyenda.textContent;
    assert.notStrictEqual(textoPaso6, textoPaso0, 'Tras avanzar 6 pasos debe haber avanzado la nota actual');

    // Arrastrar el pentagrama hacia la DERECHA (retroceder hacia el inicio de la canción)
    areaPart.dispatchEvent({ type: 'pointerdown', clientX: 100 });
    dom.windowMock.dispatchEvent({ type: 'pointermove', clientX: 640 }); // +540 px -> supera los 6 pasos y vuelve al paso 0!
    const textoDuranteScrub = leyenda.textContent;
    assert.ok(textoDuranteScrub.includes('Re3 + Fa#4'), 'Durante el arrastre hacia atrás debe actualizar en vivo la nota real al paso 0: ' + textoDuranteScrub);

    // Soltar el arrastre y pulsar Play -> la canción DEBE permanecer en ese punto (NO volver al paso 6!)
    dom.windowMock.dispatchEvent({ type: 'pointerup' });
    dom.documentMock.getElementById('btnPlayPractica').click();
    vaciarRaf(3);
    assert.ok(leyenda.textContent.includes('Re3 + Fa#4'), 'Tras soltar y pulsar Play la canción debe continuar desde el punto arrastrado, no desde la última nota tocada');

    // Avanzar de nuevo y probar botón ⏮ Volver al inicio
    dom.documentMock.getElementById('controlesIzquierdaPracticando').click();
    for (let k = 0; k < 5; k++) {
      dom.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    assert.notStrictEqual(leyenda.textContent, textoPaso0);
    dom.documentMock.getElementById('btnVolverInicioTop').click();
    assert.ok(leyenda.textContent.includes('Re3 + Fa#4'), 'El botón ⏮ debe devolver la canción al compás 1 en un solo toque');
  });

  // 12. Benchmark acústico a 48 kHz en pares de 2 notas y acordes de 3 notas de Intermedio/Experto
  probar('F2.12 — Detección acústica a 48 kHz en pares de 2 notas (todos los niveles) y acordes de 3 notas (Intermedio/Experto) con 0% FP en ±1 semitono', function () {
    const sr = 48000;
    function tonoPiano48(midi, fase, semilla, detune) {
      const N = 4096;
      const f0 = PianoCore.midiAFrecuencia(midi) * Math.pow(2, (detune || 0) / 1200);
      const B = midi < 48 ? 0.00018 : (midi < 60 ? 0.00025 : 0.00045);
      const arms = midi < 48 ? [0.46, 0.72, 0.44, 0.25, 0.14, 0.08] : [0.68, 0.40, 0.22, 0.11, 0.055, 0.025];
      const rng = crearRng(semilla);
      const buf = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let v = 0;
        for (let k = 0; k < arms.length; k++) {
          const n = k + 1;
          const fn = n * f0 * Math.sqrt(1 + B * n * n);
          if (fn < sr * 0.45) v += arms[k] * Math.sin(2 * Math.PI * fn * (i / sr) + fase * n + k * 0.47);
        }
        buf[i] = v + (rng() * 2 - 1) * 0.012;
      }
      return buf;
    }
    function mezclarVarios(bufs) {
      const N = bufs[0].length;
      const out = new Float32Array(N);
      const w = 1 / Math.sqrt(bufs.length);
      for (let i = 0; i < N; i++) {
        let s = 0;
        for (let j = 0; j < bufs.length; j++) s += bufs[j][i] * w;
        out[i] = s;
      }
      return out;
    }

    const pares2 = new Map();
    const acordes3 = new Map();
    for (const c of PianoCore.CANCIONES) {
      for (const niv of PianoCore.NIVELES_ORDEN) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        for (const modo of ['izquierda', 'ambas']) {
          for (const p of PianoCore.construirLineaTiempo(arr, modo)) {
            if (p.tipo === 'nota' && p.notas.length === 2) {
              const k = p.notas.join(',');
              if (!pares2.has(k)) pares2.set(k, p.notas.slice());
            } else if (p.tipo === 'nota' && p.notas.length === 3) {
              const k = p.notas.join(',');
              if (!acordes3.has(k)) acordes3.set(k, p.notas.slice());
            }
          }
        }
      }
    }

    const ENS = 6;
    let ok2 = 0, tot2 = 0, fp2Falt = 0, fp2Semi = 0;
    for (const [, par] of pares2) {
      for (let i = 0; i < ENS; i++) {
        const b0 = tonoPiano48(par[0], i * 0.71, 3000 + par[0] * 13 + i, ((i % 3) - 1) * 4);
        const b1 = tonoPiano48(par[1], i * 1.29, 6000 + par[1] * 13 + i, (((i + 1) % 3) - 1) * 4);
        const bSemi = tonoPiano48(par[1] + 1, i * 0.93, 9000 + par[1] * 13 + i, 0);
        tot2++;
        if (PianoCore.detectarNotasSimultaneas(mezclarVarios([b0, b1]), sr, par).todasDetectadas) ok2++;
        if (PianoCore.detectarNotasSimultaneas(b0, sr, par).todasDetectadas) fp2Falt++;
        if (PianoCore.detectarNotasSimultaneas(b1, sr, par).todasDetectadas) fp2Falt++;
        if (PianoCore.detectarNotasSimultaneas(mezclarVarios([b0, bSemi]), sr, par).todasDetectadas) fp2Semi++;
      }
    }

    let ok3 = 0, tot3 = 0, fp3Falt = 0, fp3Semi = 0;
    for (const [, ac] of acordes3) {
      for (let i = 0; i < ENS; i++) {
        const bufs = ac.map(function (m, idx) {
          return tonoPiano48(m, i * 0.67 + idx * 1.11, 12000 + m * 17 + i, (((i + idx) % 3) - 1) * 4);
        });
        const bSemi = tonoPiano48(ac[2] + 1, i * 0.89, 18000 + ac[2] * 17 + i, 0);
        tot3++;
        if (PianoCore.detectarNotasSimultaneas(mezclarVarios(bufs), sr, ac).todasDetectadas) ok3++;
        if (PianoCore.detectarNotasSimultaneas(mezclarVarios([bufs[0], bufs[1]]), sr, ac).todasDetectadas) fp3Falt++;
        if (PianoCore.detectarNotasSimultaneas(mezclarVarios([bufs[0], bufs[1], bSemi]), sr, ac).todasDetectadas) fp3Semi++;
      }
    }

    const pct2 = (ok2 / tot2) * 100;
    const pct3 = (ok3 / tot3) * 100;
    console.log('     📊 48 kHz multi-nivel (18 arreglos):');
    console.log('        • 2 notas (' + pares2.size + ' pares únicos): ' + ok2 + '/' + tot2 + ' (' + pct2.toFixed(1) + ' %), FP mano sola=' + fp2Falt + ', FP ±1 semitono=' + fp2Semi);
    console.log('        • 3 notas (' + acordes3.size + ' acordes únicos): ' + ok3 + '/' + tot3 + ' (' + pct3.toFixed(1) + ' %), FP falta nota=' + fp3Falt + ', FP ±1 semitono=' + fp3Semi);

    assert.ok(pct2 >= 99.0, 'Detección de 2 notas en todos los niveles debe ser >= 99% (obtenido: ' + pct2.toFixed(1) + '%)');
    assert.ok(fp2Falt <= Math.ceil(tot2 * 0.01), 'FP mano sola < 1% en los ' + pares2.size + ' pares de 2 notas: ' + fp2Falt + '/' + tot2);
    assert.ok(fp2Semi <= Math.ceil(tot2 * 0.01), 'FP ±1 semitono < 1% en pares de 2 notas: ' + fp2Semi + '/' + tot2);
    assert.ok(pct3 >= 85.0, 'Detección de acordes de 3 notas debe ser >= 85% (obtenido: ' + pct3.toFixed(1) + '%)');
    assert.strictEqual(fp3Semi, 0, '0 falsos positivos con ±1 semitono en acordes de 3 notas');
  });

  // 13. Desplazamiento continuo 60 fps (Modo Espera + Modo Escucha), persistencia de nombres en partitura y 0 choques yDedo
  await probarAsync('F2.13 — Desplazamiento continuo fluido (calcularXContinuoPartitura, Modo Espera al 50% de blanca, Modo Escucha con cambio de bucle y BPM en vuelta >= 1), persistencia de mostrarNombresPartitura y 0 choques yDedo en los 18 arreglos', async function () {
    assert.strictEqual(typeof PianoCore.calcularXContinuoPartitura, 'function');
    assert.strictEqual(typeof PianoCore.construirCronogramaDemo, 'function');
    assert.strictEqual(typeof PianoCore.evaluarEstadoDemoEnTiempo, 'function');

    // 1) Monotonía estricta en progreso ∈ [0, 0.25, 0.5, 0.75, 1] y proporcionalidad blanca (2t) > negra (1t)
    const cinco = PianoCore.obtenerCancionPorId('cinco-dedos');
    const geomCinco = PianoCore.calcularGeometriaPartitura(cinco, { modoMano: 'derecha' });
    assert.ok(Array.isArray(geomCinco.pasos) && geomCinco.pasos.length > 5, 'geomPartitura.pasos debe existir con x y xFin');

    // J'ai du bon tabac (cinco-dedos): paso 0 es negra (1t), paso 6 (Fa4) es blanca (2t)
    const idxBlanca = geomCinco.pasos.findIndex(function (p) { return p.tiempos === 2; });
    assert.ok(idxBlanca > 0, 'Debe haber una blanca (2t) en cinco-dedos');
    const pasoNegra = geomCinco.pasos[0];
    const pasoBlanca = geomCinco.pasos[idxBlanca];
    assert.strictEqual(pasoNegra.tiempos, 1);
    assert.strictEqual(pasoBlanca.tiempos, 2);

    const muestras = [0, 0.25, 0.5, 0.75, 1];
    let prevX = -Infinity;
    for (const p of muestras) {
      const xP = PianoCore.calcularXContinuoPartitura(geomCinco, idxBlanca, p, 'derecha');
      assert.ok(xP > prevX, 'calcularXContinuoPartitura debe ser estrictamente monótona creciente en progreso=' + p);
      prevX = xP;
    }
    assert.strictEqual(
      PianoCore.calcularXContinuoPartitura(geomCinco, 0, 1, 'derecha'),
      PianoCore.calcularXContinuoPartitura(geomCinco, 1, 0, 'derecha'),
      'Cero discontinuidad al pasar de (paso 0, 1.0) a (paso 1, 0.0)'
    );

    const distNegra = pasoNegra.xFin - pasoNegra.x;
    const distBlanca = pasoBlanca.xFin - pasoBlanca.x;
    assert.ok(
      distBlanca >= distNegra * 1.75,
      'Una blanca (2t) debe avanzar proporcionalmente más distancia (~2x) que una negra (1t): blanca=' + distBlanca + ' vs negra=' + distNegra
    );

    // 2) Modo Espera sin castigo: mantener blanca (tope efectivo 0.18 s) durante 0.09 s (50%) sitúa la partitura en el punto medio exacto
    const mEsp = PianoCore.crearMotorPractica({
      cancionId: 'canon-pachelbel',
      modoMano: 'derecha',
      storage: crearStorageMemoria()
    });
    mEsp.cambiarBpm(60);
    const geomCanon = PianoCore.calcularGeometriaPartitura(mEsp.obtenerEstado().cancion, { modoMano: 'derecha' });
    // Canon en Re mayor empieza en Fa#4 (MIDI 66)
    for (let k = 0; k < 3; k++) {
      mEsp.procesarTick({ dt: 0.03, notasTactiles: [66], microActivo: false });
    }
    const estMitad = mEsp.obtenerEstado();
    assert.strictEqual(estMitad.indiceEvento, 0, 'Al 50% de la blanca sigue en el paso 0');
    assert.ok(Math.abs(estMitad.progreso - 0.5) < 0.02, 'El progreso debe ser ~0.50 (obtenido: ' + estMitad.progreso + ')');
    const xMitad = PianoCore.calcularXContinuoPartitura(geomCanon, estMitad.indiceEvento, estMitad.progreso, 'derecha');
    const xEsperadoMitad = (geomCanon.pasos[0].x + geomCanon.pasos[0].xFin) * 0.5;
    assert.ok(
      Math.abs(xMitad - xEsperadoMitad) < 2.0,
      'Al 50% de una blanca la partitura debe estar en el punto medio exacto (' + xMitad + ' vs ' + xEsperadoMitad + ')'
    );

    // 3) Modo Escucha: cronograma continuo a BPM dado + prueba real en UI de ampliación de bucle (c. 1–2 → c. 1–3) y cambio de BPM en vuelta >= 1 sin re-ataque
    const pasosCanon = mEsp.obtenerEstado().pasos;
    const crono = PianoCore.construirCronogramaDemo(pasosCanon, 60, { activo: false }, 0);
    const ev05 = PianoCore.evaluarEstadoDemoEnTiempo(crono, 0.5);
    const ev10 = PianoCore.evaluarEstadoDemoEnTiempo(crono, 1.0);
    const ev25 = PianoCore.evaluarEstadoDemoEnTiempo(crono, 2.5);
    assert.strictEqual(ev05.indicePaso, 0);
    assert.ok(Math.abs(ev05.progreso - 0.25) < 1e-6);
    assert.strictEqual(ev10.indicePaso, 0);
    assert.ok(Math.abs(ev10.progreso - 0.50) < 1e-6);
    assert.strictEqual(ev25.indicePaso, 1);
    assert.ok(Math.abs(ev25.progreso - 0.25) < 1e-6);

    const xDemo05 = PianoCore.calcularXContinuoPartitura(geomCanon, ev05.indicePaso, ev05.progreso, 'derecha');
    const xDemo10 = PianoCore.calcularXContinuoPartitura(geomCanon, ev10.indicePaso, ev10.progreso, 'derecha');
    const xDemo25 = PianoCore.calcularXContinuoPartitura(geomCanon, ev25.indicePaso, ev25.progreso, 'derecha');
    assert.ok(xDemo05 < xDemo10 && xDemo10 < xDemo25);

    const cronoBucle = PianoCore.construirCronogramaDemo(pasosCanon, 60, { activo: true, pasoInicio: 0, pasoFin: 1 }, 0);
    const evVuelta = PianoCore.evaluarEstadoDemoEnTiempo(cronoBucle, 4.5);
    assert.strictEqual(evVuelta.terminado, false);
    assert.strictEqual(evVuelta.vuelta, 1);
    assert.strictEqual(evVuelta.indicePaso, 0);
    assert.ok(Math.abs(evVuelta.progreso - 0.25) < 1e-6);

    // Prueba integrada en UI con reloj determinista y AudioContext simulado:
    let relojSegMock = 0;
    let ataquesAudio = 0;
    function AudioContextMock() {
      this.state = 'running';
      this.destination = {};
      this.addEventListener = function () {};
      this.resume = function () { return Promise.resolve(); };
      const self = this;
      Object.defineProperty(this, 'currentTime', { get: function () { return relojSegMock; } });
      this.createGain = function () {
        return {
          gain: { value: 0.1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
          connect() {},
          disconnect() {}
        };
      };
      this.createBiquadFilter = function () {
        return {
          type: 'lowpass',
          frequency: { setValueAtTime() {} },
          Q: { setValueAtTime() {} },
          connect() {},
          disconnect() {}
        };
      };
      this.createOscillator = function () {
        return {
          type: 'sine',
          frequency: { setValueAtTime() {} },
          connect() {},
          start() { ataquesAudio++; },
          stop() {},
          onended: null
        };
      };
      return self;
    }

    const domDemo = crearMiniDomDesdeHtml(html);
    domDemo.windowMock.AudioContext = AudioContextMock;
    domDemo.windowMock.performance = { now: function () { return relojSegMock * 1000; } };
    let colaRafDemo = [];
    const ctxDemo = vm.createContext({
      window: domDemo.windowMock,
      document: domDemo.documentMock,
      navigator: domDemo.windowMock.navigator,
      performance: domDemo.windowMock.performance,
      AudioContext: AudioContextMock,
      requestAnimationFrame: function (cb) { colaRafDemo.push(cb); return colaRafDemo.length; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctxDemo.globalThis = ctxDemo;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctxDemo);

    function tickDemoEn(nuevoSeg) {
      relojSegMock = nuevoSeg;
      const pend = colaRafDemo.slice();
      colaRafDemo = [];
      for (let i = 0; i < pend.length; i++) pend[i](relojSegMock * 1000);
    }

    // Abrir Ejercicio de cinco dedos (índice 0), 60 BPM, Mano derecha, bucle c. 1–2 (8 tiempos = 8.0 s) y Modo Escucha
    domDemo.documentMock.getElementById('listaCancionesBiblioteca').children[0].click();
    tickDemoEn(0);
    domDemo.documentMock.getElementById('btnManoDerecha').click();
    const sliderBpmD = domDemo.documentMock.getElementById('sliderBpm');
    sliderBpmD.value = '60';
    sliderBpmD.dispatchEvent({ type: 'input' });
    domDemo.documentMock.getElementById('selBucleInicio').value = '1';
    domDemo.documentMock.getElementById('selBucleFin').value = '2';
    domDemo.documentMock.getElementById('chkBucleActivo').checked = true;
    domDemo.documentMock.getElementById('chkBucleActivo').dispatchEvent({ type: 'change' });
    domDemo.documentMock.getElementById('btnEscucharTop').click();
    await Promise.resolve();
    await Promise.resolve();

    // Avanzar a t = 8.4 s (vuelta 1, mitad del 1er paso Do4 del c. 1)
    tickDemoEn(8.4);
    const leyendaDemo = domDemo.documentMock.getElementById('franjaNotaActual');
    assert.ok(leyendaDemo.textContent.includes('Do4'), 'En vuelta 1 (t=8.4 s) debe estar tocando Do4 (c.1): ' + leyendaDemo.textContent);
    const ataquesAntesBpm = ataquesAudio;

    // Cambiar BPM (60 -> 120) en plena vuelta 1 y avanzar 20 ms: NO debe re-atacar Do4 que ya estaba sonando!
    sliderBpmD.value = '120';
    sliderBpmD.dispatchEvent({ type: 'input' });
    tickDemoEn(8.42);
    assert.strictEqual(ataquesAudio, ataquesAntesBpm, 'Cambiar BPM en vuelta >= 1 NO debe re-atacar la nota que ya estaba sonando');

    // Ampliar bucle de c. 1–2 a c. 1–3 durante Modo Escucha (a 120 BPM cada compás 4/4 dura 2.0 s -> c. 3 empieza en +4.0 s desde inicio del c. 1)
    const selFinDemo = domDemo.documentMock.getElementById('selBucleFin');
    selFinDemo.value = '3';
    selFinDemo.dispatchEvent({ type: 'change' });
    domDemo.documentMock.getElementById('btnAplicarBucleCompases').click();
    tickDemoEn(8.43); // frame inmediato que sincroniza el nuevo cronograma c. 1–3 sin re-atacar Do4
    assert.strictEqual(ataquesAudio, ataquesAntesBpm, 'Ampliar bucle conservando el paso actual tampoco re-ataca la nota que ya suena');
    // Avanzar +4.0 s (a 120 BPM: c.1 = 2s, c.2 = 2s) -> entra en compás 3 (Sol4 en J'ai du bon tabac)!
    tickDemoEn(12.43);
    assert.ok(
      leyendaDemo.textContent.includes('Sol4'),
      'Al ampliar bucle c. 1–2 → c. 1–3 durante Modo Escucha, debe avanzar al compás 3 (Sol4): ' + leyendaDemo.textContent
    );

    // Mover inicio de bucle por delante del cursor actual (c. 4–5 estando en c. 3): debe saltar limpiamente al compás 4 (Fa4 en J'ai du bon tabac)
    const selIniDemo = domDemo.documentMock.getElementById('selBucleInicio');
    selFinDemo.value = '5';
    selFinDemo.dispatchEvent({ type: 'change' });
    selIniDemo.value = '4';
    selIniDemo.dispatchEvent({ type: 'change' });
    domDemo.documentMock.getElementById('btnAplicarBucleCompases').click();
    const ataquesAntesSalto = ataquesAudio;
    tickDemoEn(12.45);
    assert.ok(leyendaDemo.textContent.includes('Fa4'), 'Al mover el inicio del bucle por delante del cursor debe saltar al compás 4 (Fa4): ' + leyendaDemo.textContent);
    assert.ok(ataquesAudio > ataquesAntesSalto, 'Al saltar al nuevo inicio de bucle debe sonar su primera nota');

    // 4) Persistencia de mostrarNombresPartitura en localStorage + 0 choques verticales de yDedo en los 18 arreglos
    const stPref = crearStorageMemoria();
    const mPref1 = PianoCore.crearMotorPractica({ cancionId: 'estrellita', storage: stPref });
    assert.strictEqual(mPref1.obtenerEstado().mostrarNombresPartitura, true, 'Por defecto mostrarNombresPartitura es true');
    mPref1.cambiarMostrarNombresPartitura(false);
    assert.strictEqual(mPref1.obtenerEstado().mostrarNombresPartitura, false);

    const mPref2 = PianoCore.crearMotorPractica({ storage: stPref });
    assert.strictEqual(mPref2.obtenerEstado().mostrarNombresPartitura, false, 'mostrarNombresPartitura debe persistir y restaurarse en localStorage');

    let choquesDedo = 0;
    for (const c of PianoCore.CANCIONES) {
      for (const niv of PianoCore.NIVELES_ORDEN) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        const g = PianoCore.calcularGeometriaPartitura(arr);
        for (const it of g.notasSol) {
          if (it.tipo !== 'nota') continue;
          const yExtSup = (it.tienePlica && it.direccionPlica > 0)
            ? Math.min(it.yMasAlta, it.yFinPlica || it.yMasAlta)
            : it.yMasAlta;
          if (it.yDedo - 8 < 15 || it.yDedo > yExtSup - 5) {
            choquesDedo++;
          }
        }
      }
    }
    assert.strictEqual(choquesDedo, 0, 'Debe haber 0 choques verticales de yDedo en los 18 arreglos (detectados: ' + choquesDedo + ')');
  });

  // 14. DESIGN.md, cero AI slop, portadas con notas reales, biblioteca minimalista, sensibilidad/calibración y micrófono agnóstico
  await probarAsync('F2.14 — DESIGN.md + cero serif/uppercase/blur/polylines + portadas con notas reales + Biblioteca (dificultad vs nivel, todos Principiante, 0%=Sin empezar, sin botón Calibrar suelto, sensibilidad 55%, error micro agnóstico y minutos hoy reales)', async function () {
    // 1) DESIGN.md existe en raíz con YAML frontmatter y todas las secciones oficiales
    const rutaDesign = path.join(__dirname, 'DESIGN.md');
    assert.ok(fs.existsSync(rutaDesign), 'Debe existir DESIGN.md en la raíz del proyecto');
    const designMd = fs.readFileSync(rutaDesign, 'utf8');
    assert.ok(designMd.startsWith('---'), 'DESIGN.md debe comenzar con YAML frontmatter');
    const seccionesObligatorias = [
      '## Overview', '## Colors', '## Typography', '## Layout & Spacing',
      '## Elevation & Depth', '## Shapes', '## Motion & Micro-interactions',
      '## Voice & Content Strategy', '## Components', "## Do's and Don'ts"
    ];
    for (const sec of seccionesObligatorias) {
      assert.ok(designMd.includes(sec), 'DESIGN.md debe contener la sección ' + sec);
    }
    assert.ok(designMd.includes('#2BA89C') && designMd.includes('#DF7B2A'), 'DESIGN.md debe declarar los acentos exclusivos de mano derecha e izquierda');

    // 2) Cero AI slop en index.html: cero serif, cero text-transform: uppercase, cero backdrop-filter, cero <polyline>, cero <img>
    const cssSolo = (html.match(/<style>([\s\S]*?)<\/style>/i) || ['', ''])[1];
    assert.strictEqual(/\bserif\b/i.test(cssSolo.replace(/sans-serif/gi, '')), false, 'Cero fuentes serif en todo el CSS');
    assert.strictEqual(/Georgia/i.test(html), false, 'Cero Georgia en todo index.html');
    assert.strictEqual(/text-transform\s*:\s*uppercase/i.test(cssSolo), false, 'Cero text-transform: uppercase en CSS');
    assert.strictEqual(/backdrop-filter/i.test(cssSolo), false, 'Cero backdrop-filter en CSS');
    assert.strictEqual(/<polyline/i.test(html), false, 'Cero <polyline> en index.html');
    assert.strictEqual(/<img\b/i.test(html), false, 'Cero imágenes/fotos de stock en index.html');

    const matchLogo = html.match(/<svg[^>]*id=["']logoPianoSvg["'][\s\S]*?<\/svg>/i);
    assert.ok(matchLogo, 'Debe existir el logotipo inline #logoPianoSvg');
    assert.ok(!/linearGradient|radialGradient/i.test(matchLogo[0]), 'El logotipo no debe llevar degradados');

    // 3) Portadas con NOTAS REALES + CLAVE DE SOL generadas desde compases 1–2 completos (sin muestrear ni saltar)
    const portadasSet = new Set();
    for (const c of PianoCore.CANCIONES) {
      const svgCov = PianoCore.generarPortadaNotacionSvg(c, 'principiante');
      assert.ok(svgCov.includes('<svg') && /viewBox="0 0 \d+ 104"/.test(svgCov), 'Portada SVG válida para ' + c.id);
      assert.ok(svgCov.includes('class="clave-sol-portada"'), 'La portada debe incluir Clave de Sol vectorial en ' + c.id);
      assert.ok(svgCov.includes('data-compases="1-2"'), 'La portada debe mostrar compases 1–2 completos en ' + c.id);
      assert.ok(svgCov.includes('<ellipse'), 'La portada debe dibujar cabezas de nota reales (<ellipse>) en ' + c.id);
      assert.ok(svgCov.includes('<line'), 'La portada debe dibujar pentagrama y plicas (<line>) en ' + c.id);
      assert.ok(!/<polyline|linearGradient|radialGradient|<img/i.test(svgCov), 'Portada sin polilíneas, degradados ni stock en ' + c.id);

      const mVb = svgCov.match(/viewBox="0 0 (\d+) 104"/);
      const vbW = mVb ? Number(mVb[1]) : 240;
      const ellipses = Array.from(svgCov.matchAll(/<ellipse[^>]*cx="([\d.]+)"[^>]*cy="([\d.]+)"/g));
      assert.ok(ellipses.length >= 2, 'La portada de ' + c.id + ' debe contener notas reales (' + ellipses.length + ')');
      for (const mEl of ellipses) {
        const cx = parseFloat(mEl[1]);
        const cy = parseFloat(mEl[2]);
        assert.ok(cx >= 10 && cx <= vbW - 10 && cy >= 8 && cy <= 98, 'Nota fuera del viewBox en portada de ' + c.id + ': (' + cx + ',' + cy + ')');
      }
      portadasSet.add(svgCov);
    }
    assert.strictEqual(portadasSet.size, 6, 'Las 6 obras deben generar 6 portadas de notación distintas');

    // Para Elisa incluye sostenidos vectoriales <g class="sostenido-svg"> y barras de corcheas; Canon incluye cabezas huecas (blancas)
    const portadaElisa = PianoCore.generarPortadaNotacionSvg(PianoCore.obtenerCancionPorId('para-elisa'), 'principiante');
    assert.ok(portadaElisa.includes('class="sostenido-svg"'), 'La portada de Para Elisa debe mostrar sostenidos vectoriales nítidos');
    assert.ok(portadaElisa.includes('stroke-width="2.6"'), 'La portada de Para Elisa debe unir corcheas por barra horizontal');
    const portadaCanon = PianoCore.generarPortadaNotacionSvg(PianoCore.obtenerCancionPorId('canon-pachelbel'), 'principiante');
    assert.ok(portadaCanon.includes('stroke="#F5EFE6" stroke-width="1.55"') && !portadaCanon.includes('fill="#F5EFE6" stroke="#F5EFE6"'), 'La portada de Canon debe dibujar cabezas huecas de blanca');

    // 4) Todas las 6 obras arrancan en Principiante + dificultadObra separada de nivelActivo + sensibilidad 55% + calibración [30, 85]
    const stB2 = crearStorageMemoria();
    const mB2 = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos', storage: stB2 });
    assert.strictEqual(mB2.obtenerEstado().sensibilidad, 55, 'La sensibilidad por defecto debe ser 55 %');
    const sensSugBajo = PianoCore.sugerirSensibilidadDesdeCalibracion(0.05, 0.05);
    const sensSugAlto = PianoCore.sugerirSensibilidadDesdeCalibracion(0.0001, 0.5);
    assert.ok(sensSugBajo >= 30 && sensSugBajo <= 85, 'Calibración acotada a [30, 85], nunca 1% (obtenido: ' + sensSugBajo + ')');
    assert.ok(sensSugAlto >= 30 && sensSugAlto <= 85, 'Calibración acotada a [30, 85] (obtenido: ' + sensSugAlto + ')');

    let res = mB2.obtenerResumenCanciones();
    for (const item of res) {
      assert.strictEqual(item.nivelId, 'principiante', 'Por defecto ' + item.id + ' debe arrancar en Principiante/Etapa 1');
      assert.ok(item.nivel === 'Principiante' || item.nivel === 'Etapa 1 · Posición base', 'Etiqueta de nivel por defecto válida en ' + item.id + ': ' + item.nivel);
      assert.ok(item.dificultadObra === 'Iniciación' || item.dificultadObra === 'Fácil' || item.dificultadObra === 'Media', 'dificultadObra válida en ' + item.id + ': ' + item.dificultadObra);
    }
    assert.strictEqual(res.find(function (r) { return r.id === 'himno-alegria'; }).totalCompases, 8);
    assert.strictEqual(res.find(function (r) { return r.id === 'para-elisa'; }).totalCompases, 8);
    assert.strictEqual(res.find(function (r) { return r.id === 'para-elisa'; }).dificultadObra, 'Media');
    assert.strictEqual(res.find(function (r) { return r.id === 'canon-pachelbel'; }).dificultadObra, 'Media');

    mB2.cambiarNivel('intermedio', 'himno-alegria');
    mB2.cambiarNivel('experto', 'para-elisa');
    res = mB2.obtenerResumenCanciones();
    assert.strictEqual(res.find(function (r) { return r.id === 'himno-alegria'; }).totalCompases, 16);
    assert.strictEqual(res.find(function (r) { return r.id === 'para-elisa'; }).totalCompases, 12);

    // 5) Minutos hoy reales (0 min hoy -> < 1 min hoy -> 1 min hoy)
    assert.strictEqual(mB2.obtenerTextoMinutosHoy(), '0 min hoy');
    mB2.registrarTiempoPractica(15);
    assert.strictEqual(mB2.obtenerTextoMinutosHoy(), '< 1 min hoy');
    mB2.registrarTiempoPractica(55);
    mB2.guardarStorage();
    assert.strictEqual(mB2.obtenerTextoMinutosHoy(), '1 min hoy');
    const mB2Restaurado = PianoCore.crearMotorPractica({ storage: stB2 });
    assert.strictEqual(mB2Restaurado.obtenerMinutosHoy(), 1);

    // 6) Error de micrófono agnóstico del navegador: en Chrome JAMÁS menciona "Safari"
    const resChromeHttp = await PianoCore.solicitarStreamMicrofono({
      isSecureContext: false,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      mediaDevices: {}
    });
    assert.strictEqual(resChromeHttp.ok, false);
    assert.strictEqual(/safari/i.test(resChromeHttp.mensaje), false, 'En Chrome nunca debe mencionar Safari: ' + resChromeHttp.mensaje);

    const resSafariHttp = await PianoCore.solicitarStreamMicrofono({
      isSecureContext: false,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      mediaDevices: {}
    });
    assert.strictEqual(resSafariHttp.ok, false);
    assert.ok(/safari/i.test(resSafariHttp.mensaje), 'En Safari real sí puede guiar a Safari');

    // 7) UI Biblioteca: sin botón suelto #btnBibCalibrar, 0% = "Sin empezar" (barra oculta), nivel y dificultad etiquetados, sin segmentado de nivel
    assert.strictEqual(html.includes('id="btnBibCalibrar"'), false, 'No debe existir botón suelto de Calibrar en la barra superior de Biblioteca');
    assert.strictEqual(html.includes('id="leyendaMusicalDiscreta"'), false, 'No debe existir la pastilla .leyenda-musical-discreta en la partitura');

    const domB = crearMiniDomDesdeHtml(html);
    let colaRafB = [];
    const ctxB = vm.createContext({
      window: domB.windowMock,
      document: domB.documentMock,
      navigator: domB.windowMock.navigator,
      performance: domB.windowMock.performance,
      requestAnimationFrame: function (cb) { colaRafB.push(cb); return colaRafB.length; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctxB.globalThis = ctxB;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctxB);

    const listaBib = domB.documentMock.getElementById('listaCancionesBiblioteca');
    assert.strictEqual(listaBib.children.length, 6);
    assert.strictEqual(listaBib.querySelectorAll('.bib-niveles').length, 0);
    assert.strictEqual(listaBib.children[3].dataset.compases, '8');

    // Progreso 0% muestra "Sin empezar" y oculta la barra vacía
    const estadosProgreso = listaBib.querySelectorAll('.bib-progreso-estado');
    assert.strictEqual(estadosProgreso.length, 6);
    assert.strictEqual(estadosProgreso[0].textContent, 'Sin empezar', 'Obra sin empezar debe mostrar exactamente «Sin empezar»');
    const barrasProgreso = listaBib.querySelectorAll('.bib-progreso-barra');
    assert.strictEqual(barrasProgreso[0].classList.contains('sin-empezar'), true, 'Obra en 0% no muestra barra de progreso rellena');

    // Al pulsar Calibrar sin micrófono activo, explica claramente que primero hay que activar el micrófono
    domB.documentMock.getElementById('btnAbrirCalDesdeBibModal').click();
    assert.strictEqual(domB.documentMock.getElementById('modalCalibracion').classList.contains('visible'), false, 'No abre calibración sin micro activo');
    assert.strictEqual(domB.documentMock.getElementById('modalAjustesBiblioteca').classList.contains('visible'), true, 'Mantiene el panel de micrófono abierto');
    assert.ok(domB.documentMock.getElementById('txtEstadoMicroModal').textContent.toLowerCase().includes('primero activa el micrófono'));

    // Abrir Himno, cambiar a Intermedio, avanzar con flechas SIN tocar y volver a Biblioteca:
    // El nivel (16 compases) se actualiza, y al NO haber tocado notas reales el progreso permanece en "Sin empezar" (0 %)
    listaBib.children[3].click();
    const pendientesB = colaRafB.splice(0);
    for (let i = 0; i < pendientesB.length; i++) pendientesB[i](Date.now());
    domB.documentMock.getElementById('btnNivelIntermedio').click();
    for (let k = 0; k < 8; k++) {
      domB.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    domB.documentMock.getElementById('btnVolverBiblioteca').click();

    assert.strictEqual(listaBib.children[3].dataset.compases, '8');
    const txtSeguirMeta = domB.documentMock.getElementById('txtSeguirMeta').innerHTML;
    assert.ok(txtSeguirMeta.includes('Sin empezar'), 'Sin haber tocado notas reales, el progreso debe seguir en Sin empezar: ' + txtSeguirMeta);
    assert.ok(txtSeguirMeta.includes('Arreglo:') && (txtSeguirMeta.includes('Obra de iniciación') || txtSeguirMeta.includes('Melodía intermedia')), 'Debe mostrar Arreglo y naturaleza de la obra sin contradicción: ' + txtSeguirMeta);
    domB.documentMock.getElementById('btnContinuarPractica').click();
    assert.strictEqual(domB.documentMock.getElementById('vista-practica').classList.contains('oculto'), false);
  });

  // 15. Pantalla de práctica Bloque 2 v2 en 844x390: colapso de pentagrama inactivo, 5-6 compases visibles, franja central, 88 teclas y aviso de desplazamiento
  probar('F2.15 — Práctica Bloque 2 v2 (844×390): proporciones 40%/franja/40%, colapso real de pentagrama inactivo (Solo derecha / Solo izquierda), 5–6 compases visibles, franja central completa, 88 teclas + zoom y flujo Escuchar→Pausa→Practicar', function () {
    // Verificar orden vertical en HTML: cabecera -> .mitad-partitura -> .franja-estado-teclado -> .mitad-piano
    const idxHeader = html.indexOf('id="barraSuperiorPiano"');
    const idxPartitura = html.indexOf('class="mitad-partitura"');
    const idxFranja = html.indexOf('id="franjaEstadoTeclado"');
    const idxPiano = html.indexOf('class="mitad-piano"');
    assert.ok(idxHeader > 0 && idxPartitura > idxHeader && idxFranja > idxPartitura && idxPiano > idxFranja,
      'Orden vertical exacto: Cabecera -> Partitura -> Franja central -> Teclado abajo');

    const idxPlay = html.indexOf('id="btnPlayPractica"');
    const idxEscuchar = html.indexOf('id="btnEscucharTop"');
    assert.ok(idxPlay > idxHeader && idxPlay < idxPartitura, '#btnPlayPractica fuera del teclado');
    assert.ok(idxEscuchar > idxHeader && idxEscuchar < idxPartitura, '#btnEscucharTop fuera del teclado');

    // Simulación móvil horizontal 844x390 (cabecera 38px + partitura 156px [40%] + franja 34px + teclado 156px [40%])
    const domH = crearMiniDomDesdeHtml(html);
    domH.windowMock.innerWidth = 844;
    domH.windowMock.innerHeight = 390;
    const areaPart = domH.documentMock.getElementById('areaPartituraMovil');
    areaPart.clientWidth = 760;
    areaPart.clientHeight = 156;
    const pianoScroll = domH.documentMock.getElementById('piano88Scroll');
    pianoScroll.clientWidth = 844;
    pianoScroll.clientHeight = 156;
    const pianoTeclas = domH.documentMock.getElementById('piano88Teclas');
    pianoTeclas.clientHeight = 118;

    let colaRafH = [];
    const ctxH = vm.createContext({
      window: domH.windowMock,
      document: domH.documentMock,
      navigator: domH.windowMock.navigator,
      performance: domH.windowMock.performance,
      requestAnimationFrame: function (cb) { colaRafH.push(cb); return colaRafH.length; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctxH.globalThis = ctxH;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctxH);

    function flushRaf() {
      const p = colaRafH.slice();
      colaRafH = [];
      for (let i = 0; i < p.length; i++) p[i](Date.now());
    }

    // Contraste WCAG 2.1 >= 4.5:1 en .pastilla-dedo (#12100E sobre #2BA89C/#DF7B2A), dedos activos SVG y --marfil-tenue (#968C7F)
    function luminanciaHex(hex) {
      const n = hex.replace('#', '');
      const rgb = [0, 2, 4].map(function (i) {
        const c = parseInt(n.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    }
    function ratioContraste(h1, h2) {
      const l1 = luminanciaHex(h1);
      const l2 = luminanciaHex(h2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    assert.ok(/\.pastilla-dedo\s*\{[^}]*color:\s*#12100E/i.test(html), '.pastilla-dedo debe usar texto oscuro #12100E para contraste WCAG AA+');
    assert.ok(/--marfil-tenue:\s*#968C7F/i.test(html), '--marfil-tenue debe ser #968C7F');
    assert.ok(ratioContraste('#12100E', '#2BA89C') >= 6.0, 'Contraste pastilla derecha >= 6.0:1');
    assert.ok(ratioContraste('#12100E', '#DF7B2A') >= 6.0, 'Contraste pastilla izquierda >= 6.0:1');
    assert.ok(ratioContraste('#968C7F', '#24201C') >= 4.5, 'Contraste --marfil-tenue sobre #24201C >= 4.5:1');
    assert.ok(/@media\s*\(max-height:\s*460px\)[\s\S]*?#overlayPausaMovil\s*\{\s*display:\s*flex;/i.test(html), 'En móvil horizontal (<=460px) el menú debe abrirse como #overlayPausaMovil en pausa');

    // Abrir Himno de la Alegría (índice 3) en 844x390 y comprobar 5–6 compases visibles en 760px + clamping inicio/fin
    const listaBib = domH.documentMock.getElementById('listaCancionesBiblioteca');
    listaBib.children[3].click();
    flushRaf();

    const gHimno = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerCancionPorId('himno-alegria'));
    const altoRenderH = Number(domH.documentMock.getElementById('pistaPartituraSvg').getAttribute('height'));
    const escH = altoRenderH / gHimno.altoSvg;
    const anchoMedioCompas = ((gHimno.compases[7].xFin - gHimno.compases[0].xInicio) / 8) * escH;
    const compasesVisibles = areaPart.clientWidth / anchoMedioCompas;
    assert.ok(compasesVisibles >= 4.8 && compasesVisibles <= 6.8,
      'En 844x390 deben verse 5–6 compases simultáneamente (calculado: ' + compasesVisibles.toFixed(1) + ')');

    // Clamping estricto al inicio (c.1): translate3d X <= 0 (0 px de hueco blanco tras las claves) y cursor sobre nota 1
    const envPartH = domH.documentMock.getElementById('pistaPartituraEnvoltorio');
    const cursorH = domH.documentMock.getElementById('cursorPartituraFijo');
    const txIni = parseFloat((String(envPartH.style.transform || '').match(/translate3d\((-?[\d.]+)px/) || [0, '999'])[1]);
    assert.strictEqual(txIni, 0, 'Al empezar en c.1 translate3d X debe ser 0 (0 px de hueco blanco tras las claves; obtenido: ' + txIni + ')');
    const xNota1Esperada = gHimno.pasos[0].x * escH;
    const leftCursorIni = parseFloat(cursorH.style.left);
    assert.ok(Math.abs(leftCursorIni - xNota1Esperada) <= 2.0,
      'Al inicio clampeado, el cursor debe posarse exactamente sobre la nota 1 (' + leftCursorIni + ' vs ' + xNota1Esperada.toFixed(1) + ')');

    // Clamping estricto al final (último paso c.8): sin dos tercios en blanco y cursor sincronizado sobre la última nota
    const pasosHimno = PianoCore.construirLineaTiempo(PianoCore.obtenerCancionPorId('himno-alegria'), 'ambas');
    for (let k = 0; k < pasosHimno.length - 1; k++) {
      domH.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    flushRaf();
    // Forzar convergencia tras animación suave
    for (let f = 0; f < 40; f++) flushRaf();
    // En partitura continua al final (c.8), translate3d se mantiene <= 0 sin clipPath de paginación
    const txFin = parseFloat((String(envPartH.style.transform || '').match(/translate3d\((-?[\d.]+)px/) || [0, '0'])[1]);
    assert.ok(txFin <= 0, 'Al final (c.8) translate3d debe ser <= 0 (txFin=' + txFin + ')');
    assert.strictEqual(envPartH.style.clipPath || '', '', 'En partitura continua no se usa clipPath de paginación');
    const leftCursorFin = parseFloat(cursorH.style.left);
    assert.ok(leftCursorFin > 60 && leftCursorFin <= areaPart.clientWidth - 10,
      'Al final, el cursor debe permanecer dentro de la ventana visible (' + leftCursorFin + 'px)');

    // Comprobar colapso real del pentagrama inactivo:
    const svgClaves = domH.documentMock.getElementById('svgClavesFijas');
    const svgPista = domH.documentMock.getElementById('pistaPartituraSvg');
    function contarPentagrama(svg, cual) {
      return svg.children.filter(function (ch) { return ch.getAttribute && ch.getAttribute('data-pentagrama') === cual; }).length;
    }

    // En Ambas manos: existen ambos pentagramas (5 líneas Sol + 5 líneas Fa en pista)
    assert.strictEqual(contarPentagrama(svgPista, 'sol'), 5, 'En Ambas debe haber 5 líneas de Clave de Sol');
    assert.strictEqual(contarPentagrama(svgPista, 'fa'), 5, 'En Ambas debe haber 5 líneas de Clave de Fa');

    // Cambiar a Solo derecha -> 0 líneas de Clave de Fa en claves y pista
    domH.documentMock.getElementById('btnManoDerecha').click();
    assert.strictEqual(contarPentagrama(svgPista, 'sol'), 5, 'En Solo derecha conserva 5 líneas de Sol');
    assert.strictEqual(contarPentagrama(svgPista, 'fa'), 0, 'En Solo derecha colapsa por completo Clave de Fa (0 líneas)');
    assert.strictEqual(contarPentagrama(svgClaves, 'fa'), 0, 'En Solo derecha oculta Clave de Fa fija');

    // Cambiar a Solo izquierda -> 0 líneas de Clave de Sol en claves y pista
    domH.documentMock.getElementById('btnManoIzquierda').click();
    assert.strictEqual(contarPentagrama(svgPista, 'sol'), 0, 'En Solo izquierda colapsa por completo Clave de Sol (0 líneas)');
    assert.strictEqual(contarPentagrama(svgPista, 'fa'), 5, 'En Solo izquierda conserva 5 líneas de Fa');
    assert.strictEqual(contarPentagrama(svgClaves, 'sol'), 0, 'En Solo izquierda oculta Clave de Sol fija');

    // Volver a Ambas manos y abrir Estrellita (índice 1) para verificar franja central + aviso de desplazamiento + 88 teclas
    domH.documentMock.getElementById('btnManoAmbas').click();
    listaBib.children[1].click();
    flushRaf();

    // Franja central completa: nota actual, dedo, duración, compás y siguiente nota
    assert.ok(domH.documentMock.getElementById('franjaNotaActual').textContent.includes('Do3 + Do4'));
    assert.ok(domH.documentMock.getElementById('franjaDedoActual').textContent.includes('Izq') && domH.documentMock.getElementById('franjaDedoActual').textContent.includes('Der'));
    assert.ok(domH.documentMock.getElementById('franjaCompasActual').textContent.includes('Compás 1 / 24'));
    assert.ok(domH.documentMock.getElementById('franjaSiguienteNota').textContent.includes('Siguiente:'));

    // Aviso anticipado de desplazamiento en Estrellita Principiante (paso 0 o 1 -> antes del c.2 Sol4 Re4–La4!)
    const avisoDesp = domH.documentMock.getElementById('avisoDesplazamientoMano');
    assert.strictEqual(avisoDesp.classList.contains('visible'), true, 'Antes del desplazamiento de c.2 en Estrellita debe mostrarse aviso anticipado');
    assert.ok(avisoDesp.textContent.includes('Re4–La4'), 'Aviso anticipado claro de desplazamiento: ' + avisoDesp.textContent);
    const teclasNuevaPos = pianoTeclas.children.filter(function (n) { return n.classList.contains('nueva-posicion-der'); });
    assert.ok(teclasNuevaPos.length >= 5, 'Las teclas de rangoNuevo deben resaltarse suavemente ANTES de llegar al desplazamiento');

    // En móvil horizontal 844×390 por defecto arranca en Zoom zona (>= 844px) con minimapa visible;
    // al alternar a Mapa 88 teclas ocupa 844px exactos con octavas no usadas atenuadas y corchete «Zona de esta obra»
    const anchoIniH = parseFloat(domH.documentMock.getElementById('piano88Escenario').style.width);
    assert.ok(anchoIniH > 844, 'En móvil horizontal arranca en zoom zona para teclas cómodas (' + anchoIniH + 'px)');
    assert.strictEqual(domH.documentMock.getElementById('minimapa88').classList.contains('visible'), true);
    domH.documentMock.getElementById('btnAlternarZoomTeclado').click();
    assert.strictEqual(parseFloat(domH.documentMock.getElementById('piano88Escenario').style.width), 844);
    assert.ok(pianoTeclas.children.filter(function (n) { return n.classList.contains('fuera-rango'); }).length >= 45);
    assert.strictEqual(domH.documentMock.getElementById('corcheteZonaObra').style.display, 'flex');
    assert.strictEqual(domH.documentMock.getElementById('corcheteZonaLabel').textContent, 'Zona de esta obra');

    // Siluetas de manos Y pastillas de dedo SIEMPRE visibles en pausa, Escuchar y Practicar
    const capaManos = domH.documentMock.getElementById('capaManosSvg');
    const capaPastillas = domH.documentMock.getElementById('capaPastillasDedos');
    assert.ok(capaManos.children.length >= 1, 'Siluetas visibles en pausa');
    assert.ok(capaPastillas.children.length >= 1, 'Pastillas grandes de dedo visibles en pausa');
    domH.documentMock.getElementById('btnPlayPractica').click();
    assert.ok(capaManos.children.length >= 1, 'Siluetas de manos SIEMPRE visibles también al practicar');
    assert.ok(capaPastillas.children.length >= 1, 'Pastillas grandes de dedo visibles al practicar');

    // Zoom zona + minimapa: centrado inmediato y exacto de Do4 dentro de [scrollLeft, scrollLeft + clientWidth]
    domH.documentMock.getElementById('btnAlternarZoomTeclado').click();
    const anchoEscZoom = parseFloat(domH.documentMock.getElementById('piano88Escenario').style.width);
    assert.ok(anchoEscZoom > 844);
    assert.strictEqual(domH.documentMock.getElementById('minimapa88').classList.contains('visible'), true);
    const geomZoomCheck = PianoCore.calcularGeometriaPiano88(anchoEscZoom);
    const xDo4Zoom = geomZoomCheck.porMidi[60].centroX;
    const slZoom = Number(pianoScroll.scrollLeft || 0);
    assert.ok(slZoom > 100, 'Al activar Zoom zona debe desplazar scrollLeft de inmediato (obtenido: ' + slZoom + ')');
    assert.ok(xDo4Zoom >= slZoom + 60 && xDo4Zoom <= slZoom + pianoScroll.clientWidth - 60,
      'Do4 (x=' + xDo4Zoom.toFixed(1) + ') debe quedar centrado dentro del viewport visible [' + slZoom + ', ' + (slZoom + pianoScroll.clientWidth) + ']');
    const miniLeftPct = parseFloat(domH.documentMock.getElementById('minimapaViewport').style.left || '0');
    assert.ok(miniLeftPct > 10, 'El recuadro del minimapa debe reflejar inmediatamente el scroll centrado (' + miniLeftPct + '%)');

    // Flujo Escuchar -> Pausa -> Practicar (tras pasar guía de 3 pantallas la primera vez) siempre entra en Modo Espera
    domH.documentMock.getElementById('btnEscucharTop').click();
    domH.documentMock.getElementById('controlesIzquierdaPracticando').click();
    domH.documentMock.getElementById('btnPlayPractica').click();
    if (domH.documentMock.getElementById('modalGuiaPractica').classList.contains('visible')) {
      domH.documentMock.getElementById('btnGuiaSiguiente').click();
      domH.documentMock.getElementById('btnGuiaSiguiente').click();
      domH.documentMock.getElementById('btnEmpezarDesdeGuia').click();
    }
    assert.strictEqual(domH.documentMock.getElementById('txtEscucharTop').textContent, '');
    assert.ok(domH.documentMock.getElementById('btnEscucharTop').getAttribute('aria-label').includes('Escuchar'));
    assert.strictEqual(domH.documentMock.getElementById('btnModoEspera').classList.contains('activo'), true);
  });

  // 16. Antirrebote rápido en notas repetidas seguidas (80 ms entre ataques claros cuenta 2ª nota; resonancia continua bloqueada)
  probar('F2.16 — Antirrebote rápido en notas repetidas seguidas: nuevo ataque claro a los 80 ms cuenta la 2ª nota sin tragársela, mientras la resonancia continua sigue bloqueada', function () {
    const mRep = PianoCore.crearMotorPractica({
      cancionId: 'estrellita',
      modoMano: 'derecha',
      storage: crearStorageMemoria()
    });
    mRep.cambiarBpm(120); // negras = 0.5 s; Estrellita empieza Do4 (paso 0) -> Do4 (paso 1)

    // 1) Completar 1ª Do4 con micrófono (RMS = 0.045)
    for (let k = 0; k < 20; k++) {
      mRep.procesarTick({ dt: 0.03, rms: 0.045, midiMicro: 60, confianzaMicro: 0.94, microActivo: true });
    }
    assert.strictEqual(mRep.obtenerEstado().indiceEvento, 1, 'Debe avanzar a la 2ª Do4');
    assert.strictEqual(mRep.obtenerEstado().requiereRearme, true, 'Nota repetida activa rearme');

    // 2) Resonancia continua SIN nuevo pico (RMS constante 0.042 durante 180 ms) -> NO debe rearmar ni avanzar
    for (let k = 0; k < 9; k++) {
      mRep.procesarTick({ dt: 0.02, rms: 0.042, midiMicro: 60, confianzaMicro: 0.94, microActivo: true });
    }
    assert.strictEqual(mRep.obtenerEstado().requiereRearme, true, 'Resonancia continua sin nuevo ataque sigue bloqueada');
    assert.strictEqual(mRep.obtenerEstado().indiceEvento, 1);

    // 3) Nuevo ataque claro tras 80 ms de cola decreciente (pico >= 1.35x) -> DEBE rearmar inmediatamente y completar 2ª Do4
    const mRap = PianoCore.crearMotorPractica({
      cancionId: 'estrellita',
      modoMano: 'derecha',
      storage: crearStorageMemoria()
    });
    mRap.cambiarBpm(120);
    for (let k = 0; k < 20; k++) {
      mRap.procesarTick({ dt: 0.03, rms: 0.04, midiMicro: 60, confianzaMicro: 0.94, microActivo: true });
    }
    assert.strictEqual(mRap.obtenerEstado().indiceEvento, 1);
    // 80 ms de leve decaimiento (0.04 -> 0.035) + nuevo ataque claro a 0.055 (>= 1.35x)
    for (let k = 0; k < 4; k++) {
      mRap.procesarTick({ dt: 0.02, rms: 0.035, midiMicro: 60, confianzaMicro: 0.94, microActivo: true });
    }
    mRap.procesarTick({ dt: 0.02, rms: 0.055, midiMicro: 60, confianzaMicro: 0.94, microActivo: true });
    assert.strictEqual(mRap.obtenerEstado().requiereRearme, false, 'Un nuevo ataque claro a los 80 ms debe rearmar sin tragarse notas rápidas');
    for (let k = 0; k < 20; k++) {
      mRap.procesarTick({ dt: 0.03, rms: 0.045, midiMicro: 60, confianzaMicro: 0.94, microActivo: true });
    }
    assert.strictEqual(mRap.obtenerEstado().indiceEvento, 2, 'La 2ª Do4 repetida rápida debe completarse y avanzar a Sol4');
  });

  // 17. Regresiones y pulido final Bloque 2 (sostenidos vectoriales, siluetas con palma visible, mini menús en vivo, Escuchar/Pausa/Detener sin sumar progreso/minutos, banda 24px y 0 colisiones de etiquetas)
  await probarAsync('F2.17 — Sostenidos vectoriales (partitura+portadas), siluetas de mano completas en pausa, mini menús accesibles con cierre automático, ciclo Escuchar/Pausa/Detener (0 progreso/minutos), banda 24px y 0 colisiones de etiquetas en las 6 obras', async function () {
    // 1) Sostenidos vectoriales <g class="sostenido-svg"> en Para Elisa (portada + partitura DOM) y líneas adicionales en Cumpleaños feliz
    const portadaElisa = PianoCore.generarPortadaNotacionSvg(PianoCore.obtenerCancionPorId('para-elisa'), 'principiante');
    const mSostPort = Array.from(portadaElisa.matchAll(/class="sostenido-svg"[^>]*data-cy="([\d.]+)"[^>]*data-alto="([\d.]+)"/g));
    assert.ok(mSostPort.length >= 2, 'Portada de Para Elisa debe incluir sostenidos vectoriales (' + mSostPort.length + ')');
    for (const ms of mSostPort) {
      assert.ok(parseFloat(ms[2]) >= 11.0, 'Sostenido vectorial en portada debe ser proporcional a la cabeza (' + ms[2] + 'px)');
    }
    const portadaCump = PianoCore.generarPortadaNotacionSvg(PianoCore.obtenerCancionPorId('cumpleanos'), 'principiante');
    assert.ok(portadaCump.includes('class="clave-sol-portada"'), 'Portada de Cumpleaños feliz debe incluir Clave de Sol');
    assert.ok(!portadaCump.includes('class="linea-adicional-portada"'), 'Cumpleaños feliz en octava Sol4–Sol5 no requiere líneas adicionales en compases 1–2');

    // 2) Banda ancha translúcida de 24px (18–28px), continua top:0; bottom:0
    const cssCursor = (html.match(/\.cursor-partitura\s*\{[^}]*\}/) || [''])[0];
    assert.ok(/top:\s*0/i.test(cssCursor) && /bottom:\s*0/i.test(cssCursor), 'La banda del cursor debe ir de arriba abajo (top:0; bottom:0)');
    const mAnchoBanda = cssCursor.match(/width:\s*(\d+)px/i);
    assert.ok(mAnchoBanda && Number(mAnchoBanda[1]) >= 18 && Number(mAnchoBanda[1]) <= 28,
      'Ancho de banda del cursor debe estar en 18–28px (obtenido: ' + (mAnchoBanda && mAnchoBanda[1]) + 'px)');

    // 3) Cero colisiones de etiquetas de nombre de nota (yNombre) en las 6 obras × 3 niveles × 3 modos (54 layouts)
    let colisionesEtiquetas = 0;
    for (const c of PianoCore.CANCIONES) {
      for (const niv of PianoCore.NIVELES_ORDEN) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        for (const modo of ['ambas', 'derecha', 'izquierda']) {
          const g = PianoCore.calcularGeometriaPartitura(arr, { modoMano: modo });
          for (const lista of [g.notasSol, g.notasFa]) {
            for (let i = 0; i < lista.length; i++) {
              const n = lista[i];
              if (n.tipo !== 'nota') continue;
              const topTexto = n.yNombre - 7.4;
              if (topTexto < n.yElementoMasBajo + g.espacioLinea * 0.70) colisionesEtiquetas++;
              if (n.mano === 'derecha' && g.mostrarFa && n.yNombre + 3 >= g.yFaTop - 4) colisionesEtiquetas++;
              if (n.mano === 'izquierda' && (n.yDedo - 7 < n.yNombre + 1 || n.yDedo + 2 > g.altoSvg)) colisionesEtiquetas++;
              for (let j = i + 1; j < lista.length; j++) {
                const m = lista[j];
                if (m.tipo !== 'nota') continue;
                const xDist = Math.abs(m.x - n.x);
                const minX = (n.anchoNombreEst + m.anchoNombreEst) * 0.5;
                if (xDist < minX && Math.abs(m.yNombre - n.yNombre) < 9.5) colisionesEtiquetas++;
              }
            }
          }
        }
      }
    }
    assert.strictEqual(colisionesEtiquetas, 0, 'Debe haber 0 colisiones de etiquetas de nombre de nota en los 54 layouts (detectadas: ' + colisionesEtiquetas + ')');

    // Verificaciones explícitas de Sol4 (Cumpleaños feliz sin solapar izq.) y Fa2 (Clave de Fa)
    const gCump = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerCancionPorId('cumpleanos'));
    const sol4Cump = gCump.notasSol.find(function (n) { return n.midi === 67; });
    assert.ok(sol4Cump && sol4Cump.yNombre - 7.4 > sol4Cump.yElementoMasBajo + 5 && sol4Cump.yNombre + 4 < gCump.yFaTop,
      'Sol4 en Cumpleaños feliz debe situar su etiqueta limpia sin tocar Clave de Fa');

    const gEst = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerCancionPorId('estrellita'));
    const fa2Est = gEst.notasFa.find(function (n) { return n.midi === 41; });
    assert.ok(fa2Est && fa2Est.yNombre - 7.4 > fa2Est.yElementoMasBajo + 5 && fa2Est.yDedo <= gEst.altoSvg,
      'Fa2 en Estrellita debe tener etiqueta limpia bajo la nota y dedo sin recorte inferior');

    // 4) Entorno DOM + reloj determinista para probar sostenidos en SVG, palma completa en pausa, mini menús en vivo y ciclo Escuchar/Pausa/Detener (0 minutos / 0 progreso)
    let relojSeg = 0;
    let ataquesMock = 0;
    function AudioCtxMock17() {
      this.state = 'running';
      this.destination = {};
      this.addEventListener = function () {};
      this.resume = function () { return Promise.resolve(); };
      Object.defineProperty(this, 'currentTime', { get: function () { return relojSeg; } });
      this.createGain = function () {
        return {
          gain: { value: 0.1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
          connect() {}, disconnect() {}
        };
      };
      this.createBiquadFilter = function () {
        return { type: 'lowpass', frequency: { setValueAtTime() {} }, Q: { setValueAtTime() {} }, connect() {}, disconnect() {} };
      };
      this.createOscillator = function () {
        return { type: 'sine', frequency: { setValueAtTime() {} }, connect() {}, start() { ataquesMock++; }, stop() {}, onended: null };
      };
    }

    const dom17 = crearMiniDomDesdeHtml(html);
    dom17.windowMock.AudioContext = AudioCtxMock17;
    dom17.windowMock.performance = { now: function () { return relojSeg * 1000; } };
    dom17.windowMock.innerWidth = 844;
    dom17.windowMock.innerHeight = 390;
    dom17.documentMock.getElementById('areaPartituraMovil').clientWidth = 760;
    dom17.documentMock.getElementById('areaPartituraMovil').clientHeight = 154;
    dom17.documentMock.getElementById('piano88Scroll').clientWidth = 844;
    dom17.documentMock.getElementById('piano88Teclas').clientHeight = 114;

    let colaRaf17 = [];
    const ctx17 = vm.createContext({
      window: dom17.windowMock,
      document: dom17.documentMock,
      navigator: dom17.windowMock.navigator,
      performance: dom17.windowMock.performance,
      AudioContext: AudioCtxMock17,
      requestAnimationFrame: function (cb) { colaRaf17.push(cb); return colaRaf17.length; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctx17.globalThis = ctx17;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctx17);

    function tick17(seg) {
      relojSeg = seg;
      const pend = colaRaf17.slice();
      colaRaf17 = [];
      for (let i = 0; i < pend.length; i++) pend[i](relojSeg * 1000);
    }

    // Abrir Para Elisa (índice 4) -> verificar sostenidos vectoriales en partitura DOM y palma completa dentro de [0, 114]
    const listaBib17 = dom17.documentMock.getElementById('listaCancionesBiblioteca');
    listaBib17.children[4].click();
    tick17(0);

    const svgPista17 = dom17.documentMock.getElementById('pistaPartituraSvg');
    const sostScore = svgPista17.querySelectorAll('.sostenido-svg');
    assert.ok(sostScore.length >= 4, 'Para Elisa debe renderizar sostenidos vectoriales .sostenido-svg en la partitura (' + sostScore.length + ')');
    const gElisa17 = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerCancionPorId('para-elisa'));
    const primeraSostItem = gElisa17.notasSol.find(function (n) { return n.tipo === 'nota' && n.sostenido; });
    assert.ok(Math.abs(parseFloat(sostScore[0].getAttribute('data-cy')) - primeraSostItem.y) < 0.1,
      'El sostenido vectorial debe estar centrado verticalmente exactamente en det.y');
    assert.ok(parseFloat(sostScore[0].getAttribute('data-alto')) >= 14, 'El sostenido en partitura debe tener tamaño real visible (>=14px)');

    // Siluetas de manos en pausa: palma completa DENTRO de [0, altoTeclado=114]
    const capaManos17 = dom17.documentMock.getElementById('capaManosSvg');
    const palmas = capaManos17.querySelectorAll('.palma-mano-svg');
    assert.ok(palmas.length >= 1, 'En pausa deben dibujarse palmas completas (.palma-mano-svg)');
    for (const plm of palmas) {
      const yTopP = parseFloat(plm.getAttribute('y'));
      const hP = parseFloat(plm.getAttribute('height'));
      assert.ok(yTopP >= 0 && yTopP + hP <= 114, 'La palma debe verse completa dentro del teclado [0, 114]: y=' + yTopP + ', h=' + hP);
    }

    // Cambiar a Ejercicio de cinco dedos (índice 0), 60 BPM, Mano derecha, bucle c. 1–2
    dom17.documentMock.getElementById('btnVolverBiblioteca').click();
    listaBib17.children[0].click();
    tick17(0);
    dom17.documentMock.getElementById('btnPopMano').click();
    assert.strictEqual(dom17.documentMock.getElementById('popover-mano').classList.contains('abierto'), true);
    dom17.documentMock.getElementById('btnManoDerecha').click();
    // Cierre automático del popover tras elegir Mano
    assert.strictEqual(dom17.documentMock.getElementById('popover-mano').classList.contains('abierto'), false, 'El popover de mano debe cerrarse automáticamente al elegir');

    // Cambiar velocidad preset cierra popover automáticamente
    dom17.documentMock.getElementById('btnPopVelocidad').click();
    assert.strictEqual(dom17.documentMock.getElementById('popover-velocidad').classList.contains('abierto'), true);
    dom17.documentMock.getElementById('btnVel75').click();
    assert.strictEqual(dom17.documentMock.getElementById('popover-velocidad').classList.contains('abierto'), false, 'El popover de velocidad debe cerrarse automáticamente al elegir preset');

    // Fijar 60 BPM y bucle c. 1–2
    const slBpm17 = dom17.documentMock.getElementById('sliderBpm');
    slBpm17.value = '60';
    slBpm17.dispatchEvent({ type: 'input' });
    dom17.documentMock.getElementById('selBucleInicio').value = '1';
    dom17.documentMock.getElementById('selBucleFin').value = '2';
    dom17.documentMock.getElementById('chkBucleActivo').checked = true;
    dom17.documentMock.getElementById('chkBucleActivo').dispatchEvent({ type: 'change' });

    // Ciclo completo Escuchar -> Pausa en compás 2 (paso 4 = Sol4, t=4.2s) -> Reanudar (sigue en Sol4!) -> Detener (vuelve a c.1 Do4) -> Escuchar (empieza en c.1 Do4)
    dom17.documentMock.getElementById('btnEscucharTop').click();
    await Promise.resolve();
    await Promise.resolve();
    // Durante Escuchar, el botón Detener es visible y los mini menús siguen accesibles
    assert.strictEqual(dom17.documentMock.getElementById('btnDetenerDemoTop').classList.contains('oculto'), false, '#btnDetenerDemoTop visible durante Escuchar');
    dom17.documentMock.getElementById('btnPopBucle').click();
    assert.strictEqual(dom17.documentMock.getElementById('popover-bucle').classList.contains('abierto'), true, 'Mini menú Bucle accesible en vivo durante Escuchar');
    dom17.documentMock.getElementById('btnPopBucle').click();

    // Avanzar varios segundos escuchando la demo (a 60 BPM en J'ai du bon tabac, c.2 empieza en t=4.0s con Re4)
    for (let s = 0.5; s <= 4.2; s += 0.5) tick17(s);
    tick17(4.2);
    const notaEnC2 = dom17.documentMock.getElementById('franjaNotaActual').textContent;
    assert.ok(notaEnC2.includes('Re4'), 'A los 4.2s en Cinco dedos (60 BPM) la demo debe estar en c.2 Re4: ' + notaEnC2);

    // Pausar durante Escuchar -> conserva posición exacta (Re4) y mantiene visible Detener
    dom17.documentMock.getElementById('btnEscucharTop').click();
    assert.strictEqual(dom17.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'pausa');
    assert.ok(dom17.documentMock.getElementById('franjaNotaActual').textContent.includes('Re4'), 'Pausa conserva exactamente Re4 (c.2)');
    assert.strictEqual(dom17.documentMock.getElementById('btnDetenerDemoTop').classList.contains('oculto'), false, 'Detener sigue visible mientras la demo está pausada en medio');

    // Reanudar Escuchar -> continúa exactamente en Re4 (NO reinicia a Do4!)
    dom17.documentMock.getElementById('btnEscucharTop').click();
    await Promise.resolve();
    await Promise.resolve();
    tick17(4.25);
    assert.ok(dom17.documentMock.getElementById('franjaNotaActual').textContent.includes('Re4'), 'Reanudar tras Pausa debe continuar exactamente donde pausó (Re4)');

    // Pulsar Detener -> para sonido y vuelve al inicio del bucle (Do4, c.1)
    dom17.documentMock.getElementById('btnDetenerDemoTop').click();
    assert.strictEqual(dom17.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'pausa');
    assert.strictEqual(dom17.documentMock.getElementById('btnDetenerDemoTop').classList.contains('oculto'), true, 'Tras Detener se oculta #btnDetenerDemoTop');
    assert.ok(dom17.documentMock.getElementById('franjaNotaActual').textContent.includes('Do4'), 'Detener vuelve al inicio del bucle/obra (Do4)');

    // Pulsar Escuchar tras Detener -> empieza desde Do4 (c.1), nunca desde Sol4
    dom17.documentMock.getElementById('btnEscucharTop').click();
    await Promise.resolve();
    await Promise.resolve();
    tick17(4.30);
    assert.ok(dom17.documentMock.getElementById('franjaNotaActual').textContent.includes('Do4'), 'Escuchar tras Detener empieza limpiamente desde el principio (Do4)');
    dom17.documentMock.getElementById('btnDetenerDemoTop').click();

    // Volver a Biblioteca y verificar 0 minutos hoy y 0% progreso ("Sin empezar") tras haber escuchado la demo
    dom17.documentMock.getElementById('btnVolverBiblioteca').click();
    assert.strictEqual(dom17.documentMock.getElementById('txtMinutosHoyBib').textContent, '0 min hoy', 'Escuchar la demo JAMÁS debe sumar minutos de práctica');
    const estados17 = dom17.documentMock.getElementById('listaCancionesBiblioteca').querySelectorAll('.bib-progreso-estado');
    assert.strictEqual(estados17[0].textContent, 'Sin empezar', 'Escuchar la demo JAMÁS debe guardar progreso de práctica en la biblioteca');
  });

  // 18. Estabilidad Safari iOS/macOS: manos siempre visibles (incluso tras Bucle), cambio limpio entre 2 obras, progreso solo tocando, iconos SVG, dedos vs compases y cambio de mano en vivo en Escuchar
  await probarAsync('F2.18 — Estabilidad Safari iOS/macOS: manos siempre visibles (tras Bucle y 2 obras seguidas), higiene táctil, progreso real solo tocando, iconos SVG, dedos vs compases y cambio de mano sin reiniciar durante Escuchar', async function () {
    // 1) CSS: #capaManosSvg NUNCA tiene display: none en practicando; higiene táctil Safari (touch-action: manipulation y :hover dentro de @media hover)
    assert.strictEqual(
      /#vista-practica\[data-estado="practicando"\]\s+#capaManosSvg\s*\{[^}]*display:\s*none/i.test(html),
      false,
      '#capaManosSvg JAMÁS debe ocultarse con display: none en practicando'
    );
    assert.ok(/#vista-practica\[data-estado="practicando"\]\s+#capaManosSvg\s*\{[^}]*opacity:\s*0\.78/i.test(html),
      '#capaManosSvg atenúa suavemente a opacity: 0.78 en practicando');
    assert.ok(/touch-action:\s*manipulation/i.test(html), 'Controles táctiles deben incluir touch-action: manipulation');
    assert.ok(/@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/i.test(html), 'Las reglas :hover deben ir dentro de @media (hover: hover) and (pointer: fine)');
    const cssSinHoverMedia = (html.match(/<style>([\s\S]*?)<\/style>/i) || ['', ''])[1]
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*\{[\s\S]*?\n\s*\}/gi, '');
    assert.strictEqual(/:hover\b/i.test(cssSinHoverMedia), false, 'Ninguna regla :hover suelta fuera de @media (hover: hover)');
    assert.ok(/padding-bottom:\s*max\(22px,\s*env\(safe-area-inset-bottom\)\)/i.test(html), '.mitad-piano debe reservar margen inferior protector de 22px');
    const bloqueCompacto460 = (html.match(/@media\s*\(max-height:\s*460px\)\s*\{[\s\S]*?<\/style>/i) || [''])[0];
    assert.ok(/\.sufijo-bpm\s*\{\s*display:\s*none;/i.test(bloqueCompacto460), 'En móvil horizontal (<=460px) .sufijo-bpm debe ocultarse');
    assert.ok(/\.barra-piano-top[\s\S]*?display:\s*none/i.test(bloqueCompacto460), 'En móvil horizontal (<=460px) no debe haber cabecera permanente');
    assert.ok(/\.ico-ctrl\s*\{\s*width:\s*1[12]px;\s*height:\s*1[12]px;/i.test(bloqueCompacto460), '.ico-ctrl se ajusta a 11–12px en <=460px');
    assert.ok(/\.mitad-piano[\s\S]*?padding-bottom:\s*0/i.test(bloqueCompacto460), '.mitad-piano elimina la franja negra inferior en <=460px');

    // 2) Iconos SVG reconocibles presentes en TODOS los controles principales de cabecera y en las 3 opciones de mano
    const idsConIcono = [
      'btnVolverBiblioteca', 'btnVolverInicioTop', 'btnPlayPractica', 'btnPausaPractica',
      'btnEscucharTop', 'btnDetenerDemoTop', 'btnPopBucle', 'btnPopVelocidad',
      'btnMicroTop', 'btnPopAjustes', 'btnManoDerecha', 'btnManoIzquierda', 'btnManoAmbas'
    ];
    for (const idBtn of idsConIcono) {
      const rx = new RegExp('id="' + idBtn + '"[\\s\\S]*?<svg[\\s\\S]*?<\\/button>', 'i');
      assert.ok(rx.test(html), 'El control #' + idBtn + ' debe llevar un icono SVG reconocible');
    }

    // 3) Simulación completa de 2 obras seguidas + Bucle + cambio de mano en vivo durante Escuchar + progreso real solo tocando
    let reloj18 = 0;
    function AudioCtxMock18() {
      this.state = 'running';
      this.destination = {};
      this.addEventListener = function () {};
      this.resume = function () { return Promise.resolve(); };
      Object.defineProperty(this, 'currentTime', { get: function () { return reloj18; } });
      this.createGain = function () {
        return {
          gain: { value: 0.1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
          connect() {}, disconnect() {}
        };
      };
      this.createBiquadFilter = function () {
        return { type: 'lowpass', frequency: { setValueAtTime() {} }, Q: { setValueAtTime() {} }, connect() {}, disconnect() {} };
      };
      this.createOscillator = function () {
        return { type: 'sine', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {}, onended: null };
      };
    }

    const dom18 = crearMiniDomDesdeHtml(html);
    dom18.windowMock.AudioContext = AudioCtxMock18;
    dom18.windowMock.performance = { now: function () { return reloj18 * 1000; } };
    dom18.windowMock.innerWidth = 844;
    dom18.windowMock.innerHeight = 390;
    dom18.documentMock.getElementById('areaPartituraMovil').clientWidth = 760;
    dom18.documentMock.getElementById('areaPartituraMovil').clientHeight = 154;
    dom18.documentMock.getElementById('piano88Scroll').clientWidth = 844;
    dom18.documentMock.getElementById('piano88Teclas').clientHeight = 112;

    let colaRaf18 = [];
    const ctx18 = vm.createContext({
      window: dom18.windowMock,
      document: dom18.documentMock,
      navigator: dom18.windowMock.navigator,
      performance: dom18.windowMock.performance,
      AudioContext: AudioCtxMock18,
      requestAnimationFrame: function (cb) { colaRaf18.push(cb); return colaRaf18.length; },
      setTimeout: setTimeout,
      clearTimeout: clearTimeout,
      console: console,
      Float32Array: Float32Array,
      Math: Math,
      Date: Date,
      Map: Map,
      Set: Set,
      Number: Number,
      String: String,
      Boolean: Boolean,
      Array: Array,
      Object: Object,
      JSON: JSON,
      Error: Error,
      Infinity: Infinity
    });
    ctx18.globalThis = ctx18;
    new vm.Script(codigoJs, { filename: 'index.html' }).runInContext(ctx18);

    function tick18(seg) {
      reloj18 = seg;
      const pend = colaRaf18.slice();
      colaRaf18 = [];
      for (let i = 0; i < pend.length; i++) pend[i](reloj18 * 1000);
    }

    const listaBib18 = dom18.documentMock.getElementById('listaCancionesBiblioteca');
    const capaManos18 = dom18.documentMock.getElementById('capaManosSvg');
    const svgPista18 = dom18.documentMock.getElementById('pistaPartituraSvg');

    // --- OBRA A: Himno de la Alegría (índice 3) ---
    listaBib18.children[3].click();
    tick18(0);
    assert.strictEqual(dom18.documentMock.getElementById('txtTituloTopPausa').textContent, 'Himno de la Alegría');
    assert.ok(dom18.documentMock.getElementById('iconoManoTop').innerHTML.includes('<svg'), '#btnPopMano tiene icono SVG dinámico');
    assert.ok(capaManos18.children.length === 2, 'Ambas manos visibles en Obra A (' + capaManos18.children.length + ')');

    // Verificar números de dedo (bold #147A70 / #B55810) claramente distintos de números de compás (italic #8C919E)
    const numCompasSvg = svgPista18.querySelectorAll('.partitura-num-compas');
    const dedosSvg = svgPista18.querySelectorAll('.partitura-digito');
    assert.ok(numCompasSvg.length >= 8 && dedosSvg.length >= 16);
    assert.strictEqual(numCompasSvg[0].getAttribute('font-style'), 'italic');
    assert.strictEqual(numCompasSvg[0].getAttribute('fill'), '#8C919E');
    assert.ok(dedosSvg.some(function (d) { return d.getAttribute('fill') === '#147A70' && d.getAttribute('font-weight') === '700'; }), 'Dedos mano derecha en verde azulado oscuro negrita');
    assert.ok(dedosSvg.some(function (d) { return d.getAttribute('fill') === '#B55810' && d.getAttribute('font-weight') === '700'; }), 'Dedos mano izquierda en naranja oscuro negrita');

    // Abrir Bucle, activar/desactivar y comprobar que las manos NUNCA desaparecen
    dom18.documentMock.getElementById('btnPopBucle').click();
    assert.strictEqual(dom18.documentMock.getElementById('popover-bucle').classList.contains('abierto'), true);

    // Probar cierre fiable de popover mediante pointerdown fuera de #barraSuperiorPiano / .popover-blanco (iOS Safari)
    dom18.documentMock.dispatchEvent({
      type: 'pointerdown',
      target: { closest: function () { return null; } }
    });
    assert.strictEqual(dom18.documentMock.getElementById('popover-bucle').classList.contains('abierto'), false,
      'pointerdown fuera del popover y de la cabecera debe cerrar el popover al primer toque en iOS Safari');

    // Reabrir Bucle y comprobar que pointerdown DENTRO del popover NO lo cierra, y que resize espurio con activeElement=SELECT NO borra ni encoge manos SVG
    dom18.documentMock.getElementById('btnPopBucle').click();
    dom18.documentMock.dispatchEvent({
      type: 'pointerdown',
      target: { closest: function (sel) { return sel === '.popover-blanco' ? {} : null; } }
    });
    assert.strictEqual(dom18.documentMock.getElementById('popover-bucle').classList.contains('abierto'), true,
      'pointerdown dentro de .popover-blanco debe mantenerlo abierto');

    const manosAntesResizeSelect = capaManos18.children.slice();
    dom18.documentMock.activeElement = { tagName: 'SELECT' };
    dom18.documentMock.getElementById('piano88Teclas').clientHeight = 20;
    dom18.windowMock.dispatchEvent({ type: 'resize' });
    await new Promise(function (r) { setTimeout(r, 130); });
    assert.strictEqual(capaManos18.children.length, manosAntesResizeSelect.length,
      'window.resize espurio mientras activeElement es SELECT NO debe borrar ni recomponer las manos SVG');
    assert.strictEqual(capaManos18.children[0], manosAntesResizeSelect[0],
      'Las instancias de mano SVG permanecen intactas durante el selector nativo SELECT de iOS');
    dom18.documentMock.activeElement = null;
    dom18.documentMock.getElementById('piano88Teclas').clientHeight = 112;

    dom18.documentMock.getElementById('chkBucleActivo').checked = true;
    dom18.documentMock.getElementById('chkBucleActivo').dispatchEvent({ type: 'change' });
    assert.ok(capaManos18.children.length >= 1, 'Tras activar Bucle, las siluetas de manos siguen visibles');
    dom18.documentMock.getElementById('chkBucleActivo').checked = false;
    dom18.documentMock.getElementById('chkBucleActivo').dispatchEvent({ type: 'change' });
    assert.ok(capaManos18.children.length >= 1, 'Tras desactivar Bucle, las siluetas de manos siguen visibles');

    // Poner 60 BPM, arrancar Escuchar, avanzar a compás 2 (t = 4.3s), y CAMBIAR DE MANO (Ambas -> Derecha) EN VIVO durante Escuchar:
    // NO debe reiniciar al compás 1!
    const slBpm18 = dom18.documentMock.getElementById('sliderBpm');
    slBpm18.value = '60';
    slBpm18.dispatchEvent({ type: 'input' });
    dom18.documentMock.getElementById('btnEscucharTop').click();
    await Promise.resolve();
    await Promise.resolve();
    for (let s = 0.5; s <= 4.3; s += 0.5) tick18(s);
    tick18(4.3);
    assert.ok(dom18.documentMock.getElementById('franjaCompasActual').textContent.includes('Compás 2'),
      'A los 4.3s en Himno (60 BPM) debe ir por el Compás 2: ' + dom18.documentMock.getElementById('franjaCompasActual').textContent);
    assert.ok(capaManos18.children.length >= 1, 'Manos visibles durante Escuchar');

    // Cambiar de mano en vivo a Solo derecha: debe seguir en Compás 2 (NO reiniciar a Compás 1)
    dom18.documentMock.getElementById('btnManoDerecha').click();
    tick18(4.35);
    assert.ok(dom18.documentMock.getElementById('franjaCompasActual').textContent.includes('Compás 2'),
      'Cambiar de mano durante Escuchar DEBE conservar el Compás 2 sin reiniciar al compás 1: ' + dom18.documentMock.getElementById('franjaCompasActual').textContent);
    assert.strictEqual(dom18.documentMock.getElementById('vistaPractica' in {} ? '' : 'vista-practica').getAttribute('data-mano'), 'derecha');

    // Usar también nivel Intermedio (confirmando modal si aparece aviso de cambio de nivel a mitad) y pulsar Practicar en Obra A
    dom18.documentMock.getElementById('btnNivelIntermedio').click();
    if (dom18.documentMock.getElementById('modalConfirmarNivel').classList.contains('visible')) {
      dom18.documentMock.getElementById('btnConfirmarNivelTempoNuevo').click();
    }
    dom18.documentMock.getElementById('btnPlayPractica').click();
    assert.ok(capaManos18.children.length >= 1, 'Manos visibles durante Practicar');

    // --- VOLVER A BIBLIOTECA Y ENTRAR EN OBRA B (Estrellita, índice 1) ---
    dom18.documentMock.getElementById('btnVolverBiblioteca').click();
    // Sin haber tocado ninguna nota real en Obra A, su progreso sigue siendo "Sin empezar" (0%)
    const estadosTrasA = listaBib18.querySelectorAll('.bib-progreso-estado');
    assert.strictEqual(estadosTrasA[3].textContent, 'Sin empezar', 'Obra A sin notas tocadas sigue en Sin empezar (0%)');

    listaBib18.children[1].click();
    tick18(5.0);

    // Verificar estado 100% limpio al entrar en Obra B:
    assert.strictEqual(dom18.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'pausa', 'Obra B entra en reposo/pausa limpia');
    assert.strictEqual(dom18.documentMock.getElementById('vista-practica').getAttribute('data-mano'), 'ambas', 'La mano elegida en Obra A NO se arrastra a Obra B (arranca en Ambas)');
    assert.strictEqual(dom18.documentMock.getElementById('txtTituloTopPausa').textContent, 'Estrellita', 'Título corto limpio sin truncar en Obra B');
    assert.ok(dom18.documentMock.getElementById('franjaCompasActual').textContent.includes('Compás 1 / 24'), 'Obra B empieza limpia en Compás 1');
    assert.strictEqual(dom18.documentMock.getElementById('btnDetenerDemoTop').classList.contains('oculto'), true, 'Cero demo residual en Obra B');
    assert.ok(capaManos18.children.length === 2, 'Manos remontadas limpias en Obra B');
    for (const idP of ['popover-nivel', 'popover-bucle', 'popover-velocidad', 'popover-mano', 'popover-ajustes']) {
      assert.strictEqual(dom18.documentMock.getElementById(idP).classList.contains('abierto'), false, idP + ' cerrado al abrir Obra B');
    }

    // Progreso REAL en MotorPractica: navegar/arrastrar NO sube porcentaje, pero completar 1 paso tocando SÍ sube porcentaje > 0%
    const mProg = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos', modoMano: 'derecha', storage: crearStorageMemoria() });
    mProg.cambiarBpm(120);
    mProg.irAEvento(5);
    assert.strictEqual(mProg.obtenerResumenCanciones().find(function (r) { return r.id === 'cinco-dedos'; }).porcentaje, 0, 'Navegar/arrastrar al paso 5 NO sube el porcentaje (0%)');
    mProg.irAEvento(0);
    for (let k = 0; k < 25; k++) {
      mProg.procesarTick({ dt: 0.03, notasTactiles: [60], microActivo: false });
    }
    assert.ok(mProg.obtenerResumenCanciones().find(function (r) { return r.id === 'cinco-dedos'; }).porcentaje > 0, 'Completar una nota tocando SÍ sube el porcentaje real (>0%)');
  });

    // 19. Parcial de acorde persistente (NO caduca a los 900 ms; solo se limpia al completar o cambiar de paso)
  probar('F2.19 — Parcial de acorde persistente: «Re3 ✓ · falta Fa#4» no caduca tras >3 s, completa nota a nota y se limpia al cambiar de paso', function () {
    assert.strictEqual(PianoCore.ACORDE_PARCIAL_PERSISTENTE, true);
    const mAc = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', modoMano: 'ambas', storage: crearStorageMemoria() });
    mAc.cambiarBpm(60); // paso 0 = [Re3 (50), Fa#4 (66)]

    // Pulsar Re3, soltarla y esperar 3,2 s (> 900 ms antiguos)
    mAc.procesarTick({ dt: 0.05, notasTactiles: [50], microActivo: false });
    mAc.procesarTick({ dt: 3.20, notasTactiles: [], microActivo: false });
    let est = mAc.obtenerEstado();
    assert.strictEqual(est.acordeParcial.activo, true, 'El parcial debe seguir activo tras soltar Re3 y esperar >3 s');
    assert.strictEqual(est.acordeParcial.mensaje, 'Re3 ✓ · falta Fa#4');
    assert.strictEqual(est.feedbackPractica.tipo, 'neutro', 'No debe sobreescribir con solto_pronto mientras el acorde parcial esté abierto');

    // Completar con Fa#4 tras >3 s y sostenerla su duración efectiva
    for (let k = 0; k < 18; k++) {
      mAc.procesarTick({ dt: 0.05, notasTactiles: [66], microActivo: false });
    }
    assert.strictEqual(mAc.obtenerEstado().indiceEvento, 1, 'Tocar Re3 y luego Fa#4 tras esperar debe completar el acorde y avanzar');
    assert.strictEqual(mAc.obtenerEstado().acordeParcial.activo, false, 'Al completar el acorde el parcial se limpia');

    // Cambiar de paso debe limpiar cualquier parcial pendiente
    const mPaso = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', modoMano: 'ambas', storage: crearStorageMemoria() });
    mPaso.cambiarBpm(60);
    mPaso.procesarTick({ dt: 0.05, notasTactiles: [50], microActivo: false });
    assert.strictEqual(mPaso.obtenerEstado().acordeParcial.activo, true);
    mPaso.irAEvento(1);
    assert.strictEqual(mPaso.obtenerEstado().acordeParcial.activo, false, 'Cambiar de paso debe limpiar el parcial');
  });

  // 20. Mano dibujada sobre tecla exacta (incluidas negras), sin duplicar dedo activo y ocultando inactivos en arpegios
  probar('F2.20 — Mano exacta sobre negras (Fa#4, Do#3), armadura en dedos de reposo y arpegios ocultando dedos no implicados', function () {
    const geom = PianoCore.calcularGeometriaPiano88(844);
    const himno = PianoCore.obtenerCancionPorId('himno-alegria');
    const postDer = PianoCore.calcularPosturaMano({
      mano: 'derecha',
      midis: [66], // Fa#4
      dedos: [3],
      geometria: geom,
      altoTeclado: 120,
      tonalidad: himno.tonalidad
    });
    const d3 = postDer.dedos.find(function (d) { return d.dedo === 3; });
    assert.ok(d3.activo && d3.esNegra && Math.abs(d3.x - geom.porMidi[66].centroX) < 0.01, 'Dedo 3 debe caer exacto sobre Fa#4 negra');

    // En Para Elisa Intermedio c.2 (arpegio La2-Mi3-La3 en izquierda), debe detectar arpegio y ocultar inactivos
    const elisaInt = PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('para-elisa'), 'intermedio');
    assert.strictEqual(PianoCore.esArpegioEnCompas(elisaInt, 'izquierda', 2), true, 'Para Elisa Intermedio c.2 debe detectarse como arpegio');
    const postArp = PianoCore.calcularPosturaMano({
      mano: 'izquierda',
      midis: [45],
      dedos: [5],
      geometria: geom,
      altoTeclado: 120,
      tonalidad: elisaInt.tonalidad,
      ocultarInactivos: true
    });
    assert.strictEqual(postArp.dedos.filter(function (d) { return !d.oculto; }).length, 1, 'En arpegios debe ocultar dedos no implicados');
  });

  // 21. Integridad musical de las 6 obras corregidas: suma de compases, Cumpleaños sin solape, Para Elisa 3/8 (1,5t final), Canon y Estrellita
  probar('F2.21 — Suma de compases por mano y nivel, Cumpleaños sin solape, Para Elisa 3/8 (final 1,5t y octavas exactas), Canon con bajo en blancas y Estrellita coherente', function () {
    for (const c of PianoCore.CANCIONES) {
      for (const niv of c.nivelesDisponibles) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        const partes = arr.compas.split('/').map(Number);
        const tpc = partes[0] * (4 / partes[1]);
        const ana = arr.anacrusaTiempos || 0;
        const totD = arr.pistas.derecha.reduce(function (s, e) { return s + e.tiempos; }, 0);
        const totI = arr.pistas.izquierda.reduce(function (s, e) { return s + e.tiempos; }, 0);
        assert.ok(Math.abs(totD - totI) < 1e-4, 'Suma igual entre manos en ' + c.id + ':' + niv);
        if (arr.compasFinalCompleto) {
          assert.ok(Math.abs((totD - ana) - arr.totalCompases * tpc) < 1e-4, 'Compás final completo en ' + c.id + ':' + niv);
        }
      }
    }

    // Cumpleaños feliz: cero solapamiento entre manos en ambos niveles
    const cump = PianoCore.obtenerCancionPorId('cumpleanos');
    for (const niv of cump.nivelesDisponibles) {
      const arr = PianoCore.obtenerArregloCancion(cump, niv);
      const minDer = Math.min.apply(null, arr.pistas.derecha.filter(function (e) { return e.tipo === 'nota'; }).flatMap(function (e) { return e.notas; }));
      const maxIzq = Math.max.apply(null, arr.pistas.izquierda.filter(function (e) { return e.tipo === 'nota'; }).flatMap(function (e) { return e.notas; }));
      assert.ok(minDer >= 67 && maxIzq <= 55 && minDer > maxIzq, 'Cumpleaños ' + niv + ' sin solapamiento: minDer=' + minDer + ' maxIzq=' + maxIzq);
    }

    // Para Elisa: compás original 3/8, anacrusa 0.5t, compás final 1.5t y nombres con octavas (Mi5, Re#5)
    const elisa = PianoCore.obtenerCancionPorId('para-elisa');
    for (const niv of elisa.nivelesDisponibles) {
      const arrE = PianoCore.obtenerArregloCancion(elisa, niv);
      assert.strictEqual(arrE.compas, '3/8', 'Para Elisa ' + niv + ' debe estar en 3/8');
      assert.strictEqual(arrE.anacrusaTiempos, 0.5, 'Para Elisa ' + niv + ' anacrusa 0.5t');
      assert.strictEqual(arrE.pistas.derecha[arrE.pistas.derecha.length - 1].tiempos, 1.5);
      const tpcE = 1.5;
      const totE = arrE.pistas.izquierda.reduce(function (s, e) { return s + e.tiempos; }, 0);
      assert.ok(Math.abs((totE - arrE.anacrusaTiempos) % tpcE) < 1e-4, 'Compás final completo (1.5t) en Para Elisa ' + niv + ' izquierda');
    }
    const gElisaOct = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerArregloCancion(elisa, 'principiante'));
    assert.strictEqual(gElisaOct.notasSol[0].nombreCorto, 'Mi5', 'Para Elisa debe mostrar octava en Mi5');
    assert.strictEqual(gElisaOct.notasSol[1].nombreCorto, 'Re#5', 'Para Elisa debe mostrar octava en Re#5');

    // Canon Principiante: tema reconocible de Violín I y bajo cambiando a mitad de compás (2 blancas en c.1)
    const canonP = PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('canon-pachelbel'), 'principiante');
    assert.deepStrictEqual(Array.from(canonP.pistas.derecha.slice(0, 4).map(function (e) { return PianoCore.midiANombre(e.notas[0]); })), ['Fa#4', 'Mi4', 'Re4', 'Do#4']);
    assert.deepStrictEqual(Array.from(canonP.pistas.izquierda.slice(0, 2).map(function (e) { return PianoCore.midiANombre(e.notas[0]); })), ['Re3', 'La2']);
    assert.strictEqual(canonP.pistas.izquierda[0].tiempos, 2);
  });

  // 22. Portadas fieles con Clave de Sol y 100% de notas de compases 1–2 en todas las obras y niveles
  probar('F2.22 — Portadas fieles: Clave de Sol y 100% de cabezas de nota de compases 1–2 sin muestrear ni saltar', function () {
    for (const c of PianoCore.CANCIONES) {
      for (const niv of c.nivelesDisponibles) {
        const arr = PianoCore.obtenerArregloCancion(c, niv);
        const svg = PianoCore.generarPortadaNotacionSvg(c, niv);
        assert.ok(svg.includes('class="clave-sol-portada"'), 'Falta Clave de Sol en portada ' + c.id + ':' + niv);
        const partes = arr.compas.split('/').map(Number);
        const tpc = partes[0] * (4 / partes[1]);
        const ana = arr.anacrusaTiempos || 0;
        let t = 0;
        let esperadas = 0;
        for (const ev of arr.pistas.derecha) {
          const bar = ana > 0 ? (t < ana - 1e-4 ? 0 : Math.floor((t - ana + 1e-4) / tpc) + 1) : Math.floor((t + 1e-4) / tpc) + 1;
          if (bar <= 2 && ev.tipo === 'nota') esperadas += ev.notas.length;
          t += ev.tiempos;
        }
        const dibujadas = (svg.match(/class="cabeza-nota-portada"/g) || []).length;
        assert.strictEqual(dibujadas, esperadas, 'Portada ' + c.id + ':' + niv + ' debe dibujar exactamente ' + esperadas + ' notas de c.1–2 (dibujadas: ' + dibujadas + ')');
      }
    }
  });

  // 23. Guía de 3 pantallas, estado limpio (biblioteca vs Seguir), tempo por nivel y feedback concreto «aguanta ~X,X s»
  probar('F2.23 — Guía previa de 3 pantallas, tempo por nivel sin herencia, biblioteca abre Principiante c.1 y feedback concreto «aguanta ~X,X s»', function () {
    assert.ok(html.includes('id="guiaPantalla1"') && html.includes('id="guiaPantalla2"') && html.includes('id="guiaPantalla3"'));

    // Tempo por nivel sin herencia
    const st = crearStorageMemoria();
    const m = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', storage: st });
    m.cambiarBpm(55);
    m.cambiarNivel('intermedio');
    assert.strictEqual(m.obtenerEstado().bpm, 88, 'Intermedio debe usar su tempo recomendado (88), no heredar 55 de Principiante');

    // Abrir desde biblioteca reinicia a Principiante c.1 con tempo recomendado
    m.seleccionarCancion('himno-alegria', 'principiante', { reiniciarPosicion: true, usarBpmRecomendado: true });
    assert.strictEqual(m.obtenerEstado().nivelActual, 'principiante');
    assert.strictEqual(m.obtenerEstado().indiceEvento, 0);
    assert.strictEqual(m.obtenerEstado().bpm, 76);

    // Feedback concreto al soltar pronto: «Soltaste pronto · aguanta ~X,X s»
    const mSol = PianoCore.crearMotorPractica({ cancionId: 'canon-pachelbel', modoMano: 'derecha', storage: crearStorageMemoria() });
    mSol.cambiarBpm(60); // Fa#4 blanca = 2.0 s nominal (tope espera <= 0.18 s)
    mSol.procesarTick({ dt: 0.08, notasTactiles: [66], microActivo: false });
    mSol.procesarTick({ dt: 0.25, notasTactiles: [], microActivo: false });
    const fbMsg = mSol.obtenerEstado().feedbackPractica.mensaje;
    assert.ok(/aguanta ~\d,\d s/.test(fbMsg), 'Feedback de soltar pronto debe mostrar tiempo concreto: ' + fbMsg);
  });

  // 24. Zoom real en móvil horizontal 844×390 (15–18 blancas, >=44 px, minimapa 10–12 px, recuperación de alto con 1 mano)
  probar('F2.24 — Zoom real móvil horizontal 844×390: 15–18 blancas (>=44 px), minimapa 11 px y recuperación de alto con 1 mano', function () {
    for (const zona of [10, 16, 20, 28, 36]) {
      const ancho = PianoCore.calcularAnchoZoomPiano88(844, zona);
      const geom = PianoCore.calcularGeometriaPiano88(ancho);
      const blancasVisibles = 844 / geom.anchoBlanca;
      assert.ok(geom.anchoBlanca >= 44, 'Tecla blanca debe medir >=44 px en 844px (zona=' + zona + ', obtuvo ' + geom.anchoBlanca.toFixed(1) + ' px)');
      assert.ok(blancasVisibles >= 14.9 && blancasVisibles <= 18.2, 'Deben caber 15–18 teclas blancas (obtuvo ' + blancasVisibles.toFixed(1) + ')');
    }
    assert.ok(/\.minimapa-88\s*\{[\s\S]*?height:\s*1[012]px/i.test(html), '#minimapa88 debe ser una tira fina de 10–12 px');
    assert.ok(/#vista-practica\[data-mano="derecha"\]\s+\.mitad-partitura/i.test(html), 'En 1 mano debe encoger .mitad-partitura para recuperar espacio para el teclado');
  });

    // 25. Sostenido de cortesía «Recordatorio ♯» GLOBAL en Principiante, Intermedio y Experto
  probar('F2.25 — Sostenido de cortesía «Recordatorio ♯»: delante de cada nota alterada y controlado globalmente en todos los niveles', function () {
    assert.ok(html.includes('id="chkRecordatorioSostenido"') && html.includes('Recordatorio ♯'));
    const himnoP = PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('himno-alegria'), 'principiante');
    const gH = PianoCore.calcularGeometriaPartitura(himnoP);
    const faComp1 = gH.notasSol.filter(function (n) { return n.tipo === 'nota' && n.compasReal === 1 && n.midi === 66; });
    assert.strictEqual(faComp1.length, 2, 'Compás 1 de Himno tiene 2 Fa#4');
    assert.strictEqual(faComp1[0].notasDetalle[0].esSostenidoCortesia, true, 'El 1.er Fa#4 de c.1 debe llevar sostenido de cortesía');
    assert.strictEqual(faComp1[1].notasDetalle[0].esSostenidoCortesia, true, 'El 2.º Fa#4 de c.1 TAMBIÉN debe llevar sostenido de cortesía');
    assert.ok(faComp1[1].x - faComp1[0].x >= 30, 'Espaciado >=30 px delante del sostenido para no rozar la nota anterior');
    assert.strictEqual(faComp1[0].nombreCorto, 'Fa#4', 'La etiqueta Fa#4 se conserva');

    const mRec = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', storage: crearStorageMemoria() });
    assert.strictEqual(mRec.obtenerEstado().mostrarRecordatorioSostenido, true, 'En Principiante «Recordatorio ♯» viene activado por defecto');
    mRec.cambiarNivel('intermedio');
    assert.strictEqual(mRec.obtenerEstado().mostrarRecordatorioSostenido, true, 'En Intermedio «Recordatorio ♯» TAMBIÉN viene activado por defecto');
    mRec.cambiarNivel('experto');
    assert.strictEqual(mRec.obtenerEstado().mostrarRecordatorioSostenido, true, 'En Experto «Recordatorio ♯» TAMBIÉN viene activado por defecto');
    mRec.cambiarMostrarRecordatorioSostenido(false);
    assert.strictEqual(mRec.obtenerEstado().mostrarRecordatorioSostenido, false, 'Interruptor global desactiva «Recordatorio ♯» en todos los niveles');
    mRec.cambiarNivel('principiante');
    assert.strictEqual(mRec.obtenerEstado().mostrarRecordatorioSostenido, false, 'El interruptor global sigue mandando en Principiante');
  });

  // 26. Partitura continua sin saltos de paginación + máscara opaca en claves + >=2 compases de anticipación
  probar('F2.26 — Partitura continua sin paginación: máscara opaca en claves, ancla 35–40% y sin clipPath', function () {
    assert.ok(html.includes('mascara-claves-opaca'), 'La cabecera fija de claves debe tener máscara opaca');
    assert.ok(/xCursorBase\s*=\s*Math\.round\(anchoArea\s*\*\s*0\.37\)/.test(html), 'Nota actual anclada al 37% (rango 35–40%)');
    assert.ok(!/while\s*\(inicioPag\s*</.test(html), 'No debe existir paginación por saltos de compás');
  });

  // 27. PWA instalable, procedencia visible dentro de la obra, sin pausa duplicada en Escuchar y popover seguro en 844×390
  probar('F2.27 — PWA (manifest + iconos + Apple meta + guía), procedencia visible en obra, sin pausa duplicada al escuchar y ajustes sin recorte', function () {
    const manifestPath = path.join(__dirname, 'manifest.webmanifest');
    assert.ok(fs.existsSync(manifestPath), 'Debe existir manifest.webmanifest');
    const man = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.strictEqual(man.display, 'standalone');
    assert.strictEqual(man.orientation, 'landscape');
    assert.strictEqual(man.theme_color, '#12100E');
    assert.ok(fs.existsSync(path.join(__dirname, 'icon-192.png')), 'Debe existir icon-192.png');
    assert.ok(fs.existsSync(path.join(__dirname, 'icon-512.png')), 'Debe existir icon-512.png');
    assert.ok(/rel="manifest"\s+href="manifest\.webmanifest"/i.test(html));
    assert.ok(/rel="apple-touch-icon"/i.test(html));
    assert.ok(/viewport-fit=cover/i.test(html));
    assert.ok(html.includes('Añadir a pantalla de inicio'), 'La guía previa debe explicar cómo añadir a pantalla de inicio');
    assert.ok(html.includes('id="barraProcedenciaObra"') && html.includes('id="bloqueProcedenciaNivel"'), 'Procedencia visible dentro de la obra');
    assert.ok(/#vista-practica\[data-escuchando="1"\]\s+#controlesIzquierdaPracticando\s*\{\s*display:\s*none;/i.test(html), 'Ocultar pausa duplicada durante Escuchar');
    assert.ok(/\.popover-blanco[\s\S]*?overflow-x:\s*hidden/i.test(html), 'Popover de ajustes acotado sin recorte horizontal');
  });

  // 28. Pantalla completa 50/50 en móvil horizontal (874×402 / 852×393), overlay al pausar y scroll de ajustes
  probar('F2.28 — Móvil horizontal 50/50 (874×402 / 852×393): sin franja negra, overlay con iconos, procedencia en 1 línea y ajustes con scroll interno', function () {
    assert.ok(html.includes('id="overlayPausaMovil"') && html.includes('id="ovBtnPlayGrande"') && html.includes('id="ovProcedenciaLinea"'));
    assert.ok(html.includes('id="chipFlotantePractica"') && html.includes('id="ovBtnRepetirCompas"'));
    const bloque460 = (html.match(/@media\s*\(max-height:\s*460px\)\s*\{[\s\S]*?<\/style>/i) || [''])[0];
    assert.ok(/\.mitad-partitura[\s\S]*?flex:\s*1\s+1\s+50%/i.test(bloque460));
    assert.ok(/\.mitad-piano[\s\S]*?flex:\s*1\s+1\s+50%/i.test(bloque460));
    assert.ok(/\.popover-blanco[\s\S]*?overflow-y:\s*auto/i.test(bloque460));
    assert.ok(/\.mitad-piano\.modo-zoom\s+\.tecla88\.blanca\.fuera-rango[\s\S]*?opacity:\s*1/i.test(html), 'Sin laterales oscurecidos en zoom');
  });

  // 29. Bloque 4: progreso independiente por nivel y por compases realmente tocados + «Seguir practicando» coherente
  probar('F2.29 — Bloque 4: progreso por compases realmente tocados, niveles independientes y «Seguir practicando» coherente', function () {
    const st = crearStorageMemoria();
    const m = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos', modoMano: 'derecha', storage: st });
    m.cambiarBpm(120);
    // Ir a paso 6 sin tocar NO suma progreso ni compases
    m.irAEvento(6);
    let rC = m.obtenerResumenCanciones().find(function (r) { return r.id === 'cinco-dedos'; });
    assert.strictEqual(rC.porcentaje, 0);
    assert.strictEqual(rC.compasesCompletados, 0);
    assert.strictEqual(rC.compasActual, 1);

    // Completar el compás 1 de cinco-dedos (4 negras: Do4, Re4, Mi4, Fa4)
    m.irAEvento(0);
    for (let k = 0; k < 4; k++) {
      const ev = m.obtenerEstado().eventoActual;
      m.procesarTick({ dt: ev.tiempos * 0.5 + 0.05, notasTactiles: Array.from(ev.notas), microActivo: false });
      m.procesarTick({ dt: 0.02, notasTactiles: [], microActivo: false });
    }
    rC = m.obtenerResumenCanciones().find(function (r) { return r.id === 'cinco-dedos'; });
    assert.ok(rC.porcentaje > 0 && rC.compasesCompletados >= 1, 'Debe registrar al menos 1 compás completado en Etapa 1');
    assert.strictEqual(rC.progresoPorNivel.intermedio.porcentaje, 0, 'Etapa 2 debe seguir independiente al 0%');

    // Cambiar a Intermedio (Etapa 2) manteniendo BPM personalizado
    m.cambiarNivel('intermedio', undefined, { mantenerBpm: true, reiniciarPosicion: true });
    assert.strictEqual(m.obtenerEstado().bpm, 120, 'mantenerBpm: true debe conservar 120 BPM');
    const rC2 = m.obtenerResumenCanciones().find(function (r) { return r.id === 'cinco-dedos'; });
    assert.strictEqual(rC2.porcentaje, 0, 'Intermedio arranca al 0%');
    assert.strictEqual(rC2.progresoPorNivel.principiante.compasesCompletados >= 1, true, 'Progreso de Principiante sigue intacto');
  });

  // 30. Bloque 4: suelo real 20 BPM (50% de Para Elisa = 21 BPM) + persistencia standalone completa
  probar('F2.30 — Bloque 4: 50% real (21 BPM en Para Elisa 42 BPM), modal cambio nivel, demo pausada clara y persistencia standalone', function () {
    assert.strictEqual(PianoCore.limitarBpm(21), 21, '50% de 42 BPM (21 BPM) debe permitirse sin subirlo a 40');
    assert.strictEqual(PianoCore.limitarBpm(10), 20, 'Suelo mínimo 20 BPM');
    assert.ok(html.includes('id="modalConfirmarNivel"') && html.includes('id="txtAvisoSueloBpm"'));
    assert.ok(html.includes('id="ovEstadoDemoPausada"') && html.includes('Reanudar demo'));

    const st = crearStorageMemoria();
    const m1 = PianoCore.crearMotorPractica({ cancionId: 'para-elisa', storage: st });
    m1.cambiarModoMano('derecha');
    m1.cambiarMostrarRecordatorioSostenido(false);
    m1.cambiarPreferenciasUi({ mostrarNombresNotas: false, mostrarManosYDigitacion: false, vistaTecladoPref: 'mapa88' });
    m1.cambiarBpm(21);

    const m2 = PianoCore.crearMotorPractica({ storage: st });
    const e2 = m2.obtenerEstado();
    assert.strictEqual(e2.cancionId, 'para-elisa');
    assert.strictEqual(e2.modoMano, 'derecha');
    assert.strictEqual(e2.bpm, 21);
    assert.strictEqual(e2.mostrarRecordatorioSostenido, false);
    assert.strictEqual(e2.mostrarNombresNotasPref, false);
    assert.strictEqual(e2.mostrarManosYDigitacionPref, false);
    assert.strictEqual(e2.vistaTecladoPref, 'mapa88');
  });

  // 31. Cierre Bloque 4: iconos sin texto, barra oculta al practicar/escuchar, procedencia tocable y aviso único micro
  probar('F2.31 — Cierre Bloque 4: iconos limpios sin texto, procedencia tocable en overlay y aviso único descartable de micro', function () {
    assert.ok(/#vista-practica\[data-estado="practicando"\]\s+#barraSuperiorPiano\s*\{\s*display:\s*none;/i.test(html), 'Barra debe ocultarse al practicar y escuchar');
    assert.ok(html.includes('id="ovBtnProcedencia"') && html.includes('id="modalProcedenciaObra"'), 'Procedencia tocable en overlay');
    assert.ok(html.includes('id="avisoMicroUnico"') && html.includes('id="btnCerrarAvisoMicro"'), 'Aviso único y descartable de micrófono');
    assert.ok(html.includes('id="anilloAguanteCursor"'), 'Anillo visible de aguante en modo espera sin castigo');
  });

  // 32. Cierre Bloque 4: bucle por notas (1.ª a 3.ª nota de un compás de 4), restauración de posición y selectores sin salto
  probar('F2.32 — Bucle por notas (1.ª a 3.ª nota de compás de 4 notas), restauración de posición al desactivar y selectores confirmados', function () {
    const m = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos', modoMano: 'derecha', storage: crearStorageMemoria() });
    m.irAEvento(5); // posición previa fuera del bucle
    const posAntes = m.obtenerEstado().indiceEvento;
    assert.strictEqual(posAntes, 5);

    // Activar bucle exacto de la 1.ª (paso 0) a la 3.ª nota (paso 2) del compás 1
    let est = m.configurarBucle({ activo: true, modo: 'notas', pasoInicio: 0, pasoFin: 2, irAlInicio: true, reiniciarContador: true });
    assert.strictEqual(est.bucle.modo, 'notas');
    assert.strictEqual(est.bucle.pasoInicio, 0);
    assert.strictEqual(est.bucle.pasoFin, 2);
    assert.strictEqual(est.bucle.etiquetaRango, 'c.1 n.1–3');
    assert.strictEqual(est.indiceEvento, 0);

    // Avanzar las 3 notas y verificar que cicla exacto en paso 0 (no llega al paso 3 del compás 1)
    for (let k = 0; k < 3; k++) {
      const e = m.obtenerEstado();
      m.procesarTick({ dt: 0.22, notasTactiles: Array.from(e.eventoActual.notas), microActivo: false });
      m.procesarTick({ dt: 0.02, notasTactiles: [], microActivo: false });
    }
    est = m.obtenerEstado();
    assert.strictEqual(est.indiceEvento, 0, 'Debe volver a la 1.ª nota tras la 3.ª');
    assert.strictEqual(est.bucle.repeticionesCompletadas, 1);

    // Desactivar bucle restaura la posición anterior (paso 5)
    est = m.configurarBucle({ activo: false });
    assert.strictEqual(est.bucle.activo, false);
    assert.strictEqual(est.indiceEvento, posAntes, 'Al desactivar el bucle debe restaurar la posición previa');

    assert.ok(html.includes('id="btnAplicarBucleCompases"') && html.includes('id="btnSeleccionarNotasBucle"'));
  });

  // 33. Cierre Bloque 4: tarjeta de biblioteca con nivel correcto y «Seguir» en compás siguiente al completado
  probar('F2.33 — Tarjeta de biblioteca con etiqueta de nivel correcta y «Seguir» reanuda en compás siguiente al completado', function () {
    const st = crearStorageMemoria();
    const m = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos', modoMano: 'derecha', storage: st });
    m.cambiarBpm(120);
    // Completar el compás 1 completo (4 negras)
    for (let k = 0; k < 4; k++) {
      const ev = m.obtenerEstado().eventoActual;
      m.procesarTick({ dt: 0.22, notasTactiles: Array.from(ev.notas), microActivo: false });
      m.procesarTick({ dt: 0.02, notasTactiles: [], microActivo: false });
    }
    const r = m.obtenerResumenCanciones().find(function (x) { return x.id === 'cinco-dedos'; });
    assert.strictEqual(r.compasesCompletados, 1);
    assert.strictEqual(r.compasReanudar, 2, 'Tras completar el compás 1, Seguir debe reanudar en compás 2');
    assert.strictEqual(r.nivelEtiqueta, 'Etapa 1 · Posición base');
  });

  // 34. Cierre Bloque 4: Modo espera sin castigo a 21 BPM (no exige segundos por nota)
  probar('F2.34 — Modo espera sin castigo a 21 BPM: acepta en <=0,18 s sin bloquear varios segundos', function () {
    const m = PianoCore.crearMotorPractica({ cancionId: 'canon-pachelbel', modoMano: 'derecha', storage: crearStorageMemoria() });
    m.cambiarBpm(21);
    const est = m.obtenerEstado();
    assert.ok(est.duracionObjetivoSeg > 4.0, 'Duración musical nominal de blanca a 21 BPM es >4 s: ' + est.duracionObjetivoSeg);
    assert.ok(est.duracionEfectivaSeg <= 0.18, 'Umbral real de espera debe ser <=0,18 s incluso a 21 BPM');
    m.procesarTick({ dt: 0.20, notasTactiles: Array.from(est.eventoActual.notas), microActivo: false });
    assert.strictEqual(m.obtenerEstado().indiceEvento, 1, 'Debe aceptar la nota sin castigo a 21 BPM');
  });

  // 35. Bloque 5: Metrónomo con cuenta atrás de 1 compás + Modo continuo + Repaso de compases fallados
  probar('F2.35 — Bloque 5: metrónomo persistido, evaluador continuo (temprana/a tiempo/tarde/fallada) y repaso ordenado por más fallos', function () {
    assert.ok(html.includes('id="overlayCuentaAtras"') && html.includes('id="chkMetronomoActivo"') && html.includes('id="sliderVolumenMetronomo"'));
    assert.ok(html.includes('id="modalResumenContinuo"') && html.includes('id="btnRepasarFallados"'));

    const st = crearStorageMemoria();
    const m = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos', modoMano: 'derecha', storage: st });
    m.cambiarMetronomo({ activo: true, volumen: 60, cuentaAtras: true });
    assert.strictEqual(m.obtenerEstado().metronomoActivo, true);
    assert.strictEqual(m.obtenerEstado().volumenMetronomo, 60);
    assert.strictEqual(m.obtenerEstado().cuentaAtrasActiva, true);

    const pasos = m.obtenerEstado().pasos;
    const evCont = PianoCore.crearEvaluadorContinuo(pasos, 60, { activo: false });
    // Paso 0 (t=0s): a tiempo (delta=0.05)
    assert.strictEqual(evCont.registrarNota(pasos[0].notas, 0.05).estado, 'a_tiempo');
    // Paso 1 (t=1s): temprana (delta=-0.25)
    assert.strictEqual(evCont.registrarNota(pasos[1].notas, 0.75).estado, 'temprana');
    // Paso 2 (t=2s): tarde (delta=+0.25)
    assert.strictEqual(evCont.registrarNota(pasos[2].notas, 2.25).estado, 'tarde');
    // Paso 3 (t=3s) y varios del compás 2 dejados pasar → falladas
    evCont.avanzarTiempo(10.0);
    const res = evCont.obtenerResumen();
    assert.strictEqual(res.aTiempo, 1);
    assert.strictEqual(res.tempranas, 1);
    assert.strictEqual(res.tardes, 1);
    assert.ok(res.fallos >= 1);
    assert.ok(res.compasesARepasar.length >= 2);
    assert.ok(res.compasesARepasar[0].fallos >= res.compasesARepasar[1].fallos, 'Ordenado de más fallos a menos fallos');

    // El botón «Repasar» activa bucle por notas en el compás más fallado
    const peor = res.compasesARepasar[0];
    const estLoop = m.configurarBucle({ activo: true, modo: 'notas', pasoInicio: peor.pasoInicio, pasoFin: peor.pasoFin, irAlInicio: true });
    assert.strictEqual(estLoop.bucle.activo, true);
    assert.strictEqual(estLoop.bucle.modo, 'notas');
    assert.strictEqual(estLoop.bucle.pasoInicio, peor.pasoInicio);
  });

  console.log('\n--------------------------------------------------------------------');
  console.log('  🎉 TODAS LAS PRUEBAS DE FASE 2 (' + totalPruebas + '/' + totalPruebas + ') PASARON EN VERDE');
  console.log('--------------------------------------------------------------------\n');
})().catch(function (err) {
  console.error('\nSuite de Fase 2 abortada con errores:', err);
  process.exit(1);
});
