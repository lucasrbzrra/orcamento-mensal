import React,{useEffect,useRef} from 'react'
import {init,use} from 'echarts/core'
import {CalendarDays} from 'lucide-react'
import {BarChart,PieChart} from 'echarts/charts'
import {GridComponent,TooltipComponent} from 'echarts/components'
import {SVGRenderer} from 'echarts/renderers'
import {money,monthLabel} from './model.mjs'

use([BarChart,PieChart,GridComponent,TooltipComponent,SVGRenderer])

export const colorsByTheme={
  dark:{text:'#eeeef4',muted:'#aaaab9',grid:'#30313a',surface:'#181920',tooltip:'#23242d',fixed:'#63c6ea',variable:'#f08776',outflow:'#e1aa80',opening:'#a4ceff',category:'#df92ca',categoryHover:'#f2bae3',balance:'#b0b1ff',deficit:'#ffadb9'},
  light:{text:'#22232d',muted:'#5c5e70',grid:'#dedfe8',surface:'#fff',tooltip:'#fff',fixed:'#146789',variable:'#a94336',outflow:'#ab6236',opening:'#24578a',category:'#9f477f',categoryHover:'#7d2d60',balance:'#4a4e9b',deficit:'#a32140'}
}
const axisAmount=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1})

function Chart({options,className}) {
  const host=useRef(null)
  const chart=useRef(null)
  useEffect(()=>{
    const element=host.current
    const instance=init(element,null,{renderer:'svg'})
    chart.current=instance
    const resize=new ResizeObserver(()=>instance.resize())
    resize.observe(element)
    return ()=>{resize.disconnect();instance.dispose()}
  },[])
  useEffect(()=>{
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>chart.current.setOption({...options,animation:!reduced.matches},{notMerge:false})
    update()
    reduced.addEventListener('change',update)
    return ()=>reduced.removeEventListener('change',update)
  },[options])
  return <div className={className} ref={host} aria-hidden="true"/>
}

function baseOptions(color) {
  return {
    textStyle:{fontFamily:'Geist Variable, sans-serif',color:color.muted},
    animationDuration:320,animationDurationUpdate:240,animationEasing:'cubicOut',
    tooltip:{
      confine:true,backgroundColor:color.tooltip,borderColor:color.grid,
      textStyle:{color:color.text,fontFamily:'Geist Variable, sans-serif',fontSize:12},
      valueFormatter:value=>money(Number(value))
    }
  }
}

export function ExpenseChart({summary,theme}) {
  const color=colorsByTheme[theme]
  const totalLabel=money(summary.total)
  const expenses=[{name:'Fixas',value:summary.fixed,itemStyle:{color:color.fixed}},{name:'Variáveis',value:summary.variable,itemStyle:{color:color.variable}}]
  const base=baseOptions(color)
  const options={
    ...base,tooltip:{...base.tooltip,trigger:'item'},
    series:[{type:'pie',radius:['72%','97%'],label:{show:false},itemStyle:{borderColor:color.surface,borderWidth:3,borderRadius:3},
      data:summary.total?expenses:[{value:1,itemStyle:{color:color.grid},tooltip:{show:false}}]}]
  }
  return <section className="panel expense-chart">
    <header className="section-head"><h2>Fixas e variáveis</h2></header>
    <div className="expense-visual">
      <div className="donut-wrap">
        <Chart options={options} className="donut-chart"/>
        <div className="donut-caption"><span>Total</span><strong className={totalLabel.length>13?'donut-amount long':'donut-amount'}>{totalLabel}</strong></div>
      </div>
      <ul className="expense-legend">{expenses.map(({name,value,itemStyle})=><li key={name}>
        <span><i style={{background:itemStyle.color}}/>{name}</span><strong>{money(value)}</strong>
      </li>)}</ul>
    </div>
  </section>
}

