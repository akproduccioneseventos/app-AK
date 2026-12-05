# Lo que encontró otro y yo no vi

**Orden del dueño, 9 de septiembre de 2026:** *"cada cosa que Codex vea y vos no, sin que te
diga corregís tu método automáticamente; guardá eso"*.

**Para qué sirve esta lista, y no es para pedir perdón.** Cada vez que otro encuentra algo que a
mí se me pasó, lo que falló no fue la atención: **falló la pregunta que yo estaba haciendo**. Si
sólo se arregla el defecto, la próxima vez se me escapa otro igual. Acá queda escrito, para cada
hallazgo: qué era, **qué pregunta de mi método lo hubiera agarrado** —y si ninguna, cuál se
agregó— y el control que lo frena.

**Cómo se usa, sin que nadie lo pida:**

1. Aparece un hallazgo que yo no vi.
2. Antes de arreglarlo, la pregunta es: **¿por qué mi método no lo agarró?**
3. Si ninguna de mis preguntas lo hubiera agarrado, **se agrega la pregunta nueva** a
   `docs/COMO-AUDITAR.md` y se vuelve a pasar lo que toca plata con ella.
4. Se anota acá, con su control.

---

## 10 de octubre de 2026 — Foto negra en Touchpix y "sin revisar" tomado como "adulto" (órdenes 144 y 145, Codex)

- **Touchpix dibujaba un video oculto y pausado** (foto negra). Ya se había arreglado en la fotocabina (orden
  140) y **no se barrió el resto de las estaciones**: la misma forma estaba en Touchpix, el espejo mágico,
  Bogue, la 360, la barra y el buzón. Pregunta que lo hubiera agarrado: **al arreglar una forma, ¿dónde más
  está escrita igual?** (ya era la regla del 8 de octubre; esta vez el barrido se hizo y apareció más).
- **El muro convertía "no se pudo revisar" en "contenido adulto".** `imageAiSafe: input.revisionManual === false`
  da `false` cuando no se sabe. Efecto: fotos rechazadas sin que nadie lo viera, todos los videos de Bogue y 360
  rechazados, todas las fotos del tótem de la barra rechazadas con la publicación automática, y la pantalla
  anunciando "enviada". Pregunta nueva (la **48** de `docs/COMO-AUDITAR.md`): **cuando un dato puede ser "sí / no / no sé", ¿el "no sé" se trata como "no"?**
  Control: `la-foto-sin-revisar-queda-pendiente-no-rechazada.test.ts` y `espejo-guardada-no-es-publicada.test.ts`.
- **Una respuesta con `success: true` mientras el paso de adentro falló** (el posteo del muro): la pantalla
  anunciaba algo que no existía. Control: la respuesta distingue `publicado` / `pendiente_aprobacion` / `error` /
  `rechazado`, y el reintento de la misma captura solo repite el posteo.

Controles: `las-estaciones-aseguran-el-cuadro-antes-de-dibujar.test.ts` (recorre toda la app buscando
`drawImage` de un video sin el ayudante).

```comprobar
prueba: src/__tests__/las-estaciones-aseguran-el-cuadro-antes-de-dibujar.test.ts
prueba: src/__tests__/la-foto-sin-revisar-queda-pendiente-no-rechazada.test.ts
prueba: src/__tests__/espejo-guardada-no-es-publicada.test.ts
```

---

## 23 de septiembre de 2026 — Plata entre servidores, votos y permisos por fiesta (orden 81 de Codex)

Codex pidió revisar idempotencia, permisos del operador y conciliación. Revisándolo apareció
más de lo pedido, y ninguna pregunta mía lo hubiera agarrado:

- **Un cobro se perdía con dos operaciones a la vez**, aun en un solo servidor: confirmar,
  rechazar y borrar leían afuera del turno. La pregunta 8 existía y **no se había vuelto a
  pasar sobre esas cuatro funciones**.
- **Guardar la lista entera de presupuestos o facturas pisaba cobros y borraba lo que otro
  creó.** El turno cuida un servidor; la app corre en varios. Pregunta nueva: **22**.
- **Recibos de sueldo, gastos y cupones**, la misma forma. El cupón de un uso servía dos.
- **Votos repetidos, pedidos de trago a nombre de otro y operadores de otra fiesta manejando
  ésta.** Pregunta nueva: **23**.
- **Los ajustes del Video de Vida se podían cambiar sin cuenta.**

Controles: `la-plata-no-se-pierde-entre-servidores.test.ts`, `una-lista-vieja-no-borra-plata.test.ts`,
`un-cupon-de-un-uso-sirve-una-vez.test.ts`, `la-noche-no-se-maneja-de-costado.test.ts`.

```comprobar
prueba: src/__tests__/la-plata-no-se-pierde-entre-servidores.test.ts
prueba: src/__tests__/una-lista-vieja-no-borra-plata.test.ts
prueba: src/__tests__/un-cupon-de-un-uso-sirve-una-vez.test.ts
prueba: src/__tests__/la-noche-no-se-maneja-de-costado.test.ts
usa: conLosCobrosDeLaBase en src/lib/firebase-sync.ts
usa: requireEventPermission en src/app/actions/evento-en-vivo.ts
```

## 22 de septiembre de 2026 (tarde) — La fiesta entera saliendo por la pantalla publica (Codex)

**Qué era:** cinco funciones que tocan un invitado devolvían **la fiesta completa** —todos los
invitados con sus teléfonos y alergias, las mesas, los datos del cliente— y las cinco se pueden
llamar desde internet sin cuenta, porque las usa la pantalla pública de la invitación.

**Por qué mi método no lo agarró, y es lo importante:** yo había mirado **qué campos del
invitado** se devolvían, y me quedé discutiendo el QR. **No miré el resto del objeto que
viajaba al lado.** La pregunta que yo hacía era "¿este dato puede salir?"; la que faltaba es
**"¿qué MÁS sale junto con él?"**. El dato problemático no estaba pedido por nadie: venía de
arrastre porque la función de guardar devuelve todo.

**La pregunta que queda, y vale para toda acción pública:** *¿qué devuelve esta función,
entero?* No los campos que a uno le interesan: **el objeto completo que sale por el cable.** Si
adentro viene algo que el que llama no necesita, sobra, y si el que llama es cualquiera de
internet, es una fuga.

**Y la corrección de alcance, otra vez la misma:** cuando el dueño cerró la discusión del QR,
di el tema por cerrado entero. **Una decisión del dueño cierra lo que él decidió, no el archivo.**

**El control que lo frena:** `src/__tests__/la-pantalla-publica-no-devuelve-la-lista-de-invitados.test.ts`.

```comprobar
prueba: src/__tests__/la-pantalla-publica-no-devuelve-la-lista-de-invitados.test.ts
```

## 22 de septiembre de 2026 — Cuatro defectos del calendario (Codex)

**Qué eran:**

1. **Arrastrar una reunión reprogramaba la fiesta entera**, y le salía el aviso al cliente con
   la fecha nueva. Las reuniones y las fiestas se dibujan igual y las dos llevan el número de
   la fiesta; había una sola acción para las dos.
2. **Una fiesta con la fecha ilegible dejaba el calendario completamente vacío.** El error se
   comía la lista entera, y una agenda sin nada se ve igual que no tener fiestas.
3. **Las fiestas de noche aparecían al día siguiente**, y marcaban ocupado el día equivocado
   para vender.
4. **Una fecha imposible se guardaba como otra.** El 31 de febrero no falla: se corre solo al
   3 de marzo, se guarda cambiado y sale el aviso al cliente con ese día.

**Por qué mi método no los agarró.** El tercero sí lo tenía —la pregunta trece, la hora de
Uruguay— y **no lo volví a pasar por el calendario** cuando lo arreglé en el reporte de cobros:
ese es un error mío de alcance, no de método. Los otros tres **no los agarraba ninguna de las
diecinueve preguntas**: todas miran si algo funciona, ninguna preguntaba **sobre qué está
funcionando** ni qué pasa con el registro roto de al lado.

**Qué preguntas se agregaron:** la **20** —si dos cosas distintas se dibujan igual, ¿la acción
sabe cuál agarró?— y la **21** —un registro roto, ¿se lleva puesta la lista entera?—, las dos
en `docs/COMO-AUDITAR.md`.

**Y la corrección de alcance, que es la que más me importa:** cuando una pregunta del método
arregla un caso, **hay que barrer con ella los demás lugares que tengan la misma forma**, no
sólo el que se reportó. La pregunta trece estaba puesta desde el 8 de septiembre y el calendario
siguió contando los días en hora de Greenwich dos semanas más.

**El control que lo frena:** `src/__tests__/el-calendario-no-mueve-la-fiesta-equivocada.test.ts`,
con las cuatro comprobaciones, cada una probada rompiéndola.

```comprobar
prueba: src/__tests__/el-calendario-no-mueve-la-fiesta-equivocada.test.ts
```

## 8 de septiembre de 2026 — Cinco defectos contables (Codex)

**Qué eran:** un cobro que desaparecía cuando dos personas cobraban a la vez; una cuota que se
anunciaba cobrada —con mail al cliente— sin haberse guardado; una conciliación que fallaba en
silencio; un flujo de caja que mostraba cero cuando no había podido leer nada; y las facturas de
la empresa legibles por cualquiera del equipo con sesión.

**Por qué no los vi:** mis seis preguntas miraban si algo **está y funciona**. Los cinco estaban
escritos, alguien los llamaba, dejaban rastro y tenían pruebas en verde. **Vivían en el camino de
al lado**: el que se recorre cuando algo falla, o cuando dos personas hacen lo mismo a la vez.

**Qué pregunta se agregó:** la séptima —*¿qué pasa cuando falla, y qué pasa si son dos a la
vez?*—, en `docs/COMO-AUDITAR.md`. Con ella salieron **140 lugares más** en toda la app con la
misma forma, ninguno de los cuales se habría encontrado con las preguntas viejas.

```comprobar
prueba: src/__tests__/dos-cobros-a-la-vez-no-se-pisan.test.ts
prueba: src/__tests__/la-contabilidad-no-miente.test.ts
archivo: scripts/nadie-dice-que-si-sin-mirar.mjs
```

## 8 de septiembre de 2026 — La galería pública mostraba borradores (Codex)

**Qué era:** un borrador a medio escribir o una publicación programada para dentro de un mes
salían igual en la portada, a la vista de cualquiera.

**Por qué no lo vi:** ninguna de mis preguntas mira **quién puede ver lo que todavía no salió**.
Yo controlaba que las pantallas hicieran lo que dicen, no que lo que se muestra esté autorizado a
mostrarse.

**Qué se hace distinto:** en todo lo que se publica hacia afuera, la regla es **fallar cerrado**:
un estado que no está en la lista de lo autorizado, no sale. Una foto de menos no cuesta nada;
una de más puede ser la fiesta de un cliente antes de tiempo.

```comprobar
prueba: src/__tests__/la-web-no-muestra-ni-pierde-lo-que-no-debe.test.ts
```

## 9 de septiembre de 2026 — El 3D dibujaba una mesa donde había un arco (Codex)

