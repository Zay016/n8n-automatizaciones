// Nodo n8n: Parsear OpenAI
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const items = $input.all();
const all = [];
const proveedor = (() => {
  try { const p = $('Normalizar Telegram').first().json.proveedor; if (p && p !== 'archivo') return p; } catch(e) {}
  try { const p = $('Leer webhook').first().json.proveedor; if (p && p !== 'archivo') return p; } catch(e) {}
  return $('Prep OpenAI').first().json.proveedor || 'DESCONOCIDO';
})();

function normalizarPrecio(valor) {
  if (valor === null || valor === undefined) return 0;
  let s = String(valor).trim();
  s = s.replace(/\$/g, '').trim();
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (/^\d+,\d{1,2}$/.test(s)) {
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : Math.round(n);
}

for (const item of items) {
  let raw = '';
  try {
    raw = item.json.choices?.[0]?.message?.content || '';
  } catch(e) {}
  if (!raw) continue;

  let clean = raw
    .replace(/```json\n?/gi, '')
    .replace(/```\n?/g, '')
    .trim();

  let productos = [];
  try {
    productos = JSON.parse(clean);
    if (!Array.isArray(productos)) productos = [productos];
  } catch(e) {
    const m = clean.match(/\[[\s\S]*\]/);
    if (m) {
      try {
        productos = JSON.parse(m[0]);
        if (!Array.isArray(productos)) productos = [productos];
      } catch(e2) {}
    }
  }

  for (const p of productos) {
    const nombre = String(p.producto || p.nombre || '').trim();
    const precio = normalizarPrecio(p.precio || p.Precio || 0);
    const unidad = String(p.unidad || 'un').trim().toLowerCase();
    if (nombre.length > 2 && precio > 0) {
      all.push({
        producto: nombre,
        precio: precio,
        Precio: precio,
        unidad: unidad,
        proveedor: proveedor,
        Proveedor: proveedor,
        parser: 'openai',
        fallback: false
      });
    }
  }
}

if (!all.length) {
  return [{
    json: {
      error: true,
      mensaje: "Sin productos desde OpenAI",
      proveedor: proveedor
    }
  }];
}

return all.map(p => ({ json: p }));
