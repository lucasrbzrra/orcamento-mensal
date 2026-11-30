import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Wallet,Plus,ChevronLeft,ChevronRight,Sun,Moon,Pencil,Trash2,X,Check,ArrowDown,ArrowUp,ArrowUpDown,Filter,ArrowDownLeft,ArrowUpRight,CalendarDays,Copy,Download,CircleCheck,Upload} from 'lucide-react'
import {ExpenseChart,HistoryChart,ThemeChart,colorsByTheme} from './charts.jsx'
import {currentMonth,monthKey,monthLabel,shiftMonth,historyRange,money,cents,getMonth,monthlyLedger,filterLedger,expenseStatus,expenseValue,expensePriority,expenseTheme,suggestedThemes,groupThemes,sortExpenses,expenseColumns,typeLabels,priorityLevels,priorityLabels,noTheme,normalize,variablesToImport,sum} from './model.mjs'
import {loadMonths,saveMonths} from './storage.mjs'
import '@fontsource-variable/geist'
import '@fontsource/poppins/latin-600.css'
import './style.css'

const themeKey='orcamento-casal-theme'
const monthNames=Array.from({length:12},(_,index)=>{
  const value=String(index+1).padStart(2,'0')
  const label=new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(`2026-${value}-01T00:00:00Z`))
  return {value,label:label[0].toLocaleUpperCase('pt-BR')+label.slice(1)}
})
const defaultFilters={query:'',type:'',theme:'',priority:'',min:'',max:''}

