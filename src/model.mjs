const currency = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'})
const monthFormat = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC',month:'long',year:'numeric'})
const shortMonthFormat = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC',month:'short',year:'2-digit'})
const dayFormat = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'})

export const currentMonth = () => dayFormat.format(new Date()).slice(0,7)
export const monthKey = value => typeof value==='string' && /^(19\d{2}|20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/.test(value)
export const money = cents => currency.format(cents/100)
export const cents = value => Math.round(Number(value)*100)
export const monthLabel = (month,short=false) => (short?shortMonthFormat:monthFormat).format(new Date(month+'-01T00:00:00Z'))
export const sum = items => items.reduce((total,item)=>total+item.amount,0)

export function shiftMonth(month, offset) {
  const [year,number]=month.split('-').map(Number)
  return new Date(Date.UTC(year,number-1+offset,1)).toISOString().slice(0,7)
}

export function getMonth(months, month) {
  if (months[month]) return months[month]
  const source=Object.keys(months).filter(key=>key<month).sort().at(-1)
  const prior=months[source]
  return {
    balance:prior?.balance??0,
    expenses:prior?.expenses.filter(row=>row.type==='fixed'&&expenseStatus(row)==='regular')??[],
    source:source??null
  }
}

const situationalNames=new Set(['Manutenção da casa','Refeições fora elegíveis ao VR','Limpeza e higiene','Saúde e farmácia','Lazer','Gastos pessoais','Móveis e eletrodomésticos','Outras despesas'])
const requiredNames=new Set(['Financiamento MCMV','Energia elétrica','Água e esgoto','Internet','Gás','Provisão mensal de IPTU','Celulares','Transporte','Supermercado (alimentos)'])
const importantNames=new Set(['Manutenção da casa','Limpeza e higiene','Saúde e farmácia','Psicóloga','Móveis e eletrodomésticos','Academia (casal)','Amortização extra do financiamento','Reserva de emergência PJ','Reserva de emergência CLT'])
const optionalNames=new Set(['Refeições fora elegíveis ao VR','Assinaturas','Lazer','Gastos pessoais','Outras despesas'])
export const expensePriority=row=>row.priority??(requiredNames.has(row.name)?'required':importantNames.has(row.name)?'important':optionalNames.has(row.name)?'optional':'')
export const expenseStatus=row=>row.status??(/^p[0-9]+$/.test(row.id)&&situationalNames.has(row.name)?'pending':'regular')
export const expenseValue=row=>expenseStatus(row)==='paid'?(row.paidAmount??row.amount):row.amount

export function results({balance,expenses,destination},incoming=0) {
  const realized=expenses.filter(row=>expenseStatus(row)!=='pending').map(row=>({...row,amount:expenseValue(row)}))
  const fixed=sum(realized.filter(row=>row.type==='fixed'))
  const variable=sum(realized.filter(row=>row.type==='variable'))
  const leftBefore=balance+incoming-fixed-variable
  const unused=expenses.reduce((total,row)=>{
    const status=expenseStatus(row)
    if (status==='pending') return total+row.amount
    if (status==='paid') return total+Math.max(0,row.amount-expenseValue(row))
    return total
  },0)
  const available=Math.min(unused,Math.max(0,leftBefore))
  const extra=destination==='extra'?available:0
  const carry=destination==='carry'?available:0
  const left=leftBefore-extra-carry
  const situationalInBalance=available-extra-carry
  return {fixed,variable,total:fixed+variable,left,realized,available,extra,carry,situationalInBalance,otherBalance:left-situationalInBalance}
}

export function monthlyLedger(months,selected) {
  const recorded={...months,[selected]:getMonth(months,selected)}
  const ledger=new Map()
  for (const month of Object.keys(recorded).sort()) {
    const incoming=ledger.get(shiftMonth(month,-1))?.carry??0
    const record=recorded[month]
    ledger.set(month,{month,balance:record.balance+incoming,incoming,expenses:record.expenses,...results(record,incoming)})
  }
  return ledger
}

const fixedNames=new Set(['Financiamento MCMV','Internet','Provisão mensal de IPTU','Celulares','Psicóloga','Assinaturas','Academia (casal)','Amortização extra do financiamento'])
function toExpense(row) {
  const type=row.kind==='reserve'||fixedNames.has(row.name)?'fixed':'variable'
  return {id:row.id,name:row.name,amount:row.amount,type}
}

export function importBudget(plan, entries, month) {
  const cashPlan=plan.filter(row=>row.account==='cash')
  const plannedBalance=sum(cashPlan.filter(row=>row.kind==='income'))
  const cashEntries=entries.filter(row=>row.account==='cash'&&monthKey(row.date?.slice(0,7)))
  if (!cashEntries.length) return {
    [month]:{balance:plannedBalance,expenses:cashPlan.filter(row=>row.kind!=='income'&&row.amount>0).map(toExpense),fromPlan:true}
  }
  const grouped=new Map()
  for (const row of cashEntries) {
    const key=row.date.slice(0,7)
    if (!grouped.has(key)) grouped.set(key,[])
    grouped.get(key).push(row)
  }
  const months={}
  let priorBalance=plannedBalance
  for (const key of [...grouped.keys()].sort()) {
    const rows=grouped.get(key)
    const incomes=rows.filter(row=>row.kind==='income')
    const balance=incomes.length?sum(incomes):priorBalance
    months[key]={balance,expenses:rows.filter(row=>row.kind!=='income').map(toExpense)}
    priorBalance=balance
  }
  return months
}

const themeByName = {
  'Moradia':['Financiamento MCMV','Energia elétrica','Água e esgoto','Internet','Gás','Provisão mensal de IPTU','Manutenção da casa','Móveis e eletrodomésticos','Amortização extra do financiamento'],
  'Alimentação':['Supermercado (alimentos)','Refeições fora elegíveis ao VR'],
  'Saúde':['Psicóloga','Saúde e farmácia','Academia (casal)'],
  'Transporte':['Transporte'],
  'Lazer e assinaturas':['Lazer','Assinaturas'],
  'Pessoal':['Celulares','Limpeza e higiene','Gastos pessoais'],
  'Reservas':['Reserva de emergência PJ','Reserva de emergência CLT']
}
export const suggestedThemes=Object.keys(themeByName)
const defaults=new Map(Object.entries(themeByName).flatMap(([theme,names])=>names.map(name=>[name,theme])))
export const noTheme='Sem tema'
export const normalize = text => text.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR')
export const expenseTheme = row => row.theme ?? defaults.get(row.name) ?? noTheme
export const typeLabels={fixed:'Fixa',variable:'Variável'}
export const priorityLabels={required:'Obrigatório',important:'Importante',optional:'Dispensável'}
export const priorityLevels=Object.entries(priorityLabels)
const priorityRank=new Map(priorityLevels.map(([key],index)=>[key,index]))
export const expenseColumns=[['name','Nome'],['type','Tipo'],['theme','Tema'],['priority','Prioridade'],['amount','Valor']]
const byText=new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true})

