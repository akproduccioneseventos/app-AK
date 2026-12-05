# Cómo se audita de ahora en más

**Orden del dueño, 20 de agosto de 2026.** El método viejo falló y hay que
cambiarlo. Este archivo reemplaza cualquier instrucción anterior sobre cómo
auditar.

## Por qué se cambia

La app estuvo declarada "terminada" y en un solo día aparecieron seis cosas rotas.
**Todas tenían exactamente la misma forma:**

- Escritas.
- Compilando.
- Con pruebas en verde.
- **Y sin producir nada en el mundo real.**

Cuatro tareas automáticas —el blog, el guardado diario de los números de las
redes, la publicación de posteos programados y los recordatorios de cuota
vencida— **no las disparaba nadie**. Ninguna corrió nunca. El archivo de las notas
del blog estaba mal escrito y no se podía leer. Las notas daban "no encontrada" al
abrirlas. Los frenos de gasto no frenaban porque contaban por un dato que escribe
el visitante.

**Ninguna auditoría lo agarró, y el motivo es uno solo:** preguntaban *"¿está
programado?"* y la respuesta era sí.

> **La pregunta vieja era "¿está escrito?". La pregunta nueva es "¿pasó de
> verdad?".**

## Las cuatro preguntas nuevas

Cada una es **mecánica**: se contesta contando, no leyendo con criterio. Ninguna
admite una opinión como respuesta. Ése es el punto: los ayudantes opinando dieron
70% de falsas alarmas; las cuentas mecánicas, 100% de aciertos.

### 1. ¿Dejó rastro?

Para **cada cosa que la app promete hacer sola**: cuándo fue la última vez que
pasó de verdad.

- La respuesta sale de un dato guardado, no de leer el código.
- **"Nunca" es una falla**, por más lindo que esté escrito.
- **"Hace más tiempo que su intervalo" también es una falla.**

Vive en `src/lib/automatico/tareas-automaticas.ts`. Una prueba recorre
`src/app/api/cron/` y falla si aparece una tarea sin declarar o que no deje
constancia al terminar.

### 2. ¿Alguien lo llama?

Para cada componente, cada acción y cada pantalla: **contar cuántos archivos lo
usan**. Cero es un hallazgo.

- Un componente que nadie importa es trabajo pago que nadie ve.
- Una pantalla a la que no lleva ningún enlace no existe para el usuario. **Ya
  aparecieron cinco así.**
- Una tarea que nadie dispara no corre. **Ya aparecieron cuatro así.**

### 3. ¿Necesita algo que hoy no está?

Para cada conexión con una plataforma de afuera: **qué necesita para funcionar, y
qué hace exactamente si eso falta**.

Hay dos respuestas posibles y una es grave:

- **Avisa que falta.** Correcto.
- **Simula y devuelve datos de ejemplo como si fueran reales.** **Eso es una
  falla, y de las peores**, porque el dueño ve una pantalla que funciona y cree
  que está resuelto. Ya pasó con los números del panel de redes y con el cartel de
  "ficha verificada" de Google.

### 4. ¿Lo que dice la pantalla existe en el código?

Tomar las frases que **ve el usuario** —"se envía solo", "se guarda
automáticamente", "todos los días", "te avisamos"— y buscar la función que lo
cumple y quién la llama.

**Una promesa en pantalla sin nadie que la cumpla es una mentira al cliente**, y
no la agarra ninguna prueba de tipos ni de compilación.

### 5. ¿El visitante lo ve?

No alcanza con que exista, que alguien lo llame y que diga la verdad. Hay que abrir
la página en un navegador de verdad, en un celular, y mirar. Todo lo que se encontró
en la web pública el 26 de agosto —el pie que no aparece, las páginas sin título, la
ficha con una dirección que no existe— **pasaba las otras cuatro preguntas**.

## Cómo se corre

- **Las cuatro pasadas van a los ayudantes económicos**, en paralelo y en segundo
  plano. Son conteos: no hace falta criterio para hacerlos.
- **El pedido a cada ayudante dice "contá y listá", nunca "revisá si está bien".**
  En cuanto se les pide criterio, inventan.
- **Cada hallazgo viene con archivo y línea, o no se reporta.**
- **El modelo principal confirma antes de tocar nada.** De diez hallazgos
  reportados por un ayudante, nueve fueron falsa alarma una vez.

## Lo que NO se hace

- **No se lanzan auditorías generales "a ver qué aparece".** Esto no las
  reemplaza: se corre cuando el dueño lo pide, o cuando algo falló de verdad.
- **No se reporta como pendiente algo que funciona y se ve bien.**
- **No se afloja un control cuando falla.** Si una de las pruebas que corren solas
  se pone en rojo, se arregla lo que señala; no se cambia la prueba para que pase.

---

## La quinta pregunta: ¿alguien lo publica? (22 de agosto de 2026)

Las cuatro preguntas de arriba nacieron de encontrar cosas escritas que no
producían nada. **El 22 de agosto la misma falla apareció tres veces en un día**, y
las tres pasaron los cuatro controles: tipos en cero, pruebas en verde, compila.

1. **El despertador llamaba a una puerta que no existe** — `/api/cron/despachador`
   contra `/api/cron-despachador`. Una barra donde iba un guión.
2. **La auditoría de títulos leía una copia de sí misma** — la lista estaba escrita
   dos veces y la pantalla usaba una, la auditoría la otra.
3. **El despertador no lo publica nadie** — el despliegue sube el sitio y deja la
   tarea programada sin subir. El código está, y no corre.

**La pregunta que hay que agregar, y va antes de dar algo por terminado:**

> **¿Esto llega hasta donde tiene que llegar, o se queda en el repositorio?**

En concreto, tres chequeos que no cuestan nada y que ningún control automático
hacía:

- **Cuando algo llama a otra cosa por su nombre escrito** (una dirección, una ruta,
  el nombre de un modelo), **verificar que ese nombre exista de verdad.** No que
  compile: que exista.
- **Cuando algo tiene que correr solo**, verificar que **algo lo dispare** y que
  eso esté publicado. Una tarea programada que no se despliega es una tarea que no
  existe.
- **Cuando algo lee datos para auditarlos**, contar **cuántas veces está definida
  esa fuente**. Si hay dos copias, la auditoría se está mirando al espejo.

**Y la regla que resume todo, que quedó del día:**

> **Compilar no es andar.** Y una prueba nueva no vale hasta verla en rojo: antes
> de darla por buena, romper a propósito lo que tiene que detectar.


## La quinta pregunta: ¿el dato LLEGA? (27 de agosto de 2026)

**El dueño lo preguntó así:** *"es increíble que después de tantas auditorías te enfocás en
la fotocabina y no funciona. ¿Habría alguna manera de que no pasara? Las auditorías son para
eso y fallan siempre."*

**Tenía razón, y la explicación no es que fallen: es que no preguntan esto.**

Las cuatro preguntas de arriba son sobre el código: ¿existe?, ¿alguien lo llama?, ¿le falta
algo?, ¿la pantalla dice la verdad? **La fotocabina pasa las cuatro** —existe, se llama,
tiene datos, no miente— y el recuerdo igual sale con el fondo pelado.

### Los tres casos del mismo día, con la misma forma exacta

- `componerTiraDeFotos` **sabe recibir** `imagenFondoUrl` → la fotocabina nunca se lo manda.
- `HeroSection` **sabe recibir** `backgroundVideoUrl` → ninguna página le mandaba uno.
- `puedeComprometer` **sabía recibir** `tipo` → los que la llamaban no se lo mandaban, y la
  prohibición de encender campañas quedaba salteada **en silencio**.

Siempre lo mismo: **el que recibe está preparado y el que envía nunca manda.** Eso compila,
pasa las pruebas, no rompe nada, y **no produce nada**.

### La regla exacta, para que se pueda automatizar

Es más fina de lo que parece, y el primer intento de detectarla falló justamente por no
afinarla. **No** es "un campo que nadie escribe en ningún lado" —así da cientos de falsas
alarmas y encima se le escapa el caso de la fotocabina, porque ese campo sí se escribe en
otro lado, en la invitación—.

**Es esto:**

> Una función acepta un parámetro **opcional**, y **ninguna de las llamadas a ESA función**
> se lo pasa.

Per función, no por texto global. Ahí `imagenFondoUrl` salta: `componerTiraDeFotos` tiene
una sola llamada y no lo manda. `backgroundVideoUrl` salta: cero llamadas lo mandaban.
`tipo` saltaba: tres llamadas y ninguna lo mandaba.

### Y el corolario, que es la mitad del valor

**Si un parámetro protege plata o permisos, no alcanza con detectarlo: hay que volverlo
obligatorio.** Cuando el `tipo` del freno de gasto pasó de opcional a obligatorio, apareció
al instante un tercer lugar que lo salteaba y que revisando a ojo no se veía. **Un control
que se puede omitir, se omite.**

### El primer intento falló, y queda anotado para no repetirlo

Se escribió un detector que contaba, en todo el código, cuántas veces se escribía cada campo
opcional. Dio **210 hallazgos**; de tres revisados a mano, **dos eran falsa alarma**, y **no
encontraba el caso de la fotocabina**. Se descartó. **El que sirve es el de arriba: por
función y por llamada, no por texto suelto.**


## La sexta pregunta, y la que de verdad cierra el circulo: ¿la prueba TERMINA EL TRABAJO?

**El dueño insistió:** *"¿hay alguna manera de revisar toda la app con un mecanismo de uso,
no sé el término, para que no sigan fallando las auditorías?"*

**El término es prueba de punta a punta**: la máquina abre la app y la usa como una persona.
**Y ya existe:** 21 archivos, 61 pruebas, en `tests/e2e/`. **Y sí tocan la fotocabina.**

**Entonces por qué se les escapó el fondo pelado.** Esto es lo que comprueban hoy las
pruebas de la fotocabina, textual:

- que la pantalla conteste sin error (`status < 400`)
- que no diga "no autorizado"
- que haya **un botón visible**
- que haya **un video en pantalla**

**Nunca se sacan la foto. Nunca miran la tira que sale.**

Por eso el fondo pelado pasó por delante de la auditoría, de las 2250 pruebas y de la prueba
de uso sin que ninguna lo viera: **todas confirman que la pantalla ABRE; ninguna confirma que
el resultado esté BIEN.** Es lo mismo que pasó con el pie de página de la web: existía,
alguien lo llamaba, y el visitante no lo veía.

### La regla, y es corta

> **Por cada cosa para la que sirve la app, una prueba que llegue hasta el final y mire el
> resultado** — no que la pantalla abrió.

Para la fotocabina: sacarse la tanda de tres y comprobar que **la tira tiene el fondo de la
fiesta y el nombre del homenajeado**. Para el simulador: llegar al presupuesto y comprobar
**el número**. Para la entrada: entrar de verdad y comprobar que **se llegó adentro**.

**Una sola de estas por módulo vale más que veinte que abren pantallas.** Son más lentas de
escribir y más lentas de correr, y por eso nadie las hace. Son las únicas que habrían
encontrado los tres problemas de hoy.

### Cómo saber si una prueba termina el trabajo

Miralo por lo que comprueba al final:

- Si comprueba que **algo es visible**, que **hay un botón** o que **la pantalla no dio
  error** → sólo confirma que abrió. **No cuenta.**
- Si comprueba **un texto, un número o una imagen que la app produjo** → esa sí.


---

## Estas preguntas ya no se hacen a mano (28 de agosto de 2026)

Las preguntas 2 (¿alguien lo llama?) y 6 (¿la prueba termina el trabajo?) las contesta
ahora una maquina, y **frena** en vez de informar:

```
npm run lo-que-se-dijo         # lo que cambia. Es paso de la puerta y del filtro.
npm run lo-que-se-dijo:todo    # la app entera. Informa, no frena.
```

**Que no cuenta como prueba, y es lo que hay que recordar:** la prueba que recorre las 348
pantallas de corrido **no prueba ninguna**. Solo mira que abran. Por ahi se colo la
fotocabina rota, con la auditoria en verde.

---

## La septima pregunta: ¿QUE PASA CUANDO FALLA, Y QUE PASA SI SON DOS A LA VEZ? (8 de septiembre de 2026)

**Esta pregunta falta desde el principio, y por eso se escaparon cinco defectos contables.**
Los encontro Codex y eran todos ciertos: un cobro que desaparecia, una cuota anunciada como
cobrada sin guardarse, una conciliacion que fallaba en silencio, un flujo de caja en cero falso,
y las facturas de la empresa legibles por cualquiera del equipo.

**Por que las preguntas anteriores no los agarraban.** Las seis miran el camino en que todo sale
bien: ¿esta escrito?, ¿alguien lo llama?, ¿deja rastro?, ¿el dato llega?, ¿la prueba termina el
trabajo? **Los cinco defectos pasaban las seis.** El codigo estaba escrito, lo llamaban, dejaba
rastro, tenia pruebas y las pruebas daban verde. **Todos vivian en el camino de al lado: el que
se recorre cuando algo falla, o cuando dos personas hacen lo mismo al mismo tiempo.**

Las dos mitades, y las dos se preguntan sobre cada cosa que toca plata:

**a) ¿Que pasa cuando el guardado falla?** No alcanza con que exista el `try`. Hay que ver
**quien mira el resultado**. En esta app varias funciones de guardado **devuelven** el error en
vez de tirarlo: si el que llama no lo mira, la app contesta que salio bien y no guardo nada. Y lo
mas caro no es el dato perdido: es **lo que sale para afuera igual** —el mail al cliente
diciendo que su cuota quedo paga—.

**b) ¿Que pasa si dos personas lo hacen al mismo tiempo?** Cualquier cosa que **lea, calcule y
despues guarde la lista entera** pierde una de las dos operaciones. El turno -el candado- no
alcanza si la lectura quedo afuera: el segundo guarda su copia vieja encima del primero. La
pregunta concreta es: **¿la lectura esta adentro del mismo turno que el guardado?**

**Y una tercera, que es la misma familia:** ¿un cero en pantalla puede significar "no se pudo
leer"? Si la respuesta es si, la pantalla esta mintiendo, porque cero y "no hay datos" se ven
igual.

**Donde se aplica primero:** cobros, cuotas, facturas, presupuestos y sueldos. Ahi un "dijo que
si y no paso nada" es plata.

**Y el corolario, que es lo que de verdad fallo:** *"la app esta terminada"* significa que no se
sale a buscar problemas de gusto. **No significa que un area ya mirada quede mirada para
siempre con las preguntas viejas.** Cuando se agrega una pregunta nueva al metodo, **se vuelve a
pasar lo que toca plata**, aunque ya se haya auditado. Eso no es auditar por auditar: es que la
pregunta no existia cuando se miro.

---

## La octava pregunta: ¿EL SERVIDOR SE LO MANDÓ? (9 de septiembre de 2026)

**Salió de un hallazgo de Codex que yo no vi**, y la anoto acá porque la pregunta que me faltaba
era de fondo, no un descuido.

**Qué pasó.** Al portal del cliente se le mandaba **el itinerario completo de la fiesta**: los
momentos que el equipo marca como internos y las notas internas de cada uno. Una de las dos
pantallas del portal los mostraba tal cual. La otra **los escondía**, y por eso parecía que estaba
bien.

**Por qué mi método no lo agarró.** Yo comprobaba lo que la pantalla muestra. Nunca me pregunté
**qué le manda el servidor al navegador**. Y ahí está el error de fondo:

> **Esconder algo que ya se mandó no es esconderlo.** El dato ya está en la computadora del
> cliente: cualquiera que sepa mirar lo ve, y la próxima pantalla que alguien escriba lo va a
> mostrar sin querer, porque está ahí.

**La pregunta, y dónde se aplica.** En todo lo que sale hacia afuera —el portal del cliente, la
invitación del invitado, la página pública del evento, la galería, cualquier respuesta que llega a
un navegador que no es del equipo— la pregunta no es *"¿la pantalla lo muestra?"*. Es:

1. **¿Qué campos salen del servidor?** Se mira la función que arma lo que se manda, no la pantalla.
2. **¿Sale algo que el de afuera no tiene por qué tener?** Notas internas, nombres del personal,
   costos, teléfonos de otros invitados, estados internos, claves de acceso.
3. **¿Se filtra en el servidor o recién en la pantalla?** Si es lo segundo, está mal: **la pantalla
   es la segunda barrera, no la primera.**

**Y el detalle que se repite:** cuando falta el texto pensado para el de afuera, es muy común que
el código use **el texto interno como reemplazo**. Ahí es donde una anotación del equipo termina
leyéndola el cliente. Si no hay texto para mostrar, va sin texto.

**Qué se hace al agregar esta pregunta:** se vuelve a pasar con ella **todo lo que proyecta datos
hacia un cliente o un invitado**, aunque ya estuviera auditado.

## La novena pregunta: ¿PUEDE TERMINAR A MEDIAS Y DECIR QUE TERMINO? (16 de septiembre de 2026)

**Salio de tres defectos de respaldos que encontro Codex**, y los tres pasaban las siete
preguntas anteriores: estaban escritos, alguien los llamaba, dejaban rastro, tenian prueba en
verde y **no fallaban**. Salian a medias y terminaban bien.

- Una copia a la que no se le pudo leer una parte se guardaba **marcada como completa**, y la
  rotacion borraba una copia vieja que si estaba entera.
- Una restauracion que dejaba archivos afuera anunciaba **"Restauracion Completa"** y recargaba
  la pantalla, tapando el aviso.

**La pregunta, y donde se aplica primero:** en todo lo que recorre una lista y sigue despues de
un tropiezo —respaldos, restauraciones, importaciones, envios en tanda, sincronizaciones—, hay
que buscar el **camino del medio**: ni todo ni nada.

Tres cosas que tiene que cumplir cualquiera de esos:

1. **Lo que salio a medias no dice que salio.** El resultado distingue completo, parcial y
   fallido, y el parcial **nombra lo que falto**.
2. **Lo que salio a medias no pisa ni borra lo anterior.** Es lo que convierte un aviso molesto
   en una perdida de datos.
3. **El aviso se puede leer.** Nada de recargar la pantalla arriba del cartel.

## La decima pregunta: ¿DE CUANTAS FORMAS PUEDE VENIR MAL ESTE DATO, Y CUAL NO HACE RUIDO? (17 de septiembre de 2026)

**Salio de dos arreglos mios que Codex tuvo que volver a encontrar al dia siguiente.** Los dos
tapaban el caso que me habian reportado y dejaban abierto el de al lado:

- El respaldo frenaba cuando la lectura **tiraba un error**. Pero leer en esta app casi nunca tira
  error: cuando la base no contesta, **devuelve la lista vacia** para no romper la pantalla. El
  respaldo seguia guardando cero datos, marcado como copia completa.
- El reporte ya comparaba dias en vez de horas, pero tomaba el dia **tal cual venia escrito**, y
  los cobros vienen con hora de Greenwich. Los de la noche del ultimo dia seguian afuera.

**La forma del defecto es siempre la misma:** un dato puede venir mal de varias maneras, y **la
que hace ruido se arregla; la que se calla queda**. La excepcion se ve; la lista vacia no. La
fecha rota se ve; la fecha corrida tres horas no.

**Como se hace la pregunta, sobre lo que uno acaba de tocar:**

1. **Listar las formas en que ese dato puede venir mal**, no la que se reporto: vacio, nulo, con
   zona horaria, sin zona, a medias, duplicado, viejo.
2. **Marcar cual de esas NO hace ruido** —no tira error, no deja rastro, sale en verde—. Esa es la
   que hay que probar primero.
3. **Un arreglo se prueba con el dato entrando por la otra puerta**, no repitiendo el caso que lo
   origino. Si la unica prueba nueva es la del caso reportado, el arreglo esta a medias.

**Se aplica primero a lo que toca plata**, y **antes que nada a verificar un arreglo propio**: es
exactamente ahi donde se escaparon los dos.

## La once pregunta: ESTO LO PUEDE MANDAR CUALQUIERA, ¿QUE CAMPOS SE COPIAN SIN MIRAR? (17 de septiembre de 2026)

**Salio de la encuesta post fiesta, que encontro Codex.** La app es casi toda con sesion, asi que
la costumbre es confiar en lo que llega. Pero hay unas pocas puertas abiertas al publico —la
encuesta, la confirmacion de asistencia, el buzon de recuerdos, el muro de fotos— y ahi lo que
llega **no lo manda la pantalla necesariamente**.

En la encuesta se guardaba lo que llegaba **tal cual**, con un copiado entero. Con eso entraba una
nota de 99 —que ensucia los promedios del panel— y, peor, un campo interno que marca "a este
cliente ya se le pidio la resena en Google": mandandolo, **la resena no se pide nunca mas**.

**Como se hace la pregunta, sobre cualquier cosa que conteste alguien sin cuenta:**

1. **Buscar el copiado entero** —`...loQueLlego`— en lo que se guarda. Ahi entra todo lo que
   manden.
2. **Listar que campos son del que contesta y cuales son de la app.** Los de la app —marcas de
   "ya se hizo", identificadores, estados— **no pueden venir de afuera nunca**.
3. **Preguntar por cada numero: ¿que pasa si viene 99, -5 o con coma?** Si el panel lo muestra o
   lo promedia, tiene que rechazarse, no acomodarse.
4. **Y lo de siempre en estas puertas:** si dos personas contestan al mismo tiempo, ¿se pierde
   una? La lectura va adentro del turno.

## Las cuatro preguntas de la forma de Codex (17 de septiembre de 2026)

**Orden del dueno: "suma mas preguntas como hace Codex".** Estas cuatro no salen de un hallazgo
suelto: salen de mirar **que tienen en comun los veinticinco que encontro**. Todos pasan las
preguntas viejas —estan escritos, los llama alguien, dejan rastro, tienen prueba en verde— y
fallan igual. La forma es siempre la misma: **el camino en que todo sale bien esta mirado; el de
al lado, no.**

### La doce: ¿QUE PASA SI TOCA DOS VECES?

No es lo mismo que "dos personas a la vez". Es **una sola persona con el dedo nervioso o la senal
lenta**: aprieta "Enviar", no ve respuesta, aprieta de nuevo.

- ¿Se cobra dos veces, se manda el mensaje dos veces, se genera la imagen dos veces —que se paga—?
- ¿El boton se apaga mientras trabaja, y se vuelve a prender **pase lo que pase**?
- ¿La segunda vez se guarda un registro repetido que despues alguien tiene que limpiar a mano?

### La trece: ¿ESTE CALCULO USA LA HORA DE URUGUAY?

El servidor trabaja en hora de Greenwich; el negocio, en hora de Salto. **Tres horas de
diferencia alcanzan para que un cobro de la noche caiga en el mes siguiente.**

- Todo lo que corte por dia, mes o semana —reportes, cierres, vencimientos de cuota,
  recordatorios, "lo de hoy"— se pregunta **en que hora esta cortando**.
- Una fecha guardada con `Z` al final **no es el dia que dice**: es tres horas mas tarde que aca.

### La catorce: ¿QUE VE EL QUE ADIVINA EL ENLACE?

Varias pantallas se abren sin cuenta a proposito —la invitacion, el album, la encuesta, el muro—.
La pregunta no es si esta bien que sean publicas: es **que trae de mas la que se abre**.

- ¿Viene pegado algo interno: el presupuesto, el telefono del cliente, la lista del personal, el
  itinerario de la empresa?
- Y la otra mitad: lo que **manda** el que no tiene cuenta, ¿se copia entero? Ahi entran los
  campos internos. (Es la pregunta once, y van juntas: lo que sale y lo que entra.)

### La quince: ¿QUE PASA CUANDO LA LISTA SE HACE LARGA?

