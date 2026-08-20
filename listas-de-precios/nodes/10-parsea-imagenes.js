// Nodo n8n: Parsea Imagenes
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const input = $input.first().json || {};

let raw = String(
  input.extractedText ||
  (Array.isArray(input.pages) ? input.pages.map(p => p.markdown || '').join('\n') : '') ||
  input.text ||
  input.raw ||
  ''
)
.replace(/\\n/g, '\n')
.trim();

if (!raw) return [];

function normalizar(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// v2 - Detecta numeros de telefono (AR) para que no entren como productos.
//   Maneja el caso del OCR que parte el numero en pedazos: "11-6165-" + "2633".
function esTelefono(txt) {
  const t = String(txt || '');
  // bloques de digitos separados por guion: 11-6165-2633, 6165-2633, 11-6165-
  if (/\d{2,4}-\d{3,4}(-\d{3,4})?/.test(t)) return true;
  // la linea es SOLO un numero/codigo telefonico (con espacios, parentesis, guiones)
  if (/^\+?\d[\d\s().-]{4,}$/.test(t.trim())) return true;
  // prefijos tipicos de celular AR al inicio
  if (/^\s*(\+?54\s*9?|0?11|15)\s*[\d().\s-]{6,}/.test(t)) return true;
  return false;
}

function esBasura(txt) {
  const t = normalizar(txt);

  if (!t) return true;
  if (/^[\|\-\s]+$/.test(t)) return true;

  if (t.includes('![')) return true;
  if (t.includes('.jpeg') || t.includes('.jpg') || t.includes('.png')) return true;
  if (t.includes('whatsapp')) return true;
  if (t.includes('cel.') || t.includes('cel:')) return true;

  // v2 - descartar telefonos (numero suelto o partido por el OCR)
  if (esTelefono(txt)) return true;

  const basura = [
    'codigo',
    'cod',
    'art',
    'producto',
    'proveedor',
    'descripcion',
    'precio',
    'match',
    'lista',
    'subtotal',
    'total',
    'fecha',
    'vigencia',
    'valido',
    'email',
    'telefono',
    'direccion',
    'condiciones',
    'forma de pago',
    'transferencia',
    'cuit',
    'pagina',
    'page',
    'Local 09',
    '---'
  ];

  return basura.some(b => t === b || t.includes(b));
}

function convertirPrecio(txt) {
  if (!txt) return null;

  let s = String(txt)
    .replace(/\$/g, '')
    .replace(/\s+/g, '')
    .trim();

  if (!/\d/.test(s)) return null;

  // 7,273.61 -> 7273
  if (/^\d{1,3}(,\d{3})+\.\d+$/.test(s)) {
    return Math.trunc(Number(s.replace(/,/g, '')));
  }

  // 9.929,40 -> 9929
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) {
    return Math.trunc(Number(s.replace(/\./g, '').replace(',', '.')));
  }

  // 80.000 -> 80000
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    return Number(s.replace(/\./g, ''));
  }

  // 80,000 -> 80000
  if (/^\d{1,3}(,\d{3})+$/.test(s)) {
    return Number(s.replace(/,/g, ''));
  }

  // 9929,40 -> 9929
  if (/^\d+,\d+$/.test(s)) {
    return Math.trunc(Number(s.replace(',', '.')));
  }

  // 9929.40 -> 9929
  if (/^\d+\.\d+$/.test(s)) {
    return Math.trunc(Number(s));
  }

  const n = Number(s);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function extraerPrecios(txt) {
  const matches = String(txt).match(
    /\$?\s*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\$?\s*\d+(?:[.,]\d+)?/g
  );

  if (!matches) return [];

  return matches
    .map(x => convertirPrecio(x))
    .filter(x => x !== null && x > 0);
}

