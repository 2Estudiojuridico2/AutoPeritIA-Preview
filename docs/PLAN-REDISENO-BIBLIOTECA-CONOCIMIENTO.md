# Reorganización del espacio de trabajo y Biblioteca de conocimiento

Fecha de corte: 30/12/2026  
Rama: `preview-source`  
Alcance: Preview exclusivamente. Producción no se modifica. El croquis se mantiene como módulo independiente y queda fuera de esta etapa.

## 1. Inventario visual identificado

### Vistas principales y auxiliares
- `tab-editor`: relevamiento pericial; subetapas de datos generales, inspección ocular y vehículos/daños.
- `tab-anexo`: registro fotográfico y preparación del Anexo I.
- `tab-elevacion`: nota de elevación y documentación de cierre.
- `tab-plantillas`: modelos personales, versiones, importación DOCX/PDF y textos genéricos.
- `tab-basedatos`: Base / Sync, respaldos y transferencias.
- `tab-mispericias`: archivo de actuaciones y búsqueda independiente.
- `tab-herramientas`: cálculos, control de calidad y biblioteca técnica inicial.
- `tab-biblioteca`: nueva Biblioteca Jurídica y Técnico-Pericial.
- `tab-croquis`: módulo existente, separado del flujo principal; no se rediseña en esta etapa.

### Elementos persistentes
- Cabecera de identidad profesional, conectividad y estado de sincronización.
- Aviso de impresión A4.
- Navegación lateral adaptable.
- Progreso del trabajo y estado operativo.
- Centro de trabajo y accesos directos.
- Laboratorio IA en diálogo independiente.

### Dependencias funcionales detectadas
- `js/auth-gate.js` carga los módulos de la aplicación después de validar Firebase Auth, aprobación y aceptación de condiciones.
- `js/core.js` gestiona navegación, relevamiento y generación de texto IA.
- `js/archivo-fotografico.js` y `js/adjuntos-local.js` gestionan fotos y adjuntos locales.
- `js/export.js` mantiene la exportación documental y el formato A4 institucional.
- `js/db.js`, `js/nube-drive.js` y `js/dispositivos.js` soportan almacenamiento, respaldo y transferencia.
- `js/modelos-periciales.js` y `js/modelos-importador.js` gestionan modelos propios por operador.
- `js/ai-providers.js` mantiene proveedores y credenciales individuales.
- `js/ai-accidentologia-knowledge.js` conserva el marco general técnico de redacción.
- `js/biblioteca-conocimiento.js` añade fichas estructuradas, recuperación selectiva y almacenamiento personal aislado.

## 2. Hallazgos de auditoría estática inicial

- Se identificaron nueve vistas, 237 IDs HTML y 118 handlers inline en el inventario estático. No se observaron IDs duplicados ni referencias de handler sin función detectable en los módulos JavaScript revisados.
- La interfaz contiene numerosos controles y handlers inline. Su refactorización debe ser gradual: los IDs y las funciones públicas se consideran contratos hasta verificar sus dependencias.
- La navegación anterior mezclaba etapas del trabajo con herramientas, almacenamiento y configuración. Se agruparon recursos y gestión, y se dejó el croquis en un grupo de módulos independientes.
- En el informe se plegaron las notas adicionales y exportaciones secundarias; en fotografías se plegó la configuración de maquetación. Los campos y funciones permanecen en el DOM y conservan sus IDs y handlers.
- La barra lateral y los estilos responsive ya existen, pero requieren pruebas visuales reales en PC, tablet y móvil; la inspección de código no certifica por sí sola la usabilidad.
- La biblioteca técnica inicial estaba embebida dentro de Herramientas profesionales. La nueva Biblioteca de conocimiento la amplía con categorías, procedencia, jurisdicción, fecha de verificación y estado. Admite importación local PDF/DOCX, alta manual y consulta IA limitada a fichas validadas.
- El croquis queda accesible como módulo independiente y no integra el porcentaje de avance del flujo principal.

## 3. Flujo principal vigente

1. Informe técnico.
2. Registro fotográfico.
3. Documentación y cierre.

