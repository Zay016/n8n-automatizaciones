// Nodo n8n: Parse Code
// Flujo: Registro de ventas por correo
// Nombres de locales y proveedores anonimizados.

function parseMonto(str){
  let s=String(str).replace(/[^\d.,]/g,''); if(!s) return null;
  const P=s.includes('.'),C=s.includes(',');
  if(P&&C){ if(s.lastIndexOf(',')>s.lastIndexOf('.')) s=s.replace(/\./g,'').replace(',','.'); else s=s.replace(/,/g,''); }
  else if(C){ const p=s.split(','); s=(p.length===2&&p[1].length===2)?p[0]+'.'+p[1]:s.replace(/,/g,''); }
  else if(P){ const p=s.split('.'); s=(p.length===2&&p[1].length===2)?p[0]+'.'+p[1]:s.replace(/\./g,''); }
  const n=Number(s); return isNaN(n)?null:n;
}
function formatPesos(n){ if(n===null||n===undefined||isNaN(Number(n)))return''; const s=Math.round(Math.abs(Number(n))).toString(); return (Number(n)<0?'-$':'$')+s.replace(/\B(?=(\d{3})+(?!\d))/g,'.'); }
function fechaPartes(f){
  const m=String(f||'').match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if(!m) return { display:'', iso:null };
  let d=m[1].padStart(2,'0'), mo=m[2].padStart(2,'0'), y=m[3];
  if(y.length===2) y='20'+y; else if(y.length===3) y='2'+y;
  return { display: d+'/'+mo+'/'+y, iso: y+'-'+mo+'-'+d };
}
// Fuerza el local a la lista oficial (no depende de que la IA acierte)
const OFICIALES = ["Local 01 Centro","Local 02 Recoleta","Local 03 Palermo","Local 04 Oeste","Local 05","Local 06 Este","Local 07 Norte","Local 08 Norte","Local 09 Sur","Local 10 Centro"];
function norm(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }
function canonLocal(raw){
  const n = norm(raw);
  if(!n) return '';
  for(const o of OFICIALES){ if(norm(o)===n) return o; }
  if(n.includes('Local 10')) return 'Local 10 Centro';
  if(n.includes('Local 09')) return 'Local 09 Sur';
  if(n.includes('Local 07')) return 'Local 07 Norte';
  if(n.includes('local 08')) return 'Local 08 Norte';
  if(n.includes('Local 04 Oeste')||n.includes('LOCAL 04 DEL OESTE')) return 'Local 04 Oeste';
  if(n.includes('local 06')) return 'Local 06 Este';
  if(n.includes('Local 05')) return 'Local 05';
  if(n.includes('Local 02')&&n.includes('polo')) return 'Local 03 Palermo';
  if(n.includes('Local 02')) return 'Local 02 Recoleta';
  if(n.includes('Local 01 Centro')) return 'Local 01 Centro';
  return String(raw||'').trim();
}

const prepAll=$('Code in JavaScript').all();
const respAll=$input.all();
const out=[];
for(let i=0;i<respAll.length;i++){
  const prep=(prepAll[i]&&prepAll[i].json)||{};
  const r=(respAll[i]&&respAll[i].json)||{};
  let texto=''; try{ texto=r?.candidates?.[0]?.content?.parts?.[0]?.text||''; }catch(e){}
  let data={}; try{ data=JSON.parse(String(texto).replace(/```json/gi,'').replace(/```/g,'').trim()); }catch(e){ data={}; }

  // MONTO: prioridad al del ASUNTO
  let montoNum=null;
  const mAsunto=String(prep._asunto||'').match(/\$\s*([\d.,]+)/);
  if(mAsunto) montoNum=parseMonto(mAsunto[1]);
  if(montoNum===null||isNaN(montoNum)){ montoNum=(data.monto!==null&&data.monto!==undefined&&data.monto!=='')?Number(data.monto):null; }
  if(montoNum===null||isNaN(montoNum)){
    const t=prep._texto||'';
    const mm=t.match(/(total de ventas|venta bruta|venta total)[^\d]{0,15}([\d.,]+)/i)||t.match(/\$\s*([\d.,]+)/);
    if(mm) montoNum=parseMonto(mm[2]||mm[1]);
  }

  // FECHA
  let fechaRaw=String(data.fecha||'').trim();
  if(!fechaRaw){ const t=prep._texto||''; const fm=t.match(/(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})/); if(fm) fechaRaw=fm[1]; }

  if(data.es_venta===false) continue;
  if(montoNum===null||isNaN(montoNum)) continue;

  const fMail=fechaPartes(prep._fechaMail);
  const fVenta=fechaPartes(fechaRaw);
  const hora=String(prep._horaMail||'').trim();
  const horaSql=/^\d{1,2}:\d{2}$/.test(hora)?hora+':00':(hora||null);
  const local=canonLocal(data.local);

  out.push({ json: {
    'Fecha mail': fMail.display,
    'Hora mail': hora,
    'Local': local,
    'Monto': formatPesos(montoNum),
    'Fecha venta': fVenta.display,
    'Asunto': prep._asunto||'',
    fecha_mail_sql: fMail.iso,
    hora_mail_sql: horaSql,
    monto_num: montoNum,
    fecha_venta_sql: fVenta.iso,
    asunto_sql: String(prep._asunto||'').slice(0,500),
  }});
}
return out;