**Qué era:** cualquier elemento que no fuera barra, pista o escenario se dibujaba como una mesa.
Y cargar un diseño guardado podía **duplicar las medidas**.

**Por qué no lo vi:** yo comprobaba que la pantalla del 3D abriera y dibujara algo. **Nunca
comprobé que dibujara lo mismo que el plano.** Que se vea no es que sea fiel.

**Qué se hace distinto:** cuando una pantalla **representa** otra cosa —un plano, una factura, un
presupuesto—, la pregunta no es "¿se ve?" sino **"¿coincide con lo que representa?"**. Va con las
medidas comparadas, no a ojo.

```comprobar
archivo: docs/ordenes/52-el-3d-muestra-lo-que-se-acordo.md
```

## 9 de septiembre de 2026 — El itinerario interno llegaba al cliente (Codex)

**Qué era:** al portal del cliente se le mandaba **el programa entero**, incluidos los momentos
que el equipo marca como internos —"cambio de turno del personal", "el padre llega tarde"— y las
notas internas de cada momento. Una de las dos pantallas del portal los mostraba tal cual, y la
otra los escondía **después de haberlos recibido**.

**Por qué no lo vi:** yo comprobaba que la pantalla escondiera lo que no corresponde. Nunca me
pregunté **qué se le manda al navegador**. Esconder algo que ya viajó no es esconderlo: el dato
está en la computadora del cliente igual.

**Qué pregunta se agregó:** en todo lo que sale hacia un cliente o un invitado, la pregunta no es
*"¿la pantalla lo muestra?"* sino **"¿el servidor se lo mandó?"**. Se filtra y se recorta en el
servidor, y la pantalla es la segunda barrera, no la primera.

**Y al pasar toda la app con la pregunta nueva apareció un segundo lugar, peor:** el muro de la
fiesta —el que abre **cualquier invitado** con el enlace— mandaba el mismo itinerario completo.
Ese no lo había reportado nadie: salió de aplicar la pregunta, que es exactamente para lo que
sirve agregarla.

```comprobar
prueba: src/__tests__/el-cliente-no-ve-lo-interno-del-itinerario.test.ts
usa: mapProgramaParaElCliente en src/lib/client-portal/public-fiesta.ts
usa: mapProgramaParaElCliente en src/lib/social-fiesta/public-event.ts
```

## 10 de septiembre de 2026 — El autoguardado del salón decía "guardado" sin guardar (Codex)

**Qué era:** el autoguardado de la distribución del salón llamaba al guardado, **tiraba el
resultado a la basura** y contestaba que había salido bien. Si el guardado fallaba, el cartel
decía "guardado" igual y el trabajo se perdía sin que nadie se enterara.

**Por qué no lo vi, y ahí está el agujero de verdad:** el control que persigue exactamente este
defecto en toda la app —`npm run "dice-que-si?"`— **sólo reconocía las funciones que escriben en
su firma que devuelven `{ success }`**. Y las funciones que usan las pantallas no lo escriben:
`src/app/actions/fiesta-actual.ts` tiene **57 puertas de paso de una línea** que le pasan la
pelota al módulo de abajo y heredan el resultado sin declararlo. O sea: el control miraba para el
lado del código que las pantallas **no** usan.

**Qué se hace distinto:** el control ahora **sigue la cadena**. Si una función no hace más que
devolver lo que devuelve otra que sí promete `{ success }`, también devuelve el error. Al
encenderlo aparecieron **cuatro** lugares, no uno: el que reportó Codex, la captura de la vista 3D
—que anunciaba "preview guardado en el portal del cliente"—, el autoguardado del planificador de
costos y el cronograma sugerido. Los tres últimos no los había reportado nadie: salieron de
arreglar el método, que es para lo que sirve.

**La regla que queda:** un control que reconoce cosas **por cómo están escritas** se escapa todo
lo que está escrito de otra manera. Antes de confiar en uno, hay que preguntarle **cuántas cosas
encontró de las que tendría que ver**, no si dio verde.

```comprobar
archivo: scripts/nadie-dice-que-si-sin-mirar.mjs
usa: siguiendoLasPuertasDePaso en scripts/nadie-dice-que-si-sin-mirar.mjs
```

## 10 de septiembre de 2026 — Dos toques al botón pagaban dos imágenes (Codex)

**Qué era:** la imagen del salón decorado que arma la inteligencia artificial **se paga por
unidad** y hay un tope de tres por fiesta. El tope se contaba antes de generar y se guardaba
después; entre esas dos cosas entraba otro pedido. Con dos imágenes hechas y lugar para una, dos
toques seguidos **pagaban dos**.

**Por qué no lo vi:** la séptima pregunta del método —*"¿qué pasa si dos personas lo hacen a la
vez?"*— la venía aplicando a lo que **guarda plata**: cobros, cuotas, facturas. No a lo que
**gasta** plata. Un tope que se cuenta afuera del turno no es un tope.

**Qué se hace distinto:** la pregunta de las dos personas a la vez se aplica igual a **todo cupo,
tope o saldo que autorice un gasto**, no sólo a lo que registra un cobro. Contar y gastar van
adentro del mismo turno.

```comprobar
prueba: src/__tests__/decoracion-no-gasta-de-mas.test.ts
usa: visualizacionesMutex en src/app/actions/fiesta/decoracion.actions.ts
```

## 10 de septiembre de 2026 — La nota "para el equipo" se le publicaba al cliente (Codex)

**Qué era:** el cuadro "Notas Generales" de la pantalla de decoración dice, en su propio texto
de ayuda, *"notas para el equipo"*. Y todo lo que el equipo escribía ahí se le publicaba al
cliente en su portal, tal cual.

**Por qué no lo vi:** el 9 de septiembre agregué la pregunta *"¿el servidor se lo mandó?"* y la
pasé por el itinerario, que era donde había aparecido el defecto. **No la pasé por los otros
campos que van al portal.** Agregar una pregunta y aplicarla sólo donde saltó el problema es
media pregunta.

**Qué se hace distinto:** cuando se agrega una pregunta al método, **se pasa por todo lo que
sale hacia un cliente o un invitado, no por el caso que la motivó**. Y hay una señal barata que
delata a estos: **si la pantalla que lo escribe dice "interno", "para el equipo" o "no mostrar",
ese campo no puede estar en ningún recorte que salga del servidor.** Es texto contra texto, se
busca en un minuto.

```comprobar
prueba: src/__tests__/la-decoracion-llega-al-cliente-como-es.test.ts
usa: notaDecoracionParaElCliente en src/lib/client-portal/public-fiesta.ts
```

## 14 de septiembre de 2026 — Guardar un cambio podía borrar el resto (Codex)

**Qué era:** cuando se guarda un cambio parcial —sólo el teléfono de un contacto, un dato de
ajustes— la app **lee lo que había, le suma lo nuevo y guarda el conjunto entero**. La función
que lee devolvía lo mismo —"nada"— en dos casos que no son iguales: cuando el documento **no
existe**, y cuando **no se pudo leer**. Con la base lenta o cortada, la app entendía que no había
nada y **guardaba encima sólo el pedacito nuevo. El resto se borraba**, sin aviso.

**Por qué no lo vi, y es la parte que corrijo del método.** Yo había mirado este mismo lugar dos
días antes, y lo miré bien: frené un cambio que le ponía un tope de espera a la lectura, y dije
que si esa lectura se pasaba del tope se borraba el resto. **Vi el peligro y lo até al cambio que
lo traía.** Nunca me pregunté si el mismo agujero estaba abierto sin ese cambio. Y lo estaba:
cualquier falla de lectura hace lo mismo.

**Qué se hace distinto:** cuando se rechaza un cambio porque **abre** un agujero, la pregunta que
sigue es *"¿ese agujero ya está abierto por otro lado?"*. Rechazar algo peligroso no arregla lo
que ya era peligroso. Es la misma forma del error de la nota interna: aplicar una pregunta nueva
sólo donde saltó, en vez de pasarla por todo.

**Y la regla de fondo que queda escrita:** una función que devuelve "no hay nada" **tiene que
distinguir "está vacío" de "no pude mirar"**, siempre que lo que devuelve se use para decidir qué
se guarda encima.

```comprobar
prueba: src/__tests__/guardar-un-cambio-no-borra-el-resto.test.ts
usa: leerGenericJsonParaGuardarEncima en src/lib/data-service.ts
```

## 16 de septiembre de 2026 — Arreglé un turno y rompí el de al lado (lo vio Codex)

**Qué era:** la fotocabina y el espejo quedaban colgados en "Subiendo..." para la persona
siguiente de la fila. Yo frené la entrega de Gemini por eso —bien frenada— y le indiqué que el
apagado de ese cartel fuera **sin condición**. Codex probó los dos turnos con una sonda sobre el
código real y mostró que mi indicación **arregla un caso y abre otro**: si la persona siguiente
ya empezó SU PROPIA subida, la respuesta tardía de la anterior **le apaga el cartel a ella**.

**Por qué no lo vi:** miré el turno que fallaba —la persona siguiente esperando— y no el turno de
al lado —la persona siguiente ya trabajando—. El cartel de subiendo es de la pantalla, no de la
persona, y con estado compartido entre turnos hay más de un camino.

**La pregunta que lo hubiera agarrado, y que queda puesta:** ante cualquier arreglo sobre estado
compartido, *"¿de quién es lo que estoy tocando, y qué pasa si el siguiente ya empezó lo suyo?"*.
Con su mitad obligatoria: **el turno nuevo limpia lo heredado**, en vez de confiar en que el que
termina tarde se abstenga.

**Y el corolario para las órdenes:** una comprobación no pide la forma del código —"que no haya
un `if` ahí"— sino el resultado en pantalla con las dos personas.

```comprobar
archivo: docs/ordenes/DEVOLUCION-48-entretenimiento-sesion-segura.md
```

## 16 de septiembre de 2026 — El trabajo que sale A MEDIAS, no el que falla (lo vio Codex)

**Qué era:** tres defectos de respaldos. Una copia a la que le faltaban partes se guardaba
**marcada como completa** —y la rotación borraba una copia vieja que sí estaba entera—; una
restauración que dejaba archivos afuera anunciaba **"Restauración Completa"**; y cualquiera con
sesión podía borrar respaldos o bajarse todo el negocio en un archivo.

**Por qué no lo vi:** mi séptima pregunta es *"¿qué pasa cuando falla?"*, y estos tres **no
fallan**: salen a medias y **terminan bien**. Devuelven éxito, escriben su registro y dejan la
pantalla en verde. El camino del medio —ni todo ni nada— no lo estaba mirando nadie.

**La pregunta nueva, que queda puesta en `docs/COMO-AUDITAR.md`:** *"¿puede terminar a medias y
decir que terminó?"*. Se aplica a todo lo que recorre una lista y sigue después de un tropiezo:
respaldos, restauraciones, importaciones, envíos en tanda, sincronizaciones.

**Y la regla de fondo:** lo que salió a medias **no puede decir que salió**, y sobre todo **no
puede pisar ni borrar lo anterior**, que es lo que convierte un aviso en una pérdida.

```comprobar
prueba: src/__tests__/el-respaldo-no-miente.test.ts
```

