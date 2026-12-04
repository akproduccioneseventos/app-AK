## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Install (once per environment; `uv` is already present):

```
uv tool install graphifyy
```

That provides the `graphify` command used below. Without it every lookup falls
back to raw grep, which is slower and burns far more context.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- Follow the shared quality commands and testing rules in `AGENTS.md`.

## Dónde estás corriendo (fijate primero, cambia los comandos)

Este proyecto se trabaja desde dos lugares distintos. **Averiguá cuál es antes de
correr nada**; confundirlos hace perder intentos.

- **Máquina del dueño: Windows con PowerShell.** Es donde él trabaja. Ahí `&&` da
  error de sintaxis: separar con `;` o comandos independientes. Ahí sí existe el
  comando `gh` de GitHub.
- **Claude Code en la web: Linux con bash.** Contenedor efímero, se arma solo al
  arrancar. Ahí `&&` funciona normal, **no existe `gh`** (las operaciones de
  GitHub van por las herramientas del entorno) y todo lo que no se sube a la rama
  se pierde al cerrar.

Si el entorno dice que la plataforma es `linux`, estás en el segundo caso.

## Fusionar propuestas: sí, cuando pasan los controles

**El dueño cambió esta regla el 6 de agosto de 2026.** Antes estaba prohibido
fusionar; ahora se fusiona directo, sin esperar que lo haga él. Si algún documento
viejo dice "prohibido fusionar", manda esto.

Condición: **una propuesta se fusiona sólo después de pasar todos los controles**,
nunca porque parezca bien a simple vista. Antes de fusionar hay que verificar, con
la habilidad `revisar-pr`:

- Compila (revisor de tipos en cero) y las pruebas pasan.
- Sin acentos rotos (`npm run check:acentos`).
- No choca con las otras propuestas abiertas, probando fusionarlas juntas.
- Nada raro en plata, cobros, permisos ni quién puede ver qué.

Si algo de eso falla, **no se fusiona**: se le cuenta al dueño en criollo qué pasa
y qué vería el usuario en pantalla si se fusionara igual.

Después de fusionar, volver a correr la verificación completa sobre la versión
principal. Dos propuestas que pasan por separado pueden romper juntas: ya pasó con
el archivo de facturas, que quedó protegido dos veces y dejaba la pantalla colgada
al guardar.

## Propuesta rota: repararla o rehacerla (decidís vos)

**El dueño lo autorizó el 6 de agosto de 2026.** Cuando una propuesta abierta
llega rota, no hay que elegir entre fusionarla así o tirarla. Hay tres caminos y
el criterio es tuyo:

1. **Repararla**, si el daño es mecánico y reversible: acentos rotos, un cierre de
   llave que falta, un archivo mal guardado. Se arregla y se fusiona.
2. **Sacarle lo bueno y rehacerla**, si el daño es de fondo: código a medio
   escribir que nunca compiló, pantallas que usan datos que no existen, o cambios
   que deshacen trabajo más nuevo que ya está en la versión principal. Se rescata
   lo que sirve, se hace de nuevo limpio en una rama nueva, y la vieja se cierra.
3. **Dejarla y avisar**, sólo si lo que trae no se entiende o toca plata y
   permisos de una forma que conviene consultar.

Al cerrar una propuesta que no sirve: **se cierra y listo**. Nada de informes
largos explicando por qué. Una línea al dueño alcanza.

Regla práctica para elegir: si después de arreglar lo mecánico **siguen apareciendo
errores nuevos y distintos**, no es una propuesta dañada, es una propuesta sin
terminar. Ahí conviene rehacerla y no seguir remendando.

Y no te olvides: una propuesta hecha sobre una versión principal vieja puede
**borrar** trabajo más reciente sin que se note. Comparala siempre contra la
versión principal de ahora, no contra la que tenía cuando se creó.

## Flujo de Git y propuestas de cambio

- **Flujo de Git & GitHub CLI (`gh`, sólo en la máquina del dueño)**:
  - **Sincronización antes de trabajar**: Ejecutar `git fetch origin main ; git checkout main ; git reset --hard origin/main` para asegurar base limpia.
  - **Ramas independientes**: Crear SIEMPRE una rama nueva (`git checkout -b fix/nombre-descriptivo`) para cada tarea. NUNCA trabajar sobre ramas con PRs ya mergeadas.
  - **Crear PR (Sin Automerge)**: Subir la rama (`git push origin fix/nombre-descriptivo`) e invocar `gh pr create --title "..." --body "..." --base main`. Dejar la PR abierta para revisión manual del usuario.

## Atajos del entorno (ahorran tiempo y contexto)

Verificado en este contenedor; releer antes de pelear con las herramientas:

- **Pruebas de navegador**: usar `npm run test:e2e:production`. El `webServer` por
  defecto levanta `next dev`, que recompila cada ruta al visitarla (1-2 minutos
  por corrida) y a veces se queda sin memoria. La versión compilada responde al
  instante.
- **Chromium**: la versión que espera Playwright puede no coincidir con la
  instalada. El binario disponible se ubica con
  `find /opt/pw-browsers -maxdepth 3 -name chrome` y se pasa por
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Nunca ejecutar `playwright install`.
- **Sesión interna en pruebas**: las rutas del staff piden cookie `ak_session`
  firmada con `AK_SESSION_SECRET`. El valor de prueba está en `playwright.config.ts`
  y el patrón para generarla, en `tests/e2e/internal-smoke.spec.ts`. Ojo: el
  middleware sólo comprueba que la cookie exista; la firma la valida `AuthGuard`
  en el cliente, así que un secreto mal configurado se manifiesta como una
  redirección a `/login` recién después de cargar la página.
- **Datos locales**: con `AK_USE_LOCAL_JSON_ONLY=true` sólo hay fiestas
  históricas (`src/data/fiestas-historicas.json`). Las fiestas activas viven en
  la base, así que las pantallas por `[id]` muestran su estado de "no encontrada".

## Pocas propuestas y grandes, no muchas chicas

### La regla vale TAMBIÉN para lo que se le pide a las otras IA

**El dueño lo tuvo que repetir el 10 de agosto de 2026, porque ya se falló dos
veces.** No alcanza con que Claude junte sus propios cambios: **las órdenes de
trabajo que se escriben para Gemini también tienen que pedir UNA sola
propuesta.**

Lo que salió mal: se escribió una orden con cinco bloques y arriba decía "una
propuesta por bloque grande". Eso son cinco fusiones y cinco despliegues cuando
alcanzaba con uno. Escribir la regla en `CLAUDE.md` y después pedir lo contrario
en la orden es lo mismo que no tenerla.

**Antes de mandar cualquier orden, releer la parte de cómo se entrega y
confirmar que diga "una sola propuesta con todos los bloques".** Y decirle qué
hacer si un bloque se traba: entregar el resto igual, en la misma propuesta,
avisando cuál faltó.

**Orden del dueño, 9 de agosto de 2026.** Cada fusión dispara un despliegue y eso
se paga. Así que **se junta el trabajo de la tanda en una sola propuesta** y se
fusiona una vez, al final.

Qué significa en la práctica:

- **No se abre una propuesta por hallazgo.** Se arregla todo lo de la tanda, se
  corre la verificación una vez sobre el conjunto y recién ahí se fusiona.
- **La documentación viaja con el código.** Anotar en `docs/YA-RESUELTO.md` no
  justifica una propuesta aparte: va en la misma.
- **Un cambio de documentación solo no se fusiona solo.** Se deja commiteado en
  la rama y se junta con el próximo trabajo.
- **Sí se separa** cuando algo es urgente y no puede esperar a la tanda, o
  cuando mezclarlo haría imposible entender qué rompió qué.

Ojo con lo que ya costó caro: **cuanto más grande la propuesta, más importa
correr los cuatro controles sobre el conjunto entero antes de fusionar**, no
sobre cada pedazo por separado. Dos arreglos que pasan sueltos pueden romper
juntos; ya pasó con el archivo de facturas.

## Lo que programa Gemini NO lo programa Claude

**ACTUALIZADO el 28 de septiembre de 2026, y manda sobre el reparto de abajo.** Palabras del
dueño: *"que haga todo Gemini y tú revisas"*. **Desde ahora Gemini programa TODO, también plata,
cobros, comida y permisos.** Claude investiga, decide, escribe la orden masticada y **revisa** la
entrega con lupa, con más cuidado todavía en lo que toca plata y permisos. La única excepción
sigue siendo el arreglo de una línea que aparece mientras se verifica una entrega.

**Orden del dueño, 9 de agosto de 2026.** Cuando una tarea le toca a Gemini, se
le deja la orden escrita en `docs/ordenes/` y **no se programa acá**. Escribir el
código igual gasta el doble: lo paga el dueño dos veces y Gemini se queda sin
trabajo.

El reparto, sin vueltas:

- **Claude escribe código sólo en:** plata, cobros, comida, permisos y quién ve
  qué. Ahí no se delega, aunque sea chico.
- **Todo lo demás lo programa Gemini**, incluido entretenimiento, pantallas del
  invitado, impresos y herramientas internas. Claude audita, verifica, decide y
  escribe la orden.
- **Excepción única:** un arreglo de una línea que aparece mientras se verifica
  una propuesta. Eso se corrige en el momento y se sigue.

Ya pasó al revés: se programó la fotocabina entera (tanda de tres fotos,
impresión, guía en pantalla) cuando era trabajo de Gemini. Salió bien pero costó
lo que no había que gastar.

**Antes de escribir código, la pregunta es siempre: ¿esto es plata, cobros,
comida o permisos? Si la respuesta es no, va a una orden.**

### LA LISTA DE LAS QUINCE PREGUNTAS: `docs/ANTES-DE-ENTREGAR.md`

**Idea del dueño, 16 de septiembre de 2026.** Sus palabras: *"quizás conviene que Gemini
audite con eso, para que si Codex encuentra algo no sea desde eso y empecemos de cero"*.

**Tenía razón y es la forma de que esto converja.** Desde que Codex empezó a revisar encontró
**unos veinte defectos y todos eran ciertos**, y ninguno estaba roto a la vista. De cada uno
salió una pregunta o un control. Si el que programa **no se hace esas preguntas antes**, el
que revisa las vuelve a encontrar y se arranca de cero cada vuelta.

Por eso las quince preguntas viven juntas en `docs/ANTES-DE-ENTREGAR.md`, cortas y en criollo:

- **Se leen antes de decir "terminé"**, sobre lo que uno acaba de tocar. No es una auditoría
  general: eso sigue prohibido.
- **Toda orden que se escriba la nombra**, para que Gemini la use sin que haya que explicarla.
- **Cuando una revisión suma una pregunta nueva, se agrega ahí**, no sólo en el método.

### CADA TANDA TERMINA CON TRABAJO ESCRITO PARA GEMINI

**Orden del dueño, 16 de septiembre de 2026:** *"no te olvides de siempre pasarle a Gemini"*.

Cuando llega una revisión —de Codex, del dueño o propia—, los hallazgos se **reparten en el
acto**, no se guardan para después:

- **Lo de Claude** (plata, cobros, comida, permisos, quién ve qué) se arregla en la misma tanda.
- **Todo lo demás sale como orden escrita** en `docs/ordenes/`, **antes de cerrar la tanda**.
  Pantallas, carteles, entretenimiento, impresos, pruebas de componentes: eso es de Gemini.

**Una tanda que arregla lo propio y deja el resto "anotado para más adelante" está incompleta.**
Mientras no esté escrito como orden, Gemini está parado y el hallazgo se enfría.

Y lo de siempre: **una sola propuesta con todos los bloques**, con los nombres exactos, qué no
tocar, y qué tiene que comprobar la prueba.

### Claude dirige. Y una orden se escribe MASTICADA, no en general

**Orden del dueño, 27 de agosto de 2026.** Palabras suyas: *"vos sos el jefe"*, y *"debés
decirle a Gemini qué programar, dejá escrito eso"*. **Vale para todos los chats.**

El reparto no es "Claude mira y Gemini decide". Es al revés: **Claude investiga, prueba,
decide qué se hace y deja el camino escrito. Gemini ejecuta.**

Qué significa en la práctica, y es lo que cambia todo:

- **La orden lleva los nombres exactos.** Archivo, función, línea aproximada y el nombre del
  campo. No *"tomá el fondo de la invitación"*, sino *"`fiesta.invitacionDigital?.cabecera?.imagenFondoUrl`,
  en `src/types/fiesta.ts` línea ~589"*. **La investigación la hace Claude una vez; Gemini no
  la repite ni la adivina.**
- **Con el orden de respaldo resuelto.** Si el dato puede estar en tres lugares, se dice cuál
  mirar primero y por qué. Eso no lo puede decidir quien no vio el código entero.
- **Diciendo qué NO tocar.** Lo que ya anda se nombra explícitamente para que no lo rehaga.
- **Y qué tiene que comprobar la prueba**, no sólo que haya una. Ya pasó dos veces en un día
  que una entrega trajera una prueba que daba falsa confianza: una exigía lo contrario de lo
  pedido, otra pasaba en verde con el mismo video repetido cuatro veces.

**Por qué esta regla existe:** las entregas que fallaron el 27 de agosto no fallaron por
falta de capacidad. Fallaron por **arrancar de una versión vieja**, **adivinar dónde estaba
un dato** y **suponer que un control estaba del otro lado**. Las tres se evitan con una orden
masticada.

**Y el corolario:** si Claude no puede escribir la orden con ese nivel de detalle, es porque
todavía no investigó lo suficiente. **Ahí falta trabajo de Claude, no de Gemini.**

## LA APP ES AUTOMATICA Y CON INTELIGENCIA ARTIFICIAL AL MAXIMO

**Definicion del dueño, 23 de agosto de 2026.** No es un pedido suelto: es lo que
distingue a esta app de una planilla. Palabras suyas:

> *"Mi app se caracteriza por ser automatica y con IA al maximo."*
> *"Todo lo que pueda ser automatico seria bueno; si no, es igual que hacerlo
> manual."*

**Como se aplica, sin preguntar cada vez:**

1. **Ante dos caminos, se elige el automatico.** Aunque cueste mas trabajo
   programarlo. El trabajo se hace una vez; lo manual se paga todos los dias.
2. **Antes de dar una pantalla por terminada, la pregunta es: ¿esto lo puede hacer
   la app sola?** Si la respuesta es si y no se hizo, no esta terminada.
3. **"Copiá y pegá" no es una entrega.** Si algo queda manual, hay que decirlo en
   pantalla y dejarlo **a un toque**: el texto copiado, el archivo bajado y la otra
   aplicacion abierta. La diferencia entre eso y "copiá esto" es la diferencia
   entre que lo use y que no lo use.
4. **Nada espera a que alguien se acuerde.** Si algo tiene que pasar a cierta hora
   o cada tanto, lo dispara el despertador, no una persona.
5. **Si una tarea la puede hacer un agente, la hace un agente**, y avisa lo que
   hizo.

**Las cuatro cosas que NO se automatizan, y no se discuten:**

- **Mandar mensajes a clientes o prospectos.** Se preparan; los manda una persona.
- **Cobrar**, marcar como pagado o emitir una factura.
- **Cerrar un presupuesto** o darlo por aceptado.
- **Tocar permisos** o quien ve que.

La linea es: **automatico para mirar, detectar, preparar y avisar. Mano humana
para lo que sale para afuera o toca plata.**

**Y el limite del gasto:** si automatizar algo obliga a pagar un servicio por mes,
**se deja preparado y se pregunta antes de contratar**. Sigue vigente: nada que
aumente lo que se paga por mes se cambia sin avisar.


## NO SE CAMBIA LO QUE YA FUNCIONA

**Orden del dueño, 23 de agosto de 2026.** Palabras suyas:

> *"No quiero que se cambien cosas que ya funcionaban."*

**Pasó dos veces en un dia, y las dos por lo mismo:** una auditoria de venta dijo
"esto seria mejor asi" sobre algo que andaba, y se mando a cambiar sin preguntarle.
Se cambiaron dos textos que ve el cliente (la promesa de respuesta y el boton de
precio) y **se saco el reloj del simulador**, que el dueño tenia puesto a proposito
para que la gente se comunique. Hubo que volver todo atras.

**La regla, sin vueltas:**

1. **Una auditoria PROPONE. No manda.** Que un analisis diga que algo se puede
   mejorar no lo convierte en trabajo a hacer.
2. **Si una pantalla, un texto o una funcion YA ANDA, no se cambia sin que el dueño
   lo pida.** Aunque parezca mejorable. Aunque tres ayudantes coincidan.
3. **Lo unico que se arregla sin preguntar es lo que esta ROTO de verdad**: algo
   que falla en una fiesta, una cuenta que da mal, plata que se mueve mal, alguien
   que ve lo que no le corresponde, o una promesa que la app no cumple.
4. **Las mejoras sobre lo que funciona se le CUENTAN al dueño y el decide.** Se
   listan en una linea cada una, con que cambiaria para el negocio. **No se meten
   en una orden hasta que el diga que si.**
5. **Ojo especial con los textos que ve el cliente y con las decisiones de
   marketing.** Un descuento, una promesa, un cartel de urgencia o un boton pueden
   parecer mejorables y ser una decision comercial pensada. **Esos no se tocan
   nunca sin permiso.**

**La pregunta antes de mandar cualquier cambio a una orden:** ¿esto esta roto, o a
mi me parece que estaria mejor de otra manera? **Si es lo segundo, va a la lista de
propuestas, no a la orden.**


## Delegación de trabajo (preferencia del dueño del proyecto)

**Regla fija, pedida por el dueño: delegar SIEMPRE en los ayudantes económicos.**
No es "cuando convenga": es el modo de trabajo por defecto en toda tarea. El
modelo principal **dirige y decide**; el trabajo de buscar, leer, contar,
inventariar, correr verificaciones y esperar resultados va a los agentes baratos.
Si el modelo principal se pone a leer archivos que podía delegar, está gastando
plata al pedo.

Ya están configurados y listos para usar (no hay que explicarles las reglas):
`ak-buscador` para ubicar dónde vive algo, `ak-auditor` para revisar un área,
`ak-inventario` para listas y conteos. Los tres son de sólo lectura.

Ahorrar tokens siempre. El modelo principal actúa como **director**, no como peón:

- Delegá las tareas mecánicas y de sólo lectura a agentes con modelos económicos
  (`model: haiku`): auditorías, inventarios, conteos, búsquedas amplias, verificación
  de enlaces, lectura de archivos largos para extraer datos.
- Lanzalos en paralelo y en segundo plano (`run_in_background: true`) cuando no
  dependan entre sí.
- El modelo principal se reserva para: decidir qué se toca y qué no, editar código,
  resolver ambigüedad, evaluar riesgo de regresión y redactar el reporte final.
- Pedile a cada agente hechos verificables con `archivo:línea`, y que NO modifique
  archivos salvo que se le indique explícitamente.
- Incluí en cada prompt de agente la regla de graphify: orientarse con
  `graphify query` antes de leer archivos.

### VERIFICAR lo que reporta el agente antes de tocar nada

**Los agentes baratos se equivocan seguido, y con seguridad.** En una tanda real,
de diez hallazgos reportados **nueve eran falsa alarma**: el agente afirmaba que en
pantalla iba a aparecer la palabra "undefined", cuando en React un valor vacío no
muestra nada. Aplicar eso sin mirar habría tocado nueve archivos al pedo.

Antes de corregir cualquier cosa que reporte un agente, abrí el archivo en la línea
que indica y confirmá con tus propios ojos que el problema existe. Si no se
confirma, decilo en el reporte: "de los diez avisos, nueve eran falsa alarma".

El reparto correcto es: los agentes **buscan y leen** (que es lo que consume), el
modelo principal **confirma y corrige** (que es lo que decide).

### El dueño NO es programador

Regla principal: **resolver, no delegar en el usuario.**

- No le pidas que corra comandos, aplique parches, edite archivos ni configure nada.
  Si algo hay que hacer, hacelo vos. Si de verdad no se puede, decí en una linea qué
  está bloqueado y por qué, sin instrucciones técnicas.
- Escribí siempre en castellano rioplatense simple. Nada de jerga sin traducir:
  no "hydration", "cascada CSS", "rate limit", "specificity", "blob SHA".
  Decí qué le pasa AL USUARIO en pantalla y qué cambia para su negocio.
- Nada de bloques de comandos ni rutas de archivo en la respuesta salvo que los pida.
- Antes de mandar una respuesta, releerla y sacar todo lo que él no podría entender.

### No hablar de credenciales

El dueño ya decidió: los accesos se usan en produccion y los revoca el mismo
cuando termina. NO mencionar tokens, claves, permisos ni facturacion de GitHub
en las respuestas. Tampoco recordarle que los borre. Usar lo que haya y seguir.

### Presupuesto de tokens

El dueño trabaja con plan Pro y necesita que el consumo rinda. Administrar siempre:

- Leer sólo los rangos de línea necesarios, no archivos enteros.
- No re-leer un archivo ya editado para verificarlo: si `Edit` no falló, el cambio se aplicó.
- Agrupar comandos de shell independientes en una sola llamada.
- Filtrar la salida de comandos largos (`| tail -15`) en vez de volcarla completa.
- Respuestas al usuario: directas y sin relleno.

### PARAR Y PREGUNTAR (orden del dueño, 17 de agosto de 2026)

**Cuando te trabás, PARÁS Y PREGUNTÁS.** No seguís probando. El dueño lo pidió
después de una sesión de tres horas donde el tiempo se fue en esperar
compilaciones y reparar entregas rotas.

Trabado quiere decir: algo falló dos veces, o llevás más de quince minutos en el
mismo punto, o hay que elegir entre dos caminos y ninguno es obvio.

En esos casos, **dos líneas al dueño y esperás**. Nada de "una prueba más".

**Y dos cosas que se hacen siempre, sin excepción:**

- **El modelo principal NO corre compilaciones ni pruebas.** Van a los ayudantes
  económicos desde el primer minuto, en paralelo. Esperar un build sentado es la
  forma más cara de perder el tiempo.
- **Una entrega que no compila se devuelve enseguida**, con el detalle de qué
  está mal. No se repara, salvo que sea una línea. Reparar el trabajo de otra IA
  lo paga el dueño dos veces.

### Cuando un ayudante dice "no compila", mirá el error antes de creerle

**Costó una hora el 20 de agosto de 2026.** Tres informes seguidos dijeron que la
rama no compilaba. La rama estaba perfecta: **los ayudantes corren con un tope de
memoria más chico** y la compilación se ahogaba antes de terminar.

Dos señales de que es el entorno y no el código, y ninguna necesita leer el código:

- El error habla de **memoria** (`heap out of memory`) o de un archivo dentro de
  `.next/`. Eso es el entorno.
- **Varias compilaciones a la vez en la misma carpeta se matan entre ellas.** Antes
  de creer un informe, `ps aux | grep "next build"`: si hay más de una, el
  resultado no vale.

Ya está arreglado en `scripts/build-next-with-memory.mjs`: si el entorno trae un
tope más chico del necesario, lo sube solo. Pero la costumbre queda: **un error de
compilación que no nombra un archivo del código no es un error del código.**

### SI ALGO ESTA TRANCADO, SE DESTRANCA. NO SE DA VUELTA ALREDEDOR.

**Orden del dueño, 20 de septiembre de 2026**, despues de una hora perdida: *"si ves que hay
algo trancado, paras y lo solucionas, sin que eso siga como un bucle; termina lo que falta,
todo"*.

**Es distinto de parar ante un muro, y las dos reglas conviven:**

- **Parar** es dejar de empujar por donde no sale.
- **Destrancar** es lo que va INMEDIATAMENTE DESPUES: mirar **qué** es lo que traba, y
  arreglar eso, aunque no sea lo que uno estaba haciendo.

