// Nodo n8n: Procesar Excel
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

// ============================================
// Procesar Excel v28 - Switch por proveedor
// IA solo como fallback extremo
// (historial v17-v23 sin cambios)
// v24: Proveedor 14 -> 3 bloques lado a lado; unidad pegada al nombre.
// v25: Proveedor 14 -> FIX lectura por CLAVE de columna (__EMPTY/_n).
// v26: Proveedor08 -> deteccion de unidad embebida (X CAJA / X KILO / X BOLSA / x 5L...)
//      cargada al campo unidad y armada como "NOMBRE (unidad)".
// v27: Proveedor08 -> el campo "producto" ahora es IDENTICO a la descripcion del
//      extractor (sin limpiarEspacios, sin recortar " x UNIDAD", sin agregar
//      "(unidad)"). La unidad se sigue detectando pero va SOLO en su campo.
// v28: Proveedor 13 -> FIX de precios en formato AR ("$3.263,16"). Antes se
//      borraban las comas y el punto de miles quedaba como decimal, asi
//      3.263,16 terminaba valiendo 3.26. Ahora punto = miles / coma = decimal.
// ============================================

const items = $input.all();

if (!items || items.length === 0) {
  return [{
    json: {
      text: "ERROR: No datos en Excel.",
      fallback: true,
      proveedor: "Desconocido"
    }
  }];
}

// ======= OBTENER PROVEEDOR =======
let proveedor = "Desconocido";

try {
  proveedor = $('Leer webhook').first().json.proveedor?.trim() || "Desconocido";
} catch (e) {}

try {
  if (!proveedor || proveedor === "Desconocido") {
    proveedor = $('Normalizar Telegram').first().json.proveedor?.trim() || "Desconocido";
  }
} catch (e) {}

