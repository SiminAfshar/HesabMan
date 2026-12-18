import { useEffect, useId, useState } from 'react'
import AllocationDonut from './AllocationDonut'
import { getDashboard } from '../lib/planningApi'
import type { DashboardData } from '../lib/planningApi'
import { getAllocationIncomes, getAllocationPlan } from '../lib/allocations'
import type { AllocationPlan, IncomeOption } from '../lib/allocations'
import { PERSIAN_MONTHS, formatPersianDate } from '../lib/persianDates'
import './Planning.css'

const money = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 })
type Part = { title: string; value: number; color: string }
export function MoneyDonut({ title, subtitle, parts }: { title: string; subtitle: string; parts: Part[] }) {
  const id = useId()
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  let offset = 0
  return <div className="hm-money-donut">
    <h3>{title}</h3><p>{subtitle}</p>
    <div className="hm-money-donut-graphic">
      <svg viewBox="0 0 220 220" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{total ? parts.map(x => `${x.title}: ${money.format(x.value)} تومان`).join('؛ ') : 'در این ماه اطلاعاتی ثبت نشده است.'}</desc>
        <circle cx="110" cy="110" r="84" fill="none" stroke="#26344c" strokeWidth="24" />
        <g transform="rotate(-90 110 110)">{parts.filter(x => x.value > 0).map(part => {
          const size = part.value / total * 100
          const start = offset; offset += size
          return <circle key={part.title} cx="110" cy="110" r="84" fill="none" stroke={part.color} strokeWidth="24"
            pathLength={100} strokeDasharray={`${size} ${100 - size}`} strokeDashoffset={-start}>
            <title>{`${part.title}: ${money.format(part.value)} تومان`}</title></circle>
        })}</g>
      </svg>
      <div aria-hidden="true"><small>مجموع</small><strong>{money.format(total)}</strong><small>تومان</small></div>
    </div>
    {!total && <p>در این ماه اطلاعاتی ثبت نشده است.</p>}
    <ul className="hm-money-legend">{parts.map(part => <li key={part.title}><span style={{ background: part.color }} aria-hidden="true" />{part.title}<strong>{money.format(part.value)} <small>تومان</small></strong></li>)}</ul>
  </div>
}

export default function DashboardPanel({ refreshKey, active }: { refreshKey: number; active: boolean }) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [incomes, setIncomes] = useState<IncomeOption[]>([])
  const [incomeId, setIncomeId] = useState(0)
  const [plan, setPlan] = useState<AllocationPlan | null>(null)
  const [error, setError] = useState('')
  const [planError, setPlanError] = useState('')
  const [reload, setReload] = useState(0)
  const [planLoading, setPlanLoading] = useState(false)
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    let alive = true
    async function load() {
      try {
        const [summary, choices] = await Promise.all([getDashboard(controller.signal), getAllocationIncomes()])
        if (!alive) return
        setData(summary); setIncomes(choices); setError('')
        setIncomeId(previous => choices.some(x => x.id === previous) ? previous : choices[0]?.id ?? 0)
      } catch (reason) { if (alive) setError(reason instanceof Error ? reason.message : 'دریافت نمودار انجام نشد.') }
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => { alive = false; controller.abort(); window.clearInterval(timer) }
  }, [refreshKey, active, reload])
  useEffect(() => {
    if (!active) return
    let alive = true
    setPlan(null); setPlanError('')
    if (!incomeId) { setPlanLoading(false); return }
    setPlanLoading(true)
    getAllocationPlan(incomeId).then(value => { if (alive) setPlan(value) })
      .catch(reason => { if (alive) setPlanError(reason instanceof Error ? reason.message : 'دریافت بودجه انجام نشد.') })
      .finally(() => { if (alive) setPlanLoading(false) })
    return () => { alive = false }
  }, [incomeId, refreshKey, active, reload])
  return <section className="hm-dashboard-panel">
    <div className="hm-planning-heading"><div><h2>نمای مالی ماه</h2><p>{data ? `${PERSIAN_MONTHS[data.month - 1]} ${money.format(data.year)}` : 'در حال دریافت اطلاعات…'}</p></div><button type="button" onClick={() => setReload(x => x + 1)}>تازه‌سازی</button></div>
    {error && <p role="alert">{error}</p>}
    {data && <>
      <div className="hm-dashboard-stats">{[
        { title: 'درآمد ماه', value: data.income, color: '#45cba4' },
        { title: 'هزینه ماه', value: data.expense, color: '#ef8598' },
        { title: 'مانده ماه', value: data.income - data.expense, color: '#5d8dff' },
      ].map(x => <div key={x.title} style={{ borderTopColor: x.color }}><span>{x.title}</span><strong>{money.format(x.value)} <small>تومان</small></strong></div>)}</div>
      <div className="hm-dashboard-charts">
        <MoneyDonut title="درآمد و هزینه" subtitle="نسبت مبلغ درآمد و هزینه‌های ثبت‌شده در ماه جاری" parts={[{ title: 'درآمد', value: data.income, color: '#45cba4' }, { title: 'هزینه', value: data.expense, color: '#ef8598' }]} />
        <MoneyDonut title="وضعیت اقساط ماه" subtitle="بر اساس مبلغ اقساطی که سررسیدشان در این ماه است" parts={[{ title: 'پرداخت‌شده', value: data.paidInstallments, color: '#5d8dff' }, { title: 'پرداخت‌نشده', value: data.unpaidInstallments, color: '#f3b65b' }]} />
      </div>
    </>}
    <div className="hm-dashboard-budget"><label htmlFor="dashboard-income">نمودار بودجه یک درآمد (۱۰۰ درآمد اخیر)</label><select id="dashboard-income" value={incomeId} onChange={event => setIncomeId(Number(event.target.value))} disabled={!incomes.length}>
      {!incomes.length && <option value={0}>هنوز درآمدی ثبت نشده</option>}{incomes.map(x => <option key={x.id} value={x.id}>{x.title} — {money.format(x.amount)} تومان — {formatPersianDate(x.date)}</option>)}
    </select>
    {planError && <p role="alert">{planError}</p>}{planLoading ? <p role="status">در حال دریافت بودجه…</p> : plan && <AllocationDonut incomeAmount={plan.incomeAmount} remainingColor={plan.remainingColor} rules={plan.rules.map(x => ({ title: x.title, points: Math.round(x.percent * 100), color: x.color }))} />}
    <p className="hm-caption">نمودار بودجه سهم برنامه‌ریزی‌شده را نشان می‌دهد؛ هزینه واقعی در نمودار درآمد و هزینه محاسبه می‌شود.</p></div>
  </section>
}