## 17 de septiembre de 2026 — El arreglo que tapa el caso ruidoso y deja el silencioso (lo vio Codex)

**Qué era:** dos arreglos MÍOS del día anterior, los dos incompletos por la misma razón.

- El respaldo frenaba cuando la lectura **tiraba un error**. Pero leer acá casi nunca tira error:
  devuelve vacío. El respaldo seguía guardando **cero datos marcados como copia completa**.
- El reporte ya comparaba días en vez de horas, pero tomaba el día **tal cual venía escrito**, y
  los cobros vienen con hora de Greenwich: los de la noche del último día seguían afuera.

**Por qué no lo vi:** arreglé **el caso que me contaron** y no recorrí los otros caminos por los
que entra el mismo dato. Le pregunté al código *"¿qué pasa cuando falla?"* y me quedé con la
forma ruidosa de fallar —la excepción— sin preguntarme **cómo falla esto en silencio**.

**La pregunta nueva, que queda puesta en `docs/COMO-AUDITAR.md`:** *"¿de cuántas formas puede
venir mal este dato, y cuál de ellas no hace ruido?"*. Un arreglo se prueba con **todas las
formas del dato** —vacío, con zona horaria, sin ella, a medias— no sólo con la que se reportó.

**Y el corolario, que vale para cualquier arreglo mío de acá en adelante:** **verificar un arreglo
propio es mirar el caso de al lado**, no repetir el caso que lo originó. Los dos defectos de este
día habrían aparecido escribiendo una segunda prueba con el dato entrando por la otra puerta.

```comprobar
prueba: src/__tests__/el-respaldo-no-miente.test.ts
prueba: src/__tests__/el-reporte-y-las-invitaciones-no-mienten.test.ts
```

## 17 de septiembre de 2026 — Lo que entra por una puerta pública, y la prueba que no puede fallar (lo vio Codex)

**Qué era:** tres defectos en la encuesta post fiesta. El botón quedaba en "Enviando..." para
siempre si se cortaba la señal; dos respuestas simultáneas perdían una; y se aceptaba cualquier
cosa que llegara del navegador —una nota de 99, y el campo interno que hace que **no se le pida
nunca más la reseña en Google a ese cliente**.

**Por qué no lo vi:** miré la encuesta como una pantalla del cliente y no como **una puerta
abierta al público**. Es de los poquísimos lugares de la app donde alguien sin cuenta manda datos
al servidor, y ahí la pregunta no es "¿funciona?" sino **"¿qué pasa si lo que llega no es lo que
manda la pantalla?"**. Con sesión, esa pregunta casi no hace falta; sin sesión, es la primera.

**La pregunta nueva, que queda puesta en `docs/COMO-AUDITAR.md`:** *"esto lo puede mandar
cualquiera: ¿qué campos se copian sin mirar?"*. Se aplica a todo lo que contesta un invitado o un
cliente sin cuenta: encuesta, confirmación de asistencia, buzón de recuerdos, muro.

**Y lo segundo, que me lo agarré yo solo al romper el control a propósito:** la prueba de "dos a
la vez" que escribí **no podía fallar**, porque la base de mentira devolvía siempre la misma lista
en memoria. Quedó anotado en la lista de errores de `CLAUDE.md`.

```comprobar
prueba: src/__tests__/la-encuesta-no-se-traga-cualquier-cosa.test.ts
prueba: src/__tests__/las-pantallas-publicas-no-quedan-colgadas.test.ts
```

## 18 de septiembre de 2026 — El control que mira un campo que no existe (lo vio Codex)

**Qué era:** el borrado de un equipo comprobaba que no estuviera asignado mirando `item.id` y
`item.activoId`. **Esos campos no existen en la lista de carga**, que guarda el equipo del
catálogo en `origenId`. El control parecía puesto y en los hechos sólo comparaba el nombre: con
renombrar el equipo se podía borrar igual.

**Por qué no lo vi:** mis preguntas comprueban que el control **exista** y que **alguien lo
llame**. Ninguna comprueba que **el campo que mira sea el que el dato tiene de verdad**. Un
control que lee un campo inexistente da siempre "no hay conflicto" y **se ve idéntico a uno que
funciona**.

**La pregunta nueva, puesta en `docs/COMO-AUDITAR.md`:** *"el campo que este control compara,
¿existe en el dato que le llega?"*. Se aplica a todo control de "no se puede borrar / no se puede
duplicar / ya está usado", que es donde una comparación que nunca acierta pasa desapercibida.

```comprobar
prueba: src/__tests__/no-se-borra-un-equipo-asignado.test.ts
```

## 20 de septiembre de 2026 — La direccion se perdia al pasar por el ingreso

**Que era:** al rebotar por la pantalla de ingreso, la app se quedaba con la ruta y tiraba
el `?fiestaId=...`. La pantalla volvia sin fiesta y quedaba cargando para siempre.

**Que pregunta lo hubiera agarrado:** ninguna de las que tenia. Todas miran la pantalla
abierta directo. **Pregunta nueva:** *"si esta pantalla se abre con datos en la direccion,
¿sobreviven a un rebote por el ingreso?"* — y su hermana: *"cuando falta ese dato, ¿la
pantalla lo dice, o se queda cargando?"*

**El control que lo frena:** `src/__tests__/al-volver-del-ingreso-no-se-pierde-la-fiesta.test.ts`.

```comprobar
prueba: src/__tests__/al-volver-del-ingreso-no-se-pierde-la-fiesta.test.ts
```

## 20 de septiembre de 2026 — Un campo que no existe, escondido en un `as any`

**Que era:** el indicador de preparacion leia `fiesta.planPago`, que no existe (es
`planDePagos`). Con `as any` el revisor de tipos no dice nada y la cuenta da cero para
siempre: 100% de preparacion con cuotas sin cobrar.

**Que pregunta lo hubiera agarrado:** ninguna. **Pregunta nueva:** *"cada `as any` que lee
un campo, ¿ese campo existe en el tipo? ¿Lo escribe alguien alguna vez?"* Un `as any` que
lee es una cuenta que puede estar dando cero desde siempre sin que nadie se entere.

**El control que lo frena:** `src/__tests__/el-indicador-de-preparacion-ve-las-cuotas.test.ts`,
y el barrido de todos los `as any` que leen campos queda como orden para Gemini.

```comprobar
prueba: src/__tests__/el-indicador-de-preparacion-ve-las-cuotas.test.ts
```

## 20 de septiembre de 2026 — Juntar renglones sin mirar la unidad

**Que era:** la lista de compras sumaba 200 g con 2 kg como si fueran lo mismo.

**Que pregunta lo hubiera agarrado:** ninguna de las mias miraba las claves con las que se
agrupa. **Pregunta nueva:** *"cuando se juntan cosas para sumarlas, ¿la clave incluye TODO lo
que las hace distintas (unidad, moneda, impuesto, fecha)? Si falta una, el total miente."*

**El control que lo frena:** `src/__tests__/la-lista-de-compras-no-suma-gramos-con-kilos.test.ts`.

```comprobar
prueba: src/__tests__/la-lista-de-compras-no-suma-gramos-con-kilos.test.ts
```

## 20 de septiembre de 2026 — Acciones ofrecidas a la inteligencia artificial que nadie ejecuta

**Que era:** el texto de instrucciones le ofrecia al asistente siete acciones y el servidor
ejecutaba dos. Contestaba como si hubiera hecho las otras cinco.

**Que pregunta lo hubiera agarrado:** ninguna. Las mias miran si algo que existe funciona;
esta mira **lo que se le promete a la inteligencia artificial**. **Pregunta nueva:** *"todo lo
que el asistente puede DECIDIR hacer, ¿alguien lo ejecuta? ¿Y lo que ejecuta, esta declarado?"*
Las tres listas —el tipo, las instrucciones y el ejecutor— tienen que decir lo mismo.

**El control que lo frena:** `src/__tests__/el-secretario-hace-lo-que-dice-que-hace.test.ts`.

```comprobar
prueba: src/__tests__/el-secretario-hace-lo-que-dice-que-hace.test.ts
```

## 20 de septiembre de 2026 — Controles dormidos, que es de donde sale casi todo lo que encuentra Codex

**Que era:** dos pruebas de comida apagadas hacia semanas, y una prueba de la vista 3D que
siempre salia por una puerta de emergencia. Ninguna estaba rota: **ninguna miraba**.

**Que pregunta lo hubiera agarrado:** ninguna de las mias mira a los controles. **Pregunta
nueva:** *"¿este control esta mirando de verdad, o se saltea solo cuando no encuentra datos?"*
Un control que se apaga solo es peor que no tenerlo, porque da verde.

**El control que lo frena:** `src/__tests__/ninguna-prueba-esta-apagada.test.ts`.

```comprobar
prueba: src/__tests__/ninguna-prueba-esta-apagada.test.ts
```

## 25 de septiembre de 2026 — Una acción pública que llama a una acción del equipo

**Qué era:** la barra atiende invitados y llamaba a dos acciones que piden sesión del equipo (la
limpieza del cache de insumos y la carta de la empresa). Una tiraba error y cortaba el pedido con
las botellas ya descontadas; la otra fallaba en silencio y mostraba la carta de fábrica. Lo
destapó una prueba de navegador de Gemini, no una auditoría mía.

**Qué pregunta lo hubiera agarrado:** ninguna. La 23 pregunta si lo que llega del invitado es de
esta fiesta; no pregunta **qué llama después**. Se agregó la **pregunta 24**: *"lo que atiende al
invitado, ¿llama a alguna acción que pida sesión del equipo?"*

**El control que lo frena:** `src/__tests__/el-invitado-pide-un-trago-sin-sesion.test.ts`, y el
barrido del resto de la app en la orden 83.

```comprobar
prueba: src/__tests__/el-invitado-pide-un-trago-sin-sesion.test.ts
```

## 25 de septiembre de 2026 — Dos escrituras que tienen que ir juntas, separadas (BAR01, Codex)

**Qué era:** la barra vaciaba la lista de botellas por devolver y después las devolvía, en dos
operaciones. Un corte del servidor en el medio perdía la devolución. Yo había mirado esa función
con la pregunta 22 (dos servidores a la vez) y la di por buena: **no pregunté qué pasa si el
servidor se corta entre dos pasos**.

**Pregunta nueva, la 25:** *"si el servidor se corta entre este paso y el siguiente, ¿queda algo
a medias sin rastro?"*

**El control que lo frena:** `src/__tests__/las-botellas-pendientes-no-se-pierden-si-se-corta.test.ts`.

```comprobar
prueba: src/__tests__/las-botellas-pendientes-no-se-pierden-si-se-corta.test.ts
```

## 25 de septiembre de 2026 — Una comprobación que no sabía pedir que algo se saque (Codex)

**Qué era:** la orden 76 pedía sacar una exclusión de una prueba y figuraba cumplida sin
hacerlo, porque `comprobar` sólo podía pedir que algo estuviera.

**Qué pregunta lo hubiera agarrado:** la de siempre al escribir `comprobar` —*"¿esto podría dar
verde sin que se haya hecho?"*— aplicada también a lo que la orden pide **sacar**.

**El control que lo frena:** el tipo `no-usa:` y la devolución 76b.

