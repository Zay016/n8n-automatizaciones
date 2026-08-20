// Nodo n8n: Validar_Minimo.js
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

// ============================================================
// Validar cantidad de productos (nodo Code "Run Once for All Items",
// va JUSTO ANTES del HTTP Request que devuelve a la app).
//
// Regla (zona de aviso):
//   - MENOS de 2 productos válidos  -> ERROR, corta el flujo (no va a la app).
//   - entre 2 y 5 (inclusive)        -> PASA, pero marca aviso "pocos productos".
//   - MÁS de 5                       -> OK normal.
//
// Cuenta PRODUCTOS REALES: nombre no vacío + precio numérico > 0.
// Es FLEXIBLE con los nombres de campo: acepta producto/prod_prov/Producto
// para el nombre, y precio/Precio/precio_final para el precio. Además, si los
// productos vienen ANIDADOS en un array (items/productos/data) dentro de un
// solo objeto, los detecta y cuenta igual.
// ============================================================

var MIN_ERROR = 2;   // por debajo de esto -> error
var MIN_OK    = 5;   // de MIN_ERROR a MIN_OK (inclusive) -> pasa con aviso

var entrada = $input.all();

// --- localizar la lista de productos a contar ---
// Caso A: cada item de n8n es un producto (lo normal).
// Caso B: viene UN solo item con un array adentro (items/productos/data).
var lista = [];
if (entrada.length === 1 && entrada[0].json && typeof entrada[0].json === "object") {
  var j0 = entrada[0].json;
  var arr = j0.items || j0.productos || j0.data || j0.lista || null;
  if (Array.isArray(arr) && arr.length > 0) {
    lista = arr;                       // Caso B: productos anidados
  } else {
    lista = entrada.map(function (it) { return it.json; }); // Caso A con 1 item
  }
} else {
  lista = entrada.map(function (it) { return it.json; });   // Caso A
}

// --- extraer nombre y precio sin importar el nombre exacto del campo ---
function getNombre(o) {
  if (!o) return "";
  var v = o.producto != null ? o.producto
        : o.prod_prov != null ? o.prod_prov
        : o.Producto != null ? o.Producto
        : o.nombre != null ? o.nombre
        : "";
  return String(v == null ? "" : v).trim();
}
function getPrecio(o) {
  if (!o) return NaN;
  var v = o.precio != null ? o.precio
        : o.Precio != null ? o.Precio
        : o.precio_final != null ? o.precio_final
        : o.Total != null ? o.Total
        : null;
  return Number(v);
}
function esProductoValido(o) {
  if (getNombre(o) === "") return false;
  var p = getPrecio(o);
  return isFinite(p) && p > 0;
}

var validos = lista.filter(esProductoValido);
var cantidad = validos.length;

var ref = lista[0] || (entrada[0] && entrada[0].json) || {};
var proveedor = ref.proveedor || ref.Proveedor || ref.file_name_original || "desconocido";

// --- MENOS DE 2: error, corta ---
if (cantidad < MIN_ERROR) {
  throw new Error(
    "Validación fallida: se exportaron " + cantidad +
    " producto(s) válido(s) (mínimo " + MIN_ERROR + "). Proveedor/archivo: " + proveedor +
    ". No se envía a la app."
  );
}

// --- ENTRE 2 y 5: pasa, pero avisa ---
if (cantidad <= MIN_OK) {
  console.warn("AVISO: pocos productos (" + cantidad + ") para " + proveedor +
    ". Se envía igual, pero conviene revisar la lista.");
  return entrada.map(function (it) {
    if (it.json && typeof it.json === "object") {
      it.json.aviso_pocos_productos = true;
      it.json.cantidad_productos = cantidad;
    }
    return it;
  });
}

// --- MÁS DE 5: OK normal ---
return entrada;
