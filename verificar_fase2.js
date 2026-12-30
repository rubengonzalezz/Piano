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
    getElementById(id) { return nodosPorId.get(id) || null; },
    createElement(tag) { return crearNodo(tag, '', [], {}); },
    createElementNS(_ns, tag) { return crearNodo(tag, '', [], {}); },
    addEventListener(tipo, fn) {
      if (!docListeners.has(tipo)) docListeners.set(tipo, []);
      docListeners.get(tipo).push(fn);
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

    // 2. Blanca corta (0,25 s de 2,0 s) conserva ~12,5% sin avanzar
    const mDec = PianoCore.crearMotorPractica({ cancionId: 'canon-pachelbel', modoMano: 'derecha', storage: crearStorageMemoria() });
    mDec.cambiarBpm(60);
    const umb = mDec.obtenerUmbrales();
    mDec.procesarTick({ dt: 0.001, rms: umb.umbralAtaque * 1.8, midiMicro: 64, confianzaMicro: 0.92, microActivo: true });
    for (let i = 0; i < 5; i++) {
      mDec.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 1.8, midiMicro: 64, confianzaMicro: 0.92, microActivo: true });
    }
    mDec.procesarTick({ dt: 0.5, rms: 0.0005, midiMicro: null, confianzaMicro: 0, microActivo: true });
    assert.strictEqual(mDec.obtenerEstado().indiceEvento, 0);
    assert.ok(mDec.obtenerEstado().progreso > 0.11 && mDec.obtenerEstado().progreso < 0.14);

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
    // En Himno de la Alegría compás 1 paso 0 se requiere Do3 + Mi4 ([48, 64])
    const motorHimno = PianoCore.crearMotorPractica({
      cancionId: 'himno-alegria',
      modoMano: 'ambas',
      storage: crearStorageMemoria()
    });
    motorHimno.cambiarBpm(60); // 1 tiempo = 1.0 s
    assert.deepStrictEqual(Array.from(motorHimno.obtenerEstado().eventoActual.notas), [48, 64]);

    // a) Tocar solo Do3 NO avanza e indica explícitamente que falta Mi4
    const bufSoloDo3 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(48), armonicos: armNormal, semilla: 91 });
    for (let k = 0; k < 10; k++) {
      motorHimno.procesarTick({ dt: 0.1, bufferAudio: bufSoloDo3, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorHimno.obtenerEstado().indiceEvento, 0, 'Solo Do3 NO debe avanzar Do3+Mi4');
    assert.strictEqual(motorHimno.obtenerEstado().progreso, 0);
    assert.ok(
      motorHimno.obtenerEstado().mensajeOtraNota.includes('Do3') &&
      motorHimno.obtenerEstado().mensajeOtraNota.includes('Falta tocar: Mi4'),
      'Debe indicar qué nota falta: ' + motorHimno.obtenerEstado().mensajeOtraNota
    );

    // b) Tocar Do3 + Mi4 juntos durante 1.0 s SÍ avanza
    const bufMi4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(64), armonicos: armAguda, semilla: 92 });
    const bufAcorde = mezclarBuffers(bufSoloDo3, 0.6, bufMi4, 0.6);
    motorHimno.procesarTick({ dt: 0.02, bufferAudio: bufAcorde, sampleRate: 44100, microActivo: true });
    for (let k = 0; k < 21; k++) {
      motorHimno.procesarTick({ dt: 0.05, bufferAudio: bufAcorde, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorHimno.obtenerEstado().indiceEvento, 1, 'Do3 + Mi4 sostenidos su duración real deben avanzar');

    // c) Verificación de octava Do3 + Do4 en Ejercicio cinco dedos ('ambas', paso 0 = [48, 60]):
    const motorOct = PianoCore.crearMotorPractica({
      cancionId: 'cinco-dedos',
      modoMano: 'ambas',
      storage: crearStorageMemoria()
    });
    motorOct.cambiarBpm(60);
    assert.deepStrictEqual(Array.from(motorOct.obtenerEstado().eventoActual.notas), [48, 60]);

    for (let k = 0; k < 15; k++) {
      motorOct.procesarTick({ dt: 0.1, bufferAudio: bufSoloDo3, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorOct.obtenerEstado().indiceEvento, 0, 'Tocar solo Do3 NO completa la octava Do3+Do4');

    const bufDo4 = generarTonoPiano({ frecuencia: PianoCore.midiAFrecuencia(60), armonicos: armAguda, fase: 0.8, semilla: 93 });
    const bufOctava = mezclarBuffers(bufSoloDo3, 0.6, bufDo4, 0.6);
    motorOct.procesarTick({ dt: 0.02, bufferAudio: bufOctava, sampleRate: 44100, microActivo: true });
    for (let k = 0; k < 21; k++) {
      motorOct.procesarTick({ dt: 0.05, bufferAudio: bufOctava, sampleRate: 44100, microActivo: true });
    }
    assert.strictEqual(motorOct.obtenerEstado().indiceEvento, 1, 'Tocar Do3 + Do4 juntos SÍ completa la octava');
  });

  // 6. Layout de partitura SVG (Grand Staff)
  probar('F2.6 — calcularGeometriaPartitura posiciona Clave de Sol y Clave de Fa con líneas adicionales reales y X crecientes sin solapamientos', function () {
    for (const c of PianoCore.CANCIONES) {
      const g = PianoCore.calcularGeometriaPartitura(c);
      assert.strictEqual(g.compases.length, c.totalCompases);

      // X estrictamente crecientes en cada pentagrama sin solapamientos (distancia mínima >= 28 px)
      for (const lista of [g.notasSol, g.notasFa]) {
        for (let i = 1; i < lista.length; i++) {
          assert.ok(lista[i].x > lista[i - 1].x, 'X debe crecer estrictamente con el tiempo en ' + c.id);
          assert.ok(lista[i].x - lista[i - 1].x >= 28, 'Sin solapamiento horizontal entre figuras en ' + c.id);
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
    // Regla CSS explícita que despeja la barra superior al pasar a data-estado="practicando"
    assert.ok(
      /#vista-practica\[data-estado="practicando"\]\s+#controlesDerechaPausa[\s\S]*?display:\s*none/i.test(html),
      'CSS debe ocultar los 4 iconos derechos cuando data-estado="practicando"'
    );
    assert.ok(
      /#vista-practica\[data-estado="practicando"\]\s+#btnPlayPractica[\s\S]*?display:\s*none/i.test(html),
      'CSS debe ocultar el botón Play central cuando data-estado="practicando"'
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

    // Al pulsar el botón Play naranja -> cierra popovers y pasa a data-estado="practicando"
    dom.documentMock.getElementById('btnPlayPractica').click();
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
      assert.strictEqual(
        okPar,
        ENSAYOS_POR_PAR,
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
      totalAciertos + '/' + totalEvaluados + ' (100 %), FP solo grave=' + falsosSoloGrave +
      ', FP solo aguda=' + falsosSoloAguda + ', FP ±1 semitono=' + falsosSemitono);
    assert.strictEqual(falsosSoloGrave, 0, 'Cero falsos positivos tocando solo mano izquierda');
    assert.strictEqual(falsosSoloAguda, 0, 'Cero falsos positivos tocando solo mano derecha');
    assert.strictEqual(falsosSemitono, 0, 'Cero falsos positivos con ±1 semitono en la aguda');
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
    assert.strictEqual(svgClaves.getAttribute('height'), '162', 'En iPhone horizontal (174px) altoRender debe ser 162px (174 - 12)');
    assert.strictEqual(svgPista.getAttribute('height'), '162', 'Claves y pentagrama deben compartir exactamente la misma altura renderizada');

    // Verificar escalado grande en Mac (clientHeight = 420 -> altoRender >= 300, misma escala en claves y pista)
    areaPart.clientHeight = 420;
    listaBib.children[4].click();
    vaciarRaf(1);
    const altoMac = Number(svgPista.getAttribute('height'));
    assert.ok(altoMac >= 300 && altoMac <= 370, 'En Mac (420px) la partitura debe aprovechar el espacio (>= 300px, obtenido: ' + altoMac + 'px)');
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
    const escMac = altoMac / PianoCore.ALTO_BASE_PARTITURA;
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

    const leyenda = dom.documentMock.getElementById('leyendaMusicalDiscreta');
    const textoPaso0 = leyenda.textContent;
    assert.ok(textoPaso0.includes('Do3 + Mi4'), 'Al abrir Himno de la Alegría debe estar en paso 0 (Do3 + Mi4): ' + textoPaso0);

    // Avanzar 6 pasos con flecha derecha (atajo Mac) -> llegará al compás 2 (Sol2 + Fa4 / Mi4)
    for (let k = 0; k < 6; k++) {
      dom.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    const textoPaso6 = leyenda.textContent;
    assert.notStrictEqual(textoPaso6, textoPaso0, 'Tras avanzar 6 pasos debe haber avanzado la nota actual');

    // Arrastrar el pentagrama hacia la DERECHA (retroceder hacia el inicio de la canción)
    areaPart.dispatchEvent({ type: 'pointerdown', clientX: 100 });
    dom.windowMock.dispatchEvent({ type: 'pointermove', clientX: 640 }); // +540 px -> supera los 6 pasos (~474 px) y vuelve al paso 0!
    const textoDuranteScrub = leyenda.textContent;
    assert.ok(textoDuranteScrub.includes('Do3 + Mi4'), 'Durante el arrastre hacia atrás debe actualizar en vivo la nota real al paso 0: ' + textoDuranteScrub);

    // Soltar el arrastre y pulsar Play -> la canción DEBE permanecer en ese punto (NO volver al paso 6!)
    dom.windowMock.dispatchEvent({ type: 'pointerup' });
    dom.documentMock.getElementById('btnPlayPractica').click();
    vaciarRaf(3);
    assert.ok(leyenda.textContent.includes('Do3 + Mi4'), 'Tras soltar y pulsar Play la canción debe continuar desde el punto arrastrado, no desde la última nota tocada');

    // Avanzar de nuevo y probar botón ⏮ Volver al inicio
    dom.documentMock.getElementById('controlesIzquierdaPracticando').click();
    for (let k = 0; k < 5; k++) {
      dom.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    assert.notStrictEqual(leyenda.textContent, textoPaso0);
    dom.documentMock.getElementById('btnVolverInicioTop').click();
    assert.ok(leyenda.textContent.includes('Do3 + Mi4'), 'El botón ⏮ debe devolver la canción al compás 1 en un solo toque');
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
    assert.strictEqual(fp2Falt, 0, '0 falsos positivos con mano sola en los ' + pares2.size + ' pares de 2 notas');
    assert.strictEqual(fp2Semi, 0, '0 falsos positivos con ±1 semitono en pares de 2 notas');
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

    const pasoNegra = geomCinco.pasos[0];
    const pasoBlanca = geomCinco.pasos[4];
    assert.strictEqual(pasoNegra.tiempos, 1);
    assert.strictEqual(pasoBlanca.tiempos, 2);

    const muestras = [0, 0.25, 0.5, 0.75, 1];
    let prevX = -Infinity;
    for (const p of muestras) {
      const xP = PianoCore.calcularXContinuoPartitura(geomCinco, 4, p, 'derecha');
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

    // 2) Modo Espera: mantener blanca (2t a 60 BPM = 2.0 s) durante 1.0 s (50%) sitúa la partitura en el punto medio exacto
    const mEsp = PianoCore.crearMotorPractica({
      cancionId: 'canon-pachelbel',
      modoMano: 'derecha',
      storage: crearStorageMemoria()
    });
    mEsp.cambiarBpm(60);
    const geomCanon = PianoCore.calcularGeometriaPartitura(mEsp.obtenerEstado().cancion, { modoMano: 'derecha' });
    for (let k = 0; k < 20; k++) {
      mEsp.procesarTick({ dt: 0.05, notasTactiles: [64], microActivo: false });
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
    const leyendaDemo = domDemo.documentMock.getElementById('leyendaMusicalDiscreta');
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
    tickDemoEn(8.43); // frame inmediato que sincroniza el nuevo cronograma c. 1–3 sin re-atacar Do4
    assert.strictEqual(ataquesAudio, ataquesAntesBpm, 'Ampliar bucle conservando el paso actual tampoco re-ataca la nota que ya suena');
    // Avanzar +4.0 s (a 120 BPM: c.1 = 2s, c.2 = 2s) -> entra en compás 3 (Fa4)!
    tickDemoEn(12.43);
    assert.ok(
      leyendaDemo.textContent.includes('Fa4'),
      'Al ampliar bucle c. 1–2 → c. 1–3 durante Modo Escucha, debe avanzar al compás 3 (Fa4): ' + leyendaDemo.textContent
    );

    // Mover inicio de bucle por delante del cursor actual (c. 4–5 estando en c. 3): debe saltar limpiamente al compás 4 (Mi4)
    const selIniDemo = domDemo.documentMock.getElementById('selBucleInicio');
    selFinDemo.value = '5';
    selFinDemo.dispatchEvent({ type: 'change' });
    selIniDemo.value = '4';
    selIniDemo.dispatchEvent({ type: 'change' });
    const ataquesAntesSalto = ataquesAudio;
    tickDemoEn(12.45);
    assert.ok(leyendaDemo.textContent.includes('Mi4'), 'Al mover el inicio del bucle por delante del cursor debe saltar al compás 4 (Mi4): ' + leyendaDemo.textContent);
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

  // 14. Biblioteca Nocturna (Bloque 2): metadatos exactos por nivel, sin segmentado en tarjetas, «Seguir practicando», portadas SVG únicas y minutos hoy
  probar('F2.14 — Biblioteca Bloque 2: metadatos exactos por nivel (Himno 8/16, Para Elisa 8/8/12), sin segmentado en tarjetas, «Seguir practicando», portadas melódicas SVG únicas (sin stock/degradados) y minutos hoy', function () {
    // Logotipo sin degradados ni fotos de stock en toda la app
    const matchLogo = html.match(/<svg[^>]*id=["']logoPianoSvg["'][\s\S]*?<\/svg>/i);
    assert.ok(matchLogo, 'Debe existir el logotipo inline #logoPianoSvg');
    assert.ok(!/linearGradient|radialGradient/i.test(matchLogo[0]), 'El logotipo no debe llevar degradados');
    assert.ok(!/<img\b/i.test(html), 'Cero imágenes/fotos de stock en index.html');

    // Portadas melódicas SVG únicas para cada una de las 6 obras
    const portadasSet = new Set();
    for (const c of PianoCore.CANCIONES) {
      const svgCov = PianoCore.generarPortadaMelodicaSvg(c, 'principiante');
      assert.ok(svgCov.includes('<svg') && svgCov.includes('<path'), 'Portada melódica vectorial válida para ' + c.id);
      assert.ok(!/linearGradient|radialGradient|<img/i.test(svgCov), 'Portada sin degradados ni stock en ' + c.id);
      portadasSet.add(svgCov);
    }
    assert.strictEqual(portadasSet.size, 6, 'Las 6 obras deben generar 6 portadas melódicas distintas');

    // Metadatos exactos por nivel en MotorPractica + minutos hoy
    const stB2 = crearStorageMemoria();
    const mB2 = PianoCore.crearMotorPractica({ cancionId: 'himno-alegria', storage: stB2 });
    let res = mB2.obtenerResumenCanciones();
    const himnoP = res.find(function (r) { return r.id === 'himno-alegria'; });
    const elisaP = res.find(function (r) { return r.id === 'para-elisa'; });
    assert.strictEqual(himnoP.totalCompases, 8, 'Himno Principiante debe mostrar 8 compases');
    assert.strictEqual(himnoP.dificultadPuntos, '●○○');
    assert.strictEqual(elisaP.totalCompases, 8, 'Para Elisa Principiante debe mostrar 8 compases');

    mB2.cambiarNivel('intermedio', 'himno-alegria');
    mB2.cambiarNivel('intermedio', 'para-elisa');
    res = mB2.obtenerResumenCanciones();
    assert.strictEqual(res.find(function (r) { return r.id === 'himno-alegria'; }).totalCompases, 16, 'Himno Intermedio debe mostrar 16 compases');
    assert.strictEqual(res.find(function (r) { return r.id === 'himno-alegria'; }).dificultadPuntos, '●●○');
    assert.strictEqual(res.find(function (r) { return r.id === 'para-elisa'; }).totalCompases, 8, 'Para Elisa Intermedio debe mostrar 8 compases');

    mB2.cambiarNivel('experto', 'para-elisa');
    res = mB2.obtenerResumenCanciones();
    assert.strictEqual(res.find(function (r) { return r.id === 'para-elisa'; }).totalCompases, 12, 'Para Elisa Experto debe mostrar 12 compases');
    assert.strictEqual(res.find(function (r) { return r.id === 'para-elisa'; }).dificultadPuntos, '●●●');

    // Minutos practicados hoy acumulados y restaurados
    mB2.registrarTiempoPractica(65);
    mB2.guardarStorage();
    assert.strictEqual(mB2.obtenerMinutosHoy(), 1, 'Debe sumar minutos practicados hoy');
    const mB2Restaurado = PianoCore.crearMotorPractica({ storage: stB2 });
    assert.strictEqual(mB2Restaurado.obtenerMinutosHoy(), 1, 'Minutos practicados hoy deben persistir en localStorage');

    // Montar UI y comprobar ausencia de segmentado de nivel en tarjetas, actualización al volver y «Seguir practicando»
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
    assert.strictEqual(listaBib.querySelectorAll('.bib-niveles').length, 0, 'No debe haber segmentado de niveles en las tarjetas de Biblioteca');
    assert.strictEqual(listaBib.querySelectorAll('.bib-nivel-btn').length, 0, 'No debe haber botones de nivel dentro de las tarjetas de Biblioteca');

    // Tarjeta Himno (índice 3) arranca en 8 compases (Principiante)
    assert.strictEqual(listaBib.children[3].dataset.compases, '8', 'Himno en Biblioteca debe mostrar 8 compases en Principiante');

    // Abrir Himno, cambiar a Intermedio DENTRO de práctica, avanzar al compás 3 y volver a Biblioteca
    listaBib.children[3].click();
    const pendientesB = colaRafB.splice(0);
    for (let i = 0; i < pendientesB.length; i++) pendientesB[i](Date.now());
    domB.documentMock.getElementById('btnNivelIntermedio').click();
    for (let k = 0; k < 8; k++) {
      domB.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    }
    domB.documentMock.getElementById('btnVolverBiblioteca').click();

    assert.strictEqual(listaBib.children[3].dataset.compases, '16', 'Al volver a Biblioteca tras elegir Intermedio, Himno debe actualizarse a 16 compases');
    const txtSeguirMeta = domB.documentMock.getElementById('txtSeguirMeta').innerHTML;
    assert.ok(txtSeguirMeta.includes('Compás 3 de 16'), '«Seguir practicando» debe mostrar el compás donde iba (Compás 3 de 16): ' + txtSeguirMeta);
    assert.strictEqual(domB.documentMock.getElementById('txtSeguirTitulo').textContent, 'Himno de la Alegría');

    // Botón «Continuar» entra directo en práctica con esa obra
    domB.documentMock.getElementById('btnContinuarPractica').click();
    assert.strictEqual(domB.documentMock.getElementById('vista-practica').classList.contains('oculto'), false);
  });

  // 15. Layout Bloque 2 («Sala de práctica nocturna») en móvil horizontal 844x390 + aviso anticipado de desplazamiento
  probar('F2.15 — Layout Bloque 2 en 844×390: cabecera con texto visible, ▶ fuera del teclado, partitura centro > teclado abajo (~1/3), 88 teclas atenuadas + corchete + zoom/minimapa, siluetas solo en pausa, nota 1 visible al inicio y aviso anticipado de desplazamiento', function () {
    // Verificar orden vertical en HTML: cabecera -> .mitad-partitura (centro) -> .mitad-piano (abajo)
    const idxHeader = html.indexOf('id="barraSuperiorPiano"');
    const idxPartitura = html.indexOf('class="mitad-partitura"');
    const idxPiano = html.indexOf('class="mitad-piano"');
    assert.ok(idxHeader > 0 && idxPartitura > idxHeader && idxPiano > idxPartitura, 'El orden vertical debe ser: Cabecera -> Partitura en el centro -> Teclado abajo');

    // Verificar que #btnPlayPractica y #btnEscucharTop están dentro de la cabecera (antes de .mitad-partitura y FUERA de .mitad-piano)
    const idxPlay = html.indexOf('id="btnPlayPractica"');
    const idxEscuchar = html.indexOf('id="btnEscucharTop"');
    assert.ok(idxPlay > idxHeader && idxPlay < idxPartitura, '#btnPlayPractica debe estar en la cabecera, fuera del teclado');
    assert.ok(idxEscuchar > idxHeader && idxEscuchar < idxPartitura, '#btnEscucharTop debe estar en la cabecera, fuera del teclado');

    // Verificar que .leyenda-musical-discreta está arriba a la derecha (Netlify-safe, nunca bottom)
    const matchLeyendaCss = html.match(/\.leyenda-musical-discreta\s*\{[^}]*\}/);
    assert.ok(matchLeyendaCss && /top:\s*\d+px/i.test(matchLeyendaCss[0]) && !/bottom:/i.test(matchLeyendaCss[0]), '.leyenda-musical-discreta debe estar arriba a la derecha (Netlify-safe)');

    // Simulación móvil horizontal 844x390
    const domH = crearMiniDomDesdeHtml(html);
    domH.windowMock.innerWidth = 844;
    domH.windowMock.innerHeight = 390;
    const areaPart = domH.documentMock.getElementById('areaPartituraMovil');
    areaPart.clientWidth = 740;
    areaPart.clientHeight = 200; // ~55% de 390px (partitura grande en el centro)
    const pianoScroll = domH.documentMock.getElementById('piano88Scroll');
    pianoScroll.clientWidth = 844;
    pianoScroll.clientHeight = 122; // ~33% de 390px (teclado abajo ~1/3)
    const pianoTeclas = domH.documentMock.getElementById('piano88Teclas');
    pianoTeclas.clientHeight = 102;
    const cursorFijo = domH.documentMock.getElementById('cursorPartituraFijo');
    cursorFijo.offsetLeft = 178; // clamp(78px, 24%, 185px) en 740px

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

    // Abrir Estrellita (índice 1 en Biblioteca) en 844x390
    const listaBib = domH.documentMock.getElementById('listaCancionesBiblioteca');
    listaBib.children[1].click();
    flushRaf();

    // 1) Todos los controles de la cabecera tienen texto visible y caben en 844x390 con safe-area (~726px) + scroll seguro
    const matchCompactCss = html.match(/@media\s*\(max-height:\s*440px\)\s*\{[\s\S]*?<\/style>/);
    assert.ok(matchCompactCss, 'Debe existir @media (max-height: 440px)');
    assert.ok(/\.barra-piano-top[\s\S]*?overflow-x:\s*auto/i.test(matchCompactCss[0]), '.barra-piano-top debe incluir overflow-x: auto en @media (max-height: 440px)');
    assert.ok(/\.btn-nivel-top[\s\S]*?max-width:\s*132px/i.test(matchCompactCss[0]), '.btn-nivel-top debe acotar max-width a 132px en móvil horizontal');

    assert.strictEqual(domH.documentMock.getElementById('txtManoTopLabel').textContent, 'Ambas');
    assert.ok(domH.documentMock.getElementById('txtBucleTopLabel').textContent.includes('Bucle'));
    assert.ok(domH.documentMock.getElementById('txtVelocidadTopLabel').textContent.includes('BPM'));
    assert.ok(domH.documentMock.getElementById('txtEscucharTop').textContent.includes('Escuchar'));

    // Estimación conservadora de ancho total de los 10 botones en 844x390 compacto (<= 720px)
    const textosFila = [
      '← Inicio', '⏮ c.1', 'Nivel', '▶ Practicar', 'Escuchar',
      domH.documentMock.getElementById('txtManoTopLabel').textContent,
      domH.documentMock.getElementById('txtBucleTopLabel').textContent,
      domH.documentMock.getElementById('txtVelocidadTopLabel').textContent,
      domH.documentMock.getElementById('txtMicroTopLabel').textContent,
      'Ajustes'
    ];
    let anchoEstimadoPx = 16 + (textosFila.length - 1) * 4;
    textosFila.forEach(function (t, idxBtn) {
      anchoEstimadoPx += (idxBtn === 2) ? 132 : (Math.ceil(t.length * 6.4) + 14);
    });
    assert.ok(anchoEstimadoPx <= 720, 'Los 10 botones de cabecera deben caber holgados en <=720px (estimado: ' + anchoEstimadoPx + 'px)');

    // 2) Nota 1 del compás 1 visible dentro del viewport al empezar (desplazamiento inicial corregido)
    const pistaEnv = domH.documentMock.getElementById('pistaPartituraEnvoltorio');
    const mTx = String(pistaEnv.style.transform || '').match(/translate3d\((-?[\d.]+)px/);
    assert.ok(mTx, 'La pista debe aplicar translate3d');
    const tx0 = parseFloat(mTx[1]);
    const gEst = PianoCore.calcularGeometriaPartitura(PianoCore.obtenerArregloCancion(PianoCore.obtenerCancionPorId('estrellita'), 'principiante'));
    const escH = Math.min(370, Math.max(150, Math.floor(areaPart.clientHeight - 12))) / PianoCore.ALTO_BASE_PARTITURA;
    const xNota0EnPantalla = tx0 + gEst.pasos[0].x * escH;
    assert.ok(xNota0EnPantalla >= 40 && xNota0EnPantalla <= 260, 'Al empezar, la 1ª nota del compás 1 debe ser visible bajo el cursor (x=' + xNota0EnPantalla.toFixed(1) + 'px)');

    // 3) Por defecto: 88 teclas completas (844px), octavas no usadas atenuadas y corchete «zona de esta obra» visible
    assert.strictEqual(parseFloat(domH.documentMock.getElementById('piano88Escenario').style.width), 844);
    const teclasFuera = pianoTeclas.children.filter(function (n) { return n.classList.contains('fuera-rango'); });
    assert.ok(teclasFuera.length >= 45, 'Las teclas fuera del rango de la obra deben estar atenuadas (' + teclasFuera.length + ')');
    const corchete = domH.documentMock.getElementById('corcheteZonaObra');
    assert.strictEqual(corchete.style.display, 'flex', 'El corchete «zona de esta obra» debe ser visible en 88 teclas');
    assert.strictEqual(domH.documentMock.getElementById('corcheteZonaLabel').textContent, 'zona de esta obra');
    assert.strictEqual(domH.documentMock.getElementById('minimapa88').classList.contains('visible'), false, 'Minimapa oculto en modo 88 teclas');

    // 4) Siluetas de manos SVG visibles SOLO en pausa; al practicar desaparecen y aparecen pastillas de dedo grandes
    const capaManos = domH.documentMock.getElementById('capaManosSvg');
    const capaPastillas = domH.documentMock.getElementById('capaPastillasDedos');
    assert.ok(capaManos.children.length >= 1, 'En pausa deben mostrarse las siluetas de manos SVG');
    assert.strictEqual(capaPastillas.children.length, 0, 'En pausa no se duplican pastillas sobre las siluetas');

    domH.documentMock.getElementById('btnPlayPractica').click();
    assert.strictEqual(domH.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'practicando');
    assert.strictEqual(capaManos.children.length, 0, 'Durante la práctica NO debe haber siluetas de manos');
    assert.ok(capaPastillas.children.length >= 1, 'Durante la práctica deben mostrarse las pastillas grandes de dedo (1–5)');

    // 5) Aviso anticipado de desplazamiento de mano en Principiante (Estrellita: antes del compás 3 La4 en paso 4)
    domH.documentMock.getElementById('controlesIzquierdaPracticando').click(); // pausar para avanzar con flechas
    // Paso 0 (Do4), Paso 1 (Do4), Paso 2 (Sol4, 2 pasos antes de La4 en paso 4!)
    domH.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    domH.windowMock.dispatchEvent({ type: 'keydown', code: 'ArrowRight', target: { tagName: 'BODY' } });
    const avisoDesp = domH.documentMock.getElementById('avisoDesplazamientoMano');
    assert.strictEqual(avisoDesp.classList.contains('visible'), true, '2 pasos antes del desplazamiento a La4 debe mostrarse el aviso anticipado');
    assert.ok(avisoDesp.textContent.toLowerCase().includes('próximo cambio') && avisoDesp.textContent.includes('La4'), 'Aviso anticipado claro: ' + avisoDesp.textContent);
    const teclasNuevaPos = pianoTeclas.children.filter(function (n) { return n.classList.contains('nueva-posicion-der'); });
    assert.ok(teclasNuevaPos.length >= 5, 'Las teclas de rangoNuevo deben resaltarse suavemente ANTES de llegar al desplazamiento (' + teclasNuevaPos.length + ')');

    // 6) Conmutar a Zoom zona -> amplía teclado y muestra minimapa de 88 teclas
    domH.documentMock.getElementById('btnAlternarZoomTeclado').click();
    assert.ok(parseFloat(domH.documentMock.getElementById('piano88Escenario').style.width) > 844, 'En modo Zoom el escenario debe ampliarse por encima del ancho contenedor');
    assert.strictEqual(domH.documentMock.getElementById('minimapa88').classList.contains('visible'), true, 'En modo Zoom el minimapa de 88 teclas debe mostrarse');
    assert.strictEqual(corchete.style.display, 'none', 'En modo Zoom el corchete de 88 teclas se oculta');

    // 7) Regresión flujo Escuchar -> ❚❚ Pausa -> ▶ Practicar: SIEMPRE entra en Modo Espera y NO re-dispara Escuchar
    domH.documentMock.getElementById('btnEscucharTop').click();
    assert.strictEqual(domH.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'practicando');
    assert.strictEqual(domH.documentMock.getElementById('btnModoEscuchar').classList.contains('activo'), true);
    domH.documentMock.getElementById('controlesIzquierdaPracticando').click(); // Pausa
    assert.strictEqual(domH.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'pausa');
    domH.documentMock.getElementById('btnPlayPractica').click(); // ▶ Practicar
    assert.strictEqual(domH.documentMock.getElementById('vista-practica').getAttribute('data-estado'), 'practicando');
    assert.strictEqual(domH.documentMock.getElementById('txtEscucharTop').textContent, 'Escuchar', 'Tras Escuchar -> Pausa -> Practicar, no debe reactivar Escuchar');
    assert.strictEqual(domH.documentMock.getElementById('btnModoEspera').classList.contains('activo'), true, 'Popover sincronizado en Modo Espera');
    assert.strictEqual(domH.documentMock.getElementById('btnModoEscuchar').classList.contains('activo'), false, 'Modo Escuchar desmarcado tras pulsar Practicar');
  });

  console.log('\n--------------------------------------------------------------------');
  console.log('  🎉 TODAS LAS PRUEBAS DE FASE 2 (' + totalPruebas + '/' + totalPruebas + ') PASARON EN VERDE');
  console.log('--------------------------------------------------------------------\n');
})().catch(function (err) {
  console.error('\nSuite de Fase 2 abortada con errores:', err);
  process.exit(1);
});