```comprobar
usa: no-usa en scripts/ordenes-cumplidas.mjs
```

## 25 de septiembre de 2026 — Arreglar de a uno lo que era una sola falla

**Qué era:** Codex encontró la misma falla (guardar la lista entera pisa lo de otro) en
incidentes, encuestas, logística y antes en cobros, prospectos y fotos. Yo la arreglaba lugar por
lugar y ya había escrito la pregunta 22, **pero no medí cuántos lugares tenían esa forma**: eran
unos 160. El dueño: *"estoy cansado, Codex sigue encontrando errores"*.

**Qué pregunta lo hubiera agarrado:** *"¿esta falla vive en un lugar, o en el mecanismo que usan
todos?"* Si vive en el mecanismo, se arregla en el mecanismo.

**El control que lo frena:** `src/__tests__/guardar-la-lista-no-pisa-lo-de-otro.test.ts`, contra
la forma de guardar que usan todos.

```comprobar
prueba: src/__tests__/guardar-la-lista-no-pisa-lo-de-otro.test.ts
```

## 25 de septiembre de 2026 — El mismo hallazgo dos veces: un bloque agregado sin su comprobación (Codex)

**Qué era:** la descarga del Video de Vida entregaba fotos de menos, o un archivo vacío, sin
avisar. Codex lo encontró el 19 de septiembre. Yo lo agregué como "Bloque 3" a la orden 69, que ya
estaba cumplida, **sin sumar su línea al bloque `comprobar`**. La orden siguió diciendo HECHA,
nadie lo programó, y Codex lo volvió a encontrar el 25. Encima escribí una orden nueva, la 87,
sin ver que ya estaba pedido. El dueño: *"ya te lo había pasado y volvió a pasar; tu mecanismo
falla"*.

**Qué pregunta lo hubiera agarrado:** *"¿cada bloque de la orden tiene su propia línea de
comprobación, o sólo el primero?"* Y antes de escribir una orden por un hallazgo: *"¿ya hay
una orden que nombre este archivo?"* (buscar la ruta en `docs/ordenes/`).

**El control que lo frena:** `bloquesSinComprobacion` en `scripts/ordenes-cumplidas.mjs`. Una
sección `## Bloque` que nombra un archivo que ninguna línea de `comprobar` mira cuenta como
falta. Lo prueba `src/__tests__/un-bloque-agregado-sin-comprobacion-no-da-hecha.test.ts`. Al
prenderlo aparecieron **16 bloques viejos** en la misma situación, y se revisaron uno por uno.

```comprobar
usa: bloquesSinComprobacion en scripts/ordenes-cumplidas.mjs
prueba: src/__tests__/un-bloque-agregado-sin-comprobacion-no-da-hecha.test.ts
prueba: src/__tests__/video-vida-descarga-avisa-lo-que-falta.test.ts
```

## 26 de septiembre de 2026 — La cabina con IA anunciaba fotos que no estaban (Codex, devolución 89)

**Qué era:** verifiqué la orden 89 y agregué yo mismo que una subida fallida fuera a la cola del
equipo. Pero no seguí el trabajo hasta el cartel final:
- la pantalla decía "¡Foto lista en la galería!" en todos los casos;
- la original que se prometía guardada no se guardaba antes de la IA;
- todas las capturas mandaban la misma identidad al tope de intentos.

**Qué pregunta lo hubiera agarrado:** la 27, nueva, en `docs/COMO-AUDITAR.md`: *lo que pasa a
segundo plano, ¿lleva todo su contexto, y el aviso final sale del resultado real?* También quedó
como pregunta 16 en `docs/ANTES-DE-ENTREGAR.md`.

**Segunda vuelta, mismo día:** Codex encontró además que la respuesta tardía de la IA de A cerraba la
captura de B y que el operador seguía trabado. La pregunta 27 sumó el punto 4: **el servidor compara
de qué captura es la respuesta**. Control: `src/__tests__/una-respuesta-tardia-no-pisa-la-captura-siguiente.test.ts`.

**El control que lo frena:** `src/__tests__/la-cabina-ia-no-anuncia-fotos-que-no-estan.test.ts`
(cada salida con su cartel, y la original retenida que la cola no sube antes de tiempo) y la prueba
de navegador `tests/e2e/89-ia-no-frena-la-fila.spec.ts`: una subida por captura, y sin señal no dice
"galería".

```comprobar
archivo: src/lib/touchpix/terminar-trabajo-ia.ts
usa: terminarTrabajoIA en src/app/evento/touchpix/[fiestaId]/page.tsx
usa: retenidaHasta en src/lib/offline/offline-sync-manager.ts
prueba: src/__tests__/una-respuesta-tardia-no-pisa-la-captura-siguiente.test.ts
prueba: src/__tests__/la-cabina-ia-no-anuncia-fotos-que-no-estan.test.ts
```

## 26 de septiembre de 2026 — La captura dependía del servidor y de un reloj (Codex, orden 91)

**Qué era:** en la segunda vuelta de la devolución 89 **yo mismo** puse la espera del aviso al
servidor antes de guardar la original. Y la retención de la original era un plazo fijo de tres
minutos: con la IA lenta se publicaban la original y el resultado.

**Qué pregunta lo hubiera agarrado:** el punto 5, nuevo, de la pregunta 27: *lo que protege al
trabajo, ¿depende de que siga vivo o de un reloj? ¿El guardado local espera a la red?*

**Barrido:** no hace falta orden para Gemini. La retención existe sólo en la cabina con IA, y
ninguna otra estación espera el aviso de "grabando" antes de guardar (se buscó `retenidaHasta` y
`await updateEntertainmentSessionStatus(... 'recording'`).

**El control que lo frena:** `src/__tests__/la-captura-sobrevive-al-servidor-y-a-la-ia-lenta.test.ts`.

```comprobar
usa: renovarOriginalesVivas en src/app/evento/touchpix/[fiestaId]/page.tsx
usa: reclamarOfflineMediaParaSubir en src/lib/offline/offline-sync-manager.ts
prueba: src/__tests__/la-captura-sobrevive-al-servidor-y-a-la-ia-lenta.test.ts
```

## 27 de septiembre de 2026 — "Aislado" y "publicada" comprobados en el paso del medio (Codex, orden 93)

**Qué era:**
- El entorno de pruebas limpiaba el ambiente del proceso, pero Next lee solo los `.env*` de la
  carpeta, así que una clave guardada en un archivo entraba igual.
- La cabina anunciaba "tu foto original ya se mandó a la galería" cuando la cola recién había
  reclamado la subida.

**Qué pregunta lo hubiera agarrado:** la 28, nueva: *lo que se promete, ¿se comprobó en el
último eslabón?* También quedó como pregunta 17 de `ANTES-DE-ENTREGAR.md`.

**Barrido:** no hace falta una orden nueva para Gemini. Los carteles de "subida" de las estaciones
ya los barrió la orden 90, que sale del resultado del servidor. Y el aislamiento es sólo del
entorno de pruebas.

```comprobar
usa: ambienteQueVeNext en scripts/entorno-de-pruebas.mjs
usa: anotarRescate en src/lib/offline/offline-sync-manager.ts
prueba: src/__tests__/el-entorno-aislado-no-lleva-credenciales-reales.test.ts
prueba: src/__tests__/la-captura-sobrevive-al-servidor-y-a-la-ia-lenta.test.ts
```

## 28 de septiembre de 2026 — Un pendiente del portal que llevaba a una sección oculta (Codex)

**Qué era:** el portal del cliente mostraba "Confirmar menú" aunque la sección del menú estuviera
oculta (modo simple, o menú apagado en los ajustes del portal). El botón no llevaba a nada.

**Qué pregunta lo hubiera agarrado:** la 29, nueva: *un botón que lleva a otro lado, ¿se muestra
con la misma condición que su destino?* También quedó como pregunta 18 de `ANTES-DE-ENTREGAR.md`.

**Barrido:** orden 96 para Gemini, sobre todos los enlaces a secciones y pantallas que se pueden
ocultar.

```comprobar
usa: showCatering && progress.areas.menu.status en src/app/portal-cliente/[id]/page.tsx
prueba: src/__tests__/el-pendiente-no-lleva-a-una-seccion-oculta.test.ts
```

## 28 de septiembre de 2026 — El simulador ignoraba el tipo de fiesta de las landings (Codex)

**Qué era:** la portada y las landings de bodas, quinceañeras y cumpleaños abrían el simulador con
`?tipo=...`, y el simulador sólo leía `eventType`: todos arrancaban en "Cumpleaños". Además, en la
computadora, la 360 y el espejo quedaban afuera del carrusel de tecnología.

**Qué pregunta lo hubiera agarrado:** la 30, nueva: *un enlace que lleva un dato, ¿el destino lee
ese nombre?* Queda también como pregunta 19 de `ANTES-DE-ENTREGAR.md`. Lo del carrusel lo
agarra la regla de `celular-primero`, que ya pedía probar en la computadora.

**Barrido:** bloques 3 y 4 de la orden 96.

```comprobar
usa: searchParams.get('tipo') en src/app/simulador-de-presupuesto/page.tsx
prueba: tests/e2e/el-simulador-respeta-el-tipo-de-fiesta.spec.ts
```

## El blog que escribe la IA prometía y citaba preferencias inventadas (Codex, 28/09/2026)

**Qué era:** artículos publicados solos decían "chispas frías seguras para interiores", "la mayoría
de los clientes de AK eligen…" y "el stock ya está cubierto". Revisé los textos fijos de la web
buscando promesas y no miré **lo que escribe la IA sola**, que nadie lee antes de publicarse.

**Qué pregunta lo hubiera agarrado:** *cuando una regla vale para lo que ve el cliente, ¿la conoce
también la IA que escribe para el cliente?* Una regla que sólo se aplica a los textos escritos a
mano deja abierta la puerta que más publica. Queda como pregunta 20 de `ANTES-DE-ENTREGAR.md`.

**Barrido:** bloque 6 de la orden 96 (la regla en la instrucción, el control antes de guardar y
los tres artículos corregidos).

```comprobar
usa: textoQuePromete en src/lib/blog-ai-generator.ts
prueba: src/__tests__/el-blog-no-promete.test.ts
```

## La medición de Google y Meta recibía las llaves privadas (Codex, 29/09/2026)

**Qué era:** el código de medición va en todas las pantallas y manda la dirección completa, con el
`token` del invitado o la llave del portal adentro. Revisé quién puede **abrir** cada pantalla
privada, nunca **a quién le mandamos** su dirección.

**Qué pregunta lo hubiera agarrado:** *¿a qué servicio de afuera le llega la dirección, o algún
dato, de una pantalla privada?* Medición, errores, chat, fuentes: cualquier script de terceros que
se cargue ahí. Queda como pregunta 21 de `ANTES-DE-ENTREGAR.md`.

**Barrido:** bloque nuevo de la orden 100.

```comprobar
archivo: src/lib/medicion-segura.ts
prueba: tests/e2e/medicion-no-envia-llaves.spec.ts
```

## 30/09/2026 — En el PDF del presupuesto, un nombre largo tapa "Invitados" (Codex)

