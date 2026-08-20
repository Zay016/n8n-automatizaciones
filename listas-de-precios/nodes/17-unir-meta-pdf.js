// Nodo n8n: Unir Meta PDF
// Flujo: Listas de precios de proveedores
// Nombres de locales y proveedores anonimizados.

const extraido = $input.first().json;
const meta = $('Resolver Proveedor').first().json;

return [{
  json: {
    ...extraido,
    proveedor: meta.proveedor || "Desconocido",
    proveedor_origen: meta.proveedor_origen || "",
    file_name: meta.file_name || "",
    file_name_original: meta.file_name_original || "",
    mime_type: meta.mime_type || "",
    ext: meta.ext || "",
    tipo_archivo: meta.tipo_archivo || ""
  }
}];