La app guarda listas enteras en un solo lugar: cada cambio lee todo y escribe todo. Con veinte
fiestas anda. **La pregunta es con mil.**

- ¿Se escribe la lista completa para cambiar un renglon? Eso es lo que hace que dos guardados se
  pisen, y lo que un dia no entra mas.
- ¿La pantalla los trae todos para mostrar diez?

**Como se usan estas cuatro:** igual que las once anteriores, **sobre lo que uno acaba de tocar**,
antes de decir "terminé". No son una auditoria general: eso sigue prohibido.

## La dieciseis: EL CAMPO QUE ESTE CONTROL COMPARA, ¿EXISTE EN EL DATO QUE LE LLEGA? (18 de septiembre de 2026)

**Salio del borrado de equipos, que encontro Codex.** El control que impide borrar un equipo
asignado comparaba `item.id` y `item.activoId`. **Ninguno de los dos existe** en la lista de
carga: ahi el equipo del catalogo se guarda en `origenId`. La comparacion nunca acertaba, asi que
el control decia siempre "no esta asignado".

**Lo peligroso es que se ve igual que uno que funciona**: esta escrito, lo llama alguien, deja
rastro y tiene prueba en verde. Solo falla cuando importa.

**Como se hace la pregunta:**

1. En todo control de "no se puede borrar", "ya esta usado" o "no se puede duplicar", **abrir el
   tipo del dato que le llega** y confirmar que el campo comparado existe ahi.
2. Ojo con `(item as any).loQueSea`: eso apaga al revisor de tipos, que es justo quien avisaria.
3. **Probar el control con el dato de verdad**, no con uno armado a mano en la prueba con los
   campos que el control espera. Si la prueba construye el dato a medida, la comparacion siempre
   acierta y no se prueba nada.


## Cuatro estados, no dos: lo propuso Codex el 19 de septiembre de 2026

Hasta ahora una cosa estaba "hecha" o "no hecha", y ahí se escondía el problema: **una prueba
aislada no es lo mismo que el recorrido real, y ninguna de las dos es lo mismo que verlo andar
publicado.** Cuando todo se anota igual, una aprobación termina cubriendo más de lo que de verdad
se comprobó.

**De ahora en adelante, cada arreglo se anota en uno de cuatro estados:**

1. **Programado** — el código está escrito.
2. **Probado suelto** — hay una prueba que **falla antes del arreglo y pasa después**. Esa es la
   única prueba que vale: si no se la vio en rojo, no prueba nada.
3. **Probado de punta a punta** — se recorrió la pantalla de verdad y **se miró lo que quedó
   guardado**, no sólo lo que dijo el cartel.
4. **Visto andando publicado** — alguien lo usó en la app de verdad.

**Y la regla que va con eso:** al contar un arreglo, se dice en qué estado está. Decir "arreglado"
sin aclarar que es el estado 2 es exactamente la forma en que esta app engañó a todo el mundo
durante meses.


## LA MATRIZ DE DIEZ ESCENARIOS (la trajo Codex el 19 de septiembre de 2026, y reemplaza a la lista larga)

**Las dieciséis preguntas funcionaban, pero son una lista larga y se leen de arriba abajo.** Esto
es mejor: **diez escenarios, y se eligen según lo que el cambio puede perder** —datos, plata,
acceso o confianza—. No se corren los diez en cada botón.

| Escenario | Cómo provocarlo | Qué mirar |
| --- | --- | --- |
| Normal | Datos válidos de verdad | Que el resultado **quede guardado**, no sólo que salga el cartel |
| Vacío y límite | 0, 1, el máximo, el máximo más uno | Que la pantalla y el servidor digan **el mismo límite**, y que un vacío a propósito no se rellene con ejemplos |
| Falla antes | Que falle la lectura o el primer guardado | Que no escriba encima ni anuncie éxito |
| Falla a medias | Que falle el segundo guardado | Que diga **qué quedó hecho** y qué no |
| Reintento | Repetir el mismo pedido después de un fallo | Que **no duplique** ni cobre dos veces |
| Dos operadores | Los dos leen, después los dos escriben | Que se conserven los dos cambios, o que uno sea rechazado con un motivo claro |
| Respuestas cruzadas | Demorar la primera, que llegue la segunda, y recién ahí soltar la primera | Que **el estado nuevo no retroceda** |
| Pantalla vieja | Que otro reserve o borre antes del clic | Que no confirme algo que ya no existe |
| Servicio de afuera | Que tarde, rechace o quede pendiente | Sin falso éxito ni descarga incompleta callada |
| Rol y dispositivo | Dos sesiones distintas, y en pantalla chica | Sin acceso de más ni botones que no se alcanzan |

**Dos cosas más que agregó, y son ciertas:**

- **Un total se compara contra una cuenta hecha aparte**, no contra el mismo cálculo que lo
  produjo. Si no, la prueba se da la razón sola.
- **Un turno en memoria no alcanza si la app corre en más de un servidor.** Los turnos que puso
  Claude ordenan a dos personas atendidas por la **misma** instancia. Hoy alcanza, porque el
  servidor de esta app se despierta de a uno; pero **no es lo mismo que una transacción en la
  base**, y hay que decirlo así cuando se cuenta que algo está arreglado.

## LOS CINCO NIVELES DE EVIDENCIA (no son lo mismo y no se mezclan)

1. **Mirado** — se leyó el código.
2. **Probado suelto** — una prueba que **falla antes del arreglo y pasa después**.
3. **Probado de punta a punta** — se recorrió pantalla, servidor y **lo que quedó guardado**.
4. **Probado en navegador** — se abrió la pantalla de verdad y se miró el resultado.
5. **Visto andando publicado** — alguien lo usó en la app real.

**Al cerrar, se dice qué recorridos pasaron en qué versión, y cuáles quedan.** Nunca "cero
errores en toda la app": eso es exactamente lo que ya engañó a todo el mundo una vez.

---

## Preguntas 17, 18 y 19 — las que sumó el 20 de septiembre de 2026

Las tres salieron de cosas que encontró Codex y mi método no. Van con lo de siempre: **primero
se pasan por lo que toca plata, cobros, comida y permisos**, aunque esa área ya estuviera
auditada. Que un área esté mirada no la deja mirada para siempre con las preguntas viejas.

### 17. Cada `as any` que LEE un campo, ¿lee un campo que existe?

Un `as any` apaga al revisor de tipos. Si el nombre del campo está mal —una "s" de más o de
menos— la lectura da vacío **para siempre** y nadie se entera: no hay error, no hay rojo, la
cuenta simplemente da cero.

Fue exactamente eso: el indicador de preparación leía `fiesta.planPago` en vez de
`planDePagos`. **Daba 100% de fiesta lista con el cliente debiendo una cuota.**

La comprobación es mecánica: buscar `as any)` seguido de un punto y un nombre, y por cada uno
preguntar **si ese campo existe en el tipo y si alguien lo escribe alguna vez**. Si no, esa
cuenta viene dando cero desde siempre.

### 18. Cuando se juntan cosas para sumarlas, ¿la clave incluye todo lo que las hace distintas?

La lista de compras juntaba los renglones por nombre y proveedor, **sin la unidad**. 200 g de
manteca de un plato y 2 kg de otro se sumaban como "202". Según cuál unidad quedara, se compraba
diez veces de más o la fiesta se quedaba sin comida.

La pregunta vale para toda clave armada a mano: **unidad de medida, moneda, impuesto, fecha,
fiesta.** Si falta una, el total miente y nadie lo ve, porque el número se muestra prolijo.

### 19. Si la pantalla se abre con datos en la dirección, ¿sobreviven a un rebote por el ingreso? Y si falta el dato, ¿lo dice o se queda cargando?

**Ampliada el 24/10 (Codex 345, orden 224):** el barrido viejo miró el rebote y no la condición del cargando. Se busca `isLoading || !` (y `loading || !`) antes del `return` de la ruedita en `src/app`: si la lectura terminó sin dato, esa condición gira para siempre. La rama "no encontrado" va antes que la ruedita.

Son dos mitades del mismo agujero, y las dos pasaron el mismo día:

- El portero mandaba al ingreso guardando sólo la ruta y tiraba el `?fiestaId=...`. Al volver,
  la pantalla abría **sin fiesta**.
- La lista de regalos, sin fiesta, salía de la carga **sin apagar la rueda**: giraba para
  siempre y no decía nada.

Se mira igual en toda pantalla que se abre con un dato en la dirección: **entrar sin ese dato**
y ver qué pasa. Una pantalla que se queda cargando es un error, aunque el código esté bien
escrito: el equipo la mira y cree que el sistema está pensando.

## Preguntas 20 y 21 — las que sumó el 22 de septiembre de 2026

**Las trajo Codex, sobre el calendario, y ninguna de las diecinueve anteriores las hubiera
agarrado.** Las dos son de la misma familia: no preguntan si algo funciona, preguntan
**sobre qué está funcionando**.

### 20. Si dos cosas distintas se dibujan igual, ¿la acción sabe cuál agarró?

En el calendario, una **reunión** y una **fiesta** se ven iguales, se arrastran igual y las
dos llevan el número de la fiesta. Y había **una sola acción** para las dos: arrastrar una
entrevista **reprogramaba la celebración entera y le mandaba el aviso al cliente**.

La pregunta se hace en cualquier lista, calendario o tablero donde convivan dos tipos de
cosa:

1. **¿Qué tipos de cosa entran en esta lista?** No "qué muestra": qué cosas **distintas**
   terminan dibujadas ahí.
2. **¿La acción distingue una de otra antes de tocar nada?** Si las dos comparten un
   identificador —el número de la fiesta, el del cliente—, tener el identificador **no dice
   qué se agarró**.
3. **¿Cuál es el daño de equivocarse?** Si lo que se toca es una fecha que le sale por
   correo al cliente, o plata, no alcanza con que "casi siempre" sea el tipo correcto.

**Y el corolario:** si mover una cosa todavía no está programado, **no se la deja arrastrar
y se avisa**. Dejar que se arrastre y que haga otra cosa es lo peor de los tres caminos.

### 21. Un registro roto en la lista, ¿se lleva puesta la lista entera?

Una sola fiesta con la fecha ilegible dejaba el calendario **completamente vacío**: la
conversión tiraba error, el `catch` de afuera devolvía una lista vacía, y en pantalla no se
veía ni un error — se veía **una agenda sin nada**, que es exactamente igual a no tener
fiestas.

Dónde se busca: en todo `map`, `forEach` o `for` que arme una lista para mostrar, con un
`try` **por fuera del ciclo** en vez de adentro.

1. **¿El error se aísla en el registro, o se come la lista?** Adentro del ciclo, no afuera.
2. **¿Una lista vacía por falla se distingue de una lista vacía de verdad?** Si no, la
   pantalla miente con toda tranquilidad. Es la misma forma del respaldo que guardaba cero
   fiestas como si la empresa no tuviera ninguna.
3. **¿Queda dicho cuál es el registro que hay que arreglar?** Si no, nadie lo arregla nunca.

## Preguntas 22 y 23 — las que sumó el 23 de septiembre de 2026

### 22. ¿Quién MÁS guarda la lista entera donde vive este dato?

La pregunta 8 ya preguntaba si la lectura estaba adentro del turno. No alcanza: **el turno
cuida un solo servidor**, y la app corre en varios. Y aunque la función que cobra esté
perfecta, **cualquier otra** que guarde la lista entera de presupuestos —crear uno, archivar
otro, cambiar un ítem— la escribe con la versión que leyó un rato antes: pisa el cobro que
otro anotó y **borra el presupuesto que otro creó**, porque guardar la lista borraba "lo que
no está".

Dónde se busca: `writeData(` sobre una colección (las de `FILE_TO_COLLECTION` en
`src/lib/firebase-sync.ts`) o sobre un documento que guarda una lista entera.

1. **¿Este dato lo cambia más de una función?** Si sí, las que no son dueñas del dato no lo
   pueden reescribir con una lista vieja. Plata: `los-cobros-no-se-pisan.ts`.
2. **¿Guardar la lista puede borrar lo que otro creó?** En presupuestos y facturas ya no
   (`COLECCIONES_QUE_NO_SE_BORRAN_POR_OMISION`): se borra explícito.
3. **¿El cambio se hace sobre el dato leído EN ESE MOMENTO?** `mutateDataItem` para un
   registro, `mutateGenericJsonArray` para una lista guardada en un solo documento.

### 23. Lo que llega del invitado o del operador, ¿se comprueba que sea DE ESTA fiesta?

Un invitado votaba las veces que quisiera porque su enlace llegaba y nadie lo miraba; un
operador de otra fiesta cerraba votaciones de ésta porque la acción pedía "tener sesión" y
no "estar asignado a esta fiesta"; un invitado pedía tragos a nombre de otro.

1. **¿El identificador del invitado viene con su enlace, y se compara?** Sin enlace, el
   identificador no prueba nada.
2. **¿La acción del equipo pide permiso POR FIESTA** (`requireEventPermission`) y no sólo
   sesión?
3. **¿Repetir la misma operación la cuenta dos veces?** Un identificador fijo por operación
   (el pedido, la captura, el uso del cupón) la vuelve inofensiva.


## Pregunta 24 — la que sumó el 25 de septiembre de 2026

### 24. Lo que atiende al invitado, ¿llama a alguna acción que pida sesión del equipo?

La barra atendía al invitado y, adentro, llamaba a dos acciones del equipo. Para el invitado
**una tiraba error después de descontar botellas** y la otra **fallaba en silencio y devolvía
datos de fábrica**. Las dos pasaban todas las preguntas anteriores: estaban escritas, las llamaba
alguien y tenían pruebas en verde, porque las pruebas corrían con sesión.

1. **¿La función la usa alguien sin sesión?** (invitado, prospecto, estación con permiso).
2. **¿Adentro llama a una función exportada de `src/app/actions/` que empieza con
   `requireAppSession`, `requirePermiso` o `verifySession`?** Si sí, para ese visitante falla.
3. **¿El error se ve, o hay un `.catch(() => valorDeFabrica)` que lo tapa?** Lo segundo es peor:
   muestra datos que no son los cargados.

El arreglo no es sacarle la guardia a la acción del equipo: es una lectura interna en `src/lib/`
(como `leer-insumos.ts` o `leer-carta-master.ts`) que sólo se llama desde el servidor.

## Pregunta 25 — la que sumó el 25 de septiembre de 2026 (Codex, BAR01)

### 25. Si el servidor se corta entre este paso y el siguiente, ¿queda algo a medias sin rastro?

La barra vaciaba la lista de botellas por devolver y después las devolvía. Pasaba la pregunta 22
(dos servidores a la vez), pero un reinicio entre los dos pasos perdía la devolución.

1. **¿Hay dos escrituras que tienen que pasar juntas?** (sacar de una lista y aplicar en otro
   lado; descontar y guardar; cobrar en la factura y en el presupuesto).
2. **¿Van en la misma transacción de la base?** Si no, un corte en el medio deja una sola hecha.
3. **Si no se pueden juntar**, ¿queda anotado ANTES lo que falta hacer, para que el próximo lo
   termine? Borrar el pendiente antes de hacerlo es perderlo.

## Pregunta 26 — la que sumó el 25 de septiembre de 2026

### 26. ¿Esta falla vive en un lugar, o en el mecanismo que usan todos?

Antes de arreglar, **contar cuántos lugares tienen la misma forma**. Si son muchos, se arregla el
mecanismo común (como `marca-de-lectura.ts` para las listas enteras) y se le pone una prueba que lo
mire directamente, en vez de ir de a uno. Arreglar de a uno lo que era una sola falla hizo que
Codex la encontrara siete veces.

## Pregunta 27 — la que sumó el 26 de septiembre de 2026 (Codex, devolución 89)

### 27. Lo que pasa a segundo plano, ¿lleva TODO su contexto, y el aviso final sale del resultado real?

Cuando algo deja de hacerse "mientras la persona espera" y pasa a hacerse "atrás", se rompen tres
cosas a la vez, y las tres se escaparon en la cabina con IA:

1. **El aviso final.** Antes el invitado veía el resultado; ahora lee un cartel. El cartel tiene
   que salir de **dónde quedó de verdad** (subido, guardado en el equipo, rechazado, perdido), no
   de que el trabajo terminó.
2. **El contexto.** El trabajo de atrás tiene que llevar **copia** de su identidad, su invitado y
   su consentimiento, fijada al empezar. Si lee el estado de la pantalla al terminar, ya es el del
   siguiente invitado.
3. **La promesa de "queda guardado".** Si se dice que la original queda a salvo, tiene que quedar
   **antes** de mandar el trabajo, en un lugar que sobreviva a recargar.

4. **La respuesta tardía.** Cuando el trabajo termina, la estación puede estar con el siguiente. El
   **servidor** tiene que comparar de qué captura es la respuesta y no aplicársela a otra; una
   comparación en la pantalla no alcanza. Y cada captura nueva tiene que tener identidad nueva, venga
   de donde venga (Codex encontró que "lista → cuenta regresiva" heredaba la del anterior).

5. **Lo que protege al trabajo, ¿depende de que siga vivo o de un reloj?** (Codex, orden 91.) Un
   plazo fijo ("tres minutos") no sabe si el trabajo terminó o se abandonó: con la IA lenta vence
   igual y se publican dos cosas. Lo que protege se **renueva mientras el trabajo vive** y se
   **reclama en una sola transacción**, así nunca lo tienen dos a la vez. Y **guardar en el equipo
   no espera a la red**: si un aviso al servidor va antes del guardado, un servidor colgado deja
   la foto sin guardar.

Al verificar: se sigue el trabajo hasta el cartel final **en cada salida**: bien, sin señal,
rechazo y sin lugar. Mirar sólo el camino que falla, como hice yo, deja pasar el cartel.

## Pregunta 28 — la que sumó el 27 de septiembre de 2026 (Codex, orden 93)

### 28. Lo que se promete, ¿se comprobó en el ÚLTIMO eslabón o en uno del medio?

Dos defectos del mismo día tenían la misma forma: la comprobación miraba un paso intermedio y lo
tomaba por el resultado.

- **"Aislado"** se comprobó mirando el ambiente del proceso. Pero el que atiende es Next, y Next
  lee solo los `.env*` de la carpeta. El último eslabón era **lo que ve Next**, no lo que le pasé.
- **"Publicada"** se anunciaba cuando la cola **reclamaba** la subida, antes de mandarla. El
  último eslabón era **la respuesta del servidor**.

Al verificar: para cada palabra que la pantalla o un informe afirma ("guardado", "publicado",
"aislado", "mandado"), se pregunta **quién es el último que lo hace de verdad** y se mira ahí. Si
lo que se mira es un paso antes, **se retiene ese último paso en la prueba** (una respuesta que no
llega, un archivo que el marco lee solo) y se comprueba que la afirmación no salga antes de tiempo.

## Pregunta 29 — la que sumó el 28 de septiembre de 2026 (Codex, recorridos de la orden 94)

### 29. Un botón que lleva a otro lado, ¿se muestra con la MISMA condición que su destino?

El portal del cliente mostraba el pendiente **"Confirmar menú"**, que lleva a la sección del menú.
Pero con el modo simple, o con el menú oculto desde los ajustes del portal, esa sección no se
dibuja: el cliente tocaba y no pasaba nada. El pendiente preguntaba "¿falta el menú?"; la sección,
"¿se muestra el menú?". Eran dos condiciones distintas para la misma cosa.

Al verificar: por cada botón, pendiente, tarjeta o aviso con enlace (`href="#…"`, `href: '#…'`,
`router.push`, `Link`), se busca **qué decide si se muestra el destino** (sección con ese `id`,
o pantalla que chequea un ajuste o un módulo) y se mira que el botón **también** lo cumpla. Si el
destino puede estar oculto, el botón se oculta con él, o lleva a otro lado que sí exista.

## Pregunta 30 — la que sumó el 28 de septiembre de 2026 (Codex, web pública)

### 30. Un enlace que lleva un dato, ¿el destino lee ESE nombre?

Las landings de bodas y quinceañeras abrían el simulador con `?tipo=boda`, y el simulador sólo
leía `eventType`. Cada uno andaba por separado; juntos, el novio que venía de un anuncio de bodas
arrancaba en "Cumpleaños". Nadie lo vio porque las pruebas del simulador lo abrían con `eventType`.

Al verificar: por cada enlace con datos en la dirección (`?algo=`), se busca en la pantalla de
destino `searchParams.get('algo')` con **ese** nombre. Y la prueba abre el destino **con el enlace
que usa la pantalla de origen**, no con uno armado a mano.

## Pregunta 31 — la que sumó el 2 de octubre de 2026 (Codex, propuesta 1248)

### 31. Al pasar un dato escrito por una persona a otro formato, ¿se pierde algo de lo que escribió?

El contrato pasaba "15/12/2026 a las 21:00" a "15 de diciembre de 2026": la hora acordada
desaparecía. Cada formateo andaba bien con el ejemplo de su comentario, que no tenía hora.

Al verificar: por cada función que toma un texto que cargó una persona (fecha, horario, nombre,
dirección, monto) y lo devuelve en otro formato, se prueba con un ejemplo que traiga **algo más**
que el caso de libro, y se mira que eso siga en la salida.

Y la de siempre, que en la 1248 no se pasó: **todo almacén nuevo que trae una entrega pasa por las
preguntas 22 y 23**, aunque la orden no lo nombre.

## Pregunta 32 — la que sumó el 2 de octubre de 2026 (Codex, área cobros)

### 32. Después de guardar, ¿qué pasa si el paso siguiente TIRA en vez de devolver un error? ¿Y el tope usa un número recortado?

La factura miraba `resultado.success` del paso al presupuesto y compensaba si era `false`, pero si
la llamada tiraba una excepción el pago quedaba guardado sin compensar, y el reintento creaba otro.
La pregunta 8 miraba el error **devuelto**; ésta mira el error **tirado**, y el reintento.

Y el tope de un pago sumaba la tolerancia a un saldo **recortado a cero**: con la factura ya
pagada, cada pago nuevo volvía a tener margen.

Al verificar: todo `await` a otro paso de plata **después** de guardar va con `try/catch` y una
salida clara; un reintento de la misma operación no crea otro registro; y un tope nunca suma
tolerancia a un `Math.max(0, …)`.


## Pregunta 33 — la que sumó el 3 de octubre de 2026 (Codex, auditoría 64, PER01)

### 33. Una función que importa una pantalla del navegador, ¿quién más la puede llamar?

`getInvitados` vivía en un archivo `'use server'`, leía la fiesta con `LECTURA_COMPLETA` y la
importaba el muro social, que es una pantalla del navegador. Eso la deja llamable desde internet
con sólo el número de la fiesta, y devolvía el teléfono y la credencial de cada invitado. Yo
miraba si la **pantalla** pedía sesión; nadie preguntaba si la **función** la pedía.

Al verificar: toda función exportada de un archivo `'use server'` que lee con `LECTURA_COMPLETA`
pide sesión o permiso **adentro**, o devuelve sólo lo que es de quien llama (el invitado con su
credencial, un número, la configuración pública). Una tarea automática o una pantalla del
servidor que necesita la lista entera la lee cruda, sin pasar por la acción.

## Pregunta 34 — la que sumó el 3 de octubre de 2026 (Codex, segunda vuelta de cobros)

### 34. Cuando una operación "ya estaba", ¿qué se contesta?

Al arreglar el reintento de un cobro puse "si ya estaba, listo". Codex encontró tres formas en que
ese "listo" mentía: otro servidor lo había guardado pero todavía no lo había pasado al
presupuesto, el reintento traía otro importe, y el aviso prometía una conciliación que hace una
persona.