**Qué era:** el nombre del cliente se escribía sin ancho máximo y, con dos nombres completos,
pisaba la columna de al lado. La prueba del PDF pasaba porque sólo miraba cantidad de páginas,
tamaño y peso.

**Qué pregunta lo hubiera agarrado:** *¿qué pasa con el texto más largo que puede escribir una
persona?* En un documento que se imprime o se manda, todo texto que viene del usuario tiene que
tener ancho máximo o salto de línea. Y una prueba de un PDF tiene que mirar **dónde** queda el
texto, no sólo que el archivo exista.

**Barrido:** bloque nuevo de la orden 100 para el presupuesto; los demás PDF (recibo, contrato,
orden de evento) quedan para cuando Gemini termine esa orden.

```comprobar
usa: splitTextToSize en src/lib/budget/simulator-budget-pdf.ts
```

## 01/10/2026 — Los hallazgos de Codex sobre la propuesta 1240 nunca entraron a esta lista

**Qué era:** Codex marcó 16 hallazgos sobre la entrega de las órdenes 95-97 (28/09). Se los pasé a
Gemini en devoluciones, pero **no los anoté acá**, así que nadie controlaba si seguían arreglados. El
1/10, a pedido del dueño, se revisaron: cuatro estaban arreglados y nueve seguían rotos (porciones de
cocina con 0 adultos, notas de la reunión que no se guardan, gasto de mantenimiento, orden de evento
cortada en 6, alerta de mantenimiento, ubicación del personal sin interruptor, escaneo de carga que
avisa antes de guardar, QR de equipos, horario de redes sin usar).

**Qué pregunta lo hubiera agarrado:** *¿cada hallazgo de otra revisión quedó anotado acá, con su
control?* Una devolución a Gemini no es un control: si no está en esta lista con su `comprobar`, se
olvida.

**Barrido:** orden 104.

```comprobar
no-usa: .slice(0, 6) en src/components/fiestas/panels/orden-de-evento.tsx
usa: cronogramaNotas en src/types/fiesta.ts
no-usa: void persistItemPatch en src/components/fiestas/panels/carga-operativa.tsx
```

## 02/10/2026 — Tres cosas de la 1248 que vio Codex y yo no

**Qué era:** un empleado tratado como dueño en la bandeja del asistente (`|| true`), dos tandas de
propuestas a la vez que dejaban una sola (un almacén nuevo, `asistente-propuestas.json`, guardado
con lectura afuera del turno), y el contrato que borraba la hora del evento al pasar la fecha a
letras.

**Por qué se me pasó:** revisé lo que la orden pedía y no le pasé las preguntas 22 y 23 a un
almacén que la entrega creó de cero. Y no me pregunté si un formateo **tira parte del dato**.

**Pregunta nueva:** *¿al pasar un dato escrito por una persona a otro formato, se pierde algo de lo
que escribió?* Se agregó a `docs/COMO-AUDITAR.md`. **Barrido:** orden 109.

```comprobar
usa: mutarPropuestas en src/lib/asistente/propuestas-service.ts
usa: fechaEventoEnTexto en src/lib/contract-template.ts
prueba: src/__tests__/el-contrato-no-pierde-la-hora-del-evento.test.ts
```

## 02/10/2026 — La "voz" del Parte de la mañana era un pitido, y entró en la 1248

**Qué era:** `/api/asistente/voz-parte` devuelve un tono armónico (`generarAudioWavSintetico`) y el
reproductor lo presenta como el parte hablado. Revisé la 1248 y no lo vi: miré permisos y plata,
no qué sale por el parlante.

**Pregunta que lo hubiera agarrado:** la 3 del método (*¿si falta algo, simula como si fuera real?*)
aplicada a **audio e imágenes**: abrir o escuchar el archivo que se entrega, no sólo ver que exista.
En la 1249 venían 11 imágenes que eran texto. **Barrido:** orden 110.

```comprobar
prueba: src/__tests__/las-imagenes-de-tecnologia-son-imagenes.test.ts
usa: reproducirVozReal en src/components/mi-dia/ParteDeLaMananaPlayer.tsx
usa: SpeechSynthesisUtterance en src/lib/asistente/reproductor-voz.ts
```

## 02/10/2026 — Cinco hallazgos de Codex en cobros, área que yo daba por auditada

**Qué era:** el paso al presupuesto que tira en vez de devolver error (pago duplicado al
reintentar), dos cuotas a la vez que se pisaban, un rechazo que la pantalla no mostraba, la
tolerancia regalada en cada pago, y los centavos perdidos fuera de pesos.

**Por qué se me pasó:** la pregunta 8 mira el error **devuelto**; nadie preguntaba por el error
**tirado** ni por el reintento. Y las cuotas no tenían la pregunta 22 (dos servidores) puesta
porque no pasaban por `cambiarCobrosDelPresupuesto`. **Pregunta nueva: la 32.** El barrido de esa
pregunta es mío (sólo aplica a plata).

```comprobar
prueba: src/__tests__/los-cobros-de-factura-no-se-duplican-ni-pasan-la-tolerancia.test.ts
prueba: src/__tests__/dos-cuotas-a-la-vez-no-se-pisan.test.ts
```


## 03/10/2026 — La lista de invitados se podía pedir desde internet (Codex, PER01)

**Qué era:** `getInvitados`, acción del servidor que importa una pantalla del navegador, devolvía
teléfono y credencial de todos los invitados sin pedir sesión.

**Por qué se me pasó:** miraba si la pantalla estaba protegida, no si la función lo estaba. Una
función de un archivo `'use server'` que usa una pantalla del navegador la puede llamar cualquiera.
**Pregunta nueva: la 33.** El barrido es mío (es quién ve qué): seis candidatas, ninguna más real.

```comprobar
prueba: src/__tests__/la-lista-de-invitados-pide-sesion.test.ts
```

## 03/10/2026 — El "ya estaba, listo" de mi arreglo de cobros mentía (Codex, COB06 a COB09)

**Qué era:** mi arreglo del reintento contestaba "listo" con la factura vieja aunque el cobro no
hubiera llegado al presupuesto, aceptaba un reintento con otro importe, el recibo con centavos
decía "undefined" y el aviso prometía "se concilia solo".

**Por qué se me pasó:** miré que no se duplicara, no **qué se contesta** cuando ya estaba. **Pregunta
nueva: la 34.** El barrido es mío (sólo aplica a plata): las otras operaciones con identidad de
reintento son las de esta misma función.

```comprobar
prueba: src/__tests__/cobros-1254-no-dan-exitos-falsos.test.ts
```

## 05/10/2026 — Diez acciones de plata y personas que sólo pedían sesión (Codex, auditoría 66)

**Qué era:** presupuestos con cobros, insumos, barra, lista de invitados y permiso de operador
abiertos a cualquiera con sesión, incluido el personal. Y cinco fallos más: enlace vencido del
personal, coordenadas inválidas, dos canciones que se pisaban, candado de tareas entre servidores
y tareas fallidas anotadas como corridas.

**Por qué se me pasó:** mi pregunta era "¿pide sesión?" y la respuesta era sí. La pregunta tenía que
ser "¿pide el permiso del perfil?". **Pregunta nueva: la 35.** El barrido es mío (son permisos):
se pasó por insumos, presupuestos, barra, invitados y estaciones.

```comprobar
prueba: src/__tests__/auditoria-66-quien-ve-que.test.ts
prueba: src/__tests__/auditoria-66-insumos-no-se-ajustan-dos-veces.test.ts
```

## 05/10/2026 — El CRM, el contrato en papel y la ficha del personal, abiertos a cualquier sesión

**Qué era:** al pasar las 35 preguntas por toda la app aparecieron ocho áreas más que pedían sólo
sesión, entre ellas el CRM con los teléfonos de los prospectos y la seña, y el contrato en papel
que da la fiesta por contratada.

**Por qué se me pasó:** el barrido de la pregunta 35 lo hice sobre las áreas que había marcado
Codex, no sobre toda la app. Y la pregunta 32 (qué pasa si el segundo paso tira) la pasé por los
cobros de facturas y no por la seña. **Lo que cambia:** el control nuevo recorre cada acción de
esas áreas y falla si alguna se conforma con la sesión; cuando una pregunta nueva toca permisos,
se barre toda la carpeta de acciones, no la lista del informe.

```comprobar
prueba: src/__tests__/auditoria-35-quien-ve-que.test.ts
```

## 06/10/2026 — La puerta general de las fiestas aceptaba cualquier sesión (Codex, auditoría 69)

**Qué era:** `requireFiestaWriteAccess`, `getFiestaById`, la lista y el historial de fiestas
trataban como equipo a cualquiera con sesión, incluido el personal, que no tiene permisos.

**Por qué se me pasó:** en el barrido de la pregunta 35 conté como "pide permiso" a toda acción que
llamaba a una puerta con nombre de permiso (`requireFiestaWriteAccess`), sin abrir la puerta para
ver qué pedía por dentro. **Lo que cambia:** al aplicar la pregunta 35, se abre cada puerta de
paso hasta el control real; una puerta que termina en "tiene sesión" es un hallazgo.

```comprobar
prueba: src/__tests__/frontera-general-de-fiestas.test.ts
```

## 06/10/2026 — Cobros y gastos con sólo sesión, el plan viejo y el saldo sin ajuste (Codex, auditoría 70)

**Qué era:** las acciones que escriben cobros pedían sesión (las de lectura sí miraban el
perfil); los gastos, igual; el plan de cuotas guardaba la lista vieja; y el libro y la ficha
calculaban el saldo distinto.

**Por qué se me pasó:** en el barrido de la pregunta 35 miré cómo se LEE cada área y di el
archivo por cubierto; no abrí cada acción que ESCRIBE. La pregunta 22 la pasé por las listas de la
base y no por lo que vive adentro de la fiesta. Y no tenía ninguna pregunta que comparara dos
cálculos del mismo número: **es la 36, nueva**, y su barrido es mío (es plata).

```comprobar
prueba: src/__tests__/auditoria-70-contabilidad.test.ts
```

## 06/10/2026 — Una prueba con datos inventados tapaba un saldo en cero

**Qué era:** la prueba de "cuánto me deben" armaba presupuestos con campos que no existen
(`totalFinal`, `totalCobrado`), los mismos que leía el código roto: daba verde y el asistente, con
datos reales, decía que nadie debía nada.

**Por qué se me pasó:** miraba que la prueba diera verde, no que sus datos tuvieran la forma real.
**Pregunta nueva, la 37:** los datos de una prueba se arman con la forma del tipo real; si un campo
no está en el tipo, la prueba está mal.

```comprobar
prueba: src/__tests__/revision-de-plata-quien-toca-que.test.ts
```

## 06/10/2026 — El guardado general dejaba cobrar y firmar el papel sin permiso (Codex, auditoría 71)

**Qué era:** un operador marcaba cuotas cobradas y el cliente, desde su portal, el contrato en papel
firmado y la fiesta Contratada, entrando por el guardado general de la fiesta. Y una pantalla vieja
de compras deshacía un pago recién anotado.

