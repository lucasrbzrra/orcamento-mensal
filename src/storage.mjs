import localforage from 'localforage'
import {importBudget,monthKey} from './model.mjs'

const storage=localforage.createInstance({name:'controle-financeiro',storeName:'orcamentos'})
const key='meses'
export const saveMonths=months=>storage.setItem(key,months)

export async function loadMonths() {
  const stored=await storage.getItem(key)
  if(stored!==null)return stored
  let months={}
  try {
    const saved=JSON.parse(localStorage.getItem('orcamento-casal-mensal-v1'))
    if(saved&&Object.keys(saved).every(monthKey)){
      months=Object.fromEntries(Object.entries(saved).filter(([,row])=>!row.fromPlan))
    }else{
      const old=JSON.parse(localStorage.getItem('orcamento-casal-v1'))
      if(Array.isArray(old?.entries))months=importBudget(old.entries)
    }
  }catch{}
  await saveMonths(months)
  return months
}