function detectarUnidad(txt) {
  const t = String(txt || '');

  let m;

  m = t.match(/\b(caja)\s*(\d+)\s*(kg|kgs|kilo|kilos)\b/i);
  if (m) return `caja${m[2]}kg`;

  m = t.match(/\bx\s*(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilo|kilos)\b/i);
  if (m) return `x${m[1].replace(',', '.')}kg`;

  m = t.match(/\bx\s*(\d+)\s*(ml|cc|lts|lt|l)\b/i);
  if (m) return `x${m[1]}${m[2]}`.toLowerCase();

  m = t.match(/\b(bot|botella)\s*(\d+)?\s*(ml|cc|lts|lt|l)?\b/i);
  if (m) return `bot${m[2] || ''}${m[3] || ''}`.toLowerCase();

  m = t.match(/\b(pet)\s*(\d+)?\s*(ml|cc|lts|lt|l)?\b/i);
  if (m) return `pet${m[2] || ''}${m[3] || ''}`.toLowerCase();

  m = t.match(/\b(lat|lata)\s*(\d+)?\s*(ml|cc|lts|lt|l)?\b/i);
  if (m) return `lat${m[2] || ''}${m[3] || ''}`.toLowerCase();

  m = t.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilo|kilos)\b/i);
  if (m) return `${m[1].replace(',', '.')}kg`;

  if (/\bkg|kgs|kilo|kilos\b/i.test(t)) return 'kg';
  if (/\bunid|unidad|uni|un\b/i.test(t)) return 'un';

  return 'un';
}

function limpiarNombre(nombre, unidad) {
  let s = String(nombre || '').trim();

  // sacar código inicial
  s = s.replace(/^\d{2,}\s+/, '');

  // sacar pipes y símbolos
  s = s.replace(/\|/g, ' ');
  s = s.replace(/\$/g, ' ');

  // sacar precio final si quedó pegado
  s = s.replace(/\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?\s*$/g, '');
  s = s.replace(/\+\s*iva/ig, '');

  // sacar unidad del nombre SOLO si está al final
  if (unidad && unidad !== 'un') {
    const u = unidad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\s*${u}\\s*$`, 'i'), '');
  }

  s = s.replace(/\s+/g, ' ').trim();

  return s;
}

function crearProducto(nombre, linea, precio) {
  const unidad = detectarUnidad(linea);
  const producto = limpiarNombre(nombre, unidad);

  if (!producto) return null;
  if (!precio || precio <= 0) return null;
  if (esBasura(producto)) return null;

  return {
    producto,
    precio: Math.trunc(precio),
    unidad
  };
}

const lineas = raw
  .split('\n')
  .map(l => l.trim())
  .filter(Boolean);

const productos = [];

for (let linea of lineas) {
  linea = linea
    .replace(/…/g, '.')
    .replace(/·/g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  if (esBasura(linea)) continue;

  // TABLAS CON |
  if (linea.includes('|')) {
    const cols = linea
      .split('|')
      .map(c => c.trim())
      .filter(Boolean);

    if (cols.length < 2) continue;

    const preciosLinea = extraerPrecios(linea);
    if (!preciosLinea.length) continue;

    const precioFinal = preciosLinea[preciosLinea.length - 1];

    let nombre = '';

    for (const col of cols) {
      if (esBasura(col)) continue;
      if (/^\d+$/.test(col)) continue;
      if (col.includes('$')) continue;

      const preciosCol = extraerPrecios(col);

      // Si la columna es solo precio, la salto
      if (
        preciosCol.length &&
        col.replace(/\$?\s*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\$?\s*\d+(?:[.,]\d+)?/g, '').trim() === ''
      ) {
        continue;
      }

      nombre = col;
      break;
    }

    const item = crearProducto(nombre, linea, precioFinal);
    if (item) productos.push(item);

    continue;
  }

  // TEXTO NORMAL
  const precios = extraerPrecios(linea);
  if (!precios.length) continue;

  const precioFinal = precios[precios.length - 1];

  let nombre = linea.replace(
    /\$?\s*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?\s*$/g,
    ''
  );

  nombre = nombre.replace(
    /\$?\s*\d+(?:[.,]\d+)?\s*$/g,
    ''
  );

  const item = crearProducto(nombre, linea, precioFinal);
  if (item) productos.push(item);
}

// eliminar duplicados
const vistos = new Set();

const salida = productos.filter(p => {
  const key = `${p.producto}|${p.precio}|${p.unidad}`;
  if (vistos.has(key)) return false;
  vistos.add(key);
  return true;
});

return salida.map(p => ({ json: p }));