**Por qué se me pasó:** cuidé cada acción de plata por separado, y el candado mira acciones que
tocan archivos de plata; la fiesta no lo es. Nunca pregunté **quién más escribe el mismo campo**.
**Preguntas nuevas, la 38 y la 39.** El barrido lo hago yo (sólo aplica a plata y permisos).

```comprobar
prueba: src/__tests__/auditoria-71-campos-y-compras.test.ts
```

## 06/10/2026 — Arreglé el guardado general mirando el pedido, no el momento (Codex, auditoría 73)

**Qué era:** cerré que el operador o el cliente cambiaran la plata por el guardado general, pero
lo comparaba con una lectura y guardaba aparte: un cobro anotado entre las dos se borraba.

**Por qué se me pasó:** la pregunta 39 ya decía "sobre lo de ese momento", y la apliqué a compras
y no al guardado general que arreglé el mismo día. **No hay pregunta nueva:** la 39 se pasa a todo
guardado que toque plata, aunque lo haya escrito yo hace una hora.

```comprobar
prueba: src/__tests__/auditoria-73-guardado-concurrente.test.ts
```

---

## La Mesa bufet seguía mostrando otra foto en el simulador (7 de octubre de 2026)

**Lo encontró Codex, sobre un arreglo mío de esa misma mañana.** Arreglé
`getCateringDishImage` para que la Mesa bufet devolviera "sin foto" en vez de una pizarra vacía,
lo probé, y lo di por hecho. **El simulador lo deshacía en tres lugares** —la dirección cruda, la
foto del menú, una foto genérica de boda o de quince— y **el segundo simulador**
(`simulador-ak`) en uno más.

**Qué pregunta no me hice:** *¿quién llama a esta función, y qué le agrega encima?* Probé la
función, no la pantalla. Es el error 7 ("pedir el ingrediente y no el resultado") con otra cara.

**Qué se agregó:** pregunta 32 de `ANTES-DE-ENTREGAR.md`. Y la función `fotoDelPlatoParaMostrar`,
que es la única que decide si corresponde un respaldo: los consumidores ya no lo arman solos.

**El control:** `la-foto-es-del-plato.test.ts` recorre **toda la app** buscando un respaldo propio
después de `getCateringDishImage`. Probado frenando con el agujero de `simulador-ak` puesto de
vuelta. La primera versión miraba un solo archivo y por eso no lo veía.

```comprobar
prueba: src/__tests__/la-foto-es-del-plato.test.ts
usa: fotoDelPlatoParaMostrar en src/app/simulador-de-presupuesto/page.tsx
usa: fotoDelPlatoParaMostrar en src/app/simulador-ak/page.tsx
```

---

## Una transacción que la base repite dejaba anotado el intento descartado (7 de octubre de 2026)

**Lo encontró Codex en la entrega de Gemini de la orden 122 (PR 1263)**, y yo la había revisado.
El contador de reels nuevos sumaba adentro de una transacción que la base puede repetir: con un
reel guardado informaba dos. Barriendo la app con la misma forma aparecieron tres más: borrar o
editar una foto de la galería que otro ya había borrado, y `updateDataItem` / `deleteDataItem`
(que usan cobros, cuotas y presupuestos), que devolvían "hecho" sin haber guardado nada.

**Qué pregunta no me hice:** *¿qué pasa si la base corre este cambio dos veces?* Las pruebas usaban
una base de mentira que corre el cambio una sola vez, así que nunca podían verlo.

**Qué se agregó:** pregunta 40 de `COMO-AUDITAR.md` y 33 de `ANTES-DE-ENTREGAR.md`. El barrido
miró los 29 lugares que usan transacciones: los otros reasignan el valor completo en cada intento
o lo marcan después, y están bien.

**El control:** dos pruebas con las funciones reales y una base que corre la transacción dos
veces, con el registro borrado entre intentos. Las dos dieron rojo con el código viejo.

```comprobar
prueba: src/__tests__/instagram-videos-cuenta-el-intento-confirmado.test.ts
prueba: src/__tests__/una-transaccion-repetida-no-dice-que-guardo.test.ts
usa: videosNuevosEnEsteIntento en src/app/actions/social-media.ts
```

---

## Cuatro fallos de recorridos reales que mis pruebas no recorrían (7 de octubre de 2026)

**Lo encontró Codex probando como organizador, cliente, invitado y prospecto (auditoría 78).**
El simulador ofrecía platos con mesa bufet que el servidor rechazaba; el enlace del PDF no abría
sin sesión; el portal contaba invitaciones y el equipo personas; la fecha de la fiesta salía como
cita en el CRM.

**Qué pregunta no me hice:** *¿lo que una punta ofrece o escribe, la otra punta lo entiende
igual?* Mis pruebas miraban cada función sola: la que muestra los menús, la que guarda, la que
cuenta. Ninguna recorría el camino entero de una persona sin sesión.

**Qué se agregó:** preguntas 41 y 42 de `COMO-AUDITAR.md`, 34 y 35 de `ANTES-DE-ENTREGAR.md`.

**El control:** las pruebas usan las funciones reales de las dos puntas (ofrecer y guardar), la
prueba de navegador abre el enlace sin sesión, y `el-enlace-del-cliente-no-pide-datos-privados`
recorre toda la app. Las cinco dieron rojo con el código viejo.

```comprobar
prueba: src/__tests__/simulador-variantes-buffet-autorizadas.test.ts
prueba: src/__tests__/el-enlace-del-cliente-no-pide-datos-privados.test.ts
prueba: src/__tests__/portal-cliente-contadores-personas.test.ts
prueba: src/__tests__/crm-fecha-evento-no-es-cita.test.ts
```

## Tareas sin sesión que fallaban calladas, y cobros "a confirmar" contados como cobrados (9 de octubre de 2026)

**Lo encontró Codex (auditoría 81).** Los recordatorios de cuota no se armaban desde el
despertador; los de los invitados decían "ok" sin guardar; el parte de la mañana decía "todo al
día" con la base sin leer y restaba pagos a confirmar del saldo. Además el recordatorio de
invitación no abierta mandaba el correo adentro de una transacción que la base repite.

**Qué pregunta no me hice:** *¿la llave llega hasta la última lectura?* Miraba la guardia de la
puerta de cada tarea, no las funciones que llamaba adentro. Y *¿cobrado es confirmado?*: el
filtro de rechazados parecía suficiente. Lo de la transacción **sí** lo cubría la pregunta 40,
pero al sumarla no se barrió la app con ella: es la regla del 8 de octubre que no se cumplió.

**Qué se agregó:** preguntas 43 y 44 de `COMO-AUDITAR.md`, 36 y 37 de `ANTES-DE-ENTREGAR.md`, y
el barrido de las tres formas en toda la app.

**El control:** las pruebas de abajo dieron rojo con el código viejo.

```comprobar
prueba: src/__tests__/las-tareas-de-recordatorio-preparan-sin-sesion.test.ts
prueba: src/__tests__/el-parte-de-la-manana-no-miente.test.ts
prueba: src/__tests__/un-pago-a-confirmar-no-cuenta-como-cobrado.test.ts
prueba: src/__tests__/lo-que-corre-sin-sesion-llega-hasta-el-fondo.test.ts
prueba: src/__tests__/los-avisos-al-cliente-no-se-repiten-al-reintentar.test.ts
```

## El candado que dejaba una puerta abierta (9 de octubre de 2026)

**Lo encontró Codex al volver a probar mi arreglo de la auditoría 81.** Puse el reclamo de las
publicaciones en la vuelta programada y "publicar ahora" seguía llamando a la misma función sin
él. Y el recordatorio al invitado, arreglado para que se guardara, se guardaba dos veces si la
tarea corría dos veces.

**Qué pregunta no me hice:** *¿quién más llama a lo que protegí?* Y *¿qué pasa si la tarea
corre dos veces?* Probé el caso que me reportaron, no el de al lado.

**Qué se agregó:** pregunta 45 de `COMO-AUDITAR.md`, 38 de `ANTES-DE-ENTREGAR.md`, y el barrido
de la forma en toda la app.

```comprobar
prueba: src/__tests__/la-publicacion-manual-no-sale-dos-veces.test.ts
prueba: src/__tests__/el-recordatorio-al-invitado-no-se-repite.test.ts
```

## El invitado con permiso para hacer pero no para guardar (9 de octubre de 2026)

**Lo encontró Codex probando la entrega de Bogue (auditoría 83).** El invitado grababa, y el
guardado pedía sesión del equipo. El barrido encontró lo mismo en la trivia y en la pantalla en
vivo. La prueba de la trivia estaba en verde porque fingía el guardado.

**Qué pregunta no me hice:** *¿con qué permiso se GUARDA lo que hace el invitado?* Miraba el
permiso de entrada, no el del guardado. Y no miré qué fingía la prueba.

**Qué se agregó:** pregunta 46 de `COMO-AUDITAR.md` y 39 de `ANTES-DE-ENTREGAR.md`.

```comprobar
prueba: src/__tests__/estacion-guarda-medio-sin-editar-fiesta.test.ts
prueba: src/__tests__/entretenimiento-bloque-a.test.tsx
```

## 10 de octubre de 2026 — Los ajustes generales pedían sólo sesión (Codex, auditoría 86)

Codex vio que el personal apagaba los agentes automáticos. **Ninguna pregunta mía lo agarraba**:
el candado y las preguntas de permisos miraban plata, no configuración. Se sumó la pregunta 47, se
barrió la app con ella (32 ajustes más con la misma forma) y quedó el control.

```comprobar
prueba: src/__tests__/la-configuracion-general-pide-permiso.test.ts
prueba: src/__tests__/portal-entregas-y-agentes-86.test.ts
```

## 10 de octubre de 2026 — La lista de compras seguía sumando gramos con kilos (Codex, auditoría 88)

Lo había dado por arreglado en septiembre. La prueba de entonces miraba que la función de la clave
convirtiera bien y que las pantallas **nombraran** esa función: el ingrediente, no el resultado
(error 7 de CLAUDE.md). La pantalla juntaba bien por clave y sumaba los números sin convertir.
**Ahora la cuenta vive en una función que llaman las dos pantallas y la prueba mira el número.**

```comprobar
prueba: src/__tests__/compras-suman-en-la-misma-unidad.test.ts
```

## 10 de octubre de 2026 — El QR revocado entraba y una cabecera apagaba la ubicación (Codex, auditoría 92)

- **El QR viejo**: la credencial la comparaba la pantalla con lo que tenía cargado, no el servidor
  al guardar. Es la pregunta de "¿quién decide, el navegador o el servidor?", que no le había pasado
  a la entrada. Barrido: los otros dos lectores tenían la misma forma y se arreglaron igual.
- **La ubicación**: una cabecera de seguridad global apagaba una función que la app usa. Ninguna
  pregunta mía cruzaba las cabeceras con lo que la app pide al navegador (cámara, micrófono,
  ubicación). Queda la prueba de navegador que lo mira con la ubicación nativa.

```comprobar
prueba: src/__tests__/el-qr-viejo-no-entra.test.ts
prueba: tests/e2e/la-ubicacion-del-personal-no-esta-bloqueada.spec.ts
```

## 12 de octubre de 2026 — Lo que encontró Codex entre las órdenes 146 y 152