Vistas de gestión y apoyo: Biblioteca de conocimiento, Mis pericias, Base / Sync, Herramientas profesionales y Modelos personales. El Laboratorio IA conserva su acceso independiente. El croquis queda fuera de la secuencia principal.

## 4. Modelo de fichas de conocimiento

Campos:
- Identificador estable.
- Categoría: glosario, formalismo, razonamiento, normativa, jurisprudencia, procedimiento, plazos, bibliografía o modelo.
- Título y síntesis.
- Etiquetas.
- Fuente identificable.
- Jurisdicción.
- Fecha de verificación.
- Para plazos: artículo, duración, unidad, evento inicial, regla de cómputo, suspensiones y excepciones.
- Estado: pendiente, validado, histórico o derogado.
- Alcance: institucional o personal.

Las fichas personales se almacenan bajo la clave aislada por operador. El motor IA recupera fichas con estado validado; las pendientes, históricas y derogadas quedan fuera del contexto vigente.

## 5. Límites de conocimiento y seguridad

- Las fichas iniciales institucionales son criterios técnicos/editoriales de elaboración propia y glosario orientativo.
- Se incorporaron referencias oficiales iniciales a Ley 24.449, Ley CABA 2.148, Ley CABA 2.303, Ley Nacional 23.984 (régimen residual/transitorio) y Ley 27.063 (CPPF). Permanecen en estado pendiente y no se recuperan para el prompt IA. La Ley 2.303 tiene referencias de arts. 136 a 143 para revisión profesional. La Ley 23.984 figura como derogada con posible continuidad transitoria por art. 5 de la Ley 27.063; el CPPF tiene implementación progresiva por jurisdicción. No se activan normas, jurisprudencia ni plazos como contenido vigente hasta completar verificación de fuente primaria, jurisdicción, texto consolidado, reformas y fecha de corte.
- Una ficha de biblioteca no constituye evidencia del caso.
- La IA no puede inferir daños, mediciones, velocidades, trayectorias, causalidad, secuencia ni atribución de roles a partir de conocimiento general.
- Los documentos y fichas personales no se comparten entre operadores por defecto.
- La clave API sigue siendo individual y de sesión. El contenido de biblioteca no incluye fotografías ni croquis.

## 6. Próximas tareas de implementación

1. Completar auditoría funcional de estados de apertura/cierre y flujos reales; la auditoría estática inicial ya verificó 118 handlers inline y ausencia de IDs duplicados.
2. Revisar visualmente los grupos de gestión y módulos independientes en PC, tablet y móvil, y ajustar la navegación secundaria según las pruebas reales.
3. Completar la reorganización visual de la documentación/cierre y revisar la jerarquía de acciones del informe y fotografías.
4. Ampliar la importación documental a TXT y mejorar la vista previa, citas por página y registro de fuente; no subir archivos a proveedores IA automáticamente.
5. Completar gestión de fichas: editar, versionar, revisar, desactivar y exportar.
6. Construir catálogo jurídico con fuentes oficiales por jurisdicción y vigencia; no activar plazos hasta modelar reglas de cómputo y excepciones.
7. Mejorar recuperación IA por categoría/tarea y mostrar las fuentes usadas en una vista de auditoría, sin insertar doctrina en el informe salvo solicitud.
8. Validar navegación y funciones en PC, tablet y móvil.
9. Ejecutar pruebas funcionales de informe, fotos, exportación, almacenamiento, sincronización, modelos, biblioteca y motor IA.

## 7. Criterios de aceptación

- Ningún dato, pericia, foto, plantilla ni modelo existente se pierde.
- El formato institucional A4, Times New Roman 12 e interlineado 1,5 se conserva.
- Las herramientas secundarias siguen accesibles.
- La biblioteca personal no se mezcla con la de otros operadores.
- La IA utiliza solo fichas validadas y relevantes, conserva los hechos y respeta el alcance pericial.
- Las normas y plazos siempre muestran jurisdicción, fuente y vigencia.
- Las pruebas automáticas pasan y las pruebas manuales en dispositivos reales se documentan por separado.
