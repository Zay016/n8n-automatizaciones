// Nodo n8n: Parsear Gemini
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const items = $input.all();
const all = [];
const proveedorArchivo = (() => {
  try { const p = $('Normalizar Telegram').first().json.proveedor; if (p && p !== 'archivo') return p; } catch(e) {}
  try { const p = $('Leer webhook').first().json.proveedor; if (p && p !== 'archivo') return p; } catch(e) {}
  return $('Prep Gemini').first().json.proveedor || 'DESCONOCIDO';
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
  let c = '';
  try {
    c = item.json.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } catch (e) {}
  if (!c) continue;
  const clean = c
    .replace(/json\n?/gi, '')
    .replace(/\n?/g, '')
    .trim();
  let prods = [];
  try {
    prods = JSON.parse(clean);
    if (!Array.isArray(prods)) prods = [prods];
  } catch (e) {
    const m = clean.match(/\[[\s\S]*\]/);
    if (m) {
      try {
        prods = JSON.parse(m[0]);
        if (!Array.isArray(prods)) prods = [prods];
      } catch (e2) {}
    }
  }
  for (const p of prods) {
    const nombre = String(p.producto || p.nombre || '').trim();
    const precio = normalizarPrecio(p.precio || p.Precio || 0);
    const unidad = String(p.unidad || 'un').trim().toLowerCase();
    if (precio > 0 && nombre.length > 2) {
      all.push({
        producto: nombre,
        precio: precio,
        Precio: precio,
        proveedor: proveedorArchivo,
        Proveedor: proveedorArchivo,
        unidad: unidad,
        parser: 'gemini',
        fallback: false
      });
    }
  }
}

if (!all.length) {
  return [{
    json: {
      error: true,
      mensaje: 'Sin productos desde Gemini',
      fallback_openai: true,
      proveedor: proveedorArchivo
    }
  }];
}
return all.map(p => ({ json: p }));