- **Voz y cámaras que no se cortaban** (146): no preguntaba qué pasa si cancelan durante un `await`. Pregunta 49.
- **Errores mostrados como "vacío"** (148, 151): la pregunta existía pero la apliqué a plata y a un
  archivo; el defecto estaba en los lectores compartidos. Pregunta 50.
- **QR que no leía el lector** (147): lo di por bueno con una prueba por caso. Pregunta 51 (y error 36 de CLAUDE.md).
- **Mural de 0 px** (150): las pruebas miraban `toBeVisible`, no la caja. Pregunta 52.
- **IA que caía en la primera consulta y mezclaba fiestas** (149): no cruzaba las exclusiones de la
  compilación ni el camino de respaldo. Preguntas 53 y 54.
- **Cupones con la hora del servidor**: la pregunta de la hora no había llegado a los cupones. Ampliación de la 13.
- **3D sin mesas y calendario con React 19**: pruebas que miraban "hay canvas". Pregunta 55.
- **Barra flotante sobre "Guardar"**: nunca cruzaba lo flotante con los botones. Pregunta 56.

```comprobar
prueba: src/__tests__/la-voz-en-vivo-cancela-y-reintenta.test.ts
prueba: src/__tests__/una-lectura-que-falla-no-se-muestra-como-vacio.test.ts
prueba: tests/e2e/qr-descargado-lector-real.spec.ts
prueba: tests/e2e/mural-geometria-visible.spec.ts
prueba: src/__tests__/la-ia-arranca-sin-telemetria.test.ts
prueba: src/__tests__/el-respaldo-de-la-ia-respeta-la-fiesta.test.ts
prueba: tests/e2e/pantallas-con-iconos-react19.spec.ts
```

## 12 de octubre de 2026 — Documentos de plata que bajaba cualquiera con sesión (Codex, orden 155)

Mi candado de la plata miraba las acciones del servidor y no las rutas que entregan archivos. Pregunta
57 de `COMO-AUDITAR.md`; el barrido encontró además la exportación de presupuestos y el firmador genérico.

```comprobar
prueba: src/__tests__/los-documentos-de-plata-piden-permiso.test.ts
```

## 13 de octubre de 2026 — La respuesta perdida que duplica (Codex, órdenes 159 a 162)

Cuatro veces la misma forma: mantenimiento, costos, configurador y chat guardaban dos veces cuando se
perdía la respuesta y la persona reintentaba. Mi pregunta del doble toque no lo agarraba: el botón ya
estaba liberado. Pregunta 58 de `COMO-AUDITAR.md` y 46 de `ANTES-DE-ENTREGAR.md`; barrido de toda la app.

```comprobar
prueba: src/__tests__/mantenimiento-reintentos-y-concurrencia.test.ts
prueba: src/__tests__/ajuste-costos-recibo-atomico.test.ts
```

## Cada hallazgo de Codex, con la pregunta del método que lo agarra

El control `src/__tests__/cada-hallazgo-de-codex-tiene-su-pregunta.test.ts` exige una línea acá por
cada orden de Codex (todas las que nombran a Codex, y todas desde la 149). **Si entra una orden nueva sin su línea, la puerta no deja publicar**:
así el método se corrige solo, sin que el dueño lo tenga que pedir. Si ninguna pregunta la agarra, se
escribe la pregunta nueva en `COMO-AUDITAR.md` y se barre la app con ella.

- Orden 45 → no es un defecto
- Orden 46 → no es un defecto
- Orden 47 → pregunta 42
- Orden 48 → pregunta 9
- Orden 49 → pregunta 44
- Orden 50 → no es un defecto
- Orden 51 → pregunta 22
- Orden 52 → pregunta 5
- Orden 53 → pregunta 50
- Orden 54 → pregunta 8
- Orden 55 → pregunta 4
- Orden 58 → pregunta 22
- Orden 59 → pregunta 9
- Orden 60 → pregunta 28
- Orden 61 → no es un defecto
- Orden 63 → pregunta 28
- Orden 64 → pregunta 11
- Orden 65 → pregunta 3
- Orden 66 → pregunta 7
- Orden 67 → no es un defecto
- Orden 68 → pregunta 13
- Orden 69 → pregunta 4
- Orden 70 → pregunta 50
- Orden 71 → pregunta 58
- Orden 72 → no es un defecto
- Orden 73 → pregunta 8
- Orden 76 → no es un defecto
- Orden 81 → no es un defecto
- Orden 85 → pregunta 49
- Orden 87 → pregunta 50
- Orden 89 → pregunta 41
- Orden 90 → pregunta 27
- Orden 91 → pregunta 27
- Orden 92 → pregunta 6
- Orden 93 → pregunta 28
- Orden 96 → pregunta 29
- Orden 98 → no es un defecto
- Orden 100 → no es un defecto
- Orden 104 → no es un defecto
- Orden 109 → pregunta 31
- Orden 112 → no es un defecto
- Orden 113 → no es un defecto
- Orden 114 → no es un defecto
- Orden 116 → pregunta 35
- Orden 118 → pregunta 35
- Orden 119 → pregunta 29
- Orden 120 → pregunta 36
- Orden 122 → pregunta 30
- Orden 123 → pregunta 42
- Orden 124 → pregunta 7
- Orden 125 → pregunta 8
- Orden 126 → pregunta 14
- Orden 127 → pregunta 4
- Orden 128 → pregunta 6
- Orden 130 → pregunta 14
- Orden 131 → pregunta 58
- Orden 133 → pregunta 44
- Orden 134 → pregunta 46
- Orden 135 → pregunta 49
- Orden 136 → pregunta 5
- Orden 137 → pregunta 9
- Orden 138 → pregunta 56
- Orden 139 → pregunta 42
- Orden 140 → pregunta 5
- Orden 141 → pregunta 50
- Orden 142 → pregunta 42
- Orden 143 → pregunta 14
- Orden 144 → pregunta 28
- Orden 145 → pregunta 5
- Orden 146 → pregunta 58
- Orden 147 → pregunta 51
- Orden 148 → pregunta 50
- Orden 149 → pregunta 54
- Orden 150 → pregunta 52
- Orden 151 → pregunta 50
- Orden 152 → propia de Claude
- Orden 153 → pregunta 50
- Orden 154 → pregunta 50
- Orden 155 → pregunta 57
- Orden 156 → pregunta 50
- Orden 157 → pregunta 59
- Orden 158 → pregunta 60
- Orden 159 → pregunta 58
- Orden 160 → pregunta 58
- Orden 161 → pregunta 58
- Orden 162 → pregunta 58
- Orden 163 → pregunta 62
- Orden 164 → pregunta 58
- Orden 165 → pregunta 13
- Orden 166 → pregunta 50
- Orden 167 → pregunta 36
- Orden 168 → pregunta 50
- Orden 169 → pregunta 4
- Orden 170 → pregunta 4
- Orden 171 → pregunta 60
- Orden 172 → pregunta 56
- Orden 173 → pregunta 61
- Orden 174 → pregunta 28
- Orden 175 → pregunta 4
- Orden 176 → pregunta 56
- Orden 177 → pregunta 41
- Orden 178 → pregunta 64
- Orden 179 → pregunta 7
- Orden 180 → pregunta 65
- Orden 181 → pregunta 58
- Orden 182 → pregunta 67
- Orden 183 → pregunta 68
- Orden 184 → pregunta 70
- Orden 185 → pregunta 71
- Orden 186 → pregunta 72
- Orden 187 → pregunta 73
- Orden 188 → pregunta 69
- Orden 189 → pregunta 3
- Orden 190 → pregunta 35
- Orden 191 → pregunta 3
- Orden 192 → pregunta 22
- Orden 193 → pregunta 69
- Orden 194 → pregunta 81
- Orden 195 → pregunta 27
- Orden 196 → pregunta 82
- Orden 197 → pregunta 71
- Orden 198 → pregunta 68
- Orden 199 → pregunta 83
- Orden 200 → pregunta 84
- Orden 201 → pregunta 85
- Orden 202 → propia de Claude
- Orden 203 → propia de Claude
- Orden 204 → pregunta 22
- Auditoria 159 (fecha del seguimiento al prospecto) → pregunta 70
- Orden 205 → pregunta 86
- Orden 206 → pregunta 70
- Orden 207 → pregunta 35
- Orden 208 → propia de Claude
- Orden 209 → pregunta 87
- Orden 210 → pregunta 88
- Orden 211 → pregunta 89
- Orden 212 → propia de Claude
- Orden 213 → pregunta 90
- Orden 214 → pregunta 3
- Orden 215 → propia de Claude
- Orden 216 → pregunta 91
- Orden 217 → pregunta 92
- Orden 218 → pregunta 93
- Orden 219 → pregunta 94
- Orden 220 → pregunta 95
- Orden 221 → propia de Claude
- Orden 222 → propia de Claude
- Orden 223 → pregunta 96
- Orden 224 → pregunta 19
- Orden 225 → pregunta 97
- Orden 226 → pregunta 52
- Orden 227 → pregunta 50
- Orden 228 → pregunta 89
- Orden 229 → pregunta 99
- Orden 230 → pregunta 98
- Orden 231 → pregunta 96
- Orden 232 → pregunta 52
- Orden 233 → pregunta 98
- Orden 234 → no es un defecto
- Orden 235 → no es un defecto
- Orden 236 → no es un defecto
- Orden 237 → pregunta 52
- Orden 238 → no es un defecto
- Orden 239 → pregunta 103
- Orden 240 → pregunta 104
- Orden 241 → pregunta 104
- Orden 242 → no es un defecto
- Orden 243 → no es un defecto
- Orden 244 → pregunta 92
- Orden 245 → no es un defecto
- Orden 246 → no es un defecto
- Orden 247 → pregunta 105
- Orden 248 → no es un defecto
- Orden 249 → pregunta 94
- Orden 251 → pregunta 104
- Orden 252 → pregunta 106
- Auditoria 719 (perfil inválido con rol admin entra como dueño) → pregunta 107
- Auditoria 717 (Caipirinha fuera de "Con alcohol") → pregunta 104
- Orden 249 → pregunta 108
- Auditoria 726 (factura borrada mientras se cobra; centavos del contador) → pregunta 108
- Orden 250 → pregunta 92
- Orden 251 → pregunta 110
- Orden 252 → pregunta 106
- Orden 253 → pregunta 108
- Orden 254 → no es un defecto
- Orden 255 → pregunta 2
- Orden 256 → pregunta 111
- Orden 257 → pregunta 111
- Orden 258 → pregunta 111
- Orden 259 → pregunta 111
- Orden 260 → pregunta 111
- Orden 261 → pregunta 111
- Orden 262 → pregunta 111
- Orden 263 → no es un defecto
- Orden 264 → pregunta 4
- Orden 265 → pregunta 22
- Orden 266 → pregunta 111
- Orden 267 → no es un defecto
- Orden 268 → pregunta 111
- Orden 269 → pregunta 8
- Orden 270 → pregunta 4
- Orden 271 → no es un defecto
- Orden 272 → pregunta 3
- Orden 273 → no es un defecto
- Orden 274 → pregunta 2
- Orden 275 → no es un defecto
- Orden 276 → no es un defecto
- Orden 277 → pregunta 4
- Orden 278 → no es un defecto
- Orden 279 → pregunta 78
- Orden 280 → no es un defecto
- Orden 281 → no es un defecto
- Orden 282 → pregunta 1
- Orden 283 → no es un defecto
- Orden 284 → no es un defecto
- Orden 285 → pregunta 117
- Orden 286 → pregunta 120
- Orden 287 → pregunta 116
- Orden 288 → pregunta 121
- Orden 289 → no es un defecto
- Orden 290 → pregunta 124
- Orden 291 → pregunta 126
- Orden 292 → pregunta 127
- Orden 293 → pregunta 129
- Orden 294 → pregunta 131
- Orden 295 → pregunta 132
- Orden 291 → pregunta 133
- Orden 296 → pregunta 135
- Orden 297 → pregunta 136
- Orden 298 → pregunta 111
- Orden 299 → pregunta 3
- Orden 300 → pregunta 135
- Orden 301 → pregunta 143
- Orden 301 → pregunta 144
- Orden 265 → propia de Claude
- Auditoria 732 (comisión, mes del pago a proveedores, seña sin presupuesto fuera del reporte) → pregunta 110
- Auditoria 737 (la pregunta frecuente promete un ajuste distinto al del contrato) → pregunta 4
- Auditoria 743 (dos cargas históricas con el mismo final chocaban en el número de factura) → pregunta 112
- Auditoria Gemini 20/10 (despertador bloqueado por la puerta) → pregunta 74
- Auditoria Gemini 20/10 (eco de WhatsApp sin isEcho) → pregunta 75
- Auditoria Gemini 20/10 (ingreso con Google sin perfil) → pregunta 76
- Auditoria Gemini 20/10 (decoración del portal pide sesión) → pregunta 77
- Auditoria Gemini 20/10 (preguntas de seguridad sin tope) → pregunta 78
- Auditoria Gemini 20/10 (portal sin llegadas ni fotos) → pregunta 79
- Auditoria Gemini 20/10 (parámetros que se pierden entre pantallas) → pregunta 80
- Auditoria Gemini 20/10 (álbum al disco de todos, otra vez) → pregunta 81
- Auditoria Gemini 16/10 (encabezados impresos) → pregunta 64
- Auditoria Gemini 16/10 (menu con puertas cerradas) → pregunta 65
- Auditoria Gemini 16/10 (galeria sin Vogue) → pregunta 66
- Auditoria Gemini 16/10 (botones repetidos) → pregunta 67
- Auditoria 132 (lista de pedidos listos desconocida) → pregunta 50
- Auditoria 131 (fallo de marca DJ no informado) → pregunta 9
- Auditoria 130 (portal y estado del reporte) → pregunta 50
- Auditoria 130 (compartir sin canShare) → pregunta 5
- Auditoria 129 (importe de compras) → pregunta 36
- Auditoria 129 (recibos y tareas derivados al corregir) → pregunta 9
- Auditoria 129 (hora de llegada tras reintento) → pregunta 58
- Auditoria 128 (recibo parcial) → pregunta 9
- Auditoria 126 (legibilidad del boton de decoracion) → pregunta 63
- Auditoria 125 (kiosco compartido) → pregunta 63
- Devolución 76b (importación en el celular) → pregunta 61