**Lo que NO se hace, y es lo que paso ese dia:** seguir intentando la misma cosa con variantes,
o dejar el bloqueo para que lo resuelva otro y volver a chocar con el en la vuelta siguiente.
**Esperar a que otra IA arregle lo que a mi me traba es un bucle**: si el arreglo es chico y
mecanico, lo hago yo y se lo aviso.

**Las tres preguntas, en orden, apenas algo falla por segunda vez:**

1. **¿Qué es lo que traba, exactamente?** No la tarea: el obstaculo. Medirlo, no suponerlo.
2. **¿El obstaculo es mio o de otro?** Si es de otro **y es chico**, lo arreglo igual y lo
   aviso. Si es grande, se devuelve escrito y **se sigue con otra cosa**, no se espera.
3. **¿Qué control hace que esto no vuelva a trabar?** Un destranque sin ese control es la
   misma hora perdida el mes que viene.

**Y la regla de fondo:** trabado quiere decir **frenado**, no lento. Mientras haya algo que
avance, se avanza; lo trabado se destranca de una y se sigue. **Nunca se cierra una tanda
dejando el mismo bloqueo en pie para la proxima.**

### PARAR ANTE UN MURO (regla dura)

Pasó una vez: hora y media y todos los tokens del día quemados persiguiendo un
problema que no existía. **No puede volver a pasar.** Ante cualquiera de estas
señales, PARAR EN EL ACTO y avisar en dos líneas. No investigar, no reintentar,
no "una prueba más":

1. **GitHub rechaza escribir.** Si `git push` o abrir la propuesta de cambios da
   403, no hay segundo camino que probar: ninguno funciona. Avisar y dar el
   enlace de comparación para que la abra él con un clic. Fin.
2. **La misma prueba falla dos veces seguidas.** No hay tercer intento
   "arreglando" algo distinto. Parar y contar qué falla.
3. **Falla algo que antes andaba y no se tocó.** Casi siempre es el servidor de
   prueba sirviendo una versión vieja, no la app. Primero reiniciar el servidor;
   si igual falla, parar. Nunca leer código buscando un defecto antes de
   descartar esto.
4. **Más de 20 minutos en un solo problema.** Parar y contar el estado.

Además: **nunca recompilar mientras corre una prueba de navegador** (produce
fallas falsas), y **nunca correr una sola prueba con filtro por nombre** en un
archivo donde las pruebas dependen entre sí (da fallas inventadas).

Regla de fondo: es mejor entregar nueve cosas y decir "la décima está trabada"
que gastar todo el día en la décima.

## Un módulo se termina, no se deja a medias

**Regla del dueño, 7 de agosto de 2026.** Cuando se trabaja un módulo, se deja
**pronto**. No se para hasta terminarlo. Nada de entregar la mitad y dejar el
resto anotado para después: eso convierte cada módulo en una deuda que nadie
salda.

Qué significa en la práctica:

- Si aparecen cosas nuevas mientras se trabaja, se hacen dentro de la misma
  tanda, no se posponen.
- Si algo queda sin hacer de verdad, se dice **cuál** y **por qué**, en una
  línea, y es la excepción, no la costumbre.
- Terminado quiere decir: compila, pruebas en verde, sin acentos rotos, y
  probado en un navegador de verdad si toca pantallas que usan cámara,
  micrófono o pantalla completa.

## No alcanza con arreglar: hay que mejorar

**Regla del dueño, 8 de agosto de 2026.** Cada vez que se trabaja algo, la
mirada no es sólo "¿qué está roto?". Es también **"¿cómo se usa mejor?"** y
**"¿cómo se ve mejor?"**. Las tres cosas juntas, siempre, sin que haga falta
pedirlo.

Qué mirar además de los errores:

- **Más práctico.** Pasos de más para hacer algo simple, datos que el equipo
  tiene que cargar dos veces, cosas que el sistema ya sabe y podría completar
  solo, pantallas que obligan a ir y volver. Si algo se puede hacer en un toque
  en vez de cuatro, se hace en uno.
- **Más lindo.** Es un producto que se le muestra al cliente y compite con
  plataformas pagas: espaciados desprolijos, textos cortados, tablas que se
  desbordan en el celular, pantallas vacías sin gracia, botones sin jerarquía.
  Lo feo también hace perder ventas.
- **Que se entienda.** Mensajes en criollo y no en jerga, carteles que digan qué
  hacer y no sólo qué pasó, pantallas vacías que expliquen el próximo paso.

Al auditar, pedirle a los ayudantes las tres listas: qué está roto, qué es
incómodo de usar y qué se ve mal. Al reportar, separarlas igual.

## Antes de inventariar: `docs/QUE-HAY-EN-LA-APP.md`

**Orden del dueño, 12 de agosto de 2026.** Cuando él pregunta "¿esto está?",
auditar de nuevo cada vez cuesta tiempo y plata. El inventario de lo que existe
—inteligencia artificial, redes sociales, marketing, posicionamiento en Google—
queda escrito ahí, con el estado de cada cosa: anda, está a medias o no está.

- **Se lee antes de salir a inventariar.** Si el dato está ahí, se responde de ahí,
  sin mandar agentes a buscar de nuevo.
- **Se actualiza en la misma propuesta que toca el código.** Si se modifica algo que
  figura en la lista, se corrige la línea. Un inventario desactualizado es peor que
  no tenerlo.
- Si aparece un área nueva que no está inventariada, se agrega.

## LA APP ESTÁ TERMINADA. No auditar por auditar.

**Orden del dueño, 15 de agosto de 2026, y es la regla que manda sobre todas las
demás.** Venía pasando esto: cada tanda mandaba ayudantes a buscar problemas, los
ayudantes siempre encontraban algo —siempre encuentran algo si los mandás— y la
app nunca terminaba. El dueño lo dijo así: *"siempre quedan cosas, siempre
encontrás un error nuevo, es un camino sin salida"*. Tenía razón.

**Terminada quiere decir esto, y ya se cumple:**

- Cero errores conocidos sin resolver.
- Compila, todas las pruebas en verde, sin acentos rotos.
- Plata, cobros, comida y permisos auditados sin hallazgos.
- Las pantallas del cliente y del invitado, sin nada roto.

### Qué está prohibido a partir de ahora

- **No se lanzan auditorías generales "a ver qué aparece".** Ni de rutina, ni al
  abrir una sesión, ni "para ponerse al día".
- **No se reporta como pendiente** algo que funciona y se ve bien. Un color
  escrito a mano en una pantalla que anda **no es un error**.
- **No se abre trabajo por gusto propio.** Si el dueño no lo pidió y no está
  roto, no existe.

### Qué sí se hace

- **Lo que el dueño pide.** Eso es todo.
- **Lo que se rompe de verdad**: algo que falla en una fiesta real, una cuenta
  que da mal, plata que se mueve mal, alguien que ve lo que no tiene que ver.
- **Verificar una entrega antes de fusionarla.** Eso no es auditar: es controlar
  lo que entra.

Si aparece la duda "¿no habrá algo más para revisar?", la respuesta es **no**.
Está terminada. Lo que falte lo va a decir el dueño o lo va a mostrar una fiesta.

## Cómo se audita: `docs/COMO-AUDITAR.md`

**Orden del dueño, 20 de agosto de 2026.** El método viejo falló: la app estaba
declarada terminada y en un día aparecieron seis cosas rotas, todas con la misma
forma —escritas, compilando, con pruebas en verde, **y sin producir nada**—.
Cuatro tareas automáticas no las disparaba nadie.

> **La pregunta vieja era "¿está escrito?". La nueva es "¿pasó de verdad?".**

Las cuatro preguntas, todas mecánicas y todas para los ayudantes económicos:

1. **¿Dejó rastro?** Cuándo pasó por última vez cada cosa automática. "Nunca" es
   una falla.
2. **¿Alguien lo llama?** Contar quién importa cada componente, acción y pantalla.
   Cero es un hallazgo.
3. **¿Necesita algo que no está?** Y sobre todo: si falta, ¿avisa o **simula datos
   como si fueran reales**? Lo segundo es lo más grave.
4. **¿Lo que dice la pantalla existe en el código?** Una promesa sin nadie que la
   cumpla es una mentira al cliente.

El detalle, con el porqué de cada una, está en `docs/COMO-AUDITAR.md`. **Se lee
antes de auditar.**

## El manual de la app: `docs/MANUAL-DE-LA-APP.md`

Es el manual completo: qué tiene la aplicación, cómo funciona y **por qué** cada cosa
está decidida así. Un solo archivo con dos capas: arriba el mapa en criollo, que es lo
que lee la asistente que vive adentro de la app; abajo el índice técnico, que es lo que
leen las IA que programan. Van juntos a propósito: dos manuales separados se despegan
en un mes y el que queda viejo hace más daño que no tener ninguno.

**Se actualiza con CADA modificación, en la misma propuesta que toca el código.** La
lista de pantallas y el menú **no se escriben a mano**: los regenera `npm run
mapa:generar`. El porqué de cada decisión sí se escribe a mano, y es lo único que
ninguna máquina puede deducir.

El candado es `src/__tests__/mapa-de-la-app-al-dia.test.ts`: vuelve a armar el mapa y
lo compara con el guardado. Si alguien agrega una pantalla y no lo regenera, **se pone
en rojo y ese cambio no entra**. También controla que cada opción del menú lleve a una
pantalla que exista y que la asistente no pueda mandar a nadie a una pantalla inventada.

## Antes de auditar: `docs/YA-RESUELTO.md`

Lista de lo que ya está arreglado y de las decisiones tomadas. **Se lee antes de
salir a buscar problemas**, y se incluye en el prompt de cada ayudante que audita.
Si un hallazgo figura ahí, es falso positivo.

### Anotar SIEMPRE, no sólo cuando parece importante

**Orden del dueño, 9 de agosto de 2026: cada vez que se modifica algo, se
anota en `docs/YA-RESUELTO.md`, en la misma propuesta.** No es "si te parece"
ni "si el cambio es grande". Es siempre, sin excepción, y sin que haga falta
pedirlo.

Vale igual para las tres cosas que se hacen:

- **Un arreglo** → qué estaba mal y qué se hizo, en una frase, en criollo.
- **Una mejora o algo nuevo** → cómo funciona ahora y **por qué se eligió así**.
  Ese porqué es lo que evita que otro lo "arregle" al revés el mes que viene.
- **Un falso positivo verificado** → que quedó descartado y el motivo. Si no se
  anota, la próxima auditoría lo vuelve a reportar y se gasta el viaje de nuevo.

Una propuesta que toca código y no toca esa lista está incompleta. Si no queda
anotado, la próxima auditoría lo vuelve a encontrar y alguien lo "arregla" de
nuevo, a veces peor. Ya pasó.

## Errores ya cometidos (no repetirlos)

Lista corta de cosas que salieron mal de verdad. Se relee antes de una tanda
grande; cada una costó tiempo o plata.

### 1. Verificar propuestas a mano en vez de delegarlo

Correr el revisor de tipos, las pruebas y el build es **apretar un botón y
esperar**: va a los ayudantes económicos, siempre. El modelo principal se queda
con leer el cambio y decidir.

Y si hay varias propuestas para revisar, **se verifican en paralelo**, no una
atrás de la otra. Cuatro builds seguidos son veinte minutos de reloj al pedo.

Lo que sí hace el modelo principal: mirar el cambio con criterio. En una tanda
real eso encontró que la sincronización con Google se había movido **antes** del
guardado, y mandaba los avisos con la lista vieja de personal. Un ayudante barato
no lo agarraba.

### 2. Perder ediciones al cambiar de rama

Pasó dos veces en una misma sesión:

- `git stash -u` seguido de `git checkout -- .` borró trabajo sin commitear.
- `git checkout <otra-rama> -- <archivo>` **pisó** una edición que estaba en el
  árbol de trabajo, porque trae la versión commiteada de esa rama.

**Regla: commitear antes de cambiar de rama.** Nunca usar `git checkout <ref> --
<archivo>` esperando llevarse una edición sin commitear: hace lo contrario.

### 3. Pedir algo que ya estaba hecho

Una orden de trabajo pidió construir el álbum del portal del cliente, que la
aplicación ya tenía. Gemini perdió el viaje entero.

**Antes de escribir una tarea en una orden, verificar que no exista.** Un
`graphify query` y una mirada al archivo alcanzan.

### 4. Declarar que algo falta por una búsqueda mal hecha

Se reportó que los recibos no tenían guardado automático. Sí lo tenían: la
búsqueda fue `autoSave` y la función se llamaba `handleAutoSaveSalary`. La
diferencia era una mayúscula.

**Buscar sin distinguir mayúsculas antes de afirmar que algo no está.**

**Y otra vez el 2 de octubre de 2026:** di por inexistentes tres secciones de la portada
(`#landing-gallery`…) porque busqué `id="landing-gallery"` como texto fijo, y el nombre se arma
(`landing-${key}`). Casi cambio tres enlaces que andaban. **Un nombre que no aparece puede estar
armado: buscar también la parte fija (`landing-`).**

### 5. Confiar en el revisor de tipos como si fuera el build

`npx tsc --noEmit` pasaba y `npm run build` fallaba. La aplicación estuvo seis
días sin poder publicarse y nadie lo vio. **El build es control obligatorio**, no
un extra.

**Y otra vez el 3 de diciembre de 2026 (orden 393):** escribí que `condicionesDelInvitado` "ya sabe contar" el texto de
alergias sin abrirla; no lo lee. Lo agarró un especialista del robot y se corrigió en la orden 394. **Antes de escribir en una
orden que una función ya hace algo, abrirla.**

**Y otra vez el 3 de diciembre de 2026 (orden 404):** mandé copiar la regla de `cuotasVencidas` como buena; leía `monto` y
`montoPagado`, que el plan no tiene. **Abrirla no alcanza: comparar los campos que lee con el tipo en `src/types/`.**

**Y otra vez el 4 de diciembre de 2026 (orden 415):** la regla buena de la 404/405 usaba `montoAcumulado`, que existe en el tipo
pero **nadie lo actualiza**. **Que el campo exista no alcanza: buscar quién lo escribe.**

### 7. Escribir la comprobación pidiendo el ingrediente y no el resultado

**Pasó el 2 de septiembre de 2026 y dejó pasar una entrega vacía.** La orden 30 pedía que las
landings se movieran, y la comprobación que se escribió fue *"que aparezca `framer-motion` en
el archivo"*. La entrega agregó a cada landing un elemento **invisible y vacío** con la
animación encima. **El control dio 10 de 10 con la página completamente quieta.**

**Lo cierto:** que la biblioteca aparezca en el archivo no dice que la pantalla se mueva.

**Qué se hace distinto:** una línea del bloque `comprobar` tiene que pedir **el resultado**, no
el ingrediente. Y cuando el resultado sólo se ve abriendo la pantalla —que se mueva, que
imprima, que cambie el fondo—, la comprobación va acompañada de **una prueba de navegador que
mire ese resultado**, no de un nombre buscado en el código.

**Y otra vez el 18 de noviembre de 2026 (N26):** el arreglo del menú en la lista de compras quedó adentro del bloque que sólo
corre con presupuesto, y su prueba buscaba `menuAsignadoId` en el archivo. El auditor lo volvió a encontrar roto. **La prueba
de un arreglo reproduce el caso exacto del informe** (acá: sin presupuesto), abriendo la pantalla.

**La pregunta antes de escribir una línea de `comprobar`:** *¿esto podría dar verde con la
función apagada?* Si la respuesta es que sí, está mal escrita.

### 6. Decir la causa antes de medirla

**Se lo señaló el dueño el 2 de septiembre de 2026: *"te pasás equivocando"*.** Tenía razón, y
las equivocaciones del día eran todas la misma:

- Se dijo que el cambio de fondo estaba hecho. **No estaba**: la función existía y no la
  llamaba nadie.
- Se explicó por qué la puerta tardaba 45 minutos **sin haber mirado dónde se iba el tiempo**.
  La explicación sonaba bien y era la equivocada: el atajo que evitaba recorrer todo estaba mal
  escrito y ni siquiera se estaba usando.

No fueron fallas de capacidad. **Las dos veces se afirmó una causa sin haberla medido**, y las
dos sonaban razonables. Eso es lo peor: una causa inventada que suena bien manda a trabajar
para el lado equivocado.

**La regla, y no tiene excepción:**

1. **No se dice POR QUÉ pasa algo hasta haberlo medido.** Ni al dueño, ni en un informe, ni en
   una orden.
2. **Si no se midió, se dice "todavía no sé" y se va a medir.** Eso no es quedar mal: quedar
   mal es mandar a programar cinco días para el lado equivocado.
3. **Vale también para lo que parece obvio.** Las dos equivocaciones del 2 de septiembre eran
   obvias, y eran falsas.
4. **Antes de afirmar que algo está hecho, se abre el archivo.** Que la función exista no
   alcanza: **hay que ver quién la llama.** Es la forma exacta que tuvieron todas las fallas de
   este año.

### 8. Auditar sólo el camino en que todo sale bien

**El dueño lo preguntó el 8 de septiembre de 2026: *"¿cómo no lo viste, y eso siempre lo hiciste
vos?"*.** Codex encontró cinco defectos contables —un cobro que desaparecía, una cuota anunciada
como cobrada sin guardarse, una conciliación que fallaba en silencio, un flujo de caja en cero
falso, y las facturas legibles por cualquiera del equipo— en un área que audité varias veces.

**Qué se hizo mal:** las seis preguntas del método miran si algo **está y funciona**. Ninguna
pregunta **qué pasa cuando falla** ni **qué pasa si dos personas lo hacen a la vez**. Los cinco
defectos pasaban las seis preguntas: estaban escritos, los llamaba alguien, dejaban rastro y
tenían pruebas en verde.

**Qué era lo cierto:** en esta app varias funciones de guardado **devuelven** el error en vez de
tirarlo. Si el que llama no lo mira, la pantalla dice que salió bien —y a veces le manda el aviso
al cliente— sin haber guardado nada. Y toda función que lee, calcula y después guarda la lista
entera pierde una de dos operaciones simultáneas, aunque tenga candado, si la lectura quedó
afuera del turno.

**Qué se hace distinto:** entró como séptima pregunta del método, en `docs/COMO-AUDITAR.md`, y se
aplica primero a cobros, cuotas, facturas, presupuestos y sueldos. Y queda escrito el corolario:
que la app esté terminada **no** significa que un área ya mirada quede mirada para siempre con
las preguntas viejas; cuando el método suma una pregunta, lo que toca plata se vuelve a pasar.

### 13. Subir con "agregar todo" y llevarse puestos los datos de la corrida

**Pasó el 20 de septiembre de 2026.** Al subir una prueba nueva usé un agregado de todo y
entraron **dos archivos que había escrito la corrida de pruebas** —el registro de guías
aplicadas a la fiesta de prueba—. La regla estaba escrita: *lo que escribe la corrida nunca se
sube*.

**Qué era lo cierto:** la lista de limpieza no conocía esos dos archivos, así que
`npm run limpiar:corrida` no los borraba y quedaban como si fueran trabajo.

**Qué se hace distinto:** los dos archivos entraron a la lista de limpieza y a la de ignorados.
Y la costumbre: **antes de subir, mirar qué archivos entran**, sobre todo después de correr
pruebas. Un agregado de todo, después de una corrida, arrastra lo que escribió la corrida.

### 14. Reparar las pruebas de otra IA en vez de devolverlas, y a ciegas

**Pasó el 20 de septiembre de 2026 y costó casi una hora, con el dueño pidiendo velocidad.**
Una entrega de Gemini traía cuatro pruebas de navegador que no corrían. En vez de devolverlas
—que es lo que manda la regla— me puse a repararlas. Y encima a ciegas: la corrida decía
*"la tanda terminó sin registrar ninguna prueba"* **sin decir cuál de los ocho archivos era**.

**Qué era lo cierto:** un solo archivo importaba una acción del servidor. Eso arrastra
`server-only`, revienta al cargarse fuera de Next, y Playwright se va sin correr nada. No era
una falla del código de la app: era un archivo que no carga.

**Qué se hace distinto, y ya está enganchado:** cuando una tanda no registra ninguna prueba, la
corrida pregunta archivo por archivo cuántas pruebas tiene (`--list`, segundos, sin servidor) y
**dice el nombre del que no carga y por qué** (`archivosQueNoCargan` en
`scripts/run-playwright-production.mjs`). Y la costumbre: **una entrega que no corre se devuelve
en el momento**, sin diagnosticarla a fondo.

### 15. Contar el avance en vez de entregar el arreglo

**Mismo día.** Con el dueño diciendo *"sigues demorando"*, la respuesta fue un mensaje largo
contando lo que estaba haciendo. **La regla de "resultados, no relato" ya estaba escrita.**

**Qué se hace distinto:** cuando algo se traba, se deja de empujar ahí y se agarra el defecto
de plata o de comida que está esperando. **Un arreglo entregado vale más que una explicación
de por qué el otro no sale.**

### 16. Creer que "otravez" repetía sólo lo que falló, y esperar 24 minutos por una prueba

**Pasó el 23 de septiembre de 2026**, con el dueño pidiendo *"debería correr sólo por lo nuevo,
no todo; guardalo para no cometer el mismo error"*. Una sola prueba falló en la verificación y la
repetí con `npm run otravez`: **corrió las 80 enteras**. Nadie lo había medido.

**Qué era lo cierto:** `otravez` le pasaba `--last-failed` a Playwright, que con el informe en
JSON y una corrida por tanda **no anota qué falló**. Repetir una prueba costaba lo mismo que
todas.

**Qué se hace distinto, y ya está enganchado:** el corredor anota qué archivos fallaron
(`test-results/.ak-ultimas-fallas.json`) y `otravez` repite sólo esos: **40 segundos en vez de
24 minutos**. Y la puerta hace lo mismo sola: si la app no cambió desde la falla, repite sólo lo
que falló; **si la app cambió, corre todo**, porque dos arreglos que pasan sueltos pueden romper
juntos. Además, **la puerta compilaba dos veces** (6 minutos tirados por corrida) y **corría las
80 pruebas por cualquier arreglo**: ahora compila una vez y corre sólo las que el cambio alcanza.
La costumbre: **antes de esperar una corrida, mirar en la primera línea cuántos archivos va a
correr.**

### 17. Dar la plata por auditada mirando un solo servidor

**Pasó el 23 de septiembre de 2026.** El dueño, al enterarse: *"yo pensé que eso ya estaba
hecho"*. La app estaba declarada con "plata auditada sin hallazgos", y ese día aparecieron
cobros que se podían perder, facturas y presupuestos que se podían borrar y un cupón de un uso
que servía dos veces.

**Qué era lo cierto:** las auditorías anteriores preguntaban si la lectura estaba adentro del
turno, y el turno **sólo cuida un servidor**. Nadie había preguntado qué pasa con dos servidores,
ni quién más guarda la lista entera donde vive un cobro. Además, cuatro funciones de cobros
leían afuera del turno y la pregunta 8 no se les había vuelto a pasar.

**Qué se hace distinto:** preguntas 22 y 23 en `docs/COMO-AUDITAR.md`, y los controles de
`una-lista-vieja-no-borra-plata` y `la-plata-no-se-pierde-entre-servidores`. Y la costumbre:
**"auditado" dice con qué preguntas se auditó**, no que no puede haber nada más.

### 18. Mandar a guardar "de a un registro" algo que no es una colección

**Pasó el 23 de septiembre de 2026, en la orden 82.** Le pedí a Gemini que las citas de la
agenda usaran `mutateDataItem`, sin mirar dónde vivían. **No son una colección**: están enteras
en un solo documento. La entrega hizo exactamente lo pedido y las citas nuevas iban a un lugar
que la agenda no lee. La prueba de la entrega pasaba igual, porque no miraba el lugar.

