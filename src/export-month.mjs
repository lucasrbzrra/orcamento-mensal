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

export async function buildMonthWorkbook(summary) {
  const {default:ExcelJS}=await import('exceljs')
  const workbook=new ExcelJS.Workbook()
  const {month,balance,incoming,total,fixed,variable,available,extra,carry,situationalInBalance,otherBalance,left,expenses}=summary
  const overview=workbook.addWorksheet('Resumo',{views:[{showGridLines:false}]})
  overview.columns=[{width:42},{width:23}]
  overview.addRow(['Orçamento do casal',monthLabel(month)])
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

  const detail=workbook.addWorksheet('Despesas',{views:[{state:'frozen',ySplit:1,showGridLines:false}]})
  detail.columns=[
    {header:'Despesa',width:40},{header:'Tipo',width:16},{header:'Tema',width:26},
    {header:'Prioridade',width:19},{header:'Contabilização',width:28},
    {header:'Valor previsto',width:20},{header:'Valor contabilizado',width:23}
  ]
  styleHeader(detail.getRow(1))
  detail.getColumn(6).numFmt=currencyFormat
  detail.getColumn(7).numFmt=currencyFormat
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

export async function downloadMonth(summary) {
  const workbook=await buildMonthWorkbook(summary)
  const buffer=await workbook.xlsx.writeBuffer()
  const url=URL.createObjectURL(new Blob([buffer],{type:mime}))
  const link=document.createElement('a')
  link.href=url
  link.download=`Orcamento_${summary.month}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
