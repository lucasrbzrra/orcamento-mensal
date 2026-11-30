import {cents,monthKey,monthLabel,normalize,typeForExpense} from './model.mjs'

const monthNames=Array.from({length:12},(_,i)=>normalize(monthLabel(`2000-${String(i+1).padStart(2,'0')}`).split(' de ')[0]))
const value=(sheet,row,column)=>{
  const v=sheet.getCell(row,column).value
  if(v&&typeof v==='object'&&('formula' in v||'sharedFormula' in v))return v.result
  if(v&&typeof v==='object'&&Array.isArray(v.richText))return v.richText.map(item=>item.text).join('')
  return v
}
const text=v=>typeof v==='string'?v.trim():''
const key=v=>normalize(text(v)).replace(/\s+/g,' ')
const hasValue=v=>v!==null&&v!==undefined&&v!==''
const amount=(v,label,{optional=false,negative=false}={})=>{
  if(!hasValue(v)&&optional)return null
  if(typeof v!=='number'||!Number.isFinite(v)||(!negative&&v<0)||Math.abs(v)>99999999.99)throw new Error(`${label}: informe um valor numérico válido.`)
  return cents(v)
}

function parseMonth(input) {
  if(input instanceof Date){
    const result=input.toISOString().slice(0,7)
    return monthKey(result)?result:null
  }
  const label=key(input)
  const numeric=label.match(/\b(\d{4}-\d{2})\b/)
  if(numeric&&monthKey(numeric[1]))return numeric[1]
  for(const [index,name] of monthNames.entries()){
    const found=label.match(new RegExp(`\\b${name}\\s+(?:de\\s+)?(\\d{4})\\b`))
    if(found){
      const result=`${found[1]}-${String(index+1).padStart(2,'0')}`
      if(monthKey(result))return result
    }
  }
  return null
}

function priority(input,label) {
  const v=key(input)
  if(!v||v==='sem prioridade')return ''
  const priorities={obrigatorio:'required',importante:'important',dispensavel:'optional'}
  if(!Object.hasOwn(priorities,v))throw new Error(`${label}: prioridade inválida.`)
  return priorities[v]
}

function parseStandard(summary,detail) {
  if(key(value(detail,1,1))!=='despesa'||key(value(detail,1,6))!=='valor previsto')throw new Error('A aba Despesas deve seguir as colunas do template.')
  const balance=amount(value(summary,2,2),'Resumo, saldo inicial',{negative:true})
  const openingCredit=amount(value(summary,3,2),'Resumo, recebido do mês anterior',{optional:true})??0
  const expenses=[]
  detail.eachRow((_,r)=>{
    if(r===1)return
    const name=text(value(detail,r,1))
    if(!name){
      if([2,3,4,5,6,7].some(col=>hasValue(value(detail,r,col))))throw new Error(`Despesas, linha ${r}: informe o nome.`)
      return
    }
    const label=`Despesas, linha ${r}`
    const typeKey=key(value(detail,r,2))
    if(!['fixa','variavel'].includes(typeKey))throw new Error(`${label}: escolha Fixa ou Variável.`)
    const rawStatus=key(value(detail,r,5))
    const statuses={contabilizada:'regular','situacional prevista':'pending','situacional realizada':'paid'}
    if(rawStatus&&!Object.hasOwn(statuses,rawStatus))throw new Error(`${label}: escolha uma opção de contabilização do template.`)
    const status=rawStatus?statuses[rawStatus]:'regular'
    const planned=amount(value(detail,r,6),label)
    const paid=amount(value(detail,r,7),label,{optional:true})
    expenses.push({
      id:crypto.randomUUID(),name,type:status==='regular'&&typeKey==='fixa'?'fixed':'variable',
      theme:text(value(detail,r,3))||'Sem tema',priority:priority(value(detail,r,4),label),status,
      amount:status==='regular'?(paid??planned):planned,...(status==='paid'?{paidAmount:paid??planned}:{})
    })
  })
  const extra=amount(value(summary,9,2),'Resumo, aporte extra',{optional:true})
  const carry=amount(value(summary,10,2),'Resumo, separado para o mês seguinte',{optional:true})
  const choice=key(value(summary,4,1))==='destino da verba situacional'?key(value(summary,4,2)):''
  const destination=choice==='aporte extra'||extra>0?'extra':choice==='levar para o proximo mes'||carry>0?'carry':'keep'
  return {month:parseMonth(value(summary,1,2)),record:{balance,openingCredit,expenses,destination}}
}

