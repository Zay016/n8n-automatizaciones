// Nodo n8n: Code in JavaScript
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

// ============================================================
// Arma el objeto final con items[].
// El nombre del producto se respeta TAL CUAL viene de Procesar Excel
// (ya viene literal). La unidad ya fue detectada upstream en i.json.unidad,
// así que NO se vuelve a recortar nada del nombre.
// ============================================================
const meta = (() => {
  try { return $('Leer webhook').first().json; } catch (e) {}
  try { return $('Normalizar Telegram').first().json; } catch (e) {}
  return {};
})();

const items = $input.all().map(i => ({
  cod_prov: null,
  prod_prov: i.json.producto,        // nombre literal, sin tocar
  uni_medida: i.json.unidad || null, // unidad ya detectada upstream
  precio: i.json.precio
}));

return [{
  json: {
    lista_id: parseInt(meta.archivo_subido_id),
    archivo_subido_id: parseInt(meta.archivo_subido_id),
    proveedor_id: parseInt(meta.proveedor_id),
    items: items
  }
}];