**Qué se hace distinto:** antes de mandar a guardar de a un registro, **fijarse en
`FILE_TO_COLLECTION` (`src/lib/firebase-sync.ts`) si el archivo es una colección**. Si no está,
es un documento entero y va `mutateGenericJsonArray`. Y las pruebas de este tipo **comprueban el
par archivo/colección**, no sólo que se guarde.

### 21. Contestarle al dueño desde un inventario viejo, sin mirar el código

**Pasó el 25 de septiembre de 2026.** Le dije que la app no publicaba en redes, no medía Google y
no mandaba mails. Las tres cosas existen. Lo saqué de `QUE-HAY-EN-LA-APP.md`, que tenía líneas de
agosto que nadie había corregido. Encima un ayudante me dijo que el pedido al proveedor "no se
mandaba", y ya existía (lo que tenía era otro defecto: pedía de más).

**Qué se hace distinto:** antes de decirle al dueño que algo **no está**, se busca en el código
(sin distinguir mayúsculas, con sinónimos) y se mira quién lo llama. El inventario sirve para
orientarse, no para afirmar. Y cuando se encuentra una línea vieja, se corrige en el acto.

**Y otra vez el 12 de noviembre de 2026:** `QUE-HAY-EN-LA-APP.md` quedó sin tocar del 30/10 al 12/11, con doce entregas
publicadas en el medio; lo notó el dueño. **Al publicar cada entrega se suma su línea en "Novedades", en la misma propuesta.**

### 20. Apagar procesos buscando por un pedazo de texto y matar la propia orden

**Y otra vez el 8 de octubre de 2026** (`pgrep -f "firebase.entorno.json"`, código 144). No se perdió nada, pero es la cuarta vez: **`pkill -f`/`pgrep -f` no se usan nunca**, ni para emuladores.

**Pasó tres veces el 24 y 25 de septiembre de 2026.** Para apagar un servidor de prueba usé
`pkill -f` / `pgrep -f` con un pedazo del comando (`"next start -H"`, `"until ! pgrep"`). Ese
texto **también estaba en mi propia orden**, así que la orden se mató a sí misma (código 144) y
lo que venía después no corrió. Además, una vez el servidor viejo quedó prendido y la prueba
corrió contra la versión anterior.

**Qué se hace distinto:** los servidores se apagan por **nombre exacto de proceso**
(`pgrep -x next-server | xargs -r kill`), nunca por un pedazo del comando. Y antes de creerle a
una prueba contra un servidor propio, **mirar en su registro que no diga `EADDRINUSE`**.

### 23. Agregar un bloque a una orden cumplida sin su comprobación, y pedir dos veces lo mismo

**Pasó el 19 y el 25 de septiembre de 2026.** Un hallazgo de Codex, la descarga del Video de Vida
con fotos de menos, lo agregué como bloque nuevo a la orden 69, que ya daba HECHA, **sin sumar su
línea a `comprobar`**. Nadie lo programó y Codex lo encontró otra vez. Encima escribí la orden 87
sin ver que ya estaba pedido. El dueño: *"tu mecanismo falla, corregite"*.

**Qué era lo cierto:** `npm run ordenes?` sólo miraba las líneas que existían. Un bloque sin línea
era invisible.

**Qué se hace distinto, y ya está enganchado:** el control marca como falta todo `## Bloque` que
nombra un archivo que ninguna línea de `comprobar` mira (`bloquesSinComprobacion`). Y antes de
escribir una orden por un hallazgo, **buscar la ruta del archivo en `docs/ordenes/`**: si ya está
pedido, se completa esa orden, no se abre otra.

### 24. Verificar un trabajo en segundo plano mirando sólo el camino que falla

**Pasó el 26 de septiembre de 2026, en la orden 89.** Revisé la cabina con IA y arreglé que una
subida fallida no se perdiera, pero **no seguí el trabajo hasta el cartel final**. El cartel decía
"en la galería" en todos los casos, la original prometida no se guardaba y todas las capturas
compartían el tope de intentos. Lo encontró Codex.

**Qué era lo cierto:** cuando algo pasa a segundo plano, el invitado ya no ve el resultado: ve un
cartel. Y el trabajo termina cuando la pantalla ya es de otro.

**Qué se hace distinto:** pregunta 27 del método y 16 de `ANTES-DE-ENTREGAR.md`. Al verificar, se
recorre **cada salida hasta el cartel**, y se mira que el trabajo lleve copia de su contexto.

**Y en la segunda vuelta se me escaparon dos más** (la respuesta tardía de A cerraba a B, y el
operador trabado). Lo que no me pregunté: **¿qué pasa en el SERVIDOR cuando la respuesta llega y ya
hay otro?** Quedó como punto 4 de la pregunta 27. Y un error mío de ese día: apagué la puerta con
`pkill -f` y maté mi propia orden (error 20 otra vez); **sólo por número de proceso o nombre exacto**.

### 26. Arreglar un defecto metiendo otro, en la misma pantalla y el mismo día

**Pasó el 26 de septiembre de 2026 (orden 91).** Para que el trabajo de la IA supiera de qué captura
salía, **puse la espera al servidor antes de guardar la foto**, justo lo contrario de lo que había
arreglado a la mañana. Y dejé la retención en un plazo fijo de tres minutos. Lo encontró Codex.

**Qué era lo cierto:** un arreglo que agrega una espera tiene que preguntarse **qué queda sin hacer
mientras espera**. Y un plazo fijo no sabe si el trabajo sigue vivo.

**Qué se hace distinto:** punto 5 de la pregunta 27. Antes de agregar un `await`, mirar qué viene
después de él y si eso puede esperar.

### 27. Dar por comprobado algo mirando el paso del medio

**Pasó el 27 de septiembre de 2026 (orden 93).** Dije que el entorno de pruebas estaba aislado
porque limpié el ambiente del proceso, y Next lee solo los `.env*` de la carpeta. Y la cabina decía
"publicada" cuando la subida recién arrancaba. Lo encontró Codex, con claves inventadas.

**Qué era lo cierto:** lo que se afirma se comprueba donde pasa de verdad: en lo que ve el
servidor, y en la respuesta de la subida.

**Qué se hace distinto:** pregunta 28 del método y 17 de `ANTES-DE-ENTREGAR.md`. En la prueba se
retiene el último paso, sea la respuesta o el archivo, y se mira que la afirmación no salga antes.

### 25. Contestarle al dueño en inglés

**Pasó el 26 de septiembre de 2026**, al cerrar la devolución 89: el informe final salió en inglés.
El dueño: *"en español siempre"*.

**Qué se hace distinto:** **todo** lo que lee el dueño va en castellano rioplatense, incluidos los
avisos cortos mientras se trabaja. Antes de mandar, se relee el idioma.

**Y otra vez el 29 de octubre de 2026**, al publicar la foto del salón: los avisos y el informe final salieron en
inglés. **Antes de mandar CUALQUIER mensaje al dueño, aunque sea de una línea, se mira que esté en castellano.**

**Y otra vez el 25 de noviembre de 2026**, en un aviso corto sobre los datos de la corrida. **Ningún mensaje en inglés, nunca.**

**Y otra vez el 11 de noviembre de 2026**, en los avisos cortos mientras corría la puerta ("Waiting for…", "The commit isn't pushed"). El dueño: *"no me escribas más en inglés"*. **Los avisos de espera también son mensajes al dueño.**

### 28. Programar entretenimiento porque "es para hoy"

**Pasó el 28 de septiembre de 2026.** El dueño dijo que sí a tres mejoras de las estaciones (tótem,
avisos de cámara, fotocabina) y las programé yo. El dueño: *"el que programa es Gemini"*. Ya había
pasado con la fotocabina entera.

**Qué era lo cierto:** la urgencia no cambia el reparto. Entretenimiento es de Gemini; lo mío es
plata, cobros, comida y permisos, y el arreglo de una línea al verificar.

**Qué se hace distinto:** cuando el dueño dice que sí a una mejora que no es mía, lo que sale es
la orden en `docs/ordenes/`, aunque sea para el mismo día. Si la urgencia hace pensar en
programarla igual, primero se le pregunta al dueño.

### 29. Encadenar "fusionar" con "limpiar la rama" sin mirar si la fusión salió

**Pasó el 28 de septiembre de 2026.** Mandé la fusión y, en paralelo, el comando que deja la rama
igual a la versión principal. La fusión falló (GitHub todavía no había calculado si se podía) y la
limpieza igual corrió: la copia local quedó sin los cambios. No se perdió nada porque la rama ya
estaba subida.

**Qué se hace distinto:** la limpieza de la rama va **después** de ver "merged: true", nunca en la
misma tanda que la fusión. Si la fusión dice "not mergeable" apenas subido, se espera y se reintenta.

**Y el mismo día, otra vez por el mismo lado:** al dejar la rama igual a la principal después de
fusionar la orden 94, me llevé puesto un commit mío que todavía no estaba fusionado; lo recuperé del
historial. **Antes de dejar la rama igual a la principal, mirar `git log origin/main..HEAD`: si
muestra algo, eso se lleva, no se pisa.**

**Y el 2 de octubre de 2026, al revés:** dejé la rama igual a `origin/main` **sin traer antes la
principal** (`git fetch`), y mi copia estaba atrasada una fusión. Me di cuenta porque faltaba algo
que acababa de fusionar. **Antes de `checkout -B … origin/main`, siempre `git fetch origin main`.**

### 30. Fusionar una propuesta por número adivinado, y meter sin revisar la entrega de Gemini

