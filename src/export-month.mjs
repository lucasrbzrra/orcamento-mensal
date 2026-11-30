import {expensePriority,expenseStatus,expenseTheme,expenseValue,monthLabel,priorityLabels,sortExpenses,typeLabels} from './model.mjs'

const currencyFormat='"R$" #,##0.00;-"R$" #,##0.00'
const statusLabels={regular:'Contabilizada',pending:'Situacional · prevista',paid:'Situacional · realizada'}
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function styleHeader(row) {
  row.height=24
  row.eachCell(cell=>{
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF292740'}}
    cell.font={bold:true,color:{argb:'FFFFFFFF'}}
    cell.alignment={vertical:'middle'}
  })
}

function addDetails(workbook) {
  const detail=workbook.addWorksheet('Despesas',{views:[{state:'frozen',ySplit:1,showGridLines:false}]})
  detail.columns=[
    {header:'Despesa',width:40},{header:'Tipo',width:16},{header:'Tema',width:26},
    {header:'Prioridade',width:19},{header:'Contabilização',width:28},
    {header:'Valor previsto',width:20},{header:'Valor contabilizado',width:23}
  ]
  styleHeader(detail.getRow(1))
  detail.getColumn(6).numFmt=currencyFormat
  detail.getColumn(7).numFmt=currencyFormat
  return detail
}

export async function buildMonthWorkbook(summary) {
  const {default:ExcelJS}=await import('exceljs')
  const workbook=new ExcelJS.Workbook()
  const {month,balance,incoming,total,fixed,variable,available,extra,carry,situationalInBalance,otherBalance,left,expenses}=summary
  const overview=workbook.addWorksheet('Resumo',{views:[{showGridLines:false}]})
  overview.columns=[{width:42},{width:23}]
  overview.addRow(['Controle Financeiro',monthLabel(month)])
  styleHeader(overview.getRow(1))
  overview.addRows([
    ['Saldo inicial antes de transferências',(balance-incoming)/100],
    ['Recebido do mês anterior',incoming/100],
    ['Saldo inicial disponível',balance/100],
    ['Despesas fixas',fixed/100],
    ['Despesas variáveis',variable/100],
    ['Total das despesas contabilizadas',total/100],
    ['Verba situacional disponível',available/100],
    ['Aporte extra',extra/100],
    ['Separado para o próximo mês',carry/100],
    ['Sobra fora da verba situacional',otherBalance/100],
    ['Verba situacional no saldo',situationalInBalance/100],
    ['Saldo final',left/100]
  ])
  for(let row=2;row<=overview.rowCount;row++)overview.getCell(row,2).numFmt=currencyFormat
  styleHeader(overview.getRow(overview.rowCount))

  const detail=addDetails(workbook)
  for(const row of sortExpenses(expenses,{key:'amount',descending:true})) {
    const status=expenseStatus(row)
    detail.addRow([
      row.name,typeLabels[row.type],expenseTheme(row),priorityLabels[expensePriority(row)]??'Sem prioridade',
      statusLabels[status],row.amount/100,status==='pending'?null:expenseValue(row)/100
    ])
  }
  if(expenses.length)detail.autoFilter={from:'A1',to:`G${detail.rowCount}`}
  return workbook
}

export async function buildTemplateWorkbook(month) {
  const {default:ExcelJS}=await import('exceljs')
  const workbook=new ExcelJS.Workbook()
  const overview=workbook.addWorksheet('Resumo',{views:[{showGridLines:false}]})
  overview.columns=[{width:44},{width:30}]
  overview.addRows([
    ['Mês de referência',monthLabel(month)],
    ['Saldo inicial antes de transferências',null],
    ['Recebido do mês anterior',null],
    ['Destino da verba situacional','Manter no saldo do mês']
  ])
  styleHeader(overview.getRow(1))
  overview.getCell('B2').numFmt=currencyFormat
  overview.getCell('B3').numFmt=currencyFormat
  const list=(cell,values)=>{cell.dataValidation={type:'list',allowBlank:true,formulae:[`"${values.join(',')}"`],showErrorMessage:true}}
  list(overview.getCell('B4'),['Manter no saldo do mês','Aporte extra','Levar para o próximo mês'])
  const detail=addDetails(workbook)
  for(let row=2;row<=101;row++){
    list(detail.getCell(row,2),Object.values(typeLabels))
    list(detail.getCell(row,4),Object.values(priorityLabels))
    list(detail.getCell(row,5),Object.values(statusLabels))
  }
  return workbook
}

async function downloadWorkbook(workbook,filename) {
  const buffer=await workbook.xlsx.writeBuffer()
  const url=URL.createObjectURL(new Blob([buffer],{type:mime}))
  const link=document.createElement('a')
  link.href=url
  link.download=filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export async function downloadMonth(summary) {
  await downloadWorkbook(await buildMonthWorkbook(summary),`Controle_Financeiro_${summary.month}.xlsx`)
}

export async function downloadTemplate(month) {
  await downloadWorkbook(await buildTemplateWorkbook(month),'Template_Controle_Financeiro.xlsx')
}