function parseOriginal(sheet) {
  const labels=new Map()
  sheet.eachRow((_,row)=>{const label=key(value(sheet,row,1));if(label)labels.set(label,row)})
  const field=label=>labels.has(label)?value(sheet,labels.get(label),2):null
  const balance=amount(field('renda liquida em conta'),'Orçamento, renda líquida em conta',{negative:true})
  const openingCredit=amount(field('saldo recebido do mes anterior'),'Orçamento, saldo recebido',{optional:true})??0
  const first=[...labels].find(([label])=>label.startsWith('despesas d'))?.[1]
  const last=labels.get('total das despesas')
  if(!first||!last||first>=last)throw new Error('Não encontrei a tabela de despesas na aba Orçamento.')
  const expenses=[]
  for(let r=first+1;r<last;r++){
    const name=text(value(sheet,r,1))
    if(!name)continue
    const label=`Orçamento, linha ${r}`
    const planned=amount(value(sheet,r,2),label)
    const situational=key(value(sheet,r,7))==='situacional'
    const actual=amount(value(sheet,r,4),`${label}, pago em dinheiro`,{optional:true})
    const benefit=key(name).startsWith('supermercado')?field('vale-alimentacao (va)'):key(name).includes('elegiveis ao vr')?field('vale-refeicao (vr)'):value(sheet,r,3)
    const benefitLimit=amount(benefit,label,{optional:true})??0
    const realized=amount(value(sheet,r,8),label,{optional:true})
    const cashPlan=Math.max(0,planned-benefitLimit)
    const paid=actual??Math.max(0,(realized??(situational?0:planned))-benefitLimit)
    const status=situational?(realized===null?'pending':'paid'):'regular'
    if(!paid&&!cashPlan)continue
    expenses.push({id:crypto.randomUUID(),name,amount:status==='regular'?paid:cashPlan,
      type:situational?'variable':typeForExpense(name),priority:priority(value(sheet,r,5),label),status,
      ...(status==='paid'?{paidAmount:paid}:{})})
  }
  const reserves=labels.get('reservas de emergencia'),totalReserves=labels.get('total guardado no mes')
  if(reserves&&totalReserves>reserves){
    for(let r=reserves+1;r<totalReserves;r++){
      const name=text(value(sheet,r,1)),entry=amount(value(sheet,r,2),`Orçamento, linha ${r}`,{optional:true})
      if(name&&entry>0)expenses.push({id:crypto.randomUUID(),name,amount:entry,type:'fixed',theme:'Reservas',priority:priority(value(sheet,r,5),name)||'important',status:'regular'})
    }
  }
  const choice=key(field('destino da verba situacional livre'))
  const destination=choice==='aporte extra'?'extra':choice==='levar para o proximo mes'?'carry':'keep'
  return {month:parseMonth(value(sheet,2,1)),record:{balance,openingCredit,expenses,destination}}
}

async function normalizeSpreadsheetXml(buffer) {
  const {unzipSync,zipSync,strFromU8,strToU8}=await import('fflate')
  const files=unzipSync(buffer instanceof Uint8Array?buffer:new Uint8Array(buffer))
  const workbookXml=files['xl/workbook.xml']
  const prefix=workbookXml&&strFromU8(workbookXml).match(/<([\w]+):workbook\b/)?.[1]
  if(!prefix)throw new Error('Formato de XML incompatível.')
  const tagPrefix=new RegExp(`<(\\/?)${prefix}:`,'g')
  for(const [name,content] of Object.entries(files)){
    if(name.startsWith('xl/')&&name.endsWith('.xml'))files[name]=strToU8(strFromU8(content).replace(tagPrefix,'<$1'))
  }
  const relPath='xl/_rels/workbook.xml.rels'
  if(files[relPath])files[relPath]=strToU8(strFromU8(files[relPath]).replaceAll('Target="/xl/','Target="'))
  return zipSync(files,{level:0})
}

export async function readMonthWorkbook(buffer) {
  const {default:ExcelJS}=await import('exceljs')
  let workbook=new ExcelJS.Workbook()
  try{await workbook.xlsx.load(buffer)}
  catch{
    workbook=new ExcelJS.Workbook()
    try{await workbook.xlsx.load(await normalizeSpreadsheetXml(buffer))}
    catch{throw new Error('Não consegui abrir o arquivo. Selecione uma planilha .xlsx válida.')}
  }
  const summary=workbook.getWorksheet('Resumo'),details=workbook.getWorksheet('Despesas')
  if(summary&&details)return parseStandard(summary,details)
  const original=workbook.getWorksheet('Orçamento')
  if(original)return parseOriginal(original)
  throw new Error('Use o template, a exportação do painel ou a planilha com a aba Orçamento.')
}