```comprobar
prueba: src/__tests__/cada-hallazgo-de-codex-tiene-su-pregunta.test.ts
```
- Orden 302 → pregunta 139
- Orden 303 → pregunta 139
- Orden 304 → pregunta 140
- Orden 305 → pregunta 137
- Orden 306 → pregunta 141
- Orden 304 → pregunta 138
- Orden 305 → pregunta 142
- Orden 307 → pregunta 145
- Orden 308 → pregunta 146
- Orden 308 → pregunta 147
- Orden 309 → no es un defecto
- Orden 310 → pregunta 148
- Orden 310 → pregunta 149
- Orden 310 → pregunta 150
- Orden 310 → pregunta 151
- Orden 310 → pregunta 152
- Orden 311 → pregunta 153
- Orden 311 → pregunta 154
- Orden 311 → pregunta 155
- Orden 311 → pregunta 156
- Orden 312 → pregunta 157
- Orden 312 → pregunta 158
- Orden 312 → pregunta 159
- Orden 313 → no es un defecto
- Orden 314 → no es un defecto
- Orden 315 → pregunta 160
- Orden 315 → pregunta 161
- Orden 315 → pregunta 162
- Orden 316 → pregunta 163
- Orden 316 → pregunta 164
- Orden 316 → pregunta 165
- Orden 317 → pregunta 166
- Orden 317 → pregunta 167
- Orden 317 → pregunta 168
- Orden 317 → pregunta 169
- Orden 317 → pregunta 170
- Orden 318 → pregunta 171
- Orden 318 → pregunta 172
- Orden 318 → pregunta 173
- Orden 318 → pregunta 174
- Orden 318 → pregunta 175
- Orden 319 → pregunta 176
- Orden 319 → pregunta 177
- Orden 319 → pregunta 178
- Orden 319 → pregunta 179
- Orden 320 → pregunta 180
- Orden 320 → pregunta 181
- Orden 320 → pregunta 182
- Orden 320 → pregunta 183
- Orden 320 → pregunta 184
- Orden 320 → pregunta 185
- Orden 320 → pregunta 186
- Orden 320 → pregunta 187
- Orden 320 → pregunta 188
- Orden 320 → pregunta 189
- Orden 320 → pregunta 190
- Orden 320 → pregunta 191
- Orden 321 → pregunta 179
- Orden 320 → pregunta 192
- Orden 320 → pregunta 193
- Orden 320 → pregunta 194
- Orden 320 → pregunta 195
- Orden 320 → pregunta 196
- Orden 322 → pregunta 197
- Orden 323 → no es un defecto
- Orden 324 → no es un defecto
- Orden 325 → no es un defecto
- Orden 326 → no es un defecto
- Orden 327 → no es un defecto
- Orden 328 → propia de Claude
- Orden 329 → no es un defecto
- Orden 330 → no es un defecto
- Orden 331 → no es un defecto
- Orden 332 → no es un defecto
- Orden 333 → pregunta 188
- Orden 333 → pregunta 198
- Orden 333 → pregunta 199
- Orden 333 → pregunta 200
- Orden 333 → pregunta 201
- Orden 333 → pregunta 202
- Orden 333 → pregunta 182
- Orden 333 → pregunta 203
- Orden 333 → pregunta 204
- Orden 333 → pregunta 205
- Orden 334 → pregunta 197
- Orden 334 → pregunta 206
- Orden 335 → pregunta 207
- Orden 335 → pregunta 208
- Orden 335 → pregunta 209
- Orden 335 → pregunta 205
- Orden 336 → pregunta 210
- Orden 336 → pregunta 211
- Orden 336 → pregunta 212
- Orden 336 → pregunta 213
- Orden 336 → pregunta 214
- Orden 337 → pregunta 215
- Orden 337 → pregunta 216
- Orden 337 → pregunta 217
- Orden 337 → pregunta 211
- Orden 338 → pregunta 218
- Orden 338 → pregunta 219
- Orden 338 → pregunta 220
- Orden 338 → pregunta 221
- Orden 338 → pregunta 222
- Orden 338 → pregunta 223
- Orden 338 → pregunta 224
- Orden 338 → pregunta 225
- Orden 338 → pregunta 226
- Orden 338 → pregunta 210
- Orden 339 → pregunta 218
- Orden 340 → no es un defecto
- Orden 341 → no es un defecto
- Orden 342 → no es un defecto
- Orden 343 → no es un defecto
- Orden 344 → propia de Claude
- Orden 345 → no es un defecto
- Orden 346 → pregunta 218
- Orden 347 → no es un defecto
- Orden 348 → no es un defecto
- Orden 349 → pregunta 226
- Orden 350 → no es un defecto
- Orden 355 → pregunta 228
- Orden 356 → pregunta 210
- Orden 357 → pregunta 150
- Orden 358 → pregunta 232
- Orden 359 → pregunta 233
- Orden 360 → pregunta 210
- Orden 361 → pregunta 234
- Orden 362 → pregunta 235
- Orden 363 → pregunta 236
- Orden 364 → pregunta 237
- Orden 365 → pregunta 238
- Orden 366 → pregunta 239
- Orden 366 → pregunta 240
- Orden 367 → pregunta 241
- Orden 367 → pregunta 242
- Orden 368 → pregunta 243
- Orden 369 → pregunta 244
- Orden 370 → pregunta 245
- Orden 370 → pregunta 246
- Orden 371 → pregunta 247
- Orden 372 → pregunta 248
- Orden 373 → pregunta 249
- Orden 374 → pregunta 250
- Orden 374 → pregunta 251
- Orden 375 → pregunta 252
- Orden 375 → pregunta 253
- Orden 375 → pregunta 254
- Orden 376 → pregunta 255
- Orden 376 → pregunta 256
- Orden 376 → pregunta 257
- Orden 377 → pregunta 179
- Orden 378 → pregunta 4
- Orden 379 → pregunta 4
- Orden 380 → pregunta 4
- Orden 381 → pregunta 4
- Orden 382 → pregunta 4
- Orden 383 → pregunta 258
- Orden 384 → pregunta 263
- Orden 385 → pregunta 264
- Orden 386 → pregunta 267
- Orden 387 → pregunta 269
- Orden 388 → pregunta 271
- Orden 389 → pregunta 273
- Orden 390 → pregunta 276
- Orden 391 → pregunta 279
- Orden 392 → pregunta 280
- Orden 393 → pregunta 281
- Orden 394 → pregunta 282
- Orden 395 → pregunta 284
- Orden 396 → pregunta 289
- Orden 397 → pregunta 294
- Orden 398 → pregunta 299
- Orden 399 → pregunta 302
- Orden 400 → pregunta 306
- Orden 401 → pregunta 308
- Orden 402 → pregunta 311
- Orden 403 → pregunta 314
- Orden 404 → pregunta 317
- Orden 405 → pregunta 320
- Orden 406 → pregunta 323
- Orden 407 → pregunta 329
- Orden 408 → pregunta 334
- Orden 409 → pregunta 337
- Orden 410 → pregunta 340
- Orden 411 → pregunta 343
- Orden 412 → pregunta 346
- Orden 413 → pregunta 348
- Orden 414 → pregunta 351
- Orden 415 → pregunta 354
- Orden 416 → pregunta 357
- Orden 417 → pregunta 361
- Orden 418 → pregunta 365
- Orden 419 → pregunta 368
- Orden 420 → pregunta 372
- Orden 421 → pregunta 364
- Orden 422 → pregunta 376
- Orden 423 → pregunta 380
- Orden 424 → pregunta 383
- Orden 425 → pregunta 386
- Orden 426 → pregunta 392
- Orden 427 → pregunta 395
- Orden 428 → pregunta 402
- Orden 429 → pregunta 405
- Orden 430 → pregunta 409
- Orden 431 → pregunta 416
- Orden 432 → pregunta 418
- Orden 433 → pregunta 419
- Orden 434 → pregunta 423
- Orden 435 → pregunta 430
