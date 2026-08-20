// Nodo n8n: "Quitar IVA y Descuento"
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

// Quita el IVA + descuento del proveedor.
// Solo aplica si el proveedor está en REGLAS; si no, el payload sale igual.
// Funciona tanto si el producto viene anidado en items[] como suelto.
const REGLAS = {
  "dba":       { iva: 0.21, desc: 0.15 },
  "proveedor06": { iva: 0.21 },
  "cabesa":    { iva: 0.21, desc: 0.15 },
  "delico":    { iva: 0.21, desc: 0.10 },
  "diswine":   { iva: 0.21, desc: 0.15 },
  "proveedor13": { iva: 0.21 },
  "proveedor12":      { iva: 0.105 },
  "janelac":   { iva: 0.21 },
};
function normProv(nombre) {
  return String(nombre || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s/g, "");
}
function buscarRegla(proveedor) {
  const p = normProv(proveedor);
  if (!p) return null;
  for (const clave in REGLAS) {
    if (p.includes(clave)) return REGLAS[clave];
  }
  return null;
}
// Aplica IVA + descuento a un precio
function aplicar(precioRaw, regla) {
  let precio = Number(precioRaw) || 0;
  precio = precio / (1 + regla.iva);                  // saca el IVA incluido
  if (regla.desc) precio = precio * (1 - regla.desc); // descuento del proveedor
  return Math.round(precio);
}
// Actualiza precio Y Precio (el sistema lee la versión con mayúscula aguas abajo)
function aplicarItem(it, regla) {
  const nuevo = aplicar(it.precio != null ? it.precio : it.Precio, regla);
  return { ...it, precio: nuevo, Precio: nuevo };
}
// Proveedor global desde los nodos de arriba (puede venir vacío en algunos paths)
const proveedorGlobal = (() => {
  try { const p = $('Resolver Proveedor').first().json.proveedor; if (p && String(p).trim()) return p; } catch (e) {}
  try { const p = $('Leer webhook').first().json.proveedor; if (p && String(p).trim()) return p; } catch (e) {}
  try { const p = $('Normalizar Telegram').first().json.proveedor; if (p && String(p).trim()) return p; } catch (e) {}
  return "";
})();
console.log("DEBUG proveedor recibido:", JSON.stringify(proveedorGlobal));
return $input.all().map(({ json }) => {
  // Proveedor: primero el global; si no, el del propio payload o el de sus items.
  let proveedor = proveedorGlobal;
  if (!proveedor) proveedor = json.proveedor || json.Proveedor || "";
  if (!proveedor && Array.isArray(json.items) && json.items[0]) {
    proveedor = json.items[0].proveedor || json.items[0].Proveedor || "";
  }
  const regla = buscarRegla(proveedor);
  if (!regla) return { json }; // proveedor sin regla -> sale igual
  // Caso A: payload con items[]
  if (Array.isArray(json.items)) {
    const items = json.items.map((it) => aplicarItem(it, regla));
    return { json: { ...json, items } };
  }
  // Caso B: el propio item es el producto (precio suelto)
  if (json.precio != null || json.Precio != null) {
    return { json: aplicarItem(json, regla) };
  }
  return { json };
});
