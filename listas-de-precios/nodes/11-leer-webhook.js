// Nodo n8n: Leer webhook
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const item = $input.first();

// IDs obligatorios para la BD
const archivoSubidoId = item.json.body?.archivo_subido_id || item.json.archivo_subido_id || null;
const proveedorId = item.json.body?.proveedor_id || item.json.proveedor_id || null;

// Proveedor que manda Mateo (tiene prioridad absoluta)
const proveedorWebhook = (item.json.body?.proveedor || item.json.proveedor || '').trim();

// Campos opcionales del form
const fechaDesde = item.json.body?.fecha_vigencia_desde || item.json.fecha_vigencia_desde || '';
const fechaHasta = item.json.body?.fecha_vigencia_hasta || item.json.fecha_vigencia_hasta || '';

// Detectar binario
const binaryKeys = Object.keys(item.binary || {});
const binaryKey = binaryKeys.find(k => ['archivo', 'data', 'file'].includes(k)) || binaryKeys[0] || 'data';
const binary = item.binary?.[binaryKey] || {};

const fileName = binary.fileName || '';
const mimeType = binary.mimeType || 'application/octet-stream';

const newBinary = {};
if (binary && Object.keys(binary).length) {
  newBinary.archivo = binary;
}

return [{
  json: {
    archivo_subido_id: archivoSubidoId,
    proveedor_id: proveedorId,
    proveedor: proveedorWebhook,
    proveedor_manual: proveedorWebhook,
    fecha_vigencia_desde: fechaDesde,
    fecha_vigencia_hasta: fechaHasta,
    file_name: fileName,
    mime_type: mimeType,
    origen_entrada: 'webhook',
    message: {
      document: {
        file_name: fileName,
        mime_type: mimeType
      }
    }
  },
  binary: newBinary
}];