Al verificar: un "ya estaba" compara **lo pedido con lo guardado** y contesta **el estado real del
paso siguiente**, leído de la base, nunca de la copia que se leyó antes de empezar.

## Pregunta 35 — la que sumó el 5 de octubre de 2026 (Codex, auditoría 66)

### 35. ¿Pide sesión, o pide el permiso del perfil que corresponde?

Diez acciones de plata, stock y personas pedían "que haya sesión" y se daban por protegidas. Pero
el personal y el operador también tienen sesión: el operador ("nada de plata") leía los cobros de
los presupuestos, el personal podía cambiar costos de insumos y operar la barra. Yo miraba si
había un control, no **cuál**.

Al verificar: para cada acción de plata, stock o datos de personas, se pregunta **qué perfil** la
usa de verdad (`PERMISOS_POR_PERFIL` en `src/lib/auth/perfiles.ts`) y se pide ese permiso; si es de
una fiesta, `requireEventPermission`, que además mira que el operador esté asignado. Si un perfil
necesita una parte, se le da esa parte (el operador ve los servicios, no los cobros).

**Y se abre la puerta de paso (auditoría 69, 6/10/2026).** Una acción que llama a una función con
nombre de permiso (`requireFiestaWriteAccess`) no está protegida hasta ver qué pide esa función por
dentro: ésa terminaba en "tiene sesión" y dejaba al personal leer y guardar la fiesta entera. Se
sigue cada puerta hasta el control real.

### 36. ¿El mismo número de plata se calcula en dos lugares? ¿Dan lo mismo?

El panel calculaba el saldo con el precio sin ajuste anual y la ficha del presupuesto con el
ajuste: con $15.000 por cobrar, el panel decía cero (Codex, auditoría 70, LEDGER01). Cada uno
estaba bien escrito; lo que nadie preguntó fue si coincidían.

Al verificar: por cada número de plata que muestra la app (saldo, cobrado, total), se busca
**dónde más se calcula** y se arma una prueba con los dos lados sobre el mismo presupuesto, con
y sin ajuste, en años distintos. Si hay una función que ya lo sabe (`getBudgetCollectibleTotal`),
los dos lados la usan.

Y la pregunta 22 vale también para lo que vive **adentro de la fiesta** (el plan de cuotas): una
pantalla que guarda la lista entera que leyó antes deshace lo que otro cobró entretanto.

### 37. ¿Los datos de la prueba tienen la forma real?

Una prueba armaba presupuestos con campos inventados —los mismos que leía el código roto— y daba
verde con el saldo en cero (revisión de plata, 6/10/2026). Al revisar una prueba: cada campo de sus
datos tiene que existir en el tipo (`src/types/`). Si no existe, la prueba copia el error en vez de
encontrarlo.

## Preguntas 38 y 39 — las que sumó el 6 de octubre de 2026 (Codex, auditoría 71)

### 38. ¿Hay una puerta general que guarde lo que otra acción cuida con más permiso?

El cobro de una cuota pedía contabilidad, pero el guardado general de la fiesta (entero o de a
partes) aceptaba el plan de pagos con sólo organización, y el portal del cliente marcaba el
contrato en papel firmado. **El permiso va en el CAMPO, no en la pantalla ni en la acción
específica**: para cada campo de plata o de contrato, buscar todas las funciones que lo pueden
escribir —sobre todo las que guardan el objeto entero o un parcial que manda el navegador— y
comprobar que todas piden lo mismo.

### 39. ¿El permiso y la comparación salen de lo que se PIDE, o de una lectura que otro puede cambiar?

La lista de compras decidía si "cambiaba un pago" comparando con una lectura hecha antes de la
operación, y después guardaba la lista que mandaba la pantalla: un pago anotado en el medio se
deshacía. **Lo que se guarda es lo pedido, casilla por casilla, sobre lo de ese momento**; el
permiso sale de qué casillas se piden cambiar; si otro cambió la misma casilla, se pide recargar.

## Pregunta 40 — la que sumó el 7 de octubre de 2026 (Codex, PR 1263)

### 40. ¿Lo que pasa adentro de una transacción sobrevive a un intento descartado?

Con dos servidores, la base **repite** la transacción si otro guardó en el medio, y descarta el
primer intento. Todo lo que el cambio anota **afuera** —un contador, una marca de "encontrado",
"actualizado" o "borrado", un renglón agregado a una lista de afuera— queda del intento
descartado si no se vuelve a poner en cero al empezar cada intento. Así la sincronización de
Instagram informaba dos reels con uno guardado, y actualizar un registro que otro acababa de
borrar decía "guardado". **Al principio del cambio, todo lo de afuera vuelve a su valor inicial**;
y adentro no va nada que no se pueda repetir (mandar un mensaje, borrar un archivo, escribir otro
documento): eso va después de la transacción, con lo del intento que quedó.

## Preguntas 41 y 42 — las que sumó el 7 de octubre de 2026 (Codex, auditoría 78)

### 41. ¿Lo que la pantalla ofrece, el servidor lo acepta? ¿Y lo que se abre sin cuenta, pide algo que exige cuenta?

El simulador mostraba platos que se armaban sólo al mostrar y el servidor no conocía: los ofrecía
y al guardar los rechazaba. Y la pantalla del presupuesto, que el cliente abre con un enlace,
pedía la ficha privada de la empresa: sin sesión se caía todo. **Para cada lista que se ofrece,
buscar dónde se valida al guardar y comprobar que salen de la misma función. Para cada pantalla
que se abre con enlace, recorrer TODO lo que pide al cargar**, no sólo el dato principal.

### 42. ¿El mismo número se cuenta con la misma unidad en todas las pantallas? ¿El campo significa lo mismo para todos los que lo leen?

El portal contaba invitaciones y el equipo personas. La fecha de la fiesta se guardaba en el
campo de las citas y la agenda la mostraba como entrevista. **Cuando dos pantallas muestran "el
mismo" número, que salga de la misma función; cuando un campo se escribe, mirar quién más lo lee
y qué cree que significa.**

## Preguntas 43 y 44 — las que sumó el 9 de octubre de 2026 (Codex, auditoría 81)

### 43. Lo que corre sin sesión, ¿lleva la llave hasta el fondo?

Una tarea del despertador pasa su guardia con la llave interna y después llama a otra función que
**vuelve a pedir sesión** (o la llama sin la llave). Desde el despertador eso falla **siempre**, y
si el error se traga con `.catch(() => [])` el resultado dice "todo al día" o "ok". Así los
recordatorios de cuota no se armaban, los de los invitados contestaban "ok" sin guardar nada, y
el parte de la mañana decía "todo al día" y lo dejaba guardado para el resto del día. **Se sigue
cada llamada de una tarea sin sesión hasta la lectura final**, y una falla de lectura no se
convierte en lista vacía: se avisa y no se guarda como resultado del día.

### 44. ¿"Cobrado" quiere decir confirmado?

Sumar los pagos del cliente sacando sólo los rechazados cuenta como cobrado lo que el cliente
**informó y nadie confirmó**. El saldo baja, la alerta de seña no sale y el recordatorio dice de
menos. **Toda suma de cobros usa `isConfirmedClientPayment`.**

## Pregunta 45 — la que sumó el 9 de octubre de 2026 (Codex, retest de la 81)

### 45. El candado que se puso, ¿lo pasan TODAS las puertas que llegan a la acción?

Se puso un reclamo para que la vuelta programada no publicara dos veces, y "publicar ahora"
llamaba a la misma función por al lado, sin reclamo: dos toques mandaban el posteo dos veces.
Y un recordatorio con id al azar se guardaba dos veces si la tarea corría dos veces el mismo día.
**Al poner un candado, se buscan todos los que llaman a la función protegida**, y el candado va
adentro de la función, no en uno de los que la llaman. Lo que se prepara por día lleva un id
estable, no uno al azar.

## Pregunta 46 — la que sumó el 9 de octubre de 2026 (Codex, auditoría 83)

### 46. Lo que hace un invitado o una estación, ¿se puede GUARDAR con su permiso?

El invitado de Bogue tenía permiso para grabar, pero el guardado pedía sesión del equipo o del
portal: se le rechazaba siempre, y la pantalla no decía nada. Igual la trivia y la pantalla en
vivo. Y la prueba de la trivia no lo veía porque reemplazaba el guardado por uno que siempre decía
que sí. **Se sigue la acción del invitado hasta el guardado**, y en la prueba el guardado de
mentira rechaza como el de verdad cuando falta el permiso.

## Pregunta 47 — la que sumó el 10 de octubre de 2026 (Codex, auditoría 86)

### 47. Lo que cambia algo para TODO el negocio, ¿pide el permiso de quien lo maneja, o sólo sesión?

El candado de la plata mira cobros y facturas. Nadie miraba los ajustes generales: el personal
podía apagar los agentes automáticos, y con la misma forma otros 32 ajustes (datos de la empresa,
WhatsApp, roles, conexiones a redes, promociones) pedían sólo sesión. **Toda acción que guarda una
configuración general se mira con el perfil "personal"**: si guarda, es un hallazgo.

## Pregunta 48 — la que sumó el 10 de octubre de 2026 (Codex, órdenes 144 y 145)

### 48. Cuando un dato puede ser "sí / no / no sé", ¿el "no sé" se trata como "no"?

La revisión automática de una foto puede decir segura, riesgosa o **no pude mirar**. El muro lo
convertía en `false` ("adulto") y rechazaba la foto, todos los videos de las estaciones y las fotos
del tótem de la barra, sin crear el posteo, mientras la pantalla anunciaba "enviada". **Se buscan los
`=== false` / `!== true` sobre un resultado que puede faltar**: el "no sé" es un tercer estado
(pendiente de revisión manual), nunca aprobado y nunca rechazado. Y se sigue la respuesta hasta la
pantalla: si un paso de adentro falló, `success: true` es mentira.

Y la hermana, de la foto negra: **al arreglar una forma en una estación, se busca la misma forma en
todas** (`drawImage(video` en `src/app` y `src/components`); lo recorre
`las-estaciones-aseguran-el-cuadro-antes-de-dibujar.test.ts`.

## Preguntas 49 a 56 — las que sumó el 12 de octubre de 2026 (Codex, órdenes 146 a 152)

Todas salieron de cosas que Codex encontró y yo no. Cada una lleva su búsqueda para barrer la app.

### 49. Lo que arranca después de un `await` y se puede cortar, ¿mira si ya lo cortaron?

La voz en vivo abría el micrófono aunque la persona ya hubiera tocado "Cortar", y diez pantallas
dejaban la cámara prendida si se salía mientras se pedía el permiso. **Después de cada `await` que
abre algo (`getUserMedia`, `new WebSocket`, un escáner), se mira una señal de cancelado; si llegó
tarde, se apaga lo que se abrió.** Barrido: `getUserMedia`, `new WebSocket`, `Ref.current = await`.

### 50. Un lector que atrapa el error, ¿distingue "no hay nada" de "no pude leer"?

Video de Vida, la galería, el muro, el portal del cliente y las fechas ocupadas del presupuesto
decían "no hay nada" cuando la base no contestaba. El defecto vivía en lectores compartidos
(`listCollectionFromFirestore`, `getSocialPosts`). **Se buscan `catch` que devuelven `[]`, `null` o
`{}` en `src/app/actions` y `src/lib`, y se sigue hasta la pantalla**: "vacío" y "falló" se muestran
distinto, y el que falló ofrece reintentar.

### 51. Lo que la app entrega para que lo lea otra máquina (un QR, un archivo), ¿lo leyó el lector real con muchos contenidos distintos?

El QR descargado pasó una prueba por caso y fallaba en 2 de 12 en celular. **Se prueba con el lector
de verdad y con cien contenidos distintos**, no con uno. Barrido: `QRCode`, `toDataURL`, `download=`.

### 52. Una regla de estilo general, ¿le cambia el lugar o el tamaño a una pantalla que la usa?

El muro a pantalla completa medía 0 px porque una regla de marca (`> * { position: relative }`)
le ganaba a `fixed`. Pasaba `toBeVisible`. **La prueba mide la caja y lo pintado
(`elementFromPoint`)**, y toda regla `> *` o de alcance general se cruza con sus consumidores que
usan `fixed`, `absolute` o `sticky`.

### 53. Lo que se saca de la compilación (`alias: false`, `externals`), ¿se probó con la primera llamada de un proceso nuevo?

La IA caía en la primera consulta de cada servidor porque un paquete anulado era un constructor que
otra biblioteca usaba. **Por cada exclusión de `next.config.js`, se busca quién usa ese módulo y qué
le pide**; si alguien lo construye, va un reemplazo inofensivo, no `false`.

### 54. En el camino de respaldo (cuando la IA o un servicio no contesta), ¿se filtra por fiesta y se sacan repetidos ANTES de cortar?

El resumen automático del agente de una fiesta mostraba pendientes de otra, y el mismo seis veces.
Barrido: `.slice(0, n)` en `src/ai` y `src/lib/agents` sobre listas que mezclan fiestas.

### 55. Al subir la versión mayor de una biblioteca de pantalla, ¿cada pantalla que la usa tiene una prueba que haga clic y cuente lo dibujado?

React 19, el calendario y el 3D cambiaron juntos; el 3D mostraba la escena sin mesas porque la
pantalla mandaba los datos con otro nombre. **"Hay un canvas" no alcanza: se cuentan las mesas, los
días, los íconos.** Barrido: el diff de `package.json` y quién importa cada biblioteca cambiada.

### 56. Un elemento flotante (barra, botón, asistente), ¿tapa un botón de acción?

La barra flotante tapaba parte de "Guardar como Presupuesto Formal". **Se comprueba con
`elementFromPoint` en el centro de cada botón principal**, en computadora y celular. Barrido:
`fixed bottom`, `sticky bottom` cruzado con los botones de guardar.

Y la ampliación de la 13 (la hora): **también las vigencias de cupones y las pantallas de ajustes**
(`new Date(`, `setHours`, `toISOString().slice` en `src/lib/cupones` y `src/app/(app)/settings`).

## Pregunta 57 — la que sumó el 12 de octubre de 2026 (Codex, orden 155)

### 57. Una ruta que entrega un ARCHIVO (`src/app/api/**/route.ts`), ¿pide el permiso del área o sólo sesión?

El candado de la plata miraba las acciones del servidor, no las rutas que bajan archivos. Cinco
rutas servían contratos, presupuestos, comprobantes y contratos laborales a cualquiera con sesión, y
el firmador genérico abría cualquier archivo guardado. **Barrido: toda ruta con `hasAppSession()` y
sin `requirePermiso`**; si lo que entrega es plata o sueldos, es un hallazgo.

## Pregunta 58 — la que sumó el 13 de octubre de 2026 (Codex, órdenes 159, 160, 161 y 162)

### 58. Si la respuesta del servidor se pierde y la persona vuelve a tocar, ¿se guarda dos veces?

Cuatro hallazgos seguidos con la misma forma: el mantenimiento con gasto, el ajuste de costos, el
configurador y el presupuesto que arma el chat. El servidor **sí guardaba**, la respuesta no llegaba
(se cortó la señal), la pantalla mostraba error y el segundo toque guardaba **otra vez**: dos gastos,
dos aumentos, dos presupuestos. La pregunta 9 (doble toque) no lo agarraba: el botón ya estaba
liberado porque la primera vuelta "falló".

**Cómo se mira:** toda acción que CREA algo (un cobro, un gasto, un presupuesto, una factura, un
recibo, una cuota, un invitado, una tarea) tiene que recibir de la pantalla **una identidad del
intento** —generada una vez por borrador y repetida en cada reintento— y el servidor, adentro de la
transacción, tiene que reconocerla y devolver lo ya creado en vez de crear otro. Un id armado en el
servidor con `Date.now()` o `Math.random()` **no sirve**: cambia en cada reintento.

**Barrido:** acciones en `src/app/actions/**` que crean con `Date.now()`, `randomUUID()` o
`Math.random()` en el servidor y sin `operationId`/`idempotencyKey`/`registroId` que venga de la
pantalla. Primero plata (cobros, gastos, facturas, recibos, señas, cuotas, sueldos, presupuestos);
después lo demás. **La prueba corta la respuesta** (la acción corre, el resultado no llega) y reintenta:
tiene que quedar uno solo.

## Preguntas 59 y 60 — las que sumó el 13 de octubre de 2026 (Codex, órdenes 157 y 158)

### 59. Un formulario que se abre de nuevo después de guardar, ¿arranca limpio? ¿Y conserva el borrador si falló?

"Nueva incidencia" se abría con el texto del caso recién guardado: la persona cargaba el siguiente
encima del anterior. **Al confirmar el guardado se limpia lo que era de ESE caso; si falló, se conserva
para reintentar; lo que se elige siempre (fiesta, responsable) queda.** Barrido: diálogos de "Nuevo …"
/ "Agregar …" (`setOpen(true)`, `DialogTrigger`) cuyo estado no se limpia en la rama de éxito.

### 60. Con un nombre o título de 80 caracteres, ¿la pantalla del celular sigue entera?

En las fichas de equipo e insumo un nombre largo empujaba "Guardar" y "Volver" fuera de la pantalla.
**Se prueba con textos largos de verdad (sin espacios también) a 390 px**: los botones se ven y se
pueden tocar. Barrido: encabezados `flex` con `h1`/`h2` que muestran un nombre cargado por el usuario
sin `min-w-0` / `break-words`.

## Pregunta 61 — la que sumó el 13 de octubre de 2026 (repaso de todo lo de Codex: devolución 76b)

### 61. Una prueba que se saltea en el celular, ¿lo hace porque alcanza con uno, o esconde que en el celular no anda?

La importación de invitados tenía `test.skip(project !== 'chromium-desktop')` y en el celular el botón
de confirmar no se podía tocar: la orden figuraba hecha. **Si la pantalla la usa un invitado, un
cliente o el personal en el celular, la prueba de su resultado corre también en `chromium-mobile`.**
Saltear vale sólo cuando el resultado no depende del tamaño (un cálculo, un ajuste compartido, algo
que se imprime desde la computadora) y el motivo lo dice. Barrido: `test.skip(testInfo.project.name`
en `tests/e2e`, cruzado con las pantallas del invitado, del cliente y del personal.

## Pregunta 62 - dependencias (Codex123, 14/10/2026)

### 62. Una dependencia parcheada, ¿deja otras copias vulnerables y sigue funcionando su consumidor real?

Un build aprobado no demuestra que desaparecieron los avisos de seguridad. Se
comparan versiones resueltas y avisos unicos, no solo el numero agregado; se
prueban los consumidores usados (PDF, ZIP, sanitizador, servidor y escena), y
se documentan las copias que siguen vulnerables. No imponer una version mayor
por override a un consumidor antiguo sin comprobar su contrato. Un import
correcto tampoco certifica una pantalla ni un proveedor externo.

## Pregunta 63 - controles accesibles (Codex125, 14/10/2026)

### 63. El nombre y la seleccion que se ven, ¿tambien los reconoce el navegador sin depender del color?

El kiosco compartido por once entradas mostraba los textos pero el selector de
fiesta y el identificador del totem no tenian nombre accesible. El rol elegido
solo se distinguia por color. Revisar labels asociados, nombre de grupos,
aria-pressed y avisos de error anunciados; probar cambio de rol y guardado
bloqueado con datos ficticios, tambien en celular. Un archivo con texto cerca
del input no demuestra esa asociacion. Separar la prueba de configuracion de
una prueba de camara, impresora o plataforma fisica.

Tampoco alcanza con que inputValue sea correcto: mirar la captura con texto
escrito y medir color/fondo reales. Un Input text-foreground en tema claro
sobre un fondo oscuro daba contraste1.0013 y parecia vacio. Probar lectura y
placeholder en PC/celular (texto normal, umbral4.5), no solo clases de jsdom.

## Preguntas 64 a 67 - auditoría de Gemini (16/10/2026)

Las sumó la auditoría "con lupa" de Gemini: cuatro formas que ninguna pregunta anterior miraba.

### 64. Lo que se imprime, ¿sale entero?

Una regla general de impresión (`@media print` en `globals.css`) escondía todo `header` para sacar la
barra de la app, y se llevaba la cabecera de 21 documentos: contratos y recibos de sueldo salían sin logo,
título ni cliente. Codex lo vio en uno solo. Se mira con `page.emulateMedia({ media: 'print' })` en cada
documento imprimible, no en uno, y se lee qué quedó: el nombre del cliente, el título y la fecha tienen que
estar. Toda regla `display:none` de impresión se recorre contra todos los que imprimen.

### 65. Lo que la pantalla ofrece, ¿lo puede usar quien la está viendo?

El menú le mostraba a un operador "Pagos Rápidos", "Panel Contable" y "Facturas"; al tocarlos, el servidor
lo rechazaba. El servidor estaba bien: el defecto es ofrecer una puerta cerrada. Para cada perfil
(`PERMISOS_POR_PERFIL`), cada botón visible tiene que llevar a algo que ese perfil puede abrir. Es la
pregunta 41 (lo que la pantalla ofrece, el servidor lo acepta) mirada por perfil.

### 66. Cuando se suma una opción nueva (una estación, una categoría), ¿la tienen todas las listas que filtran por ella?

El álbum filtraba por Vogue y la galería del invitado no; el portal ofrecía cuatro extras y no las tres
estaciones más nuevas. Se busca el `id` de la opción (`'bogue'`, `'touchpix'`) en todos los lugares que
arman pestañas, filtros o listas de opciones, y se compara con una lista que ya la tiene.

### 67. ¿Dos botones llevan al mismo lugar?

En el portal del cliente "Documentos" y "Contrato" abrían la misma pantalla, igual que "Video de Vida" y
"Fotografía"; en el tablero, "Nuevo Lead" y "CRM". No rompe nada, pero confunde. En cada grilla o menú se
listan los `href` y se buscan repetidos.

### 68. Lo que una pantalla le esconde a un perfil, ¿viaja igual adentro de un objeto más grande?

La lista de empleados le escondía los sueldos a la secretaria, pero la fiesta viajaba entera con lo que
cobra cada persona (`personalAsignado[].eventSalary`), y la pantalla de recibos se los mostraba. Para cada
dato protegido por un permiso, se busca **en qué objetos más grandes va metido** (la fiesta, el
presupuesto, el cliente) y se mira qué perfiles reciben ese objeto entero. Y al revés: si se lo saca al
leer, **al guardar** el objeto sin ese dato no tiene que borrarlo (pregunta 38).

**Ampliada el 20/10 (Codex 150, orden 198):** también **lo que DEVUELVE un guardado**. `saveFiesta`
reponía la plata para guardar y devolvía la fiesta entera, con costos y sueldos ajenos. Se busca cada
`return { ..., fiesta: … }` o `updatedFiesta` de una acción, no sólo lo que se lee.

### 69. Una función "interna" sin permiso, ¿vive en un archivo `'use server'`?

La entrega de la orden 183 (propuesta 1333) agregó `updateGestionCostosInterno` sin pedir permiso, para
que la sincronización automática pudiera guardar costos. Pero la exportó desde `costos.actions.ts`, que
empieza con `'use server'`: **todo lo que se exporta de ahí se puede llamar desde el navegador**. "Interna"
era sólo el nombre. Lo frenó el candado de la plata. Al verificar: una función que se saltea el permiso
vive en un archivo **sin** `'use server'` (con `import 'server-only'`), y la acción pública la llama.

### 70. Una fecha sin hora (la del evento, un vencimiento), ¿se muestra el mismo día en Uruguay?

Codex 143 (orden 184): la hoja de cocina guardaba 2027-08-08 y mostraba el 7/8 en Uruguay, porque leía la
fecha como medianoche de Greenwich. Una fecha "civil" se arma con año, mes y día, nunca con
`new Date('AAAA-MM-DD')`, y la prueba corre con la zona `America/Montevideo`.

