// Nodo n8n: Code in JavaScript2
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const item = $input.first();
const binaryData = await this.helpers.getBinaryDataBuffer(0, 'archivo');
const base64 = binaryData.toString('base64');
const mimeType = item.binary.archivo.mimeType;

return [{
  json: {
    contents: [
      {
        parts: [
          {
            text: "Eres un OCR especializado en listas de precios de carnicerías argentinas.\n\nREGLA CLAVE: En Argentina el PUNTO es separador de MILES.\n$14.000 = 14000, $9.500 = 9500, $25.000 = 25000\n\nTodos los precios están entre 5000 y 99000. Si ves un número menor a 1000, lo estás leyendo mal.\n\nDevuelve SOLO este JSON sin texto ni backticks:\n[{\"producto\": \"Parrillero\", \"precio\": 14000, \"unidad\": \"kilo\"}]"
          },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 4096
    }
  }
}];
