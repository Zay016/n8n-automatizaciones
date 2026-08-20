// Nodo n8n: Prep OpenAI
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

var items = $('Prep Gemini').all();
var results = [];
var systemPrompt = 'Sos un extractor de listas de precios. Tu UNICA funcion es devolver JSON valido. REGLAS: 1. Devuelve SOLO un JSON array, sin explicaciones, sin markdown, sin backticks. 2. Cada item: {"producto": "NOMBRE", "precio": NUMERO, "unidad": "UNIDAD"}. 3. El precio debe ser numero entero sin simbolos. 4. IGNORAR headers, titulos, subtotales, emails, telefonos. 5. SOLO incluir filas con nombre Y precio. 6. Extraer TODOS los productos.';

for (var i = 0; i < items.length; i++) {
  var originalText = '';
  try {
    originalText = items[i].json.geminiBody.contents[0].parts[0].text || '';
  } catch(e) {
    originalText = items[i].json.text || items[i].json.mensaje || '';
  }

  if (!originalText) continue;

  results.push({
    json: {
      openaiBody: {
        model: "gpt-4.1-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: originalText }
        ],
        temperature: 0,
        max_tokens: 16384
      },
      proveedor: items[i].json.proveedor || 'Desconocido'
    }
  });
}

if (results.length === 0) {
  return [{ json: { error: true, mensaje: 'Prep OpenAI: sin texto para procesar' } }];
}

return results;
