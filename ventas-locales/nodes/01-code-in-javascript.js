// Nodo n8n: Code in JavaScript
// Flujo: Registro de ventas por correo
// Nombres de locales y proveedores anonimizados.

  const LOCALES = [
    "Local 01 Centro","Local 02 Recoleta","Local 03 Palermo","Local 04 Oeste","Local 05",
    "Local 06 Este","Local 07 Norte","Local 08 Norte","Local 09 Sur","Local 10 Centro"
  ];
  function pick(o,k){ for(const x of k){ if(o && o[x]!==undefined && o[x]!==null && o[x]!=='') return o[x]; } return ''; }
  function limpiar(t){ return String(t||'').replace(/\r/g,'').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim(); }
  
  const out = [];
  for (const item of $input.all()) {
    const j = item.json;
    const subject = pick(j,['subject','Subject']);
    const from = pick(j,['from','From']);
    let cuerpo = j.textPlain || '';
    if (!cuerpo && j.textHtml) cuerpo = String(j.textHtml).replace(/<[^>]+>/g,' ');
    cuerpo = limpiar(cuerpo).slice(0,4000);
    const correo = 'ASUNTO: '+subject+'\nDE: '+from+'\n\nCUERPO:\n'+cuerpo;
    const rawDate = pick(j,['date','Date']);
    const dt = DateTime.fromJSDate(new Date(rawDate)).setZone('America/Argentina/Buenos_Aires');
    const prompt =
  'Sos un asistente que lee correos de cierre de caja o ventas de locales gastronomicos. Te paso un correo. Devolve UNICAMENTE un JSON valido, sin texto extra ni bloques de codigo, con:\n'+
  '- "es_venta": true si informa venta/cierre de caja de un local; false si es otra cosa.\n'+
  '- "local": DEBE ser EXACTAMENTE uno de esta lista oficial (respetando mayusculas, minusculas y tildes): '+LOCALES.join('; ')+'. '+
  'Elegi el que corresponda por asunto, remitente o cuerpo. Pistas de equivalencia: "comedor local 09"/"local 09 comedor" -> Local 09 Sur; "L08.NORTE"/"Local 08 Wilson Norte" -> Local 08 Norte; "LOCAL 07 DEL NORTE" -> Local 07 Norte; "Local 10"/"Local 10 Centro Madero" -> Local 10 Centro; "LOCAL 06 7070" -> Local 06 Este; "Local 03 Palermo"/"local 03 palermo bar" -> Local 03 Palermo; "Local 04 Oeste"/"LOCAL 04 DEL OESTE" -> Local 04 Oeste. Si ninguno corresponde con seguridad, devolve "".\n'+
  '- "monto": monto TOTAL de la venta como numero entero en pesos, sin simbolos ni separadores; si no, null.\n'+
  '- "fecha": fecha de la venta DD/MM/AAAA; si no, "".\n\nCORREO:\n'+correo;
    out.push({ json: {
      _fechaMail: dt.isValid ? dt.toFormat('dd/MM/yyyy') : '',
      _horaMail:  dt.isValid ? dt.toFormat('HH:mm') : '',
      _asunto: limpiar(subject),
      _texto: correo,
      geminiBody: { contents: [{ parts: [{ text: prompt }] }] },
    }});
  }
  return out;
