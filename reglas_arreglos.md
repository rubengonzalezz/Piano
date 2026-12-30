# Reglas de Arreglos Musicales y Validación — Piano en Español

Este documento define las normas estrictas de calidad musical, pedagógica y legal que deben cumplir todas las obras de la biblioteca (las 6 obras actuales × 3 niveles = 18 arreglos) y cualquier obra futura que se importe en la Fase 3 (por ejemplo desde MusicXML).

---

## 1. Reglas de arreglo por nivel

### Principiante
- **Melodía (mano derecha):** intacta respecto a la obra original, sin alterar notas ni recortar duraciones con silencios artificiales.
- **Armonía (mano izquierda):** **exactamente una nota por compás** siguiendo la armonía real de la obra, sin acordes simultáneos.
  - **Única excepción permitida:** cadencia final auténtica (`V → I` o `I → V` previa a la resolución final, p. ej. `Sol2 → Do3` en el compás 8 del *Himno de la Alegría* o `Do3 → Sol2` en el compás 7 de *Cumpleaños feliz*), siempre documentada explícitamente en `excepcionesArmonicas` y con máximo 2 notas en ese compás.
- **Posición de cinco dedos y detección algorítmica de desplazamientos (`DESPLAZAMIENTO_MANO_SIN_MARCAR`):** cada mano se mantiene en una ventana activa de 5 grados diatónicos (`maxGrado - minGrado <= 4`) siempre que la obra lo permita (*Ejercicio de cinco dedos* e *Himno de la Alegría* no requieren desplazamiento). Cuando la melodía o el bajo original exceden los 5 grados (*Estrellita*, *Cumpleaños feliz*, *Para Elisa* y *Canon*) sin simplificar la melodía, el validador recorre cronológicamente cada mano y **exige** (error bloqueante `DESPLAZAMIENTO_MANO_SIN_MARCAR`) una entrada estructurada en `cambiosPosicion` para ese compás y tiempo exacto (`{ compas, tiempoInicio, mano, notaDestinoMidi, notaDestinoNombre, rangoNuevo: [midiMin, midiMax], mensaje }`), reiniciando la ventana de 5 dedos tras cada desplazamiento y habilitando el aviso anticipado (1–2 notas antes) en la práctica.

### Intermedio
- **Armonía (mano izquierda):** quintas justas o acordes sencillos de **2 notas** en blancas (o pulso tradicional característico documentado, como patrón de vals en `3/4` o blancas con puntillo en `3/4`), respetando siempre la armonía real.
- **Digitación:** prohibidas las digitaciones anatómicamente imposibles y prohibido tocar **terceras** (3–4 semitonos) con dedos `5` y `1`.

### Experto
- **Armonía y textura:** tríadas completas de 3 notas (`5–3–1`) y arpegios clásicos reales cuando la obra lo pida (p. ej. `La2–Mi3–La3` con `5–2–1` en *Para Elisa*, bajo Alberti `5–1–3–1` en *Estrellita*, arpegios canónicos `5–2–1–2` en *Canon*), con digitación pianística real y verificada.

---

## 2. Compases, anacrusa y sincronización entre manos

1. **Sincronización exacta:** la suma total de tiempos de la mano derecha y de la mano izquierda debe ser idéntica (`|totalDer - totalIzq| < 0,0001`).
2. **Suma exacta por compás:** cada compás completo suma exactamente los tiempos de la indicación de compás (`4/4` = 4 tiempos, `3/4` = 3 tiempos, `2/4` = 2 tiempos), y ningún evento cruza una barra divisoria de compás.
3. **Anacrusa y compensación obligatoria:** cuando una obra comienza en anacrusa (`anacrusaTiempos > 0`, p. ej. *Cumpleaños feliz* y *Para Elisa*), la anacrusa ocupa el **compás 0** (antes de la 1.ª barra divisoria, donde aparece el número de compás `1`), y el **último compás se compensa** de forma que `anacrusaTiempos + duracionUltimoCompas === tiemposPorCompas` (p. ej. `1 + 2 = 3` en `3/4`).
4. **Figuras estándar:** todas las notas y silencios emplean duraciones reales reconocidas (`4`, `3`, `2`, `1.5`, `1`, `0.75`, `0.5`, `0.25` tiempos).

---

## 3. Coherencia armónica y cierre en tónica