function MonthFields({month,prefix='',autoFocus=false}) {
  const [year,number]=month.split('-')
  return <div className="form-grid">
    <label>Mês<select name={prefix+'month'} defaultValue={number} autoFocus={autoFocus}>{monthNames.map(({value,label})=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Ano<input name={prefix+'year'} type="number" min="1900" max="2199" step="1" required defaultValue={year}/></label>
  </div>
}

function monthFrom(fields,prefix='') {
  return `${fields.get(prefix+'year')}-${fields.get(prefix+'month')}`
}

function WorkbookImport({months,selectedMonth,onSave}) {
  const [preview,setPreview]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function selectFile(event) {
    const file=event.target.files[0]
    event.target.value=''
    if(!file)return
    setBusy(true)
    setError('')
    setPreview(null)
    try {
      const {readMonthWorkbook}=await import('./import-month.mjs')
      setPreview({...await readMonthWorkbook(await file.arrayBuffer()),name:file.name})
    }catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  async function template() {
    setError('')
    try {
      const {downloadTemplate}=await import('./export-month.mjs')
      await downloadTemplate(selectedMonth)
    }catch{setError('Não foi possível baixar o template. Tente novamente.')}
  }
  function submit(event) {
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const month=monthFrom(fields)
    if(!monthKey(month)){setError('Informe um mês e um ano válidos.');return}
    if(Object.hasOwn(months,month)&&!fields.has('replace')){
      setError('Esse mês já existe. Marque a opção de substituição para prosseguir ou escolha outro mês.')
      return
    }
    onSave(month,preview.record)
    setPreview(null)
    setError('')
  }
  return <section className="panel workbook-import" aria-labelledby="import-workbook-heading">
    <div className="brand import-icon"><span><Upload size={18}/></span></div>
    <h2 id="import-workbook-heading">Importar orçamento</h2>
    <p>Use o template em Excel, a planilha com a aba Orçamento ou um arquivo exportado do painel.</p>
    <div className="workbook-actions">
      <label className="primary workbook-file"><Upload size={15} aria-hidden="true"/> {busy?'Lendo planilha…':'Selecionar arquivo .xlsx'}<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={selectFile} disabled={busy}/></label>
      <button className="secondary" type="button" onClick={template}><Download size={15} aria-hidden="true"/> Baixar template (.xlsx)</button>
    </div>
    {error&&<p className="picker-error" role="alert">{error}</p>}
    {preview&&<form className="import-workbook-preview" onSubmit={submit} key={preview.name+'-'+preview.month} onInput={()=>setError('')}>
      <p><strong>{preview.name}</strong> · Saldo inicial de {money(preview.record.balance)} · {preview.record.expenses.length} despesas</p>
      <MonthFields month={preview.month??selectedMonth}/>
      {Object.keys(months).length>0&&<label className="replace-month"><input type="checkbox" name="replace"/> Substituir os dados do mês, caso ele já exista</label>}
      <button className="primary" type="submit">Importar mês</button>
    </form>}
  </section>
}

function MonthPicker({month,range,onChoose,onClose}) {
  const dialog=useRef(null)
  const [error,setError]=useState('')
  const title=range?'Intervalo da evolução mensal':'Selecionar mês'
  useEffect(()=>{
    const element=dialog.current
    element.showModal()
    return ()=>element.close()
  },[])
  function submit(event) {
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    if(!range) {
      const selected=monthFrom(fields)
      if(monthKey(selected))onChoose(selected)
      return
    }
    const start=monthFrom(fields,'start'),end=monthFrom(fields,'end')
    if(!monthKey(start)||!monthKey(end)) {
      setError('Informe um mês e um ano válidos para o início e o fim.')
      return
    }
    if(end<start) {
      setError('O mês final deve ser igual ou posterior ao mês inicial.')
      return
    }
    onChoose([start,end])
  }
  return <dialog ref={dialog} id="month-picker" aria-labelledby="month-picker-title" onCancel={onClose} onClick={event=>{if(event.target===dialog.current)onClose()}}>
    <div className="dialog-inner">
      <header className="section-head">
        <h2 id="month-picker-title">{title}</h2>
        <button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={18}/></button>
      </header>
      <form onSubmit={submit} onInput={()=>{if(error)setError('')}}>
        {range?<><fieldset className="month-fields"><legend>Início</legend><MonthFields month={range[0]} prefix="start" autoFocus/></fieldset>
          <fieldset className="month-fields"><legend>Fim</legend><MonthFields month={range[1]} prefix="end"/></fieldset></>:<MonthFields month={month} autoFocus/>}
        {error&&<p className="negative picker-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary">Aplicar</button></div>
      </form>
    </div>
  </dialog>
}

function ImportVariables({sourceMonth,source,candidates,onImport,onClose}) {
  const dialog=useRef(null)
  const [selected,setSelected]=useState(()=>new Set(candidates.map(row=>row.id)))
  const total=sum(candidates.filter(row=>selected.has(row.id)))
  useEffect(()=>{
    const element=dialog.current
    element.showModal()
    return ()=>element.close()
  },[])
  function toggle(id) {
    setSelected(current=>{
      const next=new Set(current)
      if(next.has(id))next.delete(id)
      else next.add(id)
      return next
    })
  }
  const empty=!source?'O mês anterior ainda não tem registros salvos.':
    source.expenses.some(row=>row.type==='variable')?'As despesas variáveis do mês anterior já estão neste mês.':
    'O mês anterior não tem despesas variáveis.'
  return <dialog ref={dialog} aria-labelledby="import-variables-title" onCancel={onClose} onClick={event=>{if(event.target===dialog.current)onClose()}}>
    <div className="dialog-inner">
      <header className="section-head">
        <div><h2 id="import-variables-title">Importar variáveis</h2><p>De {monthLabel(sourceMonth)}</p></div>
        <button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={18}/></button>
      </header>
      {candidates.length?<form onSubmit={event=>{event.preventDefault();onImport(selected)}}>
        <p>Os itens entram como previstos. Registre o valor realizado quando o gasto ocorrer.</p>
        <div className="import-list" role="group" aria-label="Despesas para importar">
          {candidates.map(row=><label key={row.id} className="import-row">
            <input type="checkbox" checked={selected.has(row.id)} onChange={()=>toggle(row.id)}/>
            <span>{row.name}<small>{expenseTheme(row)}</small></span><strong>{money(row.amount)}</strong>
          </label>)}
        </div>
        <div className="import-total"><span>Total previsto selecionado</span><strong>{money(total)}</strong></div>
        <div className="form-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={!selected.size}>Importar ({selected.size})</button></div>
      </form>:<><p>{empty}</p><div className="form-actions"><button type="button" className="secondary" onClick={onClose}>Voltar</button></div></>}
    </div>
  </dialog>
}

function ExpenseEditor({item,mode,themes,onSave,onDelete,onClose}) {
  const dialog=useRef(null)
  const [status,setStatus]=useState(item?expenseStatus(item):'regular')
  const confirming=mode==='realize'
  const title=confirming?'Confirmar despesa realizada':mode==='delete'?'Excluir despesa':item?'Editar despesa':'Nova despesa'
  const submitLabel=confirming?'Confirmar valor':mode==='delete'?'Excluir':'Salvar despesa'
  useEffect(()=>{
    const element=dialog.current
    element.showModal()
    return ()=>element.close()
  },[])
  function submit(event) {
    event.preventDefault()
    if(mode==='delete'){onDelete(item.id);return}
    const data=new FormData(event.currentTarget)
    if(confirming){
      onSave({...item,status:'paid',paidAmount:cents(data.get('paidAmount'))})
      return
    }
    const name=data.get('name').trim()
    if(!name){
      const field=event.currentTarget.elements.name
      field.setCustomValidity('Informe o nome da despesa.')
      field.reportValidity()
      return
    }
    const amount=cents(data.get('amount'))
    onSave({
      id:item?.id??crypto.randomUUID(),name,amount,status,
      type:status==='regular'?data.get('type'):'variable',
      priority:data.get('priority'),theme:data.get('theme').trim().replace(/\s+/g,' ')||noTheme,
      ...(status==='paid'?{paidAmount:data.get('paidAmount')===''?amount:cents(data.get('paidAmount'))}:{})
    })
  }
  return <dialog ref={dialog} aria-labelledby="editor-title" onCancel={onClose} onClick={event=>{if(event.target===dialog.current)onClose()}}>
    <div className="dialog-inner">
      <header className="section-head"><h2 id="editor-title">{title}</h2><button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={18}/></button></header>
      <form onSubmit={submit}>
        {mode==='delete'?<p>Excluir <strong>{item.name}</strong> deste mês?</p>:confirming?<>
          <p><strong>{item.name}</strong> · Previsto: {money(item.amount)}</p>
          <label>Valor realizado em R$<input name="paidAmount" type="number" min="0" max="99999999.99" step="0.01" defaultValue={item.amount/100} required autoFocus/></label>
        </>:<>
          <label>Nome<input name="name" maxLength={100} defaultValue={item?.name??''} onInput={event=>event.target.setCustomValidity('')} required autoFocus placeholder="Ex. Energia elétrica"/></label>
          <label>Tema<input name="theme" list="theme-suggestions" maxLength={40} defaultValue={item?expenseTheme(item):''} placeholder="Ex. Moradia"/></label>
          <datalist id="theme-suggestions">{themes.map(theme=><option key={theme} value={theme}/>)}</datalist>
          <label>Contabilização<select value={status} onChange={event=>setStatus(event.target.value)}>
            <option value="regular">Contabilizar no mês</option><option value="pending">Situacional · previsto</option><option value="paid">Situacional · realizado</option>
          </select></label>
          <div className="form-grid"><label>{status==='regular'?'Valor em R$':'Valor previsto em R$'}<input name="amount" type="number" min="0.01" max="99999999.99" step="0.01" defaultValue={item?item.amount/100:''} required/></label>
          <label>Tipo<select name="type" key={status} disabled={status!=='regular'} defaultValue={(status==='regular'?item?.type:undefined)??'variable'}><option value="fixed">Fixa</option><option value="variable">Variável</option></select></label></div>
          {status==='paid'&&<label>Valor realizado em R$<input name="paidAmount" type="number" min="0" max="99999999.99" step="0.01" defaultValue={item?.paidAmount===undefined?'':item.paidAmount/100} placeholder="Em branco, usa o valor previsto"/></label>}
          <label>Prioridade<select name="priority" defaultValue={item?expensePriority(item):''}><option value="">Sem prioridade</option>{priorityLevels.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        </>}
        <div className="form-actions"><button type="button" className="secondary" onClick={onClose} autoFocus={mode==='delete'}>Cancelar</button><button className={mode==='delete'?'primary danger-fill':'primary'}>{submitLabel}</button></div>
      </form>
    </div>
  </dialog>
}

function BalanceEditor({budget,onSave,onClose}) {
  const dialog=useRef(null)
  useEffect(()=>{
    const element=dialog.current
    element.showModal()
    return ()=>element.close()
  },[])
  return <dialog ref={dialog} aria-labelledby="balance-title" onCancel={onClose} onClick={event=>{if(event.target===dialog.current)onClose()}}>
    <div className="dialog-inner">
      <header className="section-head"><h2 id="balance-title">Editar saldo inicial</h2><button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={18}/></button></header>
      <BalanceForm budget={budget} onSave={onSave} onCancel={onClose}/>
    </div>
  </dialog>
}

function BalanceForm({budget,onSave,onCancel}) {
  return <form className="balance-form" onSubmit={event=>{event.preventDefault();onSave(cents(new FormData(event.currentTarget).get('balance')))}}>
    <label htmlFor="monthly-balance">Saldo inicial em R$ antes de valores transferidos</label>
    <div className="balance-input">
      <div className="currency-control"><span aria-hidden="true">R$</span><input id="monthly-balance" type="number" step="0.01" min="-99999999.99" max="99999999.99" required autoFocus name="balance" defaultValue={budget.balance/100}/></div>
    </div>
    <p>{budget.source?`Saldo e despesas fixas de ${monthLabel(budget.source)}.`:budget.fromPlan?'Valores iniciais da planilha em dinheiro.':'Valor disponível antes das despesas.'}</p>
    <div className="form-actions"><button type="button" className="secondary" onClick={onCancel}>Cancelar</button><button className="primary">Salvar saldo</button></div>
  </form>
}

function BudgetSummary({summary,filtered,onEditBalance}) {
  const deficit=summary.left<0
  const share=summary.balance>0?summary.total/summary.balance:null
  const rate=share===null?null:share.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1})
  return <section className="budget-summary" aria-label="Resumo do mês">
    <article className={deficit?'metric final deficit':'metric final'}>
      <div className="metric-heading"><span className="metric-icon"><Wallet size={17}/></span><h3>{filtered?'Saldo no recorte':'Saldo final'}</h3></div>
      <div className="metric-body"><strong>{money(summary.left)}</strong><p>{filtered?'Saldo inicial menos despesas filtradas':deficit?'Saldo negativo após as despesas':(summary.extra||summary.carry)?'Após despesas e destinação': 'Após as despesas deste mês'}</p></div>
      <dl className="balance-breakdown">
        <div><dt>Sobra fora da verba situacional</dt><dd>{money(summary.otherBalance)}</dd></div>
        <div><dt>Verba situacional no saldo</dt><dd>{money(summary.situationalInBalance)}</dd></div>
      </dl>
    </article>
    <article className="metric opening">
      <div className="metric-heading"><span className="metric-icon"><ArrowDownLeft size={17}/></span><h3>Saldo inicial</h3></div>
      <div className="metric-body"><strong>{money(summary.balance)}</strong>{summary.incoming>0&&<p>{money(summary.incoming)} do mês anterior</p>}<button type="button" className="edit-balance" onClick={onEditBalance}><Pencil size={13}/> Editar saldo</button></div>
    </article>
    <article className="metric outflow">
      <div className="metric-heading"><span className="metric-icon"><ArrowUpRight size={17}/></span><h3>{filtered?'Despesas no recorte':'Despesas do mês'}</h3></div>
      <div className="metric-body"><strong>{money(summary.total)}</strong>
        {rate===null?<p>Fixas e variáveis</p>:<div className="spend-share"><span>{rate} do saldo inicial</span><span className="spend-track" aria-hidden="true"><i style={{width:Math.min(share*100,100)+'%'}}/></span></div>}
      </div>
    </article>
  </section>
}

function DashboardFilters({groups,filters,setFilters,active}) {
  const [showFilters,setShowFilters]=useState(false)
  const invalidRange=filters.min!==''&&filters.max!==''&&cents(filters.min)>cents(filters.max)
  const update=(field,value)=>setFilters(old=>({...old,[field]:value}))
  return <section className="panel dashboard-filters" aria-label="Filtros da página">
    <div className="dashboard-filter-bar">
      <button className="secondary" type="button" aria-expanded={showFilters} aria-controls="expense-filters" onClick={()=>setShowFilters(current=>!current)}><Filter size={15}/>{active?`Filtros (${active})`:'Filtros da página'}</button>
      <span className="filter-description" role="status">{active?'Recorte aplicado aos cards, gráficos e tabelas.':'Filtre as despesas em toda a página.'}</span>
      {active>0&&<button className="secondary clear-filters" type="button" onClick={()=>setFilters(defaultFilters)}>Limpar filtros</button>}
    </div>
    <div id="expense-filters" className="expense-filters" hidden={!showFilters}>
      <label>Nome<input type="search" value={filters.query} placeholder="Buscar despesa" onChange={event=>update('query',event.target.value)}/></label>
      <label>Tipo<select value={filters.type} onChange={event=>update('type',event.target.value)}><option value="">Todos</option>{Object.entries(typeLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Tema<select value={filters.theme} onChange={event=>update('theme',event.target.value)}><option value="">Todos</option>{groups.map(group=><option key={group.key} value={group.key}>{group.name}</option>)}</select></label>
      <label>Prioridade<select value={filters.priority} onChange={event=>update('priority',event.target.value)}><option value="">Todas</option>{priorityLevels.map(([key,label])=><option key={key} value={key}>{label}</option>)}<option value="unset">Sem prioridade</option></select></label>
      <label>Mínimo em R$<input type="number" min="0" step="0.01" value={filters.min} onChange={event=>update('min',event.target.value)}/></label>
      <label>Máximo em R$<input type="number" min="0" step="0.01" value={filters.max} onChange={event=>update('max',event.target.value)}/></label>

      {invalidRange&&<p className="negative" role="alert">O valor máximo deve ser igual ou maior que o mínimo.</p>}
    </div>
  </section>
}

function Expenses({expenses,totalCount,total,theme,onAdd,onImport,onEdit,onRealize,onDelete}) {
  const colors=colorsByTheme[theme]
  const [sort,setSort]=useState({key:'amount',descending:true})
  const filtered=sortExpenses(expenses,sort)
  function toggleSort(key) {
    setSort(old=>({key,descending:old.key===key?!old.descending:key==='amount'}))
  }
  return <section className="panel" aria-labelledby="expenses-heading">
    <header className="section-head">
      <div><h2 id="expenses-heading">Despesas</h2><p>{filtered.length!==totalCount?`${filtered.length} de ${totalCount} · ${money(total)}`:totalCount===1?'1 despesa':`${totalCount} despesas`}</p></div>
      <div className="expense-toolbar">
        <button className="secondary" type="button" onClick={onImport}><Copy size={15}/> Importar variáveis</button>
        <button className="primary" onClick={onAdd}><Plus size={16}/> Nova despesa</button>
      </div>
    </header>
    {totalCount?<div className="table-scroll"><table aria-label="Despesas do mês">
      <thead><tr>{expenseColumns.map(([key,label])=>{
        const selected=sort.key===key
        const SortIcon=selected?(sort.descending?ArrowDown:ArrowUp):ArrowUpDown
        return <th key={key} scope="col" className={key==='amount'?'numeric sortable':'sortable'} aria-sort={selected?(sort.descending?'descending':'ascending'):undefined}>
          <button className="sort-button" type="button" title={`Ordenar por ${label.toLocaleLowerCase('pt-BR')}`} onClick={()=>toggleSort(key)}>{label} <SortIcon size={14} aria-hidden="true"/></button>
        </th>
      })}<th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
      <tbody>{filtered.map(row=><tr key={row.id}>
        <td>{row.name}{expenseStatus(row)!=='regular'&&<span className="expense-status">{expenseStatus(row)==='pending'?'Situacional · previsto':'Situacional · realizado'}</span>}</td><td><span className="badge indicator-badge" style={{'--indicator':colors[row.type]}}>{typeLabels[row.type]}</span></td><td><span className="badge indicator-badge" style={{'--indicator':colors.category}}>{expenseTheme(row)}</span></td>
        <td>{expensePriority(row)?<span className={`badge priority-${expensePriority(row)}`}>{priorityLabels[expensePriority(row)]}</span>:<span className="unset-priority">Sem prioridade</span>}</td>
        <td className={expenseStatus(row)==='pending'?'numeric pending-value':'numeric'}>{money(expenseValue(row))}</td>
        <td className="row-actions">
          {expenseStatus(row)==='pending'&&<button type="button" className="icon-btn realize-btn" aria-label={`Marcar ${row.name} como realizado`} title="Marcar como realizado" onClick={()=>onRealize(row)}><CircleCheck size={16} aria-hidden="true"/></button>}
          <button className="icon-btn" aria-label={`Editar ${row.name}`} title="Editar" onClick={()=>onEdit(row)}><Pencil size={15}/></button><button className="icon-btn danger" aria-label={`Excluir ${row.name}`} title="Excluir" onClick={()=>onDelete(row)}><Trash2 size={15}/></button></td>
      </tr>)}</tbody>
    </table>{!filtered.length&&<p className="empty">Nenhuma despesa corresponde aos filtros.</p>}</div>:<p className="empty">Nenhuma despesa cadastrada neste mês.</p>}
  </section>
}

function UnusedBudget({summary,filtered,destination,onChange}) {
  return <section className="panel unused-panel" aria-labelledby="unused-heading">
    <div><h2 id="unused-heading">Verba situacional disponível</h2><p>Previsões ainda não gastas, limitadas ao saldo disponível.</p></div>
    <strong>{money(summary.available)}</strong>
    {filtered?<p className="allocation-note">A destinação da verba considera o mês inteiro. Limpe os filtros para ajustá-la.</p>:<label>Destino da verba<select value={destination??'keep'} onChange={event=>onChange(event.target.value)}>
      <option value="keep">Manter no saldo do mês</option><option value="extra">Aporte extra</option><option value="carry">Levar para o próximo mês</option>
    </select></label>}
    {summary.extra>0&&<p className="allocation-note">Aporte extra reservado: {money(summary.extra)}.</p>}
    {summary.carry>0&&<p className="allocation-note">Crédito no próximo mês: {money(summary.carry)}.</p>}
  </section>
}

function History({rows,month,filtered,onChoose}) {
  return <section className="panel">
    <header className="section-head"><h2>Histórico mensal</h2></header>
    <div className="table-scroll"><table>
      <thead><tr><th scope="col">Mês</th><th scope="col" className="numeric opening-tone">Saldo inicial</th><th scope="col" className="numeric expense-tone">Despesas</th><th scope="col" className="numeric closing-tone">{filtered?'Saldo no recorte':'Saldo final'}</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.month} className={row.month===month?'selected-month':''}>
        <td><button className="month-link" onClick={()=>onChoose(row.month)} aria-current={row.month===month?'date':undefined}>{monthLabel(row.month)}</button></td>
        <td className="numeric opening-tone">{money(row.balance)}</td><td className="numeric expense-tone">{money(row.total)}</td><td className={`numeric ${row.left<0?'negative':'closing-tone'}`}>{money(row.left)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}

function App() {
  const [months,setMonths]=useState(null)
  const [showWorkbook,setShowWorkbook]=useState(false)
  const writes=useRef(Promise.resolve())
  const [month,setMonth]=useState(currentMonth)
  const [choosingMonth,setChoosingMonth]=useState(false)
  const [historyInterval,setHistoryInterval]=useState(null)
  const [choosingInterval,setChoosingInterval]=useState(false)
  const [theme,setTheme]=useState(()=>document.documentElement.dataset.theme==='light'?'light':'dark')
  const [editor,setEditor]=useState(null)
  const [importingVariables,setImportingVariables]=useState(false)
  const [exporting,setExporting]=useState(false)
  const [editingBalance,setEditingBalance]=useState(false)
  const [filters,setFilters]=useState(defaultFilters)
  const [notice,setNotice]=useState('')
  const [storageFailed,setStorageFailed]=useState(false)
  const records=months??{}
  const hasMonths=Object.keys(records).length>0
  const budget=getMonth(records,month)
  const active=Object.values(filters).filter(value=>value.trim()!=='').length
  const filtered=active>0
  const fullLedger=monthlyLedger(records,month)
  const ledger=filtered?filterLedger(fullLedger,filters):fullLedger
  const summary=ledger.get(month)
  const filterGroups=groupThemes([...fullLedger.values()].flatMap(row=>row.expenses))
  const groups=groupThemes(budget.expenses)
  const realizedGroups=groupThemes(summary.realized)
  const themes=[...new Map([...suggestedThemes,...groups.map(group=>group.name)].map(name=>[normalize(name),name])).values()]
  const history=[...ledger.values()].filter(row=>Object.hasOwn(records,row.month)).reverse()
  const firstDefaultMonth=shiftMonth(month,-5)
  const interval=historyInterval??[monthKey(firstDefaultMonth)?firstDefaultMonth:'1900-01',month]
  const chartRows=historyInterval||Object.hasOwn(records,month)?history:[...history,summary]
  const chartHistory=historyRange(chartRows,...interval)
  const monthPicker=useRef(null)

  useEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.querySelector('meta[name=theme-color]').content=theme==='dark'?'#101116':'#f8f8fb'
    try{localStorage.setItem(themeKey,theme)}catch{}
  },[theme])
  useEffect(()=>{
    let live=true
    loadMonths().then(saved=>{
      if(!live)return
      const current=currentMonth()
      setMonth(Object.hasOwn(saved,current)?current:Object.keys(saved).sort().at(-1)??current)
      setMonths(saved)
    }).catch(()=>{
      if(live)setStorageFailed(true)
    })
    return ()=>{live=false}
  },[])
  useEffect(()=>{
    if(months===null)return
    writes.current=writes.current.catch(()=>{}).then(()=>saveMonths(months))
    writes.current.then(()=>setStorageFailed(false),()=>setStorageFailed(true))
  },[months])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),2600)
    return ()=>clearTimeout(timer)
  },[notice])

  async function exportMonth() {
    setExporting(true)
    try {
      const {downloadMonth}=await import('./export-month.mjs')
      await downloadMonth(fullLedger.get(month))
      setNotice('Planilha do mês exportada.')
    } catch {
      setNotice('Não foi possível exportar a planilha. Tente novamente.')
    } finally {
      setExporting(false)
    }
  }

  function updateMonth(change) {
    setMonths(previous=>{
      const existing=getMonth(previous,month)
      const {balance,expenses,destination,openingCredit}=change(existing)
      return {...previous,[month]:{balance,expenses,destination,openingCredit}}
    })
  }
  function saveExpense(item) {
    updateMonth(old=>({...old,expenses:editor.item?old.expenses.map(row=>row.id===item.id?item:row):[...old.expenses,item]}))
    setEditor(null)
    setNotice(editor.mode==='realize'?'Despesa marcada como realizada.':'Despesa salva.')
  }
  function deleteExpense(id) {
    updateMonth(old=>({...old,expenses:old.expenses.filter(row=>row.id!==id)}))
    setEditor(null)
    setNotice('Despesa excluída.')
  }
  function chooseMonth(key) {
    setMonth(key)
  }
  function openHistory(key) {
    chooseMonth(key)
    monthPicker.current.focus()
  }
  const previous=shiftMonth(month,-1),next=shiftMonth(month,1)
  const source=records[previous]
  const candidates=importingVariables?variablesToImport(source?.expenses??[],budget.expenses):[]
  function importVariables(selected) {
    updateMonth(old=>{
      const copied=variablesToImport(source?.expenses??[],old.expenses).filter(row=>selected.has(row.id))
      return {...old,expenses:[...old.expenses,...copied]}
    })
    setImportingVariables(false)
    setNotice('Variáveis importadas como previstas.')
  }
  return <>
    <header className="topbar"><div className="layout header-inner">
      <div className="brand"><span><Wallet size={18}/></span><h1>Controle Financeiro</h1></div>
      <button className="icon-btn theme-toggle" type="button" title="Alternar tema" aria-label="Tema escuro" aria-pressed={theme==='dark'} onClick={()=>setTheme(current=>current==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
    </div></header>
    <main className="layout">
      {storageFailed&&<p className="storage-error" role="alert">O armazenamento do navegador está indisponível. Verifique as permissões e recarregue a página.</p>}
      {months===null&&!storageFailed&&<p role="status">Carregando orçamentos…</p>}
      {months!==null&&(!hasMonths||showWorkbook)&&<WorkbookImport months={records} selectedMonth={month} onSave={(key,record)=>{
        setMonths(previous=>({...previous,[key]:record}))
        setMonth(key)
        setShowWorkbook(false)
        setNotice('Orçamento importado.')
      }}/>}
      {hasMonths&&<><div className="month-heading">
        <div className="month-title"><p><CalendarDays size={14}/> Visão mensal</p><h2>{monthLabel(month)}</h2></div>
        <div className="month-actions">
          <div className="month-control">
            <button className="icon-btn" aria-label="Mês anterior" disabled={!monthKey(previous)} onClick={()=>chooseMonth(previous)}><ChevronLeft size={18}/></button>
            <button ref={monthPicker} type="button" className="month-picker-button" aria-haspopup="dialog" aria-expanded={choosingMonth} onClick={()=>setChoosingMonth(true)}>
              <CalendarDays size={15} aria-hidden="true"/><span>{monthLabel(month)}</span>
            </button>
            <button className="icon-btn" aria-label="Próximo mês" disabled={!monthKey(next)} onClick={()=>chooseMonth(next)}><ChevronRight size={18}/></button>
          </div>
          <button className="secondary" type="button" aria-expanded={showWorkbook} onClick={()=>setShowWorkbook(current=>!current)}><Upload size={15} aria-hidden="true"/> Importar Excel</button>
          <button className="secondary" type="button" title="Exportar o mês completo em Excel" disabled={exporting} onClick={exportMonth}>
            <Download size={16} aria-hidden="true"/> {exporting?'Exportando…':'Exportar mês (.xlsx)'}
          </button>
        </div>
      </div>
      <DashboardFilters groups={filterGroups} filters={filters} setFilters={setFilters} active={active}/>
      <BudgetSummary filtered={filtered} summary={summary} onEditBalance={()=>setEditingBalance(true)}/>
      <HistoryChart rows={chartHistory} theme={theme} filtered={filtered} interval={interval}
        onChooseInterval={()=>setChoosingInterval(true)} onResetInterval={historyInterval?()=>setHistoryInterval(null):null}/>
      <div className="charts">
        <ExpenseChart summary={summary} theme={theme}/>
        <ThemeChart groups={realizedGroups} total={summary.total} theme={theme}/>
      </div>
      <Expenses theme={theme} expenses={summary.expenses} totalCount={budget.expenses.length} total={summary.total} onImport={()=>setImportingVariables(true)} onAdd={()=>setEditor({mode:'edit'})} onEdit={item=>setEditor({mode:'edit',item})} onRealize={item=>setEditor({mode:'realize',item})} onDelete={item=>setEditor({mode:'delete',item})}/>
      {(summary.expenses.some(row=>expenseStatus(row)!=='regular')||(!filtered&&budget.destination))&&<UnusedBudget summary={summary} filtered={filtered} destination={budget.destination} onChange={destination=>updateMonth(old=>({...old,destination}))}/>}
      <History rows={history} month={month} filtered={filtered} onChoose={openHistory}/></>}
    </main>
    {choosingMonth&&<MonthPicker month={month} onClose={()=>setChoosingMonth(false)} onChoose={selected=>{chooseMonth(selected);setChoosingMonth(false)}}/>}
    {choosingInterval&&<MonthPicker range={interval} onClose={()=>setChoosingInterval(false)} onChoose={range=>{setHistoryInterval(range);setChoosingInterval(false)}}/>}
    {importingVariables&&<ImportVariables sourceMonth={previous} source={source} candidates={candidates} onImport={importVariables} onClose={()=>setImportingVariables(false)}/>}
    {editingBalance&&<BalanceEditor budget={budget} onClose={()=>setEditingBalance(false)} onSave={balance=>{updateMonth(old=>({...old,balance}));setEditingBalance(false);setNotice('Saldo salvo.')}}/>}
    {editor&&<ExpenseEditor {...editor} themes={themes} onClose={()=>setEditor(null)} onSave={saveExpense} onDelete={deleteExpense}/>}
    {notice&&<div className="toast" role="status"><Check size={16}/>{notice}</div>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