### 71. Dos registros con el mismo nombre, ¿la cuenta los distingue por su identificador?

Codex 148 (orden 185): al guardar la fiesta, los pagos a proveedores se reponían buscando por nombre; con dos
proveedores de igual nombre, uno se quedaba con la plata del otro. Si hay `id`, se empareja por `id`; el
nombre sólo para filas viejas sin `id`, y sólo si no es ambiguo.

### 72. Un número de teléfono local, ¿sale con el 598 cuando arma el enlace de WhatsApp?

Codex 136 (orden 186): el recordatorio de la agenda armaba `wa.me/099...` y WhatsApp no lo abría. Todo enlace
de WhatsApp pasa por la misma función que agrega el prefijo del país.

### 73. Una lista de nombres permitidos, ¿acepta nombres que el lenguaje trae de fábrica?

Codex 138 (orden 187): `esPerfilValido` preguntaba `valor in PERMISOS_POR_PERFIL`, y `"toString"` o `"constructor"`
pasaban como perfiles. Se pregunta con `Object.hasOwn` (o `hasOwnProperty`), nunca con `in`.

### 74. Lo que llama una máquina de afuera (despertador, webhook), ¿pasa la puerta general de la app?

Gemini, 20/10 (orden 194): el despertador de cada 15 minutos llama a `/api/cron-despachador` con su
clave, pero `src/middleware.ts` manda a `/login` todo lo que no tiene cookie y no figura en
`src/lib/auth/public-paths.ts`. La ruta revisaba su clave, sus pruebas daban verde… porque **llamaban a
la ruta directo, salteando la puerta**. Ya estaba anotado en `YA-RESUELTO.md` ("cron sin cookie dio
HTML") y nadie lo arregló. Se busca: toda ruta de `src/app/api/` que mire `CRON_SECRET`,
`TAREAS_SECRET` o una firma de webhook tiene que figurar como pública, y su prueba pasa por
`isPublicPath`, no sólo por el manejador.

### 75. Una función que se cuida sola con un dato opcional, ¿quien la llama le pasa ese dato?

Gemini, 20/10 (orden 194): `atenderAlEquipo` ignora los ecos si `isEcho` viene en verdadero, y el
webhook no se lo pasa nunca (tampoco `to`, `type` ni el audio). La protección existe y no se prende.
Se busca: parámetros opcionales de los que depende un `if` de seguridad o de plata; se mira cada
llamada y se comprueba que lo mande.

### 76. Todos los lugares que arman la sesión, ¿guardan los mismos datos que después mira el permiso?

Gemini, 20/10 (orden 194): el ingreso con clave guarda `perfil`; el ingreso con Google no, y
`perfilDe` cae a `secretaria` (o a dueño si falta el rol). Y once acciones miran `role !== 'admin'` en
vez del perfil, así que rol y perfil pueden decir cosas distintas. Se busca: cada `writeSessionCookie`
con los mismos campos, y ningún permiso decidido por `role`.

### 77. Lo que el cliente o el invitado puede hacer sin sesión, ¿termina en algo que pide sesión del equipo?

Amplía la 24 al portal del cliente. Gemini, 20/10 (orden 194): `updateDecoracion` con `allowPortal`
guarda y después llama a `syncDecoGastosToModule`, que pide sesión: la decoración queda guardada y el
cliente ve "no se pudo guardar". Se busca: cada acción con `allowPortal`, `publicRsvp` o token de
invitado, y **todo lo que llama después**, hasta el final.

### 78. Una acción pública que prueba una clave o respuestas, ¿tiene tope de intentos? Y si recibe un id de usuario, ¿mira que sea el de la sesión?

Gemini, 20/10 (orden 194): `resetPasswordWithQuestions` se puede probar sin límite; `changePassword`
recibe cualquier `userId`. Se busca: acciones sin sesión que comparan claves, PIN, respuestas o códigos
(van con `enforcePublicRateLimit`), y acciones que reciben `userId`, `empleadoId` o `clienteId` del
navegador.

### 79. Lo que una pantalla lee de una versión recortada, ¿viaja en esa versión?

La inversa de la 68. Gemini, 20/10 (orden 194): el portal del cliente recibe la fiesta por una lista
blanca (`mapGuest` en `src/lib/client-portal/public-fiesta.ts`) que no trae `checkedIn` ni
`photosUploaded`: la pantalla dice siempre "0 llegaron" y "faltan fotos". Se busca: cada campo que
lee una pantalla pública, contra lo que deja pasar su recorte.

### 80. Lo que una pantalla le pasa a otra (enlace, parámetro, estado), ¿la otra lo lee con ese nombre?

Gemini, 20/10 (orden 194): el simulador manda `&adultos=` y el otro lee `guests`; el plato elegido
queda en un estado que no llega a lo que se guarda; el enlace a confirmar pierde `guestId` y el de
"mi mesa" al hub también. Se busca: cada `href` y `router.push` con parámetros, contra el
`searchParams.get` de la pantalla de destino; y cada estado que se muestra elegido, contra lo que se
manda al guardar.

### 81. El arreglo y su control, ¿miran la forma en toda la app o sólo el archivo donde apareció?

**Es la que explica por qué "vuelven" cosas ya arregladas** (dueño, 20/10). El álbum que mandaba al
disco de todos los clientes se arregló en una pantalla y su control leía sólo esa; la misma línea
seguía en `src/app/post-fiesta/[fiestaId]/page.tsx`. **`node scripts/formas-ya-arregladas.mjs`** toma
cada forma que un control prohíbe en un archivo y la busca en toda la app. Se corre al juntar cada
entrega; lo que encuentra se confirma y va a una orden. Y un control nuevo que prohíbe una forma se
escribe recorriendo `src/`, no un archivo.

### 82. Lo que dice el asistente, la voz o un agente, ¿sale de los datos o es un texto fijo que parece un dato?

Entrega 1337 (orden 196): el Contador de "los dots" contestaba "este mes se cobraron $240.000 y restan
$85.000" siempre igual; la acción "ejecutada automáticamente" no hacía nada; el borrador de WhatsApp
"dejado listo en Mi Día" no se guardaba en ningún lado, y una acción desconocida respondía "recibida y
registrada". Todo con pruebas en verde. Se busca: cada respuesta del asistente que nombre un número, una
acción hecha o algo guardado, y se sigue hasta el dato o el guardado que la respalda. El control
`src/__tests__/el-asistente-no-inventa-plata.test.ts` frena los importes escritos a mano.

### 83. Un visor o ventana hecho a mano (`role="dialog"` sin el Dialog de Radix), ¿lleva el foco adentro, cierra con Escape y devuelve el foco a lo que lo abrió?

Codex 155 (orden 199): en la galería de la portada, abrir una foto con el teclado dejaba el foco detrás del
visor y, al cerrar, el foco quedaba en la nada: quien navega con teclado o lector de pantalla pierde su lugar.
Los visores de video y de historias de la portada ya lo hacían bien (guardan `document.activeElement` y lo
vuelven a enfocar). Se busca `role="dialog"` y `aria-modal` en `src/` y, en los que no importan
`@/components/ui/dialog`, se miran las tres cosas.

### 84. Donde alguien puede ver "lo suyo" (su portal, su ficha, sus recibos), ¿llega a la comprobación de que es suyo, o antes lo frena una lectura general que a su perfil le dice que no?

Codex 156 (orden 200): el portal del empleado leía la lista entera del personal y todas las fiestas antes
de mirar si el portal era el suyo; esas lecturas rechazan al perfil personal, así que nunca llegaba. La
regla estaba bien y el control de "es lo suyo" también: fallaba el orden. Se busca cada comprobación de
"propio" y se mira qué se llama antes; lo propio se lee con una lectura interna acotada a esa persona,
**sin** abrirle a ese perfil las lecturas generales.

### 85. Lo que una ruta contesta cuando entró sin clave, ¿trae datos de clientes, fiestas o mensajes?

Codex 158 (orden 201): las tareas automáticas que pueden correr sin la clave (porque sólo preparan
borradores) contestaban con todo el detalle: nombres de clientes, tipo de fiesta y días sin respuesta. La
puerta ya decía "sin clave, la respuesta va recortada" y nadie la recortaba. Ahora toda respuesta de una
tarea pasa por `respuestaDeLaTarea`, y `codex-156-158-portal-propio-y-tareas-recortadas.test.ts` lo exige
en todas las rutas que abren la puerta.

### 86. Una respuesta guardada para no repetir trabajo, ¿se devuelve antes de mirar quién la pide?

Codex 171 (orden 205, sobre la entrega 1344 de Gemini): la acción de voz guardaba en memoria el resultado
de cada pedido por su número y, si el número se repetía, lo devolvía **antes** de mirar el permiso. El
dueño preguntaba cuánto le deben; con el mismo número, un operador recibía la respuesta. Se busca todo
`Map`/caché de resultados por id en `src/app` y `src/lib`, y se mira que el permiso vaya primero y que el
resultado quede atado a quién lo pidió.


### 87. Cuando se elige un registro por su nombre (un rol, un servicio, un contacto), ¿puede caer en otro que contiene la misma palabra?

Codex 178 (orden 209): al armar el personal, "Mozo" agarraba el primer rol que lo contuviera, y con
"Mozo de Cocina, Mozo de Atención" los mozos de salón quedaban en la cocina. El barrido encontró lo mismo
en el asistente: "barra" cambiaba el precio de la primera barra del catálogo, y "Ana" le agendaba la cita a
"Mariana Pérez". Se busca `.find(` con `.includes(` sobre `nombre`/`name` en `src/`. Se mira que vaya
primero el nombre exacto y que, si hay más de uno parecido, se pregunte en vez de elegir.

### 88. Un valor por defecto escrito con `||` (`Number(x) || 15`), ¿pisa un 0 puesto a propósito?

Codex 201 (orden 210, A10): el portal calculaba el ajuste anual con `Number(...) || 15`. Un presupuesto
con ajuste 0 a propósito le mostraba y le pedía al cliente un 15% de más. Se buscan `|| <número>` sobre
porcentajes, precios, descuentos, sueldos y montos en `src/`. El valor por defecto va sólo cuando falta
el dato (`== null`), no cuando vale 0.

### 89. Cuando un guardado se cambia por otro (de `updatePresupuesto` a una transacción, por ejemplo), ¿el nuevo hace TODOS los controles que hacía el viejo?

Codex 204 (orden 211): Claude pasó las aprobaciones del portal a `mutarPresupuesto` para que no se
sumaran dos veces, y con eso se salteó lo que hacía `updatePresupuesto`: frenar si el contrato está
firmado y rehacer la cuenta desde los renglones. El arreglo quedó publicado unas horas con un agujero
nuevo. Antes de cambiar un guardado, se lista qué controles hace el viejo (permiso, contrato firmado,
recálculo, normalización, aviso al CRM) y se mira que el nuevo los haga o diga por qué no hacen falta.
Se buscan los `mutarPresupuesto(` y `mutateDataItem<Presupuesto>` de `src/` y se mira si cambian la
estructura del presupuesto (invitados, renglones, descuento) sin mirar la firma.

### 90. Un control que se mira ANTES de la transacción, y un "deshacer" que vuelve a una foto vieja: ¿aguantan que otro haga algo en el medio?

Codex 217-218 (orden 213-claude). Las aprobaciones del portal miraban la firma del contrato en la primera
lectura. Si se firmaba antes de la escritura, el extra entraba igual. Y al fallar el presupuesto, la
fiesta volvía a la configuración leída al principio, borrando lo que otro aprobó en el medio.

Dos cosas se miran:

1. Todo control que decide si se escribe (firma, saldo, estado, permiso del dueño del dato) va adentro
   de la transacción, sobre el dato que se va a guardar.
2. Todo "deshacer" o "volver atrás" trabaja sobre el dato de AHORA. Resta lo suyo, o vuelve un valor
   sólo si sigue siendo el que puso él.

Se buscan en `src/app/actions` y `src/lib` los `catch` y los "revertir/deshacer/rollback" que guardan
algo leído antes (`...antes`, `status: xAntes.status`, `writeData(archivo, original...)`).

### 91. Cuando el cliente acepta o firma algo, ¿queda registrado lo que VIO, y sólo por el camino de firmar?

Codex 240 (orden 216-claude). La firma del portal guardaba la huella del texto de ese momento, no la del
que el cliente tenía en pantalla. Si el equipo lo cambiaba en el medio, se le atribuía el nuevo. Además, la
constancia se podía reescribir por el guardado general, y dos firmas a la vez se pisaban.

Se miran tres cosas en cada aceptación del cliente:

1. Que la pantalla mande qué versión vio (huella, versión o fecha) y que el servidor la compare adentro
   de la escritura.
2. Que lo que se aceptó sólo lo escriba su acción, y que el guardado general lo deje como está.
3. Que el resumen que se le muestra antes de aceptar salga de sus datos reales. Si no se pueden leer,
   se dice, sin importes por defecto.

Se buscan en `src/app/actions` las acciones con `verifyPortalSession` que guardan una aceptación, una
firma o una aprobación del cliente.

### 92. Una tarea que corre sin clave, ¿le escribe a alguien? Y si falla a mitad, ¿queda anotada como corrida?

Codex 249-250 (orden 217). El recordatorio a los invitados mandaba WhatsApp y Gmail, y estaba en la lista
de "las que no hacen daño". La pregunta 85 miraba qué contestaba la ruta, no qué hacía.

Además se mira:

- Si una reserva o un envío fallan, ¿la corrida se anota igual como hecha?
- ¿El día queda consumido sin haberse mandado nada?

Se recorre `TAREAS_QUE_NO_HACEN_DANO` en `src/lib/automatico/puerta-de-las-tareas.ts` y, por cada una, se
busca en su motor `sendMetaWhatsAppMessage`, `sendGoogleGmailMessage` o cualquier envío a una persona
que no sea el dueño.

### 93. Si deshago porque falló, ¿pudo otro intento de LA MISMA operación haberla completado en el medio?

Codex 263 (orden 218). Aprobar un aviso de pago volvía a pendiente si el presupuesto no tomaba el cobro, y
miraba que el aviso siguiera "aprobado por mí". Un reintento que acreditaba el mismo aviso no cambiaba esa
marca, así que la respuesta tardía del primero lo deshacía con la plata adentro. La pregunta 90 miraba si
OTRA operación había tocado el dato; no si la misma, reintentada, había terminado bien.

Se mira que la vuelta atrás pregunte por una marca de que la operación TERMINÓ (cobro acreditado), no por la
de que empezó. Y que quien termina deje esa marca en el mismo lugar que lee la vuelta atrás.

Se buscan en `src/app/actions` los `if (!...success)` que vuelven algo a pendiente o deshacen, después de un
cobro, una factura o un descuento de stock.

### 94. Un control nuevo que frena una escritura, ¿está en la MISMA escritura?

Codex 264 (orden 219). En la revisión contable del 22/10 agregué "con firma no se cambia el texto" en
`updateFiestaPartial`, leyendo antes y escribiendo después con `updateDataPartial`. Una firma entre las dos
dejaba la constancia de un texto y el contrato con otro. La pregunta 90 ya lo decía; el barrido de esa
pregunta no miró el control que yo mismo acababa de agregar.

Se mira cada `if (...) return` que frena por firma, factura, cobro o estado cerrado, y se sigue hasta la
escritura: si es `updateDataPartial`, `writeData` o `saveFiesta`, el control tiene que repetirse adentro de
`actualizarFiesta`, `mutateDataItem` o la transacción. Vale primero para los controles agregados en la
misma tanda.

### 95. Una acción del servidor que llama a un ayudante que guarda plata, ¿pide permiso ella?

Revisión de la entrega 1353 de Gemini (23/10). `updateGestionCostosInterno` era una acción pública que sólo
llamaba a `guardarCostosInterno`, importado de otro archivo. El candado de la plata miraba los nombres de los
archivos y campos de plata adentro de la acción, no las llamadas a los ayudantes que los escriben, y no la vio.

Ahora el candado también cuenta como plata llamar a `guardarCostosInterno`, `mutarCostosInterno`,
`mutarPresupuesto`, `addPagoToPresupuesto`, `registerBookingDeposit` o `saveInvoice`. Cuando aparece un
ayudante nuevo que guarda plata, se suma a esa lista en `src/__tests__/el-candado-de-la-plata.test.ts`.

### 96. Una regla de estilo general, ¿le cambia el COLOR DE FONDO a una pantalla que se pensó oscura?

Codex 341 (orden 223). La regla `main.flex-1 { background:#f8fafc }` de `ak-global-premium.css` pintaba casi
blanco el fondo de cinco pantallas oscuras (barra lista, buzón, en vivo, experiencia, tecnología), y su texto
claro quedaba ilegible. La pregunta 52 miraba lugar y tamaño, no color.

Por cada regla de alcance general (`main`, `body`, `> *`, clases de marca) que pone `background` o `color`, se
buscan las pantallas que la reciben y escriben texto claro (`text-white`, `text-slate-100`…). La prueba mide
el color calculado del fondo (`getComputedStyle`), no la clase escrita.

**Ampliada el 24/10 (Codex 423, orden 227):** el barrido miró un solo archivo de estilos y la prueba miró
`background-color`. Quedaba `main.flex-1 > div:first-child` en `ak-internal-experience-polish.css` con un
degradado (`background-image`) casi blanco, y la prueba dio verde con el texto ilegible. Se buscan **todos**
los `.css` que importa `src/app/layout.tsx`, también los selectores de hijo (`main.flex-1 > ...`), y cada
`<main ... flex-1>` fuera del panel. La prueba compara píxeles de una captura, no estilos calculados.

### 97. Si hay un código de estado numérico, ¿se decide por el número o por el texto del error?

Codex 350 (orden 225). `esRechazoConocido` del recordatorio a invitados miraba el número y, si no era 4xx,
buscaba "403" en el texto. Un 503 con un rastreo que decía `qa403` se tomaba como rechazo: se liberaba la
reserva y el invitado recibía el recordatorio dos veces. La pregunta 93 miraba la marca de terminado, no cómo
se clasifica la falla.

Se buscan en `src` las expresiones que leen números de estado en el texto de un error
(`.test(msg)`, `.includes('403')`…). Si el error trae `status`, manda el número; el texto sólo cuenta cuando no
hay número, y con números enteros (`\b403\b`).

### 98. ¿Un control de permisos mira el rol viejo (`role === 'admin'`) en vez del perfil?

Codex 230 (órdenes 230 y 233). `requireAdminSession` aceptaba `role: 'admin'` aunque la cuenta tuviera perfil de
secretaria: cambiarle el perfil a alguien no le sacaba lo del dueño. La misma comparación seguía en once lugares, entre
ellos el borrado de la base. Se busca `role === 'admin'` y `role !== 'admin'` en `src/app` y `src/lib`: todo control de
permisos usa `puede(...)` o `requireAdminSession()`. Sólo el ingreso y la traducción de cuentas viejas leen el rol.

### 99. Un video, foto o audio que salió vacío, ¿se presenta como terminado?

Codex 229 (orden 229). La grabación con marco perdía el audio si fallaba WebAudio, y una captura de 0 bytes se
mostraba como "video listo". Se mira cada `onstop`, `toBlob` o `MediaRecorder`: antes de decir "listo" se mira el
tamaño y que se pueda reproducir. Si no, se muestra el reintento.

### 100. Algo que corre solo, ¿hace por su cuenta lo que el dueño decidió que hace una persona, o su descripción dice lo contrario de lo que hace?

Propia (26/10/2026). El vigilante de publicidad decía "nunca modifica campañas ni gasta dinero" y pausaba campañas y
subía el presupuesto un 25% cada 12 horas. Se sigue cada disparador automático (agentes, tareas programadas,
webhooks, efectos al entrar) hasta lo que termina haciendo: si manda afuera, cobra, cierra, toca permisos o gasta, es
un hallazgo de plata. Y se compara la descripción que ve el dueño con el código.

### 101. Una redirección, ¿deja una pantalla existente sin forma de abrirse?

Propia (26/10/2026). Una entrega redirigía `/empresa/redes-sociales` a otra pantalla y el planificador de redes que
vive ahí quedaba inalcanzable; además un botón llevaba a sí mismo. Por cada redirección incondicional se mira si en
el origen hay una `page.tsx` real.

### 102. Un aviso que llega a varias personas, ¿lleva plata o deudas de un cliente?

Codex en la 1364 (26/10/2026). El asistente mandaba al teléfono de todo el equipo el nombre del cliente y su saldo, y
el barrido mostró que **todo** aviso interno salía así ("Pago de $15.000 registrado para…"), y que la lista de avisos se
mostraba entera a cualquiera con sesión. Se mira cada envío a muchos (aviso al teléfono, lista de avisos, grupo): si
puede llegar a alguien sin permiso de plata, el texto no lleva importes ni deudas, y la lista filtra por permiso.

### 103. Una acción que usa lo que se acaba de escribir en pantalla, ¿lee eso o lo guardado antes?

Codex 704 (27/10/2026). Al cambiar nombre, fecha o salón y tocar "Crear 3 propuestas", la acción del servidor leía la
fiesta guardada, con los datos viejos, porque el autoguardado todavía no había corrido. Se mira cada botón que dispara
algo en el servidor justo después de editar: o le pasa los valores actuales (validados) o espera el guardado
confirmado antes de leer.

### 104. Un asistente que contesta o actúa, ¿usa datos reales o un ejemplo fijo cuando no sabe?

Codex sobre la 1365 (27/10/2026). El Centro de control armaba la web de "Sofía" si no encontraba la fiesta, y
contestaba el menú del sábado sin consultarlo. Se mira cada respuesta del asistente: si no tiene el dato, pregunta o
dice que no sabe; nunca rellena con un nombre o un dato de ejemplo.
### 105. El camino seguro de un guardado, ¿vale para todos los perfiles, o sólo para el que tiene menos permisos?

Auditoría externa del panel (27/10/2026). La auditoría 73 había puesto la reposición de la plata adentro de la
transacción, **pero sólo para quien no tiene permiso de plata**. El dueño y la secretaria seguían guardando la fiesta
entera con lo que tenía la pantalla, y una pantalla abierta hace rato borraba una cuota cobrada después. La pregunta 90
se había pasado mirando el camino del personal, no el del dueño. Por cada `if` que elige entre "guardar con cuidado" y
"guardar entero", se mira el lado que queda: el que tiene **más** permisos es el que más puede romper.

### 106. Lo que decide un permiso, ¿mira el estado de hoy o lo que quedó guardado en una cookie, un enlace o un token?

Auditoría externa del panel (27/10/2026). El perfil viaja firmado en la cookie siete días y nadie lo vuelve a mirar:
un usuario borrado o con menos permisos seguía entrando con los de antes. Se mira cada llave que dura (sesión, enlace del
portal, del proveedor, del personal, del invitado, QR, códigos): si se da de baja a la persona o se le cambia el
permiso, ¿la llave vieja deja de servir?

### 107. Un dato que llega roto o desconocido (un perfil, un rol, un tipo), ¿cae a "nada" o a algo con más permisos?

Codex 719 (27/10/2026). Un usuario con un perfil que no existe y el rol viejo de administrador salía con la sesión de
dueño, porque al armar la cookie el perfil roto se reemplazaba por el que daba el rol viejo, y el rechazo que ya existía
nunca llegaba a verlo. Se mira cada "si no es válido, usar…": lo inválido tiene que dar menos, nunca más, y la
conversión de cuentas viejas sólo vale cuando el dato falta, no cuando está roto.

### 108. Un BORRADO que mira algo antes ("no tiene cobros", "no está firmado", "nadie lo usa"), ¿lo vuelve a mirar en el mismo momento en que borra?

Codex 726 (27/10/2026). La pregunta 90 se había barrido mirando guardados, no borrados. Una factura se borraba mientras
otra persona la cobraba: las dos pantallas decían "listo" y el comprobante desaparecía. Lo mismo un presupuesto, que
además se borraba con cobros adentro. Se mira cada `delete…` y cada `forceDelete…`: la condición y el borrado van en la
misma transacción, y lo que se cobra comprueba que lo cobrado siga existiendo.

### 109. Un monto con centavos que sale de la app (archivo, texto, aviso, resumen), ¿llega con los mismos centavos que muestra el reporte?

Codex 726 (27/10/2026). El resumen para el contador redondeaba los gastos a pesos enteros: el archivo, el texto y el
reporte decían tres números distintos. Las ventas y cuotas en pesos enteros son decisión del dueño; los gastos, costos
y resultados no. Se compara cada salida con el reporte, y la suma de las filas con el total.

### 110. Un mismo número de plata (cobrado, vendido, ganancia, costo, saldo) que aparece en dos pantallas, ¿sale de la misma cuenta, con los mismos movimientos y el mismo filtro de fechas?

Codex 732 y barrido propio (27/10/2026). La comisión de Mercado Pago se descontaba en la ficha de la fiesta y no en el
reporte; los pagos a proveedores caían por la fecha del evento; una seña sin presupuesto estaba en el libro y no en el
reporte; "lo que me deben" daba un número en el panel y otro en el asistente; "ingresos" eran cinco cosas. Se listan las
funciones que calculan cada número y se compara qué incluye cada una y por qué fecha filtra. Lo que es distinto a
propósito lleva otro nombre en pantalla.

### 111. Una entrega, ¿saca o cambia algo que andaba y que la orden no pidió tocar, o suma una biblioteca nueva?

Devolución 1375 (30/10/2026). Para dejar el presupuesto del anuncio en la bandeja, la entrega sacó entera la respuesta
automática a quien llega por la publicidad, que era decisión del dueño y andaba. Y sumó `audiobox`, un paquete de una
sola persona publicado tres meses antes, sin instalarlo. Se compara la entrega con la versión principal buscando
llamadas que desaparecen (`git diff` con líneas `-` que llaman funciones) y cambios en `package.json`; cada una tiene que
estar pedida en la orden.

### 112. Un número que se GUARDA y se arma con un pedazo de otro (las últimas letras, las primeras), ¿puede repetirse entre dos cosas distintas?

Codex 743/C6 (31/10/2026). La factura de una carga histórica se numeraba con las últimas 5 letras del presupuesto; dos
cargas que terminaban igual chocaban y la segunda quedaba sin factura. Se busca `.slice(-N)` y `.slice(0, N)` sobre ids
en lo que se guarda o se usa para buscar (números de factura, claves, nombres de archivo únicos). Lo que sólo se muestra
en pantalla como etiqueta no cuenta.


### 113. Un teléfono, una cuenta de redes o una dirección que ve el cliente o el invitado, ¿sale de `src/lib/public-contact.ts` o está escrito a mano?

Auditoría pública y barrido del 11/11/2026. Los seis catálogos mandaban a un WhatsApp de ejemplo (59899123456), y la
barra y el muro mostraban cuentas de Instagram que no son la de AK (`@akproduccioneseventos`, `@akproducciones`). Se
busca `wa.me/`, `tel:`, `mailto:`, `instagram.com/`, `@akproducciones` y números con forma de teléfono en `src/` fuera de
`public-contact.ts`, de los `placeholder=` y de los ejemplos de ayuda. Escrito a mano y **distinto** del oficial es
hallazgo; escrito a mano e igual es deuda menor, no se manda a cambiar.

### 114. Un monto, un porcentaje o un plazo comercial escrito en un texto, ¿coincide con el ajuste que lo define?

Mismo día. La seña figuraba como "30% del total" en el catálogo y "20% del total" en el presupuesto del equipo, cuando
es un monto fijo de Ajustes (`bookingDepositAmount`); el PDF y el simulador tachaban "$36.000" escritos a mano aunque el
precio de Club Uruguay se cambia en Ajustes. Se busca `\$ ?\d{1,3}\.\d{3}` y `\d+ ?%` en textos que ve el cliente
(catálogos, simulador, presupuesto, PDF, portal) y se compara con `src/types/settings.ts` y `src/types/armado-rapido.ts`.
Es plata: lo arregla quien la orden diga, pero lo verifica Claude.

### 115. Lo que una pantalla guarda para la siguiente (`sessionStorage`, `localStorage`, la dirección), ¿lo lee la pantalla a la que de verdad navega?

Mismo día. El catálogo guardaba el evento y el paquete para la pantalla del equipo y después mandaba al simulador
público, que no los lee: el prospecto perdía lo elegido. Se listan los `setItem` con su clave y se busca su `getItem`;
y cada `router.push`/`Link` que sale de una pantalla donde ya se eligió algo, ¿pasa lo elegido en la dirección? Una
clave escrita que nadie lee no es hallazgo si lo mismo viaja por la dirección (así pasa en la presentación LED).

### 116. Si falta la variable de entorno de una clave, ¿la puerta queda cerrada o abierta?

Revisión de seguridad del 11/11/2026. Sin `CRON_SECRET`, el despachador de tareas (`/api/cron-despachador`) dejaba
pasar a cualquiera y disparaba recordatorios a invitados; y la firma del ingreso con Google caía a una constante escrita
en el código. Se busca `if (!secret) return true`, `|| 'texto-fijo'` sobre variables de claves, y comparaciones de
claves con `===` (van con `timingSafeEqual`). Sin la variable, en producción tiene que cerrar (401/503), nunca abrir.
Es permiso: lo verifica Claude.

### 117. Una fecha con hora que sale a otro servicio (Google Calendar, un .ics, un mensaje), ¿lleva la hora de Uruguay o la del servidor?

Auditor externo, 12/11/2026. El enlace del portal y de la invitación a Google Calendar armaba la hora con
`new Date(año, mes, día, h, m)` en el servidor (que corre en Greenwich) y la mandaba con `toISOString()`: una fiesta de
las 21:00 aparecía a las 18:00. Se busca `calendar.google.com`, `action=TEMPLATE`, `DTSTART`, y cualquier `toISOString()`
aplicado a un `Date` armado con partes locales. La hora de pared va sin `Z` y con `ctz=America/Montevideo` (o un instante
calculado en hora de Uruguay).

### 118. Un botón que arma un enlace con un dato guardado, ¿el dato tiene siempre la forma que el enlace espera?

Auditor externo, 12/11/2026. "Ver Contrato" pegaba una ruta de computadora (`C:/Users/...`) a `/api/contracts/` y daba
404; "Ver como un invitado" armaba la invitación sin el `token` que esa página exige y siempre decía "Enlace inválido".
Se buscan los `href` armados con `${...}` de un dato guardado y se mira qué pide la pantalla o ruta de destino
(un nombre suelto, un token, un id con cierta forma). Si el dato puede no tenerla, el botón se deshabilita con un motivo,
no lleva a un error.

### 119. Una pantalla de estado que dice "listo" o "en verde", ¿mira el resultado real o una lista fija?

Auditor externo, 12/11/2026. "Control de backup" decía "Listo" con 333 respaldos fallidos seguidos: sólo comprobaba que
los archivos estuvieran en la lista de lo que se respalda, no que la última copia fuera reciente. Se buscan las pantallas
de estado, salud, "listo", "conectado", semáforos y porcentajes, y se mira de dónde sale el verde: tiene que salir del
último resultado guardado (fecha, error, contador), no de una configuración.

### 120. Una tarea automática que falla seguido, ¿le avisa a alguien?

Auditor externo, 12/11/2026. El respaldo automático falló un mes entero y el contador subía sin que nadie se enterara.
Se listan las tareas que corren solas (despertador, `after()`, funciones programadas) y se mira si una falla repetida
termina en un aviso al dueño (`avisarAlDuenio`) o sólo en un registro que nadie abre.


### 121. Un texto que sale de la app para pegarse afuera (redes, WhatsApp, un mail), ¿sale terminado?

Auditor externo, 12/11/2026. El generador de marketing armaba textos con `[NOMBRE]`, `[X] años` y un enlace
`/simulador-de-presupuesto` que fuera de la app no lleva a ningún lado, y el botón "Copiar" los dejaba salir así. Se
buscan las plantillas de texto que se copian o se preparan para mandar (`navigator.clipboard`, `wa.me`, plantillas con
`[...]` o `{{...}}`) y se mira que todo marcador quede reemplazado y que cada enlace sea completo (`SITE_URL` + ruta).
Si queda un marcador sin dato, el texto se marca "incompleto" y no se deja copiar.

### 122. Un estado "subido", "entregado" o "publicado", ¿se marca después de comprobarlo del otro lado?

Auditor externo, 12/11/2026. El AK Editor marcaba las fotos como subidas a Wfolio después de abrir la página y ver el
login, sin subir nada. Se buscan los lugares que guardan un estado de éxito de algo que pasa en otro servicio (subidas,
publicaciones, envíos) y se mira que el estado salga de la respuesta o de ver el archivo del otro lado, no de haber
abierto la conexión.

### 123. Lo que espera una lectura (lista u objeto), ¿es la forma con que se guardó?

Auditor externo, 12/11/2026. El respaldo esperaba una lista en `galeria-publica.json` y `carga-operativa-templates.json`,
que la app guarda como objeto: la lectura daba "falla" sin motivo y no se guardó ningún respaldo en un mes. Se comparan los
valores por defecto de `BACKUP_COLLECTIONS` y de cada `readData('x.json', …)` con la forma con que se escribe ese archivo.
Lo hace solo `el-respaldo-espera-la-forma-que-se-guarda.test.ts`.

### 124. Una pantalla, ¿corre una reparación o una migración cada vez que se abre, antes de mostrar nada?

Auditor externo, 12/11/2026. `/presupuestos/nuevo` esperaba `repairVerifiedBudgetDates()` (lee la lista entera) antes de
pedir la lista: 22 segundos en el celular. Se buscan `await repair…`, `await migrate…`, `reparar`, `migrar` en las
pantallas: lo que hace falta una vez corre después de mostrar la pantalla, o una sola vez.

### 125. Una función de IA que no consigue respuesta y contesta un texto fijo, ¿alguien del equipo se entera?

Auditor externo, 12/11/2026. Sofía contestaba "modo asistente básico" y el asistente del portal un texto de respaldo, sin
dejar rastro: con la IA sin saldo un mes, nadie lo hubiera visto. Se buscan los `catch` y los caminos sin respuesta de cada
llamada a la IA (`generateWithGeminiFallback`, `ai.generate`, `fetch` a Gemini) y se mira que anoten el fallo donde el
equipo lo vea.

### 126. Lo que la IA le dice a un cliente sobre qué incluye o cuánto sale algo, ¿sale de los datos o del modelo?

Auditor externo, 12/11/2026. Sofía dijo que los tres paquetes traen discoteca y pantallas LED; el Básico no las trae. Se
buscan los chats con clientes, prospectos e invitados y se mira que lo que incluye un paquete, un precio o una condición
lo arme el código con los datos, y que el modelo sólo converse.

### 127. Una acción que dice "borrado" o "quitado", ¿lo borró también en la base, o sólo en la copia local?

Prueba funcional del auditor, 12/11/2026. Borrar la última plantilla devolvía éxito y la base la conservaba (la escritura
de lista vacía se ignora salvo una lista de archivos), y quitar el menú de una fiesta con `undefined` dejaba el campo viejo
(se omite al guardar con `merge`). Se buscan las bajas que terminan en una lista vacía y las actualizaciones parciales con
`undefined`, y se mira la base después, no el objeto devuelto.

### 128. Dos campos que guardan lo mismo, ¿se actualizan juntos?

Prueba funcional del auditor, 12/11/2026. `dietaryRestriction` pasaba a "Ninguna" y `isCeliac` seguía en `true` por un
`|| inv.isCeliac`: la cocina seguía contando un celíaco. Se buscan los pares que repiten un dato (un booleano y un texto, un
id y un nombre) y se mira que cada cambio recalcule los dos desde el mismo valor nuevo.

### 129. La prueba de una acción que guarda, ¿pasa por la base de verdad y vuelve a leer, o usa una base de mentira que se porta mejor?

Prueba funcional del auditor, 12/11/2026, y pedido del dueño del 13/11: once acciones decían "listo" sin haber guardado.
Las pruebas daban verde porque la base de mentira guarda listas vacías y campos sin valor (la real los ignora) o
reemplazaban la pieza donde estaba la falla (la reversión de precios). Toda acción que guarda plata o comida, o que borra,
tiene su prueba en `tests/firebase/` contra el emulador, que vuelve a leer y hace la ida y vuelta. Lo exige
`lo-que-guarda-se-prueba-contra-la-base.test.ts`; lo que falta está en `docs/ida-y-vuelta-pendientes.json` y sólo se achica.

### 130. Un destino escrito en el código (`redirect`, `router.push`, `href`), ¿existe como pantalla?

Ronda de interfaz del auditor, 12/11/2026. `/entrar` mandaba a `/dashboard`, y el cliente que entraba con su teléfono a
`/portal/<id>`: las dos direcciones no existen. Lo revisa solo `ningun-enlace-lleva-a-una-pagina-que-no-existe.test.ts` en
cada publicación (pantallas, rutas del servidor, redirecciones de `next.config.js` y archivos de `public/`).

### 131. Lo que cuesta plata por uso (la IA), ¿se frena ANTES de gastar o sólo se anota después?

Ronda de interfaz del auditor, 12/11/2026. El asistente del equipo anotaba el gasto después de contestar y nunca miraba el
tope. Se buscan los `registrarConsumoIA` y se mira que antes, en el mismo camino, haya `hayPresupuestoParaIA`,
`reservarConsumoIA` o `getEffectiveGeminiModelForAgent`.

### 132. Una fecha que elige alguien de afuera (prospecto, cliente, invitado), ¿el servidor rechaza que ya haya pasado?

Auditoría de resultados, 12/11/2026. El simulador público guardó una fiesta del 26/10 como prospecto y presupuesto: el
servidor miraba si la fecha estaba ocupada y si el teléfono era válido, pero no si ya había pasado. Se buscan las acciones
públicas que reciben una fecha (`eventoFecha`, `fecha`, `eventDate`) y se mira que comparen con `hoyEnUruguay()`.

### 133. Lo accesorio (anotar el gasto, el historial, un contador), ¿puede tumbar la respuesta principal?

Adenda del ensayo del asistente, 13/11/2026. Con sesión de auditor, el Encargado General devolvía error en las tres
preguntas: la IA ya había contestado, pero anotar el gasto tiraba el error del candado de solo lectura y la ruta respondía
500. Se buscan las llamadas que se hacen **después** de tener la respuesta (`registrarConsumoIA`, `anotar…`, `guardarHistorial…`)
y se mira que no puedan tirar error hacia arriba: o no lanzan nunca, o van en un `try` que deja pasar la respuesta.

### 134. Lo que la compilación genera (archivos en `public/`), ¿llega al paquete que se publica, o sólo a la copia que usan las pruebas?

Adenda 2 del auditor, 13/11/2026. `/sw.js` daba 404 en el dominio: la compilación lo generaba en `public/`, pero el
paquete que atiende en Firebase (`.next/standalone`) salía sin él. Las pruebas corren con `next start`, que sirve `public/`
directo, y nunca lo vieron. Se compara la lista de `public/` con la de `.next/standalone/public` después de compilar: tienen
que ser iguales.

### 135. Un texto que ve el cliente, ¿suena a nota interna del equipo?

Revisión comercial del Club Uruguay, 13/11/2026. La página mostraba "Condición comercial del dueño", "Sin cuentas regresivas
inventadas", "no habilitación legal certificada", "Por confirmar:" y, debajo de cada foto, "Foto cargada desde el módulo
maestro de salones". Son frases escritas para nosotros. Se buscan en las páginas públicas palabras de trabajo
("módulo", "maestro", "del dueño", "por confirmar", "inventad", "certificad", "verificad") dentro de textos visibles.

### 136. Una opinión, una cifra o una demostración que ve el cliente, ¿sale de algo real?

Revisión de escritura de la web, 13/11/2026. Las páginas de servicios mostraban testimonios escritos en el código ("Familia
Rodríguez", "Empresa Tech S.A."), y la demostración de la IA era la misma foto con un filtro. Se buscan nombres de autor
escritos a mano en `src/data/` y `src/components/`, y "Antes/Después" que usen el mismo archivo.

### 137. Un arreglo que vive en una sola pantalla, ¿lo necesitan también las otras que muestran lo mismo?

Auditoría de módulos, 13/11/2026. Las copias importadas `fiesta_doc_*` se descartaban sólo en Eventos Activos (`dedupeImportedEventCopies`); el tablero, las alertas, el calendario y los posteos contaban 59 fiestas en vez de 22. Se busca cada función que limpia o filtra una lista y se cuenta quién la llama: si la usa una pantalla y hay otras que leen la misma lista, va en la lectura central.

### 138. Una lista que se filtra por la pestaña activa, ¿esconde lo que acaba de llegar de otra?

Evaluación de Sofía, 13/11/2026. El chat del equipo filtraba los mensajes por el agente elegido; cuando contestaba el especialista de la fiesta, la respuesta quedaba guardada e invisible y parecía que la app no contestaba. Se buscan filtros por agente, pestaña o tipo sobre la conversación en curso.

### 139. Una pantalla del portal del cliente, ¿comprueba la sesión del portal antes de mostrar los datos de la fiesta?

Complemento de auditoría, 13/11/2026. La decoración y el tablero de ideas del portal se abrían con sólo el enlace; los recuerdos, al revés, pedían la cuenta del equipo y el cliente no entraba. Se listan las pantallas de `src/app/portal/`, `src/app/post-fiesta/` y `src/app/portal-*` que leen la fiesta y no llaman a `verifyPortalSession` ni redirigen.

### 140. Lo que promete la IA al cliente (fechas libres, avisos, qué incluye un paquete), ¿lo hace o lo sabe la app?

Evaluación de Sofía, 13/11/2026. Afirmó disponibilidad de un mes sin verificar, prometió avisar si otro consultaba por la fecha (no existe) y cambió el contenido de los paquetes entre mensajes. Se lee el texto de instrucciones de cada IA que habla con clientes y se busca cada promesa en el código.

### 141. Lo que la pantalla sugiere probar (un ejemplo, una búsqueda, un botón de ayuda), ¿da resultado?

Guía de 19 puntos, 14/11/2026. El buscador sugería "fotocabina" y buscarla daba cero resultados. Se toma cada ejemplo de los textos de ayuda y se prueba.

### 142. Una fiesta de demostración, ¿se cuenta, se avisa o se publica como si fuera real?

Auditorías del 13/11/2026. "DEMO AK - XV Martina" aparecía en los totales, en las alertas de seña y en un borrador de Instagram de agradecimiento. Se busca dónde se recorre la lista de fiestas para sumar, avisar o publicar, y se mira si excluye las de demostración.

### 143. La etiqueta de un número de plata, ¿dice lo que de verdad suma?

Auditoría de contabilidad, 13/11/2026. "Ventas totales — Suma de todas las facturas generadas" sumaba presupuestos aceptados; "Cobros pendientes" era una proyección; "Eficiencia 100%" con costos en $0. Se lee cada tarjeta con un importe y se compara su texto con la cuenta que la arma.

### 144. Un cobro que se anota desde una pantalla de carga rápida, ¿guarda la fecha y el medio en que se cobró?

Auditoría de contabilidad, 13/11/2026. "Poner al día" anotaba el cobro con la fecha de la fiesta y traía todo marcado. Se buscan los lugares que crean un pago y se mira de dónde sale la fecha.

### 145. Lo que la app dice que reemplaza un servicio pago, ¿hace lo central de ese servicio?

Pedido del dueño, 14/11/2026. La orden 280 daba por reemplazado Aftershoot, pero el AK Editor sólo armaba tres ajustes guardados y no editaba cada foto, que es lo que el dueño paga. Se busca qué hace el servicio (en su página), se lista lo central, y se mira en el código que cada punto exista y se llame.

### 146. Un botón que borra, reinicia o restaura, ¿se ve para quien no lo puede usar?

Reauditoría del 13/11/2026. El auditor, de sólo mirar, veía "Eliminar todo permanentemente", "Reiniciar Planificador" y "Restaurar". El servidor los frenaba, pero un toque equivocado de quien sí puede escribir y no debería es una pérdida. Se buscan en `src/app/(app)` los botones con Eliminar, Borrar, Restaurar o Reiniciar y se mira si se esconden según el permiso.

### 147. Una pantalla del portal, ¿abre también con la sesión del equipo, o sólo con la del cliente?

Reauditoría del 13/11/2026. El contrato del portal decía "No pudimos cargar tu contrato" con la sesión del equipo, porque leía sólo con la del cliente. Se recorren las pantallas de `src/app/portal/` y se mira con qué función leen la fiesta.

### 148. Un número que la pantalla anuncia ("25 entradas"), ¿se calcula de la lista real o está escrito a mano?

Retest del 16/11/2026: el catálogo decía 25 entradas y había 22. Todo conteo que ve un cliente sale de contar la lista.

### 149. La fiesta de muestra, ¿queda afuera de alertas, tareas, urgentes y números del negocio?

Retest del 16/11/2026: la DEMO salía primera en "urgentes por falta de seña". Se buscan las acciones que recorren fiestas
para avisar o contar, y cada una usa `esFiestaDemo`.

### 150. Dos pantallas que muestran el mismo dato, ¿lo calculan con la misma función?

Retest del 16/11/2026: el tablero decía "7/7 Todo en orden" y la configuración "8 módulos al 49%" de la misma fiesta.

### 151. Un horario de la fiesta (inicio, fin), ¿sale del dato de la fiesta en todos lados, o hay uno fijo?

Retest del 16/11/2026: el calendario terminaba 02:00 y el portal 05:00.

### 152. Si una lista de la operación baja de golpe (fiestas, cobros, clientes), ¿alguien se entera y se puede contar contra el respaldo?

Retest del 16/11/2026: Eventos pasó de 59 a 2 y nadie lo vio hasta el auditor.

### 153. ¿Hay datos reales de personas (cédula, teléfono, nacimiento) en archivos que viajan en el repositorio?

Nuevo escaneo del 16/11/2026: el repositorio es público y `src/data/empleados.json` tenía 14 cédulas.

### 154. Un campo de cantidad que entra en plata, ¿frena negativos y decimales en pantalla y en el servidor?

Nuevo escaneo del 16/11/2026: el presupuesto manual avanzaba con -1 adultos.

### 155. Una hora que se arma en el servidor, ¿lleva la zona de Uruguay?

Nuevo escaneo del 16/11/2026: Mi Día mostraba las corridas tres horas adelantadas.

### 156. Un acceso del menú, ¿abre la pantalla que nombra?

Nuevo escaneo del 16/11/2026: "Política de Señas y Reservas" abría Promociones.

### 157. ¿Hay símbolos rotos (estrellas o comillas mal guardadas) que el control de acentos no ve?

Auditoría del 17/11/2026: "RECOMENDADO PRO" con una estrella rota en el simulador, con `check:acentos` en verde.

### 158. Una cabecera con título largo y botones, ¿apila a lo angosto o aplasta el título?

Auditoría del 17/11/2026: siete pantallas con el título partido palabra por palabra en celular o tablet.

### 159. Un reloj o contador en pantalla, ¿corre de verdad y qué muestra al llegar a cero?

Auditoría del 17/11/2026: el reloj del simulador seguía en 15:00 pasados 15 minutos.

### 160. Un botón que envía algo, ¿termina siempre en un cartel de éxito o con el motivo del error?

Auditoría funcional del 17/11/2026: "Publicar" foto, "Enviar recuerdo" y "Confirmar asistencia" no decían nada.

### 161. Un botón o una opción visible, ¿recibe el clic, o hay algo encima?

Auditoría funcional del 17/11/2026: las restricciones alimentarias del RSVP no se podían elegir.

### 162. Un enlace de muestra o de prueba, ¿apunta a un dato que existe?

Auditoría funcional del 17/11/2026: la consola de auditoría llevaba a un invitado `inv_1` que no existe.

### 163. Un plan de cuotas en pantalla, ¿suma lo mismo que el precio que se muestra al lado?

Auditoría de aceptación del 17/11/2026: el simulador mostraba $92.675 y cuotas por $106.576, con el ajuste anual que el
prospecto no ve.

### 164. Lo que queda guardado en el teléfono para mandar después, ¿se muestra como pendiente y no como enviado?

Auditoría de aceptación del 17/11/2026: el buzón volvía al inicio con dos fotos en la cola local y el receptor en cero.

### 165. Una cantidad de personas o de unidades, ¿acepta sólo enteros, y el total y el "por persona" usan la misma?

Nueva ronda del auditor, 17/11/2026: el simulador aceptaba 2,5 personas y dividía el precio por 3.

### 166. Un importe vacío o en cero, en algo que queda "pagado" o "cobrado", ¿se rechaza o se guarda como cero en silencio?

Auditoría contable del 17/11/2026: un recibo de sueldo "pagado" por $0 y un pago a proveedor de $0 se guardaban sin aviso.

### 167. Un cambio de estado de plata (rechazar, anular, cancelar), ¿mira en qué estado estaba antes?

Auditoría contable del 17/11/2026: con una pantalla vieja se podía rechazar un cobro ya confirmado y el saldo subía.

### 168. Dos contadores de lo mismo en pantallas distintas, ¿dan el mismo número, y el "ver todas" lleva a esas?

Revisión transversal del auditor, 17/11/2026: el panel decía 4 alertas urgentes y el Centro de Alertas tenía 1, de otro tipo.

### 169. Un cartel de "Guardado", ¿aparece sólo después de guardar de verdad?

Revisión transversal del auditor, 17/11/2026: "Crear Nuevo Menú" decía "✓ Guardado" sin haber guardado nada.

### 170. Un número de un tablero, ¿dice qué cuenta y de qué período, y la cuenta usa el mismo período arriba y abajo?

Revisión transversal del auditor, 17/11/2026: el "promedio por evento" dividía los ingresos del año por las fiestas pasadas
de toda la historia, y el margen sin costos cargados daba 100%.

### 171. Un margen de redondeo, ¿deja pasar un peso entero de más en algo que ya está en pesos enteros?

Pruebas funcionales del auditor, 17/11/2026: un cobro de $1.201 sobre $1.200 entraba y cada pantalla contaba otra historia.

### 172. Un estado de plata ("Pagada", "Saldada"), ¿puede ponerse solo con cero cobrado?

Pruebas funcionales del auditor, 17/11/2026: una factura de $1 nacía "Pagada" sin cobros y quedaba atrapada.

### 173. Lo que se muestra como costo, ¿es lo que le cuesta a AK o es el precio de venta?

Pruebas funcionales del auditor, 17/11/2026: la ganancia de la fiesta tomaba el precio de venta de cada servicio como costo.

### 174. Una hora que se muestra, ¿sale del campo de la hora o se saca de una fecha guardada en Greenwich?

Pruebas funcionales del auditor, 17/11/2026: el contrato decía "a las 03:00" sin hora cargada.

### 175. Un formulario de "modificar", ¿arranca con lo que la persona ya respondió?

Pruebas funcionales del auditor, 17/11/2026: "Modificar confirmación" abría el formulario en blanco.

### 176. Un estado que muestra la pantalla ("activado", "desactivado"), ¿sale de la misma regla que aplica el código?

Auditoría integral del 17/11/2026: Ajustes decía "Modo operativo: desactivado" y el asistente creaba prospectos.

### 177. Una pantalla que promete sumar algo de otra ("se suman solos"), ¿lo lee de verdad?

Auditoría integral del 17/11/2026: el menú asignado a la fiesta no llegaba a la lista de compras.

### 178. Un total de plata, ¿deja afuera lo archivado?

Auditoría integral del 17/11/2026: "Propuestas activas" del CRM sumaba un presupuesto archivado.

### 179. Un guardado que dice "listo", ¿sigue ahí al recargar?

Auditoría integral del 17/11/2026: editar un empleado y dar de alta un salón no quedaban, sin aviso.

### 180. Cuando falta lo real, ¿la función inventa datos de ejemplo y sigue como si nada?

Auditoría del 18/11/2026 (A18-05): sin lista guardada, el control remoto del sorteo elegía entre "Mesa 1"…"Mesa 6" y la
pantalla anunciaba un ganador que nunca fue candidato.

### 181. ¿Se ordenan horas como texto en algo que pasa de noche?

Auditoría del 18/11/2026 (A18-06): el cronograma ordenaba "01:00" antes de "18:00" y la torta quedaba antes de la llegada.

### 182. Un total y el detalle que se muestra al lado, ¿salen de la misma lista?

Auditoría del 18/11/2026 (A18-03): el recibo sumaba los cobros del presupuesto y detallaba sólo los de las facturas:
"$40.410 abonados" junto a "No se han registrado pagos".

### 183. Un número que dice el contrato (mínimo, plazo, porcentaje), ¿el código usa el mismo?

Auditoría del 18/11/2026 (A18-01): el plan guardaba $5.000 y 15 días; la cláusula 3 que firma el cliente dice $10.000 y 30.

### 184. Un documento que se arma en más de una pantalla, ¿completa los mismos datos en todas?

Auditoría del 18/11/2026 (A18-02): el editor del contrato calculaba las fechas de la cláusula 3 y el anexo del recibo no:
salía impreso con `{{HITO_30}}`.

### 185. Un arreglo, ¿corre en el caso exacto que se reportó, o quedó adentro de un bloque que ahí no entra?

Auditoría del 18/11/2026 (N26): el menú asignado se sumaba a las compras, pero adentro del `if (presupuesto)`, y el caso
reportado era sin presupuesto. Su prueba buscaba el nombre del campo y daba verde.

### 186. Un asistente que trabaja con un recorte de los datos, ¿tiene cómo buscar el resto?

Auditoría del 18/11/2026 (A18-04): el Vendedor veía 12 de 16 prospectos y no podía encontrar uno recién creado.

### 187. Un costo que se carga en una pantalla, ¿lo ve la cuenta enseguida, o sólo después de "sincronizar"?

Continuación de la auditoría del 18/11/2026 (C18-01): el sueldo cargado en Personal no entraba en la ganancia de una fiesta
sin presupuesto, porque la cuenta leía un total que sólo armaba la sincronización, y la sincronización exige presupuesto.

### 188. Una fiesta suspendida, ¿queda afuera de próximos, conflictos y disponibilidad?

Continuación de la auditoría del 18/11/2026 (C18-02): Recursos Multi-Evento contaba dos fiestas suspendidas como próximas.

### 189. Un proceso de varios pasos, ¿dice "listo" aunque un paso haya fallado?

Continuación de la auditoría del 18/11/2026 (E2/E3): el modo automático del editor decía "completado con éxito" con el Video
de Vida y las Redes fallados.


### 190. Un período "desde/hasta", ¿rechaza el inicio después del fin, o calcula un cero que parece real?

Novedades del auditor del 18/11/2026 a las 11:46 (C18-03): el reporte de ganancias del 19/11 al 18/11 daba $0 y se podía
bajar como si fuera un período sin actividad.

### 191. Un dato que vive en dos campos (niños y adolescentes), ¿el formulario muestra y cambia los dos?

Auditoría del simulador y la LED, 18/11/2026 (R18-03): la LED pasaba los menores como adolescentes y el presupuesto manual
mostraba 0 en "Niños y Adolescentes", que sólo leía niños.

### 192. Una condición que se guarda en dos campos (la dieta y "celíaco"), ¿cada lista y cada copia mira los dos?

Cierre de ronda del 18/11/2026 (R18-01): el celíaco marcado aparte contaba en el contador y no estaba en el reporte ni en la
copia para cocina; "Vegano + celíaco" salía sólo vegano.

### 193. Un cálculo con datos imposibles (negativos, vacíos), ¿se frena, o muestra un resultado y deja aplicarlo?

Cierre de ronda del 18/11/2026 (R18-02): el afinador de la barra daba un costo sugerido con litros negativos y dejaba
"Aplicar".

### 194. El alta y la edición del mismo dato, ¿aceptan los mismos valores?

Cierre de ronda del 18/11/2026 (R18-04): el alta de un insumo no aceptaba 1,5 kg y la edición sí.

### 195. Al importar un texto, ¿un dato del evento (personas, fecha) puede terminar como un concepto que se cobra?

Cierre de ronda del 18/11/2026 (R18-05): "Adultos: 40" y "Niños: 10" se importaban como artículos de $40 y $10.

### 196. Un monto que sigue a una etiqueta, ¿se lee después de la etiqueta, o se toma el primer número suelto?

Cierre de ronda del 18/11/2026 (R18-06): "TOTAL: $2.500" daba $0 y "TOTAL:2500" daba $2.500.

### 197. Al borrar o redirigir una pantalla, ¿la usaba un cliente, un invitado o un prospecto? ¿Y la redirección tapa otra?

Entrega 1443 del 19/11/2026: al achicar la app se borraron "Entrar", la decoración y el moodboard del portal, el simulador
y la asistente Sofía, y dos redirecciones con comodín tapaban la lista de presupuestos y "Nueva fiesta".

### 198. El perfil auditor, que tiene todos los permisos para probar, ¿pasa como administrador en algo que no es probar?

Auditoría externa del 21/11/2026: `esAdministrador` dejaba al auditor cambiar las preguntas de seguridad de otras cuentas,
el tope mensual de gasto de IA y prender mensajes a clientes. Probar sí; quedarse con una cuenta, gastar o mandar, no.

### 199. Un enlace a una pantalla del invitado (hub, recap, menú), ¿lleva su credencial?

Auditoría externa del 21/11/2026: `/entrar`, la invitación pública y "Buscá tu mesa" llevaban al hub o al recap sin
`guestId` y `token`, y el invitado caía en "Este acceso no es válido" sin salida.

### 200. Una suma de plata que recorre las fiestas, ¿saca las de muestra?

Auditoría externa del 21/11/2026: el reporte de ganancias, el panel, las analíticas y la comparativa sumaban las fiestas
de muestra (`esMuestra`) como si fueran reales.

### 201. Un "guardado sin conexión" o "enviado", ¿sale también cuando el servidor contestó que no?

Auditoría externa del 21/11/2026: la recepción marcaba "Presente — guardado sin conexión" cuando el servidor había
rechazado el ingreso, y el portal decía "Consulta enviada" con `success: false`. Sin red es una cosa; un "no" es otra.

### 202. Un control que, si tarda, ¿deja pasar?

Auditoría externa del 21/11/2026: el filtro de contactos personales de WhatsApp, si tardaba más de 1,2 segundos,
contestaba `bloquear: false` y el número personal entraba al CRM.

### 203. Una búsqueda por nombre, ¿puede recibir un nombre vacío (que coincide con todos) o elegir el primero de varios?

Auditoría externa del 21/11/2026 (IA-01): el asistente pedía un presupuesto por número y le llegaba el de otro cliente,
porque el nombre vacío coincidía con todos. Lo mismo en `assistant.ts`: una factura podía salir a nombre de otro cliente.

### 204. Una pregunta ("¿cuántos…?"), ¿puede disparar una acción como si fuera una orden?

Auditoría externa del 21/11/2026 (IA-02): "¿Cuántos presupuestos tengo?" preparaba seguimientos en el Centro de control.

### 205. Un error al leer, ¿se muestra como "todo bien"?

Auditoría externa del 21/11/2026 (IA-04): si no se podía leer el registro de fallos de la IA, la pantalla decía "La IA
funcionó con normalidad en todas sus funciones".

### 206. Una redirección, ¿lleva a otra dirección que también se redirige?

Entrega 1462 (22/11/2026): `/fiestas/nueva/logistica` iba a `carga-operativa?tab=logistica`, y `carga-operativa` se
redirigía a `operacion?tab=carga-operativa`. Encadenadas, la segunda pisaba la solapa y el que entraba por logística caía
en otra pantalla. Cada dirección vieja va en un solo salto a su destino final. Lo mira toda la app
`src/__tests__/una-redireccion-no-lleva-a-otra-redireccion.test.ts`.

### 207. Abrir una pantalla, ¿escribe algo?

Auditoría profunda del 23/11/2026 (hallazgos 1 y 2): mirar la lista de fiestas inventaba y guardaba un código por cada
fiesta, y abrir "Nuevo presupuesto" reescribía las fechas de todos los presupuestos, también con la sesión del auditor.
Leer nunca guarda; una reparación es una acción aparte, con permiso y registro. Lo controla
`src/__tests__/mirar-no-escribe.test.ts`.

### 208. Cada botón y cada tarjeta, ¿llega a la función que anuncia?

Auditoría profunda del 23/11/2026 (hallazgos 3 y 4): "Imprimir / PDF" del itinerario abría Personal, y Cartelería, Menú de
Mesa, Números de Mesa y Carta de Tragos decían "Listo" y volvían al planificador porque sus pantallas se habían borrado.
Que la dirección conteste no alcanza: la prueba toca el botón y mira el contenido de destino.

### 209. Una cuenta regresiva o un "faltan", ¿usa la hora y la zona del evento?

Auditoría profunda del 23/11/2026 (hallazgo 8): la invitación contaba hasta la medianoche y terminaba 21 horas antes de la
fiesta de las 21:00.

### 210. Una lectura que falla, ¿puede terminar borrando lo que no leyó?

Auditoría de Gemini, 2da vuelta (23/11/2026): readData devuelve vacío sin marca si la base tarda, y el guardado siguiente marca para borrar todo lo demás (sección A.1). Barrido y arreglo: orden 336.

### 211. Una acción que guarda o borra datos de UNA fiesta, ¿mira que quien llama sea de esa fiesta y tenga el permiso?

Auditoría de Gemini, 2da vuelta (23/11/2026): Entretenimiento, transmisión en vivo, carga operativa, buzón, video de vida y descargas ZIP con sólo sesión (sección B). Barrido y arreglo: orden 336.

### 212. Un camino de respaldo por demora, ¿se saltea el control del camino principal?

Auditoría de Gemini, 2da vuelta (23/11/2026): deleteInvoiceInner cae a un borrado sin transacción a los 1,5 s (sección A.2). Barrido y arreglo: orden 336.

### 213. Lo que gasta IA paga, ¿pasa por el tope del mes y queda anotado?

Auditoría de Gemini, 2da vuelta (23/11/2026): applyFaceSwap, multiagente y seis flujos más sin tope ni registro (sección G). Barrido y arreglo: orden 336.

### 214. Lo que el panel del portal mira para saber si hay sesión, ¿es lo mismo que mira el servidor?

Auditoría de Gemini, 2da vuelta (23/11/2026): Cinco solapas del portal miran sessionStorage y rebotan a quien entró por /entrar (sección E.1). Barrido y arreglo: orden 336.

### 215. Una lectura recortada, ¿después necesita lo que recortó?

Auditoría general del 23/11/2026: el recap del invitado y el enlace externo de la carga operativa leían la fiesta recortada
para afuera y después buscaban el pase del invitado o la lista de carga, que el recorte había sacado: 404 y lista vacía.

### 216. Un archivo del servidor, ¿se lee con una ruta que viene de los datos?

Auditoría general del 23/11/2026: cuatro descargas hacían `fs.readFile(msg.mediaUrl)` sin mirar que la ruta quedara
adentro de la carpeta de esa fiesta. Lo busca el escaneo automático.

### 217. Una firma que no coincide, ¿se rechaza o cae a un valor por defecto?

Auditoría general del 23/11/2026: el ingreso con Google, con la firma del `state` mal, seguía como cuenta de la empresa.
Lo busca el escaneo automático.

### 218. Una pantalla de una fiesta, ¿usa la fiesta de la dirección, o elige una sola?

Auditoría funcional del 23/11/2026: Video de Vida llamaba `getFiestaActual()` y trabajaba con la fiesta de muestra; el
Control en vivo leía `useParams().id` en una ruta sin `[id]` y armaba enlaces con `undefined`. Sin id se avisa, nunca se elige.
Lo busca el escaneo automático.

### 219. Un botón "Agregar" que abre un diálogo, ¿agrega antes de confirmar?

Auditoría funcional del 23/11/2026: "+ Trago Personalizado" metía un Destornillador en la lista y "Cancelar" lo dejaba.

### 220. Un cartel de "guardado" o "sincronizado", ¿sale del resultado del guardado o es un texto fijo?

Auditoría funcional del 23/11/2026: la lista de carga decía "Tildes sincronizadas online" con el guardado fallado. Lo busca
el escaneo automático.

### 221. Un desplegable armado con datos, ¿puede recibir una opción con valor vacío?

Auditoría funcional del 23/11/2026: las alertas de "Plata y agenda" venían con `fiestaId: ''` y la pantalla de Alertas se
caía entera. Lo busca el escaneo automático.

### 222. Un texto con marcador (`{SENIA}`), ¿se reemplaza en TODAS las pantallas que lo muestran?

Auditoría funcional del 23/11/2026: la página pública lo reemplazaba y la presentación LED mostraba el literal. Lo busca el
escaneo automático.

### 223. Una fecha que llega en la dirección (`?fecha=AAAA-MM-DD`), ¿se arma como día de Uruguay?

Auditoría funcional del 23/11/2026: `new Date(fechaParam)` corría la fecha un día atrás al pasar del LED al manual. Lo busca
el escaneo automático (la pregunta 70 buscaba sólo `new Date(fecha).toLocale…`).

### 224. Un enlace de acceso, ¿se arma aunque falte la credencial?

Auditoría funcional del 23/11/2026: Mi Mesa mandaba al hub con `token=` vacío y el invitado veía "Este acceso no es válido".
Lo busca el escaneo automático.

### 225. Lo que se guarda para volver (sessionStorage, borrador), ¿alguien lo lee al volver? ¿Y pisa algo más nuevo?

Auditoría funcional del 23/11/2026: la presentación LED guardaba la propuesta y no la volvía a leer, y "Plan de Pagos"
abría un borrador viejo en lugar de la propuesta recién armada.

### 226. Lo que se crea para probar (borrador, prueba, muestra), ¿se ve en lo que mira un desconocido?

Auditoría funcional del 23/11/2026: un menú de prueba del auditor quedó visible en la presentación LED pública.

### 227. Una fórmula de plata que se reemplaza, ¿da lo mismo que la vieja sobre los datos reales, salvo donde se quiso cambiar?

Revisión de la entrega 336 (24/11/2026): la fórmula nueva de unidades de receta convertía bien gramos a kilos, pero lo que
no podía convertir (gramos contra litros o contra "unidad") lo multiplicaba directo, y 4 de 377 recetas salían mil veces más
caras. Se mide corriendo las dos fórmulas sobre todas las recetas o presupuestos guardados y mirando cada diferencia: cada
una tiene que ser un arreglo buscado, no un efecto de costado. Lo cubre
`src/__tests__/el-costo-del-plato-no-sale-mil-veces-mas-caro.test.ts`.

### 228. Un contador que se pinta antes de que lleguen los datos, ¿muestra un 0 como si fuera real?

Cuarta auditoría externa del 25/11/2026: "Listado de Empleados (0)" al lado de "Cargando empleados…", y "Eventos Pasados 0"
que pasaba a 1. Mientras carga va un esqueleto o "…", nunca un número.

### 229. El título de una página, ¿repite el nombre de la empresa que ya agrega la plantilla?

Cuarta auditoría externa del 25/11/2026: once páginas públicas salían "… | AK Producciones | AK Producciones" en Google,
porque el layout raíz ya agrega el sufijo y la página lo escribía otra vez.

### 230. Un estado con fecha (agendada, pendiente, programada), ¿qué lo cierra cuando la fecha pasa?

Cuarta auditoría externa del 25/11/2026: nada escribía "Realizada" y las citas del simulador quedaban "Agendada" para
siempre, contadas como pendientes del mes. Si nada lo cierra, la pantalla la muestra como pasada y pide cerrarla de un toque.

### 231. Un texto fijo que afirma algo de la sesión o del negocio (cómo entraste, dónde es la reunión), ¿sale de un dato?

Cuarta auditoría externa del 25/11/2026: el perfil decía "contraseña compartida" a quien entró con Google, y las citas
decían "Oficina AK Producciones" cuando no hay oficina (decisión del dueño, 17/11).

### 232. Una llamada a la IA, ¿pasa por el cerebro o por una puerta lateral que hace lo mismo?

Tercera vuelta del robot, 26/11/2026: 20 archivos usaban `generateWithGeminiFallback` de `src/ai/genkit.ts`, que llama a la
IA sin el tope central ni el registro. El control buscaba sólo `ai.generate(`. Cuando se cierra una puerta, se buscan también
las funciones que la envuelven.

### 233. Una marca de "terminado", ¿se prende al terminar o al empezar? ¿Y quién la apaga si se borra todo?

Cuarta vuelta del robot, 26/11/2026: el Video de Vida marcaba "fotos recibidas" con la primera de 50 fotos, el portal le
sacaba al cliente el enlace para subir las demás y el recordatorio automático se callaba. Al borrar todo, la marca quedaba.

### 234. Un permiso que se mira al programar algo, ¿se vuelve a mirar cuando se ejecuta?

Sexta vuelta del robot, 26/11/2026: un posteo se programaba con el permiso de la foto vigente y salía horas después aunque
el cliente lo hubiera retirado en el medio. Lo que se ejecuta más tarde mira el permiso en el momento de ejecutar.

### 235. Una acción que sale para afuera (calendario, mail, mensaje), ¿se ejecuta sólo con un "sí" de verdad dado después de preguntar?

Séptima vuelta del robot, 26/11/2026: el asistente del equipo agendaba la reunión en Google Calendar —y le llegaba la
invitación al cliente— si el pedido tenía la palabra "si" en cualquier parte ("no sé si puedo") o si el modelo decía que
estaba confirmado. Lo que sale para afuera se pregunta primero, y el sí lo da una persona en el mensaje siguiente.

### 236. Cuando un reintento encuentra lo que ya se creó la vez anterior, ¿lo engancha igual que si lo hubiera creado?

Octava vuelta del robot, 26/11/2026: al reintentar el contrato en papel, la app encontraba el recibo de seña que ya había
creado, no lo volvía a crear (bien) y tampoco lo sumaba a las facturas de la fiesta (mal). La rama "ya existía" tiene que
dejar todo como la rama "lo creé".

### 237. La misma plata, ¿se anota en un solo lugar, o en dos libros que cada pantalla lee distinto?

Novena vuelta del robot, 26/11/2026: marcar una cuota como pagada la anotaba en el plan de pagos y no en los cobros del
presupuesto. El portal del cliente decía "saldo $0" y el portal público, el asistente y el cobrador decían que debía todo.
Toda pantalla que muestra lo cobrado o el saldo lee el mismo libro que el panel.

### 238. Una ruta que se puede llamar sin clave, ¿corre algo que manda mensajes o borra?

Décima vuelta del robot, 26/11/2026: el recordatorio a invitados se había sacado de las tareas que corren sin clave, pero el
despachador tenía su propia verificación, dejaba pasar sin clave y corría todas las tareas, incluidas las que mandan WhatsApp
y Gmail a clientes e invitados. Sin clave, sólo corre lo que no sale para afuera.

### 239. Lo que el dueño prohibió decir, ¿se buscó también en lo que dice la IA (instrucciones y respuestas guardadas)?

Undécima vuelta del robot, 26/11/2026: la web ya no prometía congelar precios, pero Sofía, la asistente del simulador, tenía
escrito en sus instrucciones "congelamos el precio tras la seña del 30%". Lo que dice la IA también lo ve el prospecto.

### 240. Dos fallas distintas, ¿comparten el mismo aviso en pantalla?

Misma vuelta: en la fotocabina y en el Vogue, un fallo de impresión se guardaba en el mismo estado que la subida, y la pantalla
decía "No se pudo publicar" o "Fallo conexión" con la foto subida. Cada falla tiene su aviso.

### 241. Una palabra corta que se busca adentro de un texto, ¿puede aparecer como pedazo de otra?

Duodécima vuelta del robot, 26/11/2026: la ganancia restaba de la comisión de Mercado Pago cualquier gasto con "comisión" y "mp", y
"mp" está en "compra". Ya había pasado con "nin" en "Panini" (orden 364). Una palabra de dos o tres letras se busca entera.

### 242. Una tarea que junta varias, ¿se marca "corrida" aunque una de adentro haya fallado?

Misma vuelta: el asistente proactivo corre varios agentes; si uno tiraba error, sólo se anotaba en la consola y la tarea figuraba
corrida hoy. Y el blog con el candado ocupado se marcaba hecho sin haberlo hecho nadie. La corrida se marca cuando todo salió.

### 243. Una marca de "hecho" que depende de otro servicio (Meta, Google, WhatsApp), ¿se pone después de su respuesta buena?

Decimotercera vuelta del robot, 26/11/2026: la app marcaba la queja como "Oculta" antes de pedirle a Meta que la oculte y sin mirar la
respuesta. Con el acceso vencido, la queja seguía pública, la pantalla decía "Oculto" y la corrida siguiente no lo reintentaba.

### 244. Una lista leída que se copia (`.map`, `.filter`) antes de devolverla, ¿conserva la marca de lectura fallida?

Decimocuarta vuelta del robot, 26/11/2026: `readData` devuelve una lista vacía con una marca cuando la base no contesta, y quien la mira
sabe que no es "no hay nada". Pero la lectura de facturas la copiaba con `.map` antes de devolverla: la copia salía sin marca, el escaneo de
cuotas vencidas no armaba ningún aviso y la tarea figuraba al día.

### 245. Lo que la app arma sola una vez (vacantes, cantidades), ¿se vuelve a armar cuando cambia lo que lo origina?

Decimoquinta vuelta del robot, 26/11/2026: las vacantes de mozos, cocina y utileros se llenaban sólo la primera vez. Si el cliente aprobaba
50 invitados más, el presupuesto cobraba seis mozos y la lista de personal seguía pidiendo cuatro.

### 246. Lo que alguien escribe en un lugar privado, ¿termina en una lista que lee cualquiera?

Misma vuelta: la consulta que el cliente le hacía a AK desde su portal se guardaba en el chat en vivo de la fiesta, que leen todos los
invitados con el enlace.

### 247. Cuando un servicio de afuera contesta "no sé si llegó", ¿se anota como enviado para no mandarlo dos veces?

Decimosexta vuelta del robot, 26/11/2026: Meta avisa `delivery: 'uncertain'` cuando tarda (el mensaje pudo haber salido) y pide no
reintentar. El aviso de fotos por WhatsApp lo tomaba como falla, no lo anotaba, y en la tanda siguiente el invitado lo recibía otra vez.

### 248. Una ruta que entrega archivos, ¿mira qué tipo de documento es, o sólo que la persona sea "del equipo"?

Decimoséptima vuelta del robot, 26/11/2026: los documentos de la fiesta (contratos, recibos de seña y de sueldo) los sube sólo quien tiene
contabilidad, pero los bajaba cualquiera del equipo de la fiesta, incluido el operador, y el portal del cliente recibía también los recibos
del personal.

### 249. Lo que una acción devuelve al navegador, ¿se arma con lo guardado entero (`...guardado`) y lleva secretos?

Decimoctava vuelta del robot, 26/11/2026: guardar la dirección de Facebook devolvía la conexión entera, con el token de publicación, porque
la respuesta se armaba con todo lo guardado más el cambio.

### 250. Un filtro que limpia lo que sale en público, ¿saca sólo lo prohibido o se lleva también lo que estaba bien?

Decimonovena vuelta del robot, 26/11/2026: para que una respuesta a un comentario no dijera un precio, el filtro borraba cualquier
número. "Atendemos de 9 a 18 hs, más de 7 años" salía publicado como "Atendemos de a hs, más de años". Se prueba el filtro con una
frase permitida que tenga números: tiene que salir igual.

### 251. Al juntar dos renglones en uno, ¿se queda con la marca del primero y pierde la del segundo?

Decimonovena vuelta del robot, 26/11/2026: la lista de compras juntaba un pedido fijo y un ingrediente de receta del mismo producto, y el
renglón se quedaba con "pedido fijo" del primero: el stock no se descontaba y se compraba de más, según el orden de carga. Un resultado
que cambia al cambiar el orden de los renglones está mal.

### 252. La cuenta que ve el cliente antes de pedir algo, ¿usa la misma regla que el servidor cuando lo aprueba?

Vigésima vuelta del robot, 26/11/2026: el portal le sumaba el 15% a cada extra siempre, y el servidor sólo lo suma cuando el evento es
de un año posterior a la firma. El cliente veía $257.500 y el total quedaba en $250.000. Se compara la cifra de la pantalla con la que
guarda la acción, en los dos casos de la regla.

### 253. Un control de "ya se avisó", ¿ve también lo que la misma corrida acaba de preparar?

Vigésima vuelta del robot, 26/11/2026: los recordatorios de cuota miraban sólo los mensajes leídos al empezar. Un cliente con dos cuotas
vencidas recibía dos recordatorios el mismo día.

### 254. Un control que compara contra un dato, ¿qué hace cuando ese dato falta?

Vigésima vuelta del robot, 26/11/2026: con la verificación de ubicación prendida, si el salón no tenía coordenadas, la verificación no
corría y la llegada se anotaba como verificada. Un control que se saltea sin dejar marca es un control apagado sin aviso.

### 255. Cuando se pasa un objeto con un campo cambiado, ¿el que lo recibe lee ese campo, u otro que tiene prioridad?

Vigesimoprimera vuelta del robot, 26/11/2026: el resumen de la mañana sumaba los avisos de mozos en `itemsPrincipales`, y el envío
por WhatsApp leía primero `items`, que venía sin cambiar. Los avisos se perdían sin error.

### 256. Un envío al cliente, ¿tiene un "forzar" que salta el control de "ya se mandó" o la mano de una persona?

Vigesimoprimera vuelta del robot, 26/11/2026: procesar una reunión con la IA le mandaba el mail de acuerdos al cliente con
`forceEmail: true`, sin que nadie lo tocara, y lo repetía en cada nuevo proceso.

### 257. Lo que tiene dos versiones (con y sin alcohol, adulto y niño), ¿se mira en las dos?

Vigesimoprimera vuelta del robot, 26/11/2026: el cierre de la barra armaba la lista de insumos sólo con la receta con alcohol. Lo que
se gastaba sólo en la receta sin alcohol no aparecía nunca como faltante.

### 258. Un `.catch` pegado a una lectura que nunca tira error, ¿cree que está cuidando la falla?

Auditoría externa, 2/12/2026: Ajustes decía "Estado real de las 0 integraciones". `readData` no tira error: si falla
devuelve el valor por defecto marcado, y el `.catch(() => ({}))` de al lado nunca corre. La falla se mostraba como
"cero conectadas". Donde el vacío se muestra o decide algo, se mira `esLecturaFallida`.

### 259. Una alerta o un contador, ¿cuenta fiestas de prueba o ya pasadas?

Auditoría externa, 2/12/2026: la campana marcaba "Falta seña" de una fiesta de mayo y de "Evento de PRUEBA FUNCIONAL".
Una alerta de algo que ya no se puede hacer tapa las que sí importan. Después de la fecha sólo queda lo que se cobra.

### 260. Un título o una descripción para Google, ¿se recorta solo, sin "…" y sin pasarse?

Auditoría externa, 2/12/2026: los títulos de las notas salían cortados con "…" a los 42 caracteres y las descripciones
pasaban de 160. El largo lo controla una función compartida, no quien escribe el texto.

### 261. Cuando el guardado de uno devuelve "no existe", ¿el respaldo reescribe la lista entera?

Robot, vuelta 22, 3/12/2026: al publicar un posteo borrado en el medio, `mutarPosteo` devolvía `null` y el respaldo
escribía la lista leída al empezar: el posteo volvía y lo cambiado en el medio se perdía.

### 262. Un respaldo que corre cuando la operación tira error, ¿repite lo que la operación quizás ya hizo?

Robot, vuelta 22, 3/12/2026: si el pedido de la barra quedaba guardado y la respuesta se cortaba, el respaldo
descontaba las botellas otra vez. Antes de repetir, se mira si ya quedó hecho.

### 263. Algo que se manda afuera, ¿se reserva antes de mandarlo, o se marca recién después?

Robot, vuelta 22, 3/12/2026: dos sincronizaciones de comentarios a la vez mandaban dos mensajes privados al mismo
comentario, porque la marca de "enviado" se guardaba al final.

### 264. Una fecha "AAAA-MM-DD" leída con `new Date(...)`, ¿cae el día anterior a la noche?

Robot, vuelta 23, 3/12/2026: la tarea de montaje del día de la fiesta salía con la fecha de la víspera y vencida desde
las 21:00, porque `new Date("2027-03-14")` es medianoche de Greenwich. La fecha del evento se lee con `parseUruguayDate`.

### 265. Un interruptor del dueño, ¿lo respetan todos los canales, o sólo la pantalla donde se agregó?

Robot, vuelta 23, 3/12/2026: `mostrarPrecios` escondía los precios del presupuesto, pero el asistente de WhatsApp los
seguía dando.

### 266. Un panel que guarda lo que leyó al abrirse, ¿pisa lo que otro cambió mientras estaba abierto?

Robot, vuelta 23, 3/12/2026: Guardar en Entretenimiento volvía a activar una estación que otro había apagado. Se
mandan sólo los campos cambiados.

### 267. Un costo o monto que llega de la pantalla, ¿se guarda tal cual como gasto o cobro?

Robot, vuelta 24, 3/12/2026: los gastos de decoración se armaban con el costo que mandaba el navegador, y una
secretaria (o el cliente desde su portal) podía cambiar la ganancia de la fiesta sin tener ese permiso.

### 268. Una marca de "ya se hizo", ¿se escribe aunque algo de adentro falló?

Robot, vuelta 24, 3/12/2026: la copia de cuotas pagadas al presupuesto tragaba el error de cada una y marcaba la tarea
como hecha: esa cuota no se copiaba nunca más.

### 269. Una cantidad que se suma en una unidad, ¿se redondea con un escalón medido en otra?

Robot, vuelta 25, 3/12/2026: la lista de compras sumaba en docenas y redondeaba con el escalón de 12 unidades sueltas:
pedía 12 docenas de huevos en vez de 2.

### 270. Un guardado público, ¿pisa un campo que el formulario no le mostró a la persona?

Robot, vuelta 25, 3/12/2026: al confirmar con su enlace, el invitado borraba sin saberlo la marca de celíaco que había
puesto el organizador, porque el formulario no la mostraba y el servidor la recalculaba.

### 271. Una lectura fallida que se completa con lo de fábrica, ¿se guarda después encima de lo real?

Robot, vuelta 26, 3/12/2026: con la base lenta, las plantillas y las cláusulas del contrato se leían "de fábrica", la
pantalla las mostraba como guardadas y el próximo Guardar borraba las propias.

### 272. Un permiso, ¿se decide con `puede(...)` o con el nombre de un rol escrito en un texto?

Robot, vuelta 26, 3/12/2026: el asistente por WhatsApp daba la agenda y las cuotas a quien tuviera "ventas" o
"coordin" en el nombre del rol, aunque esa persona no tuviera el permiso.

### 273. Una lectura con `null` por omisión, ¿puede distinguir "no se pudo leer" de "no existe"?

Robot, vuelta 27, 3/12/2026: guardar una fiesta con la lectura caída la tomaba como nueva y escribía la copia vieja de
la pantalla encima: un cobro hecho en el medio volvía a pendiente. Un `null` no lleva la marca de lectura fallida.

### 274. Una respuesta pública sin filtro, ¿devuelve los datos de todos?

Robot, vuelta 27, 3/12/2026: la cola de impresión que pide la pantalla del invitado traía el nombre y el id de todos
los que pidieron fotos.

### 275. Un enlace al invitado armado a mano, ¿lleva su token?

Robot, vuelta 27, 3/12/2026: el recordatorio de los dos días antes mandaba un enlace sin token y la invitación decía
"Enlace invalido".

### 276. Una fecha de calendario, ¿pasa dos veces por un corrimiento de hora?

Robot, vuelta 28, 3/12/2026: el vencimiento de la cuota se armaba a medianoche de Greenwich y después se le restaban 3
horas: la cuota figuraba vencida el mismo día que vencía.

### 277. Un dato que el cliente o el invitado escribe, ¿alguien del equipo lo puede leer?

Robot, vuelta 28, 3/12/2026: las notas del cliente en su portal se guardaban con "✓ Notas guardadas" y ninguna
pantalla del equipo las mostraba.

### 278. Un error que se reconoce por su texto, ¿el que lo tira todavía usa ese texto?

Robot, vuelta 29, 3/12/2026: las estaciones con IA esperaban "Rate limit exceeded" y el limitador tiraba "Demasiados
intentos…": el invitado nunca veía "tomá una nueva foto".

### 279. El mismo dato, ¿se guarda con dos nombres de archivo distintos?

Robot, vuelta 29, 3/12/2026: la pantalla de redes guardaba en `social-media-posts.json` y el publicador leía
`social-posts.json`: lo que se programaba no salía nunca.

### 280. Un formulario que precarga un número del sistema, ¿lo manda después como si lo hubiera escrito la persona?

Robot, vuelta 30, 3/12/2026: el cierre de barra precargaba el conteo de todas las botellas con el stock al abrir y lo
mandaba entero: una botella pedida mientras estaba abierto volvía al depósito sin existir.

### 281. Un texto que se compara contra una palabra con tilde, ¿se le sacaron los acentos antes?

Robot, vuelta 31, 3/12/2026: la planilla de invitados buscaba "celiac" en "celíaco" sin sacar el acento: el invitado
celíaco entraba sin restricción y no salía en la hoja de cocina.

### 282. Un botón que aparece para cada elemento de una lista, ¿el servidor sabe hacerlo para todos?

Robot, vuelta 32, 3/12/2026: "Ejecutar ahora" aparecía en las 12 tareas automáticas y el servidor sólo conocía 4: las
otras 8 daban "Tarea no reconocida".

### 283. Un dato de salud de un invitado, ¿viaja en una lista que ve cualquiera?

Robot, vuelta 32, 3/12/2026: la fiesta que se entrega sin sesión llevaba la dieta y la celiaquía de todos los invitados.

### 284. Un número del contrato copiado a mano en el código, ¿es el del contrato vigente?

Robot, vuelta 33, 3/12/2026: el contrato dice que se puede subir hasta 20% de invitados y la app dejaba 30%, con un aviso
que decía "el contrato permite".

### 285. Cuando la IA falla, ¿se muestra un texto armado como si lo hubiera dicho una persona?

Robot, vuelta 33, 3/12/2026: con la IA caída, Encuestas sugería un testimonio "del cliente" que nadie escribió.

### 286. Abrir una pantalla, ¿vuelve a pagar la IA por algo que ya se generó?

Robot, vuelta 33, 3/12/2026: Encuestas regeneraba los mismos testimonios en cada carga y después de cada guardado.

### 287. Un texto que se recorta a un tope, ¿se le suma algo después del recorte?

Robot, vuelta 33, 3/12/2026: Threads recortaba a 490 y después sumaba el enlace: el posteo pasaba de 500 y se perdía el enlace.

### 288. Un borrador que la pantalla escribe sola, ¿se decide con la lectura del principio?

Robot, vuelta 33, 3/12/2026: el contrato del salón escribía el borrador si al abrir estaba vacío, aunque otro hubiera guardado en el medio.

### 289. Un número que la pantalla usa para "agotado" o "quedan N", ¿lo baja alguien?

Robot, vuelta 34, 3/12/2026: el stock de cada trago se leía para decir "agotado" y ningún pedido lo descontaba.

### 290. Una huella de "doble toque", ¿incluye lo que la persona escribió?

Robot, vuelta 34, 3/12/2026: el cierre de barra tomaba un segundo conteo distinto como repetido porque la huella sólo miraba el ajuste.

### 291. El primero de una lista de personas, ¿se muestra como dato de otra persona?

Robot, vuelta 34, 3/12/2026: el enlace de un proveedor sin persona mostraba la llegada del primero del personal.

### 292. Un control con dos caminos (sesión o enlace), ¿corta en el primero sin probar el segundo?

Robot, vuelta 34, 3/12/2026: una sesión del equipo sin permiso devolvía "sin permiso" sin mirar el enlace vigente del proveedor.

### 293. Un botón que avisa cuando sale bien, ¿avisa también cuando el servidor devuelve un error?

Robot, vuelta 34, 3/12/2026: guardar la plantilla de Repostería con error no mostraba nada.

### 294. Un "mismo día" entre dos fechas, ¿compara el texto de una fecha con hora de Greenwich?

Robot, vuelta 35, 3/12/2026: el cobro de una factura de las 23 h se tomaba como el mismo que uno a mano del día siguiente y no se sumaba.

### 295. Una acción que la ruta protege por fiesta, ¿se puede llamar directo sin esa protección?

Robot, vuelta 35, 3/12/2026: el multiagente pedía la fiesta asignada en la ruta, y la acción se podía llamar con otra fiesta.

### 296. Una lista que esconde algo a un perfil, ¿la acción sobre ese algo vuelve a mirar el perfil?

Robot, vuelta 35, 3/12/2026: la bandeja escondía las propuestas de plata y aceptarlas no pedía el permiso.

### 297. Un recibo buscado por persona y fiesta, ¿se suma una vez por cada rol?

Robot, vuelta 35, 3/12/2026: con dos roles en la misma fiesta, el reporte del empleado contaba el recibo dos veces.

### 298. Un filtro que saca precios de un texto, ¿entiende "15 mil" y los números escritos con palabras?

Robot, vuelta 35, 3/12/2026: las respuestas públicas a comentarios dejaban pasar "quince mil pesos".

### 299. Un tope de gasto, ¿se lee y se suma en dos pasos separados?

Robot, vuelta 36, 3/12/2026: las estaciones con IA miraban el tope y sumaban después: dos pedidos a la vez lo pasaban.

### 300. Algo que ya salió para afuera, ¿se vuelve a mandar si falla anotarlo?

Robot, vuelta 36, 3/12/2026: un posteo aceptado por Instagram volvía a "Programado" si fallaba guardar "Publicado".

### 301. Un botón que crea registros, ¿crea los mismos cada vez que se toca?

Robot, vuelta 36, 3/12/2026: "Generar borradores" duplicaba los cuatro posteos de la fiesta en cada toque.

### 302. Un precio que sale de buscar en una tabla, ¿vale cero si no encuentra?

Robot, vuelta 37, 3/12/2026: un servicio por tramos valía $0 si los invitados caían en un hueco o pasaban el último tramo.

### 303. Una pantalla que muestra lo guardado, ¿un efecto lo pisa con un cálculo de hoy?

Robot, vuelta 37, 3/12/2026: el panel del contrato mostraba el plan de pagos recalculado desde hoy en vez del firmado.

### 304. Un pedido repetido, ¿se devuelve como éxito aunque ya esté cancelado?

Robot, vuelta 37, 3/12/2026: reintentar un cambio de trago devolvía el pedido cancelado y el invitado quedaba sin trago.

### 305. Un error de conexión, ¿se informa como "no configurado" o "no encontrado"?

Robot, vuelta 37, 3/12/2026: Meta con el permiso vencido figuraba "no configurado" y la tarea quedaba al día.

### 306. Un pedido que se arma recorriendo los ítems, ¿se agrega una vez por cada ítem que lo menciona?

Robot, vuelta 38, 3/12/2026: con "Mozo de cocina" y "Chef" en el presupuesto, el panel de personal pedía la cocina dos veces.

### 307. Una promesa de "deshacer" o "recuperar", ¿tiene quién lo haga?

Robot, vuelta 38, 3/12/2026: el asistente prometía deshacer una acción durante 24 horas y no había forma de deshacerla.

### 308. Un total que ya trae el ajuste anual, ¿se le vuelve a aplicar?

Robot, vuelta 39, 3/12/2026: el portal calculaba el aumento por invitados con el total ya ajustado y le sumaba otra vez el 15%.

### 309. Un "no pude calcular", ¿se toma como "está bien"?

Robot, vuelta 39, 3/12/2026: el operador de la noche decía "sin stock bajo" de tragos cuyo stock no había podido calcular.

### 310. Un estado "en progreso", ¿vence si el trabajo se corta?

Robot, vuelta 39, 3/12/2026: la limpieza de 2027 quedaba "en progreso" para siempre si el servidor se cortaba a mitad.

### 311. Un `.catch` sobre `readData` para "si falla, vacío", ¿ve la lectura fallida?

Robot, vuelta 40, 3/12/2026: `readData` no tira; con la base lenta las tareas figuraban "nunca corrió" y se volvían a disparar.

### 312. Un campo borrado con `delete`, ¿llega a la base si se guarda por una mezcla de las claves que llegan?

Robot, vuelta 40, 3/12/2026: "Recibo de seña pendiente" no se borraba porque la clave borrada no llegaba al guardado.

### 313. Una métrica, ¿divide lo de un período por un total de siempre?

Robot, vuelta 40, 3/12/2026: el costo por fiesta de la publicidad dividía 30 días de gasto por todas las fiestas históricas.

### 314. Una copia, ¿se lleva lo que tiene que ser único o personal?

Robot, vuelta 41, 3/12/2026: duplicar una fiesta copiaba el enlace de la invitación, la clave del portal y los invitados.

### 315. Un interruptor de Ajustes, ¿su lectura la llama alguien fuera del panel?

Robot, vuelta 41, 3/12/2026: el Laboratorio prendía y apagaba módulos y ninguna pantalla lo leía.

### 316. Un contacto que se limpia a dígitos, ¿se mira antes si es un correo?

Robot, vuelta 41, 3/12/2026: el recordatorio a confirmados salteaba los correos o guardaba uno con números como teléfono.

### 317. Dos funciones que cuentan lo mismo, ¿lo cuentan igual?

Robot, vuelta 42, 3/12/2026: el chat del asistente mostraba la cuota vencida entera y el resumen de plata, lo que faltaba.

### 318. Un resumen, ¿muestra títulos de lo que la lista le esconde a ese perfil?

Robot, vuelta 42, 3/12/2026: el resumen de la madrugada mostraba títulos de propuestas de plata a quien no ve plata.

### 319. Un dato que no se pudo traer, ¿se guarda como cero en un historial?

Robot, vuelta 42, 3/12/2026: si Meta fallaba, el gasto del día quedaba en $0 para siempre.

### 320. Una cuenta de plata, ¿lee campos que el tipo de verdad tiene?

Robot, vuelta 43, 3/12/2026: las cuotas vencidas leían `monto` y `montoPagado`, que el plan de pagos no tiene: nunca aparecía ninguna.

### 321. Al borrar, ¿se borra el archivo antes de que se guarde el registro?

Robot, vuelta 43, 3/12/2026: si fallaba el guardado, la publicación quedaba con la foto rota.

### 322. Un agente, ¿mira lo que su descripción dice que mira?

Robot, vuelta 43, 3/12/2026: el Operador de la Noche prometía vigilar las estaciones y sólo miraba cronograma, personal y barra.

### 323. Un aviso de "enviado", ¿hay una acción que mande?

Robot, vuelta 44, 3/12/2026: "Mandar" en la bandeja de Presencia digital decía "Respuesta enviada al canal" y no llamaba a nada.

### 324. Un `.catch(() => undefined)`, ¿y después la pantalla sigue como si hubiera salido?

Robot, vuelta 44, 3/12/2026: "Llamar" en la impresión desde el celular anunciaba el número aunque el servidor no lo guardó.

### 325. Una fecha con hora, ¿se compara como texto contra un día?

Robot, vuelta 44, 3/12/2026: "Mi día" ponía en "Próximos días" las tareas del sistema que vencen hoy.

### 326. Lo que devuelve un enlace del cliente, ¿lleva campos internos?

Robot, vuelta 44, 3/12/2026: el enlace del presupuesto le mandaba al cliente el recargo de marketing y la comisión de Mercado Pago.

### 327. Al buscar palabras en un texto, ¿se sacan las tildes y la lista tiene los nombres de todos los días?

Robot, vuelta 44, 3/12/2026: "Ensalada de maní" no avisaba a un alérgico a frutos secos.

### 328. Un resultado con `motivos`, ¿lo mira la tarea antes de marcarse corrida?

Robot, vuelta 44, 3/12/2026: el aviso de la noche por WhatsApp no salía y la tarea quedaba en verde.

### 329. Una pantalla de plata, ¿muestra un cálculo de respaldo mientras carga, o si falla, el dato oficial?

Robot, vuelta 45, 3/12/2026: la liquidación de una fiesta suspendida mostraba la penalidad sin ajuste y cobrado $0 si fallaba la lectura del presupuesto.

### 330. Una acción sin pantalla que la llame, ¿devuelve plata con sólo sesión?

Robot, vuelta 45, 3/12/2026: `obtenerFiestasParaRevisarAction` devolvía lo cobrado de todas las fiestas a cualquiera con sesión.

### 331. Una tarea que lee con `readData`, ¿devuelve `ok: true` con la lista vacía de una lectura fallida?

Robot, vuelta 45, 3/12/2026: los posteos programados no salían y el panel decía "al día".

### 332. Un control de "ya existe", ¿mira una lista que pudo no leerse?

Robot, vuelta 45, 3/12/2026: con la lista del personal sin leer, el alta creaba una segunda "Ana Pérez".

### 333. Un tope diario, ¿se lee con `readData` y se escribe sin turno?

Robot, vuelta 45, 3/12/2026: el tope de 20 búsquedas web se abría con una lectura fallida y dos a la vez pasaban las dos.

### 334. Un cobro que entra por un camino, ¿se descuenta de lo que lo lleva por otro?

Robot, vuelta 46, 3/12/2026: el pago aprobado del portal no marcaba la cuota, y marcarla después cobraba dos veces.

### 335. Un texto armado con datos que pudieron no leerse, ¿cae en los datos de ejemplo?

Robot, vuelta 46, 3/12/2026: la limpieza de 2027 armaba contratos con "RUT Ejemplo" si no podía leer la empresa.

### 336. Un recorte para afuera, ¿saca los costos que viven adentro de otro campo?

Robot, vuelta 46, 3/12/2026: la fiesta que sale para afuera llevaba el costo de cada bebida y el presupuesto de decoración.

### 337. Una acción que gasta IA, sube archivos o manda datos afuera, ¿mira el permiso antes?

Robot, vuelta 47, 4/12/2026: procesar una reunión con IA subía el audio y llamaba a la IA con sólo sesión; el permiso se miraba recién al guardar.

### 338. Una plantilla leída con un valor por defecto, ¿se puede guardar entera si la lectura falló?

Robot, vuelta 47, 4/12/2026: las plantillas de reuniones y de carga se pisaban con la de fábrica.

### 339. Una promesa de aviso futuro ("te notificaremos"), ¿alguien manda ese aviso?

Robot, vuelta 47, 4/12/2026: el cliente leía "Te notificaremos cuando sea aprobado" y al aprobarlo sólo se avisaba al equipo.

### 340. Una función que devuelve lo mismo para "sin acceso" y "falló la lectura", ¿hace que el cartel culpe al usuario?

Robot, vuelta 48, 4/12/2026: el asistente del cliente decía "tu sesión venció" cuando lo que había fallado era la base.

### 341. Algo apagado a propósito, ¿la tarea lo cuenta como falla?

Robot, vuelta 48, 4/12/2026: el recordatorio a invitados apagado en Ajustes figuraba como falla en cada entrada a la app.

### 342. Un chequeo de doble toque, ¿se hace sólo cuando hay algo para mover?

Robot, vuelta 48, 4/12/2026: el segundo toque de "Guardar cierre" con el mismo conteo borraba la diferencia registrada.

### 343. Una propuesta que se acepta, ¿tiene una acción que haga lo que propone?

Robot, vuelta 49, 4/12/2026: aceptar un comprobante por WhatsApp decía "aceptada con éxito" y no anotaba el gasto.

### 344. La IA, ¿se llama antes de saber si el resultado se va a poder usar, o sin marca para no repetirla?

Robot, vuelta 49, 4/12/2026: la pasada de comentarios gastaba IA en reseñas que no podía contestar, todos los días.

### 345. Una cola sin conexión, ¿se vacía sólo con el evento "volvió la señal"?

Robot, vuelta 49, 4/12/2026: los ingresos marcados sin señal en recepción se quedaban en el aparato si se recargaba la pantalla.

### 346. Un interruptor, ¿se lee como encendido si la lectura falla, y hace algo que sale para afuera?

Robot, vuelta 50, 4/12/2026: "publicar solo" apagado por el dueño volvía a publicar en redes con una lectura fallida, y quedaba prendido en la base.

### 347. El mismo cobro, ¿se cuenta igual en todos los reportes?

Robot, vuelta 50, 4/12/2026: el reporte al contador perdía el recargo de Mercado Pago sin factura y no restaba la comisión con factura.

### 348. Una conversión de unidades, ¿sabe pasar una unidad a sí misma, o deja el costo en 0?

Robot, vuelta 51, 4/12/2026: dos latas de atún a $1.500 costaban $0 en el plato.

### 349. Lo que se pide o se compra, ¿se redondea para abajo?

Robot, vuelta 51, 4/12/2026: el pedido al proveedor decía 2,5 kg cuando la lista pedía 2,504 kg.

### 350. Un resumen que dice "todo bien", ¿miró antes si los datos vinieron incompletos?

Robot, vuelta 51, 4/12/2026: el resumen de la mañana por WhatsApp decía "todo al día" con la lectura de presupuestos fallada.

### 351. Un reporte, ¿se arma o se manda con datos que no se pudieron leer?

Robot, vuelta 52, 4/12/2026: el reporte de ganancias al contador salía en cero y se mandaba por mail con la base de facturas caída.

### 352. Una acción que deja pasar por un permiso, ¿devuelve datos de otro permiso?

Robot, vuelta 52, 4/12/2026: Analytics pedía contabilidad o CRM y le mostraba a la secretaria el sueldo de cada empleado y los márgenes.

### 353. Una cuenta compartida, ¿una pantalla la llama sin un dato que las demás le pasan?

Robot, vuelta 52, 4/12/2026: Finanzas calculaba la ganancia sin los puestos y daba más alta que la rentabilidad de la fiesta.

### 354. Un dato que se guardó una vez, ¿alguna función lo actualiza, o se usa como si estuviera al día?

Robot, vuelta 53, 4/12/2026: las cuotas del contrato quedaban en "pendiente" con $0 acumulado para siempre: el portal pedía una seña ya pagada.

### 355. Un recorte por perfil, ¿saca los costos que viven adentro de otros bloques?

Robot, vuelta 53, 4/12/2026: el operador recibía y cambiaba los costos de bebidas, repostería y decoración.

### 356. Al sumar un grupo, ¿cada renglón se pasa a la unidad del grupo?

Robot, vuelta 53, 4/12/2026: 2 docenas más 5 unidades de huevo daban 7 docenas.

### 357. ¿Algo que el dueño borró lo vuelve a crear una tarea porque sólo mira lo que existe?

Robot, vuelta 54, 4/12/2026: los borradores posfiesta borrados se regeneraban y salían en redes.

### 358. ¿El mismo total se calcula con las mismas reglas en todos lados?

Robot, vuelta 54, 4/12/2026: el simulador excluía el Club del descuento y el recálculo no.

### 359. Un horario con un solo extremo cargado, ¿se entiende bien?

Robot, vuelta 54, 4/12/2026: la barra con sólo cierre a las 02:00 quedaba cerrada toda la noche.

### 360. Una fecha que falta, ¿se reemplaza por "ahora"?

Robot, vuelta 54, 4/12/2026: una reunión sin fecha se agendaba para el instante del pedido.

### 361. Un respaldo `|| fiesta`, ¿manda el objeto entero para afuera cuando falta una parte?

Robot, vuelta 55, 4/12/2026: el zip del Video de Vida llevaba la fiesta entera, con la llave del portal.

### 362. Un "guardando" que se prende antes de llamar al servidor, ¿se apaga en un `finally`?

Robot, vuelta 55, 4/12/2026: los botones de Mi cuenta quedaban girando con la base caída.

### 363. Los días, ¿se cuentan por día de Uruguay o de a 24 horas?

Robot, vuelta 55, 4/12/2026: el seguimiento de presupuestos decía "hace 4 días" a los 5.

### 364. Un vencimiento automático, ¿lo muestra la pantalla que lista esas cosas?

Robot, vuelta 55, 4/12/2026: el enlace general del personal vencía a los 90 días y la lista decía sólo "General".

### 365. Una tarea que corre desde dos puertas, ¿toma el candado en las dos?

Robot, vuelta 56, 4/12/2026: el resumen mensual del blog podía salir dos veces a cada suscriptor.

### 366. El mismo monto, ¿se muestra crudo en una vista y resuelto en otra?

Robot, vuelta 56, 4/12/2026: el sueldo en 0 se veía $0 en el recibo y se contaba como el base.

### 367. Un filtro de palabras prohibidas, ¿borra la palabra entera o deja un pedazo?

Robot, vuelta 56, 4/12/2026: "24 horas" quedaba "oras" en las respuestas a comentarios.

### 368. Una regla de plata, ¿se aplica igual en todas las funciones que calculan lo mismo para otra pantalla?

Robot, vuelta 57, 4/12/2026: el estado de cuenta ajustaba la multa de una cancelación que el contrato no ajusta.

### 369. Las cuotas, ¿se cuentan por estado sin mirar lo pagado en parte?

Robot, vuelta 57, 4/12/2026: "Mi día" y el resumen posfiesta ignoraban montoPagado.

### 370. Un tope público por dirección de internet, ¿lo comparte todo el salón por el mismo wifi?

Robot, vuelta 57, 4/12/2026: la barra cortaba a la foto 11 del minuto para todos.

### 371. Una carpeta de archivos privados, ¿está en la lista de permisos que le corresponde o cae en el caso general?

Robot, vuelta 57, 4/12/2026: los contratos laborales se abrían con permiso de contabilidad.

### 372. Un campo que el formulario manda siempre con un valor por defecto, ¿pisa otro campo que la persona sí eligió?

Robot, vuelta 58, 4/12/2026: editar un invitado le borraba la marca de celíaco.

### 373. Una acción de una fiesta, ¿pide que sea del equipo de esa fiesta o sólo sesión?

Robot, vuelta 58, 4/12/2026: la configuración de cualquier fiesta la cambiaba cualquiera con sesión.

### 374. Un campo que sirve para reconocer a alguien, ¿lo puede editar otro?

Robot, vuelta 58, 4/12/2026: un operador se ponía el correo de un mozo y entraba a su fiesta.

### 375. Una cola sin señal, ¿descarta según el texto del error?

Robot, vuelta 58, 4/12/2026: un pedido de barra se tiraba por un tropiezo del servidor.

### 376. Una función pública a propósito, ¿le devuelve al equipo el dato entero sin el recorte por perfil?

Robot, vuelta 59, 4/12/2026: la secretaria recibía sueldos y costos desde Facturas.

### 377. Un agente o tarea que falla al leer afuera, ¿cierra como "sin novedades"?

Robot, vuelta 59, 4/12/2026: el vigilante de publicidad con Meta caído decía sin novedades.

### 378. Sumar meses a una fecha, ¿fija antes el día?

Robot, vuelta 59, 4/12/2026: el 31/12 "dentro de dos meses" daba marzo.

### 379. Un plazo "hasta el X", ¿corta al terminar el día X o al empezarlo?

Robot, vuelta 59, 4/12/2026: el invitado no podía cancelar el día que decía el texto.

### 380. Un archivo con plata o datos de personas, ¿se sube con la acción de archivos públicos?

Robot, vuelta 60, 4/12/2026: el recibo de sueldo firmado quedaba en un archivo público.

### 381. Un botón que aparece en todos los elementos de una lista, ¿lo maneja la acción para todos?

Robot, vuelta 60, 4/12/2026: "Ejecutar ahora" contestaba "Tarea no reconocida" en 8 de 12 tareas.

### 382. Un "todo al día", ¿mira los errores o sólo lo que corrió?

Robot, vuelta 60, 4/12/2026: "Poner al día" decía todo al día con tareas fallidas.

### 383. Un formulario que cambió un campo, ¿guarda el registro entero como estaba al abrir la pantalla?

Robot, vuelta 61, 4/12/2026: cambiar el costo desde un menú devolvía el stock del insumo al valor viejo.

### 384. Una lista adentro de un registro, ¿se reemplaza entera al guardar?

Robot, vuelta 61, 4/12/2026: dos personas en el mismo menú se borraban los platos.

### 385. Dos caminos para hacer lo mismo, ¿miran los dos el permiso?

Robot, vuelta 61, 4/12/2026: "Publicar ahora" no miraba el permiso de la foto y la tarea programada sí.

### 386. Datos de personas que sólo hacen falta para un cálculo, ¿viajan al navegador para calcular allá?

Robot, vuelta 62, 4/12/2026: los números de las caras de todos los invitados salían con el enlace del muro.

### 387. ¿Un número que se muestra usa la misma regla que arma la lista de verdad?

Robot, vuelta 63, 4/12/2026: el número del equipo en la presentación no contaba los mozos.

### 388. Cuando falta un dato que dice una persona, ¿se inventa un número?

Robot, vuelta 63, 4/12/2026: el asistente guardaba 100 invitados en el CRM si nadie dijo cuántos.

### 389. Una fecha guardada con hora (en Greenwich), ¿se lee tomando sus primeros diez caracteres?

Robot, vuelta 63, 4/12/2026: el contrato firmado de noche imprimía el día siguiente.

### 390. Una lectura de datos de varias áreas, ¿filtra por el permiso de cada área o sólo por uno general?

Robot, vuelta 63, 4/12/2026: el operador leía las conversaciones del asistente contable.

### 391. Un aviso o un enlace que arma la app, ¿acepta cualquier dirección que mande el que llama?

Robot, vuelta 63, 4/12/2026: un aviso al dueño podía llevar a una página de afuera.

### 392. Una lista que se guarda entera desde una pantalla, ¿pisa lo que otro camino le agregó mientras tanto?

Robot, vuelta 63, 4/12/2026: guardar la música borraba lo agregado desde el portal principal.

### 393. Una acción que manda mensajes a personas, ¿pide el permiso del módulo o sólo sesión?

Robot, vuelta 64, 4/12/2026: cualquiera del equipo reenviaba los mails de asignación con el pago.

### 394. Un documento de configuración que guardan dos pantallas, ¿cada una pisa lo que cambió la otra?

Robot, vuelta 64, 4/12/2026: el plan de pagos de la presentación volvía atrás sin aviso.

### 395. Con el mismo usuario, ¿todos los controles de permiso dicen lo mismo?

Robot, vuelta 64, 4/12/2026: una cuenta con perfil roto entraba a lo del dueño según qué control mirara.

### 396. Cuando una operación sale bien en parte, ¿dice qué falló y lo reintenta, o lo da por hecho?

Robot, vuelta 65, 4/12/2026: la publicación que falló en Facebook quedaba como publicada y no se reintentaba.

### 397. Un campo que se guarda en un ajuste, ¿lo lee alguien que cambie lo que pasa?

Robot, vuelta 65, 4/12/2026: apagar el estilo de fotos no lo apagaba.

### 398. Un reintento con el mismo número, ¿mira que sea el mismo pedido antes de devolver el anterior?

Robot, vuelta 65, 4/12/2026: el invitado se quedaba sin trago al cambiarlo después de un corte.

### 399. Un formulario para contar lo que hay, ¿arranca vacío o con el número del sistema?

Robot, vuelta 65, 4/12/2026: el cierre de barra daba diferencia cero sin que nadie contara.

### 400. Un mensaje que pudo haber salido, ¿se vuelve a mandar como si no hubiera salido?

Robot, vuelta 65, 4/12/2026: al prospecto le llegaba el recontacto dos veces.

### 401. Un informe que ven varios perfiles, ¿recorta lo que sólo ve el dueño?

Robot, vuelta 65, 4/12/2026: la secretaria veía sueldos y márgenes en la analítica.

### 402. Una lectura que hace el servidor para el portal, ¿pasa por una acción que le pide al cliente una llave que no tiene?

Robot, vuelta 65, 4/12/2026: el portal del cliente no mostraba su resumen de cobros.

### 403. Una instrucción a la IA, ¿le hace prometer un plazo o algo que nadie cumple después?

Robot, vuelta 66, 4/12/2026: el asistente prometía confirmar la fecha en un rato.

### 404. Un importe que se guarda, ¿lo calcula la app o lo manda el navegador?

Robot, vuelta 66, 4/12/2026: el equipo veía el monto que mandaba el cliente.

### 405. Una tarea apagada por un interruptor, ¿figura como corrida al día?

Robot, vuelta 66, 4/12/2026: el blog apagado figuraba al día en el panel de tareas.

### 406. Un monto que se le muestra al cliente antes de confirmar, ¿sale de la misma regla que el que se cobra?

Robot, vuelta 67, 4/12/2026: la multa del cambio de fecha que veía el cliente no era la que se cobraba.

### 407. Un botón que cambia un solo campo, ¿manda sólo ese o el objeto entero que leyó al abrir?

Robot, vuelta 67, 4/12/2026: publicar un servicio deshacía el ajuste de precios de otro.

### 408. Un ajuste numérico, ¿tiene límites en el servidor, o un valor mal cargado se reemplaza en silencio o bloquea todo?

Robot, vuelta 67, 4/12/2026: con 0 el cartel decía 0 y se usaba 300; con 5 no llegaba nadie.

### 409. Un botón que toca el invitado en su celular o en una estación, ¿mide 40 px o más?

Robot, vuelta 67, 4/12/2026: los colores del pincel del Espejo Mágico eran difíciles de tocar.

### 410. Un texto por defecto que ve el cliente, ¿contradice un ajuste o una decisión del dueño?

Robot, vuelta 68, 4/12/2026: el presupuesto sin notas hablaba del 20% de seña.

### 411. Un campo de plata, ¿arranca con un número escrito a mano en vez del de Ajustes?

Robot, vuelta 68, 4/12/2026: registrar seña arrancaba con $20.000.

### 412. Lo que se decidió esconder, ¿se puede deducir de una resta que muestra la pantalla?

Robot, vuelta 68, 4/12/2026: el simulador delataba el precio de cada servicio.

### 413. Un ajuste que suma un porcentaje a muchos registros, ¿se puede reintentar sin aplicarlo dos veces?

Robot, vuelta 68, 4/12/2026: reintentar el ajuste de márgenes subía el doble.

### 414. Una sesión sin permiso, ¿impide usar una llave válida que trae la persona?

Robot, vuelta 68, 4/12/2026: el fotógrafo con su enlace quedaba afuera por otra sesión.

### 415. Cuando falta algo, ¿se avisa o se arma un dato de mentira y se sigue?

Robot, vuelta 68, 4/12/2026: el asistente llamaba a Google con una cuenta inventada.

### 416. Crear y editar lo mismo, ¿aplican la misma regla?

Robot, vuelta 68, 4/12/2026: un insumo repetido se aceptaba al crear y no al editar.

### 417. Una subida pública, ¿controla el tipo de archivo o guarda lo que mande el navegador?

Robot, vuelta 69, 4/12/2026: el Video de Vida aceptaba cualquier archivo.

### 418. Una cantidad con unidad que se descuenta del stock, ¿se convierte a la unidad del stock?

Robot, vuelta 69, 4/12/2026: un trago en ml vaciaba el depósito de botellas.

### 419. Un campo de fecha que arranca con hoy, ¿usa el día de Uruguay?

Robot, vuelta 70, 4/12/2026: de noche el formulario ofrecía la fecha de mañana y el gasto caía en otro mes.

### 420. Un 'ya está tomado', ¿mira si lo tomó el mismo que está reintentando?

Robot, vuelta 71, 5/12/2026: el invitado que reservó un regalo no podía volver a tocarlo.

### 421. Un control de 'ya avisado', ¿mira el caso de hoy o todo el historial del cliente?

Robot, vuelta 71, 5/12/2026: el aviso de saldo no salía en la segunda fiesta del cliente.

### 422. La respuesta de un reintento, ¿pasa por el mismo recorte de permisos que la normal?

Robot, vuelta 71, 5/12/2026: la secretaria veía la cédula del empleado.

### 423. Un archivo que se baja por dos caminos, ¿pide el mismo permiso en los dos?

Robot, vuelta 71, 5/12/2026: la secretaria podía bajar contratos de empleados.

### 424. Lo que se guarda para mandar cuando vuelva la señal, ¿lo manda alguien?

Robot, vuelta 72, 5/12/2026: el saludo grabado sin señal en el buzón no se subía nunca.

### 425. Un cartel de éxito, ¿dice lo que se hizo de verdad o lo mismo para todos los estados?

Robot, vuelta 72, 5/12/2026: programar un posteo decía 'Publicado'.

### 426. Una tarea que se puede correr por dos caminos, ¿los dos hacen lo mismo antes de marcarla?

Robot, vuelta 72, 5/12/2026: el asistente proactivo figuraba al día habiendo fallado.

### 427. Un aviso automático, ¿mira el horario de no molestar antes de salir?

Robot, vuelta 72, 5/12/2026: llegaban dos avisos al celular, también de noche.

### 428. Lo que se reserva antes de llamar (tope, cupo), ¿se devuelve si la llamada falla?

Robot, vuelta 72, 5/12/2026: la voz que no salía gastaba el cupo del día.

### 429. Un total pagado que se imprime, ¿suma todo lo cobrado o lo reemplaza por un solo pago?

Robot, vuelta 72, 5/12/2026: el recibo mostraba un saldo más alto del real.

### 430. Lo que se recorta para un perfil, ¿saca sólo la plata o también lo interno?

Robot, vuelta 72, 5/12/2026: el operador veía las notas y el recargo del presupuesto.
