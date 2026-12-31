/* Biblioteca de conocimiento AutoPeritIA.
 * La base institucional inicial contiene criterios de redacción y glosario técnico
 * de elaboración propia. No incorpora normas ni plazos jurídicos sin fuente validada.
 * Las entradas personales permanecen en el almacenamiento local aislado por cuenta.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'autoperitia_biblioteca_conocimiento_v1';
  const MAX_ENTRIES = 300;
  const MAX_TEXT = 12000;
  const CATEGORIES = Object.freeze([
    { value: 'glosario', label: 'Glosario técnico-pericial' },
    { value: 'formalismo', label: 'Formalismo institucional' },
    { value: 'razonamiento', label: 'Razonamiento técnico-pericial' },
    { value: 'normativa', label: 'Marco normativo de la función pericial' },
    { value: 'jurisprudencia', label: 'Jurisprudencia sobre función pericial' },
    { value: 'procedimiento', label: 'Actuaciones y garantías de intervención pericial' },
    { value: 'plazos', label: 'Plazos vinculados a la actuación pericial' },
    { value: 'bibliografia', label: 'Bibliografía técnico-pericial y jurídica aplicada' },
    { value: 'modelo', label: 'Modelos documentales institucionales' }
  ]);

  let editingId = null;

  const SEED = [
    { id:'tech-deformacion-estructural', category:'glosario', title:'Deformación estructural', summary:'Alteración geométrica que afecta componentes portantes o resistentes de una estructura vehicular. Su calificación requiere identificar el componente y describir lo efectivamente observado.', tags:['daños','estructura','vehículos'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-deformacion-plastica', category:'glosario', title:'Deformación plástica', summary:'Cambio permanente de forma que subsiste luego de retirar la carga que lo produjo. No debe utilizarse como sinónimo de rotura.', tags:['daños','materiales','deformación'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-deformacion-elastica', category:'glosario', title:'Deformación elástica', summary:'Cambio de forma que tiende a revertirse al cesar la carga, dentro del comportamiento elástico del material. No afirmarla sin elementos que permitan sostenerla.', tags:['materiales','deformación'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-abrasion', category:'glosario', title:'Abrasión', summary:'Desgaste o remoción superficial de material por fricción o contacto relativo con otra superficie. Describir extensión, ubicación y aspecto solo cuando se hayan observado.', tags:['daños','superficie','roce'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-hundimiento', category:'glosario', title:'Hundimiento', summary:'Depresión o desplazamiento hacia el interior de una superficie o componente. No presupone por sí mismo dirección de fuerza, mecanismo de producción ni secuencia de contactos.', tags:['daños','deformación','carrocería'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-rotura', category:'glosario', title:'Rotura', summary:'Interrupción de continuidad o fractura de un componente. Diferenciarla de desprendimiento, fisura, abrasión y deformación.', tags:['daños','componentes','fractura'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-desprendimiento', category:'glosario', title:'Desprendimiento', summary:'Separación total o parcial de un elemento respecto de su posición o unión original. No inferir el momento ni la causa de la separación sin sustento.', tags:['daños','fragmentos','componentes'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-transferencia', category:'glosario', title:'Transferencia de material', summary:'Presencia de material sobre una superficie distinta de aquella a la que pertenecía. Su identificación y eventual correspondencia requieren examen suficiente; no atribuir origen por apariencia aislada.', tags:['vestigios','material','contacto'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-huella-frenado', category:'glosario', title:'Huella de frenado', summary:'Vestigio superficial que puede asociarse a una acción de frenado. Su clasificación exige valorar morfología, continuidad, ubicación y condiciones de observación; no confundir con derrape o arrastre.', tags:['vestigios','calzada','frenado'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-derrape', category:'glosario', title:'Derrape', summary:'Desplazamiento lateral o pérdida de adherencia direccional que debe describirse con apoyo en vestigios y referencias disponibles. No inferirlo de una marca inespecífica.', tags:['vestigios','trayectoria','calzada'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-posicion-final', category:'glosario', title:'Posición final', summary:'Ubicación y orientación en que se encuentra una unidad al momento de la constatación. Por sí sola no demuestra trayectoria previa, sentido de desplazamiento ni dinámica del hecho.', tags:['vehículos','escena','orientación'], source:'Criterio técnico de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-vestigio', category:'glosario', title:'Vestigio', summary:'Indicio material observable relacionado potencialmente con el hecho investigado. Describir naturaleza, ubicación, dimensiones y estado solo en la medida en que hayan sido constatados.', tags:['escena','indicios','observación'], source:'Definición técnica orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-calzada', category:'glosario', title:'Calzada', summary:'Sector de la vía destinado a la circulación de vehículos. En el relevamiento, describir configuración, superficie, delimitación y condiciones visibles sin presumir características no constatadas.', tags:['vía','escenario','circulación'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-carril', category:'glosario', title:'Carril de circulación', summary:'Franja longitudinal de la calzada destinada al desplazamiento de una fila de vehículos, esté o no delimitada mediante demarcación visible. Consignar cantidad, delimitación y sentido solo cuando puedan establecerse.', tags:['vía','calzada','demarcación'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-banquina', category:'glosario', title:'Banquina', summary:'Franja contigua a la calzada que integra la configuración de determinadas vías. No denominar banquina a cualquier superficie lateral; verificar su disposición y función en el lugar.', tags:['vía','escenario','superficie'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-interseccion', category:'glosario', title:'Intersección', summary:'Área en la que dos o más vías se cruzan o convergen. Describir su geometría, ramas, señalización y referencias espaciales según lo efectivamente relevado.', tags:['vía','cruce','geometría'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-sentido-circulacion', category:'glosario', title:'Sentido de circulación', summary:'Dirección de tránsito establecida o señalizada para una vía o carril. Diferenciarla del sentido de desplazamiento de una unidad en un momento determinado, que requiere datos propios.', tags:['vía','orientación','tránsito'], source:'Criterio técnico-pericial orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-orientacion-vehicular', category:'glosario', title:'Orientación vehicular', summary:'Alineación del eje longitudinal del rodado respecto de una referencia espacial definida. Indicar el sistema de referencia utilizado y no confundir orientación con trayectoria previa.', tags:['vehículos','eje longitudinal','posición'], source:'Criterio técnico-pericial orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-posicion-relativa', category:'glosario', title:'Posición relativa', summary:'Relación espacial entre dos o más elementos respecto de referencias identificables. La proximidad o ubicación relativa no acredita por sí sola contacto, interacción ni secuencia.', tags:['escena','referencias','ubicación'], source:'Criterio técnico-pericial orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-punto-referencia', category:'glosario', title:'Punto de referencia', summary:'Elemento fijo o identificable empleado para describir o medir una ubicación. Debe individualizarse con claridad y mantenerse el mismo sistema de referencia en las mediciones relacionadas.', tags:['medición','escena','coordenadas'], source:'Criterio técnico-pericial orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-marca-arrastre', category:'glosario', title:'Marca de arrastre', summary:'Traza superficial que puede producirse por el desplazamiento de un elemento en contacto con otra superficie. Describir morfología, continuidad, dimensiones y ubicación; no atribuir agente ni mecanismo sin examen suficiente.', tags:['vestigios','calzada','marcas'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-marca-roce', category:'glosario', title:'Marca de roce', summary:'Alteración superficial lineal o localizada asociada a fricción o contacto. Diferenciarla de rayado, abrasión y transferencia de material según su aspecto observable, sin inferir por sí sola el objeto productor.', tags:['daños','superficie','contacto'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-rayado', category:'glosario', title:'Rayado', summary:'Surco o marca lineal superficial sobre un material o revestimiento. Registrar orientación, extensión, ubicación y profundidad únicamente si fue evaluada; no usarlo automáticamente como sinónimo de abrasión.', tags:['daños','superficie','morfología'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-fisura', category:'glosario', title:'Fisura', summary:'Discontinuidad o abertura lineal en un material que no necesariamente implica separación completa de sus partes. Diferenciarla de fractura o rotura y describir su extensión observable.', tags:['daños','materiales','fractura'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-fragmentacion', category:'glosario', title:'Fragmentación', summary:'División o rotura de un elemento en dos o más partes. Individualizar los fragmentos, su ubicación y características visibles cuando hayan sido documentados; no atribuirles origen sin correspondencia suficiente.', tags:['vestigios','fragmentos','daños'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-pliegue', category:'glosario', title:'Pliegue', summary:'Deformación localizada en la que un material presenta una flexión o doblez apreciable. Describir su ubicación, extensión y configuración sin deducir dirección o intensidad de fuerza únicamente por su presencia.', tags:['daños','carrocería','deformación'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-intrusion', category:'glosario', title:'Intrusión', summary:'Desplazamiento de un componente hacia el espacio interior de una estructura, como el habitáculo vehicular. Utilizar el término solo cuando se haya constatado la penetración o reducción del espacio correspondiente.', tags:['vehículos','estructura','habitáculo'], source:'Definición técnico-pericial orientativa de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-desalineacion', category:'glosario', title:'Desalineación', summary:'Pérdida o alteración de la alineación relativa entre componentes o conjuntos. Precisar qué elementos se comparan y cuál es la referencia; no inferir causa ni momento de producción.', tags:['vehículos','componentes','geometría'], source:'Criterio técnico-pericial orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-medicion', category:'glosario', title:'Medición', summary:'Determinación cuantitativa de una magnitud mediante instrumento, procedimiento y referencia identificables. Registrar unidad, puntos de toma y precisión disponible; no presentar estimaciones visuales como mediciones instrumentales.', tags:['metrología','dimensiones','registro'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'tech-registro-fotografico', category:'glosario', title:'Registro fotográfico', summary:'Documentación visual de elementos y condiciones observadas. Procurar vistas generales, medias y de detalle, referencias espaciales y escala cuando corresponda, sin sustituir la descripción escrita ni alterar los originales.', tags:['documentación','fotografía','trazabilidad'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'razonamiento-trazabilidad', category:'razonamiento', title:'Trazabilidad del examen', summary:'Vincular cada observación y medición con el elemento examinado, su identificación, ubicación, método y registro de respaldo. Mantener diferenciados los datos originales, las transcripciones y las modificaciones editoriales.', tags:['trazabilidad','documentación','método'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'razonamiento-medicion', category:'razonamiento', title:'Registro de magnitudes y referencias', summary:'Toda dimensión consignada debe poder relacionarse con puntos de toma, unidad, instrumento o método y referencia espacial. Si el dato es aproximado o proviene de terceros, identificarlo como tal.', tags:['medición','referencia','magnitudes'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'razonamiento-limitacion', category:'razonamiento', title:'Limitación del examen', summary:'Explicitar qué no pudo observarse, medirse, verificarse o compararse y por qué, cuando esa limitación incida en el alcance del resultado. No convertir una limitación en afirmación de inexistencia.', tags:['alcance','limitaciones','verificación'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'razonamiento-reproducibilidad', category:'razonamiento', title:'Reproducibilidad descriptiva', summary:'Redactar observaciones y mediciones de modo que otro profesional pueda identificar el elemento, la referencia y el procedimiento documentado. No afirmar reproducibilidad experimental si no se realizó un ensayo controlado.', tags:['método','reproducibilidad','documentación'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'formalismo-fuentes', category:'formalismo', title:'Separación entre constatación e interpretación', summary:'Distinguir expresamente los datos observados, medidos, documentados, referidos por terceros y las inferencias técnicas. No presentar una interpretación como constatación directa.', tags:['redacción','metodología','certeza'], source:'Criterio editorial institucional AutoPeritIA', status:'validado', scope:'institucional' },
    { id:'formalismo-alcance', category:'formalismo', title:'Expresión del alcance y las limitaciones', summary:'Diferenciar “no informado”, “no consignado”, “no evaluado”, “no se pudo verificar” y “se constató ausencia”. No extender una conclusión más allá del objeto, método y elementos examinados.', tags:['redacción','limitaciones','alcance'], source:'Criterio editorial institucional AutoPeritIA', status:'validado', scope:'institucional' },
    { id:'formalismo-concision', category:'formalismo', title:'Cohesión y economía expresiva', summary:'Ordenar cada párrafo mediante identificación del elemento, ubicación y característica constatada. Evitar repeticiones, fórmulas vacías y conectores que sugieran causalidad o secuencia no acreditadas.', tags:['estilo','cohesión','claridad'], source:'Criterio editorial institucional AutoPeritIA', status:'validado', scope:'institucional' },
    { id:'razonamiento-secuencia', category:'razonamiento', title:'Secuencia del razonamiento pericial', summary:'Organizar el análisis en objeto del examen, elementos disponibles, observaciones, características técnicas, análisis, limitaciones y conclusiones. La conclusión debe derivar de premisas expresas y verificables.', tags:['método','análisis','conclusión'], source:'Marco metodológico orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'razonamiento-no-inferencia', category:'razonamiento', title:'Límite inferencial', summary:'Los daños materiales, una posición final o un vestigio aislado no determinan por sí solos velocidad, dirección de fuerza, secuencia de contactos, causalidad ni atribución de roles. Requerir evidencia y método específicos.', tags:['inferencia','daños','dinámica'], source:'Criterio de rigor técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'razonamiento-correspondencia', category:'razonamiento', title:'Correspondencia entre elementos', summary:'Una correspondencia entre daños, piezas o vestigios requiere comparar características observables suficientes y explicitar las limitaciones. La semejanza genérica no acredita identidad ni contacto entre elementos.', tags:['comparación','daños','correspondencia'], source:'Criterio de rigor técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'legal-ley-24449', category:'normativa', title:'Ley Nacional 24.449 — Tránsito', summary:'Marco nacional de tránsito y seguridad vial. Su ámbito de aplicación, adhesiones y relación con la normativa local deben analizarse según la jurisdicción concreta. No asumir aplicación automática e íntegra a todo supuesto en CABA.', tags:['tránsito','seguridad vial','normativa nacional'], source:'https://www.argentina.gob.ar/normativa/nacional/ley-24449-818/actualizacion', jurisdiction:'Nación / jurisdicciones adheridas', status:'pendiente', scope:'institucional' },
    { id:'legal-ley-2148', category:'normativa', title:'Ley CABA 2.148 — Código de Tránsito y Transporte', summary:'Aprueba el Código de Tránsito y Transporte de la Ciudad Autónoma de Buenos Aires. El Boletín Oficial informa texto actualizado con fecha de actualización 28/07/2025 y consolidación por Ley 6.764. Verificar reformas posteriores antes de aplicarlo como vigente.', tags:['CABA','tránsito','transporte','normativa local'], source:'https://boletinoficial.buenosaires.gob.ar/normativaba/norma/95322', jurisdiction:'Ciudad Autónoma de Buenos Aires', status:'pendiente', scope:'institucional' },
    { id:'legal-ley-2303', category:'procedimiento', title:'Ley CABA 2.303 — Código Procesal Penal', summary:'Referencia normativa de contexto para actuaciones penales de CABA, no manual de litigación. Interesa únicamente identificar disposiciones que incidan de modo directo en la intervención del auxiliar técnico: designación o convocatoria, condiciones de examen, participación técnica, conservación de elementos, deber de reserva y plazo expresamente fijado por la autoridad requirente. No convierte al perito en director del proceso ni habilita a interpretar funciones de fiscales o jueces. Los artículos y plazos citados requieren cotejo con texto oficial consolidado y vigencia antes de aplicarse a una actuación concreta.', tags:['CABA','proceso penal','peritos','dictamen','plazos'], source:'https://juristeca.jusbaires.gob.ar/compilacion-normativa-juristeca/ley-2303/', jurisdiction:'Ciudad Autónoma de Buenos Aires', status:'pendiente', scope:'institucional' },
    { id:'legal-caba-2303-designacion', category:'procedimiento', title:'CABA — Designación y directivas periciales (Ley 2.303, arts. 136–139)', summary:'En actuaciones comprendidas por el Código Procesal Penal de CABA, regula la oportunidad del informe pericial, designación, intervención de las partes, deber de aceptación y directivas. El plazo de tres días del art. 137 corresponde a la facultad de las partes de designar peritos propios; no es el plazo general del perito oficial. El art. 139 dispone que la autoridad requirente concrete las cuestiones y fije el plazo del informe. Las partes y consultores pueden asistir y pedir aclaraciones, retirándose durante la deliberación. Aplicar solo tras confirmar jurisdicción, régimen y alcance del encargo.', tags:['CABA','designación','perito oficial','perito de parte','directivas'], source:'https://boletinoficial.buenosaires.gob.ar/normativaba/norma/98678', jurisdiction:'Ciudad Autónoma de Buenos Aires — actuaciones alcanzadas por la Ley 2.303', verifiedAt:'2026-12-30', article:'Arts. 136 a 139', status:'validado', scope:'institucional' },
    { id:'legal-caba-2303-conservacion-dictamen', category:'procedimiento', title:'CABA — Conservación y contenido del dictamen (Ley 2.303, arts. 140–141)', summary:'El art. 140 establece procurar la conservación de los elementos para permitir la repetición del examen; si fuera necesario destruirlos o alterarlos, o existiera discrepancia sobre las operaciones, debe informarse a la autoridad requirente antes de proceder. El art. 141 exige descripción de lo examinado en las condiciones halladas, detalle de operaciones y resultados, conclusiones técnicas, lugar, fecha y firma. Si el examen fuera irreproducible por sus características, debe grabarse o filmarse. Aplicar según jurisdicción y régimen de la actuación.', tags:['CABA','conservación','reproducibilidad','dictamen','documentación'], source:'https://boletinoficial.buenosaires.gob.ar/normativaba/norma/98678', jurisdiction:'Ciudad Autónoma de Buenos Aires — actuaciones alcanzadas por la Ley 2.303', verifiedAt:'2026-12-30', article:'Arts. 140 y 141', status:'validado', scope:'institucional' },
    { id:'legal-caba-2303-reserva', category:'procedimiento', title:'CABA — Deber de reserva del perito (Ley 2.303, art. 143)', summary:'El art. 143 impone al perito guardar reserva de cuanto conozca con motivo de su actuación. La ficha orienta el tratamiento reservado de información obtenida durante el examen; no habilita a definir por cuenta propia excepciones, divulgar datos ni reemplazar protocolos institucionales de acceso, custodia y comunicación. Aplicar solo a actuaciones comprendidas por el Código y junto con las reglas institucionales pertinentes.', tags:['CABA','reserva','confidencialidad','información pericial'], source:'https://boletinoficial.buenosaires.gob.ar/normativaba/norma/98678', jurisdiction:'Ciudad Autónoma de Buenos Aires — actuaciones alcanzadas por la Ley 2.303', verifiedAt:'2026-12-30', article:'Art. 143', status:'validado', scope:'institucional' },
    { id:'legal-cppf-caba-implementacion', category:'procedimiento', title:'Jurisdicción federal penal CABA — Implementación del CPPF', summary:'La ficha oficial de la Ley 27.063 registra que la Resolución 186/2026 del Ministerio de Justicia difirió la entrada en vigencia del CPPF para la jurisdicción de la Cámara Federal de Apelaciones en lo Penal de CABA al 15/02/2027. Hasta esa fecha no debe presumirse su aplicación general a todas las actuaciones de esa jurisdicción; la Ley 27.063 mantiene un régimen transitorio para causas en trámite y exige verificar la jurisdicción, fecha y situación procesal concreta. No confundir esta jurisdicción federal con el fuero Penal, Penal Juvenil, Contravencional y de Faltas de CABA.', tags:['Nación','CABA','jurisdicción federal','CPPF','implementación'], source:'https://www.argentina.gob.ar/normativa/nacional/---239340/actualizacion', jurisdiction:'Jurisdicción de la Cámara Federal de Apelaciones en lo Penal de la Ciudad Autónoma de Buenos Aires', verifiedAt:'2026-12-30', article:'Ley 27.063, arts. 3° y 5°; Resolución MJ 186/2026', status:'validado', scope:'institucional' },
    { id:'legal-ley-23984', category:'procedimiento', title:'Ley Nacional 23.984 — CPPN (régimen residual/transitorio)', summary:'Referencia histórica y transitoria. La Ley 23.984 fue derogada por la Ley 27.063, sin perjuicio del régimen transitorio para determinadas causas. No es fuente general para la actuación pericial actual. Solo consultar disposiciones sobre peritos cuando la autoridad interviniente confirme que la causa permanece alcanzada por ese régimen y que la regla incide directamente en la tarea técnica.', tags:['Nación','proceso penal','peritos','dictamen','plazos'], source:'https://www.argentina.gob.ar/normativa/nacional/ley-23984-383/actualizacion', jurisdiction:'Nación — régimen residual/transitorio sujeto a implementación del CPPF', status:'pendiente', scope:'institucional' },
    { id:'legal-ley-27063', category:'procedimiento', title:'Ley 27.063 — Código Procesal Penal Federal', summary:'Marco procesal de referencia solo cuando la actuación pericial se desarrolla en una jurisdicción federal alcanzada por su implementación. Su utilidad para AutoPeritIA se limita a reglas que incidan directamente en designación, intervención, acceso y examen de elementos, documentación técnica, deberes del auxiliar o plazos expresamente comunicados. No utilizarlo para elaborar estrategias procesales, valorar responsabilidad penal ni sustituir decisiones de la autoridad. Verificar cronograma y vigencia en la jurisdicción y fecha de la actuación.', tags:['Nación','CPPF','proceso penal federal','implementación progresiva','plazos'], source:'https://www.argentina.gob.ar/normativa/nacional/ley-27063-239340/actualizacion', jurisdiction:'Nación — jurisdicciones federales según cronograma de implementación', status:'pendiente', scope:'institucional' },
    { id:'razonamiento-inspeccion-sistematica', category:'razonamiento', title:'Inspección sistemática y cobertura del examen', summary:'Organizar el examen por sectores y componentes identificables, manteniendo una secuencia que permita conocer qué fue observado y qué quedó fuera del alcance. Registrar condiciones de acceso, iluminación, conservación y obstáculos relevantes. La secuencia ordena el relevamiento, pero no acredita que todos los sectores hayan podido examinarse ni que un elemento no observado esté ausente.', tags:['inspección','cobertura','método','alcance'], source:'Síntesis metodológica institucional; marco de registro y examen de ISO 21043-2:2018. https://www.iso.org/es/contents/data/standard/07/20/72041.html', status:'validado', scope:'institucional' },
    { id:'razonamiento-fotografia-secuencia', category:'razonamiento', title:'Secuencia fotográfica general, media y de detalle', summary:'Cuando el objeto y el contexto lo requieran, documentar primero la relación general con el entorno, luego la ubicación o sector y finalmente el detalle relevante. Mantener identificadores que vinculen cada toma con la pericia y el elemento. Las fotografías complementan la descripción escrita; una serie incompleta no permite reconstruir automáticamente aspectos no registrados.', tags:['fotografía','registro','secuencia','documentación'], source:'Síntesis basada en SWGDE 18-P-001-2.0, Guidelines for Evidence Photography in a Controlled Setting (2025). https://www.swgde.org/documents/published-complete-listing/18-p-001-guidelines-for-evidence-photography-in-a-controlled-setting/', status:'validado', scope:'institucional' },
    { id:'razonamiento-escala-plano-fotografico', category:'razonamiento', title:'Escala y plano de referencia en fotografía', summary:'Si se incorpora una escala, ubicarla próxima al detalle y en el mismo plano del elemento cuya dimensión se pretende ilustrar. Una escala situada a distinta profundidad puede inducir apreciación dimensional errónea por perspectiva. La escala documenta tamaño relativo; no convierte por sí sola una fotografía oblicua o no calibrada en medición métrica válida. Evitar que oculte detalles y registrar primero el estado sin escala cuando su colocación pueda alterar el elemento.', tags:['fotografía','escala','perspectiva','medición'], source:'Síntesis basada en SWGDE 18-P-001-2.0 (2025). https://www.swgde.org/documents/published-complete-listing/18-p-001-guidelines-for-evidence-photography-in-a-controlled-setting/', status:'validado', scope:'institucional' },
    { id:'razonamiento-integridad-originales-imagen', category:'razonamiento', title:'Preservación de originales y copias de trabajo', summary:'Conservar el archivo original recibido o capturado sin sobrescribirlo. Para rotar, recortar, convertir, mejorar o analizar una imagen, trabajar sobre copia identificada y documentar operación, herramienta y finalidad. Mantener la relación entre original, copia y resultado. Un hash ayuda a controlar identidad e integridad digital, pero no acredita por sí solo autenticidad del contenido ni circunstancias de captura.', tags:['imagen digital','original','integridad','hash','trazabilidad'], source:'Síntesis basada en OSAC 2021-S-0037 y SWGDE 16-I-002-2.0 (2025). https://www.nist.gov/system/files/documents/2023/04/04/OSAC%202021-S-0037%20Standard%20Guide%20for%20Forensic%20Photogrammetry.REGISTRY%20VERSION.pdf ; https://www.swgde.org/documents/published-complete-listing/16-i-002-guidelines-for-forensic-image-analysis/', status:'validado', scope:'institucional' },
    { id:'razonamiento-medicion-incertidumbre', category:'razonamiento', title:'Definición y documentación de una medición', summary:'Antes de medir, precisar qué magnitud se pretende determinar, el elemento y los puntos entre los que se toma, unidad, instrumento, método y condiciones relevantes. Registrar el resultado con la resolución disponible y advertir limitaciones o incertidumbre cuando sean pertinentes. No atribuir trazabilidad metrológica al mero hecho de usar un instrumento calibrado: la trazabilidad corresponde al resultado y requiere una cadena documentada de referencias y evaluaciones de incertidumbre adecuada al propósito.', tags:['metrología','medición','incertidumbre','instrumento'], source:'Síntesis basada en NIST, Metrological Traceability: Frequently Asked Questions and NIST Policy. https://www.nist.gov/metrology/metrological-traceability', status:'validado', scope:'institucional' },
    { id:'razonamiento-fotogrametria-alcance', category:'razonamiento', title:'Alcance y límites de la fotogrametría forense', summary:'La obtención de dimensiones desde imágenes exige seleccionar y justificar un método compatible con la geometría de captura, referencias conocidas, calibración y calidad del material. Documentar preparación, selección de imágenes, procedimiento, parámetros, resultados y fuentes de error. No extraer medidas fiables de una escala colocada en otro plano ni de una imagen sin referencias suficientes. No derivar velocidad, trayectoria o dinámica vehicular por el solo hecho de realizar una medición fotogramétrica.', tags:['fotogrametría','imágenes','método','incertidumbre','limitaciones'], source:'Síntesis basada en OSAC 2021-S-0037 y SWGDE Best Practices for the Forensic Use of Photogrammetry v1.2 (2022). https://www.swgde.org/documents/published-complete-listing/v1-0-swgde-best-practices-for-the-forensic-use-of-photogrammetry/', status:'validado', scope:'institucional' },
    { id:'razonamiento-descripcion-danos-estructurada', category:'razonamiento', title:'Descripción estructurada de daños vehiculares', summary:'Individualizar primero el rodado y el componente; luego consignar sector, ubicación, tipo de alteración y características morfológicas observadas. Incorporar dimensiones solo si fueron medidas y señalar puntos de referencia. Separar daños distintos aunque sean contiguos. No deducir por su sola forma dirección de fuerza, energía, mecanismo, secuencia, altura de contacto ni correspondencia con otro vehículo.', tags:['daños','vehículos','morfología','descripción'], source:'Criterio metodológico propio; principios de registro y reporte de ISO 21043-2:2018 e ISO 21043-5:2025. https://www.iso.org/es/contents/data/standard/07/20/72041.html ; https://www.iso.org/standard/73896.html', status:'validado', scope:'institucional' },
    { id:'razonamiento-referencia-espacial-croquis', category:'razonamiento', title:'Referencias espaciales para croquis y mediciones', summary:'Definir un sistema de referencia estable antes de consignar posiciones o dimensiones: punto fijo identificable, ejes u orientación adoptada, unidades y método de toma. Distinguir coordenadas del croquis, distancias medidas y posiciones aproximadas. Mantener correspondencia entre referencias del plano, fotografías y notas. Una representación gráfica sintetiza el registro y no sustituye los datos de campo ni habilita a completar espacios no relevados.', tags:['croquis','coordenadas','medición','referencias'], source:'Criterio metodológico propio; principios de registro y trazabilidad de ISO 21043-2:2018. https://www.iso.org/es/contents/data/standard/07/20/72041.html', status:'validado', scope:'institucional' },
    { id:'razonamiento-revision-documental', category:'razonamiento', title:'Revisión de consistencia del registro pericial', summary:'Antes de emitir el informe, cotejar identificadores, fechas, componentes, unidades, referencias espaciales y vínculos entre texto, fotografías, mediciones y croquis. Comprobar que cada afirmación pueda localizarse en una fuente de registro y que las limitaciones estén expresadas. La revisión detecta inconsistencias documentales; no reemplaza una nueva inspección ni permite resolver por conjetura datos faltantes.', tags:['control','consistencia','informe','trazabilidad'], source:'Síntesis basada en ISO 21043-5:2025, Forensic sciences — Part 5: Reporting. https://www.iso.org/standard/73896.html', status:'validado', scope:'institucional' },
    { id:'bibliografia-iso-21043-2-2018', category:'bibliografia', title:'ISO 21043-2:2018 — Recognition, recording, collecting, transport and storage of items', summary:'Norma internacional sobre reconocimiento, registro, recolección, transporte y almacenamiento de elementos de potencial valor forense, con requisitos de calidad y evaluación de escenarios. Útil como marco de consulta para trazabilidad y preservación. No es por sí misma norma jurídica argentina ni reemplaza protocolos institucionales; consultar texto íntegro antes de atribuir requisitos específicos.', tags:['ISO','registro','recolección','preservación','trazabilidad'], source:'https://www.iso.org/es/contents/data/standard/07/20/72041.html', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-iso-21043-4-2025', category:'bibliografia', title:'ISO 21043-4:2025 — Forensic sciences: Interpretation', summary:'Norma internacional publicada en junio de 2025 sobre interpretación de observaciones forenses para formular opiniones pertinentes a la pregunta de decisión, incluyendo juicio humano y modelos estadísticos. Referencia para distinguir observación e interpretación; no autoriza a AutoPeritIA a reconstruir hechos ni exceder el objeto del encargo.', tags:['ISO','interpretación','observaciones','inferencia'], source:'https://www.iso.org/standard/72039.html', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-iso-21043-5-2025', category:'bibliografia', title:'ISO 21043-5:2025 — Forensic sciences: Reporting', summary:'Norma internacional publicada en junio de 2025 sobre reporte del trabajo forense en escena o instalaciones, con foco en claridad, transparencia, integridad, imparcialidad, revisión y control de informes. Referencia de calidad documental; no se atribuyen cláusulas particulares sin consultar texto íntegro. No es legislación argentina.', tags:['ISO','informe','reporte','calidad','revisión'], source:'https://www.iso.org/standard/73896.html', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-swgde-fotografia-2025', category:'bibliografia', title:'SWGDE 18-P-001-2.0 (2025) — Guidelines for Evidence Photography in a Controlled Setting', summary:'Guía del Scientific Working Group on Digital Evidence para documentación fotográfica en entornos controlados. Incluye recomendaciones sobre preparación, escala, plano, identificación, enfoque, iluminación y evaluación. Su alcance es fotografía de evidencia en entorno controlado; no es protocolo obligatorio para toda inspección vial ni norma argentina.', tags:['SWGDE','fotografía','escala','documentación'], source:'https://www.swgde.org/documents/published-complete-listing/18-p-001-guidelines-for-evidence-photography-in-a-controlled-setting/', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-swgde-fotogrametria-v12', category:'bibliografia', title:'SWGDE (2022) — Best Practices for the Forensic Use of Photogrammetry, v1.2', summary:'Documento de buenas prácticas para exámenes fotogramétricos forenses. Trata preparación de imágenes, metodología, evaluación de resultados, incertidumbre y limitaciones. Está dirigido a examinadores con formación específica; no es guía paso a paso ni fuente de asesoramiento jurídico.', tags:['SWGDE','fotogrametría','método','incertidumbre'], source:'https://www.swgde.org/documents/published-complete-listing/v1-0-swgde-best-practices-for-the-forensic-use-of-photogrammetry/', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-osac-fotogrametria-2021', category:'bibliografia', title:'OSAC 2021-S-0037 — Standard Guide for Forensic Photogrammetry', summary:'Guía incluida en el registro OSAC para fotogrametría forense. Considera preparación de evidencia, metodología e interpretación de resultados, y señala la preservación de imágenes originales y el trabajo con copias. Verificar versión vigente del registro y alcance del examen solicitado.', tags:['OSAC','NIST','fotogrametría','imagen original'], source:'https://www.nist.gov/system/files/documents/2023/04/04/OSAC%202021-S-0037%20Standard%20Guide%20for%20Forensic%20Photogrammetry.REGISTRY%20VERSION.pdf', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-nist-trazabilidad-metrologica', category:'bibliografia', title:'NIST — Metrological Traceability: Frequently Asked Questions and NIST Policy', summary:'Recurso del National Institute of Standards and Technology que explica la trazabilidad metrológica como propiedad del resultado de medición, vinculada a una cadena documentada de calibraciones o comparaciones y a la incertidumbre. Advierte que calibrar un instrumento no garantiza por sí solo trazabilidad ni aptitud para el propósito. No certifica instrumentos de terceros.', tags:['NIST','metrología','trazabilidad','incertidumbre'], source:'https://www.nist.gov/metrology/metrological-traceability', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' },
    { id:'bibliografia-swgde-imagen-forense-2025', category:'bibliografia', title:'SWGDE 16-I-002-2.0 (2025) — Guidelines for Forensic Image Analysis', summary:'Guía de análisis forense de imágenes que aborda gestión de evidencia, integridad, control de calidad, seguridad y documentación de técnicas para permitir revisión por otro profesional competente. Distinguir análisis de imágenes de fotografía meramente documental. Consultar versión vigente y condiciones de uso.', tags:['SWGDE','imagen digital','integridad','análisis'], source:'https://www.swgde.org/documents/published-complete-listing/16-i-002-guidelines-for-forensic-image-analysis/', verifiedAt:'2026-12-30', jurisdiction:'Referencia técnica internacional; no normativa jurídica argentina', status:'validado', scope:'institucional' }
,
    { id:'metodo-identificacion-rodado', category:'razonamiento', title:'Identificación e individualización del rodado', summary:'Registrar los datos identificatorios disponibles del vehículo y distinguirlos de las características observadas durante el examen. Individualizar la fuente de cada dato (documentación, placa, grabado, consulta o manifestación) y dejar expresada cualquier limitación de lectura o verificación. No completar datos faltantes por inferencia.', tags:['identificación','rodado','trazabilidad','inspección'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-condiciones-examen', category:'razonamiento', title:'Condiciones y alcance material del examen', summary:'Dejar constancia de las condiciones relevantes en que se efectuó la inspección: disponibilidad del vehículo, accesibilidad de sectores, estado de limpieza, iluminación, elementos superpuestos y restricciones de manipulación. Registrar solo las condiciones efectivamente advertidas y explicar cómo limitan la observación cuando corresponda.', tags:['inspección','condiciones','alcance','limitaciones'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-inspeccion-por-sectores', category:'razonamiento', title:'Inspección sistemática por sectores del vehículo', summary:'Organizar el recorrido de examen mediante una secuencia constante y verificable (frontal, posterior, laterales, techo, sectores inferiores y habitáculo cuando el encargo y las condiciones lo permitan). Adaptar el recorrido al tipo de unidad y documentar los sectores no examinados. La secuencia ordena el relevamiento, pero no implica que todos los sectores deban presentar hallazgos.', tags:['inspección','vehículo','sistemática','cobertura'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-descripcion-componente', category:'razonamiento', title:'Descripción del daño por componente y ubicación', summary:'Describir cada alteración identificando componente, sector del vehículo, ubicación relativa y morfología observable. Incorporar extensión, dimensiones, coloración, material transferido o afectación de uniones únicamente si fueron examinados. Evitar agrupar daños distintos en una frase que sugiera un mismo origen no establecido.', tags:['daños','componente','ubicación','morfología'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-orientacion-dano', category:'glosario', title:'Orientación y extensión de una alteración', summary:'Cuando resulte observable, describir la orientación y extensión de una marca, deformación, fisura o abrasión respecto de referencias explícitas del componente o del vehículo. La orientación geométrica de una alteración no determina por sí sola la dirección de una fuerza ni el sentido de movimiento que la produjo.', tags:['daños','orientación','extensión','límites inferenciales'], source:'Criterio técnico-pericial orientativo de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-dimension-dano', category:'razonamiento', title:'Cuantificación dimensional de daños', summary:'Consignar dimensiones solo cuando se hayan tomado mediante un procedimiento identificable. Indicar magnitud, unidad, puntos extremos o referencias de medición y método utilizado. Si la geometría irregular impide una medición simple, describir el criterio de delimitación; no presentar una apreciación visual como valor exacto.', tags:['medición','daños','dimensiones','método'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-referencia-medicion', category:'razonamiento', title:'Referencias para mediciones vehiculares', summary:'Definir y registrar los puntos de inicio y final, eje o plano de referencia y orientación de cada medición. Mantener el mismo criterio en mediciones comparables y permitir reconstruir dónde se efectuó la toma. No comparar magnitudes obtenidas con referencias o métodos diferentes sin explicitar esa diferencia.', tags:['medición','referencia','vehículos','reproducibilidad'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-incertidumbre-medicion', category:'razonamiento', title:'Resolución, precisión e incertidumbre de medición', summary:'No confundir resolución indicada por el instrumento, precisión del procedimiento e incertidumbre del resultado. Registrar el instrumento y las condiciones relevantes cuando sean pertinentes al encargo. No expresar más cifras significativas que las justificadas por el método ni atribuir trazabilidad metrológica sin respaldo documental.', tags:['metrología','incertidumbre','instrumentos','medición'], source:'Criterio metodológico técnico-pericial de elaboración propia; referencia complementaria NIST sobre trazabilidad metrológica', status:'validado', scope:'institucional' },
    { id:'metodo-fotografia-dano', category:'razonamiento', title:'Documentación fotográfica de daños vehiculares', summary:'Vincular las vistas generales, medias y de detalle con la identificación del rodado y del sector examinado. Incluir referencias de escala y orientación cuando sean necesarias y técnicamente adecuadas. Evitar que el encuadre, la perspectiva o la iluminación oculten la morfología; conservar los archivos originales y distinguir las copias de trabajo.', tags:['fotografía','daños','escala','originales','trazabilidad'], source:'Criterio metodológico técnico-pericial de elaboración propia; bibliografía SWGDE sobre fotografía de evidencia', status:'validado', scope:'institucional' },
    { id:'metodo-correlacion-foto-descripcion', category:'razonamiento', title:'Correspondencia entre descripción escrita y registro fotográfico', summary:'Verificar que cada daño mencionado pueda localizarse en el registro visual cuando exista fotografía pertinente y que las imágenes estén correctamente identificadas. La fotografía complementa la descripción, pero no autoriza a incorporar detalles que no se distingan con claridad ni reemplaza mediciones o exámenes específicos.', tags:['fotografía','descripción','control de calidad','correspondencia'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-sector-no-examinado', category:'razonamiento', title:'Sectores no examinados o de acceso restringido', summary:'Individualizar los sectores que no pudieron observarse o examinarse, indicando la causa concreta cuando se conozca (accesibilidad, elementos montados, falta de autorización, condición del rodado u otra limitación). No describirlos como indemnes ni extender a ellos conclusiones obtenidas en sectores visibles.', tags:['limitaciones','inspección','alcance','verificación'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-dato-fuente', category:'razonamiento', title:'Procedencia y naturaleza de cada dato pericial', summary:'Distinguir en el registro qué información proviene de observación directa, medición instrumental, documentación, sistema informático o manifestación de terceros. Conservar la atribución de fuente al redactar y no convertir un dato referido en constatación propia.', tags:['fuentes','trazabilidad','observación','documentación'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' },
    { id:'metodo-control-coherencia-danos', category:'razonamiento', title:'Control de coherencia descriptiva de daños', summary:'Revisar que la denominación del componente, el sector, la ubicación, la morfología, las dimensiones y las fotografías no se contradigan entre sí. El control detecta errores de transcripción o identificación; no establece compatibilidad física, mecanismo de producción ni relación causal entre daños.', tags:['daños','control de calidad','coherencia','límites inferenciales'], source:'Criterio metodológico técnico-pericial de elaboración propia', status:'validado', scope:'institucional' }  ];

  const storageKey = () => typeof window.autoperitiaStorageKey === 'function'
    ? window.autoperitiaStorageKey(STORAGE_KEY) : STORAGE_KEY;

  function leerPersonales() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey()) || '[]');
      return Array.isArray(value) ? value.filter(validarEntrada) : [];
    } catch (_) { return []; }
  }

  function validarEntrada(item) {
    if (!(item && typeof item.id === 'string' &&
      CATEGORIES.some(category => category.value === item.category) &&
      typeof item.title === 'string' && item.title.trim() &&
      typeof item.summary === 'string' && item.summary.length <= MAX_TEXT &&
      typeof item.source === 'string' && item.source.trim() &&
      ['validado','pendiente','historico','derogado'].includes(item.status))) return false;
    const requiereVerificacion = ['normativa','jurisprudencia','procedimiento','plazos'].includes(item.category);
    if (requiereVerificacion && item.status === 'validado') {
      const fuentePrimaria = /^https:\/\//i.test(item.source);
      const fechaVerificada = /^\d{4}-\d{2}-\d{2}$/.test(item.verifiedAt || '');
      if (!fuentePrimaria || !String(item.jurisdiction || '').trim() || !fechaVerificada) return false;
    }
    if (item.category === 'plazos' && item.status === 'validado') {
      if (!String(item.article || '').trim() || !(Number(item.duration) > 0) ||
          !String(item.durationUnit || '').trim() || !String(item.trigger || '').trim() ||
          !String(item.computation || '').trim()) return false;
    }
    return true;
  }

  function obtenerTodas() {
    return [...SEED, ...leerPersonales()];
  }

  function normalizar(text) {
    return String(text || '').toLocaleLowerCase('es-AR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function recuperar(texto, tarea = 'redaccion') {
    const query = normalizar(texto);
    const terms = new Set(query.split(/[^a-z0-9]+/).filter(token => token.length > 3));
    const categoriesAllowed = tarea === 'consulta'
      ? ['normativa','jurisprudencia','procedimiento','plazos','bibliografia']
      : ['glosario','formalismo','razonamiento'];
    const ranked = obtenerTodas().filter(item =>
      item.status === 'validado' && categoriesAllowed.includes(item.category)
    ).map(item => {
      const haystack = normalizar([item.title, item.summary, item.article, item.trigger, item.computation, item.durationUnit, ...(item.tags || [])].join(' '));
      let score = 0;
      terms.forEach(term => { if (haystack.includes(term)) score += item.title.toLowerCase().includes(term) ? 4 : 1; });
      if (tarea === 'redaccion' && ['glosario','formalismo','razonamiento'].includes(item.category)) score += 2;
      return { item, score };
    }).filter(row => row.score > 0).sort((a,b) => b.score - a.score).slice(0, 9);

    const entries = ranked.map(({item}) =>
      '[' + item.category.toUpperCase() + '] ' + item.title + ': ' + item.summary +
      (item.article ? ' Disposición: ' + item.article + '.' : '') +
      (item.duration ? ' Duración: ' + item.duration + ' ' + (item.durationUnit || '') + '.' : '') +
      (item.trigger ? ' Inicio del cómputo: ' + item.trigger + '.' : '') +
      (item.computation ? ' Cómputo y excepciones: ' + item.computation + '.' : '') +
      ' Fuente: ' + item.source + '.'
    );
    return [
      'BIBLIOTECA DE CONOCIMIENTO RECUPERADA (solo contenido con estado validado):',
      ...(entries.length ? entries : ['No se recuperaron fichas específicas para este texto. Aplicá únicamente las reglas generales y los datos expresamente aportados.']),
      'REGLAS DE USO: AutoPeritIA asiste exclusivamente la función técnico-científica pericial. El operador actúa como auxiliar técnico, no como magistrado, fiscal ni director del proceso. La biblioteca orienta vocabulario, método y alcance de la intervención; nunca constituye evidencia del caso. No incorpores doctrina ni citas jurídicas al informe técnico salvo pedido expreso y pertinencia. No agregues hechos, mediciones, causas, secuencias, velocidades, trayectorias ni conclusiones no sustentadas.',
      'Las categorías normativa, jurisprudencia, procedimiento y plazos solo se utilizan para identificar obligaciones, garantías y condiciones que afecten directamente la actuación del auxiliar técnico. Excluí estrategia litigiosa, valoración jurisdiccional, teoría del caso, decisiones reservadas a fiscales o magistrados y asesoramiento a partes. Requieren fuente primaria, jurisdicción, vigencia y fecha de verificación. Si esos datos no están disponibles en una ficha validada, no afirmes su contenido ni calcules vencimientos.'
    ].join('\n');
  }

  function agregar(item) {
    const entry = {
      id: 'personal-' + (window.crypto?.randomUUID?.() || Date.now().toString(36)),
      category: item.category,
      title: String(item.title || '').trim().slice(0, 180),
      summary: String(item.summary || '').trim().slice(0, MAX_TEXT),
      tags: String(item.tags || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 20),
      source: String(item.source || '').trim().slice(0, 500),
      jurisdiction: String(item.jurisdiction || '').trim().slice(0, 120),
      verifiedAt: String(item.verifiedAt || '').trim(),
      article: String(item.article || '').trim().slice(0, 120),
      duration: String(item.duration || '').trim().slice(0, 20),
      durationUnit: String(item.durationUnit || '').trim().slice(0, 40),
      trigger: String(item.trigger || '').trim().slice(0, 240),
      computation: String(item.computation || '').trim().slice(0, 2000),
      status: item.status || 'pendiente',
      scope: 'personal',
      version: 1,
      history: []
    };
    if (!validarEntrada(entry)) throw new Error('Completá categoría, título, contenido, fuente y estado válido.');
    const current = leerPersonales();
    if (current.length >= MAX_ENTRIES) throw new Error('La biblioteca personal alcanzó el límite de ' + MAX_ENTRIES + ' fichas.');
    current.push(entry);
    localStorage.setItem(storageKey(), JSON.stringify(current));
    return entry;
  }

  function actualizarFicha(id, item) {
    const current = leerPersonales();
    const index = current.findIndex(entry => entry.id === id);
    if (index < 0) throw new Error('La ficha personal ya no existe.');
    const old = current[index];
    const next = {
      ...old,
      category: item.category,
      title: String(item.title || '').trim().slice(0, 180),
      summary: String(item.summary || '').trim().slice(0, MAX_TEXT),
      tags: String(item.tags || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 20),
      source: String(item.source || '').trim().slice(0, 500),
      jurisdiction: String(item.jurisdiction || '').trim().slice(0, 120),
      verifiedAt: String(item.verifiedAt || '').trim(),
      article: String(item.article || '').trim().slice(0, 120),
      duration: String(item.duration || '').trim().slice(0, 20),
      durationUnit: String(item.durationUnit || '').trim().slice(0, 40),
      trigger: String(item.trigger || '').trim().slice(0, 240),
      computation: String(item.computation || '').trim().slice(0, 2000),
      status: item.status || 'pendiente',
      version: (old.version || 1) + 1,
      history: [...(Array.isArray(old.history) ? old.history : []), {
        version: old.version || 1,
        title: old.title,
        summary: old.summary,
        source: old.source,
        status: old.status,
        savedAt: old.updatedAt || null
      }].slice(-10),
      updatedAt: new Date().toISOString()
    };
    if (!validarEntrada(next)) throw new Error('Completá categoría, título, contenido, fuente y estado válido.');
    current[index] = next;
    localStorage.setItem(storageKey(), JSON.stringify(current));
    return next;
  }

  function eliminarFicha(id) {
    const current = leerPersonales();
    const next = current.filter(entry => entry.id !== id);
    if (next.length === current.length) return false;
    localStorage.setItem(storageKey(), JSON.stringify(next));
    if (editingId === id) cancelarEdicion();
    return true;
  }

  function cargarEdicion(id) {
    const entry = leerPersonales().find(item => item.id === id);
    if (!entry) return;
    const form = document.getElementById('formNuevaFichaBiblioteca');
    if (!form) return;
    form.elements.category.value = entry.category;
    form.elements.title.value = entry.title;
    form.elements.summary.value = entry.summary;
    form.elements.tags.value = (entry.tags || []).join(', ');
    form.elements.source.value = entry.source;
    form.elements.jurisdiction.value = entry.jurisdiction || '';
    form.elements.verifiedAt.value = entry.verifiedAt || '';
    form.elements.article.value = entry.article || '';
    form.elements.duration.value = entry.duration || '';
    form.elements.durationUnit.value = entry.durationUnit || '';
    form.elements.trigger.value = entry.trigger || '';
    form.elements.computation.value = entry.computation || '';
    form.elements.status.value = entry.status === 'validado' ? 'pendiente' : entry.status;
    editingId = id;
    const submit = form.querySelector('[type="submit"]');
    if (submit) submit.textContent = 'Guardar nueva versión';
    const cancel = document.getElementById('cancelarEdicionFichaBiblioteca');
    if (cancel) cancel.hidden = false;
    const state = document.getElementById('estadoNuevaFichaBiblioteca');
    if (state) state.textContent = 'Editando versión ' + (entry.version || 1) + ' · al guardar se conserva el historial.';
    document.querySelector('.knowledge-add-panel')?.setAttribute('open', '');
    form.scrollIntoView?.({ behavior:'smooth', block:'nearest' });
  }

  function cancelarEdicion() {
    editingId = null;
    const form = document.getElementById('formNuevaFichaBiblioteca');
    form?.reset();
    const submit = form?.querySelector('[type="submit"]');
    if (submit) submit.textContent = 'Guardar ficha personal';
    const cancel = document.getElementById('cancelarEdicionFichaBiblioteca');
    if (cancel) cancel.hidden = true;
    const state = document.getElementById('estadoNuevaFichaBiblioteca');
    if (state) state.textContent = '';
  }

  function renderizar() {
    const list = document.getElementById('bibliotecaConocimientoLista');
    const status = document.getElementById('bibliotecaConocimientoEstado');
    if (!list) return;
    const q = normalizar(document.getElementById('buscarBibliotecaConocimiento')?.value || '');
    const category = document.getElementById('filtroBibliotecaCategoria')?.value || '';
    const rows = obtenerTodas().filter(item =>
      (!category || item.category === category) &&
      (!q || normalizar([item.title,item.summary,item.source,item.jurisdiction,...(item.tags||[])].join(' ')).includes(q))
    );
    list.replaceChildren();
    rows.forEach(item => {
      const card = document.createElement('article');
      card.className = 'knowledge-entry';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const meta = document.createElement('small');
      const label = CATEGORIES.find(value => value.value === item.category)?.label || item.category;
      meta.textContent = label + ' · ' + item.status + ' · ' + (item.scope === 'institucional' ? 'Base común' : 'Personal');
      const body = document.createElement('p');
      body.textContent = item.summary;
      const source = document.createElement('small');
      source.append('Fuente: ');
      if (/^https:\/\//i.test(item.source)) {
        const link = document.createElement('a');
        link.href = item.source;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Consultar fuente oficial';
        source.appendChild(link);
      } else {
        source.append(document.createTextNode(item.source));
      }
      source.append(document.createTextNode((item.jurisdiction ? ' · Jurisdicción: ' + item.jurisdiction : '') + (item.verifiedAt ? ' · Verificada: ' + item.verifiedAt : '')));
      card.append(title, meta, body, source);
      if (item.article || item.duration || item.trigger || item.computation) {
        const deadline = document.createElement('small');
        deadline.className = 'knowledge-deadline-meta';
        deadline.textContent = [
          item.article ? 'Disposición: ' + item.article : '',
          item.duration ? 'Duración: ' + item.duration + ' ' + (item.durationUnit || '') : '',
          item.trigger ? 'Inicio: ' + item.trigger : '',
          item.computation ? 'Cómputo: ' + item.computation : ''
        ].filter(Boolean).join(' · ');
        card.appendChild(deadline);
      }
      if (item.scope === 'personal') {
        const version = document.createElement('small');
        version.textContent = 'Versión ' + (item.version || 1) + ' · ' + (item.history?.length || 0) + ' versiones anteriores';
        const actions = document.createElement('div');
        actions.className = 'knowledge-entry-actions';
        const edit = document.createElement('button');
        edit.type = 'button'; edit.textContent = 'Editar / nueva versión';
        edit.addEventListener('click', () => cargarEdicion(item.id));
        const remove = document.createElement('button');
        remove.type = 'button'; remove.textContent = 'Eliminar';
        remove.addEventListener('click', () => {
          if (window.confirm('¿Eliminar esta ficha personal y sus versiones?')) {
            eliminarFicha(item.id);
            renderizar();
          }
        });
        actions.append(edit, remove);
        card.append(version, actions);
      }
      list.appendChild(card);
    });
    if (status) status.textContent = rows.length + ' fichas visibles · ' + SEED.length + ' institucionales iniciales · ' + leerPersonales().length + ' personales';
  }

  async function consultarIA() {
    const pregunta = String(document.getElementById('consultaBibliotecaPregunta')?.value || '').trim();
    const salida = document.getElementById('consultaBibliotecaResultado');
    const estado = document.getElementById('consultaBibliotecaEstado');
    const boton = document.getElementById('btnConsultarBiblioteca');
    if (pregunta.length < 12) {
      if (estado) estado.textContent = 'Escribí una consulta concreta de al menos 12 caracteres.';
      return;
    }
    if (!window.AutoPeritIAAI?.getConfig || !window.AutoPeritIAAI?.generate) {
      if (estado) estado.textContent = 'El motor IA no está disponible. Recargá la aplicación.';
      return;
    }
    const controller = new AbortController();
    if (boton) boton.disabled = true;
    if (estado) estado.textContent = 'Consultando únicamente el conocimiento validado disponible…';
    if (salida) salida.textContent = '';
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const config = window.AutoPeritIAAI.getConfig();
      const contexto = recuperar(pregunta, 'consulta');
      const respuesta = await window.AutoPeritIAAI.generate({
        ...config,
        systemPrompt: [
          'Actuá como asistente documental especializado en la función técnico-científica pericial y en el marco jurídico-institucional que regula esa función. El usuario es auxiliar técnico, no magistrado, fiscal ni director del proceso. Respondé exclusivamente con el contenido de las fichas validadas incluidas en el contexto y limitate a explicar cómo una regla incide directamente en la designación, convocatoria, acceso, examen, preservación, documentación, comunicación técnica, deber de reserva o plazo de la intervención pericial. No desarrolles estrategia litigiosa, teoría del caso, valoración de prueba, decisiones jurisdiccionales ni asesoramiento a las partes. No uses memoria general ni completes artículos, fechas, plazos, jurisprudencia o requisitos que no aparezcan en esas fichas.',
          'Si el contexto no contiene una fuente validada y suficiente, indicá expresamente que la biblioteca aún no dispone de respaldo verificado para responder. No inventes ni extrapoles. Diferenciá jurisdicciones y advertí si el alcance de la fuente es limitado.',
          'No calcules vencimientos sin fecha inicial, regla de cómputo, calendario aplicable y eventuales suspensiones. No reemplaces la consulta al texto oficial ni el criterio del profesional.',
          contexto
        ].join('\n\n'),
        userPrompt: 'Consulta sobre marco jurídico aplicable a la actuación técnico-pericial: ' + pregunta,
        signal: controller.signal
      });
      if (salida) salida.textContent = String(respuesta || '').trim() || 'El motor no devolvió contenido.';
      if (estado) estado.textContent = 'Consulta finalizada. Revisá las fuentes y el alcance de la respuesta.';
    } catch (error) {
      if (estado) estado.textContent = error?.name === 'AbortError'
        ? 'La consulta superó 90 segundos y fue cancelada.'
        : (error?.message || 'No se pudo completar la consulta.');
    } finally {
      clearTimeout(timer);
      if (boton) boton.disabled = false;
    }
  }

  async function importarDocumento(event) {
    const archivo = event.target.files?.[0];
    event.target.value = '';
    if (!archivo) return;
    const estado = document.getElementById('estadoImportacionBiblioteca');
    if (estado) estado.textContent = 'Leyendo documento localmente…';
    try {
      if (!window.AutoPeritIAImportador?.leerTexto) {
        throw new Error('El lector PDF/DOCX todavía no está disponible. Recargá la aplicación e intentá nuevamente.');
      }
      const resultado = await window.AutoPeritIAImportador.leerTexto(archivo);
      const titulo = document.getElementById('bibliotecaFichaTitulo');
      const contenido = document.getElementById('bibliotecaFichaContenido');
      const fuente = document.getElementById('bibliotecaFichaFuente');
      if (titulo && !titulo.value.trim()) titulo.value = archivo.name.replace(/\.(pdf|docx)$/i, '').slice(0, 180);
      if (contenido) contenido.value = resultado.texto.slice(0, MAX_TEXT);
      if (fuente && !fuente.value.trim()) fuente.value = 'Documento local: ' + archivo.name + ' · completar organismo/editorial, referencia y URL oficial';
      const advertencia = resultado.texto.length > MAX_TEXT
        ? ' Se copiaron los primeros ' + MAX_TEXT.toLocaleString('es-AR') + ' caracteres; completá la síntesis y verificá el documento íntegro.'
        : ' Revisá el texto extraído y completá una fuente verificable.';
      if (estado) estado.textContent = archivo.name + ' · ' + resultado.texto.length.toLocaleString('es-AR') + ' caracteres extraídos localmente.' + advertencia + ' La ficha permanece pendiente.';
    } catch (error) {
      if (estado) estado.textContent = error?.message || 'No se pudo leer el documento.';
    }
  }

  function inicializar() {
    ['buscarBibliotecaConocimiento','filtroBibliotecaCategoria'].forEach(id =>
      document.getElementById(id)?.addEventListener('input', renderizar));
    document.getElementById('archivoBibliotecaDocumento')?.addEventListener('change', importarDocumento);
    document.getElementById('btnConsultarBiblioteca')?.addEventListener('click', consultarIA);
    document.getElementById('cancelarEdicionFichaBiblioteca')?.addEventListener('click', cancelarEdicion);
    document.getElementById('formNuevaFichaBiblioteca')?.addEventListener('submit', event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form).entries());
      const status = document.getElementById('estadoNuevaFichaBiblioteca');
      try {
        const entry = editingId ? actualizarFicha(editingId, data) : agregar(data);
        const wasEditing = Boolean(editingId);
        editingId = null;
        form.reset();
        const submit = form.querySelector('[type="submit"]');
        if (submit) submit.textContent = 'Guardar ficha personal';
        const cancel = document.getElementById('cancelarEdicionFichaBiblioteca');
        if (cancel) cancel.hidden = true;
        if (status) status.textContent = wasEditing
          ? 'Nueva versión ' + entry.version + ' guardada. Verificá nuevamente su contenido antes de usarlo en IA.'
          : 'Ficha guardada en la biblioteca personal. Revisá su fuente y estado.';
        renderizar();
      } catch (error) {
        if (status) status.textContent = error.message;
      }
    });
    renderizar();
  }

  window.AutoPeritIABiblioteca = Object.freeze({
    categories: CATEGORIES,
    list: obtenerTodas,
    retrieve: recuperar,
    add: agregar,
    update: actualizarFicha,
    remove: eliminarFicha,
    render: renderizar,
    consultar: consultarIA
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicializar, { once:true });
  else inicializar();
})();
