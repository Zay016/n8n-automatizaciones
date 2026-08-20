// Nodo n8n: Procesar PDF
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

// ============================================
  // Procesar PDF v22 - ESPECIFICO -> GEMINI (A) -> OPENAI (B)
  // Proveedor viene desde Resolver Proveedor / Unir Meta PDF
  // Parser específico si existe y funciona
  // Si no alcanza -> Gemini (plan A)
  // OpenAI queda como plan B en el flujo
  // generic_preview solo como apoyo para Gemini
  //
  // CAMBIO v19 (respecto a v18):
  //   - SAS: sasParsePrecio autodetecta formato AR (12.000,00) y US (12,000.00).
  //          + maneja layout de 1 o 2 columnas por renglón (sin cambios extra).
  //   - SAS: skip de footer ampliado (GISTICA|EMANDA).
  //
  // CAMBIO v20 (respecto a v19):
  //   - DISWINE: el nombre se corta en la unidad SEGUIDA de la estructura de
  //     columnas (UNIDAD  Pres  Cant  PRECIO), no en la primera palabra-unidad.
  //     Así BOT/EST/EXT dentro del nombre (ej. "GIN APOSTOLES BOT SERIGRAFIADA",
  //     "BALLANTINES FIN 12 X 700 EST AZUL", "FEDERICO DE ALVEAR EXT BRUT...")
  //     ya NO cortan el nombre. Pres/Cant aceptan decimales (ej. "1,75") para no
  //     perder VODKA CRYSTAL HEAD 1,75. Trae nombre COMPLETO + precio; descarta
  //     los productos sin precio (0,00). 756 productos validados contra el PDF.
  //   - Marcador de versión en la salida: p.code_ver = "v20" y p.sas_ver = "v6".
  //
  // CAMBIO v22 (respecto a v21):
  //   - SAS reescrito a v7. El PDF nuevo (NAVE 7/6, lista de frutas y verduras)
  //     viene en 2 columnas (izq/der) por renglón y pega la unidad al kg/nombre
  //     (kgCAJON, PUERROPAQ, HUEVOMAPLE). La regex anterior usaba \b y por eso
  //     se perdía casi todo (solo 2 productos). v7:
  //       * detecta la unidad aunque venga pegada (sin \b), validando que NO
  //         venga pegada a un dígito (24PAQ / 48PAQ son parte del nombre, no CANT);
  //       * reconstruye la variedad que quedó sin su CANT en la línea siguiente
  //         (ej. "AJO MEDIANO 6 kg" + "RISTRA $25.000,00 ...");
  //       * un producto por CADA unidad del renglón; precio = primer $ después de
  //         la unidad hasta la siguiente unidad; descarta los que no tienen precio;
  //       * autodetecta formato de precio AR (12.000,00) y US (12,000.00).
  //     70 productos validados contra el PDF (44 columna izq + 26 columna der).
  //   - Marcador de versión en la salida: p.code_ver = "v22" y p.sas_ver = "v7".
  //
  // CAMBIO v24 (respecto a v23):
  //   - MUGE: se ELIMINA la tabla fija de nombres y precios (mugeLista).
  //
  // CAMBIO v25 (respecto a v24):
  //   - MUGE: NO se parsea por texto. El layout de 2 columnas no es recuperable
  //     desde el texto plano (Local 02 nombre/precio). Se fuerza el fallback a IA
  //     (products vacio -> fallback:true) y en "Prep Gemini" se adjunta el PDF
  //     como archivo para que Gemini lo lea por columnas. NO se declara nada.
  //   - Marcador de versión en la salida: p.code_ver = "v25" y p.sas_ver = "v7".
  //
  // CAMBIO v26 (respecto a v25):
  //   - MUGE: vuelve a TABLA FIJA (nombre + precio declarados a mano), con los
  //     precios de la lista del 16/06/2026. MANTENIMIENTO MANUAL: hay que
  //     actualizar esos montos cada vez que Muge cambie la lista. Validado 56/56.
  //   - Marcador de versión en la salida: p.code_ver = "v26" y p.sas_ver = "v7".
  //
  // CAMBIO v27 (respecto a v26):
  //   - AVICOLA: ahora toma el PRIMER $ de cada renglon (columna PRECIOS, la del
  //     "+ IVA") en vez del ultimo (columna FINAL). Si un renglon tiene un solo
  //     precio, no cambia nada. De paso arregla los HUEVOS (toma 2093.66 y ya no
  //     se come la barra del 76.000/38.000). NOTA: la columna PRECIOS trae
  //     centavos (3619.91) y parsePrice los redondea (3620); si necesitás el
  //     valor con decimales hay que tocar parsePrice para Avicola.
  //   - Marcador de versión en la salida: p.code_ver = "v27" y p.sas_ver = "v7".
  //
  // CAMBIO v28 (respecto a v27):
  //   - AVICOLA: excepcion por producto. "POLLOS 8,9,10,11" toma la columna FINAL
  //     (ultimo $); el resto sigue tomando PRECIOS (primer $). La excepcion se
  //     controla con avicFinalRe; NO se declara precio, solo cambia de columna.
  //   - Marcador de versión en la salida: p.code_ver = "v28" y p.sas_ver = "v7".
  //
  // CAMBIO v30 (respecto a v29):
  //   - MUGE: actualizacion de precios segun lista MUGE_V29006.pdf.
  //     Cambios: ASADO KING 8.250->8.025, ENTRAÑA 51.305->48.860,
  //     PALETA 12.520->12.950. Validado 56/56.
  //   - Marcador de versión en la salida: p.code_ver = "v30" y p.sas_ver = "v7".
  // ============================================
  
  var input = $input.first().json || {};
  var inputText = input.text || input.data || "";
  var proveedorDetectado = input.proveedor || "Desconocido";
  var tipoArchivo = input.tipo_archivo || "";
  var fileNameOriginal = input.file_name_original || input.file_name || "";
  
  inputText = String(inputText || "")
    .replace(/🔴/g, " ")
    .replace(/•/g, " ")
    .replace(/●/g, " ")
    .replace(/▪/g, " ")
    .replace(/►/g, " ")
    .replace(/\t/g, " ")
    .replace(/\r/g, "")
    .replace(/[ ]{2,}/g, " ")
    .trim();
  
  var rawLines = inputText.split("\n");
  var products = [];
  // v23: si "proveedor" llega vacio/Desconocido, usar tambien el nombre del archivo
  // para detectar al proveedor (ej. proveedor="" pero file_name_original="SAS.pdf").
  var pLow = (proveedorDetectado + " " + fileNameOriginal).toLowerCase();
  var txt = inputText;
  
  // === FUNCIONES UTILITARIAS ===
  
  function parsePrice(raw) {
    if (!raw) return null;
    raw = String(raw).trim().replace(/^\$\s*/, '').replace(/\$\s*$/, '').trim();
    if (raw.indexOf('/') !== -1) raw = raw.split('/')[0];
  
    if (/^\d{1,3}(,\d{3})+\.\d+$/.test(raw)) return Math.round(parseFloat(raw.replace(/,/g, '')));
    if (/^\d{1,3}(\.\d{3})+$/.test(raw)) return Math.round(parseFloat(raw.replace(/\./g, '')));
    if (/^\d+\.\d{1,2}$/.test(raw)) return Math.round(parseFloat(raw));
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw)) return Math.round(parseFloat(raw.replace(/\./g, '').replace(',', '.')));
    if (/,\d{1,2}$/.test(raw)) return Math.round(parseFloat(raw.replace(/\./g, '').replace(',', '.')));
    if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  
    var cleaned = raw.replace(/\./g, '').replace(',', '.');
    var val = parseFloat(cleaned);
    return isNaN(val) ? null : Math.round(val);
  }
  
  function detectUnit(line, afterPrice, nombre) {
    var u = "un";
  
    if (afterPrice) {
      if (/X\s*KG|X\s*KILO|POR\s*KILO|PRECIO\s*X\s*KILO/i.test(afterPrice)) u = "kg";
      else if (/DOC/i.test(afterPrice)) u = "doc";
    }
  
    if (/\d+\s*Kg\.?/i.test(nombre)) u = "kg";
    if (/Caja\s+\d+\s*Kg/i.test(nombre)) u = "caja";
    if (/\d+[/,]\d+\s*[Dd]oc/i.test(nombre)) u = "doc";
  
    return u;
  }
  
  function cleanName(n) {
    n = String(n || "");
    n = n.replace(/\s+\d+[/,]?\d*\s*Kg\.?\s*$/i, '');
    n = n.replace(/\s+Caja\s+\d+\s*Kg\.?\s*$/i, '');
    n = n.replace(/\s+\d+[/,]\d+\s*[Dd]oc\.?\s*$/i, '');
    n = n.replace(/\.\s*$/, '').trim();
    return n;
  }
  
  // Parser genérico SOLO como apoyo para Gemini
  function genericParseByPrice(lines, proveedor) {
    var out = [];
    var seen = {};
  
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i] || "").trim();
      if (!line || line.length < 4) continue;
      if (skipRe.test(line)) continue;
      if (/^(codigo|código|producto|descripcion|descripción|precio|unidad|cantidad|rubro|vigencia|oferta)\b/i.test(line)) continue;
  
      var priceMatches = [];
      var endRe = /\$?\s*([\d]{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|[\d]+)\s*$/g;
      var m;
      while ((m = endRe.exec(line)) !== null) {
        priceMatches.push({ match: m[0], val: m[1], idx: m.index });
      }
  
      if (priceMatches.length === 0) {
        var anyRe = /\$?\s*([\d]{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|[\d]+)/g;
        while ((m = anyRe.exec(line)) !== null) {
          priceMatches.push({ match: m[0], val: m[1], idx: m.index });
        }
      }
  
      if (priceMatches.length === 0) continue;
  
      var last = priceMatches[priceMatches.length - 1];
      var rawPrecio = last.val;
      var precio = parsePrice(rawPrecio);
      if (!precio || precio <= 0) continue;
  
      var nombre = line.slice(0, last.idx).trim();
  
      nombre = nombre
        .replace(/^\d{3,}\s+/, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/^[\W_]+/, '')
        .trim();
  
      if (!nombre || nombre.length < 3) continue;
  
      var afterPrice = line.substring(last.idx + last.match.length).trim();
      var unidad = detectUnit(line, afterPrice, nombre);
      nombre = cleanName(nombre);
  
      var key = (nombre + "|" + precio).toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
  
      out.push({
        producto: nombre,
        precio: precio,
        unidad: unidad || "un",
        proveedor: proveedor
      });
    }
  
    return out;
  }
  
  // === RECONSTRUIR LÍNEAS PARTIDAS ===
  var presPriceLineRe = /^((?:Caja\s+)?\d+(?:[\/,]\d+)?\s*(?:Kg|doc|un|lt)s?\.?)\s+\$/i;
  var presOnlyLineRe = /^((?:Caja\s+)?\d+(?:[\/,]\d+)?\s*(?:Kg|doc|un|lt)s?\.?)$/i;
  
  var lines = [];
  var i = 0;
  while (i < rawLines.length) {
    var line = rawLines[i].trim();
    if (!line) { i++; continue; }
  
    if (i + 2 < rawLines.length && line.indexOf('$') === -1) {
      var next1 = rawLines[i + 1].trim();
      var next2 = rawLines[i + 2].trim();
      if (presPriceLineRe.test(next1) && /^\$/.test(next2)) {
        lines.push(line + " | " + next1 + " " + next2);
        i += 3;
        continue;
      }
      if (presOnlyLineRe.test(next1) && /^\$/.test(next2)) {
        lines.push(line + " | " + next1 + " " + next2);
        i += 3;
        continue;
      }
    }
  
    if (line.endsWith('$') && i + 1 < rawLines.length) {
      var next = rawLines[i + 1].trim();
      if (/^[\d.,]+$/.test(next.replace(/\s/g, ''))) {
        lines.push(line + " " + next);
        i += 2;
        continue;
      }
    }
  
    if (i + 1 < rawLines.length) {
      var nextA = rawLines[i + 1].trim();
      if (nextA === '$' && i + 2 < rawLines.length) {
        var nextB = rawLines[i + 2].trim();
        if (/^[\d.,]+$/.test(nextB.replace(/\s/g, ''))) {
          lines.push(line + " $ " + nextB);
          i += 3;
          continue;
        }
      }
    }
  
    if (i + 1 < rawLines.length && line.indexOf('$') === -1 && line.length >= 3) {
      var nextLine = rawLines[i + 1].trim();
      if (/^\$\s*[\d.,]+/.test(nextLine)) {
        lines.push(line + " " + nextLine);
        i += 2;
        continue;
      }
    }
  
    lines.push(line);
    i++;
  }
  
  // === PATRONES A IGNORAR ===
  // FIX: agregado IMPORTANTE[:\s] para filtrar la nota al pie de Fura
  var skipRe = /^(CALLE\s|DEPARTAMENTO\s+DE|REPARTO\s|WHATSAPP|CONDICION\s+DE|PRECIOS\s+SUJETOS|IMPORTANTE[:\s]|info@|www\.|https?:|tel:|fax:|LISTA\s+DE\s+PRECIOS\s*$|ESTA\s+LISTA|FECHA\s+DE\s+VIGENCIA|\d+\/\d+\/\d+\s*$|HOJA\s+\d|MONTO\s+IVA|SUBTOTAL:|DESCUENTO:|^TOTAL:)/i;
  var catRe = /^(MARISCOS\s+CONGELADOS|PESCADOS\s+CONGELADOS|PRODUCTOS\s+REBOZADOS|FILETS?\s+VARIOS|ADEREZOS\s+Y\s+SALSAS)\s*$/i;
  
  // === IDENTIFICAR PROVEEDOR Y EJECUTAR PARSER DIRECTO ===
  var proveedorMapeado = false;
  
  // ======= ALYSER =======
  if (pLow.indexOf("alyser") !== -1) {
    proveedorMapeado = true;
    var re = /^[^\d]*(\d{6,})\s+(.+?)\s+(BID|CAJ|BOT|BOL|LAT|UNI|PAQ|KG|BAL|GAR|FRA|SAC|PIL|POT|POM|MOL|UN|PAC)\s+\$\s*([\d.,]+)/;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 10 || skipRe.test(line)) continue;
      var m0 = line.match(re);
      if (m0) {
        var p0 = parsePrice(m0[4]);
        if (p0 && p0 > 0) products.push({ producto: m0[2].trim(), precio: p0, unidad: m0[3].toLowerCase(), proveedor: "Alyser" });
      }
    }
  }
  
  // ======= BERARDI =======
  else if (pLow.indexOf("berardi") !== -1) {
    proveedorMapeado = true;
    var berSkipRe = /^(Fecha\s+actual|Código|Codigo|REBOZADOS|RETAIL|Lista\s+de\s+Precios|^Detalle$|^Unidad$|^Línea$|^Precio$)/i;
    var berRe = /^(\d{6})\s+(.+?)\s+(KG|KILO|UNID|UN|kg|kilo)\s+(.+?)\s*\$\s*([\d.,]+)\s*$/i;
    var berSimpleRe = /^(\d{6})\s+(.+?)\s+(KG|KILO|UNID|UN|kg|kilo)\s*\$\s*([\d.,]+)\s*$/i;
    var berKiloRe = /^(\d{6})\s+(.+?)\s+KILO\s*\$\s*([\d.,]+)\s*$/i;
  
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 10 || berSkipRe.test(line)) continue;
      if (/^\$0\.00$/.test(line)) continue;
  
      var mBer = line.match(berRe);
      if (mBer) {
        var pBer = parsePrice(mBer[5]);
        if (pBer && pBer > 0) {
          products.push({ producto: mBer[2].trim(), precio: pBer, unidad: mBer[3].toLowerCase(), proveedor: proveedorDetectado });
        }
        continue;
      }
  
      var mBerS = line.match(berSimpleRe);
      if (mBerS) {
        var pBerS = parsePrice(mBerS[4]);
        if (pBerS && pBerS > 0) {
          products.push({ producto: mBerS[2].trim(), precio: pBerS, unidad: mBerS[3].toLowerCase(), proveedor: proveedorDetectado });
        }
        continue;
      }
  
      var mBerK = line.match(berKiloRe);
      if (mBerK) {
        var pBerK = parsePrice(mBerK[3]);
        if (pBerK && pBerK > 0) {
          products.push({ producto: mBerK[2].trim(), precio: pBerK, unidad: "kg", proveedor: proveedorDetectado });
        }
      }
    }
  }
  
  // ======= CABESA =======
  else if (pLow.indexOf("cabesa") !== -1) {
    proveedorMapeado = true;
    var reA = /^(.+?)\s+(\d+)\s+([\d.,]+)\$\s*$/;
    var reB = /^(.+?)\s+(\d+)\s+\$\s*([\d.,]+)/;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 5 || line.indexOf("PRODUCTOS") !== -1 || line.indexOf("PRECIO") !== -1) continue;
      var m1 = line.match(reA) || line.match(reB);
      if (m1) {
        var p1 = parsePrice(m1[3]);
        if (p1 && p1 > 0 && m1[1].trim().length > 3) {
          products.push({ producto: m1[1].trim(), precio: p1, unidad: "un", proveedor: "Cabesa" });
        }
      }
    }
  }
  
  // ======= DELICO =======
  else if (pLow.indexOf("delico") !== -1) {
    proveedorMapeado = true;
  
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim();
  
      if (!line || line.length < 10) continue;
      if (/^categoria|descripcion|uxb|bulto|unidad/i.test(line)) continue;
  
      let parts = line.split(/\s{2,}|\t+/).map(p => p.trim()).filter(Boolean);
  
      if (parts.length < 4) continue;
  
      let rawPrecio = parts[parts.length - 1];
      let precio = parsePrice(rawPrecio);
  
      if (!precio || precio <= 0) continue;
  
      let nombre = parts.slice(0, parts.length - 3).join(" ").trim();
  
      if (!nombre || nombre.length < 3) continue;
  
      products.push({
        producto: nombre,
        precio: precio,
        unidad: "un",
        proveedor: "Delico"
      });
    }
  }
  // ======= DBA SPIRITS =======
  else if (
    pLow.includes("dba") &&
    fileNameOriginal.toLowerCase().includes("spirit")
  ) {
    proveedorMapeado = true;
  
    function parsePrecioDBA(raw) {
      if (!raw) return null;
  
      raw = String(raw)
        .replace(/\$/g, "")
        .replace(/\s/g, "")
        .trim();
  
      if (/^\d{1,3}(,\d{3})+$/.test(raw)) {
        return parseInt(raw.replace(/,/g, ""), 10);
      }
  
      if (/^\d+$/.test(raw)) {
        return parseInt(raw, 10);
      }
  
      return null;
    }
  
    var unidadRe = /^(bot|caja|caj|lata|pet|bid|tetra|petaca)$/i;
    var medidaRe = /^\d+(?:[.,]\d+)?\s*(ml|ML|lt|LT|lts|LTS|kg|KG|gr|GR|cc|CC)$/i;
    var precioRe = /^([\d,]+)\s*\$$/;
  
    var skipReDBA = /^(LISTA DE PRECIOS|DBA Spirits|MARZO 2025ABRIL 2026|ABRIL 2026|Todos los precios incluyen IVA|PRODUCTOS EST CANT PRECIO|Vigencia|APERITIVOS|WHISKY|SCOTCH BLEND WHISKY|IRISH WHISKEY|MALT WHISKY|AMERICAN WHISKEY|GIN|MARKET|MINIATURAS|CHAMPAGNE|ESPUMANTE|ACEITE|GASTRONOMIA|COOLER|COGNAC|BRANDY|GINEBRA|GENEROSO|PISCO|VODKA|TEQUILA MEZCAL|GRAPPA|LICORES|RON|SIDRA|CACHACA|GRANADINA|CERVEZA|ENERGIZANTE|AGUA GASEOSA|JUGO PULPA|BAG IN|BOX|PROTECCION|SAKE|IMPORTADOS|NACIONALES|ARTESANALES|PERUANOS|CHILENOS|IMPORTADOS PREMIUM|ESTUCHERIA)$/i;
  
    for (var i = 0; i < rawLines.length; i++) {
      var producto = String(rawLines[i] || "").trim();
  
      if (!producto) continue;
      if (skipReDBA.test(producto)) continue;
      if (unidadRe.test(producto)) continue;
      if (medidaRe.test(producto)) continue;
      if (precioRe.test(producto)) continue;
  
      var unidad = "";
      var medida = "";
      var precio = null;
  
      var prodConUnidad = producto.match(/^(.+?)\s+(bot|caja|caj|lata|pet|bid|tetra|petaca)$/i);
      if (prodConUnidad) {
        producto = prodConUnidad[1].trim();
        unidad = prodConUnidad[2].toLowerCase();
      }
  
      for (var j = i + 1; j < Math.min(i + 6, rawLines.length); j++) {
        var linea = String(rawLines[j] || "").trim();
        if (!linea) continue;
  
        if (!unidad && unidadRe.test(linea)) {
          unidad = linea.toLowerCase();
          continue;
        }
  
        if (!medida && medidaRe.test(linea)) {
          medida = linea;
          continue;
        }
  
        var precioMatch = linea.match(precioRe);
        if (precioMatch) {
          precio = parsePrecioDBA(precioMatch[1]);
          i = j;
          break;
        }
  
        if (
          linea.length > 5 &&
          !unidadRe.test(linea) &&
          !medidaRe.test(linea) &&
          !precioRe.test(linea) &&
          !skipReDBA.test(linea)
        ) {
          break;
        }
      }
  
      if (!producto || producto.length < 3) continue;
      if (!unidad || !medida || !precio || precio <= 0) continue;
  
      products.push({
        producto: producto + " " + medida,
        precio: precio,
        unidad: unidad,
        proveedor: "DBA Spirits"
      });
    }
  }
  // ======= DBA WINES =======
  else if (
    pLow.includes("dba") &&
    fileNameOriginal.toLowerCase().includes("wine")
  ) {
    proveedorMapeado = true;
  
    function parsePrecioDBA(raw) {
      if (!raw) return null;
  
      raw = String(raw)
        .replace(/\$/g, "")
        .replace(/\s/g, "")
        .trim();
  
      if (/^\d{1,3}(,\d{3})+$/.test(raw)) {
        return parseInt(raw.replace(/,/g, ""), 10);
      }
  
      if (/^\d{1,3}(,\d{3})+$/.test(raw)) {
        return parseInt(raw.replace(/,/g, ""), 10);
      }
  
      if (/^\d+$/.test(raw)) {
        return parseInt(raw, 10);
      }
  
      return null;
    }
  
    var unidadRe = /^(bot|caja|caj|lata|pet|bid|tetra|petaca)$/i;
    var medidaRe = /^\d+(?:[.,]\d+)?\s*(ml|ML|lt|LT|lts|LTS|kg|KG|gr|GR|cc|CC)$/i;
    var precioRe = /^([\d,]+)\s*\$$/;
  
    var skipReDBA = /^(LISTA DE PRECIOS|DBA Wines|#N\/D|ABRIL 2026|Todos los precios incluyen IVA|PRODUCTOS EST CANT PRECIO|Vigencia|PROMOCION|IMPORTADOS|NACIONALES|ARTESANALES|ESTUCHERIA|champagne|espumante|aceite|VINOS|COCKTAILS)$/i;
  
    for (var i = 0; i < rawLines.length; i++) {
      var producto = String(rawLines[i] || "").trim();
  
      if (!producto) continue;
      if (skipReDBA.test(producto)) continue;
      if (unidadRe.test(producto)) continue;
      if (medidaRe.test(producto)) continue;
      if (precioRe.test(producto)) continue;
  
      var unidad = "";
      var medida = "";
      var precio = null;
  
      var prodConUnidad = producto.match(/^(.+?)\s+(bot|caja|caj|lata|pet|bid|tetra|petaca)$/i);
      if (prodConUnidad) {
        producto = prodConUnidad[1].trim();
        unidad = prodConUnidad[2].toLowerCase();
      }
  
      for (var j = i + 1; j < Math.min(i + 6, rawLines.length); j++) {
        var linea = String(rawLines[j] || "").trim();
        if (!linea) continue;
  
        if (!unidad && unidadRe.test(linea)) {
          unidad = linea.toLowerCase();
          continue;
        }
  
        if (!medida && medidaRe.test(linea)) {
          medida = linea;
          continue;
        }
  
        var precioMatch = linea.match(precioRe);
        if (precioMatch) {
          precio = parsePrecioDBA(precioMatch[1]);
          i = j;
          break;
        }
  
        if (
          linea.length > 5 &&
          !unidadRe.test(linea) &&
          !medidaRe.test(linea) &&
          !precioRe.test(linea)
        ) {
          break;
        }
      }
  
      if (!producto || producto.length < 3) continue;
      if (!unidad || !medida || !precio || precio <= 0) continue;
  
      products.push({
        producto: producto + " " + medida,
        precio: precio,
        unidad: unidad,
        proveedor: "DBA Wines"
      });
    }
  }
  
  // ======= DISWINE =======
  // Trae el nombre del producto COMPLETO (con su cantidad y medida tal como
  // vienen en el nombre, en cualquier orden) + el precio. Descarta los que no
  // tienen precio (0,00).
  // El nombre se corta en la unidad SEGUIDA de la estructura de columnas
  // (UNIDAD  Pres  Cant  PRECIO), no en la primera palabra-unidad, para que
  // BOT/EST/EXT dentro del nombre no lo corten antes de tiempo. Pres/Cant
  // aceptan decimales (ej. "1,75").
  else if (pLow.indexOf("diswine") !== -1) {
    proveedorMapeado = true;
  
    var disColRe = /\s+(Bot|BOT|bot|bOT|Est|est|EST|EXT|LAT|lat|Pet|PET|BIB|PaQ|Paq|pack|CAJ)\s+[\d.,]+(?:\s+[\d.,]+)?\s+([\d.]+,\d{2})\s*$/;
    var disSkipRe = /^(PRODUCTOS\s+EN\s+ROJO|Producto\s+Est|Precio\s*$)/i;
  
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 8 || disSkipRe.test(line)) continue;
  
      var mDis = line.match(disColRe);
      if (!mDis) continue;
  
      var nombreD = line.substring(0, mDis.index).trim();
      var pD = parsePrice(mDis[2]);
  
      if (!pD || pD <= 0 || nombreD.length < 3) continue;
  
      products.push({ producto: nombreD, precio: pD, unidad: "bot", proveedor: "Diswine" });
    }
  }
  
  // ======= LA MANSA =======
  else if (pLow.indexOf("mansa") !== -1 || pLow.indexOf("milk") !== -1) {
    proveedorMapeado = true;
    var mansaSkipRe = /^(LISTA\s+DE\s+PRECIOS|Casa\s+Central|Av\.\s*Gaona|FECHA\s+DE\s+VIG|HOJA\s+\d|Milk\s+[Ww]orld|Kg\/PIEZA|\$\s*FINAL|MOZZARELLA\s+"|QUESOS?\s+|CREMA\s+"|MANTECA\s+"|FIAMBRES|JAMONES|ACEITUNAS|ACEITES|TAPAS\s+PARA|TOMATES|DULCES|LECHES|ESPECIAS|CONDIMENTOS|ESTA\s+LISTA|\d{2}[\/-]\d{2}[\/-]\d{2,4})/i;
    var mansaCodeStartRe = /^([A-Z][A-Z0-9]*(?:\s+\d+)?)\s+(.*)/;
    var mansaCodeOnlyRe = /^[A-Z][A-Z0-9]*(?:\s+\d+)?$/;
    for (i = 0; i < rawLines.length; i++) {
      var ml = rawLines[i].trim();
      if (!ml || mansaSkipRe.test(ml)) continue;
      var codeOnly = mansaCodeOnlyRe.test(ml);
      var codeStart = ml.match(mansaCodeStartRe);
      if (!codeOnly && !codeStart) continue;
  
      var nombreM = "";
      var searchFrom = i + 1;
  
      if (codeOnly) {
        if (searchFrom < rawLines.length) {
          var nextL = rawLines[searchFrom].trim();
          if (nextL && !/^[\d.,]+\$$/.test(nextL) && !/^\d+[,.]?\d*$/.test(nextL) && !mansaSkipRe.test(nextL)) {
            nombreM = nextL;
            searchFrom++;
          }
        }
      } else if (codeStart) {
        nombreM = codeStart[2].trim();
      }
  
      if (!nombreM || nombreM.length < 2) continue;
  
      var inlinePriceM = nombreM.match(/([\d.,]+)\$\s*$/);
      if (inlinePriceM) {
        var pInline = parsePrice(inlinePriceM[1]);
        nombreM = nombreM.substring(0, nombreM.length - inlinePriceM[0].length).trim();
        var kgInName = nombreM.match(/\s+(\d+[,.]?\d*)\s*$/);
        var kgInline = "?";
        if (kgInName) {
          kgInline = kgInName[1];
          nombreM = nombreM.substring(0, nombreM.length - kgInName[0].length).trim();
        }
        if (pInline && pInline > 0 && nombreM.length > 2) {
          products.push({ producto: nombreM, precio: pInline, unidad: kgInline + " kg", proveedor: "La Mansa" });
        }
        continue;
      }
  
      var mansaKg = null, mansaPrice = null;
      for (var mj = searchFrom; mj < Math.min(searchFrom + 4, rawLines.length); mj++) {
        var mnl = rawLines[mj].trim();
        if (!mnl) continue;
        if (mansaSkipRe.test(mnl)) break;
        var priceM = mnl.match(/^([\d.,]+)\$$/);
        if (priceM) {
          mansaPrice = parsePrice(priceM[1]);
          i = mj;
          break;
        }
        if (/^\d+[,.]?\d*$/.test(mnl) && !mansaKg) mansaKg = mnl;
        if (mansaCodeOnlyRe.test(mnl) || mansaCodeStartRe.test(mnl)) break;
      }
  
      if (!mansaPrice || mansaPrice <= 0) continue;
  
      if (!mansaKg) {
        var kgM = nombreM.match(/\s+(\d+[,.]?\d*)\s*$/);
        if (kgM) {
          mansaKg = kgM[1];
          nombreM = nombreM.substring(0, nombreM.length - kgM[0].length).trim();
        }
      }
  
      if (!mansaKg) mansaKg = "?";
      if (nombreM.length < 2) continue;
      products.push({ producto: nombreM, precio: mansaPrice, unidad: mansaKg + " kg", proveedor: "La Mansa" });
    }
  }
  
  // ======= MUGE =======
  // v26: TABLA FIJA (declarada a mano). El PDF de Muge tiene layout de 2 columnas
  // que al extraerlo plano queda desordenado y no se puede aparear nombre/precio
  // de forma confiable por texto. Por eso se declaran nombre + precio aca.
  //
  // !!! IMPORTANTE - MANTENIMIENTO MANUAL !!!
  // Estos precios son los de la lista MUGE_V29006.pdf. CADA VEZ que Muge mande una
  // lista nueva con precios distintos, HAY QUE ACTUALIZAR esta tabla a mano. Si no
  // se actualiza, Muge va a seguir cargando estos montos viejos aunque el PDF traiga
  // otros. (Validado 56/56 contra MUGE_V29006.pdf.)
  else if (pLow.indexOf("muge") !== -1) {
    proveedorMapeado = true;

    var mugeSeen = {};

    function mugePush(nombre, precio) {
      nombre = String(nombre || "").replace(/\s{2,}/g, " ").trim();
      if (!nombre || nombre.length < 3) return;
      if (!precio || precio < 1000) return;
      var key = (nombre + "|" + precio).toLowerCase();
      if (mugeSeen[key]) return;
      mugeSeen[key] = true;
      products.push({ producto: nombre, precio: precio, unidad: "kg", proveedor: "Muge" });
    }

    var mugeLista = [
      ["PARRILLERO", "17.790"],
      ["ASADO A 12 COSTILLAS", "16.645"],
      ["ASADO A 10 COSTILLAS", "18.380"],
      ["ASADO A 7 COSTILLAS", "31.535"],
      ["ASADO A 5 COSTILLAS", "37.915"],
      ["ASADO C/HUESO (HACHA)", "14.175"],
      ["ASADO KING", "8.025"],
      ["BIFE ANCHO SIN TAPA", "38.205"],
      ["BIFE ANGOSTO A 9 COSTILLAS", "15.580"],
      ["BIFE ANGOSTO A 4 COSTILLAS", "15.055"],
      ["BIFE ANGOSTO CON CORDON", "27.590"],
      ["BIFE TOMAHAWK", "26.585"],
      ["BOLA DE LOMO", "13.580"],
      ["BOLA DE LOMO FETEADA", "14.640"],
      ["CARNE PICADA", "11.125"],
      ["COLITA DE CUADRIL", "16.885"],
      ["CUADRADA", "13.580"],
      ["CUADRADA FETEADA", "14.640"],
      ["CUADRIL CON TAPA", "15.330"],
      ["CUADRIL FETEADO", "16.070"],
      ["CUADRIL SIN TAPA", "16.225"],
      ["ENTRAÑA", "48.860"],
      ["ENTRAÑA F", "21.910"],
      ["FALDA SIN HUESO", "9.230"],
      ["GARRON", "10.485"],
      ["GRASA ENFRIADA", "2.745"],
      ["LOMO CON CORDON", "37.080"],
      ["LOMO C/HUESO PORCIONADO", "38.965"],
      ["LOMO SIN CORDON", "42.050"],
      ["MATAMBRE", "13.460"],
      ["MARUCHA", "17.015"],
      ["NALGA CON TAPA", "13.795"],
      ["NALGA FETEADA", "16.980"],
      ["NALGA SIN TAPA", "15.915"],

      ["OSOBUCO", "9.460"],
      ["OSOBUCO FETEADO", "10.155"],
      ["OSOBUCO PIE DE REY", "11.825"],
      ["PALETA", "12.950"],
      ["PECETO", "14.325"],
      ["PECETO FETEADO", "16.450"],
      ["PUNTA DE ASADO", "8.685"],
      ["RACK DE OJO", "37.145"],
      ["RECORTE", "7.290"],
      ["ROAST BEEF", "12.520"],
      ["TAPA DE ASADO CON GRANO", "11.965"],
      ["TAPA DE BIFE ANCHO", "9.825"],
      ["TAPA DE CUADRIL", "19.200"],
      ["TAPA DE NALGA", "11.825"],
      ["VACIO PULPON", "25.470"],
      ["VACIO", "17.525"],
      ["VACIO FINO", "42.020"],

      ["CHINCHULIN", "3.460"],
      ["RIÑON", "3.500"],
      ["MOLLEJA DE DEGOLLADURA", "23.800"],
      ["MONDONGO", "7.200"],
      ["LENGUA", "8.700"]
    ];

    for (var mi = 0; mi < mugeLista.length; mi++) {
      var nombre = mugeLista[mi][0];
      var precio = parsePrice(mugeLista[mi][1]);
      // solo se carga si el nombre aparece en el PDF (asi una lista que saque un
      // producto no lo trae igual). Si querés cargar SIEMPRE los 56, sacá este if.
      if (txt.toUpperCase().indexOf(nombre.toUpperCase()) !== -1) {
        mugePush(nombre, precio);
      }
    }
  }
  
  // ======= SOL DORADO =======
  else if (pLow.indexOf("sol dorado") !== -1) {
    proveedorMapeado = true;
    var sdRe = /^(.+?)\s+(\d{3,4})\s+\$([\d.,]+)\s*$/;
    var sdSkipRe = /^(HOJALDRE\s+Peso|CRIOLLA\s*$|PASCUALINAS\s*$|VARIOS\s*$|LINEA\s+TRADICIONAL)/i;
    for (i = 0; i < lines.length; i++) {
      var sdLine = lines[i].trim();
      if (!sdLine || sdLine.length < 5 || sdSkipRe.test(sdLine)) continue;
      var sdM = sdLine.match(sdRe);
      if (!sdM) continue;
      var sdNombre = sdM[1].trim();
      var sdPeso = sdM[2];
      var sdP = parsePrice(sdM[3]);
      if (!sdP || sdP <= 0 || sdNombre.length < 3) continue;
      products.push({ producto: sdNombre, precio: sdP, unidad: sdPeso + "g", proveedor: "Sol Dorado" });
    }
  }
  
  // ======= MOOP =======
  else if (pLow.indexOf("moop") !== -1) {
    proveedorMapeado = true;
    var moopSkipRe = /^(ARCUCCI|REPUBLICA|LYNCH|TEL:|papelera|PRESUPUESTO|N[ºo°]|FECHA:|RESPONSABLE|INICIO|SE[ÑN]OR|DOMICILIO|LOCALIDAD|CORREO|VENDEDOR|CONDICION|LUGAR|PLAZO|OBSERVACIONES|CTD|SUBTOTAL|DESCUENTO|MONTO|TOTAL:|Gracias|Generado|Descripcion|Cant\.|Medida$|Precio\s+Uni|^Desc$|^Sub\s+Total|^IVA$|^\s*X\s*$)/i;
    var moopPending = null, moopState = "SCAN";
    for (var mi = 0; mi < rawLines.length; mi++) {
      ml = rawLines[mi].trim();
      if (!ml) continue;
      if (moopSkipRe.test(ml)) {
        moopState = "SCAN";
        moopPending = null;
        continue;
      }
      if (moopState === "WAIT_PRICE") {
        var mnums = ml.match(/[\d.,]+/g);
        if (mnums && mnums.length >= 3) {
          var mlast = mnums[mnums.length - 1];
          var mp = parsePrice(mlast);
          if (mp && mp > 0 && moopPending && moopPending.length > 3) {
            products.push({ producto: moopPending, precio: mp, unidad: "un", proveedor: proveedorDetectado });
          }
        }
        moopPending = null;
        moopState = "SCAN";
        continue;
      }
      if (moopState === "WAIT_UNIT") {
        if (/^UNIDAD/i.test(ml)) {
          moopState = "WAIT_PRICE";
          continue;
        }
        moopState = "SCAN";
        moopPending = null;
      }
      if (moopState === "WAIT_QTY") {
        if (/^\d+,\d+\s*$/.test(ml)) {
          moopState = "WAIT_UNIT";
          continue;
        }
      }
      if (ml.endsWith(' -') || ml.endsWith(' - ') || / -$/.test(ml)) {
        if (moopState === "NAME" && moopPending) moopPending += " " + ml.replace(/\s*-\s*$/, '').trim();
        else moopPending = ml.replace(/\s*-\s*$/, '').trim();
        moopState = "WAIT_QTY";
        continue;
      }
      var mDashIdx = ml.indexOf(' - ');
      if (mDashIdx > 5 && /[A-ZÁÉÍÓÚÜÑ"(]/.test(ml)) {
        moopPending = ml.substring(0, mDashIdx).trim();
        moopState = "WAIT_QTY";
        continue;
      }
      if (/[A-ZÁÉÍÓÚÜÑ"(]/.test(ml) && ml.length > 5 && !/^\d+,\d+/.test(ml) && !/^UNIDAD/.test(ml)) {
        moopPending = ml;
        moopState = "NAME";
        continue;
      }
    }
  }
  
  // ======= CITARELLI =======
  else if (pLow.indexOf("citarelli") !== -1) {
    proveedorMapeado = true;
    var citRe = /(?:^|\s)(\d{3,6})\s+([A-Z][A-Z0-9\s\/().,:;+&\u00C0-\u00DC-]+?)\s+(\d+)\s+(?:X\s+)?(\d[\d.,]+)\s*$/;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 10 || /^(Total|Rubro|Orden|Descrip|Proveedor|Vigente)/i.test(line)) continue;
      var mCit = line.match(citRe);
      if (mCit) {
        var pCit = parsePrice(mCit[4]);
        if (pCit && pCit > 0 && mCit[2].trim().length > 3) products.push({ producto: mCit[2].trim(), precio: pCit, unidad: "un", proveedor: "Citarelli" });
      }
    }
  }
  
  // ======= DELITE =======
  else if (pLow.indexOf("delite") !== -1) {
    proveedorMapeado = true;
    if (txt.indexOf("PRECIO LISTA") !== -1 && txt.indexOf("DTO") !== -1) {
      var delOfPriceRe = /([\d.,]+)\$/g;
      for (i = 0; i < rawLines.length; i++) {
        var dol = rawLines[i].trim();
        if (!dol || dol.length < 10 || /^(PRODUCTO\s+PRECIO)/i.test(dol)) continue;
        if (dol.indexOf('%') === -1) continue;
        var doPrices = [];
        var dom;
        while ((dom = delOfPriceRe.exec(dol)) !== null) doPrices.push({ val: dom[1], idx: dom.index });
        delOfPriceRe.lastIndex = 0;
        if (doPrices.length < 2) continue;
        var doNombre = dol.substring(0, doPrices[0].idx).trim();
        var doPrecio = parsePrice(doPrices[1].val);
        if (doPrecio && doPrecio > 0 && doNombre.length > 3) products.push({ producto: doNombre, precio: doPrecio, unidad: "un", proveedor: "Delite" });
      }
    }
    if (products.length === 0) {
      var delPriceAfterRe = /([\d.,]+)\$/g;
      var delPriceBeforeRe = /\$\s*([\d.,]+)/g;
      for (i = 0; i < lines.length; i++) {
        line = lines[i].trim();
        if (!line || line.length < 10 || /^(C.digo|Nombre|P\.FINAL)/i.test(line)) continue;
        var prices = [];
        var md;
        while ((md = delPriceAfterRe.exec(line)) !== null) { if (md[1] !== '-') prices.push({ val: md[1], idx: md.index }); }
        delPriceAfterRe.lastIndex = 0;
        if (prices.length < 2) {
          prices = [];
          while ((md = delPriceBeforeRe.exec(line)) !== null) { if (md[1] !== '-') prices.push({ val: md[1], idx: md.index }); }
          delPriceBeforeRe.lastIndex = 0;
        }
        if (prices.length < 2) continue;
        var codeM = line.match(/^(\d{3,6})\s+/);
        if (!codeM) continue;
        var nombreDel = line.substring(codeM[0].length, prices[0].idx).trim();
        var pneto = parsePrice(prices[0].val);
        if (pneto && pneto > 0 && nombreDel.length > 3) products.push({ producto: nombreDel, precio: pneto, unidad: "un", proveedor: "Delite" });
      }
    }
  }
  
  // ======= ENTRE TODOS =======
  else if (pLow.indexOf("entre todos") !== -1) {
    proveedorMapeado = true;
    var etSkipRe = /^(LISTA\s+DE\s+PRECIOS|ARTICULO|PRODUCTO|PRECIO|VACUNO\s+ENFRIADO|VACUNO\s+CONGELADO|FRIGORIFICO|FRIGORÍFICO|ENTRE\s+TODOS|Tel\s|Av\s|WhatsApp|www\.|@|CP\s|\(\*\)|Los\s+precios)/i;
    var etRe = /^(.+?)\s+([\d]{1,3}(?:\.[\d]{3})*,[\d]{1,2})\d*\/\d+\s*$/;
  
    for (i = 0; i < rawLines.length; i++) {
      var etLine = rawLines[i].trim();
      if (!etLine || etLine.length < 5) continue;
  
      if (etSkipRe.test(etLine)) continue;
      var mEt = etLine.match(etRe);
      if (mEt) {
        var etNombre = mEt[1].trim().replace(/\s+NOVILLO\s*$/i, '').trim();
        var pEt = parsePrice(mEt[2]);
        if (pEt && pEt > 0 && etNombre.length > 3) {
          products.push({ producto: etNombre, precio: pEt, unidad: "kg", proveedor: "Entre Todos" });
        }
      }
    }
  }
  
  // ======= FURA =======
  else if (pLow.indexOf("fura") !== -1) {
    proveedorMapeado = true;
    var fuRe = /^(.+?)\s+\$\s*([\d.,]+)/;
    for (i = 0; i < lines.length; i++) {
      var lineFu = lines[i].trim();
      if (!lineFu || skipRe.test(lineFu)) continue;
      var mFu = lineFu.match(fuRe);
      if (mFu && mFu[1].trim().length > 3) {
        var pFu = parsePrice(mFu[2]);
        if (pFu && pFu > 0) products.push({ producto: mFu[1].trim(), precio: pFu, unidad: "kg", proveedor: "Fura" });
      }
    }
  }
  
  // ======= AVICOLA =======
  // v27: toma el PRIMER $ (columna PRECIOS) por defecto.
  // v28: EXCEPCION -> los productos que matcheen avicFinalRe toman el ULTIMO $
  //      (columna FINAL). Hoy solo "POLLOS 8,9,10,11". Para sumar mas excepciones,
  //      agregalas a este regex (NO se declara precio, solo cambia de columna).
  // v29: EXCEPCION IVA -> "POLLOS 8,9,10,11" trae el precio FINAL con IVA incluido.
  //      Se le saca el 21% despues de parsearlo (Math.round(pA / 1.21)).
  //      El resto de los productos Avicola NO se toca (ya vienen sin IVA).
  else if (pLow.indexOf("avicola") !== -1) {
    proveedorMapeado = true;
    var avicFinalRe = /POLLOS\s*8\s*,?\s*9\s*,?\s*10\s*,?\s*11/i;
    var presentExtractRe = /^((?:Caja\s+)?\d+(?:[\/,]\d+)?\s*(?:Kg|doc|un|lt)s?\.?(?:\s*\([^)]*\))?)\s/i;
    var presentRe = /\s+((?:Caja\s+)?\d+(?:[\/,]\d+)?\s*(?:Kg|doc|un|lt)s?\.?(?:\s*\([^)]*\))?)\s*$/i;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 5 || skipRe.test(line) || line.indexOf('$') === -1) continue;
      var nombreA, unidadA, pA;
      if (line.indexOf('|') !== -1) {
        var parts = line.split('|');
        nombreA = parts[0].trim();
        var restA = parts[1].trim();
        var presM = restA.match(presentExtractRe);
        unidadA = presM ? presM[1].replace(/\.\s*$/, '').trim() : 'un';
        var allPricesA = [];
        var priceReA = /\$\s*([\d.,\/]+)/g;
        var pmA;
        while ((pmA = priceReA.exec(restA)) !== null) allPricesA.push(pmA[1]);
        if (allPricesA.length === 0) continue;
        // PRIMER $ = PRECIOS; salvo excepcion -> ULTIMO $ = FINAL
        var idxA = avicFinalRe.test(nombreA) ? allPricesA.length - 1 : 0;
        pA = parsePrice(allPricesA[idxA]);
        // v29: sacar IVA solo a POLLOS 8,9,10,11
        if (avicFinalRe.test(nombreA)) pA = Math.round(pA / 1.105);
      } else {
        var allPricesB = [];
        var priceReB = /\$\s*([\d.,\/]+)/g;
        var pmB;
        while ((pmB = priceReB.exec(line)) !== null) allPricesB.push({ value: pmB[1], end: pmB.index + pmB[0].length });
        if (allPricesB.length === 0) continue;
        // PRIMER $ = PRECIOS; salvo excepcion -> ULTIMO $ = FINAL
        var idxB = avicFinalRe.test(line) ? allPricesB.length - 1 : 0;
        pA = parsePrice(allPricesB[idxB].value);
        // v29: sacar IVA solo a POLLOS 8,9,10,11
        if (avicFinalRe.test(line)) pA = Math.round(pA / 1.105);
        var beforePrice = line.split('$')[0].trim();
        nombreA = beforePrice;
        unidadA = "un";
        var presMatch = beforePrice.match(presentRe);
        if (presMatch) {
          unidadA = presMatch[1].replace(/\.\s*$/, '').trim();
          nombreA = beforePrice.substring(0, beforePrice.length - presMatch[0].length).trim();
        }
      }
      if (!pA || pA <= 0) continue;
      nombreA = (nombreA || "").replace(/\.\s*$/, '').trim();
      if (nombreA.length < 2) continue;
      products.push({ producto: nombreA, precio: pA, unidad: unidadA, proveedor: proveedorDetectado });
    }
  }
  
  // ======= BUENOS MARES =======
  else if (pLow.indexOf("buenos mares") !== -1 || pLow.indexOf("buenosmares") !== -1) {
    proveedorMapeado = true;
  
    var bmPriceOnlyRe = /^\s*(\d{4,6})\s*$/;
    var bmHasPriceAtEndRe = /\s\d{4,6}\s*$/;
    var bmRawForFix = inputText.split("\n");
    var bmLinesFixed = [];
    var bfi = 0;
    while (bfi < bmRawForFix.length) {
      var bfCurrent = bmRawForFix[bfi].trim();
      if (!bfCurrent) { bfi++; continue; }
      if (!bmHasPriceAtEndRe.test(bfCurrent) && bfi + 1 < bmRawForFix.length) {
        var bfNext = bmRawForFix[bfi + 1].trim();
        var bfPriceM = bfNext.match(bmPriceOnlyRe);
        if (bfPriceM && bfCurrent.length >= 3 && /[A-Za-z]/.test(bfCurrent)) {
          bmLinesFixed.push(bfCurrent + " " + bfPriceM[1]);
          bfi += 2;
          continue;
        }
      }
      bmLinesFixed.push(bfCurrent);
      bfi++;
    }
  
    var bmColDerecha = [
      "OSTRAS 1/2 VALVA",
      "FILET DE BROTOLA",
      "FILET DE DORADO",
      "FILET DE PEJERREY",
      "FILET DE SALMON BLANCO",
      "PEZ LIMON",
      "SALMON BLANCO",
      "ANCHOITA",
      "MERO"
    ];
  
    var bmEncabezadosCol = [
      "FILETS FRESCOS PRECIO X KG.",
      "CORTE MARIPOSA PRECIO X KG."
    ];
  
    function bmEsEncabezado(s) {
      s = (s || "").trim();
      if (s.length === 0) return true;
      if (/PRECIO\s+X\s+KG/i.test(s)) {
        var sinPrecio = !/\$/.test(s) && !/\b\d{4,}\b/.test(s);
        if (sinPrecio) {
          var limpio = s.replace(/PRECIO\s+X\s+KG\.?/gi, '').replace(/\s+/g, ' ').trim();
          if (/^(MARISCOS|PESCADOS\s+ENTEROS|IMPORTADOS|FILETS?\s+(FRESCOS|CONGELO)|CORTE\s+MARIPOSA|PESCA|NUEVO|FILETS\s+CONGELO|IMPORTADOS\s+(ESPAÑOLES|CHILENOS)|\s)*$/i.test(limpio)) return true;
        }
      }
      if (/^(MARISCOS|PESCADOS\s+ENTEROS|IMPORTADOS\s*(ESPAÑOLES|CHILENOS)?|FILETS?\s+(FRESCOS|CONGELO)|CORTE\s+MARIPOSA|PESCA\s*$|NUEVO\s+PRECIO|FILETS\s+CONGELO)\s*$/i.test(s)) return true;
      return false;
    }
  
    function bmEscapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    function bmCountPrices(line) { return (line.match(/\b\d{4,6}\b/g) || []).length; }
    function bmEsNombreCompleto(s) {
      if (!s || s.length < 5) return false;
      if (/\b(DE|DEL|LA|EL|CON|SIN|AL)\s*$/i.test(s)) return false;
      return /[A-Z]/i.test(s);
    }
  
    var bmLinesSeparated = [];
    for (var bli = 0; bli < bmLinesFixed.length; bli++) {
      var bLine = bmLinesFixed[bli];
  
      if (bmEsEncabezado(bLine)) continue;
  
      var encPegM = bLine.match(/^(.+?PRECIO\s+X\s+KG\.)([A-Z].+)$/);
      if (encPegM) {
        bmLinesSeparated.push(encPegM[2].trim());
        continue;
      }
  
      for (var ec = 0; ec < bmEncabezadosCol.length; ec++) {
        var encCol = bmEncabezadosCol[ec];
        var reEnc = new RegExp("\\s+" + bmEscapeRe(encCol) + "\\s*$", "i");
        if (reEnc.test(bLine)) {
          bLine = bLine.replace(reEnc, "").trim();
          break;
        }
      }
  
      var separated = false;
      if (bmCountPrices(bLine) <= 1) {
        for (var bci = 0; bci < bmColDerecha.length; bci++) {
          var candidato = bmColDerecha[bci];
          var reC = new RegExp("\\s" + bmEscapeRe(candidato) + "(?:\\s+(\\d{4,6}))?\\s*$", "i");
          var bmM2 = bLine.match(reC);
          if (bmM2) {
            var beforeCand = bLine.substring(0, bLine.length - bmM2[0].length).trim();
            var precioDer = bmM2[1] ? parseInt(bmM2[1], 10) : null;
            if (!bmEsNombreCompleto(beforeCand)) continue;
            bmLinesSeparated.push(beforeCand);
            if (precioDer) bmLinesSeparated.push(candidato + " " + precioDer);
            else bmLinesSeparated.push(candidato);
            separated = true;
            break;
          }
        }
      }
  
      if (!separated) bmLinesSeparated.push(bLine);
    }
  
    var bmSkipRe = /^(MARISCOS|PESCADOS\s+ENTEROS|IMPORTADOS|FILETS?\s+(FRESCOS|CONGELO)|CORTE\s+MARIPOSA|PESCA\s*$|LOS\s+PRECIOS|CONSULTAR|TODOS\s+LOS|PRECIO\s+X\s+KG\.?\s*$|NUEVO\s+PRECIO|SEGÚN\s+DISP)/i;
    var bmPriceRe = /\b(\d{1,3}(?:[.,]\d{3})*|\d{4,6})\b/g;
    var bmSeen = {};
  
    for (i = 0; i < bmLinesSeparated.length; i++) {
      var bmLine = bmLinesSeparated[i].trim();
      if (!bmLine || bmLine.length < 3) continue;
      if (bmSkipRe.test(bmLine)) continue;
      if (bmEsEncabezado(bmLine)) continue;
      bmLine = bmLine.replace(/\(\$\s*FINAL\)/gi, '').trim();
  
      var bmMatches = [];
      var bmMm;
      bmPriceRe.lastIndex = 0;
      while ((bmMm = bmPriceRe.exec(bmLine)) !== null) {
        var bmVal = parsePrice(bmMm[1]);
        if (bmVal && bmVal >= 1000 && bmVal <= 999999) {
          bmMatches.push({ val: bmVal, idx: bmMm.index, len: bmMm[0].length });
        }
      }
  
      if (bmMatches.length === 0) continue;
  
      var bmLastEnd = 0;
      for (var bj = 0; bj < bmMatches.length; bj++) {
        var bmNombre = bmLine.substring(bmLastEnd, bmMatches[bj].idx).trim();
        bmNombre = bmNombre.replace(/^[\s\-|]+/, '').trim();
        bmLastEnd = bmMatches[bj].idx + bmMatches[bj].len;
        if (!bmNombre || bmNombre.length < 3) continue;
        if (/^\d+$/.test(bmNombre)) continue;
        if (/^(PRECIO\s+X\s+KG|X\s+KG|KG\.|PLANCHA|NUEVO)/i.test(bmNombre)) continue;
        var bmKey = bmNombre.toLowerCase() + "|" + bmMatches[bj].val;
        if (bmSeen[bmKey]) continue;
        bmSeen[bmKey] = true;
        products.push({ producto: bmNombre, precio: bmMatches[bj].val, unidad: "kg", proveedor: "Buenos Mares" });
      }
    }
  }
  // ======= PROVEEDOR11 =======
  else if (pLow.indexOf("proveedor11") !== -1) {
    proveedorMapeado = true;
  
    var raSeen = {};
  
    var raUnitMap = {
      "UNID":    { unidad: "un",      tipo: "unidad" },
      "UNI":     { unidad: "un",      tipo: "unidad" },
      "KILO":    { unidad: "kg",      tipo: "kilo"   },
      "KG":      { unidad: "kg",      tipo: "kilo"   },
      "CAJON":   { unidad: "kg",      tipo: "kilo"   },
      "CAJA":    { unidad: "kg",      tipo: "kilo"   },
      "BOLSA":   { unidad: "kg",      tipo: "kilo"   },
      "PAQ":     { unidad: "paq",     tipo: "unidad" },
      "PAQUETE": { unidad: "paq",     tipo: "unidad" },
      "POTE":    { unidad: "pote",    tipo: "unidad" },
      "BLISTER": { unidad: "blister", tipo: "unidad" },
      "BANDEJA": { unidad: "bandeja", tipo: "unidad" },
      "JAULA":   { unidad: "kg",      tipo: "kilo"   }
    };
  
    function raDetectUnit(t) {
      t = String(t || "").toUpperCase().replace("CAJÓN", "CAJON").replace("PAQUTE", "PAQUETE");
      if (raUnitMap[t]) return t;
      if (/^BOLSAX\d+KG$/i.test(t)) return "BOLSA";
      if (/^BANDEJAX\d+KG$/i.test(t)) return "BANDEJA";
      if (/^CAJONX\d+KG$/i.test(t)) return "CAJON";
      return null;
    }
  
    function raNum(t) {
      if (t === null || t === undefined) return null;
      t = String(t).replace(/\$/g, "").replace(/\./g, "").trim();
      if (/^S\/P$/i.test(t)) return "SP";
      if (!/^\d+$/.test(t)) return null;
      return parseInt(t, 10);
    }
  
    function raCleanName(nombre) {
      return String(nombre || "")
        .replace(/ARTICULO\+COD/gi, "")
        .replace(/\bCANTIDAD\b/gi, "")
        .replace(/\bCAJ[ÓO]N\b/gi, "")
        .replace(/\bKILO\b/gi, "")
        .replace(/\bPRODUCTO\b/gi, "")
        .replace(/\bCONGELADOS\b/gi, "")
        .replace(/\bTRENES\s*\+?\s*NG\b/gi, "")
        .replace(/\bTRENES\b/gi, "")
        .replace(/\bNG\b/gi, "")
        .replace(/\bPRECIO\*?\b/gi, "")
        .replace(/\bS\/P\b/gi, "")
        .replace(/\$\s*\d+/g, "")
        .replace(/\s{2,}/g, " ")
        .trim();
    }
  
    function raPush(nombre, precio, unidad) {
      nombre = raCleanName(nombre);
      if (!nombre || nombre.length < 2) return;
      if (!precio || precio <= 0) return;
      if (/^\d+\s*$/.test(nombre)) return;
      if (/^[\W_]+$/.test(nombre)) return;
      var key = (nombre + "|" + precio + "|" + unidad).toLowerCase();
      if (raSeen[key]) return;
      raSeen[key] = true;
      products.push({ producto: nombre, precio: precio, unidad: unidad || "kg", proveedor: "Proveedor 11" });
    }
  
    var raText = String(inputText || "")
      .replace(/\r/g, " ")
      .replace(/\n/g, " ")
      .replace(/\$/g, " $ ")
      .replace(/ARTICULO\+COD\s+CANTIDAD\s+CAJ[ÓO]N\s+KILO/gi, " ")
      .replace(/PRODUCTO\s+CANTIDAD\s+CAJ[ÓO]N\s+KILO/gi, " ")
      .replace(/CONGELADOS\s+CANTIDAD\s+CAJ[ÓO]N\s+KILO/gi, " ")
      .replace(/TRENES\s*\+?\s*NG/gi, " ")
      .replace(/PRECIO\*/gi, " ")
      .replace(/\d{1,2}\/\d{1,2}\/\d{2,4}/g, " ")
      .replace(/\bPI[ÑN]A\b\s+\d{4,6}\s+\d{3,5}\b/gi, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
  
    var tokens = raText.split(/\s+/).filter(Boolean);
    var start = 0;
  
    for (var rt = 0; rt < tokens.length; rt++) {
      var unitKey = raDetectUnit(tokens[rt]);
      if (!unitKey) continue;
  
      var lookIdx = rt + 1;
      while (/^X\d+KG$/i.test(tokens[lookIdx] || "")) lookIdx++;
      var siguienteEsUnidad = raDetectUnit(tokens[lookIdx] || "") !== null;
      if (siguienteEsUnidad) continue;
  
      var unitInfo = raUnitMap[unitKey];
      var nombre = tokens.slice(start, rt).join(" ").trim();
      var j = rt + 1;
  
      while (/^X\d+KG$/i.test(tokens[j] || "")) { j++; }
  
      var rawPrices = [];
      while (j < tokens.length) {
        var tok = tokens[j];
        if (/^\$$/.test(tok) && j + 1 < tokens.length) {
          tok = tokens[j + 1];
          j += 2;
        } else {
          j++;
        }
        tok = String(tok).replace(/\$/g, "").trim();
        if (/^[A-ZÁÉÍÓÚÜÑ]/i.test(tok) && !/^\d+$/.test(tok) && !/^S\/P$/i.test(tok)) {
          j--;
          break;
        }
        if (/^\d+$/.test(tok) || /^S\/P$/i.test(tok)) {
          rawPrices.push(tok);
          continue;
        }
      }
  
      if (rawPrices.length === 0) {
        start = j;
        rt = j - 1;
        continue;
      }
  
      var precio = null;
  
      if (unitInfo.tipo === "kilo") {
        var kiloRaw = rawPrices[rawPrices.length - 1];
        var kiloNum = raNum(kiloRaw);
        if (kiloNum === "SP") {
          precio = null;
        } else if (kiloNum && kiloNum > 0) {
          precio = kiloNum;
        } else {
          for (var rp = rawPrices.length - 2; rp >= 0; rp--) {
            var n = raNum(rawPrices[rp]);
            if (n === "SP") continue;
            if (n && n > 0) { precio = n; break; }
          }
        }
      } else {
        if (rawPrices.length === 1) {
          var unico = raNum(rawPrices[0]);
          precio = (unico === "SP" || !unico || unico <= 0) ? null : unico;
        } else if (rawPrices.length >= 2) {
          var ultimo = raNum(rawPrices[rawPrices.length - 1]);
  
          if (ultimo === "SP") {
            precio = null;
          } else if (ultimo && ultimo > 0) {
            precio = ultimo;
          } else {
            var cajon = raNum(rawPrices[rawPrices.length - 2]);
            if (cajon === "SP" || !cajon || cajon <= 0) {
              for (var rpp = rawPrices.length - 3; rpp >= 0; rpp--) {
                var nn = raNum(rawPrices[rpp]);
                if (nn === "SP") continue;
                if (nn && nn > 0) { precio = nn; break; }
              }
            } else {
              precio = cajon;
            }
          }
        }
      }
  
      if (!precio || precio <= 0) {
        start = j;
        rt = j - 1;
        continue;
      }
  
      var unidadFinal = unitInfo.unidad;
      if (unitInfo.tipo === "unidad" && rawPrices.length >= 2) {
        var ultimoCheck = raNum(rawPrices[rawPrices.length - 1]);
        if (ultimoCheck && ultimoCheck > 0 && ultimoCheck !== "SP") {
          unidadFinal = "kg";
        }
      }
  
      raPush(nombre, precio, unidadFinal);
      start = j;
      rt = j - 1;
    }
  
    var raSinUnidad = [
      { nombre: "PIÑA", regex: /\bPI[ÑN]A\b\s+(\d{4,6})\s+(\d{3,5})\b/i }
    ];
    var raTextOriginal = String(inputText || "").replace(/\r/g, " ").replace(/\n/g, " ").replace(/\s{2,}/g, " ");
    for (var su = 0; su < raSinUnidad.length; su++) {
      var itemSU = raSinUnidad[su];
      var matchSU = raTextOriginal.match(itemSU.regex);
      if (matchSU) {
        var precioKilo = parseInt(matchSU[2], 10);
        if (precioKilo > 0) raPush(itemSU.nombre, precioKilo, "kg");
      }
    }
  }
  // ======= BONANO =======
  else if (pLow.indexOf("bonano") !== -1) {
    proveedorMapeado = true;
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.length < 5 || skipRe.test(line) || /^(Verduras|Productos\s+Secos|Precio)/i.test(line)) continue;
      var bonRe = /([\d.,]+|-)\$/g;
      var mb, lastEnd = 0;
      while ((mb = bonRe.exec(line)) !== null) {
        var chunk = line.substring(lastEnd, mb.index).trim();
        var rawPrecioB = mb[1];
        lastEnd = mb.index + mb[0].length;
        if (rawPrecioB === "-" || !chunk || chunk.length < 3) continue;
        var pBon = parsePrice(rawPrecioB);
        if (pBon && pBon > 0) products.push({ producto: chunk, precio: pBon, unidad: "kg", proveedor: "Bonano" });
      }
    }
  }
  
  // ======= BELLA PALTA =======
  else if (pLow.indexOf("bella palta") !== -1) {
    proveedorMapeado = true;
    var bpRe = /^(.+?)\s+\$\s*([\d.,]+)/;
    for (i = 0; i < lines.length; i++) {
      var mBp = lines[i].trim().match(bpRe);
      if (mBp && mBp[1].trim().length > 3) {
        var pBp = parsePrice(mBp[2]);
        if (pBp && pBp > 0) products.push({ producto: mBp[1].trim(), precio: pBp, unidad: "kg", proveedor: "Bella Palta" });
      }
    }
  }
  
  // ======= PALTA SAGRADA =======
  else if (pLow.indexOf("palta sagrada") !== -1) {
    proveedorMapeado = true;
    var psSegRe = /([\d.,]+|-)\$/g;
    var psUnitRe = /\s+(Kg|KG|kg|Cajon|Cajón|Paquete|Docena|Unidad)(?:\s*\([^)]*\))?\s*$/i;
    for (i = 0; i < rawLines.length; i++) {
      var psLine = rawLines[i].trim();
      if (!psLine || psLine.length < 5) continue;
      if (/^(LISTA|LOS PRECIO|Nombre\s+PRECIO)/i.test(psLine)) continue;
      var psMatches = [];
      var psM;
      while ((psM = psSegRe.exec(psLine)) !== null) psMatches.push({ val: psM[1], idx: psM.index, end: psM.index + psM[0].length });
      psSegRe.lastIndex = 0;
      if (psMatches.length === 0) continue;
  
      var psLastEnd = 0;
      for (var psi = 0; psi < psMatches.length; psi++) {
        var psSegment = psLine.substring(psLastEnd, psMatches[psi].idx).trim();
        var psRawPrecio = psMatches[psi].val;
        psLastEnd = psMatches[psi].end;
        if (psRawPrecio === '-' || !psSegment || psSegment.length < 3) continue;
  
        var psUnitM = psSegment.match(psUnitRe);
        var psNombre, psUnidad;
        if (psUnitM) {
          psUnidad = psUnitM[1].toLowerCase();
          psNombre = psSegment.substring(0, psUnitM.index).trim();
          var psParen = psSegment.substring(psUnitM.index + psUnitM[0].length).trim();
          if (psParen) psNombre += ' ' + psParen;
        } else {
          psNombre = psSegment;
          psUnidad = "un";
        }
  
        var psP = parsePrice(psRawPrecio);
        if (psP && psP > 0 && psNombre.length > 2) products.push({ producto: psNombre, precio: psP, unidad: psUnidad, proveedor: "Palta Sagrada" });
      }
    }
  }
  
  // ======= MAR SALVAJE =======
  else if (pLow.indexOf("mar salvaje") !== -1 || pLow.indexOf("marsalvaje") !== -1) {
    proveedorMapeado = true;
  
    var msSeen = {};
  
    var msSkipRe = /^(MAR\s+SALVAJE|LISTA\s+DE\s+PRECIOS|precios\s+sujetos|\$\/Kg|Presentación|Obs|Trucha:|Salmon:|Calamar:|Langostino:|Filets?\s+Varios:|Mariscos\s+y\s+Varios:|Pulpos:|Rebozados\s+de\s+Solimeno:|Pesca\s+de\s+Anzuelo:|Consultar|Presentacion)/i;
  
    function msUnidad(after) {
      after = String(after || "").trim();
  
      var m = after.match(/^(Caja\s+\d+\s*(?:kg|kgs?|gr)|Master\s+\d+\s*(?:kg|kgs?)|Balde\s+\d+\s*(?:kg|kgs?)|por\s+Unidad|por\s+unidad|500\s*gr)/i);
  
      if (m) return m[1].trim();
  
      return "kg";
    }
  
    function msPush(nombre, precio, unidad) {
  
      nombre = String(nombre || "")
        .replace(/\s{2,}/g, " ")
        .replace(/\s*-\s*$/g, "")
        .trim();
  
      if (!nombre || nombre.length < 3) return;
      if (!precio || precio <= 0) return;
  
      var key = (nombre + "|" + precio).toLowerCase();
  
      if (msSeen[key]) return;
      msSeen[key] = true;
  
      products.push({
        producto: nombre,
        precio: precio,
        unidad: unidad || "kg",
        proveedor: "Mar Salvaje"
      });
    }
  
    for (i = 0; i < rawLines.length; i++) {
  
      var msl = String(rawLines[i] || "")
        .replace(/\t/g, " ")
        .replace(/[ ]{2,}/g, " ")
        .trim();
  
      if (!msl || msl.length < 3) continue;
      if (msSkipRe.test(msl)) continue;
  
      if (/depende del Clima|Factores EXTERNOS|CON visceras/i.test(msl)) {
        continue;
      }
  
      var priceRe = /\b(0|\d{1,3}(?:\.\d{3})+|\d{4,6})\b/g;
  
      var matches = [];
      var mm;
  
      while ((mm = priceRe.exec(msl)) !== null) {
  
        var rawP = mm[1];
        var precio = parsePrice(rawP);
  
        if (precio === null) continue;
  
        var before = msl.substring(0, mm.index).trim();
        var after = msl.substring(mm.index + rawP.length).trim();
  
        if (!before || before.length < 3) continue;
  
        matches.push({
          precio: precio,
          before: before,
          after: after
        });
      }
  
      if (matches.length === 0) continue;
  
      var last = matches[matches.length - 1];
  
      if (!last.precio || last.precio <= 0) continue;
  
      var unidad = msUnidad(last.after);
  
      msPush(last.before, last.precio, unidad);
    }
  }
  // ======= ALAMENIA (v21: layout Excel->PDF, nombre + precio + unidad en la misma linea) =======
  // El PDF nuevo lo generan desde Excel (Microsoft Excel LTSC), NO desde Canva.
  // Formato por renglon: "NOMBRE $ 9,900.00 UNIDAD" con precio en formato US (coma=miles, punto=decimal).
  // Se descartan los precios huerfanos (renglon que arranca con "$") porque el nombre
  // quedo en otra linea por el desorden de extraccion y no se puede atar de forma confiable.
  else if (pLow.indexOf("alamenia") !== -1) {
    proveedorMapeado = true;
  
    function alaParsePrice(s) {
      s = String(s).replace(/\$/g, '').replace(/\s/g, '');
      if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');          // US: 9,900.00
      else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // AR: 9.900,00
      else s = s.replace(',', '.');
      var n = parseFloat(s);
      return isNaN(n) ? null : Math.round(n);
    }
  
    // Renglones que NO son producto aunque tengan algun texto antes del "$"
    var alaSkipRe = /^(CALLE\b|DEPARTAMENTO\b|MIRTA\b|REPARTO\b|WHATSAPP|PRECIOS SUJETOS)/i;
    // NOMBRE $ PRECIO [UNIDAD]
    var alaRe = /^(.+?)\s+\$\s*([\d.,]+)(?:\s+(.+))?$/;
  
    var alaSeen = {};
    for (i = 0; i < rawLines.length; i++) {
      var alaL = rawLines[i].trim();
      if (!alaL || alaL.length < 4) continue;
      if (alaL.indexOf('$') === -1) continue;   // sin precio -> categoria o producto sin precio
      if (/^\$/.test(alaL)) continue;           // arranca con "$" -> precio huerfano, nombre en otra linea
  
      var alaM = alaL.match(alaRe);
      if (!alaM) continue;
  
      var alaNombre = alaM[1].trim().replace(/\s+/g, ' ');
      var alaPrecio = alaParsePrice(alaM[2]);
      var alaResto = (alaM[3] || '').trim();
  
      if (!alaPrecio || alaPrecio <= 0) continue;
      if (alaNombre.length < 3) continue;
      if (alaSkipRe.test(alaNombre)) continue;
  
      var alaUni = "kg"; // proveedor vende por kilo por defecto (ver pie de lista)
      if (/X\s*UNIDAD|UNID\b/i.test(alaResto)) alaUni = "un";
  
      var alaKey = alaNombre.toLowerCase();
      if (alaSeen[alaKey]) continue;
      alaSeen[alaKey] = true;
  
      products.push({ producto: alaNombre, precio: alaPrecio, unidad: alaUni, proveedor: proveedorDetectado });
    }
  }
  
  // ======= MAREE (layout Canva, listas paralelas nombre/precio) =======
  else if (pLow.indexOf("maree") !== -1) {
    proveedorMapeado = true;
  
    var maPriceLineRe = /^(\$[\d.,]+\s*)+\s*$/;
    var maSinPrecioRe = /^-+\s*-?\s*$|^-\s*$/;
  
    function maParsePrice(s) {
      s = String(s).replace(/\$/g, '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
      var n = parseFloat(s);
      return isNaN(n) ? null : Math.round(n);
    }
  
    var maTokens = [];
    for (var maI = 0; maI < rawLines.length; maI++) {
      var maL = rawLines[maI].trim();
      if (!maL) continue;
      if (/^(Lista\s+de\s+precios|PROVEEDOR09|Producto(\s+Precio.*)?|Precio\s+x\s+KG|\+IVA(\s+Final)?|Final)\s*$/i.test(maL)) continue;
      if (maPriceLineRe.test(maL)) {
        var maPriceRe = /\$([\d.,]+)/g;
        var maPrices = [];
        var maPm;
        while ((maPm = maPriceRe.exec(maL)) !== null) {
          var maPv = maParsePrice(maPm[1]);
          if (maPv && maPv > 0) maPrices.push(maPv);
        }
        if (maPrices.length > 0) maTokens.push({ t: 'price', prices: maPrices });
        continue;
      }
      if (maSinPrecioRe.test(maL)) { maTokens.push({ t: 'noprice' }); continue; }
      maTokens.push({ t: 'text', raw: maL });
    }
  
    var maMerged = [];
    for (var maTi = 0; maTi < maTokens.length; maTi++) {
      var maPrev = maMerged.length > 0 ? maMerged[maMerged.length - 1] : null;
      if (maTokens[maTi].t === 'price' && maPrev && maPrev.t === 'price') {
        maPrev.prices = maPrev.prices.concat(maTokens[maTi].prices);
      } else if (maTokens[maTi].t === 'noprice' && maPrev && maPrev.t === 'noprice') {
        continue;
      } else {
        maMerged.push(maTokens[maTi]);
      }
    }
  
    function maSplitNames(textLines) {
      var names = [];
      for (var k = 0; k < textLines.length; k++) {
        var t = textLines[k];
        if (k > 0 && /^[a-záéíóúüñ\(]/.test(t)) {
          names[names.length - 1] += ' ' + t;
        } else {
          names.push(t);
        }
      }
      return names.map(function(n) { return n.replace(/\s+/g, ' ').trim(); });
    }
  
    var maNombresLista = [];
    var maPrecioLista = [];
  
    var maMi = 0;
    while (maMi < maMerged.length) {
      var maTk = maMerged[maMi];
      if (maTk.t === 'text') {
        var maTb = [];
        while (maMi < maMerged.length && maMerged[maMi].t === 'text') {
          maTb.push(maMerged[maMi].raw);
          maMi++;
        }
        var maNs = maSplitNames(maTb);
        for (var maNi = 0; maNi < maNs.length; maNi++) maNombresLista.push(maNs[maNi]);
        continue;
      }
      if (maTk.t === 'price') {
        var maNPares = Math.floor(maTk.prices.length / 2);
        var maSobrante = maTk.prices.length % 2;
        for (var maPi = 0; maPi < maNPares; maPi++) {
          maPrecioLista.push({ tipo: 'price', valor: Math.min(maTk.prices[maPi * 2], maTk.prices[maPi * 2 + 1]) });
        }
        if (maSobrante > 0) {
          maPrecioLista.push({ tipo: 'price', valor: maTk.prices[maTk.prices.length - 1] });
        }
        maMi++;
        continue;
      }
      if (maTk.t === 'noprice') { maPrecioLista.push({ tipo: 'noprice' }); maMi++; continue; }
      maMi++;
    }
  
    var maSeen = {};
    var maLen = Math.min(maNombresLista.length, maPrecioLista.length);
    for (var maZ = 0; maZ < maLen; maZ++) {
      var maPp = maPrecioLista[maZ];
      if (maPp.tipo !== 'price') continue;
      var maNombre = (maNombresLista[maZ] || "").trim().replace(/\s+/g, ' ');
      if (!maNombre || maNombre.length < 3) continue;
      var maKey = maNombre.toLowerCase();
      if (maSeen[maKey]) continue;
      maSeen[maKey] = true;
      products.push({ producto: maNombre, precio: maPp.valor, unidad: "kg", proveedor: proveedorDetectado });
    }
  }
  
  // ======= GOLOMAX =======
  else if (pLow.indexOf("golom") !== -1) {
    proveedorMapeado = true;
    var goloCodeRe = /^\d{5,8}$/;
    var goloPriceRe = /^\$\s*([\d.,]+)$/;
    var goloSkipRe = /^(Lista|Fecha|DESCUENTO|ALFAJORES|ALMACEN|ACEITE,|CONSERVAS|DULCES|ESPECIAS|FIDEOS|HARINAS|INFUSIONES|BEBIDAS|CHOCOLATES|GALLETITAS|GOLOSINAS|SNACKS|LIMPIEZA|PERFUMERIA|KIOSCO)/i;
    var goloSingleRe = /^\d{5,8}\s+(.+?)\s+\$([\d.,]+)\s*$/;
    for (i = 0; i < rawLines.length; i++) {
      var gl = rawLines[i].trim();
      if (!gl || gl.length < 5) continue;
      var singleMatch = gl.match(goloSingleRe);
      if (singleMatch) {
        var nombreG = singleMatch[1].trim();
        if (goloSkipRe.test(nombreG) || nombreG.length < 3) continue;
        var pG = parsePrice(singleMatch[2]);
        if (pG && pG > 0) products.push({ producto: nombreG, precio: pG, unidad: "un", proveedor: "Golomax" });
        continue;
      }
      if (goloCodeRe.test(gl)) {
        var nameIdx = -1;
        for (var j = i + 1; j < Math.min(i + 4, rawLines.length); j++) {
          var nl = rawLines[j].trim();
          if (nl && !goloCodeRe.test(nl) && !goloPriceRe.test(nl)) { nameIdx = j; break; }
        }
        if (nameIdx === -1) continue;
        var nombreGol = rawLines[nameIdx].trim();
        var priceIdx = -1;
        for (var k = nameIdx + 1; k < Math.min(nameIdx + 3, rawLines.length); k++) {
          if (goloPriceRe.test(rawLines[k].trim())) { priceIdx = k; break; }
        }
        if (priceIdx === -1) continue;
        var priceMatch = rawLines[priceIdx].trim().match(goloPriceRe);
        if (!priceMatch) continue;
        var pGol = parsePrice(priceMatch[1]);
        if (pGol && pGol > 0 && !goloSkipRe.test(nombreGol) && nombreGol.length > 3) {
          products.push({ producto: nombreGol.replace(/\s*\(\s*$/, '').trim(), precio: pGol, unidad: "un", proveedor: "Golomax" });
          i = priceIdx;
        }
      }
    }
  }
  
  // ======= LA MESON =======
  else if (pLow.indexOf("meson") !== -1) {
    proveedorMapeado = true;
    var lmLineRe = /^(.+?)\s+(kg\.?|Unidad|uni|lts)\s+(\d[\d.,]*)\s*$/i;
    var lmSkipRe = /^(HOJA\s+\d|QUESOS\s|de\s+venta|Lacteos|QUESOS\s+ESPECIALES|Vaca\s*$|Cabra\s*$|Oveja\s*$|Buffala\s*$|MUZZARELA?\s+FRESCA|FIAMBRES|ARYTZA|MAYONESA\s+ARYTZA|OLIVA\s+ILUSTRE|ESTANCIA|Los precios|PEDIDOS|El peso|Condicion|PRECIOS\s+SUJETOS|LA\s+MESON|Presentacion|LOS\s+PRECIOS)/i;
    for (i = 0; i < lines.length; i++) {
      var lmLine = lines[i].trim();
      if (!lmLine || lmLine.length < 8) continue;
      lmLine = lmLine.replace(/^>\s*/, '');
      if (lmSkipRe.test(lmLine)) continue;
      var lmM = lmLine.match(lmLineRe);
      if (!lmM) continue;
      var lmFull = lmM[1].trim();
      var lmUnidad = lmM[2].toLowerCase().replace('.', '');
      var lmPrecio = parseFloat(lmM[3]);
      if (isNaN(lmPrecio) || lmPrecio <= 0 || lmFull.length < 3) continue;
      products.push({ producto: lmFull, precio: Math.round(lmPrecio), unidad: lmUnidad, proveedor: "La Meson" });
    }
  }
  
  // ======= SAS =======
  // v7 - layout 2 columnas (izq/der) en cada renglón del texto extraído.
  //   - Detecta la unidad (CANT) aunque venga PEGADA al kg/nombre (kgCAJON,
  //     PUERROPAQ, HUEVOMAPLE) -> sin \b, validando que NO venga pegada a un
  //     dígito para no confundir 24PAQ / 48PAQ (que son parte del nombre).
  //   - Reconstruye la variedad cuando quedó sin su CANT en la línea siguiente
  //     (ej. "AJO MEDIANO 6 kg" + "RISTRA $25.000,00 ...").
  //   - Un producto por CADA unidad del renglón; precio = primer $ después de la
  //     unidad hasta la siguiente unidad. Descarta los que no tienen precio.
  //   - Autodetecta formato de precio AR (12.000,00) y US (12,000.00).
  else if (pLow.indexOf("sas") !== -1) {
    proveedorMapeado = true;
  
    var seenSas = {};
    var sasUnidades = "(?:CAJON|CAJÓN|CAJA|BOLSA|JAULA|RISTRA|MAPLE|BIDON|BIDÓN|PAQ|KILO|UNI)";
  
    // PASO 1: si una línea NO tiene "$" y la siguiente ARRANCA con una unidad, unirlas.
    var sasRaw = String(inputText || "").split("\n");
    var sasJoined = [];
    var sasStartsUnitRe = new RegExp("^\\s*" + sasUnidades + "\\b", "i");
    var sk = 0;
    while (sk < sasRaw.length) {
      var sasCur = String(sasRaw[sk] || "").trim();
      if (!sasCur) { sk++; continue; }
      if (sasCur.indexOf("$") === -1 && sk + 1 < sasRaw.length) {
        var sasNxt = String(sasRaw[sk + 1] || "").trim();
        if (sasStartsUnitRe.test(sasNxt)) { sasJoined.push(sasCur + " " + sasNxt); sk += 2; continue; }
      }
      sasJoined.push(sasCur); sk++;
    }
  
    var sasSkipRe = /^(VARIEDAD|CANT\s+PRECIO|NAVE\s+\d|VISITANOS|LOS\s+PRECIOS|LOS\s+KILOS|DISTRIBUIDORA|FRANCISCO|HACE\s+TU\s+PEDIDO|11-\d|GISTICA|EMANDA|VENTAS\s+POR\s+MAYOR)/i;
  
    // unidad seguida de espacio/$/fin (el chequeo "no pegada a dígito" va abajo con el char previo)
    var sasUnitTokenRe = new RegExp(sasUnidades + "(?=\\s|\\$|$)", "g");
    var sasPrecioRe = /\$\s*([\d.,]+)/;
    var sasGrRe = /^\s*\d+\s*GR\b/i;
  
    function sasParsePrecio(p) {
      if (!p) return null;
      var s = String(p).replace(/\$/g, "").replace(/\s/g, "").trim();
      if (!s) return null;
      var hasDot = s.indexOf(".") !== -1, hasComma = s.indexOf(",") !== -1;
      if (hasDot && hasComma) {
        if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
        else s = s.replace(/,/g, "");
      } else if (hasComma) {
        if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, ""); else s = s.replace(",", ".");
      } else if (hasDot) {
        if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
      }
      var v = parseFloat(s);
      return isNaN(v) ? null : Math.round(v);
    }
  
    function sasLimpiarNombre(s) {
      s = String(s || "");
      s = s.replace(sasGrRe, "");                 // saca "250 GR" del arranque (HONGOS / SMITH ELEGIDA)
      s = s.replace(/^[\s$.,;:|-]+/, "");
      s = s.replace(/[\s$.,;:|-]+$/, "");
      s = s.replace(/\s{2,}/g, " ").trim();
      return s;
    }
    function sasNormUnidad(u) {
      u = String(u || "").toLowerCase().trim()
        .replace(/[áéíóúü]/g, function (c) { return { "á": "a", "é": "e", "í": "i", "ó": "o", "ú": "u", "ü": "u" }[c]; });
      if (u === "cajon") return "cajon";
      if (u === "bidon") return "bidon";
      if (u === "kilo") return "kg";
      return u;
    }
    function sasPush(nombre, unidad, precio) {
      if (precio == null || precio <= 0) return;
      nombre = sasLimpiarNombre(nombre);
      if (!nombre || nombre.length < 3) return;
      var uf = sasNormUnidad(unidad);
      var key = (nombre + "|" + uf + "|" + precio).toLowerCase();
      if (seenSas[key]) return;
      seenSas[key] = true;
      products.push({ producto: nombre, precio: precio, unidad: uf, proveedor: "SAS" });
    }
  
    for (i = 0; i < sasJoined.length; i++) {
      var sLine = String(sasJoined[i] || "").trim();
      if (!sLine || sasSkipRe.test(sLine)) continue;
  
      var sasUnits = [];
      var sm;
      sasUnitTokenRe.lastIndex = 0;
      while ((sm = sasUnitTokenRe.exec(sLine)) !== null) {
        var prevChar = sm.index > 0 ? sLine.charAt(sm.index - 1) : " ";
        if (/[0-9]/.test(prevChar)) continue;       // 24PAQ / 48PAQ -> es nombre, no CANT
        sasUnits.push({ start: sm.index, end: sm.index + sm[0].length, text: sm[0] });
      }
      if (sasUnits.length === 0) continue;
  
      var prevEnd = 0;
      for (var su = 0; su < sasUnits.length; su++) {
        var uStart = sasUnits[su].start, uEnd = sasUnits[su].end, uText = sasUnits[su].text;
        var nombreRaw = sLine.substring(prevEnd, uStart);
        var nextStart = (su + 1 < sasUnits.length) ? sasUnits[su + 1].start : sLine.length;
        var chunkP = sLine.substring(uEnd, nextStart);
        var mP = chunkP.match(sasPrecioRe);
        var precio = null, newPrevEnd;
        if (mP) { precio = sasParsePrecio(mP[1]); newPrevEnd = uEnd + mP.index + mP[0].length; }
        else newPrevEnd = uEnd;
        sasPush(nombreRaw, uText, precio);          // si precio es null -> sasPush lo descarta
        prevEnd = newPrevEnd;
      }
    }
  }
  
  // ======= GOCHISO =======
  else if (pLow.indexOf("gochiso") !== -1 || pLow.indexOf("goshiso") !== -1) {
    proveedorMapeado = true;
    var gocRe = /^([A-Z][A-Z0-9\-]+)\s+(.+?)\s+\$\s*([\d.,]+)\s*$/;
    var gocSkipRe = /^(CODIGO\s|LOS\s+PRECIOS|RENT\s+PRODUCTOS|Precios\s+sujetos)/i;
    var seenGoc = {};
  
    for (i = 0; i < lines.length; i++) {
      var gocLine = lines[i].trim();
      if (!gocLine || gocLine.length < 8) continue;
      if (gocSkipRe.test(gocLine)) continue;
      if (gocLine.indexOf('$') === -1) continue;
  
      var mGoc = gocLine.match(gocRe);
      if (!mGoc) continue;
  
      var gocCodigo = mGoc[1].trim();
      var gocNombre = mGoc[2].trim().replace(/\.\s*$/, '');
      var gocPrecio = parsePrice(mGoc[3]);
  
      if (!gocPrecio || gocPrecio <= 0 || gocNombre.length < 3) continue;
  
      var gocKey = gocCodigo.toLowerCase();
      if (seenGoc[gocKey]) continue;
      seenGoc[gocKey] = true;
  
      products.push({
        producto: gocCodigo + " " + gocNombre,
        precio: gocPrecio,
        unidad: "un",
        proveedor: "Gochiso"
      });
    }
  }
  
  // ======= SI EL PARSER ESPECIFICO FUNCIONÓ =======
  if (products.length > 0) {
    return products.map(function(p) {
  
      p.fallback = false;
      p.Precio = p.precio;
      p.Proveedor = p.proveedor;
      p.parser = "especifico";
  
      // === MARCADORES DE VERSIÓN (temporales, borrables) ===
      // Sirven para confirmar en n8n que corre ESTA versión y no una cacheada.
      p.code_ver = "v30";
      p.sas_ver = "v7";
  
      // =========================================
      // PRESERVAR METADATA ORIGINAL
      // =========================================
  
      p.archivo_subido_id =
        input.archivo_subido_id ||
        input.file_id ||
        input.telegram_file_id ||
        null;
  
      p.file_name_original =
        input.file_name_original ||
        fileNameOriginal ||
        "";
  
      p.file_name =
        input.file_name ||
        fileNameOriginal ||
        "";
  
      p.mime_type =
        input.mime_type ||
        "";
  
      p.proveedor_id =
        input.proveedor_id ||
        null;
  
      p.proveedor_origen =
        input.proveedor_origen ||
        "";
  
      p.ext =
        input.ext ||
        "";
  
      p.tipo_archivo =
        input.tipo_archivo ||
        "pdf";
  
      return { json: p };
    });
  }
  
  // ======= SI FALLA LO ESPECIFICO -> GEMINI (UN SOLO ITEM, SIN CHUNKS) =======
  var cleanLines = [];
  for (i = 0; i < lines.length; i++) {
    line = lines[i].trim();
    if (!line || line.length < 3) continue;
    if (/^(https?:|www\.|tel:|fax:|email:|@|whatsapp)/i.test(line)) continue;
    cleanLines.push(line);
  }
  
  var textoCompleto = cleanLines.join("\n");
  
  var genericProducts = genericParseByPrice(lines, proveedorDetectado);
  var genericPreview = genericProducts.slice(0, 50);
  
  return [{
    json: {
      text: "LISTA DE PRECIOS - " + proveedorDetectado + "\n\n" + textoCompleto,
      proveedor: proveedorDetectado,
      fallback: true,
      chunk: 1,
      totalChunks: 1,
      file_name_original: fileNameOriginal,
      tipo_archivo: tipoArchivo,
      generic_preview: genericPreview,
      motivo_fallback: "sin_resultados_parser_especifico",
      code_ver: "v30"
    }
  }];
