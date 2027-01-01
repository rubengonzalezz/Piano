#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const rutaHtml = path.join(__dirname, 'index.html');
const html = fs.readFileSync(rutaHtml, 'utf8');
const matchScript = html.match(/<script>([\s\S]*?)<\/script>/);
if (!matchScript) {
  console.error('ERROR: No se encontró el bloque <script> en index.html');
  process.exit(1);
}

const sandbox = {
  console,
  Math,
  Date,
  setTimeout,
  clearTimeout,
  Float32Array,
  Int32Array,
  Uint8Array,
  Array,
  Object,
  Map,
  Set,
  Number,
  String,
  Boolean,
  Error,
  Promise,
  JSON
};
sandbox.globalThis = sandbox;
vm.runInNewContext(matchScript[1], sandbox, { filename: 'index.html' });

const Core = sandbox.PianoCore;
if (!Core || typeof Core.validarBibliotecaMusical !== 'function') {
  console.error('ERROR: PianoCore no expone validarBibliotecaMusical.');
  process.exit(1);
}

function clonarProfundo(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function buscarObra(id) {
  const obra = Core.CANCIONES.find(function (c) { return c.id === id; });
  assert.ok(obra, 'No se encontró la obra ' + id + ' en PianoCore.CANCIONES');
  return obra;
}

let fallos = 0;

console.log('====================================================================');
console.log('  VALIDADOR MUSICAL — BIBLIOTECA PERSONAL DE PIANO (TONALIDADES ORIGINALES)');
console.log('====================================================================');

// ---------------------------------------------------------------------------
// SECCIÓN 1: VALIDACIÓN COMPLETA DE LAS 6 OBRAS (NIVELES IDIOMÁTICOS REALES)
// ---------------------------------------------------------------------------
console.log('\n[SECCIÓN 1] Auditoría de las 6 obras y sus niveles idiomáticos reales\n');

const resArranque = Core.RESULTADO_VALIDACION_BIBLIOTECA;
const resultado = Core.validarBibliotecaMusical(Core.CANCIONES);

if (resArranque.totalEnCuarentena > 0 || Core.CANCIONES.length !== 6) {
  console.error(
    'FALLO: Al cargar la biblioteca quedaron ' + resArranque.totalEnCuarentena +
    ' obras en cuarentena (publicables: ' + Core.CANCIONES.length + '/6).'
  );
  resArranque.enCuarentena.forEach(function (item) {
    console.error('  - Obra bloqueada: ' + item.reporte.obraId);
    item.reporte.errores.forEach(function (e) {
      console.error('      [' + e.codigo + '] ' + e.mensaje);
    });
  });
  fallos++;
}

let totalArreglosVerificados = 0;
resultado.reportes.forEach(function (rep, idx) {
  const obra = buscarObra(rep.obraId);
  const estadoTxt = rep.publicable ? 'APROBADA' : 'BLOQUEADA (CUARENTENA)';
  const altTxt = (rep.tonalidad && rep.tonalidad.alteracionesArmadura && rep.tonalidad.alteracionesArmadura.length)
    ? (' [' + rep.tonalidad.alteracionesArmadura.join(', ') + ']')
    : ' [sin alteraciones]';
  const tonTxt = rep.tonalidad
    ? (rep.tonalidad.tonica + ' ' + rep.tonalidad.modo + altTxt + (obra.tonalidadLibre ? ' (tradicional sin tonalidad fija)' : ' (tonalidad original)'))
    : 'Sin tonalidad';
  const licTxt = rep.licencia ? rep.licencia.codigo : 'Sin licencia';
  const procTxt = rep.procedencia ? (rep.procedencia.obraOriginal + ' · ' + rep.procedencia.compositor) : 'Sin procedencia';

  console.log((idx + 1) + '. ' + rep.titulo + ' (' + rep.obraId + ') — ' + estadoTxt);
  console.log('   Tonalidad: ' + tonTxt + ' | Procedencia: ' + procTxt);
  console.log('   Licencia: ' + licTxt);

  const nivelesLista = obra.nivelesDisponibles || ['principiante', 'intermedio', 'experto'];
  nivelesLista.forEach(function (niv) {
    const r = rep.resumenPorNivel[niv];
    if (!r) return;
    totalArreglosVerificados++;
    const anaTxt = r.anacrusaTiempos > 0 ? (' · anacrusa ' + r.anacrusaTiempos + 't compensada') : '';
    const durTxt = r.duracionTexto ? (' · ~' + r.duracionTexto + ' a ' + r.bpmRecomendado + ' BPM') : '';
    const etiqueta = (obra.niveles && obra.niveles[niv] && obra.niveles[niv].nivelEtiqueta) || Core.ETIQUETAS_NIVEL[niv];
    console.log(
      '   - ' + etiqueta.padEnd(26) + ': ' +
      r.compas + ', ' + String(r.compases).padStart(2) + ' compases (' + r.totalTiempos + 't' + durTxt + ')' +
      anaTxt + ' · ' + r.notasLineasAdicionales + ' notas con líneas adicionales verificadas'
    );
    if (niv === 'principiante') {
      const desps = r.desplazamientosValidados || [];
      if (desps.length === 0) {
        console.log('     Desplazamientos Principiante: 0 (cabe íntegramente en posición fija de 5 dedos)');
      } else {
        console.log('     Desplazamientos Principiante validados (' + desps.length + '):');
        desps.forEach(function (d) {
          console.log(
            '       · c.' + d.compas + ' (t=' + d.tiempoInicio + ', ' + d.mano + ' → ' + d.notaDestinoNombre +
            ', rango ' + Core.midiANombre(d.rangoNuevo[0]) + '–' + Core.midiANombre(d.rangoNuevo[1]) + '): «' + d.mensaje + '»'
          );
        });
      }
    }
  });

  if (rep.avisos.length > 0) {
    rep.avisos.forEach(function (a) {
      console.log('   [Aviso] ' + a.mensaje);
    });
  }
  if (rep.errores.length > 0) {
    fallos += rep.errores.length;
    rep.errores.forEach(function (e) {
      console.error('   [ERROR ' + e.codigo + '] ' + e.mensaje);
    });
  }
  console.log('');
});

console.log(
  'Resumen Sección 1: ' + resultado.totalPublicables + '/' + resultado.totalObras +
  ' obras APROBADAS (' + totalArreglosVerificados + ' arreglos idiomáticos verificados), ' +
  resultado.totalErrores + ' errores, ' + resultado.totalAvisos + ' avisos informativos.'
);

// ---------------------------------------------------------------------------
// SECCIÓN 2: PRUEBAS DORADAS NEGATIVAS (DETECCIÓN Y BLOQUEO EN CUARENTENA)
// ---------------------------------------------------------------------------
console.log('\n[SECCIÓN 2] Pruebas doradas negativas (demostración de detección y bloqueo)\n');

const himnoBase = buscarObra('himno-alegria');
const cumpleBase = buscarObra('cumpleanos');

function ejecutarPruebaDorada(numero, titulo, fnMutacion, codigosEsperados) {
  try {
    const candidata = fnMutacion();
    const resCuarentena = Core.prepararObraEnCuarentena(candidata);
    assert.strictEqual(resCuarentena.publicable, false, 'Debía bloquearse (publicable=false)');
    assert.strictEqual(resCuarentena.estadoCuarentena, 'cuarentena', 'Debía quedar en cuarentena');
    assert.strictEqual(resCuarentena.obra, null, 'Una obra bloqueada no debe pasar a la biblioteca');
    assert.strictEqual(resCuarentena.reporte.valido, false, 'reporte.valido debía ser false');

    const codigosHallados = resCuarentena.reporte.errores.map(function (e) { return e.codigo; });
    codigosEsperados.forEach(function (cod) {
      assert.ok(
        codigosHallados.includes(cod),
        'Faltó detectar el código ' + cod + '. Detectados: [' + codigosHallados.join(', ') + ']'
      );
    });

    console.log('  [OK] Dorada ' + numero + ': ' + titulo);
    console.log('       Bloqueada en cuarentena · Códigos detectados: ' + Array.from(new Set(codigosHallados)).join(', '));
  } catch (err) {
    fallos++;
    console.error('  [FALLO] Dorada ' + numero + ': ' + titulo + ' -> ' + err.message);
  }
}

// Dorada 1: Compás 6 de Himno (Principiante, Re mayor) cambiado a Re3(2), La2(2) en vez de La2(4)
ejecutarPruebaDorada(
  1,
  'Himno Principiante c.6 alterado a Re3(2)+La2(2) (incoherencia en frase repetida + >1 nota/compás)',
  function () {
    const copia = clonarProfundo(himnoBase);
    const izq = copia.niveles.principiante.pistas.izquierda;
    // Índice 5 es compás 6 (c.1..c.6 son 1 redonda por compás)
    izq.splice(
      5,
      1,
      { tipo: 'nota', notas: [50], tiempos: 2, figura: 'blanca', mano: 'izquierda', dedo: 2, dedos: [2] },
      { tipo: 'nota', notas: [45], tiempos: 2, figura: 'blanca', mano: 'izquierda', dedo: 5, dedos: [5] }
    );
    return copia;
  },
  ['INCOHERENCIA_ARMONICA_FRASE_REPETIDA', 'MAS_DE_UNA_NOTA_POR_COMPAS_PRINCIPIANTE']
);

// Dorada 2: Cierre de Himno Principiante en La2+Do#3 (fuera de tónica Re)
ejecutarPruebaDorada(
  2,
  'Himno Principiante cerrando en La2+Do#3 sin resolver en tónica Re',
  function () {
    const copia = clonarProfundo(himnoBase);
    const izq = copia.niveles.principiante.pistas.izquierda;
    izq[izq.length - 1] = {
      tipo: 'nota',
      notas: [45, 49],
      tiempos: 2,
      figura: 'blanca',
      mano: 'izquierda',
      dedo: 5,
      dedos: [5, 3]
    };
    return copia;
  },
  ['CIERRE_FUERA_DE_TONICA_IZQ']
);

// Dorada 3: Tercera (La2+Do#3) digitada con dedos [5, 1] en Intermedio
ejecutarPruebaDorada(
  3,
  'Tercera La2+Do#3 digitada con dedos imposibles [5, 1] en Himno Intermedio',
  function () {
    const copia = clonarProfundo(himnoBase);
    const izq = copia.niveles.intermedio.pistas.izquierda;
    izq[2] = {
      tipo: 'nota',
      notas: [45, 49],
      tiempos: 2,
      figura: 'blanca',
      mano: 'izquierda',
      dedo: 5,
      dedos: [5, 1]
    };
    return copia;
  },
  ['TERCERA_CON_DEDOS_5_Y_1']
);

// Dorada 4: Dedo repetido [3, 3] en acorde simultáneo + salto imposible >14 st sin cambio de posición
ejecutarPruebaDorada(
  4,
  'Dedo repetido [3, 3] en acorde simultáneo y salto de 19 semitonos sin cambio de posición',
  function () {
    const copia = clonarProfundo(himnoBase);
    copia.niveles.intermedio.pistas.izquierda[0].dedos = [3, 3];
    copia.niveles.intermedio.pistas.izquierda[0].dedo = 3;
    // Salto de 19 semitonos en Principiante derecha (que no tiene cambiosPosicion)
    copia.niveles.principiante.pistas.derecha[1] = {
      tipo: 'nota',
      notas: [83], // Si5 (+19 st desde Mi4=64)
      tiempos: 1,
      figura: 'negra',
      mano: 'derecha',
      dedo: 5,
      dedos: [5]
    };
    return copia;
  },
  ['DEDO_DUPLICADO_ACORDE', 'SALTO_SIN_CAMBIO_POSICION']
);

// Dorada 5: Compás descuadrado + anacrusa mal compensada en Cumpleaños feliz
ejecutarPruebaDorada(
  5,
  'Compás con suma incorrecta (evento cruza barra) y anacrusa sin compensación en el compás final',
  function () {
    const copia = clonarProfundo(cumpleBase);
    // Romper compensación final de 2t -> 3t en derecha e izquierda (total 25t en vez de 24t)
    const der = copia.niveles.principiante.pistas.derecha;
    const izq = copia.niveles.principiante.pistas.izquierda;
    der[der.length - 1].tiempos = 3;
    der[der.length - 1].figura = 'blanca con puntillo';
    izq[izq.length - 1].tiempos = 3;
    izq[izq.length - 1].figura = 'blanca con puntillo';
    // En Intermedio: convertir 3ª nota (compás 1) en redonda (4t) en 3/4 -> cruza barra y suma 6t en c.1
    copia.niveles.intermedio.pistas.derecha[2].tiempos = 4;
    copia.niveles.intermedio.pistas.derecha[2].figura = 'redonda';
    return copia;
  },
  ['ANACRUSA_SIN_COMPENSAR', 'EVENTO_CRUZA_COMPAS', 'COMPAS_INCOMPLETO']
);

// Dorada 6: Falta de procedencia y licencia no libre (cuarentena obligatoria Fase 3)
ejecutarPruebaDorada(
  6,
  'Obra externa sin procedencia ni licencia libre verificada (bloqueo obligatorio en cuarentena)',
  function () {
    const copia = clonarProfundo(himnoBase);
    copia.id = 'importada-externa-prueba';
    copia.procedencia = null;
    copia.licencia = { codigo: 'Todos los derechos reservados', libre: false, verificada: false, comercial: true };
    return copia;
  },
  ['SIN_PROCEDENCIA', 'LICENCIA_NO_LIBRE']
);

// Dorada 7: Nota alterada incoherente fuera de tonalidad (Sol#4 en Himno Principiante Re mayor)
ejecutarPruebaDorada(
  7,
  'Nota alterada fuera de tonalidad (Sol#4 en Himno Principiante Re mayor sin alteracionesPermitidas)',
  function () {
    const copia = clonarProfundo(himnoBase);
    // Compás 1 (3ª nota): cambiar Sol4 (67) a Sol#4 (68)
    copia.niveles.principiante.pistas.derecha[2].notas = [68];
    return copia;
  },
  ['ALTERACION_FUERA_DE_TONALIDAD']
);

// Dorada 8: Procedencia y licencia comercial/propietaria disfrazada con libre=true, comercial=false
ejecutarPruebaDorada(
  8,
  'Procedencia/licencia propietaria disfrazada (flowkey.com / Flowkey Pro con libre=true, comercial=false)',
  function () {
    const copia = clonarProfundo(himnoBase);
    copia.id = 'importada-propietaria-prueba';
    copia.procedencia.fuente = 'Transcripción de flowkey.com';
    copia.licencia = { codigo: 'Flowkey Pro', libre: true, verificada: true, comercial: false };
    return copia;
  },
  ['PROCEDENCIA_O_LICENCIA_PROPIETARIA', 'LICENCIA_NO_LIBRE']
);

// Dorada 9: Eliminar un desplazamiento de mano en Principiante (Estrellita c.2 -> c.3 La4) -> DESPLAZAMIENTO_MANO_SIN_MARCAR
const estrellitaBase = buscarObra('estrellita');
ejecutarPruebaDorada(
  9,
  'Desplazamiento fuera de ventana de 5 dedos sin marcar en Estrellita Principiante (c.3 La4)',
  function () {
    const copia = clonarProfundo(estrellitaBase);
    copia.niveles.principiante.cambiosPosicion = copia.niveles.principiante.cambiosPosicion.filter(function (cp) {
      return cp.compas !== 2 && cp.compas !== 3;
    });
    return copia;
  },
  ['DESPLAZAMIENTO_MANO_SIN_MARCAR']
);

// Dorada 10: Obra clásica transportada fuera de su tonalidad original (Himno en Do mayor en vez de Re mayor)
ejecutarPruebaDorada(
  10,
  'Obra clásica transportada fuera de su tonalidad original (Himno transportado de Re mayor a Do mayor)',
  function () {
    const copia = clonarProfundo(himnoBase);
    copia.tonalidad = { tonica: 'Do', tonicaClase: 0, modo: 'mayor', alteracionesArmadura: [] };
    return copia;
  },
  ['TONALIDAD_TRANSPORTADA']
);

// Dorada 11: Dos niveles sin diferencia real de longitud, ritmo ni textura (duplicación de Principiante en Intermedio)
ejecutarPruebaDorada(
  11,
  'Nivel Intermedio sin diferencia real respecto a Principiante (misma longitud, ritmo y densidad)',
  function () {
    const copia = clonarProfundo(himnoBase);
    copia.niveles.intermedio = clonarProfundo(copia.niveles.principiante);
    copia.niveles.intermedio.nivelId = 'intermedio';
    return copia;
  },
  ['NIVEL_SIN_DIFERENCIA_REAL']
);

// Dorada 12: Patrón mecánico de engorde 1->2->3 sobre melodía y longitud idénticas (fórmula genérica prohibida)
ejecutarPruebaDorada(
  12,
  'Patrón mecánico de engorde 1->2->3 (melodía idéntica y misma duración con izquierda 1->2->3 notas)',
  function () {
    const copia = clonarProfundo(himnoBase);
    // Construye Intermedio y Experto copiando la misma melodía y longitud de Principiante, solo engordando izquierda 1->2->3
    const baseP = copia.niveles.principiante;
    const inter = clonarProfundo(baseP);
    inter.nivelId = 'intermedio';
    inter.pistas.izquierda = baseP.pistas.izquierda.map(function (ev) {
      const m = ev.notas[0];
      return {
        tipo: 'nota',
        notas: [m, m + 7],
        tiempos: ev.tiempos,
        figura: ev.figura,
        mano: 'izquierda',
        dedo: 5,
        dedos: [5, 1]
      };
    });
    const exp = clonarProfundo(baseP);
    exp.nivelId = 'experto';
    exp.pistas.izquierda = baseP.pistas.izquierda.map(function (ev) {
      const m = ev.notas[0];
      const tercera = (m % 12 === 2) ? (m + 4) : (m + 4);
      return {
        tipo: 'nota',
        notas: [m, tercera, m + 7],
        tiempos: ev.tiempos,
        figura: ev.figura,
        mano: 'izquierda',
        dedo: 5,
        dedos: [5, 3, 1]
      };
    });
    copia.niveles.intermedio = inter;
    copia.niveles.experto = exp;
    return copia;
  },
  ['PATRON_ENGORDE_1_2_3']
);

console.log('\n====================================================================');
if (fallos === 0) {
  console.log('RESULTADO FINAL: 100 % EN VERDE — 6/6 obras (' + totalArreglosVerificados + ' arreglos idiomáticos) + 12/12 pruebas doradas negativas.');
  process.exit(0);
} else {
  console.error('RESULTADO FINAL: ' + fallos + ' fallo(s) detectado(s).');
  process.exit(1);
}