1. **Coherencia en frases repetidas:** cuando dos compases completos tienen exactamente la misma melodía en la mano derecha, la mano izquierda debe mantener una armonía coherente. Cualquier variación intencionada (como una semicadencia en dominante `V` frente a una cadencia conclusiva `V → I`) debe declararse en `excepcionesArmonicas` con su compás y motivo musical.
2. **Cierre en tónica:** salvo que exista una `cadenciaFinalIntencionada` documentada explícitamente, toda obra y nivel debe resolver al final sobre la tónica de su `tonalidad`:
   - La nota más grave del último evento real de la mano izquierda debe ser la fundamental de la tónica.
   - El último evento real de la mano derecha debe pertenecer a la tríada de tónica (fundamental, 3.ª o 5.ª).

3. **Pertenencia a tonalidad y alteraciones permitidas (`ALTERACION_FUERA_DE_TONALIDAD`):** toda nota de ambas manos y de los 3 niveles debe pertenecer a la escala diatónica de `obra.tonalidad` (`mayor`: `[0,2,4,5,7,9,11]`, `menor`: `[0,2,3,5,7,8,10]` desplazada por `tonicaClase`), o figurar explícitamente en `alteracionesPermitidas` (p. ej. `[3, 8]` en *Para Elisa* para `Re#` y `Sol#` de Beethoven; `[]` en las 5 obras en Do mayor) o en `excepcionesArmonicas` para ese compás. Cualquier nota cromática no declarada bloquea la obra en cuarentena.

---

## 4. Digitación pianística plausible

- Todo evento de nota debe declarar exactamente tantos dedos (`1` a `5`) como notas simultáneas contenga.
- **Sin dedos duplicados:** en un acorde simultáneo jamás puede repetirse el mismo dedo (p. ej. `[3, 3]` es error bloqueante).
- **Orden anatómico:** ordenando las notas de grave a aguda, los dedos de la mano izquierda son estrictamente decrecientes (`5 > 3 > 1`) y los de la mano derecha estrictamente crecientes (`1 < 3 < 5`).
- **Regla anti-tercera 5–1:** prohibido asignar los dedos `5` y `1` a un intervalo simultáneo de `<= 4` semitonos (segunda o tercera).
- **Alcance físico:** prohibidos acordes simultáneos con apertura `> 14` semitonos entre dedos `1` y `5`, o `> 8` semitonos entre dedos contiguos sin pulgar (`2–3`, `3–4`, `4–5`), así como saltos `> 14` semitonos entre notas consecutivas sin cambio de posición documentado.

---

## 5. Grafía musical y notación en español

- **Notación:** 100 % en español (`Do`, `Do#`, `Re`, `Re#`, `Mi`, `Fa`, `Fa#`, `Sol`, `Sol#`, `La`, `La#`, `Si` con octava).
- **Líneas adicionales verificadas:**
  - Clave de Sol (líneas `Mi4` a `Fa5`): toda nota `<= Do4` o `>= La5` lleva todas sus líneas adicionales exactas.
  - Clave de Fa (líneas `Sol2` a `La3`): toda nota `<= Mi2` o `>= Do4` lleva todas sus líneas adicionales exactas.
- **Silencios con grafía real:** silencio de compás completo/redonda colgado bajo la 4.ª línea, silencio de blanca apoyado sobre la 3.ª línea, silencio de negra caligráfico relleno, silencios de corchea y semicorchea con cabeza en gota y banderas curvas.

---

## 6. Procedencia, licencia libre y cuarentena (Fase 3)

- **Procedencia y licencia obligatorias:** cada obra debe declarar `procedencia` (`tipo`, `obraOriginal`, `compositor`, `fuente`) y `licencia` con `libre: true`, `verificada: true`, `comercial: false` y un código de licencia libre reconocida (`Dominio Público`, `Public Domain`, `CC0`, `CC-BY`, `Creative Commons`).
- **Bloqueo anti-marcas propietarias (`PROCEDENCIA_O_LICENCIA_PROPIETARIA`):** el validador rechaza automáticamente en cuarentena cualquier obra cuya procedencia o licencia mencione plataformas/editoriales comerciales o avisos de derechos reservados (`flowkey`, `simply piano`, `yousician`, `musicnotes`, `sheetmusicplus`, `hal leonard`, `all rights reserved`, `todos los derechos`, `copyright`, `©`, `Pro`), incluso si los booleanos `libre` / `comercial` fueron alterados.
- **Flujo de cuarentena (Fase 3):** cualquier obra futura (p. ej. importada desde MusicXML) pasa por `PianoCore.prepararObraEnCuarentena(obra)` → `PianoCore.validarObraMusical(obra)`. Si existe **un solo error bloqueante**, la obra queda en estado `'cuarentena'` (`publicable: false`) y el validador de biblioteca (`validarBibliotecaMusical`) bloquea automáticamente su publicación hasta corregir todos los fallos.
