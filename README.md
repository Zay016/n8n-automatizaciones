# Automatizaciones en n8n

Dos flujos de automatización que corren **en producción** en una empresa gastronómica de
Buenos Aires. Reemplazan tareas de carga manual que antes ocupaban varias horas por semana:
la normalización de las listas de precios de los proveedores y el registro diario de las
ventas de cada local.

En este repositorio están el export del flujo y —más importante— **el JavaScript de cada
nodo Code extraído a archivos legibles**, que es donde está el trabajo real: unas
140.000 líneas de caracteres de parsers, normalización y validación.

> ⚠️ **Datos anonimizados.** Las claves de API fueron reemplazadas por placeholders y los
> nombres de locales y proveedores por genéricos (`Local 01`, `Proveedor 01`…). Las
> variantes de escritura se mantuvieron como variantes distintas para que se siga viendo
> cómo el código resuelve alias hacia un nombre canónico.

---

## 1. Listas de precios de proveedores

📁 [`listas-de-precios/`](listas-de-precios/)

Los proveedores mandan su lista de precios cada uno a su manera: un Excel con encabezados
propios, un PDF, o directamente una foto sacada con el celular. El flujo recibe cualquiera
de esos formatos y devuelve **un JSON normalizado** de productos, unidades y precios.

**Flujo:** 33 nodos · 14 de ellos son nodos Code escritos a mano.

```
Webhook / Telegram
        │
        ▼
  Resolver proveedor  ──►  Switch por proveedor
        │
        ├── Excel  ──►  parser dedicado por proveedor
        ├── PDF    ──►  extracción de texto + parser
        └── Imagen ──►  Mistral OCR ──► Gemini ──► OpenAI   (cadena de respaldo)
                                │
                                ▼
                    Quitar IVA y descuento
                                │
                                ▼
                       Validar mínimos  ──►  JSON normalizado
```

**Lo que resuelve:**

- **Un parser por proveedor** en vez de una única heurística: cada lista tiene su forma
  (bloques lado a lado, unidad embebida en el nombre, columnas sin encabezado) y cada una
  tiene su función. El ruteo lo hace un `Switch`.
- **La IA es el último recurso, no el primero.** Si el formato es estructurado se parsea
  con código, que es determinístico y gratis. Los modelos entran solo para lo que no
  se puede parsear, y en cadena: si Mistral OCR falla, va a Gemini; si Gemini falla, a OpenAI.
- **Formato numérico argentino.** `$3.263,16` con el punto como separador de miles y la
  coma como decimal. Parsearlo con la lógica anglosajona convertía ese precio en `3.26`
  — un bug real que está corregido y documentado en el historial de versiones del código.
- **Validación antes de cargar.** `Validar_Minimo.js` descarta extracciones incompletas
  para que una lista mal leída no entre al sistema.

**Nodos destacados:**

| Archivo | Qué hace |
|---|---|
| [`01-procesar-excel.js`](listas-de-precios/nodes/01-procesar-excel.js) | Switch de parsers por proveedor para archivos Excel |
| [`05-procesar-pdf.js`](listas-de-precios/nodes/05-procesar-pdf.js) | Extracción y parseo de listas en PDF |
| [`10-parsea-imagenes.js`](listas-de-precios/nodes/10-parsea-imagenes.js) | Armado del OCR y parseo del resultado |
| [`31-quitar-iva-y-descuento.js`](listas-de-precios/nodes/31-quitar-iva-y-descuento.js) | Normalización de precios a valor neto |
| [`32-validar-minimo-js.js`](listas-de-precios/nodes/32-validar-minimo-js.js) | Control de calidad del resultado |

---

## 2. Registro de ventas por correo

📁 [`ventas-locales/`](ventas-locales/)

Cada local manda por mail su cierre de caja, cada uno con su formato y su forma de
escribir el nombre del local. El flujo los lee, los interpreta y los registra.

```
Email Trigger (IMAP)
        │
        ▼
  Armado del prompt  ──►  Gemini  ──►  Parseo y normalización
                                              │
                                    ┌─────────┴─────────┐
                                    ▼                   ▼
                               MySQL              Google Sheets
                            (histórico)         (consulta diaria)
```

**Lo que resuelve:**

- **No depender de que el modelo acierte.** El modelo propone el nombre del local, pero
  después una función `canonLocal()` lo fuerza contra la lista oficial por reglas de
  equivalencia. Si el modelo devuelve una variante rara, el código la corrige igual.
- **El monto se busca en cascada:** primero en el asunto del mail (que es donde suele
  estar limpio), después en lo que devolvió el modelo, y por último con una expresión
  regular sobre el cuerpo. El primero que da un número válido gana.
- **Fechas y zona horaria** con Luxon, en `America/Argentina/Buenos_Aires`, distinguiendo
  la fecha del mail de la fecha de la venta (no siempre coinciden).
- **Persistencia dual:** MySQL para el análisis histórico y Google Sheets para que el
  equipo lo consulte sin saber SQL.

| Archivo | Qué hace |
|---|---|
| [`01-code-in-javascript.js`](ventas-locales/nodes/01-code-in-javascript.js) | Limpieza del mail y armado del prompt |
| [`03-parse-code.js`](ventas-locales/nodes/03-parse-code.js) | Parseo de montos y fechas, canonización de locales |

---

## Cómo importar los flujos

1. En n8n: **Workflows → Import from File** y elegir el `workflow.json`.
2. Reemplazar los placeholders `YOUR_GEMINI_API_KEY`, `YOUR_GOOGLE_SHEET_ID` y
   `REEMPLAZAR_POR_TU_CREDENCIAL` por credenciales propias.
3. Las claves de API **no deberían ir en la URL del nodo**: conviene cargarlas como
   credencial de n8n.

## Stack

`n8n` · `JavaScript (ES6)` · `MySQL` · `Google Sheets API` · `IMAP` · `Webhooks` ·
`APIs REST` · `Google Gemini` · `OpenAI` · `Mistral OCR` · `Luxon`

---

Hecho por [Zaylene Gascón](https://github.com/Zay016).