function normalizarTexto(txt) {
  return String(txt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarProveedor(nombre) {
  const p = normalizarTexto(nombre).replace(/\s/g, "");

  if (p.includes("proveedor01")) return "Proveedor 01";
  if (p.includes("proveedor02")) return "Proveedor 02";
  if (p.includes("proveedor03")) return "Proveedor 03";
  if (p.includes("proveedor04") || p.includes("proveedor04b")) return "Proveedor 04";
  if (p.includes("proveedor05")) return "Proveedor 05";
  if (p.includes("proveedor06")) return "Proveedor 06";
  if (p.includes("proveedor07")) return "Proveedor 07";
  if (p.includes("proveedor08")) return "Proveedor 08";
  if (p.includes("proveedor09")) return "Proveedor 09";
  if (p.includes("proveedor10")) return "Proveedor 10";
  if (p.includes("proveedor11")) return "Proveedor 11";
  if (p.includes("proveedor12") || p.includes("proveedor12b")) return "Proveedor 12";
  if (p.includes("proveedor13")) return "Proveedor 13";
  if (p.includes("proveedor14") || p.includes("proveedor14b")) return "Proveedor 14";

  return nombre || "Desconocido";
}

proveedor = normalizarProveedor(proveedor);

const headers = Object.keys(items[0].json || {});

// ======= FUNCIONES AUXILIARES =======
function parseNumero(valor) {
  if (valor === null || valor === undefined || valor === "") return 0;
  if (typeof valor === "number") return isNaN(valor) ? 0 : valor;

  const limpio = String(valor)
    .replace(/[^0-9.,\-]/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".");

  const n = parseFloat(limpio);
  return isNaN(n) ? 0 : n;
}

function limpiarEspacios(txt) {
  return String(txt || "").replace(/\s+/g, " ").trim();
}

function crearProducto(nombre, precio, proveedor, unidad = "un") {
  const unidadNorm = limpiarEspacios(unidad).toLowerCase() || "un";
  return {
    producto: limpiarEspacios(nombre),
    precio: Math.round(precio),
    Precio: String(Math.round(precio)),
    proveedor,
    Proveedor: proveedor,
    unidad: unidadNorm,
    Unidad: unidadNorm,
    fallback: false
  };
}

// ======= PARSERS POR PROVEEDOR =======

function parsearProveedor02(items, proveedor) {
  const products = [];

  for (const { json: row } of items) {
    const nombre = String(row["__EMPTY"] || "").trim();

    if (!nombre || nombre.length < 3) continue;
    if (nombre.includes(":::")) continue;
    if (nombre.toLowerCase() === "producto") continue;

    const lista  = parseNumero(row["__EMPTY_1"]); // LISTA + IVA (fallback)
    const desc   = parseNumero(row["__EMPTY_2"]); // 10% DESC + IVA
    const remito = parseNumero(row["__EMPTY_3"]); // REMITO PRECIO FINAL
    const esp    = parseNumero(row["__EMPTY_4"]); // ESPECIALES +

    const candidatos = [desc, remito, esp, lista].filter(p => p > 0);
    if (candidatos.length === 0) continue;

    const precio = Math.min(...candidatos);
    products.push(crearProducto(nombre, precio, proveedor, "un"));
  }

  return products;
}

function parsearNunez(items, proveedor) {
  const products = [];

  function parsePrecioNunez(val) {
    if (val === null || val === undefined || val === "") return 0;
    const s = String(val).trim().toLowerCase();
    if (["consulta", "-", "x", "s/p", "sin precio"].includes(s)) return 0;
    return parseNumero(s);
  }

  function esProductoValido(nombre) {
    const n = normalizarTexto(nombre);
    if (!n || n.length < 3) return false;
    if (n.includes("lista")) return false;
    if (n.includes("marcelo")) return false;
    if (n.includes("nunez")) return false;
    if (n.includes("nuñez")) return false;
    if (n === "kg" || n === "un" || n === "caj") return false;
    if (n.includes("producto")) return false;
    if (n.includes("precio")) return false;
    return true;
  }

  for (const { json: row } of items) {
    const p1 = String(row["__EMPTY_1"] || "").trim();
    const u1 = String(row["__EMPTY_2"] || "kg").trim().toLowerCase() || "kg";
    const pr1 = parsePrecioNunez(row["__EMPTY_4"]);

    if (esProductoValido(p1) && pr1 > 0) {
      products.push(crearProducto(p1, pr1, proveedor, u1));
    }

    const p2 = String(row["__EMPTY_6"] || "").trim();
    const u2 = String(row["__EMPTY_8"] || "kg").trim().toLowerCase() || "kg";
    const pr2 = parsePrecioNunez(row["__EMPTY_9"]);

    if (esProductoValido(p2) && pr2 > 0) {
      products.push(crearProducto(p2, pr2, proveedor, u2));
    }
  }

  return products;
}

function parsearCarnesProveedor04(items, proveedor) {
  const products = [];

  for (const { json: row } of items) {
    const codigo = String(row["__EMPTY_1"] || "").trim();
    const codigoBarra = String(row["__EMPTY_2"] || "").trim();
    const nombre = limpiarEspacios(row["__EMPTY_3"]);
    const unidad = limpiarEspacios(row["__EMPTY_4"] || "kg").toLowerCase();
    const precioTotal = parseNumero(row["__EMPTY_7"]);

    const n = normalizarTexto(nombre);
    if (!nombre || nombre.length < 3) continue;
    if (n.includes("descripcion")) continue;
    if (n.includes("rubro")) continue;
    if (n.includes("subrubro")) continue;
    if (n.includes("total")) continue;
    if (precioTotal <= 0) continue;

    products.push({
      ...crearProducto(nombre, precioTotal, proveedor, unidad || "kg"),
      codigo,
      codigo_barra: codigoBarra
    });
  }

  return products;
}

function parsearProveedor01(items, proveedor) {
  const products = [];

  const skipPatterns = [
    "descripcion", "descripción", "lista nombre", "vigencia",
    "precios especiales", "codigo", "código", "precio nuevo", "producto", "unidad"
  ];

  for (const { json: row } of items) {
    let nombre = String(row["__EMPTY_2"] || "").trim().replace(/\s+/g, " ");
    let unidad = String(row["__EMPTY_3"] || "un").trim().toLowerCase() || "un";
    let precio = parseNumero(row["__EMPTY_4"]);

    if (!nombre || precio <= 0) {
      const vals = Object.values(row).map(v => String(v || "").trim());
      for (let i = 0; i < vals.length; i++) {
        const posibleNombre = vals[i];
        const posibleUnidad = vals[i + 1] || "un";
        const posiblePrecio = parseNumero(vals[i + 2]);

        if (
          posibleNombre &&
          posibleNombre.length >= 3 &&
          posiblePrecio > 0 &&
          !skipPatterns.some(s => normalizarTexto(posibleNombre).includes(s))
        ) {
          nombre = posibleNombre;
          unidad = posibleUnidad;
          precio = posiblePrecio;
          break;
        }
      }
    }

    const nombreLower = normalizarTexto(nombre);
    if (!nombre || nombre.length < 3) continue;
    if (precio <= 0) continue;
    if (skipPatterns.some(s => nombreLower.includes(normalizarTexto(s)))) continue;

    products.push(crearProducto(nombre, precio, proveedor, unidad));
  }

  return products;
}

function parsearProveedor05(items, headers, proveedor) {
  const products = [];

  let prodKey = headers.find(h => String(h).toUpperCase() === "PRODUCTO");
  let precioKey = headers.find(h => String(h).toUpperCase() === "SIN IVA");

  if (!prodKey) prodKey = headers[1];
  if (!precioKey) precioKey = headers[2];
  if (!prodKey || !precioKey) return products;

  const PRECIO_MINIMO = 1;

  function detectarUnidadProveedor05(nombre) {
    const n = String(nombre || "").toUpperCase();
    const m = n.match(
      /(\d+(?:[.,]\d+)?)\s*(KILO|KG|GRS|GR|LTS|LT|LITRO|ML|CC|CAP|TAB|UND|UNI|MTS|MT|G|L|K|U)\b/
    );
    if (m) {
      const u = m[2];
      if (["KG", "K", "KILO"].includes(u)) return "kg";
      if (["G", "GR", "GRS"].includes(u)) return "g";
      if (["L", "LT", "LTS", "LITRO"].includes(u)) return "l";
      if (u === "ML") return "ml";
      if (u === "CC") return "cc";
      if (["U", "UN", "UND", "UNI", "TAB", "CAP"].includes(u)) return "un";
      if (["MTS", "MT"].includes(u)) return "m";
    }
    if (/\bX\s*KG\b/.test(n)) return "kg";
    return "un";
  }

  for (const { json: row } of items) {
    const nombre = String(row[prodKey] || "").trim();
    const precio = parseNumero(row[precioKey]);

    if (!nombre || nombre.length < 3) continue;
    const nu = nombre.toUpperCase();
    if (nu === "PRODUCTO" || nu === "CÓDIGO" || nu === "CODIGO") continue;
    if (Math.round(precio) < PRECIO_MINIMO) continue;

    const unidad = detectarUnidadProveedor05(nombre);
    const nombreConUnidad = `${limpiarEspacios(nombre)} (${unidad})`;
    products.push(crearProducto(nombreConUnidad, precio, proveedor, unidad));
  }

  return products;
}

function parsearProveedor06(items, headers, proveedor) {
  const products = [];
  if (!items || !items.length) return products;

  let colNombre = null, colUnidad = null, colCIVA = null, colSIVA = null, colCodigo = null;

  for (const { json: row } of items) {
    const entries = Object.entries(row || {})
      .map(([k, v]) => [k, String(v == null ? "" : v).toUpperCase().trim()]);
    const tieneProducto = entries.some(([, v]) => v.includes("PRODUCTO"));
    const tieneIVA       = entries.some(([, v]) => v.includes("/IVA"));
    if (tieneProducto && tieneIVA) {
      for (const [k, v] of entries) {
        if (v.includes("PRODUCTO")) colNombre = k;
        else if (v.includes("MEDIDA")) colUnidad = k;
        else if (v.includes("C/IVA")) colCIVA = k;
        else if (v.includes("/IVA")) colSIVA = k;
        else if (v.includes("CODIGO") || v.includes("CÓDIGO")) colCodigo = k;
      }
      break;
    }
  }

  if (!colNombre || !colSIVA) {
    let keys = headers || [];
    for (const it of items) {
      const k = Object.keys(it.json || {});
      if (k.length > keys.length) keys = k;
    }
    colCodigo = colCodigo || keys[0] || null;
    colNombre = colNombre || keys[1] || null;
    colUnidad = colUnidad || keys[2] || null;
    colCIVA   = colCIVA   || keys[3] || null;
    colSIVA   = colSIVA   || keys[4] || null;
  }

  if (!colNombre || !colSIVA) return products;

  function parsePrecioProveedor06(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return isNaN(valor) ? 0 : valor;
    const s = String(valor).replace(/[^0-9.,\-]/g, "").replace(",", ".");
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  const seen = {};
  let enZonaPromo = false;
  for (const { json: row } of items) {
    const joined = Object.values(row || {})
      .map(v => String(v == null ? "" : v).toUpperCase()).join(" ");
    if (joined.includes("CUENTA CORRIENTE") || joined.includes("DINAMICA") ||
        joined.includes("UN CON PROMO") || joined.includes("FIN DE MES")) {
      enZonaPromo = true;
    }
    if (enZonaPromo) continue;

    const nombre = String(row[colNombre] || "").trim().replace(/\s+/g, " ");
    if (!nombre || nombre.length < 3) continue;
    const nUp = nombre.toUpperCase();
    if (nUp === "PRODUCTOS" || nUp === "PRODUCTO") continue;

    const precio = parsePrecioProveedor06(row[colSIVA]);
    if (precio <= 0) continue;

    const unidad = colUnidad
      ? (String(row[colUnidad] || "un").toLowerCase().trim() || "un")
      : "un";

    if (seen[nUp]) continue;
    seen[nUp] = true;

    products.push(crearProducto(nombre, precio, proveedor, unidad));
  }

  return products;
}

function parsearCIA(items, proveedor) {
  const products = [];
  const primeraFila = items[0]?.json || {};
  const prodKey = Object.keys(primeraFila).find(k => !k.startsWith("__EMPTY"));
  if (!prodKey) return products;

  const kiloKey = "__EMPTY";
  const bultoKey = "__EMPTY_1";
  const unidadKey = "__EMPTY_2";
  const obsKey = "__EMPTY_3";

  const skipExactos = new Set([
    "",
    "C", "D", "F", "H", "J", "K", "L", "M", "N", "P", "R", "S", "T", "U", "V", "Z",
    "PRODUCTO / VERDURAS", "PRODUCTO / FRUTAS", "PRODUCTO / VARIOS", "PRODUCTO / AROMATICAS",
    "LOS PRECIOS QUEDAN SUJETOS A MODIFICACIONES",
    "KG", "KILO", "BULTO", "UNIDAD / PAQUETE", "OBSERVACIONES"
  ]);

  function limpiarNombreCIA(nombre) {
    if (nombre === null || nombre === undefined) return "";
    let n = limpiarEspacios(String(nombre));
    n = n.replace(/^[A-Z]\s+/, "").trim();
    if (/^[A-Z]$/.test(n)) return "";
    return n;
  }

  for (const { json: row } of items) {
    const nombre = limpiarNombreCIA(row[prodKey]);
    const nombreUpper = nombre.toUpperCase();

    if (!nombre || nombre.length < 2) continue;
    if (skipExactos.has(nombreUpper)) continue;
    if (nombreUpper.includes("LISTA SEMANAL")) continue;
    if (nombreUpper.includes("LOS PRECIOS")) continue;
    if (nombreUpper.startsWith("PRODUCTO /")) continue;

    const kilo = parseNumero(row[kiloKey]);
    const bulto = parseNumero(row[bultoKey]);
    const unidad = parseNumero(row[unidadKey]);
    const observaciones = limpiarEspacios(row[obsKey] || "");

    if (kilo > 0) {
      products.push({ ...crearProducto(`${nombre} (KG)`, kilo, proveedor, "kg"), producto_base: nombre, observaciones });
    }
    if (bulto > 0) {
      products.push({ ...crearProducto(`${nombre} (BULTO)`, bulto, proveedor, "bulto"), producto_base: nombre, observaciones });
    }
    if (unidad > 0) {
      products.push({ ...crearProducto(`${nombre} (UNIDAD)`, unidad, proveedor, "unidad"), producto_base: nombre, observaciones });
    }
  }

  return products;
}

function parsearPROVEEDOR08(items, headers, proveedor) {
  const products = [];

  // Columnas por encabezado; si falla -> posicion fija (A=cod, B=desc, C=precio).
  let prodKey   = headers.find(h => String(h).toLowerCase().includes("descrip"));
  let precioKey = headers.find(h => String(h).toLowerCase().includes("precio"));
  let keys = headers || [];
  for (const it of items) {
    const k = Object.keys(it.json || {});
    if (k.length > keys.length) keys = k;
  }
  if (!prodKey)   prodKey   = keys[1] || keys[0] || null;
  if (!precioKey) precioKey = keys[2] || keys[1] || null;
  if (!prodKey || !precioKey) return products;

  // Detecta la unidad embebida (para el campo unidad). NO modifica el nombre.
  function detectarUnidadProveedor08(nombre) {
    function norm(t) {
      return (" " + String(t || "").toLowerCase() + " ")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")  // cajón -> cajon
        .replace(/(\d)([a-z])/gi, "$1 $2")
        .replace(/([a-z])(\d)/gi, "$1 $2");
    }
    const mm = String(nombre || "").match(/\s[xX]\s+(.+)$/);
    const cola = norm(mm ? mm[1] : "");
    const full = norm(nombre);

    function buscar(t) {
      if (/\bcajon\b/.test(t))            return "cajon";
      if (/\bcaja\b/.test(t))             return "caja";
      if (/\bbolsa\b/.test(t))            return "bolsa";
      if (/\bpaq(uete)?\b/.test(t))       return "paq";
      if (/\b(bandeja|band|bja)\b/.test(t)) return "band";
      if (/\bmaple\b/.test(t))            return "maple";
      if (/\bblister\b/.test(t))          return "blister";
      if (/\bfrasco\b/.test(t))           return "frasco";
      if (/\bbotella\b/.test(t))          return "botella";
      if (/\bplanta\b/.test(t))           return "planta";
      if (/\briestra\b/.test(t))          return "riestra";
      if (/\b(unidad|und|uni|un)\b/.test(t)) return "un";
      if (/\b(litros?|lts?|l)\b/.test(t)) return "l";
      if (/\b(ml|cm3?|cc)\b/.test(t))     return "ml";
      if (/\b(docena|doc)\b/.test(t))     return "doc";
      if (/\b(kilos?|kg|k)\b/.test(t))    return "kg";
      return null;
    }
    return buscar(cola) || buscar(full) || "un";
  }

  for (const { json: row } of items) {
    // Nombre CRUDO, tal cual lo entrega el extractor (sin limpiarEspacios).
    const nombreRaw = String(row[prodKey] == null ? "" : row[prodKey]);
    const precio = parseNumero(row[precioKey]);

    // Filtros: version normalizada SOLO para descartar headers; no toca nombreRaw.
    const nf = normalizarTexto(nombreRaw);
    if (!nombreRaw || nombreRaw.trim().length < 3) continue;
    if (nf === "descripcion") continue;
    if (nf === "producto" || nf === "precio") continue;
    if (nf.startsWith("cod") && nf.includes("articulo")) continue;
    if (precio <= 0) continue;

    const unidad = detectarUnidadProveedor08(nombreRaw);

    // producto = IDENTICO al origen. La unidad va solo en su propio campo.
    products.push({
      ...crearProducto(nombreRaw, precio, proveedor, unidad),
      producto: nombreRaw
    });
  }

  return products;
}

function parsearProveedor09(items, proveedor) {
  const products = [];

  for (const { json: row } of items) {
    const valores = Object.values(row).map(v => String(v || "").trim());
    if (valores.length < 3) continue;

    const nombre = limpiarEspacios(valores[1]);
    const precio = parseNumero(valores[2]);

    if (normalizarTexto(nombre) === "descripcion") continue;
    if (!nombre || nombre.length < 3) continue;
    if (precio <= 0) continue;

    products.push(crearProducto(nombre, precio, proveedor, "un"));
  }

  return products;
}

function parsearProveedor10(items, proveedor) {
  const products = [];

  function parsePrecioProveedor10(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return isNaN(valor) ? 0 : valor;
    const s = String(valor).replace(/[^0-9.,\-]/g, "").replace(",", ".");
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  for (const { json: row } of items) {
    const valores = Object.values(row);
    if (valores.length < 4) continue;

    const codigo = String(valores[0] || "").trim();
    const nombre = limpiarEspacios(valores[1]);
    const unidad = limpiarEspacios(valores[2]);
    const precio = parsePrecioProveedor10(valores[3]);

    if (!valores[1] && !valores[2] && !valores[3]) continue;
    if (!/^\d+$/.test(codigo.replace(/^0+/, "") || "0")) continue;
    if (!nombre || nombre.length < 3) continue;
    if (precio <= 0) continue;

    products.push(crearProducto(nombre, precio, proveedor, unidad || "un"));
  }

  return products;
}

function parsearProveedor11(items, proveedor) {
  const products = [];

  const SKIP = new Set([
    "ARTICULO+COD", "TRENES + NG", "Kilo", "Cajón", "CANTIDAD", "PRECIO*",
    "PRODUCTO", "Cantidad", "CONGELADOS", "CARBON", "* LOS PRECIOS ESTAN SUJET"
  ]);

  const itemsProveedor11 = items.slice(2);

  for (const { json: row } of itemsProveedor11) {
    const vals = Object.values(row);

    const nombreA = String(vals[0] || "").trim();
    const precioD = parseNumero(vals[3]);
    if (nombreA && !SKIP.has(nombreA) && nombreA.length >= 2 && precioD > 0) {
      products.push(crearProducto(nombreA, precioD, proveedor, "kg"));
    }

    const nombreF = String(vals[5] || "").trim();
    const precioI = parseNumero(vals[8]);
    if (nombreF && !SKIP.has(nombreF) && nombreF.length >= 2 && precioI > 0) {
      products.push(crearProducto(nombreF, precioI, proveedor, "kg"));
    }
  }

  return products;
}

// ======= PROVEEDOR 14 =======
// 3 BLOQUES lado a lado. Lectura por CLAVE de columna (__EMPTY/_n) porque n8n
// descarta celdas vacias y Object.values se desalinea.
//   Bloque 1: A=__EMPTY(0)   B=__EMPTY_1   C=__EMPTY_2
//   Bloque 2: G=__EMPTY_6    H=__EMPTY_7   I=__EMPTY_8
//   Bloque 3: M=__EMPTY_12   N=__EMPTY_13  O=__EMPTY_14
function parsearProveedor14(items, proveedor) {
  const products = [];

  const SKIP = [
    "producto", "pago regular", "un/kg", "$ un/kg", "bulto", "$ bulto",
    "Proveedor 14", "lista", "precio"
  ];

  function esProductoValido(nombre) {
    const n = normalizarTexto(nombre);
    if (!n || n.length < 2) return false;
    if (/^\d+([.,]\d+)?$/.test(n)) return false;
    if (SKIP.some(s => n === s || n.startsWith(s))) return false;
    return true;
  }

  function unidadDisplay(uRaw) {
    const u = limpiarEspacios(uRaw);
    if (!u || u === "0") return "";
    return u;
  }

  function rank(k) {
    if (k === "__EMPTY") return 0;
    const m = /^__EMPTY_(\d+)$/.exec(k);
    return m ? parseInt(m[1], 10) : null;
  }
  function keyForRank(r) { return r === 0 ? "__EMPTY" : "__EMPTY_" + r; }

  let prodRanks = null;
  for (const { json: row } of items) {
    const rs = [];
    for (const k of Object.keys(row)) {
      if (normalizarTexto(row[k]) === "producto") {
        const r = rank(k);
        if (r !== null) rs.push(r);
      }
    }
    if (rs.length >= 2) { prodRanks = rs.sort((a, b) => a - b); break; }
  }
  if (!prodRanks || !prodRanks.length) prodRanks = [0, 6, 12];

  const BLOQUES = prodRanks.map(r => [r, r + 1, r + 2]);

  for (const { json: row } of items) {
    for (const [rNom, rPre, rUni] of BLOQUES) {
      const nombre = limpiarEspacios(row[keyForRank(rNom)]);
      const precio = parseNumero(row[keyForRank(rPre)]);

      if (!esProductoValido(nombre)) continue;
      if (precio <= 0) continue;

      const uDisp = unidadDisplay(row[keyForRank(rUni)]);
      const nombreFinal = uDisp ? `${nombre} ${uDisp}` : nombre;
      const unidadField = (uDisp || "un").toLowerCase();

      products.push(crearProducto(nombreFinal, precio, proveedor, unidadField));
    }
  }

  return products;
}

function parsearProveedor12(items, proveedor) {
  const products = [];

  const SKIP = new Set(["producto", "fecha vigente", "proveedor", ""]);

  function detectarUnidad(nombre) {
    const n = normalizarTexto(nombre);
    if (n === "pollo") return "un";
    return "kg";
  }

  for (const { json: row } of items) {
    const vals = Object.values(row).map(v => String(v || "").trim());

    let nombre = String(row["Proveedor"] || row["Producto"] || vals[0] || "").trim();
    let precioRaw = row["Proveedor 12"] || row["Precio"] || vals[1] || "";

    nombre = limpiarEspacios(nombre);
    const precio = parseNumero(precioRaw);
    const n = normalizarTexto(nombre);

    if (!nombre || nombre.length < 3) continue;
    if (SKIP.has(n)) continue;
    if (precio <= 0) continue;

    products.push(crearProducto(nombre, precio, proveedor, detectarUnidad(nombre)));
  }

  return products;
}

// ======= PARSER FORMATO ESTÁNDAR =======
function parsearFormatoEstandar(items, proveedor) {
  const products = [];

  for (const { json: row } of items) {
    const vals = Object.values(row);
    if (vals.length < 3) continue;

    const nombre = String(vals[0] || "").trim();
    const unidad = String(vals[1] || "un").trim().toLowerCase();
    const precio = parseNumero(vals[2]);

    if (!nombre || nombre.length < 3) continue;

    const lower = normalizarTexto(nombre);
    if (lower === "producto") continue;
    if (lower.startsWith("proveedor:")) continue;
    if (lower.startsWith("fecha:")) continue;
    if (lower === "descripcion" || lower === "descripción") continue;
    if (precio <= 0) continue;

    products.push(crearProducto(nombre, precio, proveedor, unidad || "un"));
  }

  return products;
}

// ======= FALLBACK IA =======
function fallbackGemini(items, headers, proveedor) {
  const encabezado = `LISTA DE PRECIOS EXCEL - ${proveedor}\n\nCOLUMNAS: ${headers.join(" | ")}\n---\n`;
  const CHUNK_SIZE = 6000;
  const chunks = [];
  let currentChunk = encabezado;

  for (const { json: row } of items) {
    const vals = Object.values(row).filter(v => v !== null && v !== undefined && v !== "");
    if (!vals.length) continue;

    const linea = vals.join(" | ") + "\n";

    if (
      currentChunk.length + linea.length > CHUNK_SIZE &&
      currentChunk.length > encabezado.length + 50
    ) {
      chunks.push(currentChunk);
      currentChunk = "LISTA (continuación)\n---\n";
    }

    currentChunk += linea;
  }

  if (currentChunk.trim().length > 10) chunks.push(currentChunk);

  return chunks.map((chunk, c) => ({
    text: chunk,
    proveedor,
    Proveedor: proveedor,
    fallback: true,
    motivo: "Parser normal no logró extraer productos suficientes",
    chunk: c + 1,
    totalChunks: chunks.length
  }));
}

// ======= PROVEEDOR 13 =======
function parsearProveedor13(items, proveedor) {
  const products = [];

  // v28: FIX formato AR. Antes se borraban las comas y el punto quedaba como
  // decimal, asi "$3.263,16" terminaba valiendo 3.26. Ahora se interpreta
  // punto = miles / coma = decimal, y tambien el formato ingles "3263.16".
  function parsePrecioProveedor13(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return isNaN(valor) ? 0 : valor;

    let s = String(valor).replace(/[^0-9.,\-]/g, "");
    if (!s) return 0;

    const tienePunto = s.indexOf(".") !== -1;
    const tieneComa  = s.indexOf(",") !== -1;

    if (tienePunto && tieneComa) {
      // manda el ultimo separador: ese es el decimal
      s = s.lastIndexOf(",") > s.lastIndexOf(".")
        ? s.replace(/\./g, "").replace(/,/g, ".")   // 3.263,16 -> 3263.16
        : s.replace(/,/g, "");                     // 3,263.16 -> 3263.16
    } else if (tieneComa) {
      s = (/,\d{3}(?:\D|$)/.test(s) && !/,\d{1,2}$/.test(s))
        ? s.replace(/,/g, "")                      // 3,263 -> 3263 (miles)
        : s.replace(/,/g, ".");                    // 3,26  -> 3.26 (decimal)
    } else if (tienePunto) {
      s = s.replace(/\.(?=\d{3}(?:\D|$))/g, "");   // 3.263 -> 3263 (miles)
    }

    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  function normalizarUnidadCC(uRaw) {
    const u = String(uRaw || "").toLowerCase();
    if (u === "kg") return "kg";
    if (["g", "gr", "grs"].includes(u)) return "g";
    if (["l", "lt", "lts", "litro"].includes(u)) return "l";
    if (u === "ml") return "ml";
    if (u === "cc") return "cc";
    if (["u", "un", "und", "uni", "unidad"].includes(u)) return "un";
    if (["paq", "paquete"].includes(u)) return "paq";
    return null;
  }

  function detectarUnidadProveedor13(nombre) {
    const n = String(nombre || "");
    const re = /x\s*(\d+(?:[.,]\d+)?)\s*(kg|grs|gr|g|lts|lt|litro|l|ml|cc|und|uni|unidad|un|u|paq|paquete)\b\.?/gi;
    let m, last = null;
    while ((m = re.exec(n)) !== null) last = m;
    if (last) {
      const norm = normalizarUnidadCC(last[2]);
      if (norm) return norm;
    }
    const m2 = n.match(/x\s*(kg|paq|paquete|unidad|un|u)\b/i);
    if (m2) return normalizarUnidadCC(m2[1]) || "un";
    return "un";
  }

  for (const { json: row } of items) {
    const vals = Object.values(row);

    const nombre = String(vals[0] || "").trim();
    const precio = parsePrecioProveedor13(vals[1]);

    if (!nombre || nombre.length < 3) continue;

    const lower = normalizarTexto(nombre);
    if (lower === "producto") continue;
    if (lower.startsWith("proveedor:")) continue;
    if (lower.startsWith("fecha:")) continue;
    if (lower === "precio") continue;
    if (precio <= 0) continue;

    const unidad = detectarUnidadProveedor13(nombre);
    const nombreConUnidad = `${limpiarEspacios(nombre)} (${unidad})`;
    products.push(crearProducto(nombreConUnidad, precio, proveedor, unidad));
  }

  return products;
}

// ======= ESTIMADOR DE FILAS CON PRECIO (insumo del gate) =======
function estimarFilasConPrecio(items) {
  const UMBRAL_PRECIO = 50;
  const SKIP_HEADER = [
    "producto", "descripcion", "precio", "codigo", "lista", "vigencia",
    "proveedor", "fecha", "unidad", "total", "observaciones", "cantidad",
    "articulo", "detalle", "rubro", "subrubro"
  ];
  let n = 0;
  for (const { json: row } of items) {
    const vals = Object.values(row || {});
    let tieneNombre = false, tienePrecio = false;
    for (const v of vals) {
      const s = String(v == null ? "" : v).trim();
      if (!s) continue;
      const esNum = /^[\$\s]*-?[\d.,]+\s*$/.test(s);
      if (!esNum && s.length >= 3) {
        const sl = normalizarTexto(s);
        if (!SKIP_HEADER.some(k => sl === k || sl.startsWith(k + " "))) tieneNombre = true;
      }
      if (parseNumero(v) >= UMBRAL_PRECIO) tienePrecio = true;
    }
    if (tieneNombre && tienePrecio) n++;
  }
  return n;
}

// ======= GATE DE CALIDAD =======
const UMBRAL_GATE = 0.6;
function evaluarGate(capturados, esperados) {
  const ratio = esperados > 0 ? capturados / esperados : 1;
  const ok = capturados > 0 && (esperados < 5 || ratio >= UMBRAL_GATE);
  return { ok, ratio, capturados, esperados };
}

// ======= MAPA DE PARSERS =======
const PARSERS = {
  "Proveedor 02":         (it, h, pr) => parsearProveedor02(it, pr),
  "Proveedor 03":    (it, h, pr) => parsearNunez(it, pr),
  "Proveedor 04":   (it, h, pr) => parsearCarnesProveedor04(it, pr),
  "Proveedor 01":      (it, h, pr) => parsearProveedor01(it, pr),
  "Proveedor 05":          (it, h, pr) => parsearProveedor05(it, h, pr),
  "Proveedor 06":        (it, h, pr) => parsearProveedor06(it, h, pr),
  "Proveedor 07":              (it, h, pr) => parsearCIA(it, pr),
  "Proveedor 08":              (it, h, pr) => parsearPROVEEDOR08(it, h, pr),
  "Proveedor 09":        (it, h, pr) => parsearProveedor09(it, pr),
  "Proveedor 10":       (it, h, pr) => parsearProveedor10(it, pr),
  "Proveedor 11":           (it, h, pr) => parsearProveedor11(it, pr),
  "Proveedor 14": (it, h, pr) => parsearProveedor14(it, pr),
  "Proveedor12":             (it, h, pr) => parsearProveedor12(it, pr),
  "Proveedor 12": (it, h, pr) => parsearProveedor12(it, pr),
  "Proveedor 13":       (it, h, pr) => parsearProveedor13(it, pr)
};

const FORZAR_IA = [];

// ======= EJECUCION DE LA CASCADA =======
const EXCEL_VER = "v28";
const esperados = estimarFilasConPrecio(items);

function adornar(products, parserUsado, gate) {
  return products.map(p => ({
    json: {
      ...p,
      parser_excel: parserUsado,
      excel_ver: EXCEL_VER,
      gate_esperados: gate.esperados,
      gate_capturados: gate.capturados,
      gate_ratio: Number(gate.ratio.toFixed(2))
    }
  }));
}

function aGemini(motivo, capEsp, capStd) {
  return fallbackGemini(items, headers, proveedor).map(p => ({
    json: {
      ...p,
      excel_ver: EXCEL_VER,
      gate_esperados: esperados,
      gate_capturados_especifico: capEsp,
      gate_capturados_estandar: capStd,
      motivo
    }
  }));
}

if (FORZAR_IA.includes(proveedor)) {
  return aGemini("Proveedor en FORZAR_IA -> directo a Gemini", 0, 0);
}

const parserEspecifico = PARSERS[proveedor] || null;
const prodsEsp = parserEspecifico ? parserEspecifico(items, headers, proveedor) : [];
const gateEsp = evaluarGate(prodsEsp.length, esperados);

if (parserEspecifico && gateEsp.ok) {
  return adornar(prodsEsp, "especifico", gateEsp);
}

const prodsStd = parsearFormatoEstandar(items, proveedor);
const gateStd = evaluarGate(prodsStd.length, esperados);

if (!parserEspecifico) {
  if (gateStd.ok && prodsStd.length >= 5) {
    return adornar(prodsStd, "estandar", gateStd);
  }
  return aGemini("Sin parser especifico y estandar insuficiente -> Gemini", prodsEsp.length, prodsStd.length);
}

if (gateStd.ok && prodsStd.length > prodsEsp.length) {
  return adornar(prodsStd, "estandar_rescate", gateStd);
}

return aGemini(
  "Parser especifico incompleto (" + gateEsp.capturados + "/" + esperados + ") -> cascada a Gemini",
  prodsEsp.length,
  prodsStd.length
);