export function HistoryChart({rows,theme,filtered,interval,onChooseInterval,onResetInterval}) {
  const color=colorsByTheme[theme]
  const [labelOpening,labelExpenses,labelBalance]=['Saldo inicial','Despesas',filtered?'Saldo no recorte':'Saldo final']
  const hasRecords=rows.some(row=>row.total!==null)
  const rangeLabel=interval[0]===interval[1]?monthLabel(interval[0]):`${monthLabel(interval[0])} a ${monthLabel(interval[1])}`
  const base=baseOptions(color)
  const options={
    ...base,tooltip:{...base.tooltip,trigger:'axis',valueFormatter:value=>typeof value==='number'&&Number.isFinite(value)?money(value):'Sem registro',axisPointer:{type:'shadow',shadowStyle:{color:theme==='dark'?'#b0b1ff12':'#4a4e9b10'}}},
    grid:{top:12,left:7,right:8,bottom:4,outerBoundsMode:'same'},
    xAxis:{type:'category',data:rows.map(row=>monthLabel(row.month)),axisTick:{show:false},axisLine:{lineStyle:{color:color.grid}},
      axisLabel:{fontSize:11,color:color.muted,hideOverlap:true,formatter:(_,i)=>monthLabel(rows[i].month,true)}},
    yAxis:{type:'value',splitNumber:3,minInterval:100,axisLabel:{color:color.muted,fontSize:11,formatter:value=>axisAmount.format(value/100)},
      splitLine:{lineStyle:{color:color.grid,type:'dashed'}}},
    series:[
      {id:'opening',name:labelOpening,type:'bar',data:rows.map(row=>row.balance),itemStyle:{color:color.opening,borderRadius:3},barMaxWidth:28},
      {id:'outflows',name:labelExpenses,type:'bar',data:rows.map(row=>row.total),itemStyle:{color:color.outflow,borderRadius:3},barMaxWidth:28},
      {id:'balance',name:labelBalance,type:'bar',data:rows.map(row=>row.left<0?{value:row.left,itemStyle:{color:color.deficit}}:row.left),itemStyle:{color:color.balance,borderRadius:3},barMaxWidth:28}
    ]
  }
  return <section className="panel history-chart">
    <header className="section-head evolution-header">
      <div><h2>Evolução mensal</h2><p>{rangeLabel}</p></div>
      <div className="evolution-actions">
        {onResetInterval&&<button type="button" className="secondary" onClick={onResetInterval}>Últimos 6 meses</button>}
        <button type="button" className="secondary" aria-haspopup="dialog" onClick={onChooseInterval}><CalendarDays size={15} aria-hidden="true"/> Alterar intervalo</button>
      </div>
    </header>
    {hasRecords?<><Chart options={options} className="history-plot"/>
      <div className="chart-key"><span><i style={{background:color.opening}}/>{labelOpening}</span><span><i style={{background:color.outflow}}/>{labelExpenses}</span><span><i style={{background:color.balance}}/>{labelBalance}</span>
        {rows.some(row=>row.total===null)&&<span>Meses sem registros ficam sem barras.</span>}
      </div></>:<p className="empty">Nenhum mês registrado nesse intervalo.</p>}
  </section>
}

export function ThemeChart({groups,total,theme}) {
  const color=colorsByTheme[theme]
  const base=baseOptions(color)
  const options={
    ...base,
    tooltip:{
      ...base.tooltip,trigger:'item',renderMode:'richText',
      formatter:({name,value})=>`${name}\n${money(value)} · ${(value/total).toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1})}`
    },
    grid:{top:2,left:4,right:16,bottom:22,outerBoundsMode:'same'},
    xAxis:{
      type:'value',splitNumber:4,minInterval:100,
      axisLabel:{color:color.muted,fontSize:11,formatter:value=>axisAmount.format(value/100)},
      splitLine:{lineStyle:{color:color.grid,type:'dashed'}}
    },
    yAxis:{
      type:'category',inverse:true,data:groups.map(group=>group.name),axisTick:{show:false},axisLine:{show:false},
      axisLabel:{fontSize:12,color:color.text,width:112,overflow:'truncate',interval:0}
    },
    series:[{
      type:'bar',data:groups.map(group=>group.amount),barMaxWidth:19,
      itemStyle:{color:color.category,borderRadius:[0,4,4,0]},
      emphasis:{itemStyle:{color:color.categoryHover}}
    }]
  }
  return <section className="panel theme-chart" aria-labelledby="theme-chart-heading">
    <header className="section-head"><h2 id="theme-chart-heading">Despesas por tema</h2>{groups.length>0&&<span>{groups.length} {groups.length===1?'tema':'temas'} no mês</span>}</header>
    {groups.length?<><div className="theme-chart-scroll" tabIndex={groups.length>8?0:undefined} aria-label="Gráfico de temas, valores em reais">
      <div className="theme-plot-size" style={{minHeight:groups.length*25+24}}><Chart options={options} className="theme-plot"/></div>
    </div><ul className="sr-only">{groups.map(group=><li key={group.key}>{group.name} {money(group.amount)}</li>)}</ul></>:<p className="empty">Nenhuma despesa para agrupar neste mês.</p>}
  </section>
}