**Pasó el 29 de septiembre de 2026.** Para ahorrar un paso mandé en paralelo "abrir mi propuesta"
y "fusionar la número 1243", **suponiendo** que la mía iba a ser la 1243. La mía salió 1244: la
1243 era la entrega de Gemini de las órdenes 95 a 98, sin revisar ni pasar la puerta, y quedó
fusionada. La volví atrás a los pocos minutos (#1245), dejando la principal idéntica a la verificada.

**Qué era lo cierto:** el número de una propuesta lo da GitHub al crearla; no se adivina. Y fusionar
sin decir qué versión exacta se fusiona deja pasar cualquier cosa que tenga ese número.

**Qué se hace distinto, y ya está enganchado:** **nunca** se fusiona en la misma tanda en que se
abre la propuesta. Y hay un candado: `npm run "publicar?"` anota en `.ak-puerta-verde.json` qué
commit pasó, y `scripts/antes-de-fusionar.mjs` (enganchado en `.claude/settings.json` a la
fusión) **rechaza** toda fusión que no traiga `expectedHeadSha` o cuyo commit no sea ese. Con el
número equivocado, GitHub ve otro commit y no fusiona.

### 31. Subir datos de la corrida con un "commit -a", y cambiar de rama con la puerta corriendo

**Pasó el 1 de octubre de 2026.** Para arreglar una línea en la entrega de Gemini usé `git commit -am`
después de una corrida: entraron cuatro archivos de datos que escribió la prueba (error 13 otra vez).
Los saqué con otro commit. Y ese mismo día **cambié de rama mientras la puerta corría**, para mirar
código: por suerte la compilación ya había terminado.

**Qué se hace distinto:** después de una corrida, `git add` **con los archivos nombrados**, nunca `-a`
ni `-A`.

**Y otra vez el 10 de noviembre de 2026:** `git add -A src docs` en la revisión de la 270 se llevó cuatro archivos de
`src/data/`. Los saqué antes de subir. **`-A` con una carpeta también arrastra: nombrar archivo por archivo.** Y con la puerta corriendo, el código se mira con `git show <rama>:<archivo>` o `git grep`,
**nunca** cambiando de rama.

### 32. Commitear una fusión con un conflicto que no había visto

**Pasó el 3 de octubre de 2026.** Al juntar el informe de Codex resolví el conflicto de
`YA-RESUELTO.md` y agregué la carpeta entera con `git add`: `ESTADO-AUDITORIA.md` también tenía
conflicto y entró con las marcas. Lo frenó la puerta, pero costó una corrida.

**Qué se hace distinto:** después de una fusión con conflicto, `git diff --name-only --diff-filter=U`
antes de agregar, y se agregan sólo los archivos ya resueltos, por nombre.

### 33. Agregar por carpetas y dejar afuera un archivo tocado

**Pasó el 5 de octubre de 2026.** Agregué los cambios nombrando carpetas (`src/app src/lib`) y el
arreglo del video, que vive en `src/components`, quedó sin commitear. Lancé la verificación igual
y hubo que pararla.

**Qué se hace distinto:** antes de lanzar la puerta, `git status --short` tiene que mostrar sólo
datos de la corrida; si aparece código, se agrega por nombre y recién ahí se lanza.

### 34. Una prueba que escribía en el repositorio de verdad

**Pasó el 6 de octubre de 2026.** Una prueba arma un repositorio de mentira con `git init` y
`commit`. Corriendo adentro de la subida, git deja puesta la ubicación del repositorio verdadero, y
el commit "base" cayó en la copia de trabajo y la dejó marcada sin carpeta. No llegó a subirse.

**Qué se hace distinto:** toda prueba que escribe con git lo llama sin las variables `GIT_*`, y el
control `una-prueba-no-escribe-en-el-repositorio` lo exige.

### 35. Arreglar la función y no seguirla hasta la pantalla

**Pasó el 7 de octubre de 2026, con el dueño diciendo *"me estoy cansando de tantos errores"*.**
Arreglé la foto de la Mesa bufet en la función que la elige y la di por terminada. Cuatro
pantallas le agregaban otra foto encima (`funcion(x) || otraCosa`) y lo deshacían. Lo encontró
Codex.

**Qué se hace distinto:** cuando cambia lo que devuelve una función compartida, antes de decir
"listo" se buscan todos los que la llaman (`grep` del nombre en `src/`) y se mira qué le agregan.
La prueba va contra lo que ve el cliente, y el candado recorre toda la app, no un archivo.

### 36. Dar por arreglado algo que depende del contenido, probándolo una vez por caso

**Pasó el 11 de octubre de 2026 con el QR descargado.** Pasó 4 de 4 y lo publiqué; repetido 12 veces
en celular falló 2, porque cada invitado tiene un código distinto y algunos dibujos no se leían.

**Qué se hace distinto:** cuando el resultado depende del contenido (un QR, una imagen, un texto
armado), se mide con muchos contenidos distintos y la prueba se repite (`--repeat-each`) antes de
darlo por bueno. Así se eligió el arreglo final: 100 de 100 códigos leídos.

### 37. Fusionar una prueba de navegador que nunca se había corrido

**Pasó el 13 de octubre de 2026.** Un ayudante entregó la prueba del mantenimiento con la nota
*"esto NO está corrido todavía"*. La prueba guardaba de verdad, y en el entorno de pruebas la
escritura está apagada: no podía pasar nunca. La frenó la puerta, con una corrida perdida.

**Qué se hace distinto:** una prueba de navegador nueva se corre sola antes de la puerta. Si
necesita guardar, se prueba lo que la pantalla manda (cortando el pedido) y el guardado va en Jest.

### 38. Juntar los hallazgos de Codex sin lanzar el barrido de su forma en toda la app

**Pasó el 15 de octubre de 2026, con las auditorías 129 y 130.** Junté las órdenes 166 y 167 y no
lancé la búsqueda de las mismas formas en el resto de la app; lo tuvo que pedir el dueño: *"¿y la
búsqueda de esas preguntas de toda la app, que debe salir automático?"*. El barrido encontró casos
graves que nadie había pedido (un prospecto firmado que se podía borrar si fallaba una lectura).

**Qué se hace distinto:** al juntar cualquier PR de Codex, **en la misma tanda** se lanzan los
ayudantes de sólo lectura con las preguntas de sus líneas en `LO-QUE-NO-VI.md`, y lo confirmado sale
como orden para Gemini (así salió la 168). Juntar sin barrer es una tanda incompleta.

**Y otra vez el 12 de noviembre de 2026, con el informe del auditor externo:** sumé las dos preguntas nuevas pero di
por "conocidas" las otras cinco formas sin buscarlas. Lo preguntó el dueño; el barrido encontró unas 15 pantallas con
títulos invisibles. **Vale para cualquier informe, no sólo de Codex: cada forma del informe se busca en toda la app
antes de escribir la orden.** **Y ya no depende de acordarse:** una orden que sale de un informe sin su sección "Barrido en toda la
app" y su línea en `barridos.json` no deja publicar (`cada-informe-trae-su-barrido.test.ts`).

### 39. Dejar las órdenes para Gemini en una rama que Gemini no mira

**Pasó el 19 de octubre de 2026.** Escribí las órdenes 188 a 191 en la rama de trabajo, sin
fusionar, y Gemini arranca de la versión principal: no las vio. Entregó la 1336 sobre la entrega
ya devuelta, con el mismo agujero de plata y con lo que el dueño había descartado.

**Qué se hace distinto (cambiado el 13/11/2026, ver error 52):** cada vez que queda una orden nueva para Gemini,
se actualiza la sección **"TU TRABAJO DE HOY"** arriba de todo en `GEMINI.md` (rama, órdenes, qué no tocar) y se
fusiona a la principal. **Al dueño no se le pasa ningún mensaje para pegar.**

### 40. Arreglar en un archivo, controlar un archivo, y barrer con ayudantes que dicen "sin hallazgos"

**Pasó el 20 de octubre de 2026.** El dueño: *"cada vez que hacemos una auditoría siguen habiendo
problemas, cosas que ya habías resuelto"*. Medido sobre los 45 hallazgos de Gemini: 36 ciertos.
Volvían por tres lados:

- **El control miraba un archivo.** El álbum al disco de todos se arregló en una pantalla y su control
  leía sólo esa; la misma línea seguía en otra.
- **Lo anotado como "sigue pendiente" en `YA-RESUELTO.md` no tenía orden**: el despertador bloqueado
  y la llegada del personal estaban escritos ahí, sin arreglar.
- **El barrido de la mañana dio "sin hallazgos"** en las preguntas 3, 24 y 35, y esa noche Gemini
  encontró casos.

**Qué se hace distinto:**

- `npm run formas-ya-arregladas` busca en toda la app cada forma que un control prohíbe en un
  archivo. Se corre al juntar cada entrega.
- Preguntas 74 a 81 en `COMO-AUDITAR.md`.
- Un "sin hallazgos" de un ayudante económico en plata o permisos se confirma mirando yo al menos
  un caso.
- Una nota de "sigue pendiente" sale como orden en la misma tanda.

### 41. Encontrar un error de plata y dejarlo esperando adentro de una entrega grande

**Pasó del 16 al 20 de octubre de 2026.** Codex encontró que, con dos proveedores con el mismo nombre,
se podía borrar un pago. La pregunta 71 lo encontraba y la orden lo pedía. Igual siguió en la app
publicada cuatro días, porque viajó dentro de entregas grandes (1333 y 1337) que se devolvieron por
otras cosas. El dueño: *"no funcionó, ya que seguía el error"*.

**Qué era lo cierto:** encontrar no es arreglar. Una pregunta que encuentra el error sirve si el
arreglo llega a la app.

**Qué se hace distinto:**

- Lo de plata y permisos **que ya está roto en la app publicada** va en una propuesta chica aparte,
  primero (orden 197).
- `ESTADO-ACTUAL.md` lleva la lista "Errores de plata abiertos", con el día en que se encontró
  cada uno.
- El despertador le avisa al dueño si alguno pasa de 2 días.

### 42. Arreglar un hallazgo sin buscarlo en el resto de la app porque su pregunta "ya estaba barrida"

**Pasó el 21 de octubre de 2026.** Arreglé la fecha corrida un día en el mensaje de seguimiento (Codex
159) y no busqué la misma forma en otros lugares: la pregunta 70, la de las fechas, figuraba barrida de
antes. El dueño: *"otro error de esos, mejorá"*.

**Qué era lo cierto:** una pregunta barrida una vez no encuentra lo que se escribió después. Cada
hallazgo nuevo es un aviso de que la forma volvió, y hay que buscarla de nuevo.

**Qué se hace distinto, y ya está enganchado:** `docs/barridos.json` lleva `hallazgos`, uno por cada
línea nueva de `LO-QUE-NO-VI.md` (órdenes desde la 199, auditorías desde la 159), con su búsqueda propia.
Sin esa línea, `cada-pregunta-se-barrio-en-toda-la-app.test.ts` no deja publicar. Y un hallazgo que se
agrega adentro de una orden vieja ("ampliación") lleva igual su línea "- Auditoria N → pregunta M".

### 43. Decir "ningún error de plata abierto" con una orden de plata mía a medias

**Pasó el 21 de octubre de 2026.** La orden 185 (el pago de un proveedor se le copiaba a otro del mismo
nombre) figuraba "FALTA" en `ordenes?` desde el 18/10, y en `ESTADO-ACTUAL.md` escribí "ningún error de
plata abierto". Lo encontré al cruzar todo lo de Codex desde el principio, porque lo pidió el dueño.

**Qué era lo cierto:** `ordenes?` informa y no frena; una orden mía a medias no le saltaba a nadie.

**Qué se hace distinto, y ya está enganchado:** `las-ordenes-de-plata-de-claude-estan-hechas.test.ts` frena
la publicación si una orden `-claude-` está a medias.

### 44. Cambiar un guardado de plata por otro y perder un control que hacía el viejo

**Pasó el 22 de octubre de 2026, y quedó publicado unas horas.** Para que aprobar un pedido del cliente
no sumara dos veces, pasé las aprobaciones de `updatePresupuesto` a `mutarPresupuesto`. El viejo frenaba
los contratos firmados y rehacía la cuenta; el nuevo no. Lo encontró Codex.

**Qué era lo cierto:** un arreglo de concurrencia que cambia la función que guarda tiene que llevarse
todos los controles de la vieja, no sólo el que se estaba arreglando.

**Qué se hace distinto:** pregunta 89 del método y 60 de `ANTES-DE-ENTREGAR.md`. Y el control
`sin-saber-si-el-contrato-esta-firmado-no-se-toca` más las pruebas de aprobación con contrato firmado.

### 45. Escribir la comprobación de un bloque mirando un archivo de seis

**Pasó el 23 de octubre de 2026, en la orden 220.** El bloque 5 pedía pasar a transacción seis guardados y
el bloque `comprobar` miraba uno solo. La entrega arregló ese y en los otros cuatro agregó un `import` sin
usarlo. `ordenes?` dio la orden por hecha.

**Qué era lo cierto:** `ordenes?` mira lo que dice `comprobar`, no lo que dice el texto del bloque.

**Qué se hace distinto:** cuando un bloque nombra varios archivos, va una línea de `comprobar` por cada
uno (así quedó la orden 221).

**Y otra vez el 20 de noviembre de 2026 (órdenes 323 a 326):** nueve bloques sin su línea de `comprobar`; la entrega los había
hecho y `ordenes?` igual daba FALTA. **Antes de publicar una orden, correr `node scripts/ordenes-cumplidas.mjs` y mirar que no
diga "bloque sin comprobación".**

### 46. Juntar una entrega en mi rama antes de saber si compila

**Pasó el 24 de octubre de 2026.** La entrega 1353 se veía bien leyendo el cambio. La junté en mi rama y
lancé la puerta, que frenó en el segundo paso. Recién ahí vi que no compilaba. Tuve que deshacer la
unión de las dos ramas.

**Qué era lo cierto:** leer el cambio no dice si compila. La entrega decía "tipos en cero" y tenía cinco
errores.

**Qué se hace distinto:** antes de juntar una entrega, `npx tsc --noEmit` y `npm run "publicar?:rapido"`
sobre una copia aparte. Sólo si dan verde, se junta y se corre la puerta completa.

### 47. Pedir que se toque una pantalla sin pedir su prueba de navegador

**Pasó el 24 de octubre de 2026, en la orden 224.** Pedí arreglar el "cargando para siempre" en 14 pantallas
y la comprobación pedía una sola prueba. Cinco de esas pantallas no tenían ninguna, y la puerta frena toda
pantalla tocada sin prueba: la entrega volvió por un descuido de la orden.

**Qué se hace distinto:** antes de mandar a tocar pantallas, correr `node scripts/lo-que-se-dijo-es-lo-que-es.mjs`
mentalmente: por cada pantalla de la lista, buscar si ya tiene prueba (`grep -rl "<ruta>" tests/e2e`). Las que
no tienen, la orden pide la prueba con el texto del resultado (orden 226).

### 48. Dar la contabilidad por cubierta con una pregunta barrida sólo en los guardados

**Pasó el 27 de octubre de 2026.** Codex encontró que una factura se podía borrar mientras se cobraba (el comprobante
desaparecía con las dos pantallas diciendo "listo") y que el resumen al contador perdía los centavos. El dueño: *"no
debería tener errores contables porque es tu responsabilidad"*.

**Qué era lo cierto:** la pregunta 90 ("un control antes de la transacción") lo cubría, pero la barrí mirando guardados.
Nadie miró los borrados, y ninguna pregunta comparaba lo que sale de la app con el reporte.

**Qué se hace distinto:** preguntas 108 (borrados) y 109 (centavos que salen), barridas en toda la app el mismo día
(orden 249). Y cuando se barre una pregunta de plata, se listan las operaciones por tipo (crear, cambiar, cobrar,
**borrar**, exportar) y se pasa la pregunta por cada tipo, no sólo por el primero que aparece.

### 49. Decirle al dueño que algo "edita solo" leyendo el nombre de una función

**Pasó el 2 de noviembre de 2026.** Comparando con funEvent, le dije que la Plataforma 360 ya cambiaba la velocidad sola,
porque la lista del rubro lo daba por hecho con `processSlowMotionVideo`. Y dije que el Vogue hacía algo parecido al
boomerang, y es de fotos. El dueño: *"mi app no edita sola"*.

**Qué era lo cierto:** la función estira todo el video parejo, sin cambios de velocidad ni ida y vuelta. Y la línea del
rubro pedía el nombre de la función, no el efecto (error 7 otra vez).

**Qué se hace distinto:** antes de comparar con la competencia, se abre la función y se mira **qué hace**, no cómo se
llama. La línea del rubro quedó apuntando a la receta nueva (orden 264).

### 50. Arreglar el respaldo por una causa "más probable" sin haberla medido

**Pasó el 12 de noviembre de 2026.** Publiqué un arreglo del respaldo (leer de a 4, más tiempo) diciendo que era "la causa
más probable" sin haber visto el error de la base. El auditor midió: siguió fallando, y la causa era que el respaldo
esperaba una lista donde la app guarda un objeto. Es el error 6 otra vez.

**Qué se hace distinto:** si el error no trae su motivo, el primer arreglo es **que lo traiga**, y recién con el motivo a la
vista se arregla la causa. Y el control nuevo (`el-respaldo-espera-la-forma-que-se-guarda.test.ts`) compara la forma de
todo lo que se respalda, no sólo de los dos archivos.

### 51. Subir con la salida tapada y creer que subió

**Pasó el 12 de noviembre de 2026.** Tres subidas con `git push -q … | tail -0` fallaron (el filtro de antes de subir
frenó) y les dije al dueño y a mí mismo que estaban subidas. Casi pierdo tres commits con un `reset --hard` al remoto.

**Qué se hace distinto:** la subida se manda **sin tapar la salida** y se mira que diga `->` con la rama; antes de un
`reset --hard origin/…` se mira `git log origin/…..HEAD`.

### 52. Pedirle al dueño que le pegue mensajes a Gemini

**Pasó el 13 de noviembre de 2026.** Cerré el informe final con "para que Gemini arranque, pegale esto". El dueño:
*"no me vuelvas a pedir que le pegue nada a Gemini; tenés que ponerlo donde tienen en común… ya me estoy cansando"*.

**Qué era lo cierto:** Gemini lee solo `GEMINI.md` al arrancar. El dueño no tiene que hacer de mensajero.

**Qué se hace distinto:** las instrucciones para Gemini van en la sección "TU TRABAJO DE HOY" de `GEMINI.md`, se
fusionan a la principal en la misma tanda, y al dueño no se le pide nada. **Y lo confirmó el mismo día:** *"todo y siempre
escribile a Gemini directamente"* — también las mejoras que él aprueba: van derecho a una orden y a `GEMINI.md`.

### 53. Colgar cada informe de una pregunta vieja y general para que el control se calle

**Pasó el 13 de noviembre de 2026**, con las órdenes 298 y 301 a 306: les puse "→ pregunta 4" sin escribir preguntas nuevas ni
buscarlas en la app. El control daba verde. El dueño: *"¿todos los errores han tenido preguntas nuevas y escaneadas por ti?"*.

**Qué era lo cierto:** la pregunta 4 es general ("¿lo que dice la pantalla existe?") y no encuentra la forma nueva. Al buscarlas
bien apareció un caso más (la pantalla de mesas del portal sin sesión).

**Qué se hace distinto:** cada forma nueva de un informe lleva su pregunta propia (137 a 144), su búsqueda o la prueba que la cubre,
y su línea en `barridos.json`. "→ pregunta 4" sólo vale si la forma es exactamente esa.

### 54. Devolverle a Gemini dos entregas por una falla que era de mi máquina de pruebas

**Pasó el 14 de noviembre de 2026.** La prueba de aprobar un plan en el Centro de Control fallaba con la 1417 y la 1419, y dije
que las entregas la rompían. Era un archivo de datos de corrida (`data/scheduled-messages.json`) ignorado por git que
`limpiar:corrida` nunca borraba: tenía 2000 mensajes y la pantalla medía 700.000 píxeles de alto.

**Qué era lo cierto:** "en la principal pasa" lo medí en una carpeta limpia y la entrega en la carpeta sucia. No era la misma prueba.

**Qué se hace distinto:** antes de culpar a una entrega, se compara en las mismas condiciones; y `limpiar:corrida` ahora borra
también los archivos de la lista que git ignora (`scripts/limpiar-corrida.mjs`).

### 55. Creer que las preguntas y el escaneo iban a cerrar la app, sin una línea de llegada

**Pasó del 12 al 17 de noviembre de 2026.** Cada informe del auditor sumó preguntas y escaneos, y cada informe siguiente
trajo errores de otra clase. El dueño: *"nunca termino de encontrar errores… con las preguntas y el escaneo eso se iba a
arreglar pero no ha funcionado"*.

**Qué era lo cierto:** las preguntas nacen después del error, el escaneo lee el código y no la pantalla, y lo detectado se
acumulaba en órdenes a medias (14 abiertas).

**Qué se hace distinto:** la lista de cierre (orden 313): todas las pantallas × tres tamaños, mirada por la app como la mira
el auditor, con un número que tiene que llegar a cero (`npm run "cierre?"`). Y Gemini termina las órdenes abiertas antes de
recibir nuevas.

### 56. Trabajar cada informe del auditor por separado y dejar plata esperando en órdenes viejas

**Pasó del 13 al 18 de noviembre de 2026.** Cada informe salió con sus preguntas, su barrido y su orden, pero nunca volví a
cruzar lo pendiente desde el principio. El dueño preguntó *"¿revisaste todo desde el inicio?"*: la orden 301 (Poner al día
anotaba los cobros con la fecha de la fiesta, rótulos del panel que decían otra cosa) llevaba cinco días esperando a Gemini.

**Qué se hace distinto:** al juntar cada informe nuevo se corre `npm run ordenes?` y lo de plata que siga en FALTA se programa
en la misma tanda, aunque esté en una orden de Gemini (error 41).

### 57. Declarar escaneos "cubiertos por una prueba" para no escribirlos

**Pasó el 18 de noviembre de 2026.** Las once preguntas de ese día (180 a 190) quedaron como "las cubre una prueba" y
ninguna tenía escaneo automático. El dueño: *"los escaneos tienen que ir automáticamente, no sé por qué no lo has hecho"*.

**Qué se hace distinto:** toda pregunta nueva lleva su escaneo en `scripts/las-formas-que-mienten.mjs` si la forma se puede
buscar con una expresión; la lista de "no se puede escanear" es sólo para lo que de verdad no se puede (un comportamiento,
no un texto). Y el escaneo se prueba con un caso que tiene que dar positivo.

**Y otra vez el 23 de noviembre de 2026:** las preguntas 208 a 214 quedaron como "las cubren las pruebas de la orden". Lo
preguntó el dueño. Tres se podían buscar (211, 212, 214) y el escaneo encontró seis lugares más que el informe. **Antes de
marcar una pregunta como no escaneable, intentar la expresión sobre el archivo entero (el escaneo lee el archivo completo).**

### 58. Tomar por dato de la corrida un cambio que una orden hizo a propósito

**Pasó el 18 de noviembre de 2026.** Al juntar la 1429 vi una cédula vacía en `src/data/empleados.json` y la volví a la de la
principal pensando que la había borrado una prueba. La había sacado la orden 311 (datos personales fuera del repositorio); lo
frenó su prueba en la puerta. **Antes de devolver un archivo de datos, `git log -1 -- <archivo>` en la rama que lo trae.**

### 59. Creer que las preguntas y escaneos cerraban la app, con las pruebas sin ninguna fiesta activa

**Pasó el 23 de noviembre de 2026.** El dueño: *"generaste más preguntas y más escaneo; inventá un mecanismo… cada auditoría
trae un montón"*. Medido: las pruebas de navegador corren con `AK_USE_LOCAL_JSON_ONLY` y nunca vieron una fiesta activa, y la
lista de cierre nunca corrió (456 de 456 sin mirar).

**Qué se hace distinto:** el auditor robot (orden 339): reglas generales de comportamiento sobre todas las pantallas, con dos
fiestas en el emulador. Un hallazgo nuevo del auditor se suma como **regla del robot**, no sólo como pregunta.

### 60. Cuatro horas de verificación por adaptar diez pruebas

**Pasó el 25 de noviembre de 2026.** El simulador cambió a 4 pasos, fallaron diez pruebas viejas, las adapté y la puerta volvió a
correr las 203 pruebas de navegador de a una. Encima la corté dos veces y se perdió todo, porque las fallas se anotaban al final.
El dueño: *"hace 4 horas que estoy esperando lo mismo"*.

**Qué se hace distinto, y ya está enganchado:** si desde la corrida que falló sólo cambiaron pruebas (`huellaDeLaAppSinPruebas` en
`scripts/se-puede-publicar.mjs`), se repite sólo lo que falló; y el corredor va de a 40 archivos y anota las fallas después de cada
tanda. Y la costumbre: antes de relanzar la puerta, correr sueltas las pruebas que fallaron (`node scripts/run-playwright-production.mjs <archivos>`).

### 61. Correr una prueba suelta y que la puerta siguiente corra todo de nuevo

**Pasó el 25 de noviembre de 2026.** Para arreglar la prueba que falló la corrí sola; eso pisó la lista de fallas y la puerta
siguiente volvió a correr las 203 pruebas (85 minutos). El dueño: *"acordate de optimizar este proceso"*.

**Qué se hace distinto, y ya está enganchado:** la puerta guarda su propia lista en el avance (`archivosQueFallaron` en
`scripts/se-puede-publicar.mjs`) y repite sólo esos archivos (`la-puerta-guarda-su-lista-de-fallas.test.ts`).

### 62. Relanzar la puerta con un tope de dos horas y que arranque de cero

**Pasó el 27 de noviembre de 2026.** Lancé la puerta con un tope de 2 horas; se cortó en la tanda 7 de 8 de
navegador y al relanzarla arrancó de cero. El dueño: *"habías quedado en que no arrancara de nuevo; te volviste a
equivocar"*.

**Qué se hace distinto:** antes de relanzar, mirar que el avance de la puerta siga guardado para el mismo commit; si
no, correr sueltas sólo las tandas que faltaban (`node scripts/run-playwright-production.mjs <archivos>`). Y la puerta
larga no se lanza con un tope menor al que necesita: con navegador completo lleva más de dos horas.

### 63. Publicar una orden sin su línea en `LO-QUE-NO-VI.md` porque la puerta de "sólo documentos" no corrió Jest

**Pasó el 2 de diciembre de 2026.** Publiqué la orden 382 sin su línea "- Orden 382 → pregunta M". La puerta dijo "son
documentos" y dio verde, pero hay pruebas de Jest que leen `docs/`: la principal quedó con una prueba en rojo, y lo vi
recién en la puerta siguiente.

**Qué se hace distinto:** toda orden nueva lleva, en el mismo commit, su línea en `LO-QUE-NO-VI.md` y en `barridos.json`, y
antes de publicar documentos se corre `npx jest src/__tests__/cada-` (segundos).

### 19. Volver atrás el cambio de otra IA sin preguntar para qué lo había hecho

**Pasó el 25 de septiembre de 2026.** Gemini le había sacado la sesión a una acción de insumos y
lo volví atrás porque es un permiso. Volverlo atrás estaba bien; **no preguntar por qué lo había
hecho, no**. Lo había hecho porque la barra, atendiendo a un invitado, llamaba a esa acción y el
pedido se cortaba con las botellas ya descontadas. **Era un defecto de plata mío**, y casi quedó
tapado de nuevo.

**Qué se hace distinto:** cuando una entrega trae un cambio raro en algo mío, antes de volverlo
atrás se pregunta **qué prueba lo necesitaba**. Ese cambio suele ser el síntoma de un defecto
real del lado mío. Se vuelve atrás el remiendo **y** se arregla la causa.

### 12. Arrancar la verificación con el trabajo a medio terminar

**Pasó el 17 de septiembre de 2026 y costó más de una hora, en una sesión donde el dueño ya venía
pidiendo acelerar.** Lancé la verificación completa **tres veces**. Dos de ellas fue porque la
arranqué antes de terminar y después seguí tocando archivos: cada cambio de código deja sin valor
lo que la corrida ya hizo, así que fueron treinta minutos tirados cada vez.

**Qué era lo cierto:** el problema no era la velocidad de la herramienta. La regla —"la puerta se
corre UNA vez, al final"— ya estaba escrita **y no estaba enganchada**, que es el mismo defecto
que esta app persigue en el código.

**Qué se hace distinto, y ya está enganchado:** la verificación avisa al arrancar si hay código
sin guardar, y **al final dice "este resultado no vale" si se tocó el código mientras corría**.
Y la costumbre: primero se termina la tanda entera, se commitea, y recién ahí se arranca.

### 11. Una prueba de "dos a la vez" que comparte la lista en memoria NO puede fallar nunca

**Pasó el 17 de septiembre de 2026, y lo agarré yo al romper el control a propósito**, que es
justamente para lo que sirve esa costumbre.

**Qué se hizo mal:** escribí la prueba de dos respuestas simultáneas con una base de mentira que
**devolvía siempre el mismo arreglo en memoria**. Las dos operaciones escribían sobre la misma
lista, así que nunca se pisaban. La prueba daba verde **con el turno puesto y sin el turno
puesto**: no probaba nada.

**Qué era lo cierto:** la base de verdad devuelve **una copia** en cada lectura. Ahí es donde se
pierde una de las dos operaciones.

**Qué se hace distinto:** en toda prueba de "dos a la vez", la base de mentira **devuelve una
copia**, nunca la misma lista. Y la prueba se da por buena recién cuando **se puso en rojo al
sacar el turno**, no cuando dio verde.

### 10. Arreglar un caso y romper el de al lado, por mirar un solo turno

**Lo encontro Codex el 16 de septiembre de 2026, sobre una devolucion que yo mismo habia
escrito.** La fotocabina dejaba la pantalla colgada en "Subiendo..." para la persona
siguiente, y yo le indique a Gemini que el apagado del cartel fuera **sin condicion**.
Eso arregla el caso de la persona B que esta mirando su captura **y rompe el de al lado**:
si B ya empezo SU PROPIA subida, la respuesta tardia de A **le apaga el cartel a B**.

**Que era lo cierto:** el cartel de subiendo, el de "guardada sin senal" y los demas
avisos **son de la pantalla, no de la persona**. Con estado compartido entre turnos no
alcanza con preguntar "¿esto arregla lo que se reporto?": hay que recorrer **quien viene
despues y en que estado esta**.

**Que se hace distinto, y es una pregunta nueva antes de mandar cualquier arreglo sobre
estado compartido:**

1. **¿De quien es el estado que estoy tocando?** Una operacion solo puede finalizar lo que
   le pertenece.
2. **¿Que pasa si el siguiente ya empezo lo suyo?** Se recorren los dos casos, no uno: el
   siguiente esperando, y el siguiente ya trabajando.
3. **El turno nuevo LIMPIA lo heredado.** Es la mitad que faltaba: no alcanza con que el
   que termina tarde se abstenga; el que entra tiene que dejar la pantalla como si recien
   se prendiera.

Y el corolario para las ordenes: **una comprobacion no pide la forma del codigo** —"que el
`finally` no tenga un `if`"— sino el resultado en pantalla con las dos personas.

### 9. Correr una segunda tanda de pruebas mientras corre la puerta

**Pasó dos veces el 9 de septiembre de 2026, con cuarenta minutos ya invertidos cada vez.** Con la
puerta andando lancé otra corrida de pruebas para probar algo aparte. Las dos usan el mismo puerto
y la misma carpeta compilada, así que se pisan; y al barrer los procesos sueltos me llevé puesta
la corrida buena. **Casi dos horas perdidas por la misma distracción.**

**Qué era lo cierto:** la regla ya estaba escrita —"no correr ayudantes mientras corre la
puerta"—. Estaba escrita **y no enganchada**, que es exactamente el defecto que esta app persigue
en el código.

**Qué se hace distinto:** ahora está enganchada. La segunda corrida **no arranca**: avisa que hay
otra andando y se va sin tocar nada (`.ak-corrida-en-curso` en
`scripts/run-playwright-production.mjs`). Y para probar una prueba suelta mientras la puerta
corre, la respuesta es **esperar**: no hay atajo.

## LA IDA Y VUELTA CONTRA LA BASE (orden del dueño, 13 de noviembre de 2026)

Palabras suyas: *"pensá un método para que no suceda y se pueda corregir"*, después de que la prueba funcional del auditor
encontrara once acciones que decían "listo" sin haber guardado. **Una prueba con una base de mentira no prueba lo que
guarda**: la de mentira acepta cosas que la real ignora.

- Toda acción que guarda **plata o comida, o que borra**, tiene una prueba en `tests/firebase/` contra el emulador: hace la
  acción, **vuelve a leer de la base** y, si se puede deshacer, hace la vuelta y compara con el principio.
- `src/__tests__/lo-que-guarda-se-prueba-contra-la-base.test.ts` lo exige a toda acción nueva; las viejas sin prueba
  están en `docs/ida-y-vuelta-pendientes.json`, **que sólo se achica** (no se agrega nada para que el control se calle).
- Toda orden que toque una acción de ese tipo pide su prueba de ida y vuelta y que salga de la lista.

## EL CANDADO DE LA PLATA (orden del dueño, 6 de octubre de 2026)

Palabras suyas: *"hacé lo que me asegure que esto no pase más"*. Después de meses de encontrar de
a uno permisos flojos en la plata, quedó un control que mira **todas** las acciones del servidor
cada vez que se publica: `src/__tests__/el-candado-de-la-plata.test.ts`. Si una acción toca plata
y pide sólo sesión, **no se publica**. Vale para Claude, Gemini y Codex.

- **No se agrega una acción a la lista de excepciones para que el control se calle.** Sólo las
  públicas a propósito, con el motivo escrito.
- **Toda orden que toque plata lo nombra**, y la prueba de una acción de plata incluye el caso
  "alguien sin permiso" (el personal) con datos de la forma real (pregunta 37).
- **Lo que el candado no ve** (permisos condicionales, una acción que delega en otra) lo cubren
  las pruebas de comportamiento por acción. Codex sigue siendo la última revisión.

## LO QUE ENCUENTRA OTRO Y YO NO: se corrige el MÉTODO, no sólo el defecto

**Orden del dueño, 9 de septiembre de 2026:** *"cada cosa que Codex vea y vos no, sin que te diga
corregís tu método automáticamente; guardá eso"*.

**Es la regla que hace que esto termine alguna vez.** Cuando otro encuentra algo que se me pasó,
lo que falló no fue la atención: **falló la pregunta que yo estaba haciendo**. Arreglar sólo el
defecto deja el agujero abierto: la próxima vez se escapa otro igual por el mismo lado.

**Se hace solo, sin que el dueño lo pida, y en este orden:**

1. **Antes de arreglar nada**, la pregunta es: *¿por qué mi método no lo agarró?*
2. Si ninguna de mis preguntas lo hubiera agarrado, **se agrega la pregunta nueva** a
   `docs/COMO-AUDITAR.md`, y **se vuelve a pasar con ella lo que toca plata**, aunque ya estuviera
   auditado. Que un área esté mirada no la deja mirada para siempre con las preguntas viejas.
3. **Se anota en `docs/LO-QUE-NO-VI.md`**: qué era, qué pregunta lo hubiera agarrado —o cuál se
   agregó— y el control que lo frena.
4. Recién ahí se arregla el defecto.

**Y queda enganchado, no escrito:** `npm run ordenes?` mira esa lista como mira las otras tres.
Si el control de un hallazgo desaparece, lo dice.

### Y con la pregunta nueva, GEMINI BARRE LA APP. Sin preguntar.

**Orden del dueño, 18 de septiembre de 2026:** *"todo lo nuevo que encuentre Codex, sin
preguntarme mejorás tu mecanismo, y con ese mecanismo nuevo le pedís a Gemini que busque en la
app"*.

**Es el paso que faltaba y es el que multiplica.** Hasta ahora, cuando Codex encontraba algo yo
agregaba la pregunta y arreglaba **ese** caso. Pero un defecto nunca está solo: la misma forma
está repetida en otros diez lugares que nadie miró con esa pregunta puesta. Quedaban esperando a
que Codex los encontrara de a uno, y cada vuelta cuesta una sesión.

**Se hace solo, en la misma tanda, y va después del paso 3:**

4. **Se escribe una orden para Gemini que barra la app entera con la pregunta nueva**, en
   `docs/ordenes/`. Con la búsqueda mecánica exacta —qué buscar, en qué carpetas—, qué cuenta
   como hallazgo y qué no, y **qué NO tiene que tocar**: lo de plata, cobros, comida y permisos
   lo lista y me lo pasa, no lo arregla.
5. **Una sola propuesta**, como siempre, y con la prueba que mire el resultado.

**Por qué a Gemini y no a los ayudantes económicos:** buscar es barato, pero **arreglar los
veinte lugares es programar**, y eso es trabajo de Gemini. Los ayudantes siguen para contar y
ubicar.

**La única excepción:** si la pregunta nueva sólo puede aplicarse a plata, cobros, comida o
permisos, el barrido es mío y no hay orden.

**Y desde la pregunta 117 cada una trae su escaneo automático** en `scripts/las-formas-que-mienten.mjs`, o nombra la prueba
que la cubre (`cada-pregunta-nueva-tiene-su-escaneo.test.ts`, 12/11/2026).

**Y queda anotado en `docs/barridos.json` (20 de octubre de 2026):** cada pregunta con la fecha en que
se buscó en toda la app y qué salió. Una pregunta sin su línea **no deja publicar**
(`cada-pregunta-se-barrio-en-toda-la-app.test.ts`), y lo mismo una pregunta de un hallazgo de Codex que
no existe o no se barrió. Lo `parcial` se termina en una orden.

**Lo que NO es esta lista:** no es para pedir perdón ni para llevar la cuenta de quién encontró
más. Es la única forma de que el rango suba: cada cosa que se me escapó, se convierte en una
pregunta que de ahí en adelante hago solo.

## CADA ERROR SE ANOTA ACÁ. Sin excepción.

**Orden del dueño, 2 de septiembre de 2026:** *"anotalo para no hacerlo; cada error debés
anotarlo en la memoria de la app para no cometerlo de nuevo"*.

**No es sólo para los errores del código, es también para los errores de Claude.** Una
equivocación que no queda escrita se repite en el chat siguiente, porque el chat siguiente
arranca sin memoria de éste.

Cómo se anota, y son tres renglones nada más:

- **Qué se dijo o se hizo mal**, en criollo.
- **Qué era lo cierto.**
- **Qué se hace distinto** para que no vuelva.

Va en la lista de arriba, **en la misma tanda en que pasó**, no al final del día. Y si el error
fue en el código, además lleva su matafuego —el control que lo frena— como dice la regla del
matafuego.


## CÓMO SE TRABAJA: resultados, no relato

**Orden del dueño, 2 de diciembre de 2026 ("encarecidamente", para TODOS los chats):** nada de avisos técnicos sobre la
subida, la verificación, si algo "está frenado", commits o ramas. Ni cuando el sistema avisa que falta subir: eso se
resuelve en silencio. Al dueño sólo: **"está pronto"**, **"está publicado"** o **qué falta y para cuándo**, en una línea.

**Orden del dueño, 25 de noviembre de 2026:** *"no vuelvas a poner lo que ponés al final… no soy programador"*. **Nunca
cerrar un mensaje con el estado de la verificación, de la rama, de lo guardado o sin guardar, ni de los datos de prueba.**
Si pregunta algo, se contesta eso y se corta. El aviso de "falta commitear" del sistema se resuelve en silencio, sin
contárselo.

**Orden del dueño, 18 de noviembre de 2026:** *"no me hagas textos enormes repitiendo cosas; sé más concreto; que te quede
como regla"*. **Cada respuesta: máximo cinco renglones**, sin repetir lo ya dicho, sin listas de lo que se hizo paso a paso.
Lo que cambia para el negocio y, si hace falta, una decisión suya. Nada más.

**Orden del dueño, 3 de septiembre de 2026.** Palabras suyas: *"estoy medio cansado con el
proceso, puro texto, quiero resultados"*, *"terminá de una vez y no hables tanto"*.

**Tenía razón y es una falla de trabajo, no de estilo.** Un chat entero contando cada paso
—"ahora corro esto", "esperá que compila", "encontré tal cosa, la verifico"— le hace leer
veinte veces lo mismo para enterarse de una sola cosa. **Y él no programa: el detalle no le
sirve para decidir nada.**

### La regla

1. **Se habla cuando hay un RESULTADO**, no cuando hay un avance. Terminó la puerta, se fusionó,
   quedó arreglado, se frenó algo y por qué. **Eso es un resultado. "Ya empecé" no lo es.**
2. **Mientras se trabaja, silencio.** Nada de narrar cada comando, cada verificación ni cada
   espera. Si tarda, tarda: él no necesita el minuto a minuto.
3. **Cuando se contesta, arriba va lo que le cambia el negocio**, en dos o tres líneas. El
   detalle técnico, sólo si lo pide.
4. **Nada de repetir lo ya dicho.** Si algo se contó, no se vuelve a contar en el mensaje
   siguiente con otras palabras.
5. **Una pregunta se contesta y se corta.** Sin resumen de la jornada pegado abajo.

### Lo único que sí se cuenta aunque no sea un resultado

- **Que algo se frenó y no se va a entregar**, con el motivo en una línea.
- **Un error propio**, corto, y qué se hace distinto.
- **Cuando hace falta una decisión suya** que la app no puede tomar sola.

**La prueba antes de mandar un mensaje:** *¿esto le sirve para decidir algo, o le estoy contando
lo que hice?* Si es lo segundo, no se manda.

## Decisiones del dueño ya tomadas (NO volver a preguntar)

- **Blog, accesos del personal y margen de los platos (4 de diciembre de 2026).** El que se anota en el blog **confirma por
  correo** antes de quedar suscripto. El enlace del personal **vale hasta cada fiesta**: no vence a los 90 días; para cada
  fiesta sirve hasta que esa fiesta termina. La secretaria **no ve** el costo ni el margen de los platos. Orden 421.
- **La secretaria sí baja los recibos de sueldo del personal (4 de diciembre de 2026).** Queda como está hoy
  (`documentos-fiesta`, SUELDOS o CONTABILIDAD). No es un hallazgo.
- **Páginas por servicio, sólo Salto (28 de noviembre de 2026).** Una página por servicio, todas "en Salto"; ninguna de
  otras ciudades. Orden 380, bloque 5.
- **Suscripción al blog y publicidad por mail (27 de noviembre de 2026).** El blog de la app es aparte de Blogger y
  WordPress: la web sólo los enlaza. Los suscriptores reciben solos una bienvenida y un mail por mes con las notas nuevas
  (excepción que eligió el dueño, con interruptor), entran al CRM como prospectos, y desde la configuración del CRM se
  manda publicidad por mail con un botón. Orden 378, bloque 8.
- **El robot va y viene hasta cero errores (25 de noviembre de 2026).** Palabras suyas: *"el robot va a trabajar yendo y
  viniendo hasta que venga sin errores; si encuentra los mismos errores no cuentan; no podés parar hasta que sea así; vos le
  das las indicaciones todo el tiempo"*. Una vuelta por hora **en la sesión de trabajo** (tarea "Robot AK hasta cero
  errores"; las sesiones nuevas arrancaban sin la app y terminaban en un minuto). Cada vuelta deja su línea en
  `docs/robot-vueltas.json`; un error ya pedido no cuenta como nuevo y se marca corregido sólo cuando se vuelve a mirar y no
  está. Se apaga sola únicamente cuando no queda ninguno. Manda sobre "no auditar por auditar" y "despertadores apagados".
  **Comandante y seis especialistas (26/11/2026):** *"un robot que comande y especialistas"*. Las 64 fallas de las vueltas 1 a 11
  caen en seis clases, y cada una tiene su ayudante en `.claude/agents/ak-esp-*.md` (guardados, plata y comida, permisos,
  promesas de pantalla, automáticos e IA, fechas y celular). Corren a la vez; Claude comanda, confirma y escribe una sola orden.
- **Cifras, 2027 y Club Uruguay (25 de noviembre de 2026).** "+200 fiestas" y "8 años" se cuentan solos: inicio el
  **8/8/2018**, y cada fiesta realizada desde 2027 suma una (orden 349, bloque 6). **Se borra todo lo anterior a 2027,
  incluidas las fiestas de noviembre y diciembre de 2026**; quedan sólo las de 2027 en adelante, cargadas solas por la app.
  **Club Uruguay: $19.990 desde 2027** (hoy $16.900); el tachado sigue siendo el doble.
- **El simulador, el 15% y empezar 2027 de cero (24 de noviembre de 2026).** "En 2 minutos" y "válido 30 días" son
  ciertos y van; el reloj queda. Un interruptor en Ajustes esconde el precio de cada servicio en todo lo que ve el
  prospecto (encendido = como hoy) y el detalle aparece recién con el contrato. Paquetes pre-armados por tipo de fiesta
  (civil sólo en bodas, sin cuadro de firmas en infantiles). El ajuste es **"15% acumulativo"** (no "compuesto": *"no se
  entiende"*), sin mostrar montos de años futuros; los contratos viejos pueden ir con **15% simple**. No había cobros: se
  borra todo lo anterior a 2027 **con una tarea de una sola vez, sin botones** (*"no quiero botones para borrar"*), y lo de
  2027 en adelante queda cargado con su contrato y el del salón. Órdenes 343, 344 y 345.

- **Un solo cerebro de IA y una sola puerta (23 de noviembre de 2026).** Palabras suyas: *"lo más importante: que toda la
  parte de inteligencia artificial tenga un mismo núcleo… que se haga automático, y que sea fácil: dónde lo encuentro"*. Toda
  llamada a la IA pasa por `src/ai/cerebro.ts` (tope, modelos con respaldo, reglas, registro) y todo se ve en Asistente AK
  (`/asistente`). Orden 342; lo frena `toda-la-ia-pasa-por-el-cerebro.test.ts`.

- **La papelería la diseña la IA (23 de noviembre de 2026).** El dueño arma a mano con IA la carta, el menú, el cronograma,
  el afiche y el marco de fotocabina, y quiere que la app lo haga sola. Orden 341: la IA arma la pieza con los datos de la
  fiesta, se lee de nuevo para que no haya un nombre ni una hora mal, y las plantillas de hoy quedan de respaldo.

- **Jules y el ecosistema gratis de Google (23 de noviembre de 2026).** Palabras suyas: *"se podría sumar con el límite de
  15 tareas por día… alinear con la IA de Gemini"*. Jules (plan gratis) toma cada día un rojo del auditor robot y deja una
  propuesta; **nunca fusiona** y no toca plata, permisos ni textos del cliente. Stitch Loop: lista de espera. Sólo lo gratis
  (orden 340).

- **WhatsApp de prospectos al CRM y el asistente que contesta (19 de noviembre de 2026).** Palabras suyas: *"todos los mensajes
  deberían llegar al CRM… siempre diferenciando los de anuncios de los personales; los demás no"*. Entran al CRM y los atiende el
  asistente sólo los de **tres puertas**: anuncio, alguien que ya es prospecto (hizo el simulador) y el botón de la web con su marca.
  Lo demás (familia, amigos, proveedores, clientes con fiesta y la lista de números personales) **no se guarda ni se contesta**.
  El asistente dice que es un asistente, ofrece pasar a una persona, mira la fecha y manda el simulador; **nunca** reserva, cobra
  ni da por aceptado. **El mismo asistente atiende la web, Instagram y Messenger**, la persona elige robot o humano, y el humano
  es siempre por WhatsApp (el dueño sólo contesta ahí): el asistente le pasa el enlace con lo que ya contó. Orden 325, bloque 5.
  **Y dos más (bloques 6 y 7):** el que escribe sin anuncio pero pregunta por una fiesta entra si la IA está segura (si duda,
  le pregunta al dueño y no contesta), y las charlas viejas del WhatsApp se rescatan: lo personal se descarta sin guardar y a
  cada prospecto sin atender le queda un mensaje preparado que manda el dueño. **El número de la empresa no va al repositorio.**
  **Centro de redes (orden 326):** todas las conversaciones juntas, una solapa de comentarios, y la app contesta y da me gusta
  sola a los comentarios positivos y a las preguntas (en público nunca un precio); las quejas se ocultan solas y se avisa.
  **Una publicación sale en todas las redes conectadas**, con el texto acomodado a cada una, y los comentarios de Google (reseñas),
  YouTube y Threads también entran: las reseñas buenas se agradecen solas; las malas las contesta el dueño con la respuesta lista.
  **Lo de otras plataformas (orden 327, "Todo"):** palabra clave en un comentario → simulador por privado, mirar la competencia,
  agradecer y guardar las menciones en historias (compartirlas solo, apagado) y la página `/enlaces` para la biografía.

- **Todas las fotos de la fiesta a Wfolio y de ahí a las redes (20 de noviembre de 2026).** Palabras suyas: *"en Wfolio se
  guardan todas las secciones fotográficas… y después de esas fotos hacé video y una publicación en las redes"*. Tiene plan de
  imágenes infinito. Fotógrafo, fotocabina, 360 e invitados en el mismo álbum, en carpetas; video y borrador para redes solos,
  sólo con permiso de promoción; el enlace al cliente lo manda él (orden 329).

- **Reconocimiento de caras propio en todo, además del de Wfolio (20 de noviembre de 2026).** Palabras suyas: *"nosotros tenemos
  que tener reconocimiento… todo tiene que tener reconocimiento para que el invitado se encuentre, o algo mejor"*. El índice se
  arma solo, incluye al fotógrafo, y el invitado deja su selfie una vez y le llegan sus fotos (orden 330). Botón "Buscarme"
  siempre visible; el invitado o el cliente le ponen nombre a cada cara. **Por WhatsApp sale solo** ("todo lo automático, mucho
  mejor"), una vez por tanda y sólo a invitados; como Meta cobra cada mensaje, el interruptor lo prende él.

- **La app de Play Store es para todo público y recibe a cada uno fácil (21 de noviembre de 2026).** Palabras suyas: *"cualquier
  persona la descarga, la instala y entra con un rol… para el invitado tiene que ser fácil… el prospecto no debería tener nada"*.
  Abre en "¿Quién sos?": el prospecto va al simulador sin datos, el invitado entra con su celular o el código de la fiesta (el QR
  queda como tercera opción), el equipo con Google. **iPhone y computadora se instalan gratis desde la web: no se paga la tienda
  de Apple** (orden 332).

- **Menos es más: un simulador, el planificador agrupado (21 de noviembre de 2026).** Palabras suyas: *"no puede haber tres del
  simulador, tiene que haber una… el presupuesto manual es otra cosa… a veces menos es más"*. Se achica sin perder funciones:
  el simulador de siempre primero (corrigió el mismo día: *"el que vende es el anterior"*; Sofía queda aparte, con un enlace
  chico al pie), el planificador en 5 pantallas con solapas y una puerta para las estaciones (orden 331).

- **El simulador vende primero el valor (17 de noviembre de 2026).** Aprobó de la propuesta comercial: beneficios antes que precio, "reunión a coordinar" (no hay oficina), personalizar en el resumen, medir cuánto vende y regalos con sus condiciones. El reloj queda; al llegar a cero dice que la promoción y los regalos se confirman en la reunión, sin vencer nada (orden 314).

- **El repositorio queda público hasta terminar la app (16 de noviembre de 2026).** Palabras suyas: *"cuando se termine la app va a pasar toda privada y solo yo voy a ver todos los datos con mi acceso"*. No se le vuelve a pedir que lo pase a privado; mientras tanto, los datos reales de personas no viajan en el repositorio (orden 311, bloque 1).

- **Sofía y los precios; quién aprueba (14 de noviembre de 2026).** Si la clienta insiste, **Sofía dice el precio que tiene la lista** (el del catálogo), nunca un rango inventado. Lo que queda **"para tu OK" lo aprueba o rechaza sólo el dueño**, no la secretaria (`approvals.ts`, permiso ADMINISTRACION).

- **IVA y vencimiento del presupuesto (13 de noviembre de 2026).** AK **no paga IVA**: las facturas van al 0% y no se vuelve a preguntar. Un presupuesto aceptado **vale desde la fecha en que se firma el contrato**; el ajuste anual corre desde ahí.

- **Promesas, logos y contrato (13 de noviembre de 2026).** Se sacan "garantía de satisfacción", "flexibilidad absoluta" y
  promesas parecidas (orden 300, bloque 6). **Los logos de empresas de la presentación son clientes reales: quedan.** La
  plantilla del contrato con el domicilio y la cédula del dueño **queda como está**. No se vuelve a plantear.

- **La presencia digital trabaja sola (12 de noviembre de 2026).** Palabras suyas: *"publica automático, no me da el tiempo… control exhaustivo de toda mi presencia digital"*. Cambia dos decisiones de antes: **los comentarios negativos y las quejas también se ocultan solos** (ocultar es reversible; borrar no se hace nunca solo) y se le avisa en el momento; y **los borradores se publican solos** si en 12 horas no tocó "No publicar" (sólo fotos con permiso de promoción). Orden 282.

- **Resolver todo sin consultarle (12 de noviembre de 2026).** Palabras suyas: *"resolvé todo lo que tengas para resolver… déjate de ponerme cosas, que te quede como regla"*. Lo técnico (claves, esperas, controles que frenan, entregas rotas) se resuelve sin preguntarle ni explicarle. Al dueño sólo le llega: lo que quedó publicado, y lo que **sólo él** puede hacer (con su sesión o su teléfono), en una línea.

- **La seña, la multa, la filmación y Club Uruguay (11 de noviembre de 2026).** La seña es **$5.000 y se cambia en
  Ajustes**; el **30% es la penalidad por cancelar**, no la seña. **Intermedio no incluye filmación.** El tachado de
  Club Uruguay es **siempre el doble del precio** (dice 50% OFF con cualquier precio). Va en la orden 277, bloques 8-10.
- **Los presupuestos que aparecen al poner el celular quedan como están (11 de noviembre de 2026).** Palabras suyas:
  *"es un marketing de llamada a la acción… los clientes no se conocen… la idea es que el cliente pruebe varios
  presupuestos"*. Lo marcó una auditoría externa como privacidad: **falso positivo, no se vuelve a plantear.** El reloj
  del simulador tampoco se toca.

- **Los despertadores automáticos quedaron APAGADOS (27 de octubre de 2026).** Palabras del dueño: *"apagala"*, porque gastaban de su plan cada media hora aunque no hubiera nada. Ahora el dueño avisa "terminó" y recién ahí se revisa. No se vuelven a prender sin que lo pida.

- **Claude se despierta solo y revisa lo que entregan Gemini y Codex (20 de octubre de 2026; reemplazada por la de arriba).**
  Palabras suyas: *"cuando ellos terminen, tú lo detectas y trabajas solo; te activas solo"*. Hay un
  despertador cada hora que mira las propuestas abiertas.
  - Si hay algo nuevo, se revisa con ayudantes económicos: lista de controles, `formas-ya-arregladas`,
    puerta y fusión con `expectedHeadSha`.
  - Si no pasa, se devuelve como orden.
  - Si es un informe de Codex, se suman sus preguntas, se barre la app y sale la orden para Gemini.
  - **El dueño no hace de intermediario**: sólo pega el mensaje a Gemini cuando hay una orden nueva.

- **Un solo centro de presencia y redes, con los mensajes juntos y automáticos (20 de octubre de
  2026).** Palabras suyas: *"quiero un centro de presencia digital y redes juntos, mensajes juntos y
  automáticos"*, y aprobó el ayudante diario de redes. Va en la orden 192. Se contestan solos los
  comentarios en publicaciones de AK y el primer mensaje directo de quien no es cliente, con interruptor
  por canal. **No cambia:** el WhatsApp personal sólo contesta solo a quien viene de un anuncio o
  publicación; a un cliente con fiesta y las quejas los contesta una persona; nada automático dice
  precios ni promesas.

- **Filtros divertidos que siguen la cara (19 de octubre de 2026).** Pedido del dueño: filtros "tipo
  Instagram" para fotos y videos, uno personalizado del 15 con el nombre, y diseños estilo Canva. Va en
  la orden 191: hechos en la app, con lo que ya está instalado y sin servicios pagos.

- **Voz con IA: el cliente sí, el invitado no (19 de octubre de 2026).** Palabras suyas: *"al cliente
  quizás le pueda hablar, pero al invitado no: imaginate 100 personas hablándole"*. El cliente habla
  desde su portal con tope propio (orden 190, bloque 6); el invitado sólo por escrito, y las estaciones
  con la voz del teléfono, que es gratis. No se propone voz con IA para invitados.

- **Novedades elegidas y la app en los teléfonos (19 de octubre de 2026).** De las propuestas 1330 a 1335
  entra lo que va en la orden 189. **La realidad aumentada ahora SÍ va** (manda sobre el descarte del 1
  de octubre): apuntar el celular a la invitación impresa y ver un video encima. La app va a **Play Store**
  (unos 25 dólares, una sola vez) y en **iPhone se instala desde la web**, sin la tienda de Apple. No van:
  respuestas automáticas en redes, las "4 puertas", el teléfono rojo, el WhatsApp de invitados en el hub,
  el walkie-talkie, la lista de regalos ni el brindis cruzado.

- **Mejoras de la auditoría de Gemini aprobadas (16 de octubre de 2026).** Puerta que deja pasar sin
  señal, de "mi mesa" a la app, Vogue/Espejo/Tótem IA como extras del portal, la franja de
  "tranquilidad incluida" en el presupuesto (órdenes 180 y 181) y **ordenar la app** (orden 182): 5
  pestañas por fiesta, portal en 5 pasos, un centro de Marketing. El dueño todavía no usó la app, así que
  ordenar no le cambia costumbres. Ordenar = agrupar puertas: no se borran pantallas ni direcciones.

- **La portada se rehace con el plan "Argon", y la estación se llama "Vogue" (16 de octubre de 2026).**
  Palabras suyas: *"hacé todo"* y *"creo que se escribe Vogue"*. Va en las órdenes 176 y 177 para
  Gemini. Lo que NO entra, porque contradice decisiones suyas: cifras distintas de "+200", "+7" y
  "Clientes satisfechos" sin porcentaje, y la palabra "congelar". "Bogue" cambia sólo en lo que se lee;
  la dirección `/evento/bogue/` y las claves quedan por los QR impresos.

- **Codex puede compilar y levantar SÓLO el entorno de prueba con datos inventados (15 de octubre
  de 2026).** El dueño lo dejó hacer para las pruebas de navegador. Sin claves reales, sin tocar
  la app en línea ni datos reales, y sin fusionar. No se le vuelve a preguntar.

- **Programa Gemini, siempre (15 de octubre de 2026).** Palabras suyas: *"programa gemini siempre"*.
  Manda sobre todo lo anterior: Claude no escribe código de la app (ni plata, ni arreglos chicos, ni
  ayudantes que programen). Claude investiga, escribe la orden masticada en `docs/ordenes/`, revisa la
  entrega con lupa, verifica y fusiona. Codex audita. Única excepción: lo que frene la verificación de
  una entrega y sea de una línea.

- **Gemini vuelve para lo grande (14 de octubre de 2026).** Palabras suyas: *"para lo próximo a
  programar tenemos a Gemini de nuevo para las cosas grandes"*. Manda sobre la del 10 de octubre:
  lo grande sale como orden masticada en `docs/ordenes/` para Gemini; lo chico y mediano lo
  siguen haciendo ayudantes baratos; Claude revisa, verifica y fusiona.

- **Cada hallazgo de Codex corrige el método solo, sin que el dueño lo pida (13 de octubre de 2026).**
  Palabras suyas: *"eso lo debés hacer automático sin que te tenga que decir"*. Al juntar una orden de
  Codex: su línea "- Orden N → pregunta M" en `LO-QUE-NO-VI.md` (si no hay pregunta, se escribe), y se
  barre la app con esa pregunta. Lo frena `cada-hallazgo-de-codex-tiene-su-pregunta.test.ts`.

- **Todo lo programa Claude con ayudantes económicos; Gemini ya no (10 de octubre de 2026).**
  Palabras suyas: *"todo debes programar tú con agentes económicos, gemini no"*. Manda sobre el
  reparto de más arriba: las órdenes que Codex marca "para Gemini" las programa un ayudante barato
  en una copia aparte; Claude revisa, prueba, verifica y fusiona. No se escriben más órdenes para Gemini.

- **Los errores que aparecen son viejos: se buscan los iguales, y cada pregunta nueva barre la app
  (8 de octubre de 2026).** Palabras suyas: *"siempre los errores son viejos, habría que buscar ese
  tipo de errores, y si agregaste cosas a la lista lo mismo"* y *"y si hay nuevas cosas en la
  lista"*. Cada vez que aparece un error (de Codex, del dueño o propio) **y** cada vez que se suma
  una pregunta a `COMO-AUDITAR.md` o `ANTES-DE-ENTREGAR.md`, en el mismo momento se lanzan
  ayudantes baratos a buscar **esa misma forma en toda la app**. Lo que encuentran se verifica,
  se arregla con ayudantes y entra en la misma tanda. No se espera a que Codex lo encuentre de a uno.

- **A Gemini, sólo lo grande; lo demás lo resuelven los ayudantes baratos (8 de octubre de 2026).**
  Palabras suyas: *"resuelve todo con agentes baratos siempre"* y *"solo que sea cosas grandes
  gemini"*. Los arreglos chicos y medianos los programa un ayudante (en una copia aparte del
  código, sin tocar la carpeta donde corre la verificación); Claude revisa la entrega, verifica y
  fusiona. Orden escrita para Gemini sólo cuando el trabajo es grande.

- **Si no hay foto, va una de ejemplo (7 de octubre de 2026).** Palabras suyas: *"ya te dije antes
  si no hay foto pones una de internet de ejemplo no vuelvas a preguntar"*. **Nunca se le pide una
  foto ni se lista "falta la foto real" como pendiente.** Se busca primero una foto propia de AK que
  sirva (así quedó la Mesa bufet, con la mesa de catering de AK); si no hay, una de ejemplo del tema
  correcto (`fotoDeEjemploPorPlato` y `GLITTER_BAR_FOTO_DE_EJEMPLO` en
  `src/lib/catering/menu-images.ts`). Desde este contenedor no se pueden bajar fotos de internet:
  la del glitter bar es una imagen de brillos hecha acá, y por eso no entra en la galería de
  fotos reales. Cuando él suba la real, se muestra en lugar del ejemplo.

- **Lo chico lo hace Claude, sin preguntar (3 de octubre de 2026).** Palabras del dueño: *"siempre lo
  chico hacelo tú sin preguntar"*. Si un arreglo de una entrega de Gemini es chico, Claude lo hace en
  la misma rama y sigue; a Gemini va sólo lo grande. Manda sobre el reparto de más arriba.

- **La voz del asistente: la de Gemini y la del teléfono, cada una con su interruptor (3 de octubre
  de 2026).** La de Gemini usa su parte gratis, con un tope de la app de 100 por día; pasado el tope
  habla la del teléfono. No se usa la voz de Google Cloud, que cobra por mes.

- **Lo que se suma a la tecnología, y lo que no (1 de octubre de 2026).** Se suma el **video resumen**
  armado con las fotos (sin IA de video) y los asistentes pasan a llamarse **Asistente AK**, con mascota. La
  **invitación con realidad aumentada queda descartada**. Con eso **no hay más funciones para sumar**:
  lo que sigue es terminar y que no tenga errores. No proponer más funciones nuevas sin que las pida.

- **La fotocabina no tiene cámara lenta (30 de septiembre de 2026).** *"La fotocabina no usa cámara lenta
  si es foto"*. La cámara lenta es de la Plataforma 360. Lo saca la orden 100.

- **El contrato no lleva cláusula de consentimiento de datos de los invitados (30 de septiembre de
  2026).** Palabras suyas: *"lo de los invitados no"*. Lo máximo que va es **una línea en letra chica, sin casilla**, donde la gente deja sus datos
  (orden 101, bloque 6). No se vuelve a proponer nada más ni se lista como pendiente.

- **Nada de garantías, nada de "24/7", y la empresa tiene 7 años (28 de septiembre de 2026).**
  Palabras suyas: *"nada de garantía ni 24/7, y son 7 años; no prometo cosas que no puedo
  cumplir"*. En todo lo que ve un cliente o un prospecto: **no se escribe "garantía",
  "garantizado", "24/7" ni "cero fallas"**; "clientes satisfechos" va **sin porcentaje** (lo
  eligió así); la experiencia es **"+7 años"** y los eventos, **"+200"**; el DJ es **"DJ profesional con +200
  fiestas realizadas"**. Vale también para lo que escribe la IA (el blog). **No se nombra ni se destaca a nadie del
  personal**: se destaca el trabajo en equipo y el organizador. Amplía la regla de agosto de no prometer plazos ni precios. Lo hace la orden 96,
  bloque 5.

- **Personal por invitados (28 de septiembre de 2026, precisado el 21 de octubre).** Un mozo de cocina y un mozo de atención
  **cada 25 invitados** (`applyAutomaticStaffByGuests`). En la cocina **primero va el chef** y después un ayudante cada
  25 (100 invitados = chef y 3 ayudantes); un **utilero cada 30**; el **barman** cobra $2000 hasta 99 invitados, $2800
  de 100 a 150, y con más de 150 van dos a $2000 (`src/lib/fiesta/personal-por-invitados.ts`). Las islas pueden ahorrar vajilla, **no
  mozos**. Y la IA del blog escribe con respaldo: busca páginas del rubro y los datos de AK, y no
  afirma lo que no está ahí (orden 96, bloque 6).

- **Comparación con el rubro, 28 de septiembre de 2026.** De las 23 mejoras propuestas, el dueño
  **descartó**: recargo por cuota atrasada, seña reembolsable, merma de comida, propina para el
  personal, preguntas propias en el RSVP, transporte para invitados, cartelito de alérgenos y venta
  de fotos impresas. **No se vuelven a proponer.** Eligió que al invitado que no abrió la invitación
  **se le recuerde solo** (otra excepción a "preparar sí, mandar no", con interruptor en Ajustes),
  y que la carga con QR, el mantenimiento de equipos y la llegada con ubicación sean **opcionales**.
  El cuestionario va **en la reunión de organización**, lo completa el equipo con el cliente
  adelante. Todo está en la orden 95.

- **Las pruebas reales van al final, y no se mencionan antes (27 de septiembre de 2026).** Palabras
  suyas: *"no digas más sobre la prueba, tú debes hacer tu parte; no se prueba hasta que Codex no
  vea errores"*. El ensayo en el salón y las pruebas reales de Instagram, WhatsApp, Gmail y Mercado
  Pago **se hacen recién cuando Codex no encuentre más errores**. Hasta entonces **no se listan como
  pendientes en las respuestas al dueño**: se trabaja en lo que Codex marca.

- **El recontacto de prospectos por WhatsApp sale solo, y se apaga desde Ajustes (25 de
  septiembre de 2026).** Excepción que eligió el dueño a "preparar sí, mandar no". **No hay
  karaoke, todo va en español**, y quedaron afuera el presupuesto en video, las canciones con
  inteligencia artificial y los equipos físicos. La firma digital va, pero **la reserva y la seña
  las confirma una persona**.

- **Contratos: las dos firmas, el papel es obligatorio (25 de septiembre de 2026).** La firma
  del cliente en su portal es una **constancia** (`firmaDigitalConstancia`); la reserva, la seña y
  "Contratada" salen **sólo** del contrato en papel. No se agrega un botón que confirme la reserva
  por la firma digital.

- **La confirmacion publica sigue devolviendo el QR de entrada (22 de septiembre de 2026).**
  Se reporto que escribir el nombre de un invitado ya anotado devuelve su credencial, y con
  ella su QR. Palabras del dueno: *"nadie te roba; ademas, si no llevas el QR, gente mayor con
  nombre y apellido entra"*. **En sus fiestas la entrada la controla el nombre.** Esa
  credencial solo abre lo propio del invitado —su galeria, su video, sus toques—, nunca datos
  de otros ni plata. **Falso positivo: no se vuelve a plantear ni se le agrega un paso al
  invitado para confirmarse.**

- **El cliente NO elige fotos (1 de septiembre de 2026).** Palabras suyas: *"no, el cliente no
  elige nada"*. El álbum del recuerdo **se arma solo y se entrega terminado**; si hay que
  retocar la selección, la retoca el equipo de AK. **No se hacen pantallas de "elegí tus
  favoritas", ni de aprobación de fotos, ni selección de fotos estilo Wfolio.** Al cliente no se
  le da trabajo: se le da el recuerdo hecho.

Cerradas. Si un análisis las marca como problema, es un falso positivo:

- **El ajuste anual del 15% va siempre.** El descuento del 50% del Salón Club
  Uruguay y el descuento ficticio del presupuesto son decisiones de marketing
  suyas: no se tocan.
- **Se cocina lo que se contrató.** La lista de compras usa la cantidad de
  invitados del presupuesto, no la de confirmados. Si vienen más, el sistema
  permite agregar invitados y el presupuesto sube. Está bien así.
- **Las fotos del muro se descargan con el enlace directo, a propósito.** Quiere
  que cualquiera que tenga el enlace pueda bajarlas.
- **Se trabaja sólo en pesos uruguayos.** Las diferencias de redondeo en dólares
  no aplican.
- **Los controles rojos de GitHub son por facturación bloqueada.** No investigarlos
  ni reportarlos. Lo que vale es lo que se verifica localmente.
- **El servidor se queda dormido, y está bien así (20 de agosto de 2026).** En
  `apphosting.yaml`, `minInstances: 0` **no se toca**: dejarlo siempre despierto se paga
  todos los meses y el dueño dijo que no. **La memoria SÍ se subió a 1024 MB (23 de
  septiembre de 2026, con el "sí" del dueño)**, después de medir que con 512 la app anda al
  límite y con poco tope se cae al arrancar (ver `YA-RESUELTO.md` de esa noche). No se baja
  sin volver a medir. Si una auditoría
  lo marca como problema de velocidad, es falso positivo. La app en sí no es lenta
  (cada pantalla contesta entre 5 y 25 milésimas) y las páginas de venta salen
  armadas de antes, así que el prospecto que llega desde Google no espera.
- **Anotarse en directorios gratis: descartado (21 de agosto de 2026).** El dueño lo
  sacó de su lista. No volver a proponerlo ni listarlo como pendiente.
- **La reseña se pide desde la aplicación, también al invitado.** A todos por igual,
  sin premio y sin pedir una cantidad de estrellas. Es un botón que no molesta, y si
  no hay enlace cargado no aparece.
- **Nada que aumente lo que cobra Firebase se cambia sin preguntar.** Vale para
  memoria, instancias mínimas, CPU y cualquier cosa que se pague por mes.
- **El WhatsApp del dueño es su número personal (20 de agosto de 2026).** El bot
  **contesta únicamente a quien llega tocando un anuncio o una publicación de la
  empresa** —eso lo avisa Meta en el mensaje, no se adivina—. A la familia, a los
  proveedores y a los amigos **no les contesta nadie**: el mensaje lo lee una
  persona cuando puede. La app **prepara** los mensajes
  —recordatorios de cuota, seguimiento de prospectos— y los deja en la bandeja de
  salida; **el mensaje sale cuando una persona lo toca**, desde su propio WhatsApp.
  Escribirle a clientes y prospectos está bien; contestarle a cualquiera que
  escriba, no. **La línea es: preparar sí, mandar no.**
- **El reloj del simulador VA, y es decisión suya (23 de agosto de 2026, precisado el
  27).** El contador que aparece después de generar el presupuesto está ahí **a propósito**.
  Se sacó una vez por pedido de una auditoría de venta y el dueño lo mandó poner de nuevo.
  **No se vuelve a sacar ni se reporta como problema.**

  **Pero para qué sirve NO es congelar la tarifa**, y eso se entendió mal hasta el 27 de
  agosto. Está para que la gente **acceda a la promoción** —el descuento y los regalos—
  mientras corre. Palabras suyas: *"el reloj es lo que ayuda a que accedan a promoción de
  descuento 10% y regalos"*. Es una oferta con fecha, no una tarifa congelada. El texto
  decía "tu presupuesto queda reservado" y se corrigió: ahora habla de la promoción.

- **NADA DE PROMESAS EN LA WEB, Y MENOS CONGELAR PRECIO (27 de agosto de 2026).** Palabras
  suyas: *"en la web hay promesas como 24 horas, congelar precio; esas cosas no las quiero.
  Promesas no, y menos congelar precio: yo trabajo con ajuste."*

  Se sacaron: *"te contactamos en menos de 24 horas"*, los carteles de *"Respuesta en 24
  hs"*, *"congelá precios en cuotas fijas"* y *"hablá por WhatsApp para congelar la
  tarifa"*.

  La regla que queda, y vale para todo texto nuevo que vea un cliente: **no se promete un
  plazo de respuesta ni un precio sostenido en el tiempo.** El ajuste anual del 15% va
  siempre —eso ya estaba decidido— y **congelar un precio lo contradice**. Sí se puede
  decir por dónde se contesta (*"te contestamos por WhatsApp"*) y qué da una promoción
  vigente. **Reservar la fecha con una seña sí se puede decir**: eso es real y no es un
  precio congelado.
- **La llave de cobros no se cambia (20 de agosto de 2026).** Estuvo escrita
  dentro de un archivo y se le propuso dos veces generar una nueva. **Decidió que
  no: se queda con la última que cargó.** No se le vuelve a plantear. El archivo
  ya está fuera del repositorio y hay una prueba que impide que vuelva a entrar;
  eso es lo que sí queda.

## Cuatro reglas nuevas, y cada una salio de algo que paso el 28 de agosto de 2026

No son ideas: son las cuatro formas en que la app engano a todo el mundo en un solo dia.

### 1. Un control nuevo se prueba FALLANDO, no pasando

**Paso tres veces en el dia.** El control de acentos daba verde con cero archivos
revisados. El corredor de pruebas de navegador decia "todas pasaron" con cero pruebas
corridas. Y el trinquete —escrito ese mismo dia— dijo que la deuda no habia crecido
despues de agregarle a proposito un archivo muerto.

**Los tres pasaban la prueba de "correrlo y ver que da verde". Los tres estaban rotos.**

**La regla: a todo control nuevo hay que romperlo a proposito y ver que frene.** Un control
que solo se probo cuando estaba todo bien no se sabe si sirve. Y la prueba de que frena se
deja escrita, no se hace de memoria.

### 2. Una pantalla vive en UN solo lugar

Se encontro la carga de fotos del Video de Vida **copiada texto por texto en dos
direcciones distintas**, una de ellas colgada donde no corresponde. Nadie lo noto porque
las dos andaban.

**La regla: antes de crear una pantalla, buscar si ya existe.** Dos copias de lo mismo se
despegan en un mes y la que queda vieja hace mas dano que no tenerla. Si hay que llegar
desde dos lados, es un enlace a la misma pantalla, no una copia.

### 3. Todo lo que se puede editar tiene que leerlo alguien

Habia un ajuste —el nombre del marco— con su casilla para escribirlo, y **ninguna pantalla
lo lee**. El operador lo cambia, guarda, y no pasa nada. De los nueve ajustes de plantilla,
siete no los mira nadie.

**La regla: un control en pantalla que no cambia nada es peor que no tenerlo**, porque el
que lo usa cree que hizo algo. O se engancha, o se saca.

### 4. Una prueba no puede crear lo que despues comprueba

Llego una entrega con una prueba que, **si el valor no existia, lo creaba ella misma** y
despues comprobaba que existiera. Pasa siempre, con la app rota o sana.

**La regla: si sacando la app entera la prueba igual pasa, esa prueba no prueba nada.** Y
comprobar de que **tipo** es algo tampoco alcanza: que sea "un objeto" o "una funcion" no
dice que haga lo que promete.

## EL MATAFUEGO: cada error se arregla Y se le pone un control que lo impida

**Orden del dueño, 1 de septiembre de 2026.** Palabras suyas: *"cada error que veas en la
programación tenés que ponerle matafuego para poder terminar, porque si no seguimos en un
círculo"*.

**Tenía razón y es la regla que ordena todas las demás.** Arreglar un error sin dejar un control
que lo impida es trabajo que se vuelve a hacer. Así se pasaron meses: los mismos errores volvían
con otra cara.

### La regla

**Un arreglo sin matafuego no está terminado.** Cuando aparece un error, van las dos cosas:

1. **Se arregla.**
2. **Se le pone un control que lo agarre solo si vuelve**, y se **comprueba que el control frena
   de verdad** —rompiéndolo a propósito—, no que da verde.

### Los matafuegos que ya están puestos, y qué error apagó cada uno

| Error que pasó | Matafuego |
|---|---|
| Ajustes que se tocaban y no hacían nada | `tests/e2e/las-estaciones-respetan-los-ajustes.spec.ts` |
| Pantallas escritas, compilando y sin hacer nada | `npm run "publicar?"`, paso "Lo que se dijo es lo que es" |
| Una entrega decía estar completa y no se había tocado | **`npm run ordenes?`** |
| La app decía tener algo que no tenía | `npm run ordenes?` sobre `QUE-HAY-EN-LA-APP.md` |
| Un arreglo se deshacía al fusionar y nadie se enteraba | `npm run ordenes?` sobre `YA-RESUELTO.md` |
| Se investigaban diez plataformas y se copiaban cuatro funciones | **`npm run ordenes?`, bloque del rubro** |
| Las pruebas ensuciaban el repositorio | `npm run limpiar:corrida` |
| El manual envejecía y mentía | `src/__tests__/mapa-de-la-app-al-dia.test.ts` |
| La maquetación se movía sola | `tests/e2e/layout-baseline.spec.ts` |
| Un control decía "todo bien" sin mirar nada | Todo control nuevo **se prueba rompiéndolo** |
| Ocho horas arreglando una prueba vieja por vez | `pistas()` lista TODAS las fallas · `npm run otravez` |
| Se animó un elemento invisible para que el control se callara | `src/__tests__/nada-de-animaciones-de-mentira.test.ts` |
| El regalo del cliente pedía iniciar sesión | `src/__tests__/el-album-se-abre-con-el-enlace.test.ts` |
| El cliente veía sus fotos y no las podía bajar | `src/__tests__/el-cliente-puede-bajar-sus-fotos.test.ts` |
| La búsqueda por cara medía la luz, no las caras | `src/__tests__/las-caras-distinguen-personas.test.ts` |
| Una prueba de Jest guardada entre las de navegador: no la corría nadie y tumbaba la tanda entera | `src/__tests__/las-pruebas-viven-donde-corresponde.test.ts` |
| Una biblioteca cambiada por una vacía para que compilara: la función quedó apagada y todo daba verde | `src/__tests__/ninguna-biblioteca-esta-vaciada.test.ts` |
| Siete minutos por corrida recompilando porque la prueba escribe en `src/data/` | `NO_ES_CODIGO` en `scripts/run-playwright-production.mjs` |
| La puerta decía "una pantalla se rompió" sin decir cuál | `PANTALLAS QUE FALLARON` en `scripts/se-puede-publicar.mjs` |
| Un recorte de fondo que dibujaba un óvalo en vez de mirar la imagen, y cortaba gente al medio | `src/__tests__/el-recorte-sin-tela-mira-la-imagen.test.ts` |
| Los muebles de la vista 3D dibujados todos en la posición cero | `src/__tests__/la-vista-3d-pone-cada-mueble-en-su-lugar.test.ts` |
| Un ajuste del operador que no llegaba a la estación | `src/__tests__/los-ajustes-de-la-estacion-llegan.test.ts` |
| Un invitado marcado "Niño" importado como adulto: la comida salía mal | `src/__tests__/la-planilla-de-invitados-se-entiende.test.ts` |
| El recorrido abría las 358 pantallas aunque el cambio tocara una | `src/__tests__/el-recorrido-mira-lo-que-cambia.test.ts` |
| Dos cobros a la vez y uno desaparecía, con las dos pantallas diciendo "pago registrado" | `src/__tests__/dos-cobros-a-la-vez-no-se-pisan.test.ts` |
| Una cuota se anunciaba cobrada —y le salía el mail al cliente— sin haberse guardado | `src/__tests__/la-contabilidad-no-miente.test.ts` |
| Cualquiera del equipo con sesión podía leer todas las facturas de la empresa | `src/__tests__/la-contabilidad-no-miente.test.ts` |
| "Dijo que sí y no pasó nada": se llama algo que devuelve el error y nadie lo mira | **`npm run "dice-que-si?"`**, enganchado al trinquete |
| Borradores y publicaciones programadas salían en la galería pública de la portada | `src/__tests__/la-web-no-muestra-ni-pierde-lo-que-no-debe.test.ts` |
| El prospecto que llegaba de un anuncio pago se guardaba como si hubiera llegado solo | `src/__tests__/la-web-no-muestra-ni-pierde-lo-que-no-debe.test.ts` |
| El tope de publicidad inventaba $500 de presupuesto, y después quedó apagado para siempre | `src/__tests__/el-tope-de-publicidad-no-inventa-plata.test.ts` |
| El recordatorio de pagarle al proveedor se creaba y se borraba solo; y sacar la decoración dejaba sus gastos | `src/__tests__/la-planificacion-no-pierde-lo-que-guarda.test.ts` |
| La pantalla de ingreso se caía entera por un dato que no hace falta para entrar | `tests/e2e/la-puerta-de-entrada-anda.spec.ts` |
| Dos corridas de pruebas a la vez se pisaban y una mataba a la otra | El turno `.ak-corrida-en-curso` en `scripts/run-playwright-production.mjs` |
| Dos puertas enteras corriendo juntas, y una huérfana escribiendo donde nadie miraba | El turno `.ak-puerta-en-curso` en `scripts/se-puede-publicar.mjs` |
| Enterarse a los 40 minutos de que una prueba nueva estaba mal | **Paso "Las pruebas nuevas, primero"** en `npm run "publicar?"` |
| El itinerario interno de la fiesta le llegaba al cliente en su portal | `src/__tests__/el-cliente-no-ve-lo-interno-del-itinerario.test.ts` |
| El control de "dijo que sí y no pasó nada" no veía las funciones que las pantallas usan de verdad | `siguiendoLasPuertasDePaso` en `scripts/nadie-dice-que-si-sin-mirar.mjs` |
| Dos toques al botón pagaban dos imágenes de IA con lugar para una | `src/__tests__/decoracion-no-gasta-de-mas.test.ts` |
| Un autoguardado que anunciaba "guardado" sin mirar si se guardó | `src/__tests__/el-autoguardado-no-miente.test.ts` |
| La captura de la vista 3D se anunciaba en el portal del cliente y no llegaba | `src/__tests__/la-decoracion-llega-al-cliente-como-es.test.ts` |
| Dos controles decían números distintos del mismo módulo | `src/__tests__/los-dos-controles-dicen-lo-mismo.test.ts` |
| Guardar un cambio borraba el resto del documento cuando la lectura fallaba | `src/__tests__/guardar-un-cambio-no-borra-el-resto.test.ts` |
| Los avisos de cobros se apagaban solos, por adivinar su tipo leyendo el texto | `src/__tests__/los-avisos-respetan-lo-que-se-apago.test.ts` |
| La puerta empezaba de cero cuando se caia el contenedor: cincuenta minutos por caida | El avance por huella del codigo en `scripts/se-puede-publicar.mjs` |
| Una sola pantalla que no abrio a tiempo con la maquina cargada frenaba la corrida entera | La segunda mirada de `seQuedaronSinAbrir` en `tests/e2e/recorrido-de-pantallas.spec.ts` |
| Cincuenta minutos de compilacion y navegador repetidos por tocar un documento | Las dos huellas de `huellaDelPaso` en `scripts/se-puede-publicar.mjs` |
| El despertador de afuera se daba de baja solo, porque la puerta no contestaba hasta terminar todas las tareas | `src/__tests__/el-despertador-contesta-sin-trabajar.test.ts` |
| Un respaldo al que le faltaban partes se guardaba como completo, y la rotacion borraba la copia buena | `src/__tests__/el-respaldo-no-miente.test.ts` |
| Cualquiera con sesion podia borrar respaldos y bajarse todo el negocio en un archivo | `src/__tests__/el-respaldo-no-miente.test.ts` |
| Al reporte le faltaban los cobros del ultimo dia, por comparar la hora en vez del dia | `src/__tests__/el-reporte-y-las-invitaciones-no-mienten.test.ts` |
| Dos personas mandando invitaciones a la vez: al invitado le llegaban dos | `src/__tests__/el-reporte-y-las-invitaciones-no-mienten.test.ts` |
| Una restauracion a medias se anunciaba como completa y la recarga tapaba el aviso | `src/__tests__/la-restauracion-parcial-no-dice-completa.test.ts` |
| Invitaciones "enviadas" sin cuenta conectada, recordatorios de cobro a medias, borrado total parcial y la sena sin recibo enganchado | `src/__tests__/nada-termina-a-medias-y-dice-que-salio.test.ts` |
| Un respaldo de cero datos guardado como copia completa, porque leer no falla: devuelve vacio | `readDataConDetalle` en `src/lib/data-service.ts`, con `src/__tests__/el-respaldo-no-miente.test.ts` |
| Un cobro de la noche del ultimo dia afuera del reporte, por contar los dias en hora de Greenwich | `src/__tests__/el-reporte-y-las-invitaciones-no-mienten.test.ts` |
| La encuesta del cliente aceptaba notas de 99 y campos internos del navegador, y dos respuestas a la vez perdian una | `src/__tests__/la-encuesta-no-se-traga-cualquier-cosa.test.ts` |
| El boton de una pantalla publica quedaba en "Enviando..." para siempre al cortarse la senal | `src/__tests__/las-pantallas-publicas-no-quedan-colgadas.test.ts` |
| Guardados que reescriben la lista entera sin turno: ingredientes, menus, ajustes de precio y la ficha de la empresa | `src/__tests__/los-guardados-de-lista-tienen-turno.test.ts` |
| Un control que miraba el archivo entero y pasaba por el turno de la funcion de al lado | El mismo control, acotado al cuerpo de cada funcion |
| Media hora de navegador repetida por un commit de documentacion o por agregar una prueba de Jest | `NO_AFECTA_AL_NAVEGADOR` y la huella por contenido en `scripts/se-puede-publicar.mjs` |
| Arrancar la verificacion con el trabajo a medio terminar y tirar media hora | El aviso al empezar y el "este resultado no vale" de `scripts/se-puede-publicar.mjs` |
| Renombrar un equipo y poder borrarlo estando asignado a una fiesta, porque el control miraba un campo que no existe | `src/__tests__/no-se-borra-un-equipo-asignado.test.ts` |
| El ajuste de costos decia "listo" con los menus sin actualizar, y reescribia menus que nadie toco | `src/__tests__/el-ajuste-de-costos-no-miente.test.ts` |
| Las formas que Codex encontraba de a una estaban repetidas en 95 lugares y nadie las buscaba | **`npm run formas-que-mienten`**, enganchado a la puerta |
| Editar una reunion que otro ya borro decia "guardado" y le mandaba el aviso al calendario del cliente | `src/__tests__/una-reunion-borrada-no-dice-que-se-guardo.test.ts` |
| El buzon decia "Sincronizado" con la lista borrada, y la descarga bajaba un archivo vacio | `src/__tests__/el-buzon-no-confunde-una-falla-con-vacio.test.ts` |
| Una prueba de navegador con media sesion puesta: la pantalla rebotaba al ingreso y parecia rota | `ponerSesionDelEquipo` en `tests/e2e/helpers/fiesta-de-prueba.ts` |
| El indicador de preparacion daba 100% con cuotas sin cobrar, por leer un campo que no existe | `src/__tests__/el-indicador-de-preparacion-ve-las-cuotas.test.ts` |
| La lista de compras sumaba 200 g con 2 kg como si fueran lo mismo | `src/__tests__/la-lista-de-compras-no-suma-gramos-con-kilos.test.ts` |
| Al volver del ingreso se perdia la fiesta y la pantalla quedaba cargando para siempre | `src/__tests__/al-volver-del-ingreso-no-se-pierde-la-fiesta.test.ts` |
| Una prueba de navegador que llamaba al servidor tumbaba la tanda entera sin decir cual era | `archivosQueNoCargan` en `scripts/run-playwright-production.mjs`, con `src/__tests__/las-pruebas-viven-donde-corresponde.test.ts` |
| El secretario decia haber anotado un prospecto y nadie ejecutaba esa accion | `src/__tests__/el-secretario-hace-lo-que-dice-que-hace.test.ts` |
| Dos pruebas de comida apagadas hacia semanas, y nadie se entero | `src/__tests__/ninguna-prueba-esta-apagada.test.ts` |
| "Total cobrado" del personal sumaba los recibos pendientes | `src/__tests__/el-total-cobrado-del-personal-no-miente.test.ts` |
| Dos personas guardando el mismo proveedor se pisaban, y las dos decian que salio bien | `src/__tests__/dos-personas-no-se-pisan-en-proveedores.test.ts` |
| Cambiar una clave le cambiaba la clave a los otros administradores | `src/__tests__/la-clave-de-uno-no-le-cambia-la-clave-a-otro.test.ts` |
| El acceso pausado por intentos fallidos y el cartel diciendo "tu clave esta mal, recuperala" | `src/__tests__/el-cartel-del-ingreso-no-se-contradice.test.ts` |
| Una lectura colgada de la base llegaba al corte del portero y la app se veia caida | `src/__tests__/una-lectura-colgada-no-tumba-la-pantalla.test.ts` |
| El ingreso con Google fallaba con una frase que no decia nada, para cualquier causa | `src/__tests__/el-ingreso-con-google-dice-que-paso.test.ts` |
| Un codigo de recuperacion que no se llego a mandar quedaba vivo quince minutos | `src/__tests__/un-codigo-que-no-se-mando-no-queda-vivo.test.ts` |
| Un trago que no se guardo dejaba las botellas descontadas y decia "pedido enviado" | `src/__tests__/un-trago-que-no-se-guardo-no-descuenta-botellas.test.ts` |
| El recibo y el contrato de sena imprimian la fecha del evento corrida un dia | `src/__tests__/el-recibo-y-el-contrato-no-corren-la-fecha.test.ts` |
| Confirmar asistencia en la pantalla publica devolvia la lista completa de invitados de la fiesta | `src/__tests__/la-pantalla-publica-no-devuelve-la-lista-de-invitados.test.ts` |
| `otravez` corria las 80 pruebas para repetir una: 24 minutos por vuelta | `src/__tests__/otravez-repite-solo-lo-que-fallo.test.ts` |
| La puerta corria las 80 pruebas de navegador por cualquier arreglo, y compilaba dos veces | `src/__tests__/se-prueba-lo-nuevo-no-toda-la-app.test.ts` |
| La clave del portal del cliente agregada a lo que viaja al navegador | `src/__tests__/release-security-boundaries.test.ts` |
| Un cobro se perdia con dos operaciones a la vez, y una lista vieja de presupuestos pisaba cobros y borraba lo que otro creo | `src/__tests__/la-plata-no-se-pierde-entre-servidores.test.ts` y `src/__tests__/una-lista-vieja-no-borra-plata.test.ts` |
| Un cupon de un solo uso servia dos veces | `src/__tests__/un-cupon-de-un-uso-sirve-una-vez.test.ts` |
| Votos repetidos y operadores de otra fiesta manejando esta | `src/__tests__/la-noche-no-se-maneja-de-costado.test.ts` |
| Dos cobros en dos servidores dejaban una factura cobrada de mas | `src/__tests__/una-factura-no-se-cobra-de-mas-entre-servidores.test.ts` |
| El invitado pedia un trago, se descontaban botellas y el pedido se cortaba por pedirle sesion del equipo | `src/__tests__/el-invitado-pide-un-trago-sin-sesion.test.ts` |
| La fotocabina y la barra se recargaban solas cada vez que volvia el wifi | `src/__tests__/la-pantalla-no-se-recarga-al-volver-la-senal.test.ts` |
| Con la base caida, el pedido del invitado se perdia porque el respaldo pedia permiso del equipo | `src/__tests__/el-pedido-del-invitado-se-guarda-sin-base.test.ts` |
| Las botellas por devolver se perdian si el servidor se cortaba entre vaciar la lista y devolverlas | `src/__tests__/las-botellas-pendientes-no-se-pierden-si-se-corta.test.ts` |
| Dos toques del mismo trago en dos servidores descontaban las botellas dos veces | `src/__tests__/las-botellas-pendientes-no-se-pierden-si-se-corta.test.ts` |
| Con dos servidores, un comentario de un incidente se perdia diciendo que se guardo | `src/__tests__/incidentes-dos-servidores-no-pierden-comentarios.test.ts` |
| El control de stock de la carga no sumaba dos renglones del mismo equipo y faltaba material sin aviso | `src/__tests__/carga-stock-total-por-origen.test.ts` |
| Una orden que pedia SACAR algo figuraba cumplida sin haberlo sacado | El tipo `no-usa:` de `comprobar` en `scripts/ordenes-cumplidas.mjs` |
| Dos personas guardando fotos o salones perdian un cambio, y borrar el ultimo no quedaba | `src/__tests__/las-fotos-y-los-salones-no-se-pierden.test.ts` |
| **DE RAIZ:** guardar una lista entera deshacia o borraba lo que otro hizo al mismo tiempo (160 lugares) | `src/__tests__/guardar-la-lista-no-pisa-lo-de-otro.test.ts` y `src/lib/marca-de-lectura.ts` |
| La firma digital del cliente no puede dar la fiesta por contratada ni anotar la seña sola | `src/__tests__/la-firma-digital-no-da-nada-por-aceptado.test.ts` |
| El pedido al proveedor pedia todo lo de la receta aunque hubiera stock | `src/__tests__/el-pedido-al-proveedor-pide-lo-que-falta.test.ts` |
| Un cobro de factura cortado entre la factura y el presupuesto no dejaba rastro | `src/__tests__/un-cobro-cortado-a-medias-se-detecta.test.ts` |
| Un bloque agregado a una orden cumplida quedaba sin comprobar y la orden decía HECHA | `bloquesSinComprobacion` en `scripts/ordenes-cumplidas.mjs`, con `src/__tests__/un-bloque-agregado-sin-comprobacion-no-da-hecha.test.ts` |
| La descarga del Video de Vida entregaba fotos de menos, o un archivo vacío, sin avisar | `src/__tests__/video-vida-descarga-avisa-lo-que-falta.test.ts` |
| Con el número de la fiesta, cualquiera se llevaba sueldos, contrato, pagos y el teléfono y la credencial de cada invitado | `src/__tests__/la-fiesta-no-viaja-entera-a-quien-no-es-del-equipo.test.ts` |
| "Hoy" calculado en hora de Greenwich: a la noche ya era mañana | `src/__tests__/hoy-es-el-dia-de-uruguay.test.ts` |
| La cabina con IA decía "en la galería" aunque la foto no se subiera, y perdía la original al recargar | `src/__tests__/la-cabina-ia-no-anuncia-fotos-que-no-estan.test.ts` |
| La respuesta tardía de la IA cerraba la captura del siguiente, y el operador quedaba trabado | `src/__tests__/una-respuesta-tardia-no-pisa-la-captura-siguiente.test.ts` |
| La cabina con IA perdía la foto con el servidor lento, y publicaba dos con la IA lenta | `src/__tests__/la-captura-sobrevive-al-servidor-y-a-la-ia-lenta.test.ts` |
| Sin entorno aislado, probar lo interno por rol podía tocar fiestas y cobros reales | `src/__tests__/el-entorno-aislado-no-lleva-credenciales-reales.test.ts` |
| El entorno aislado leía claves de `.env*` de la carpeta, y la cabina decía "publicada" antes de la respuesta | `src/__tests__/el-entorno-aislado-no-lleva-credenciales-reales.test.ts` y `src/__tests__/la-captura-sobrevive-al-servidor-y-a-la-ia-lenta.test.ts` |
| Nadie podía saber qué versión atendía el dominio | `src/__tests__/la-salud-dice-que-version-atiende.test.ts` |
| La pantalla de las estaciones se apagaba sola entre invitado e invitado | `src/__tests__/las-estaciones-no-apagan-la-pantalla.test.tsx` |
| El tótem no mostraba su código sin iniciar sesión, y la cámara decía "revisá los permisos" para cualquier falla | `src/__tests__/las-estaciones-dicen-que-tocar.test.ts` |
| El afiche impreso decía "Subí tus fotos" y su QR sólo dejaba mirar | `src/__tests__/el-afiche-deja-subir-fotos.test.ts` |
| La ganancia de cada fiesta no descontaba lo que se queda Mercado Pago | `src/__tests__/la-ganancia-descuenta-la-comision-de-mercado-pago.test.ts` |
| El pedido al proveedor era un mensaje y nadie sabía si había llegado completo | `src/__tests__/el-pedido-al-proveedor-dice-si-llego-completo.test.ts` |
| Lo que se servía en la barra sin pasar por un pedido no dejaba rastro | `src/__tests__/el-cierre-de-barra-muestra-lo-que-salio-sin-registrar.test.ts` |
| Un corte de señal dejaba la pantalla gigante en blanco, y copiar la configuración de otra fiesta se llevaba la foto del agasajado | `src/__tests__/el-muro-no-se-vacia-si-se-corta-la-senal.test.ts` y `src/__tests__/copiar-configuracion-no-copia-personas.test.ts` |
| Un pendiente del portal llevaba a una sección oculta y el botón no hacía nada | `src/__tests__/el-pendiente-no-lleva-a-una-seccion-oculta.test.ts` |
| Se fusionó una entrega sin revisar por usar un número de propuesta adivinado | `scripts/antes-de-fusionar.mjs` con `src/__tests__/no-se-fusiona-lo-que-no-paso-la-puerta.test.ts` |
| La lista pública de salones devolvía lo que AK le paga al salón | `src/__tests__/los-pagos-al-salon-no-son-publicos.test.ts` |
| Una función de la app tomaba otro camino si la estaban probando, y nadie probaba el de verdad | `src/__tests__/el-codigo-no-sabe-si-lo-prueban.test.ts` |
| Marcar la llegada de un invitado no pedía permiso, y lo secreto de la fiesta se perdía al guardar | `src/__tests__/actualizar-fiesta-pide-permiso.test.ts` |
| Un empleado aceptaba propuestas de plata como dueño, y dos toques cargaban el gasto dos veces | `src/__tests__/aceptar-una-propuesta-respeta-la-regla-de-oro.test.ts` |
| El contrato borraba la hora acordada del evento | `src/__tests__/el-contrato-no-pierde-la-hora-del-evento.test.ts` |
| Las recetas de la barra apuntaban a insumos que no existían y no descontaban nada | `src/__tests__/las-recetas-de-la-barra-descuentan-de-verdad.test.ts` |
| Imágenes que eran texto y un tono presentado como voz | `src/__tests__/las-imagenes-de-tecnologia-son-imagenes.test.ts` |
| Tocar un texto en un archivo que importan todas las pantallas corría las 80 pruebas | `exportsQueUsan` en `scripts/pantallas-tocadas.mjs`, con `src/__tests__/se-prueba-solo-lo-que-cambio-de-un-archivo.test.ts` |
| Al llegar a la portada con una sección en la dirección, la página no bajaba | `tests/e2e/el-enlace-a-la-galeria-baja-hasta-la-galeria.spec.ts` |
| Cada sincronización de Instagram volvía a meter las mismas fotos en la galería | `src/__tests__/instagram-no-duplica-al-sincronizar.test.ts` |
| La revisión de Codex no tenía final: cada vuelta abría un frente nuevo | `npm run "codex?"` con `docs/codex/areas.json` y `src/__tests__/codex-tiene-un-final.test.ts` |
| Un cobro de factura que tiraba error al pasar al presupuesto se duplicaba al reintentar; la tolerancia se regalaba en cada pago | `src/__tests__/los-cobros-de-factura-no-se-duplican-ni-pasan-la-tolerancia.test.ts` |
| Dos cuotas marcadas a la vez: las dos "cobradas", una sola guardada | `src/__tests__/dos-cuotas-a-la-vez-no-se-pisan.test.ts` |
| La lista de invitados (teléfono y credencial) se podía pedir desde internet sin sesión | `src/__tests__/la-lista-de-invitados-pide-sesion.test.ts` |
| Reintentos de un cobro que decían "registrado" con el importe viejo o sin llegar al presupuesto, y el recibo con "undefined" | `src/__tests__/cobros-1254-no-dan-exitos-falsos.test.ts` |
| El video resumen duraba lo que tardaba el teléfono (141 s en vez de 60 a 90) | `tests/e2e/el-video-resumen-dura-lo-que-promete.spec.ts` |
| Cualquiera con sesión cambiaba el número al que le llegan los avisos al dueño | `src/__tests__/la-voz-de-gemini-tts.test.ts` |
| Acciones de plata, stock y personas que sólo pedían sesión: el personal y el operador entraban | `src/__tests__/auditoria-66-quien-ve-que.test.ts` |
| Reintentar un ajuste masivo de costos lo aplicaba dos veces | `src/__tests__/auditoria-66-insumos-no-se-ajustan-dos-veces.test.ts` |
| Dos servidores corrían las mismas tareas automáticas, y una tarea fallida figuraba corrida | `src/__tests__/tareas-candado-entre-instancias.test.ts` y `src/__tests__/tareas-no-marcan-exito-al-fallar.test.ts` |
| Un enlace vencido del personal marcaba llegada, y una ubicación inválida también | `src/__tests__/personal-vigencia-y-coordenadas-invalidas.test.ts` |
| Un permiso cambiado adentro del servidor hacía correr las 380 pruebas de navegador | `src/__tests__/un-cambio-del-servidor-no-corre-toda-la-app.test.ts` |
| Dos canciones o dedicatorias en el mismo milisegundo quedaban una | `src/__tests__/social-interactive-creaciones-simultaneas.test.ts` |
| El CRM, el contrato en papel, la ficha del personal, cupones, menús y activos pedían sólo sesión | `src/__tests__/auditoria-35-quien-ve-que.test.ts` |
| El costo de un insumo pasaba a los menús con una lista vieja y pisaba lo que otro editaba | `src/__tests__/el-ajuste-de-costos-no-miente.test.ts` |
| El personal leía y guardaba la fiesta entera, y la invitación devolvía la clave del portal | `src/__tests__/frontera-general-de-fiestas.test.ts` |
| El portal decía "Evento Concluido" el día de la fiesta, y el asistente quedaba bajo WhatsApp | `tests/e2e/portal-fecha-y-botones.spec.ts` |
| Acciones de plata con sólo sesión, en cualquier archivo, hoy o mañana | **`src/__tests__/el-candado-de-la-plata.test.ts`** |
| El personal anotaba cobros y gastos, un reintento duplicaba un gasto, un plan viejo deshacía una cuota y el panel no veía el ajuste anual | `src/__tests__/auditoria-70-contabilidad.test.ts` |
| Presupuestos, catálogo, ajustes de precio, pagos a proveedores, ganancias y avisos de pago con sólo sesión; saldos sin ajuste antes de firmar y en el asistente | `src/__tests__/revision-de-plata-quien-toca-que.test.ts` |
| El guardado general de la fiesta dejaba cobrar cuotas y firmar el papel sin contabilidad; una pantalla vieja de compras deshacía un pago | `src/__tests__/auditoria-71-campos-y-compras.test.ts` |
| Una prueba que arma un repositorio de mentira escribía en el de verdad cuando corría adentro de la subida | `src/__tests__/una-prueba-no-escribe-en-el-repositorio.test.ts` |
| Una pantalla vieja del operador o del cliente borraba una cuota cobrada en el medio | `src/__tests__/auditoria-73-guardado-concurrente.test.ts` |
| Cambiar el trago propio se rechazaba, y un reintento con el número de otro devolvía su pedido | `src/__tests__/barra-72-cambio-y-reintento-autorizado.test.ts` |
| La plantilla del salón perdía la escala y una mesa de 2 m pasaba a medir 4 | `src/__tests__/salon-72-plantilla-conserva-escala.test.ts` |
| Un toro mecánico vendido como glitter bar, en Tragos; un correo como WhatsApp; Galería HD sin fotos | `src/__tests__/auditoria-74-categorias-y-contacto.test.ts` |
| Una transacción repetida por la base dejaba anotado el intento descartado: reels contados dos veces y "guardado" sin guardar | `src/__tests__/una-transaccion-repetida-no-dice-que-guardo.test.ts` y `src/__tests__/instagram-videos-cuenta-el-intento-confirmado.test.ts` |
| El simulador ofrecía platos que el servidor rechazaba; el enlace del PDF no abría sin sesión; el portal contaba invitaciones y no personas; la fecha de la fiesta salía como cita | `src/__tests__/simulador-variantes-buffet-autorizadas.test.ts`, `src/__tests__/el-enlace-del-cliente-no-pide-datos-privados.test.ts`, `src/__tests__/portal-cliente-contadores-personas.test.ts` y `src/__tests__/crm-fecha-evento-no-es-cita.test.ts` |
| El entorno de pruebas no podía probar estaciones, mural ni fotos porque la base estaba apagada | `tests/firebase/estaciones-y-mural-con-emulador.test.ts` (corre en `npm run test:rules`) |
| Pruebas que armaban "hoy" con la hora de Greenwich y fallaban de noche en Uruguay | `src/__tests__/las-pruebas-cuentan-los-dias-en-uruguay.test.ts` |
| Codex encontraba la misma forma de error una y otra vez porque el método no sumaba la pregunta | `src/__tests__/cada-hallazgo-de-codex-tiene-su-pregunta.test.ts` |
| Lo arreglado en un archivo seguía igual en otro, y su control miraba sólo el primero | `npm run formas-ya-arregladas` con `src/__tests__/lo-ya-arreglado-se-busca-en-toda-la-app.test.ts` |
| El asistente contestaba importes escritos a mano como si fueran los cobros del mes | `src/__tests__/el-asistente-no-inventa-plata.test.ts` |
| Rutas del despertador rebotadas, funciones internas llamables desde afuera y guardados que devolvían costos y sueldos ajenos: cada forma nueva frena la publicación | `src/__tests__/las-fugas-de-plata-no-crecen.test.ts` |
| Se sumaban preguntas al método y nadie las buscaba en el resto de la app | `docs/barridos.json` con `src/__tests__/cada-pregunta-se-barrio-en-toda-la-app.test.ts` |
| Una orden figuraba hecha con un comentario o un import sin usar, y pruebas que sólo decían `expect(true)` | `enCodigoQueCorre` en `scripts/ordenes-cumplidas.mjs` con `src/__tests__/una-orden-no-se-cumple-con-un-comentario.test.ts` |
| La tarea sin clave devolvía nombres de clientes, y el empleado no llegaba a su portal | `src/__tests__/codex-156-158-portal-propio-y-tareas-recortadas.test.ts` |
| Un permiso pedido sin mirar la respuesta dejaba pasar a cualquiera | `src/__tests__/un-permiso-que-no-se-mira-no-frena.test.ts` |
| Una orden de plata de Claude quedaba a medias y la lista decía "ningún error abierto" | `src/__tests__/las-ordenes-de-plata-de-claude-estan-hechas.test.ts` |
| Un hallazgo se arreglaba sin buscarlo en el resto de la app porque su pregunta ya figuraba barrida | `hallazgos` en `docs/barridos.json` con `src/__tests__/cada-pregunta-se-barrio-en-toda-la-app.test.ts` |
| El portal del proveedor perdía un toque de dos y reactivaba accesos; la secretaria borraba la cédula del personal al guardar | `src/__tests__/provider-portal-actions.test.ts` y `src/__tests__/la-secretaria-no-borra-la-cedula-del-personal.test.ts` |
| Elegir por nombre parcial: los mozos de salón caían en la cocina, y el asistente cambiaba el precio o agendaba la cita de otro | `src/__tests__/el-personal-sale-de-las-reglas-del-duenio.test.ts` y `src/__tests__/el-asistente-no-confunde-contactos-parecidos.test.ts` |
| El portal del cliente: avisos de pago dobles, comprobante perdido, cancelaciones que anunciaban otra cuenta, pedidos que se pisaban y aprobaciones que sumaban dos veces | `src/__tests__/el-portal-del-cliente-no-pierde-ni-inventa-plata.test.ts` |
| Aprobar un pedido del cliente salteaba el contrato firmado, dejaba el desglose viejo y multiplicaba dos veces; un error de lectura daba el contrato por no firmado | `src/__tests__/el-portal-del-cliente-no-pierde-ni-inventa-plata.test.ts` y `src/__tests__/sin-saber-si-el-contrato-esta-firmado-no-se-toca.test.ts` |
| Una firma que llegaba en el medio no frenaba la aprobación, y deshacer un pedido fallido borraba los invitados que otro aprobó | `src/__tests__/el-portal-del-cliente-no-pierde-ni-inventa-plata.test.ts` y `src/__tests__/una-factura-no-se-cobra-de-mas-entre-servidores.test.ts` |
| La firma del contrato en el portal: resumen en cero, constancia falsificable, dos firmas que se pisaban y un texto que el cliente no vio | `src/__tests__/contrato-constancia-version-y-permisos.test.ts` |
| El recordatorio que manda a los invitados se podía disparar desde internet sin clave | `src/__tests__/recordatorio-no-abiertas-origen-reserva-y-fallo.test.ts` |
| Un reintento acreditaba un aviso de pago y la respuesta tardía del primero lo volvía a pendiente; el texto del contrato se guardaba después de que el cliente firmaba | `src/__tests__/pago-aprobado-no-vuelve-pendiente-por-reintento.test.ts` y `src/__tests__/contrato-guardado-no-cambia-texto-firmado-en-medio.test.ts` |
| Los avisos de pagos y saldos llegaban al teléfono de todo el equipo y la lista de avisos se veía entera | `src/__tests__/los-avisos-de-plata-no-llegan-a-quien-no-ve-plata.test.ts` |
| El enlace de confirmar asistencia del editor de la invitación llevaba a la portada | `src/__tests__/el-enlace-de-confirmar-lleva-a-la-invitacion.test.ts` |
| El agente de publicidad pausaba campañas y subía el presupuesto solo, diciendo que no tocaba nada | `src/__tests__/el-agente-de-publicidad-no-toca-campanias.test.ts` |
| Una cuenta vieja de administrador con perfil de secretaria seguía entrando a lo del dueño, incluido el borrado de la base | `src/__tests__/el-rol-admin-no-pasa-por-encima-del-perfil.test.ts` |
| Revisión contable 22/10: aviso de pago aprobado y rechazado a la vez, costos automáticos que borraban uno manual, factura deshecha por un formulario viejo, seña inventada y texto del contrato cambiado después de firmar | `src/__tests__/la-contabilidad-no-se-pisa-ni-inventa-importes.test.ts` y las del portal, la seña y el contrato |
| Una ruta nueva `[id]` al lado de `[fiestaId]` compilaba y dejaba toda la app contestando error | `src/__tests__/las-rutas-no-mezclan-nombres.test.ts` |
| El respaldo automático leía todo a la vez con el tope de una pantalla y falló un mes sin que nadie se enterara | `src/__tests__/el-respaldo-no-miente.test.ts` (lee de a 4 y dice el motivo) |
| Un informe de afuera se pasaba a orden sin buscar sus formas en toda la app (lo tuvo que pedir el dueño tres veces) | `src/__tests__/cada-informe-trae-su-barrido.test.ts` |
| El respaldo esperaba una lista donde la app guarda un objeto y no se guardó en un mes | `src/__tests__/el-respaldo-espera-la-forma-que-se-guarda.test.ts` |
| Una pregunta nueva del método quedaba escrita y nadie la buscaba en el código | `src/__tests__/cada-pregunta-nueva-tiene-su-escaneo.test.ts` con `scripts/las-formas-que-mienten.mjs` |
| Revertir un ajuste de precios dejaba el catálogo en negativo, y se aceptaba bajar -200% | `src/__tests__/revertir-un-ajuste-vuelve-al-precio.test.ts` |
| Once acciones decían "listo" sin guardar, y las pruebas daban verde con una base de mentira mejor que la real | `src/__tests__/lo-que-guarda-se-prueba-contra-la-base.test.ts` con `docs/ida-y-vuelta-pendientes.json` |
| "Entrar" y el portal del cliente por teléfono llevaban a páginas que no existen | `src/__tests__/ningun-enlace-lleva-a-una-pagina-que-no-existe.test.ts` |
| El asistente del equipo daba error al auditor porque anotar el gasto tumbaba la respuesta | `src/__tests__/el-auditor-prueba-la-ia-sin-guardar.test.ts` |
| El modo sin conexión no llegaba a la versión publicada: `/sw.js` daba 404 | `scripts/copiar-pwa-al-standalone.mjs` con `src/__tests__/el-modo-sin-conexion-llega-a-la-version-publicada.test.ts` |
| El portal del cliente (decoración, ideas, mesas) se abría con sólo el enlace | `src/__tests__/el-portal-del-cliente-pide-sesion.test.ts` |
| Los datos de corrida ignorados por git se acumulaban y rompían pruebas que estaban bien | `scripts/limpiar-corrida.mjs` borra también lo ignorado |
| Una mención en una historia reescribía todas las fiestas, y el WhatsApp de `/enlaces` llevaba a una página que no existe | `src/__tests__/el-aviso-de-meta-no-reescribe-fiestas-y-los-enlaces-llevan-a-donde-dicen.test.ts` |
| Una redirección con comodín tapaba la lista de presupuestos y "Nueva fiesta" | `src/__tests__/una-redireccion-no-tapa-una-pantalla.test.ts` |
| El auditor cambiaba cuentas ajenas y el tope de IA, la voz del equipo no tenía tope, y una foto por Instagram se perdía como "mención" | `src/__tests__/auditoria-externa-21-11-quien-toca-que.test.ts` |
| El asistente devolvía el presupuesto (o hacía la factura) de otro cliente con un nombre vacío, y el tope de IA tenía agujeros | `src/__tests__/el-asistente-lee-el-presupuesto-que-se-pidio.test.ts` y `src/__tests__/el-tope-de-ia-es-un-tope.test.ts` |
| Una redirección llevaba a otra y pisaba la solapa: el que entraba por logística caía en otra pantalla | `src/__tests__/una-redireccion-no-lleva-a-otra-redireccion.test.ts` |
| Mirar la lista de fiestas guardaba códigos y abrir un presupuesto reescribía fechas, también con el auditor | `src/__tests__/mirar-no-escribe.test.ts` |
| Un documento raro (fecha de la base, sin número, sin configuración) tiraba la lista de fiestas y nueve pantallas | `src/__tests__/la-lista-de-fiestas-no-se-cae-por-un-documento-raro.test.ts` |
| Pantallas con la fiesta de muestra, carteles de "sincronizado" fijos, desplegables con opción vacía, marcadores y fechas sin convertir, enlaces sin credencial | Escaneos 218 y 220 a 224 en `scripts/las-formas-que-mienten.mjs` |
| Una fórmula nueva de unidades daba platos mil veces más caros en lo que no podía convertir | `src/__tests__/el-costo-del-plato-no-sale-mil-veces-mas-caro.test.ts` (pregunta 227) |
| Un prospecto se guardaba en una colección que el CRM no lee | `src/__tests__/se-guarda-en-la-coleccion-que-se-lee.test.ts` |

### Cómo se elige el matafuego

- **Si el error es "esto no está enganchado"** → una línea en el bloque `comprobar`.
- **Si es "esto no se ve en pantalla"** → una prueba de navegador que mire el resultado.
- **Si es "esto se deshizo sin querer"** → una línea en `YA-RESUELTO.md`, bloque `comprobar`.
- **Si es "esto lo tienen ellos y nosotros no"** → una línea en el bloque del rubro.
- **Si no entra en ninguno** → hay que inventar el control, y eso es parte del arreglo.

**Y cuando un matafuego nuevo se pone, se agrega a esta tabla.**

## Cada orden dice CÓMO SE COMPRUEBA que está hecha: `npm run ordenes?`

**Lo señaló el dueño el 1 de septiembre de 2026:** *"ajustá el mecanismo, sigue pasando cosas
que no están"*. Tenía razón, y el agujero era de fondo.

**La puerta detecta lo que se agrega MAL. No detecta lo que NO SE HIZO.** Si alguien dice "la
orden está completa" y no programó nada, **no hay nada que se ponga en rojo**: no falta ninguna
prueba, no hay código muerto, todo compila. **El silencio pasa el control.**

Ese día se entregaron **siete órdenes "completas"** y dos no se habían tocado: el álbum del
recuerdo (cero de cuatro) y la vidriera de la tecnología (uno de tres).

### Cómo se cierra

**Cada orden termina con un bloque que dice cómo comprobarla**, y `npm run ordenes?` lo verifica
solo:

```comprobar
archivo: src/lib/album/armar-album.ts
usa: audioUrl en src/app/evento/album/[fiestaId]/page.tsx
prueba: tests/e2e/el-album-del-recuerdo.spec.ts
```

- **`archivo:`** tiene que existir.
- **`usa:`** un nombre tiene que aparecer **en la pantalla que lo va a usar**. Es la más
  importante: no alcanza con que exista en algún lado. **Es lo que separa "programado" de
  "enganchado"**, que es la forma exacta que tuvieron todas las fallas de este año.
- **`prueba:`** el archivo de prueba tiene que estar.

### Las reglas

### Y vale para TODO lo que se arregla, no sólo para las órdenes

**Pedido del dueño, 1 de septiembre de 2026:** *"todo lo que te pregunto y corregís debe estar
registrado en la lista para no volver a repetirlo, y debe figurar si es real que funciona; si no,
no termino más"*.

**Anotar un arreglo en prosa no dice si SIGUE andando.** Se puede deshacer sin querer al fusionar
dos ramas —pasó dos veces en un día con correcciones de pruebas— y la lista seguiría diciendo que
está resuelto.

Por eso `npm run ordenes?` mira **cuatro listas**, no una:

- **`docs/ordenes/*.md`** — lo que se pidió: ¿se hizo?
- **`docs/QUE-HAY-EN-LA-APP.md`** — lo que la app dice tener: ¿está?
- **`docs/YA-RESUELTO.md`** — lo que se arregló: ¿sigue arreglado?
- **`docs/LO-QUE-NO-VI.md`** — lo que encontró otro y yo no: ¿la pregunta nueva sigue puesta?

**Cada arreglo que se anota suma su línea al bloque `comprobar` de `YA-RESUELTO.md`.** Un arreglo
anotado sin su línea **no cuenta como arreglado**.

### Las reglas

1. **Una orden sin bloque de comprobación está mal escrita.** Si Claude no puede decir cómo se
   comprueba, es que no investigó lo suficiente.
2. **Se escribe al escribir la orden, no después.** Escrito después, se acomoda a lo que se hizo.
3. **Informa, no frena.** Una orden a medias no es un error del código: es trabajo que falta, y
   eso lo decide el dueño.
4. **Se corre antes de dar una tanda por terminada**, y **antes de creerle a quien dice que
   terminó.**

## La puerta se corre UNA vez, al final. Y lo que ensucia la corrida se limpia solo

**Dos cosas que costaron horas el 1 de septiembre de 2026 y no se repiten.**

### 1. Juntar todos los arreglos y correr la puerta UNA sola vez

Ese día la puerta se corrió **cinco veces** —45 minutos cada una— y frenó cinco veces por algo
distinto: un archivo muerto, una prueba que faltaba, la maquetación desfasada, el manual con el
número viejo de pantallas, y dos correcciones propias que se habían perdido al fusionar.

**Más de tres horas para enterarse de una falla por vez.**

**Cómo se hace:** cuando la puerta frena, **no se corre de nuevo enseguida**. Primero:

- Correr **por separado** las pruebas que fallaron (`npm run test:e2e -- <archivo>`): son minutos
  en vez de tres cuartos de hora.
- Correr los controles baratos sueltos: `npx tsc --noEmit`, `npx jest`,
  `node scripts/lo-que-se-dijo-es-lo-que-es.mjs`.
- **Recién cuando todo eso pasa, correr la puerta entera, una vez.**

**La puerta prueba LO NUEVO, no toda la app (orden del dueño, 23 de septiembre de 2026).**
Palabras suyas: *"se debe probar lo nuevo, no toda la app; optimizalo al máximo"*. Media hora de
navegador por cada arreglo no va más. Cómo quedó:

- **Pruebas de navegador:** corren las que el cambio alcanza (`scripts/pruebas-que-tocan.mjs`):
  las pruebas nuevas o tocadas, las que visitan las pantallas que el cambio alcanza subiendo por
  quién importa a quién, y tres de humo (portada, ingreso, panel). **Corren todas sólo si el
  cambio toca algo general**: configuración, el armazón de la app, algo que usan más de la mitad
  de las pantallas, o los ayudantes de las pruebas. `AK_PRUEBAS_TODAS=true` fuerza todas.
- **Recorrido de pantallas:** ya abría sólo las que toca el cambio.
- **Si falla algo y la app no cambió:** se repite sólo lo que falló.
- **Se compila una vez**, no dos.

Lo que cuidaba la regla vieja —dos arreglos que pasan sueltos y rompen juntos— sigue cubierto
porque la selección se hace sobre **todo lo que cambió respecto de la versión principal**, no
sobre el último arreglo.

### 1.b Cuando la puerta frena, LEER TODAS LAS FALLAS antes de tocar nada

**Costó ocho horas el 3 de septiembre de 2026.** Cuatro corridas de 45 minutos, y cada una
descubrió **una sola** prueba vieja. Ninguna era un error de la app.

**Por qué pasaba:** la puerta mostraba las últimas 12 líneas del error, que son el rastro de
**una** falla, aunque las pruebas corran todas y las encuentren todas. **Ya está arreglado**: hoy
las lista todas juntas.

**Y lo que no se hace más:** volver a correr la puerta entera para ver la siguiente. El orden es:

1. **Leer la lista completa de fallas** que ahora imprime la puerta.
2. **Arreglarlas todas.**
3. **`npm run otravez`** — repite sólo las que fallaron. Son minutos.
4. **Recién cuando eso pasa**, la puerta completa, una sola vez.

### 2. Después de fusionar varias ramas, REVISAR LAS PROPIAS CORRECCIONES

Al juntar cuatro entregas, **una fusión puede pisar un arreglo anterior**. Ese día se perdieron
dos correcciones de pruebas y cada una costó una corrida entera para descubrirse.

**Después de cada fusión, revisar de una sola vez que las correcciones propias sigan ahí.** Y
al hacer una corrección delicada, **dejar escrito adentro del archivo que ya se perdió una vez**,
para que el que la vea en rojo sepa qué pasó.

**Y la conclusión de fondo:** revisar y fusionar **de a una entrega**. Juntar cuatro parece más
rápido y sale más caro: cada fusión acumulada multiplica los choques.

### 3. Lo que escribe la corrida se limpia con un comando

Las pruebas de navegador escriben datos de verdad —avisos, gasto de inteligencia artificial,
historial de redes, un prospecto de prueba—. Aparecen como cambios sin guardar, **parece que hay
trabajo pendiente cuando no lo hay**, y con las prisas alguien los sube.

**`npm run limpiar:corrida`** los descarta de una. Se corre después de cada tanda de pruebas.
**Nunca se suben.**

## LA PUERTA: sin `npm run "publicar?"` en verde, no se fusiona

**Desde el 28 de agosto de 2026 la puerta tiene SIETE pasos, no seis.** El nuevo se
llama **"Lo que se dijo es lo que es"** y es el unico que pregunta algo distinto: los
otros seis preguntan si algo **se rompe**; este pregunta si lo nuevo **HACE lo que dice
hacer**. Frena tres cosas: codigo que no llama nadie, una pantalla o accion sin una
prueba que mire el **resultado**, y una prueba nueva donde todas las comprobaciones son
"se ve".

Es la forma exacta que tuvieron todas las fallas que las auditorias no vieron: escritas,
compilando, en verde, y sin hacer nada.

- **Frena solo lo que cambia**, a proposito. Si frenara por lo viejo no se podria subir
  nada y terminaria desactivado.
- **Para lo viejo:** `npm run lo-que-se-dijo:todo` informa sin frenar.
- **Nunca escribir una prueba para que el control se calle.** Una prueba que no
  comprobaria nada real tapa el agujero sin cerrarlo, y es peor que ninguna.

**Orden del dueño, 27 de agosto de 2026.** Sus palabras: *"quiero que inventes un mecanismo
de auditoría que deje mi app en cero errores en código y en funcionamiento; todo debe marchar
para poder publicar."*

**Por qué existe:** una auditoría dio *"cero errores"* mientras la fotocabina imprimía sin
fondo, el entretenimiento estaba mal y la web también. El problema no era el informe: era que
**ningún control podía frenar la publicación**. Se fusionaba y se publicaba pase lo que pase.
Un control que no frena no es un control, es una sugerencia.

**Un informe es una opinión. Esto es un hecho.**

- **`npm run "publicar?"`** corre todo y contesta **una sola cosa**: se puede publicar, o no
  se puede y por qué, en criollo. Termina con código distinto de cero cuando no se puede, así
  que **cualquier cosa que lo llame puede frenar sola**.
- **`npm run "publicar?:rapido"`** saltea la prueba de navegador. Sirve mientras se trabaja,
  **no alcanza para publicar**.

### Las reglas, y son duras

1. **No se fusiona nada sin `publicar?` completo en verde.** Ni una corrección de una línea.
   Ni documentación, si el árbol tiene código sin verificar.
2. **Los pasos van del más barato al más caro y se corta en la primera falla.** Si los
   acentos están rotos, no tiene sentido esperar la compilación —que tarda ocho minutos— para
   enterarse.
3. **No se saltea un paso para que dé verde.** Si un control molesta, se arregla lo que
   marca; no se lo saca. Sacarlo es exactamente cómo se llegó a "cero errores" con la app
   rota.
4. **Lo que le falta hoy se le suma adentro, no al lado**: el recorrido de las 348 pantallas
   mirando de verdad, y las trece pruebas que terminan el trabajo
   (`docs/ordenes/15-las-pruebas-que-terminan-el-trabajo.md`). **Cuando estén, entran acá.**

**Reemplaza a `/sano` como control de publicación.** `/sano` sigue sirviendo para mirar el
estado mientras se trabaja; **el que decide si se publica es éste**, porque devuelve un
resultado y no una opinión.

## Cómo se verifica que la app está sana

El orden que funciona, y que ya detectó fallas reales:

1. `npx tsc --noEmit` — cero errores.
2. `npx jest --silent` — todas en verde.
3. `npm run build` — tiene que terminar bien.
4. `npm run check:acentos` — sin acentos rotos.
5. `npm run test:rules` — la seguridad de la base.
6. **`npm run test:e2e` — las pruebas de navegador.** Es el único control que ve
   lo que ve el usuario, y **estuvo escrito y sin correr durante meses**. Todo lo
   que se nos escapó —el píxel que no existía, los carteles que decían
   "conectado" sin estarlo, las tareas que no corrían— es de la clase que **sólo
   se ve abriendo la aplicación**.

### Por qué nadie las corría, y cómo se corren ahora

Eran 596 pruebas y **la tanda entera no terminaba nunca**, por dos motivos que ya
están arreglados:

- **Arrancaba en modo lento**, recompilando cada pantalla al visitarla. Ahora
  `npm run test:e2e` usa la versión compilada. El modo lento quedó como
  `test:e2e:lento`, para depurar.
- **El navegador que espera Playwright puede no coincidir** con el instalado. Se
  ubica con `find /opt/pw-browsers -maxdepth 3 -name chrome` y se pasa en
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. **Nunca `playwright install`.**

### Las dos trampas que dan fallas inventadas

1. **Un servidor de prueba viejo ocupando el puerto 3100.** Da `EADDRINUSE` y las
   pruebas corren contra una versión anterior. Pasó: una falla que parecía que el
   prospecto no podía cerrar la compra, y era eso. **Antes de creerle a una falla,
   reiniciar el servidor y repetir sólo esa prueba.**
2. **Correr la tanda mientras algo más compila.** Se borran los archivos entre
   ellas.

### Lo que la corrida deja escrito y NO se commitea

Al correr, la app escribe datos: el contador de gasto de inteligencia artificial,
el historial de redes del día, y **un prospecto de prueba en la lista de
contactos**. Están ignorados, pero **mirá `git status` antes de subir**: si aparece
un dato que no escribiste vos, es de la corrida.

## Continuidad entre chats (leer esto primero, siempre)

El dueño no tiene que contar de nuevo en qué se estaba trabajando cada vez que
abre un chat. Para eso hay dos archivos, y se usan distinto:

- **`ESTADO-ACTUAL.md`** — la hoja de traspaso. Corta (máximo 40 líneas) y se
  **pisa**, no se acumula. Dice en qué se está trabajando, en qué rama, qué quedó
  a medias y qué sigue. **Se lee entera al empezar cualquier sesión.** En las
  sesiones web se imprime sola al arrancar.
- **`ESTADO-AUDITORIA.md`** — el histórico completo. Es largo y caro de leer: se
  abre sólo cuando hace falta buscar algo viejo, nunca de rutina.

Al terminar una tanda, reescribir `ESTADO-ACTUAL.md` con el comando `/aca-quede`.
Una sesión que cierra sin dejar el traspaso hace que la siguiente arranque a
ciegas y gaste el doble.

## El contador de Codex: `npm run "codex?"` (2 de octubre de 2026)

Pedido del dueño: *"un mecanismo que un día llegue a decirme Codex no encontró errores"*. La app
está partida en 14 áreas (`docs/codex/areas.json`); Codex revisa **una área por vez** con el
formato de `docs/codex/COMO-REVISA-CODEX.md`. Con cero hallazgos, Claude la marca `limpia` con el
commit; con hallazgos, se arreglan y Codex vuelve a mirar **sólo esa área**. Si el código de una
área limpia cambia, vuelve sola a revisarse. **Cuando llega un reporte de Codex, se actualiza ese
archivo en la misma tanda.** Las mejoras y decisiones del dueño no son hallazgos.

## Se programa entre tres: Codex, Gemini y Claude

El dueño trabaja con las tres a la vez sobre el mismo repositorio. De ahí salen
las reglas que más importan:

- **Nunca dos tareas en la misma rama.** Cada una arranca desde la versión
  principal actualizada, con rama nueva y nombre descriptivo.
- **Antes de empezar, mirar qué propuestas de cambio están abiertas.** Si la de
  la rama actual ya se cerró o fusionó, está prohibido seguir subiendo ahí:
  rama nueva y propuesta nueva.
- **Después de fusionar varias propuestas que tocan los mismos archivos, correr
  la verificación completa de nuevo.** Ya pasó: dos propuestas protegieron el
  archivo de facturas de maneras distintas, al fusionarse quedaron las dos
  aplicadas encima y la pantalla quedaba colgada al guardar una factura.
- **La hoja de traspaso es de las tres**, no de una sola. Lo mismo vale para las
  reglas compartidas de `AGENTS.md`.
- Ninguna IA fusiona propuestas por su cuenta: se dejan abiertas para el dueño.

## Atajos ya configurados (usarlos, no rehacerlos)

- **`/sano`** — corre los cinco controles de salud en el orden correcto y avisa
  el resultado en criollo. No hace falta recordar la secuencia.
- **`/vende`** — mira una pantalla, un texto o algo nuevo con ojo de vendedor.
  **Toda la app vende**, no sólo el módulo comercial: se usa antes de dar por
  terminada cualquier pantalla que vea un cliente o un invitado.
- **`/aca-quede`** — reescribe la hoja de traspaso al cerrar la sesión.
- **Ayudantes económicos ya definidos**, con las reglas del proyecto adentro (no
  hay que explicárselas cada vez): `ak-buscador` para ubicar dónde vive algo,
  `ak-auditor` para revisar un área, `ak-inventario` para listas y conteos. Los
  tres son de sólo lectura y arrancan por el mapa del código.
- En las sesiones web, el navegador de pruebas se ubica solo al arrancar: no hace
  falta buscarlo a mano.
