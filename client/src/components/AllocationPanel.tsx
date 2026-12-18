import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getAllocationIncomes, getAllocationPlan, saveAllocationPlan } from '../lib/allocations'
import type { IncomeOption } from '../lib/allocations'
import { percentPoints, shareAmount } from '../lib/allocationMath'
import AllocationDonut from './AllocationDonut'
import { ALLOCATION_COLORS, defaultAllocationColor, DEFAULT_REMAINING_COLOR, normalizeAllocationColor } from '../lib/allocationColors'
import './AllocationColors.css'
import { formatPersianDate } from '../lib/persianDates'

type Rule = { title: string; percent: string; color: string }
const money = new Intl.NumberFormat('fa-IR')
const examples: Rule[] = [
  { title: 'خرج خانه', percent: '10', color: defaultAllocationColor(0) },
  { title: 'پس‌انداز', percent: '5', color: defaultAllocationColor(1) },
]

export default function AllocationPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [incomes, setIncomes] = useState<IncomeOption[]>([])
  const [incomeId, setIncomeId] = useState(0)
  const [rules, setRules] = useState<Rule[]>([])
  const [remainingColor, setRemainingColor] = useState(DEFAULT_REMAINING_COLOR)
  const [loading, setLoading] = useState(true)
  const [planLoading, setPlanLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [planError, setPlanError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getAllocationIncomes().then((items) => {
      if (!active) return
      setIncomes(items)
      setIncomeId((previous) => items.some(x => x.id === previous) ? previous : items[0]?.id ?? 0)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'دریافت درآمدها انجام نشد.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey])

  useEffect(() => {
    let active = true
    setMessage('')
    setPlanError('')
    setRules([])
    setRemainingColor(DEFAULT_REMAINING_COLOR)
    if (!incomeId) { setPlanLoading(false); return }
    setPlanLoading(true)
    getAllocationPlan(incomeId).then((plan) => {
      if (active) {
        setRules(plan.rules.map((x, index) => ({ title: x.title, percent: String(x.percent), color: normalizeAllocationColor(x.color, defaultAllocationColor(index)) })))
        setRemainingColor(normalizeAllocationColor(plan.remainingColor, DEFAULT_REMAINING_COLOR))
      }
    }).catch((reason: unknown) => {
      if (active) setPlanError(reason instanceof Error ? reason.message : 'دریافت سهم‌ها انجام نشد.')
    }).finally(() => { if (active) setPlanLoading(false) })
    return () => { active = false }
  }, [incomeId, refreshKey])

  const income = incomes.find(x => x.id === incomeId)
  const points = rules.map(x => percentPoints(x.percent))
  const totalPoints = points.reduce<number>((sum, x) => sum + (x ?? 0), 0)
  const validAmount = income ? Number.isSafeInteger(income.amount) : false
  const shares = rules.map((_, index) => shareAmount(income?.amount ?? 0, points[index] ?? 0))
  const allocated = shares.reduce((sum, x) => sum + x, 0)
  const remaining = (income?.amount ?? 0) - allocated
  const invalid = rules.some((x, index) => !x.title.trim() || points[index] === null) || totalPoints > 10000
  const busy = loading || planLoading || saving

  function changeRule(index: number, patch: Partial<Rule>) {
    setMessage('')
    setRules(previous => previous.map((row, i) => i === index ? { ...row, ...patch } : row))
  }

  function resetColors() {
    setRules(previous => previous.map((row, index) => ({ ...row, color: defaultAllocationColor(index) })))
    setRemainingColor(DEFAULT_REMAINING_COLOR)
    setMessage('رنگ‌های پیش‌فرض انتخاب شدند؛ برای ثبت، ذخیره را بزن.')
  }

  function addRule() {
    const nextColor = ALLOCATION_COLORS.find(color => !rules.some(row => row.color === color))
      ?? defaultAllocationColor(rules.length)
    setRules(previous => [...previous, { title: '', percent: '', color: nextColor }])
    setMessage('')
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || invalid || !income || !validAmount || error || planError) return
    setSaving(true)
    setMessage('')
    setPlanError('')
    try {
      const result = await saveAllocationPlan(incomeId, rules.map((row, i) => ({
        title: row.title.trim(), percent: points[i]! / 100, color: row.color,
      })), remainingColor)
      setRules(result.rules.map((x, index) => ({ title: x.title, percent: String(x.percent), color: normalizeAllocationColor(x.color, defaultAllocationColor(index)) })))
      setRemainingColor(normalizeAllocationColor(result.remainingColor, DEFAULT_REMAINING_COLOR))
      setMessage('سهم‌های این درآمد ذخیره شدند.')
    } catch (reason: unknown) {
      setMessage(reason instanceof Error ? reason.message : 'ذخیره انجام نشد؛ دوباره تلاش کن.')
    } finally { setSaving(false) }
  }

  return (
    <section className="hm-budget">
      <div className="hm-section-heading">
        <div><h2>درآمدت را سهم‌بندی کن</h2><p>برای خانه، پس‌انداز و هدف‌های دیگر درصد تعیین کن.</p></div>
        <span className="hm-tag">بودجه‌بندی درصدی</span>
      </div>
      <p className="hm-note">سهم‌ها بودجهٔ اختصاص‌یافته‌اند. هنگام خرج‌کردن، هزینهٔ واقعی را در بخش درآمد و هزینه ثبت کن.</p>
      {loading ? <p role="status">در حال دریافت درآمدها…</p> : error ? <p role="alert">{error}</p> : !incomes.length ? (
        <p>ابتدا یک درآمد مثل حقوق را در بخش «درآمد و هزینه» ثبت کن.</p>
      ) : (
        <>
          <label htmlFor="budget-income">انتخاب درآمد
            <select id="budget-income" value={incomeId} disabled={busy} onChange={event => setIncomeId(Number(event.target.value))}>
              {incomes.map(item => <option key={item.id} value={item.id}>{item.title} — {money.format(item.amount)} تومان — {formatPersianDate(item.date)}</option>)}
            </select>
          </label>
          <p className="hm-caption">۱۰۰ درآمد اخیر قابل انتخاب‌اند. سهم‌ها برای هر درآمد جدا ذخیره می‌شوند.</p>
          {planLoading ? <p role="status">در حال دریافت سهم‌ها…</p> : planError ? <p role="alert">{planError}</p> : (
            <form className="hm-budget-form" onSubmit={handleSave}>
              {!validAmount && <p role="alert">مبلغ این درآمد خارج از محدودهٔ محاسبهٔ دقیق مرورگر است.</p>}
              <div className="hm-rule-heading"><h3>سهم‌ها</h3>
                <div className="hm-color-actions">
                <button type="button" disabled={busy} onClick={() => { setRules(examples.map(x => ({ ...x }))); setMessage('نمونه درج شد؛ برای ثبت، ذخیره را بزن.')}}>نمونهٔ خانه و پس‌انداز</button>
                <button type="button" disabled={busy} onClick={resetColors}>رنگ‌های پیش‌فرض</button>
                </div>
              </div>
              {rules.length === 0 && <p>هنوز سهمی ثبت نشده؛ یک سهم اضافه کن یا از نمونه استفاده کن.</p>}
              {rules.map((row, index) => <div className="hm-rule-row" key={index}>
                <label htmlFor={`budget-title-${index}`}>عنوان سهم
                  <input id={`budget-title-${index}`} required maxLength={80} value={row.title} disabled={saving} placeholder="مثلاً خرج خانه" onChange={event => changeRule(index, { title: event.target.value })} />
                </label>
                <label htmlFor={`budget-percent-${index}`}>درصد
                  <input id={`budget-percent-${index}`} type="number" dir="ltr" required min="0.01" max="100" step="0.01" value={row.percent} disabled={saving} onChange={event => changeRule(index, { percent: event.target.value })} />
                </label>
                <label htmlFor={`budget-color-${index}`} className="hm-rule-color">رنگ سهم
                  <input id={`budget-color-${index}`} className="hm-color-input" type="color" value={row.color} disabled={saving} onChange={event => changeRule(index, { color: event.target.value })} />
                </label>
                <div className="hm-share-result"><span>مبلغ سهم</span><strong>{money.format(shares[index])}<small> تومان</small></strong></div>
                <button type="button" className="hm-danger" disabled={busy} aria-label={`حذف سهم ${row.title || index + 1}`} onClick={() => { setRules(previous => previous.filter((_, i) => i !== index)); setMessage('')}}>حذف</button>
              </div>)}
              <button type="button" disabled={busy || rules.length >= 20} onClick={addRule}>＋ افزودن سهم</button>
              {rules.some((row, index) => row.percent !== '' && points[index] === null) && <p role="alert">درصد هر سهم باید بیشتر از صفر و حداکثر ۱۰۰، با حداکثر دو رقم اعشار باشد.</p>}
              {totalPoints > 10000 && <p role="alert">مجموع درصدها بیشتر از ۱۰۰٪ است؛ درصد سهم‌ها را کم کن.</p>}
              <div className="hm-remaining-color">
                <label htmlFor="budget-remaining-color">رنگ باقی‌مانده</label>
                <input id="budget-remaining-color" className="hm-color-input" type="color" value={remainingColor} disabled={saving} onChange={event => { setRemainingColor(event.target.value); setMessage('') }} />
                <code dir="ltr">{remainingColor}</code>
              </div>
              <AllocationDonut
                incomeAmount={income?.amount ?? 0}
                rules={rules.map((row, index) => ({ title: row.title, points: points[index], color: row.color }))}
                remainingColor={remainingColor}
              />
              <div className="hm-budget-totals">
                <div><span>مبلغ درآمد</span><strong>{money.format(income?.amount ?? 0)} <small>تومان</small></strong></div>
                <div><span>مجموع سهم‌ها</span><strong>{money.format(totalPoints / 100)}٪</strong></div>
                <div><span>اختصاص‌یافته</span><strong>{money.format(allocated)} <small>تومان</small></strong></div>
                <div className={remaining < 0 ? 'hm-negative' : ''}><span>باقی‌مانده</span><strong>{money.format(remaining)} <small>تومان</small></strong></div>
              </div>
              <p className="hm-caption">مبلغ سهم‌ها به تومان کامل رو به پایین محاسبه می‌شود؛ اختلاف گردکردن در باقی‌مانده می‌ماند.</p>
              <button type="submit" disabled={busy || invalid || !validAmount}>{saving ? 'در حال ذخیره…' : 'ذخیرهٔ سهم‌های این درآمد'}</button>
            </form>
          )}
        </>
      )}
      {message && <p role="status" style={{ whiteSpace: 'pre-line' }}>{message}</p>}
    </section>
  )
}
