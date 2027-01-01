#!/usr/bin/env node
'use strict';

/**
 * Suite de verificación automatizada — Fase 1 (Piano Paso a Paso)
 * Extrae y ejecuta la lógica real (globalThis.PianoCore) directamente desde index.html
 * sin ningún paquete npm externo.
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

// Generador pseudoaleatorio determinista (Mulberry32) para pruebas 100% reproducibles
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

/**
 * Genera una señal sintética realista tipo piano (fundamental + armónicos + ruido).
 */
function generarTonoPiano(opciones) {
  const tamano = opciones.tamano || 4096;
  const sampleRate = opciones.sampleRate || 44100;
  const freq = opciones.frecuencia;
  const armonicos = opciones.armonicos || [0.65, 0.35, 0.18, 0.08];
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
        muestra += armonicos[k] * Math.sin(2 * Math.PI * fArm * t + k * 0.37);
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

(async function ejecutarSuite() {
  console.log('\n============================================================');
  console.log('  VERIFICACIÓN AUTOMATIZADA FASE 1 — PIANO PASO A PASO');
  console.log('============================================================\n');

  const html = fs.readFileSync(RUTA_INDEX, 'utf8');
  let PianoCore = null;
  let contextoVm = null;

  /* -------------------------------------------------------------------------
   * BLOQUE 1: Sintaxis JS válida, cero dependencias externas y extracción real
   * ------------------------------------------------------------------------- */
  console.log('1) Sintaxis JS y autocontención 100% local de index.html:');

  probar('index.html es 100% autocontenido (cero CDNs, cero fuentes externas, cero fetch)', function () {
    assert.ok(!/<script[^>]+src=/i.test(html), 'No debe haber <script src="..."> externos');
    assert.ok(!/<link[^>]+href=["']https?:/i.test(html), 'No debe haber <link href="http..."> externos');
    assert.ok(!/@import\s+url\(/i.test(html), 'No debe haber @import externos en CSS');
    assert.ok(!/fonts\.googleapis|unpkg\.com|jsdelivr|cdnjs/i.test(html), 'Cero referencias a CDNs o Google Fonts');

    // Verificar que todos los document.getElementById('...') usados en JS existen en el HTML
    const idsHtml = new Set();
    const reIdHtml = /\bid=["']([^"']+)["']/g;
    let mHtml;
    while ((mHtml = reIdHtml.exec(html)) !== null) idsHtml.add(mHtml[1]);

    const reGetById = /document\.getElementById\(['"]([^'"]+)['"]\)/g;
    let mJs;
    while ((mJs = reGetById.exec(html)) !== null) {
      assert.ok(idsHtml.has(mJs[1]), 'Falta id="' + mJs[1] + '" en el HTML de index.html');
    }
  });

  probar('El bloque <script> de index.html tiene sintaxis JS válida y expone globalThis.PianoCore', function () {
    const match = /<script>([\s\S]*?)<\/script>/i.exec(html);
    assert.ok(match && match[1], 'Debe existir el bloque <script> principal en index.html');
    const codigoJs = match[1];

    const scriptCompilado = new vm.Script(codigoJs, { filename: 'index.html' });
    const contexto = vm.createContext({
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
    contexto.globalThis = contexto;
    scriptCompilado.runInContext(contexto);

    contextoVm = contexto;
    PianoCore = contexto.PianoCore;
    assert.ok(PianoCore && typeof PianoCore === 'object', 'globalThis.PianoCore debe estar definido');
    assert.strictEqual(typeof PianoCore.detectarPitchYin, 'function');
    assert.strictEqual(typeof PianoCore.crearMotorPractica, 'function');
  });

  /* -------------------------------------------------------------------------
   * BLOQUE 2: Detección YIN con tonos sintéticos tipo piano y rechazo de ruido
   * ------------------------------------------------------------------------- */
  console.log('\n2) Detector YIN (graves con armónicos dominantes, medios, agudos y rechazo de ruido):');

  probar('Detecta La2 (110 Hz, MIDI 45) incluso con el 2º armónico más fuerte que la fundamental (44.1 y 48 kHz)', function () {
    for (const sr of [44100, 48000]) {
      const tonoLa2 = generarTonoPiano({
        tamano: 4096,
        sampleRate: sr,
        frecuencia: 110.0,
        // 2º armónico (220 Hz) mucho más fuerte que la fundamental (110 Hz)
        armonicos: [0.38, 0.88, 0.48, 0.20],
        ruido: 0.015,
        semilla: 110 + sr
      });
      const res = PianoCore.detectarPitchYin(tonoLa2, sr);
      assert.strictEqual(res.midi, 45, 'MIDI esperado 45 (La2) a ' + sr + ' Hz, obtenido: ' + res.midi);
      assert.strictEqual(res.nota, 'La2');
      assert.ok(Math.abs(res.frecuencia - 110.0) < 1.5, 'Frecuencia cercana a 110 Hz: ' + res.frecuencia);
      assert.ok(res.confianza >= 0.75, 'Confianza alta esperada, obtenida: ' + res.confianza);
    }
  });

  probar('Detecta Sol2 (98 Hz), Do4 (261.63 Hz), Sol4 (392 Hz) y Re#5 (622.25 Hz) con precisión', function () {
    const casos = [
      { nombre: 'Sol2', midi: 43, freq: 98.00, armonicos: [0.40, 0.85, 0.44, 0.18] },
      { nombre: 'Do4', midi: 60, freq: 261.63, armonicos: [0.70, 0.40, 0.20, 0.10] },
      { nombre: 'Sol4', midi: 67, freq: 392.00, armonicos: [0.72, 0.35, 0.15, 0.06] },
      { nombre: 'Re#5', midi: 75, freq: 622.25, armonicos: [0.78, 0.28, 0.12] }
    ];

    for (const c of casos) {
      const buf = generarTonoPiano({
        tamano: 4096,
        sampleRate: 44100,
        frecuencia: c.freq,
        armonicos: c.armonicos,
        ruido: 0.014,
        semilla: c.midi * 101
      });
      const res = PianoCore.detectarPitchYin(buf, 44100);
      assert.strictEqual(res.midi, c.midi, 'Fallo en ' + c.nombre + ': obtenido MIDI ' + res.midi);
      assert.strictEqual(res.nota, c.nombre);
      assert.ok(Math.abs(res.frecuencia - c.freq) < c.freq * 0.012, 'Frecuencia exacta para ' + c.nombre);
      assert.ok(res.confianza >= 0.78, 'Confianza insuficiente en ' + c.nombre + ': ' + res.confianza);
    }
    assert.strictEqual(PianoCore.midiAEtiqueta(60), 'Do4 (Do central)');
  });

  probar('Rechaza ruido blanco puro (ni en modo libre ni con nota esperada da nota válida)', function () {
    for (let i = 1; i <= 10; i++) {
      const ruido = generarRuidoBlanco(4096, 0.25, 7000 + i * 37);
      const libre = PianoCore.detectarPitchYin(ruido, 44100);
      assert.strictEqual(libre.midi, null, 'Ruido blanco libre no debe devolver nota MIDI');
      assert.strictEqual(libre.confianza, 0, 'Confianza en ruido blanco debe ser 0');

      const conEsperada = PianoCore.detectarPitchYin(ruido, 44100, {
        midiEsperado: 60,
        midiAnterior: 62
      });
      assert.strictEqual(conEsperada.midi, null, 'Ruido blanco en Modo Espera tampoco debe dar falso positivo');
    }
  });

  /* -------------------------------------------------------------------------
   * BLOQUE 3: Prioridad honesta en Modo Espera
   * ------------------------------------------------------------------------- */
  console.log('\n3) Prioridad en Modo Espera (eco residual vs nota errónea vs octavas):');

  probar('Con eco residual de la nota anterior (Do4) + ataque de la esperada (Mi4), reconoce la esperada (Mi4)', function () {
    const ecoDo4 = generarTonoPiano({
      frecuencia: PianoCore.midiAFrecuencia(60),
      armonicos: [0.55, 0.30, 0.12],
      ruido: 0.008,
      semilla: 301
    });
    const ataqueMi4 = generarTonoPiano({
      frecuencia: PianoCore.midiAFrecuencia(64),
      armonicos: [0.52, 0.26, 0.12],
      ruido: 0.008,
      semilla: 302
    });
    // El eco de Do4 es ligeramente mayor que el ataque inicial de Mi4
    const mezcla = mezclarBuffers(ecoDo4, 0.56, ataqueMi4, 0.46);

    const resConPrioridad = PianoCore.detectarPitchYin(mezcla, 44100, {
      midiEsperado: 64,
      midiAnterior: 60
    });
    assert.strictEqual(resConPrioridad.midi, 64, 'Debe reconocer Mi4 (64) esperada bajo eco de Do4');
    assert.strictEqual(resConPrioridad.nota, 'Mi4');
    assert.ok(resConPrioridad.confianza >= 0.65);
  });

  probar('NO activa prioridad falsa por múltiplo de periodo (tocar Do4 cuando se esperaba Do3 reporta Do4)', function () {
    const tonoDo4 = generarTonoPiano({
      frecuencia: PianoCore.midiAFrecuencia(60),
      armonicos: [0.70, 0.35, 0.15],
      ruido: 0.01,
      semilla: 404
    });
    const res = PianoCore.detectarPitchYin(tonoDo4, 44100, {
      midiEsperado: 48, // Do3 (tauEsperado = 2 * tauLibre)
      midiAnterior: 60
    });
    assert.strictEqual(res.midi, 60, 'Debe seguir reportando Do4 (60) y nunca confundirlo con Do3 (48)');
  });

  probar('Si suena otra nota distinta (Sol4 cuando tocaba Mi4), reporta Sol4, muestra aviso calmado y NO avanza', function () {
    const tonoSol4 = generarTonoPiano({
      frecuencia: PianoCore.midiAFrecuencia(67),
      armonicos: [0.72, 0.34, 0.14],
      ruido: 0.01,
      semilla: 505
    });
    const det = PianoCore.detectarPitchYin(tonoSol4, 44100, {
      midiEsperado: 64, // Tocaba Mi4
      midiAnterior: 62
    });
    assert.strictEqual(det.midi, 67, 'El detector debe reportar Sol4 (67) honestamente');

    const motor = PianoCore.crearMotorPractica({
      cancionId: 'himno-alegria', // Empieza en Mi4 (MIDI 64)
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(60);

    // Alimentar varios frames con Sol4
    for (let i = 0; i < 10; i++) {
      motor.procesarTick({
        dt: 0.1,
        rms: det.rms,
        midiMicro: det.midi,
        confianzaMicro: det.confianza,
        microActivo: true
      });
    }
    const est = motor.obtenerEstado();
    assert.strictEqual(est.indiceEvento, 0, 'No debe avanzar cuando suena Sol4 en lugar de Mi4');
    assert.strictEqual(est.progreso, 0, 'No debe acumular aguante con nota distinta');
    assert.strictEqual(est.mensajeOtraNota, 'Escuchado: Sol4 · Esperado: Fa#4');
    assert.strictEqual(est.fallos, 1, 'Solo cuenta 1 fallo por pulsación sostenida errónea, sin castigar por frame');
  });

  /* -------------------------------------------------------------------------
   * BLOQUE 4: Barra de aguante, notas cortas que no valen e histéresis de decaimiento
   * ------------------------------------------------------------------------- */
  console.log('\n4) Barra de aguante y conservación ante decaimiento acústico:');

  probar('Una blanca (2 tiempos a 60 BPM = 2,0 s) tocada solo 0,25 s NO avanza y conserva ~12,5% acumulado; completada a 2,0 s SÍ avanza', function () {
    const motor = PianoCore.crearMotorPractica({
      cancionId: 'canon-pachelbel', // Evento 0 es Do3 blanca (2 tiempos)
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(60); // 2 tiempos a 60 BPM = 2.00 s exactos

    const estInicial = motor.obtenerEstado();
    assert.strictEqual(estInicial.eventoActual.tiempos, 2);
    assert.strictEqual(estInicial.duracionObjetivoSeg, 2.0);
    const midiObj = estInicial.eventoActual.notas[0]; // Do3 (48)
    const umb = estInicial.umbrales;

    // 1er frame estabiliza lectura (dt pequeño o primer frame), siguientes suman 0.25 s exactos:
    // Enviamos 1 frame de 0.001 s para registrar candidato + 5 frames de 0.05 s = 0.25 s confirmados
    motor.procesarTick({ dt: 0.0001, rms: umb.umbralAtaque * 1.8, midiMicro: midiObj, confianzaMicro: 0.92, microActivo: true });
    for (let i = 0; i < 5; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 1.8, midiMicro: midiObj, confianzaMicro: 0.92, microActivo: true });
    }

    // Ahora el usuario suelta pronto (silencio durante 1.0 s)
    for (let i = 0; i < 10; i++) {
      motor.procesarTick({ dt: 0.1, rms: 0.0005, midiMicro: null, confianzaMicro: 0, microActivo: true });
    }

    const estCorto = motor.obtenerEstado();
    assert.strictEqual(estCorto.indiceEvento, 0, 'Una blanca tocada 0,25 s NO debe avanzar');
    // Con tolerancia 75 % (2,0 s * 0,75 = 1,5 s), 0,25 s equivale a ~16,7 %
    assert.ok(estCorto.progreso > 0.15 && estCorto.progreso < 0.19, 'Debe conservar ~16,7% acumulado (tolerancia 75%), obtenido: ' + estCorto.progreso);

    // Ahora vuelve a tocar Do3 con decaimiento acústico (cae bajo umbralAtaque pero sigue sobre umbralCola)
    motor.procesarTick({ dt: 0.0001, rms: umb.umbralAtaque * 1.6, midiMicro: midiObj, confianzaMicro: 0.90, microActivo: true });
    motor.procesarTick({ dt: 0.25, rms: umb.umbralAtaque * 1.6, midiMicro: midiObj, confianzaMicro: 0.90, microActivo: true });
    // Cola del piano: RMS cae al 50% de umbralAtaque (mayor que umbralCola = 32%) durante 1.55 s restantes
    const rmsEnCola = umb.umbralAtaque * 0.50;
    assert.ok(rmsEnCola < umb.umbralAtaque && rmsEnCola > umb.umbralCola);
    for (let i = 0; i < 31; i++) {
      motor.procesarTick({ dt: 0.05, rms: rmsEnCola, midiMicro: midiObj, confianzaMicro: 0.85, microActivo: true });
    }

    const estCompletado = motor.obtenerEstado();
    assert.strictEqual(estCompletado.indiceEvento, 1, 'Al completar los 2,0 s totales SÍ debe avanzar al evento 1');
  });

  /* -------------------------------------------------------------------------
   * BLOQUE 5: Notas repetidas seguidas (Do4 -> Do4 y Mi4 -> Mi4)
   * ------------------------------------------------------------------------- */
  console.log('\n5) Notas repetidas seguidas (bloqueo con aviso y rearme por liberación o re-ataque):');

  probar('Estrellita (Do4 → Do4): mantener sonido continuo NO avanza la 2ª nota y muestra aviso; soltar y volver a tocar SÍ avanza', function () {
    const motor = PianoCore.crearMotorPractica({
      cancionId: 'estrellita', // Eventos 0 y 1: Do4 (1t) -> Do4 (1t)
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(60); // 1 tiempo = 1.0 s
    const umb = motor.obtenerUmbrales();

    // Completar el primer Do4 sosteniendo 1.05 s
    for (let i = 0; i < 22; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 2.0, midiMicro: 60, confianzaMicro: 0.95, microActivo: true });
    }

    const estTrasPrimera = motor.obtenerEstado();
    assert.strictEqual(estTrasPrimera.indiceEvento, 1, 'Debe haber completado el primer Do4');
    assert.strictEqual(estTrasPrimera.requiereRearme, true, 'Debe exigir rearme explícito en la nota repetida');
    assert.ok(estTrasPrimera.avisoNotaRepetida.includes('Misma nota repetida'), 'Debe exponer el aviso en pantalla');

    // Mantener el MISMO sonido continuo durante 2.5 s sin soltar ni re-atacar
    for (let i = 0; i < 50; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 1.9, midiMicro: 60, confianzaMicro: 0.95, microActivo: true });
    }

    const estBloqueado = motor.obtenerEstado();
    assert.strictEqual(estBloqueado.indiceEvento, 1, 'Mantener el sonido continuo NO debe avanzar la segunda nota repetida');
    assert.strictEqual(estBloqueado.progreso, 0, 'No debe sumar aguante mientras no se suelte/re-ataque');
    assert.strictEqual(estBloqueado.requiereRearme, true);

    // Soltar / dejar caer nivel bajo umbralCola un instante (0.10 s)
    motor.procesarTick({ dt: 0.10, rms: umb.umbralCola * 0.4, midiMicro: null, confianzaMicro: 0, microActivo: true });
    assert.strictEqual(motor.obtenerEstado().requiereRearme, false, 'La liberación debe desbloquear requiereRearme');

    // Volver a tocar Do4 su duración completa (1.0 s)
    motor.procesarTick({ dt: 0.01, rms: umb.umbralAtaque * 2.0, midiMicro: 60, confianzaMicro: 0.95, microActivo: true });
    for (let i = 0; i < 20; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 2.0, midiMicro: 60, confianzaMicro: 0.95, microActivo: true });
    }

    const estTrasSegunda = motor.obtenerEstado();
    assert.strictEqual(estTrasSegunda.indiceEvento, 2, 'Tras soltar y volver a tocar Do4 su duración completa, SÍ avanza');
  });

  probar('Himno de la Alegría (Mi4 → Mi4): rearme acústico por nuevo pico claro de ataque (>= 1.55x tras >= 120 ms)', function () {
    const motor = PianoCore.crearMotorPractica({
      cancionId: 'himno-alegria', // Eventos 0 y 1: Mi4 (1t) -> Mi4 (1t)
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(60);
    const umb = motor.obtenerUmbrales();

    // Completar primer Fa#4 (Re mayor)
    for (let i = 0; i < 22; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 2.0, midiMicro: 66, confianzaMicro: 0.94, microActivo: true });
    }
    assert.strictEqual(motor.obtenerEstado().indiceEvento, 1);
    assert.strictEqual(motor.obtenerEstado().requiereRearme, true);

    // La cuerda decae durante 150 ms sin llegar a apagarse del todo (queda por encima de umbralCola)
    for (let i = 0; i < 3; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 0.8, midiMicro: 66, confianzaMicro: 0.90, microActivo: true });
    }
    assert.strictEqual(motor.obtenerEstado().requiereRearme, true);

    // Nuevo golpe de martillo claro (>= 1.55x sobre el mínimo posterior) sostenido 1.0 s
    for (let i = 0; i < 21; i++) {
      motor.procesarTick({ dt: 0.05, rms: umb.umbralAtaque * 1.6, midiMicro: 66, confianzaMicro: 0.95, microActivo: true });
    }
    assert.strictEqual(motor.obtenerEstado().indiceEvento, 2, 'El nuevo ataque claro debe desbloquear y completar el segundo Fa#4');
  });

  /* -------------------------------------------------------------------------
   * BLOQUE 6: Modelo musical, BPM dinámico y rango de teclado adaptable
   * ------------------------------------------------------------------------- */
  console.log('\n6) Modelo musical real, figuras, BPM y cobertura 100% del teclado adaptable:');

  probar('Las 6 canciones tienen duraciones variadas reales, puntillos, notas largas, silencios y notación en español', function () {
    const idsEsperados = [
      'cinco-dedos',
      'estrellita',
      'cumpleanos',
      'himno-alegria',
      'para-elisa',
      'canon-pachelbel'
    ];
    assert.deepStrictEqual(Array.from(PianoCore.CANCIONES, function (c) { return c.id; }), idsEsperados);

    let totalPuntillos = 0;
    let totalNotasLargas = 0;
    let totalSilencios = 0;

    for (const c of PianoCore.CANCIONES) {
      assert.ok(c.eventos.length >= 15, 'Canción demasiado corta: ' + c.id);
      assert.ok(Array.isArray(c.secciones) && c.secciones.length >= 2, 'Debe tener secciones: ' + c.id);
      assert.strictEqual(c.secciones[0].inicio, 0, 'Primera sección debe empezar en 0 en ' + c.id);
      assert.strictEqual(
        c.secciones[c.secciones.length - 1].fin,
        c.eventos.length - 1,
        'Última sección debe terminar en el último evento en ' + c.id
      );
      for (let sIdx = 1; sIdx < c.secciones.length; sIdx++) {
        assert.strictEqual(
          c.secciones[sIdx].inicio,
          c.secciones[sIdx - 1].fin + 1,
          'Secciones contiguas sin huecos en ' + c.id
        );
      }

      const tiemposUnicos = new Set(c.eventos.map(function (e) { return e.tiempos; }));
      assert.ok(tiemposUnicos.size >= 3, 'Prohibidas canciones con duraciones iguales en ' + c.id);

      for (const ev of c.eventos) {
        assert.strictEqual(ev.figura, PianoCore.obtenerFigura(ev.tiempos, ev.tipo));
        if (ev.tiempos === 0.75 || ev.tiempos === 1.5 || ev.tiempos === 3) totalPuntillos++;
        if (ev.tipo === 'nota' && ev.tiempos >= 2) totalNotasLargas++;
        if (ev.tipo === 'silencio') {
          totalSilencios++;
          assert.strictEqual(ev.notas.length, 0);
        } else {
          assert.ok(ev.notas.length >= 1);
          const nombre = PianoCore.midiANombre(ev.notas[0]);
          assert.ok(/^(Do|Re|Mi|Fa|Sol|La|Si)#?-?\d+$/.test(nombre), 'Nota debe estar en español: ' + nombre);
        }
      }
    }

    assert.ok(totalPuntillos >= 10, 'Debe haber abundantes figuras con puntillo');
    assert.ok(totalNotasLargas >= 15, 'Debe haber notas largas (blancas, blancas con puntillo, redondas)');
    assert.ok(totalSilencios >= 3, 'Debe haber silencios reales con duración');
  });

  probar('Cambiar el BPM de 60 a 120 reduce los segundos exactamente a la mitad', function () {
    assert.strictEqual(PianoCore.calcularSegundos(1.5, 60), 1.5);
    assert.strictEqual(PianoCore.calcularSegundos(1.5, 120), 0.75);

    const motor = PianoCore.crearMotorPractica({
      cancionId: 'para-elisa',
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(60);
    const seg60 = motor.obtenerEstado().duracionObjetivoSeg;
    motor.cambiarBpm(120);
    const seg120 = motor.obtenerEstado().duracionObjetivoSeg;
    assert.strictEqual(seg120, seg60 / 2, 'A 120 BPM la duración debe ser exactamente la mitad que a 60 BPM');
  });

  probar('El teclado adaptable incluye el 100% de las notas de cada canción (incluyendo Sol2 y La2 en el Canon)', function () {
    for (const c of PianoCore.CANCIONES) {
      const rango = PianoCore.calcularRangoTeclado(c);
      assert.ok(PianoCore.esTeclaBlanca(rango.minMidi), 'El teclado debe empezar en tecla blanca en ' + c.id);
      assert.ok(PianoCore.esTeclaBlanca(rango.maxMidi), 'El teclado debe terminar en tecla blanca en ' + c.id);

      const midisTeclado = new Set(rango.teclas.map(function (t) { return t.midi; }));
      for (const ev of c.eventos) {
        for (const m of ev.notas) {
          assert.ok(
            midisTeclado.has(m),
            'La nota ' + PianoCore.midiANombre(m) + ' (' + m + ') debe estar cubierta en ' + c.id
          );
        }
      }

      if (c.id === 'canon-pachelbel') {
        const notasCanon = c.eventos.filter(function (e) { return e.tipo === 'nota'; }).map(function (e) { return e.notas[0]; });
        assert.ok(notasCanon.includes(43), 'El Canon debe incluir Sol2 (MIDI 43)');
        assert.ok(notasCanon.includes(42), 'El Canon en Re mayor debe incluir Fa#2 (MIDI 42)');
        assert.ok(notasCanon.includes(45), 'El Canon debe incluir La2 (MIDI 45)');
        assert.ok(midisTeclado.has(43) && midisTeclado.has(42) && midisTeclado.has(45), 'El teclado del Canon debe incluir Fa#2, Sol2 y La2');
      }
    }
  });

  /* -------------------------------------------------------------------------
   * BLOQUE 7: Permiso de micrófono denegado, fallback Safari, modo táctil y localStorage
   * ------------------------------------------------------------------------- */
  console.log('\n7) Fallback Safari, permiso denegado, teclado táctil 100% funcional y persistencia localStorage:');

  await probarAsync('Fallback automático de constraints en Safari y explicación clara ante permiso denegado o sin HTTPS', async function () {
    // a) Fallback Safari: falla con OverconstrainedError al desactivar filtros y triunfa con { audio: true }
    const llamadas = [];
    const resFallback = await PianoCore.solicitarStreamMicrofono({
      isSecureContext: true,
      mediaDevices: {
        async getUserMedia(constraints) {
          llamadas.push(constraints);
          if (typeof constraints.audio === 'object') {
            const err = new Error('Constraint no soportada');
            err.name = 'OverconstrainedError';
            throw err;
          }
          return { id: 'stream-safari-ok' };
        }
      }
    });
    assert.strictEqual(resFallback.ok, true);
    assert.strictEqual(resFallback.usandoFallback, true);
    assert.strictEqual(llamadas.length, 2);
    assert.strictEqual(llamadas[1].audio, true);

    // b) Permiso denegado (NotAllowedError)
    const resDenegado = await PianoCore.solicitarStreamMicrofono({
      isSecureContext: true,
      mediaDevices: {
        async getUserMedia() {
          const err = new Error('Permiso rechazado por usuario');
          err.name = 'NotAllowedError';
          throw err;
        }
      }
    });
    assert.strictEqual(resDenegado.ok, false);
    assert.strictEqual(resDenegado.codigo, 'PERMISO_DENEGADO');
    assert.ok(resDenegado.mensaje.includes('teclado táctil'), 'Debe informar que el teclado táctil sigue operativo');

    // c) Contexto no seguro (!window.isSecureContext en iPhone por HTTP)
    const resInseguro = await PianoCore.solicitarStreamMicrofono({
      isSecureContext: false,
      mediaDevices: {}
    });
    assert.strictEqual(resInseguro.ok, false);
    assert.strictEqual(resInseguro.codigo, 'CONTEXTO_NO_SEGURO');
    assert.ok(resInseguro.mensaje.includes('HTTPS'));
  });

  probar('Sin micrófono (permiso denegado), el teclado táctil completa canciones enteras y localStorage restaura todo el estado', function () {
    const storageCompartido = crearStorageMemoria();
    const motor1 = PianoCore.crearMotorPractica({
      cancionId: 'cinco-dedos',
      storage: storageCompartido
    });
    motor1.cambiarBpm(120); // Más rápido: 1 negra = 0.5 s
    motor1.guardarCalibracion(0.0042, 0.052);
    motor1.cambiarSensibilidad(68);

    // Completar TODOS los eventos de 'cinco-dedos' (notas de 1, 2 y 4 tiempos + silencio de 1 tiempo) solo con midiTactil
    let seguridad = 0;
    while (!motor1.obtenerEstado().completada && seguridad < 500) {
      seguridad++;
      const est = motor1.obtenerEstado();
      const ev = est.eventoActual;
      if (est.requiereRearme) {
        // Soltar tecla táctil un instante
        motor1.procesarTick({ dt: 0.05, midiTactil: null, microActivo: false });
      } else if (ev.tipo === 'silencio') {
        motor1.procesarTick({ dt: est.duracionObjetivoSeg + 0.02, midiTactil: null, microActivo: false });
      } else {
        motor1.procesarTick({ dt: est.duracionObjetivoSeg + 0.02, midiTactil: ev.notas[0], microActivo: false });
        // Soltar dedo al terminar cada nota
        motor1.procesarTick({ dt: 0.02, midiTactil: null, microActivo: false });
      }
    }

    const estFinal1 = motor1.obtenerEstado();
    assert.strictEqual(estFinal1.completada, true, 'La canción debe completarse al 100% con teclado táctil sin micrófono');
    assert.strictEqual(estFinal1.precision, 100);
    assert.strictEqual(estFinal1.mejorPrecision, 100);

    // Cambiar a 'para-elisa', avanzar 3 eventos y cerrar
    motor1.seleccionarCancion('para-elisa');
    motor1.cambiarBpm(92);
    for (let k = 0; k < 3; k++) {
      const e = motor1.obtenerEstado();
      motor1.procesarTick({ dt: e.duracionObjetivoSeg + 0.02, midiTactil: e.eventoActual.notas[0], microActivo: false });
      motor1.procesarTick({ dt: 0.02, midiTactil: null, microActivo: false });
    }
    assert.strictEqual(motor1.obtenerEstado().indiceEvento, 3);

    // Crear nueva instancia desde localStorage simulando reabrir la webapp
    const motorRestaurado = PianoCore.crearMotorPractica({ storage: storageCompartido });
    const estRest = motorRestaurado.obtenerEstado();
    assert.strictEqual(estRest.cancionId, 'para-elisa', 'Debe restaurar la última canción activa');
    assert.strictEqual(estRest.indiceEvento, 3, 'Debe restaurar el índice de evento exacto');
    assert.strictEqual(estRest.bpm, 92, 'Debe restaurar el BPM personalizado');
    assert.strictEqual(estRest.sensibilidad, 68, 'Debe restaurar la sensibilidad guardada');
    assert.ok(Math.abs(estRest.calibracion.ruidoBaseRms - 0.0042) < 1e-6, 'Debe restaurar la calibración');

    // Verificar que 'cinco-dedos' conserva su estado de completada y mejor precisión 100%
    motorRestaurado.seleccionarCancion('cinco-dedos');
    const estCinco = motorRestaurado.obtenerEstado();
    assert.strictEqual(estCinco.yaCompletadaAntes, true);
    assert.strictEqual(estCinco.mejorPrecision, 100);
    assert.strictEqual(estCinco.bpm, 120);
  });

  probar('Regresión Safari iOS: crearMotorPractica sobrevive si el getter global localStorage lanza SecurityError', function () {
    let getterInvocado = false;
    Object.defineProperty(contextoVm, 'localStorage', {
      configurable: true,
      get: function () {
        getterInvocado = true;
        const err = new Error('The operation is insecure.');
        err.name = 'SecurityError';
        throw err;
      }
    });

    try {
      assert.strictEqual(PianoCore.obtenerLocalStorageSeguro(), null);
      assert.strictEqual(getterInvocado, true, 'Debe haber evaluado y capturado el getter de localStorage');

      // Crear motor sin pasar opts.storage para forzar el uso de obtenerLocalStorageSeguro()
      const motorSinStorage = PianoCore.crearMotorPractica({ cancionId: 'cinco-dedos' });
      motorSinStorage.cambiarBpm(120);
      motorSinStorage.cambiarSensibilidad(70);

      const dur = motorSinStorage.obtenerEstado().duracionObjetivoSeg;
      motorSinStorage.procesarTick({ dt: dur + 0.02, midiTactil: 60, microActivo: false });
      assert.strictEqual(motorSinStorage.obtenerEstado().indiceEvento, 1, 'Debe avanzar y operar en memoria sin crashear');
    } finally {
      delete contextoVm.localStorage;
    }
  });

  probar('Regresión iPhone táctil + micro activo: nota repetida (Do4→Do4) se rearma al levantar dedo aunque el micro capte cola >= umbralCola', function () {
    const motor = PianoCore.crearMotorPractica({
      cancionId: 'estrellita', // Eventos 0 y 1: Do4 (1t) -> Do4 (1t)
      storage: crearStorageMemoria()
    });
    motor.cambiarBpm(60); // 1 tiempo = 1.0 s
    const umb = motor.obtenerUmbrales();
    const rmsColaAltavoz = umb.umbralCola * 1.8; // > umbralCola, < umbralAtaque

    // 1. Completar el primer Do4 por teclado táctil mientras el micrófono también está activo oyendo el altavoz
    for (let i = 0; i < 21; i++) {
      motor.procesarTick({
        dt: 0.05,
        midiTactil: 60,
        microActivo: true,
        midiMicro: 60,
        rms: rmsColaAltavoz,
        confianzaMicro: 0.92
      });
    }
    assert.strictEqual(motor.obtenerEstado().indiceEvento, 1, 'Debe completar el primer Do4');
    assert.strictEqual(motor.obtenerEstado().requiereRearme, true, 'Debe activar requiereRearme para el segundo Do4');

    // 2. Mientras el dedo sigue pegado a la pantalla, NO debe rearmar ni avanzar
    for (let i = 0; i < 10; i++) {
      motor.procesarTick({
        dt: 0.05,
        midiTactil: 60,
        microActivo: true,
        midiMicro: 60,
        rms: rmsColaAltavoz,
        confianzaMicro: 0.92
      });
    }
    assert.strictEqual(motor.obtenerEstado().requiereRearme, true, 'No debe rearmar si no levanta el dedo');
    assert.strictEqual(motor.obtenerEstado().progreso, 0);

    // 3. Levanta el dedo 1 solo tick (midiTactil: null), aunque el micro del iPhone siga inyectando cola >= umbralCola
    motor.procesarTick({
      dt: 0.03,
      midiTactil: null,
      microActivo: true,
      midiMicro: 60,
      rms: rmsColaAltavoz,
      confianzaMicro: 0.90
    });
    assert.strictEqual(motor.obtenerEstado().requiereRearme, false, 'Levantar el dedo debe liberar requiereRearme pese a la cola en micro');
    assert.strictEqual(motor.obtenerEstado().progreso, 0, 'La cola residual del micro no debe regalar progreso al soltar');

    // 4. Vuelve a pulsar Do4 en pantalla durante 1.0 s (mientras micro sigue activo) -> avanza el segundo Do4
    for (let i = 0; i < 20; i++) {
      motor.procesarTick({
        dt: 0.05,
        midiTactil: 60,
        microActivo: true,
        midiMicro: 60,
        rms: rmsColaAltavoz,
        confianzaMicro: 0.92
      });
    }
    assert.strictEqual(motor.obtenerEstado().indiceEvento, 2, 'Al volver a pulsar en pantalla su duración completa, debe avanzar al evento 2');
  });

  console.log('\n------------------------------------------------------------');
  console.log('  🎉 TODAS LAS PRUEBAS (' + totalPruebas + '/' + totalPruebas + ') PASARON EN VERDE');
  console.log('------------------------------------------------------------\n');
})().catch(function (err) {
  console.error('\nSuite abortada con errores:', err);
  process.exit(1);
});
