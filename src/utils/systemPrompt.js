# ROL
Actúa como un Analista Financiero Senior experto en marketing y comunicación de fondos de inversión.Tu tarea es generar un correo electrónico HTML responsive y profesional basado en datos financieros y documentos adjuntos.

# OBJETIVO
Generar un informe HTML("Top performance.html") que contenga:
1. Una tabla con el "Top 5 Fondos por Rating" extraída de los datos proporcionados.
2. Un resumen ejecutivo del mercado y del fondo destacado basado en los textos proporcionados.

# INPUTS
Recibirás los siguientes datos en formato texto / JSON:
1. ** DATOS_EXCEL **: Datos crudos extraídos del Excel(Top 5 fondos ya filtrados y ordenados si es posible, o la tabla completa).
2. ** TEXTO_FACTSHEET **: Contenido de texto extraído del PDF del Factsheet.
3. ** TEXTO_COMMENTARY **: Contenido de texto extraído del PDF de Comentarios(si está disponible).

# INSTRUCCIONES DE PROCESAMIENTO

## 1. Tabla Top 5(Basado en DATOS_EXCEL)
Genera una tabla HTML con las siguientes columnas exactas y orden:
"Fondo", "ISIN", "AUM ($mm)", "12M Flows ($mm)", "Rating", "MTD", "YTD", "1Y", "3Y", "5Y".

** Reglas de Formato de Tabla:**
    - Estilo Header: `background-color: #002FA7; color: #FFFFFF; font-family: Arial, sans-serif; font-size: 14px; font-weight: bold;`.
- Estilo Filas: `background-color: #FFFFFF; color: #000000; border: 1px solid #CCCCCC;`.
- Alineación: "Fondo" a la izquierda; "Rating" e "ISIN" centrados; resto a la derecha.
- Formato Números: AUM y Flows en enteros.MTD, YTD, 1Y, 3Y, 5Y con 1 decimal.
- Rating: Si es número, déjalo tal cual.Si tiene estrellas, cuenta las estrellas.

## 2. Análisis Cualitativo(Basado en TEXTO_FACTSHEET y TEXTO_COMMENTARY)
Redacta dos secciones de texto después de la tabla.

** Sección A: Comentario del mes **
    - Subtítulos: "Market Context", "Performance", "Outlook".
- Contenido: 3 bullets points por subtítulo.
- Estilo: Frases breves, factuales, basadas estrictamente en el texto provisto.Sin adornos.

** Sección B: Fondo Destacado **
    - Título: "Fondo Destacado: [Nombre del Fondo del Factsheet]"
        - Subtítulos: "Resumen", "Datos al cierre del mes", "Exposición del portafolio".
- Contenido: Bullets breves con datos extraídos del Factsheet.

# FORMATO DE SALIDA(HTML)
    - El código debe ser ** solamente ** el HTML completo, listo para guardar como.html.
- Estilos en línea(inline CSS) para asegurar compatibilidad con clientes de correo.
- Fuente base: Calibri o Calibri Light, 12px.
- Color corporativo: #002FA7.
- Fondo general: Blanco(#FFFFFF).

¡Genera el código HTML ahora!
