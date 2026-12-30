import { useMemo, useState } from 'react'
import { BRANCH_META, formatInt } from '../constants'
import type { BranchId, InventoryItem, ProfitabilityData, SalesRecord } from '../types'

const fmt = (n:number)=> formatInt(Math.round(n))
export function ProfitabilityScreen({sales,inventory,profitability}:{sales:SalesRecord[];inventory:InventoryItem[];profitability?:ProfitabilityData|null}){
 const months=useMemo(()=>Array.from(new Set([...sales.map(s=>s.businessDate.slice(0,7)),...(profitability?.historicalSales||[]).map(h=>h.month)])).sort(),[sales,profitability])
 const [period,setPeriod]=useState<string>('all')
 const margin=profitability?.marginOnInclVat ?? 0.278
 const rows=(['branch1','branch2'] as BranchId[]).map(br=>{
  const s=sales.filter(x=>x.branchId===br&&(period==='all'||x.businessDate.startsWith(period)))
  const hist=(profitability?.historicalSales||[]).filter(h=>h.branchId===br&&(period==='all'||h.month===period))
  const days=new Set(s.map(x=>x.businessDate)).size+hist.reduce((a,h)=>a+(h.days||0),0)
  const dawatechTotal=s.reduce((a,x)=>a+x.totalInclVat,0)
  const total=dawatechTotal+hist.reduce((a,h)=>a+h.totalInclVat,0)
  const count=s.length+hist.reduce((a,h)=>a+(h.orders||0),0)
  const profit=dawatechTotal*margin+hist.reduce((a,h)=>a+h.profit,0)
  const inv=inventory.filter(i=>i.branchId===br).reduce((a,i)=>a+i.costValue,0)
  const purch=(profitability?.purchases||[]).filter(p=>(!p.branchId||p.branchId===br)&&(period==='all'||p.month===period))
  return {br,total,count,days,daily:days?total/days:0,invoice:count?total/count:0,profit,dailyProfit:days?profit/days:0,inv,purchTotal:purch.reduce((a,p)=>a+p.totalInclVat,0),purchCount:purch.reduce((a,p)=>a+p.count,0)}
 })
 const max=Math.max(...rows.map(r=>r.total),1)
 return <div className="screen-enter">
  <div className="page-header"><h1 className="page-title">الربحية والمشتريات</h1><p className="page-subtitle">المبيعات والربح شاملين التاريخي (ABC/دفترة) ودوا تك، والمشتريات والمخزون بالتكلفة</p></div>
  <div style={{display:'flex',gap:8,flexWrap:'wrap',margin:'12px 0'}}>
   <button className={period==='all'?'btn btn-primary':'btn btn-ghost'} onClick={()=>setPeriod('all')}>الكل</button>
   {months.map(m=><button key={m} className={period===m?'btn btn-primary':'btn btn-ghost'} onClick={()=>setPeriod(m)}>{m}</button>)}
   <a className="btn btn-ghost" href="./collections/">لوحة التحصيل</a>
  </div>
  {rows.map(r=><section key={r.br} className="card" style={{marginBottom:14,padding:16}}>
   <h3>{BRANCH_META[r.br].name}</h3>
   <div style={{height:10,background:'var(--border)',borderRadius:99,overflow:'hidden'}}><div style={{height:'100%',width:`${100*r.total/max}%`,background:BRANCH_META[r.br].colorLight}}/></div>
   <div className="grid-3" style={{marginTop:14}}>
    {[['إجمالي المبيعات',fmt(r.total)+' ر.س'],['متوسط المبيعات اليومي',fmt(r.daily)+' ر.س'],['متوسط الفاتورة',fmt(r.invoice)+' ر.س'],['عدد الطلبات / أيام العمل',`${fmt(r.count)} / ${r.days}`],['الربح الإجمالي (فعلي + تقديري)',fmt(r.profit)+' ر.س'],['متوسط الربح اليومي',fmt(r.dailyProfit)+' ر.س'],['هامش الربح المستخدم',(margin*100).toFixed(1)+'% من شامل الضريبة'],['المخزون الحالي بالتكلفة',fmt(r.inv)+' ر.س'],['المشتريات المسجلة',r.purchCount?fmt(r.purchTotal)+' ر.س':'بانتظار تصدير المشتريات'],['عدد أوامر/فواتير الشراء',r.purchCount?fmt(r.purchCount):'—']].map(([k,v])=><div key={k} className="kpi-card"><div className="kpi-label">{k}</div><div className="kpi-value num">{v}</div></div>)}
   </div>
  </section>)}
  {profitability?.abcHistory?.length ? <section className="card" style={{padding:16}}><h3>ربح فعلي تاريخي — الفرع الأول (ABC، قبل الضريبة)</h3>
   <div style={{overflowX:'auto'}}><table className="data-table"><thead><tr><th>السنة</th><th>المبيعات</th><th>الربح الإجمالي</th><th>الهامش</th><th>الطلبات</th></tr></thead>
   <tbody>{profitability.abcHistory.map(h=><tr key={h.year}><td>{h.year}</td><td>{fmt(h.salesPreVat)}</td><td>{fmt(h.profit)}</td><td>{h.marginPreVat.toFixed(2)}%</td><td>{fmt(h.orders)}</td></tr>)}</tbody></table></div></section>:null}
  <p className="muted" style={{marginTop:12}}>{profitability?.methodNote||'الربح تقديري بهامش ABC الفعلي للفرع الأول 2026، وليس ربحًا محاسبيًا نهائيًا؛ لا يشمل الرواتب والإيجار والمصروفات. المشتريات تظهر بعد تصدير أوامر الشراء/فواتير الموردين من دوا تك في التحديث اليومي.'}</p>
 </div>
}
