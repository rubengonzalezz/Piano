# Memoria del Proyecto — Piano Paso a Paso

## 1. Objetivo
Construir una webapp personal, 100 % gratuita, privada y en español (notas `Do, Re, Mi, Fa, Sol, La, Si`) para aprender y practicar piano real escuchando con el micrófono del móvil (iPhone a 30–60 cm) o en el ordenador, con modelo musical rítmico real desde el primer día y arquitectura evolutiva en 3 fases.

## 2. Equipo de trabajo
- **Coordinador:** Planifica fases, revisa riesgos técnicos, coordina entregas y mantiene este documento.
- **Constructor:** Escribe y ajusta el código en pasos pequeños y verificables ([index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html), [abrir_en_iphone.py](file:///Users/ruben/Desktop/PROYECTO%20PIANO/abrir_en_iphone.py), [verificar_fase1.js](file:///Users/ruben/Desktop/PROYECTO%20PIANO/verificar_fase1.js), [verificar_fase2.js](file:///Users/ruben/Desktop/PROYECTO%20PIANO/verificar_fase2.js)).
- **Checker:** Audita cada entrega contra los criterios de «Terminado significa» con pruebas adversarias (puntuación mínima 4/5 para aprobar; máximo 2 rondas automáticas por entrega).

## 3. Decisiones técnicas y de diseño
### Fase 1 (Aprobada 5/5 y validada por el usuario con su piano real)
1. **Una sola página 100 % autocontenida ([index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html)):** Cero librerías externas, cero CDNs, cero APIs de pago ni envío de audio fuera del dispositivo.
2. **Modelo musical real:** Eventos con `tipo`, `notas` (array MIDI), `tiempos` reales (`0.25` a `4`), `figura`, `mano`, `dedo`/`dedos` y `secciones`. Segundos dinámicos `(tiempos * 60) / bpm`.
3. **Detección monofónica YIN (`fftSize = 4096`):** Resuelve notas graves (`Sol2`, `La2`) con armónicos dominantes, prioridad honesta en Modo Espera, histéresis de decaimiento sin poner barra a cero y rearme en notas repetidas.
4. **Compatibilidad Safari iOS:** Fallback `{ audio: true }`, `navigator.audioSession`, recuperación de `AudioContext` `suspended`/`interrupted`, `Wake Lock`, `obtenerLocalStorageSeguro()` y servidor HTTPS local [abrir_en_iphone.py](file:///Users/ruben/Desktop/PROYECTO%20PIANO/abrir_en_iphone.py).

### Fase 2 — Bloque 1 (Aprobado 4/5: Interfaz estilo flowkey + 3 niveles + Partitura limpia + Scrubbing real)
5. **Rediseño sobrio en 2 pantallas (cero «AI slop»):**
   - `#vista-biblioteca`: diseño editorial claro (`#F6F6F4`) con repertorio de las 6 canciones, selector de 3 niveles por obra (`Principiante`, `Intermedio`, `Experto`), progreso guardado y modales aparte para calibración y ajustes de micrófono.
   - `#vista-practica` (`100dvh`, 50 % piano / 50 % partitura): en **Pausa** muestra `←`, `⏮` (volver al inicio), píldora `Título · Nivel ▾`, botón circular naranja `▶` central y 4 iconos con popovers blancos (**Bucle**, **Modo/Velocidad `50 %/75 %/100 %` + BPM**, **Elige una mano** con acompañamiento opcional, **Ajustes**); al pulsar **`▶`** se ocultan los menús y queda solo pausa discreta `❚❚` + 6 barritas de micrófono, nombres de nota sobre cada tecla activa y check verde `✓` al acertar.
6. **18 arreglos propios (6 canciones × 3 niveles) con armonía auténtica en mano izquierda:**
   - **Principiante:** melodía clara + bajos armónicamente fieles y primeras díadas de 2 notas en cadencias (ej. *Himno de la Alegría* en Do mayor con `Do3`, `Sol2`, díadas `Sol2+Re3` en c.4 y `Do3+Sol3` en c.8).
   - **Intermedio:** secciones ampliadas (ej. sección B de *Himno de la Alegría*, arpegios `La2–Mi3–La3` de *Para Elisa*, vals en *Cumpleaños feliz*) con díadas armónicas de 2 notas.
   - **Experto:** versiones completas con tríadas/arpegios en izquierda y pasajes más fluidos en derecha.
7. **Piano de 88 teclas + Manos SVG multi-dedo + `Shift + clic` en Mac:** Turquesa `#1E9E89` (derecha) y naranja `#E8891E` (izquierda); manos SVG posicionan todos los dedos activos en acordes de 2–3 notas con **0 px de desfase** en iPhone vertical y horizontal; en Mac, `Shift + clic` permite probar acordes con un solo ratón y `Espacio` / `←` / `→` controlan pausa y navegación.
8. **Partitura blanca Grand Staff SVG grande y limpia + Scrubbing real:**
   - Base `ALTO_BASE_PARTITURA = 248`, escalado dinámico `150..370 px` compartido 1:1 entre Claves y Pentagrama (aprovecha bien la pantalla del Mac sin recortarse en iPhone).
   - Grabado editorial con **beaming real** en corcheas/semicorcheas (`129` barras verificadas sin errores), acordes sobre plica común y **nombre de la nota en español debajo de cada nota/acorde** (conmutador en Ajustes).
   - **Scrubbing real:** arrastrar el pentagrama hacia atrás/adelante mueve en vivo `motor.irAEvento` al paso bajo el cursor y conserva esa posición al soltar y al reanudar `▶`.

## 4. Limitaciones conocidas (honestidad técnica)
- **HTTPS obligatorio en iPhone (certificado local rechazado por Safari iOS):** Al probar [abrir_en_iphone.py](file:///Users/ruben/Desktop/PROYECTO%20PIANO/abrir_en_iphone.py), Safari en iPhone mostró *«no ha podido establecer una conexión segura con el servidor»* porque iOS actual rechaza certificados autofirmados locales servidos sobre IP con LibreSSL sin perfil CA instalado. **Decisión del usuario:** publicar [index.html](file:///Users/ruben/Desktop/PROYECTO%20PIANO/index.html) en **GitHub Pages** (100 % gratuito, HTTPS real reconocido por Apple, funciona sin el Mac y sin estar en la misma Wi-Fi; audio y progreso siguen 100 % en el iPhone). **Importante:** no subir jamás la carpeta `.cert_local/`.
- **Acústica real con acordes por micrófono (medido a 48 kHz con inarmonicidad de piano):**
  - **1 nota (YIN):** probado ya por el usuario con su piano real con buena respuesta.
  - **2 notas simultáneas:** **99,7 % (359/360)** equilibrado, **100 % (360/360)** desbalanceado, **0 %** falsos positivos.
  - **3 notas simultáneas:** **90,0 % (162/180)** equilibrado, **87,2 % (157/180)** desbalanceado, **0 %** FP mano sola / ±1 semitono (2,8 % FP si falta 1 de 3 notas).
  - **4–5 notas simultáneas (nivel Experto / acorde final de Para Elisa Intermedio):** baja a **67,8 %** (4 notas) y **33,3 %** (5 notas) cuando hay duplicaciones de octava (`La2+Mi3+La3+La4`), por suma de techos armónicos; se ajustará en el siguiente pase antes de usar Experto con micrófono.
- **Detalles menores pendientes (no bloqueantes, señalados por el Checker):**
  1. Guardar el interruptor `Nombres en partitura` en `localStorage` (funciona en sesión, pero al recargar vuelve a activado).
  2. Micro-solapamiento de `yDedo` en 1 nota puntual de `para-elisa:experto` (compás 11).

## 5. Errores detectados y cómo se resolvieron
- **Fase 1 (Checker 3/5 → 5/5):** Corregidos `localStorage` `SecurityError`, corte de voces largas al detener, rearme táctil con micro encendido, carrera asíncrona `pointerup` y guard `abriendoMicro`.
- **Fase 2 — Bloque 1, Ronda 1–2 (Checker 2/5 → 3/5):** Resueltos Goertzel 48 kHz, persistencia DOM de tiradores, escala compartida Claves↔Pentagrama y scroll de popovers.
- **Fase 2 — Bloque 1, Pulido visual + 3 niveles (Checker 4/5):**
  1. *Manos SVG desalineadas en iPhone vertical (`390 px`):* Corregido dividiendo entre `geomReferenciaUnitaria88.anchoBlanca` y bajando clamp mínimo a `320 px` → **0 px de desfase** en los 18 arreglos.
  2. *Salto en cascada al arrastrar `#tiradorBucleIzq`:* Resuelto con delta estable desde `pointerdown` (`xBaseSvg + dx / esc`) + `touch-action: none` y `pointercancel` → **0 saltos en cascada**.
  3. *Pentagrama inmóvil al arrastrar atrás:* Conectado el arrastre directamente a `motor.irAEvento(mejorIdx)` en vivo y al soltar.

## 6. Estado actual y qué fase toca
- **Fase 1:** Completa (`18/18` tests, 0 regresiones).
- **Fase 2 — Bloque 1:** Aprobado por el Checker (**4/5**, `15/15` tests en verde).
- **Siguiente paso:** Revisión visual del usuario en Mac e iPhone (comprobando el tamaño del pentagrama, los nombres debajo, el scrubbing hacia atrás y los 3 niveles) antes de abordar los 2 detalles menores y proponer las comprobaciones del siguiente bloque de Fase 2 (modo ritmo con metrónomo, lecciones guiadas o estadísticas).