export function groupThemes(rows) {
  const groups=new Map()
  for(const row of rows) {
    const name=expenseTheme(row)
    const key=normalize(name)
    const previous=groups.get(key)
    groups.set(key,{key,name:previous?.name??name,amount:(previous?.amount??0)+row.amount})
  }
  return [...groups.values()].sort((a,b)=>b.amount-a.amount||byText.compare(a.name,b.name))
}

export function filterExpenses(rows,filters) {
  const query=normalize(filters.query)
  const min=filters.min===''?-Infinity:cents(filters.min)
  const max=filters.max===''?Infinity:cents(filters.max)
  return rows.filter(row=>
    normalize(row.name).includes(query)&&
    (!filters.type||row.type===filters.type)&&
    (!filters.priority||(filters.priority==='unset'?!priorityRank.has(expensePriority(row)):expensePriority(row)===filters.priority))&&
    (!filters.theme||normalize(expenseTheme(row))===filters.theme)&&
    expenseValue(row)>=min&&expenseValue(row)<=max
  )
}

export function sortExpenses(rows,sort) {
  const value=row=>sort.key==='theme'?expenseTheme(row):sort.key==='type'?typeLabels[row.type]:row[sort.key]
  const direction=sort.descending?-1:1
  return [...rows].sort((a,b)=>{
    if(sort.key==='priority') {
      const first=priorityRank.get(expensePriority(a)),second=priorityRank.get(expensePriority(b))
      if(first===undefined||second===undefined)return Number(first===undefined)-Number(second===undefined)
      return (first-second)*direction
    }
    return (sort.key==='amount'?expenseValue(a)-expenseValue(b):byText.compare(value(a),value(b)))*direction
  })
}

export function filterLedger(ledger,filters) {
  return new Map([...ledger].map(([month,row])=>{
    const expenses=filterExpenses(row.expenses,filters)
    const summary=results({balance:row.balance,expenses})
    return [month,{...row,expenses,...summary}]
  }))
}

export function historyRange(rows,start,end) {
  const byMonth=new Map(rows.map(row=>[row.month,row]))
  const selected=[]
  for(let month=start;month<=end;month=shiftMonth(month,1)) {
    selected.push(byMonth.get(month)??{month,balance:null,total:null,left:null})
  }
  return selected
}

export function variablesToImport(source,current) {
  const currentIds=new Set(current.map(row=>row.id))
  const matchKey=row=>JSON.stringify([normalize(row.name),normalize(expenseTheme(row))])
  const variables=source.filter(row=>row.type==='variable')
  const alreadyImported=new Set(variables.filter(row=>currentIds.has(row.id)).map(row=>row.id))
  const matches=new Map()
  for(const row of current) {
    if(row.type!=='variable'||alreadyImported.has(row.id))continue
    const key=matchKey(row)
    matches.set(key,(matches.get(key)??0)+1)
  }
  return variables.filter(row=>{
    if(alreadyImported.has(row.id))return false
    const key=matchKey(row)
    const count=matches.get(key)??0
    if(!count)return true
    matches.set(key,count-1)
    return false
  }).map(row=>({
    id:row.id,name:row.name,amount:row.amount,type:'variable',
    theme:expenseTheme(row),priority:expensePriority(row),status:'pending'
  }))
}
