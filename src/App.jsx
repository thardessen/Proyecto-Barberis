import { useState } from 'react';
import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { FileUploader } from './components/FileUploader';
import './App.css';

// Configurar worker de PDF.js localmente
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

function App() {
  const [excelFile, setExcelFile] = useState(null);
  const [pdfFile, setPdfFile] = useState(null);
  const [commentaryFile, setCommentaryFile] = useState(null);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('gemini-2.0-flash');
  const [status, setStatus] = useState('idle'); // idle, processing, done, error
  const [generatedHtml, setGeneratedHtml] = useState('');

  const processExcel = async (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });

          // Buscar hoja "M Data" (prioridad absoluta)
          const sheetName = workbook.SheetNames.find(n => n.includes('M Data'));
          if (!sheetName) {
            alert('Error: No se encontró la hoja "M Data" en el Excel.');
            reject(new Error('Hoja M Data no encontrada'));
            return;
          }
          const sheet = workbook.Sheets[sheetName];

          // Convertir a JSON (matriz de arrays)
          const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1 });
          resolve(jsonData);
        } catch (err) {
          reject(err);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  };

  const processPdf = async (file) => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(' ');
      fullText += pageText + '\n';
    }
    return fullText;
  };

  const checkModels = async () => {
    if (!apiKey) {
      alert('Primero ingresa tu API Key');
      return;
    }
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
      const data = await response.json();
      if (data.error) {
        alert('Error: ' + data.error.message);
      } else {
        const modelNames = data.models.map(m => m.name.replace('models/', '')).join('\n');
        alert('Modelos disponibles para tu clave:\n' + modelNames);
      }
    } catch (e) {
      alert('Error de conexión: ' + e.message);
    }
  };

  const handleGenerate = async () => {
    if (!excelFile || !pdfFile || !commentaryFile || !apiKey) {
      alert('Por favor sube los tres archivos e ingresa tu API Key.');
      return;
    }

    setStatus('processing');
    try {
      // 1. Procesar Archivos
      const excelData = await processExcel(excelFile);
      const pdfText = await processPdf(pdfFile);
      const commentaryText = await processPdf(commentaryFile);

      // 2. Pre-procesar Datos (JavaScript) - LÓGICA DE DETECCIÓN DE ENCABEZADOS

      let headerRowIndex = -1;
      let headers = [];

      // Buscamos la fila de encabezados (Basta con encontrar "ISIN")
      for (let i = 0; i < Math.min(excelData.length, 100); i++) {
        const rowStr = JSON.stringify(excelData[i]).toLowerCase();
        if (rowStr.includes('isin')) {
          headerRowIndex = i;
          headers = excelData[i];
          console.log('Encabezados encontrados por ISIN en fila:', i);
          break;
        }
      }

      // Fallback: Si no encuentra nada, usamos la Fila 9 (índice 8) como dijo el usuario
      if (headerRowIndex === -1) {
        if (excelData.length > 8) {
          headerRowIndex = 8; // Fila 9
          headers = excelData[8];
          console.log('Usando Fila 9 por defecto');
        } else {
          throw new Error('No se pudo encontrar encabezados y el archivo tiene menos de 9 filas.');
        }
      }

      // Mapeo de Columnas EXACTO según instrucciones del usuario
      const getColIndex = (patterns) => headers.findIndex(h => h && patterns.some(p => h.toString().toLowerCase().includes(p)));

      // 1. Nombre: "Group/Investment"
      const idxName = getColIndex(['group/investment', 'group investment']);

      // 4. Rating: "Morningstar Rating Overall"
      const idxRating = getColIndex(['morningstar rating overall']);

      // 2. Flujos: "Est Fund-Level Net Flow 1 Yr (Mo-End)"
      const idxFlows = getColIndex(['est fund-level net flow 1 yr (mo-end)']);

      // 3. AUM: "Fund Size In USD"
      const idxAUM = getColIndex(['fund size in usd']);

      const idxISIN = getColIndex(['isin']);
      const idxMTD = getColIndex(['total ret mtd']);
      const idxYTD = getColIndex(['total ret ytd']);
      const idx1Y = getColIndex(['total ret 1 yr', 'total ret 1 year']);
      // Ajuste solicitado: Usar "Total Ret Annlzd 3 Yr" y "Total Ret Annlzd 5 Yr"
      const idx3Y = getColIndex(['total ret annlzd 3 yr']);
      const idx5Y = getColIndex(['total ret annlzd 5 yr']);

      // Filtrar y Extraer Datos Reales (saltando encabezados)
      const rawRows = excelData.slice(headerRowIndex + 1);

      let processedData = rawRows.filter(row => {
        const name = row[idxName] ? String(row[idxName]) : '';
        const isin = row[idxISIN] ? String(row[idxISIN]) : '';

        // Filtros Estrictos:
        // 1. Debe ser "Ninety One"
        // 2. Debe ser clase "I Acc" (Institucional Acumulación)
        // 3. Debe tener ISIN válido
        return name.includes('Ninety One') &&
          name.includes('I Acc') &&
          /^[A-Z]{2}[A-Z0-9]{9}\d?$/.test(isin);
      });

      // Ordenar: 1. Rating (Desc), 2. Flows (Desc)
      processedData.sort((a, b) => {
        const ratingA = parseFloat(a[idxRating]) || 0;
        const ratingB = parseFloat(b[idxRating]) || 0;

        // 1. Primero por Rating (Mayor a menor)
        if (ratingB !== ratingA) return ratingB - ratingA;

        // 2. Desempate por Flujos (Mayor a menor)
        const flowA = parseFloat(a[idxFlows]) || 0;
        const flowB = parseFloat(b[idxFlows]) || 0;
        return flowB - flowA;
      });

      // Preparar Top 5 para la IA
      // Creamos un objeto limpio para que la IA no se confunda con índices
      const top5Clean = processedData.slice(0, 5).map(row => ({
        Fondo: row[idxName],
        Flows12M: row[idxFlows],
        AUM: row[idxAUM],
        Rating: row[idxRating],
        ISIN: row[idxISIN],
        Rebate: '', // Columna vacía solicitada
        MTD: row[idxMTD],
        YTD: row[idxYTD],
        _1Y: row[idx1Y],
        _3Y: row[idx3Y],
        _5Y: row[idx5Y]
      }));

      const excelSample = JSON.stringify(top5Clean);

      const systemPrompt = `
        Actúa como un Analista Financiero Senior.
        
        DATOS EXCEL (TOP 5 YA FILTRADO Y ORDENADO): ${excelSample}
        TEXTO FACTSHEET: ${pdfText.substring(0, 15000)}
        TEXTO COMENTARIOS: ${commentaryText.substring(0, 15000)}
        
        TU TAREA:
        Generar el HTML del correo respetando ESTRICTAMENTE los datos y el diseño.

        1. ESTRUCTURA HTML (ORDEN OBLIGATORIO):
           1. Saludo breve.
           2. Título "Top 5 Fondos por Rating - Ninety One".
           3. LA TABLA HTML (¡VA PRIMERO!).
           4. Sección "Comentario del mes".
           5. Sección "Fondo Destacado".

        2. DATOS DE LA TABLA:
           - Usa los datos EXACTOS del JSON proporcionado.
           - NO inventes datos. Si falta algo, pon "-".
           - FORMATO NÚMEROS:
             - Flows y AUM: Divide por 1,000,000 y muestra en Millones ($mm). (Ej: 13000000 -> 13).
             - Retornos (MTD, YTD, etc): Muestra el número tal cual (redondeado a 2 decimales). NO multipliques por 100. NO pongas %.

        3. REDACCIÓN COMENTARIOS (MÁS DESARROLLADO):
           - Basado en el PDF de comentarios y factsheet.
           - Estructura OBLIGATORIA:
             * "Market Context": Resume el entorno macroeconómico y los drivers principales del mes. (1-2 párrafos breves).
             * "Performance": Explica los contribuidores y detractores clave. ¿Qué funcionó y qué no? (Bullets detallados).
             * "Outlook": Visión del gestor hacia adelante. ¿Dónde ven oportunidades o riesgos? (1-2 párrafos con visión estratégica).
           - Estilo: Profesional, analítico, en Español. Evita ser demasiado telegráfico; elabora un poco más las ideas.

        4. DISEÑO (ESTRICTO):
           - Fuente: "Calibri Light", 11pt.
           - Tabla: Encabezado Azul #002FA7, Texto Blanco.
           - Filas tabla: Fondo blanco, borde inferior gris suave.
           - Rating: Estrellas doradas (#FFC000).
           - Columnas Tabla (OBLIGATORIAS): #, Fondo, 12M Flows ($mm), AUM ($mm), Rating, ISIN, Rebate (bps), MTD, YTD, 1Y, 3Y, 5Y.
           - IMPORTANTE: La columna 5Y DEBE aparecer, aunque el valor sea 0 o "-".

        OUTPUT: Solo código HTML.
      `;

      // 3. Llamar a la API
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt }] }]
        })
      });

      const data = await response.json();

      if (data.error) throw new Error(data.error.message);

      const aiText = data.candidates[0].content.parts[0].text;
      const cleanHtml = aiText.replace(/```html/g, '').replace(/```/g, '');

      setGeneratedHtml(cleanHtml);
      setStatus('done');

    } catch (error) {
      setStatus('error');
    }
  };

  const handleDownloadEml = () => {
    if (!generatedHtml) return;

    // Construimos el archivo .eml (Formato estándar de correo)
    const emlContent = `To: 
Subject: Top 5 Fondos por Rating - Ninety One
X-Unsent: 1
Content-Type: text/html; charset="utf-8"

${generatedHtml}`;

    const blob = new Blob([emlContent], { type: 'message/rfc822' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'reporte_fondos.eml';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };


  return (
    <div className="app-container">
      <header className="app-header">
        <h1>Generador de Correos <span className="gradient-text">Barberis</span></h1>
        <p>Automatización de reportes financieros con IA</p>
      </header>

      <main className="main-content">
        <div className="config-section card">
          <h2>1. Configuración</h2>
          <div className="input-group">
            <label>Gemini API Key</label>
            <input
              type="password"
              placeholder="Ingresa tu API Key de Google Gemini"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <small>Necesaria para procesar los datos con IA.</small>
            <button
              onClick={checkModels}
              style={{
                marginTop: '0.5rem',
                padding: '0.5rem',
                fontSize: '0.9rem',
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                color: 'white',
                cursor: 'pointer'
              }}
            >
              🔍 Verificar qué modelos tengo disponibles
            </button>
          </div>
          <div className="input-group">
            <label>Modelo IA</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              style={{
                background: 'rgba(0, 0, 0, 0.2)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                padding: '0.8rem',
                borderRadius: '8px',
                color: 'white',
                fontSize: '1rem'
              }}
            >
              <option value="gemini-2.0-flash">Gemini 2.0 Flash (Recomendado)</option>
              <option value="gemini-2.5-flash">Gemini 2.5 Flash (Nuevo)</option>
              <option value="gemini-2.5-pro">Gemini 2.5 Pro (Máxima Potencia)</option>
              <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
            </select>
          </div>
        </div>

        <div className="upload-section">
          <div className="card">
            <h2>2. Subir Datos</h2>
            <div className="upload-grid">
              <FileUploader
                label="Base de Datos (Excel)"
                accept=".xlsx, .xls"
                icon="📊"
                onFileSelect={setExcelFile}
              />
              <FileUploader
                label="Factsheet (PDF)"
                accept=".pdf"
                icon="📄"
                onFileSelect={setPdfFile}
              />
              <FileUploader
                label="Comentarios (PDF)"
                accept=".pdf"
                icon="💬"
                onFileSelect={setCommentaryFile}
              />
            </div>
          </div>
        </div>

        <div className="action-section">
          <button
            className={`generate-btn ${status === 'processing' ? 'loading' : ''}`}
            onClick={handleGenerate}
            disabled={status === 'processing'}
          >
            {status === 'processing' ? 'Generando...' : '✨ Generar Correo HTML'}
          </button>
        </div>

        {generatedHtml && (
          <div className="preview-section card">
            <div className="preview-header">
              <h2>Vista Previa</h2>
              <div className="preview-actions">
                <button onClick={handleDownloadEml} className="outlook-btn">
                  📧 Abrir en Outlook
                </button>
                <button onClick={() => navigator.clipboard.writeText(generatedHtml)}>
                  📋 Copiar HTML
                </button>
              </div>
            </div>
            <div className="preview-frame">
              <iframe
                srcDoc={generatedHtml}
                title="Preview"
                style={{ width: '100%', height: '600px', border: 'none', background: 'white' }}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
