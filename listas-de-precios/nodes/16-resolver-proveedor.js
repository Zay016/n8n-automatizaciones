// Nodo n8n: Resolver Proveedor
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const item = $input.first();

const fileName =
  item.json.file_name ||
  item.json.message?.document?.file_name ||
  item.binary?.archivo?.fileName ||
  '';

const mimeType =
  item.json.mime_type ||
  item.json.message?.document?.mime_type ||
  item.binary?.archivo?.mimeType ||
  'application/octet-stream';

// Proveedor desde webhook (prioridad absoluta)
const proveedorWebhook = (() => {
  try { const p = $('Leer webhook').first().json.proveedor; if (p && p.trim()) return p.trim(); } catch(e) {}
  return '';
})();

// Proveedor desde Telegram
const proveedorTelegram = (() => {
  try { const p = $('Normalizar Telegram').first().json.proveedor; if (p && p.trim() && p !== 'archivo') return p.trim(); } catch(e) {}
  return '';
})();

function limpiarNombreArchivo(nombre) {
  return String(nombre || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/[-]+/g, ' ')
    .replace(/\s*\(\d+\)\s*$/i, '')
    .replace(/\s+v?\d{3,}([._-]\d+)*\s*$/i, '')
    .replace(/\s+\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

let ext = '';
if (fileName && fileName.includes('.')) {
  ext = fileName.split('.').pop().toLowerCase();
}

const proveedorArchivo = limpiarNombreArchivo(fileName);

const proveedorFinal =
  proveedorWebhook ||
  proveedorTelegram ||
  proveedorArchivo ||
  'Desconocido';

const proveedorOrigen =
  proveedorWebhook ? 'webhook' :
  proveedorTelegram ? 'telegram' :
  proveedorArchivo ? 'file_name' :
  'desconocido';

return [{
  json: {
    ...item.json,
    file_name_original: fileName,
    file_name: fileName,
    mime_type: mimeType,
    ext,
    proveedor: proveedorFinal,
    proveedor_origen: proveedorOrigen
  },
  binary: item.binary
}];
