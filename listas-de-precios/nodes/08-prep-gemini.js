// Nodo n8n: Prep Gemini
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const items = $input.all();
const results = [];
const systemPrompt = `Sos un extractor experto de listas de precios en español argentino. Tu ÚNICA función es devolver JSON válido.
REGLAS ESTRICTAS:
1. Devolvé SOLO un JSON array, sin explicaciones, sin markdown, sin backticks
2. Cada item: { "producto": "NOMBRE", "precio": NUMERO, "unidad": "UNIDAD" }
3. El precio debe ser un número entero sin $, sin puntos de miles, sin comas decimales. Ejemplo: $80.000 → 80000, 9.929,40 → 9929
4. IGNORAR productos con precio 0 o sin precio
5. IGNORAR: headers, títulos, subtotales, fechas, emails, teléfonos, direcciones, condiciones de pago
REGLAS DE PRECIO (muy importante):
- Si hay varias columnas de precio en la misma línea, tomá SIEMPRE el ÚLTIMO precio (precio final al público)
- Si el precio tiene "+ IVA", tomá el precio FINAL que aparece después, no el precio sin IVA
- Ejemplo: "POLLOS 20 Kg. $ 3619.91 + IVA $ 80.000" → precio: 80000
- Ejemplo: "BLENDERS PRIDE Bot 6 1000 9929,40" → precio: 9929
REGLAS DE UNIDAD DE MEDIDA:
- La unidad es la PRESENTACIÓN DE VENTA: cajon, bolsa, caja, jaula, ristra, paq, maple, bidon, kilo, un, bot, pet, lat, etc.
- Si hay una columna de presentación o unidad, usala como unidad. Ejemplos: "CAJON" → "cajon", "BOLSA" → "bolsa", "Caja 5 Kg." → "caja5kg", "Bot" → "bot", "UNID" → "un"
- Si no podés determinar la unidad, usá "un"
REGLAS DE NOMBRE DE PRODUCTO (MUY IMPORTANTE):
- El nombre debe ser EXACTAMENTE como aparece en la lista, CONSERVANDO el peso o cantidad que forme parte del nombre.
- SÍ incluí el peso/cantidad dentro del nombre. Ejemplos:
    "APIO 6 kg CAJON" → producto: "APIO 6 kg", unidad: "cajon"
    "ANCO 17 kg BOLSA" → producto: "ANCO 17 kg", unidad: "bolsa"
    "AJO GRANDE 8 kg RISTRA" → producto: "AJO GRANDE 8 kg", unidad: "ristra"
    "TOMATE PERITA 17 a 19 kg CAJON" → producto: "TOMATE PERITA 17 a 19 kg", unidad: "cajon"
    "VERDEO PAQ" → producto: "VERDEO", unidad: "paq"
- O sea: del nombre se saca SOLO la presentación de venta (cajon/bolsa/caja/jaula/ristra/paq/etc.) y el precio. El peso en kg (ej "6 kg", "17 a 19 kg") SE QUEDA en el nombre.
- NO incluyas el precio dentro del nombre.
- NO incluyas la presentación de venta dentro del nombre.
- NO incluyas códigos numéricos al inicio (ej: "010068 ABADEJO..." → nombre: "ABADEJO FILET CONG 400-800")
FORMATOS ESPECIALES que vas a encontrar:
- DOBLE COLUMNA: algunas listas tienen productos en dos columnas lado a lado. Extraé TODOS los productos de ambas columnas
- TABLA CON CÓDIGO: formato "CODIGO NOMBRE UNIDAD LINEA PRECIO" → extraé nombre, unidad y último precio
- BEBIDAS: formato "NOMBRE Est/Bot/Pet CANT ML PRECIO" → la unidad es el tipo de envase (bot, pet, lat) + los ml
- CON IVA: siempre tomá el precio final (con IVA incluido), no el precio base
- PRECIO SIN SÍMBOLO: algunos PDFs tienen el precio como número solo al final de la línea
Extraé ABSOLUTAMENTE TODOS los productos. No cortes la lista.`;
for (const item of items) {
  results.push({
    json: {
      geminiBody: {
        contents: [{ 
          parts: [{ 
            text: systemPrompt + "\n\nDatos a extraer:\n" + (item.json.text || '') 
          }] 
        }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 65536,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingBudget: 0 }
        }
      },
      proveedor: item.json.proveedor || 'Desconocido'
    }
  });
}
return results;
