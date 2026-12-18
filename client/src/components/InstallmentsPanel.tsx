import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createInstallment, getInstallments, payInstallment } from '../lib/installments'
import type { Installment } from '../lib/installments'
import PersianDatePicker from './PersianDatePicker'

const numberFormatter = new Intl.NumberFormat('fa-IR')
function formatDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(year, month - 1, day))
}
function sortRows(rows: Installment[]) {
  return [...rows].sort((a, b) => Number(a.isPaid) - Number(b.isPaid) || a.dueDate.localeCompare(b.dueDate) || a.id - b.id).slice(0, 100)
}
export default function InstallmentsPanel({ onPaid }: { onPaid: () => void }) {
  const [installments, setInstallments] = useState<Installment[]>([])
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [payingId, setPayingId] = useState<number | null>(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const busy = saving || payingId !== null

  useEffect(() => {
    let active = true
    getInstallments().then(items => { if (active) setInstallments(items) })
      .catch((error: unknown) => { if (active) setLoadError(error instanceof Error ? error.message : 'دریافت اقساط انجام نشد.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || loading || loadError) return
    const numericAmount = Number(amount)
    if (!title.trim()) { setMessage('عنوان قسط را وارد کن.'); return }
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) { setMessage('مبلغ را به تومان، مثبت و بدون اعشار وارد کن.'); return }
    if (!dueDate) { setMessage('تاریخ سررسید را انتخاب کن.'); return }
    setSaving(true)
    setMessage('')
    try {
      const created = await createInstallment({ title: title.trim(), amount: numericAmount, dueDate, description: description.trim() || null })
      setInstallments(previous => sortRows([created, ...previous]))
      setTitle(''); setAmount(''); setDueDate(''); setDescription('')
      setMessage('قسط با موفقیت ثبت شد.')
    } catch (error: unknown) { setMessage(error instanceof Error ? error.message : 'ثبت قسط انجام نشد.') }
    finally { setSaving(false) }
  }

  async function handlePay(row: Installment) {
    if (busy || row.isPaid) return
    if (!window.confirm(`پرداخت «${row.title}» به مبلغ ${numberFormatter.format(row.amount)} تومان با تاریخ امروز ثبت شود؟`)) return
    setPayingId(row.id)
    setMessage('')
    try {
      const updated = await payInstallment(row.id)
      setInstallments(previous => sortRows(previous.map(item => item.id === updated.id ? updated : item)))
      setMessage('پرداخت قسط و هزینهٔ آن ثبت شد.')
      onPaid()
    } catch (error: unknown) { setMessage(error instanceof Error ? error.message : 'پرداخت ثبت نشد.') }
    finally { setPayingId(null) }
  }

  return <section dir="rtl" style={{ marginTop: 32 }}>
    <h2>مدیریت اقساط</h2><p>هر قسط را با مبلغ و سررسید خودش ثبت کن.</p>
    <form onSubmit={handleSubmit}><fieldset disabled={busy || loading || Boolean(loadError)} style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      <legend>ثبت قسط جدید</legend>
      <label htmlFor="installment-title">عنوان قسط<input id="installment-title" required maxLength={150} value={title} onChange={event => setTitle(event.target.value)} placeholder="مثلاً قسط اول وام" /></label>
      <label htmlFor="installment-amount">مبلغ به تومان<input id="installment-amount" type="number" required min={1} max={Number.MAX_SAFE_INTEGER} step={1} dir="ltr" value={amount} onChange={event => setAmount(event.target.value)} /></label>
      <PersianDatePicker id="installment-due-date" label="تاریخ سررسید" value={dueDate} onChange={setDueDate} required disabled={busy || loading || Boolean(loadError)} />
      <label htmlFor="installment-description">توضیحات اختیاری<textarea id="installment-description" rows={3} maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} /></label>
      <button type="submit">{saving ? 'در حال ثبت…' : 'ثبت قسط'}</button>
    </fieldset></form>
    {message && <p role="status" style={{ whiteSpace: 'pre-line' }}>{message}</p>}
    <h2 style={{ marginTop: 32 }}>فهرست اقساط</h2><p>حداکثر ۱۰۰ قسط؛ پرداخت‌نشده‌ها با نزدیک‌ترین سررسید ابتدا نمایش داده می‌شوند.</p>
    {loading ? <p role="status">در حال دریافت اقساط…</p> : loadError ? <p role="alert">{loadError}</p> : !installments.length ? <p>هنوز قسطی ثبت نکرده‌ای.</p> : <div style={{ overflowX: 'auto' }}><table><thead><tr><th scope="col">عنوان</th><th scope="col">مبلغ ـ تومان</th><th scope="col">سررسید</th><th scope="col">وضعیت</th><th scope="col">توضیحات</th><th scope="col">عملیات</th></tr></thead><tbody>
      {installments.map(row => <tr key={row.id}><td>{row.title}</td><td>{numberFormatter.format(row.amount)}</td><td>{formatDate(row.dueDate)}</td><td>{row.isPaid ? 'پرداخت‌شده' : 'در انتظار پرداخت'}</td><td>{row.description || '—'}</td><td>{row.isPaid ? 'پرداخت ثبت شده' : <button type="button" disabled={busy} onClick={() => handlePay(row)}>{payingId === row.id ? 'در حال ثبت پرداخت…' : 'پرداخت قسط'}</button>}</td></tr>)}
    </tbody></table></div>}
  </section>
}
