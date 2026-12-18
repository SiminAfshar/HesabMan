import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createTransaction,
  deleteTransaction,
  getTransactions,
  updateTransaction,
} from '../lib/transactions'
import type { Transaction } from '../lib/transactions'
import PersianDatePicker from './PersianDatePicker'

const numberFormatter = new Intl.NumberFormat('fa-IR')

function normalizeText(value: string) {
  return value
    .normalize('NFKC')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u200d]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('fa-IR')
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)

  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'medium',
  }).format(new Date(year, month - 1, day))
}

const inputStyle = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box' as const,
}

type TransactionsPanelProps = {
  onChanged: () => void
  refreshKey?: number
}

export default function TransactionsPanel({
  onChanged,
  refreshKey = 0,
}: TransactionsPanelProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([])

  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<1 | 2>(2)
  const [date, setDate] = useState('')
  const [description, setDescription] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')

  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | '1' | '2'>('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const busy = saving || deletingId !== null

  useEffect(() => {
    let active = true

    setLoading(true)
    setLoadError('')

    getTransactions()
      .then((items) => {
        if (active) setTransactions(items)
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'دریافت تراکنش‌ها انجام نشد.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [refreshKey])

  function resetForm() {
    setEditingId(null)
    setTitle('')
    setAmount('')
    setType(2)
    setDate('')
    setDescription('')
  }

  function startEditing(transaction: Transaction) {
    if (busy) return

    setEditingId(transaction.id)
    setTitle(transaction.title)
    setAmount(String(transaction.amount))
    setType(transaction.type)
    setDate(transaction.date)
    setDescription(transaction.description ?? '')
    setMessage('')
  }

  function cancelEditing() {
    resetForm()
    setMessage('')
  }

  function clearFilters() {
    setSearch('')
    setTypeFilter('all')
    setFromDate('')
    setToDate('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (busy) return

    setMessage('')

    const numericAmount = Number(amount)

    if (!title.trim()) {
      setMessage('عنوان را وارد کن.')
      return
    }

    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setMessage('مبلغ را به تومان، مثبت و بدون اعشار وارد کن.')
      return
    }

    if (!date) {
      setMessage('تاریخ را انتخاب کن.')
      return
    }

    const payload = {
      title: title.trim(),
      amount: numericAmount,
      type,
      date,
      description: description.trim() || null,
    }

    const currentEditingId = editingId

    setSaving(true)

    try {
      const saved =
        currentEditingId !== null
          ? await updateTransaction(currentEditingId, payload)
          : await createTransaction(payload)

      setTransactions((previous) => {
        const remaining = previous.filter(
          (item) => item.id !== saved.id,
        )

        return [saved, ...remaining]
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.id - a.id,
          )
          .slice(0, 100)
      })

      resetForm()

      setMessage(
        currentEditingId !== null
          ? 'تراکنش ویرایش شد.'
          : 'تراکنش با موفقیت ثبت شد.',
      )

      onChanged()
    } catch (error: unknown) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'ذخیرهٔ تراکنش انجام نشد.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(transaction: Transaction) {
    if (busy || editingId === transaction.id) return

    const confirmed = window.confirm(
      `تراکنش «${transaction.title}» حذف شود؟`,
    )

    if (!confirmed) return

    setDeletingId(transaction.id)
    setMessage('')

    try {
      await deleteTransaction(transaction.id)

      setTransactions((previous) =>
        previous.filter((item) => item.id !== transaction.id),
      )

      setMessage('تراکنش حذف شد.')
      onChanged()
    } catch (error: unknown) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'حذف تراکنش انجام نشد.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  const searchText = normalizeText(search)

  const invalidDateRange =
    fromDate !== '' &&
    toDate !== '' &&
    fromDate > toDate

  const filteredTransactions = transactions.filter((transaction) => {
    if (invalidDateRange) return false

    const matchesType =
      typeFilter === 'all' ||
      Number(transaction.type) === Number(typeFilter)

    const matchesSearch =
      !searchText ||
      normalizeText(transaction.title).includes(searchText) ||
      normalizeText(transaction.description ?? '').includes(searchText)

    const matchesFromDate =
      !fromDate || transaction.date >= fromDate

    const matchesToDate =
      !toDate || transaction.date <= toDate

    return (
      matchesType &&
      matchesSearch &&
      matchesFromDate &&
      matchesToDate
    )
  })

  return (
    <section dir="rtl" style={{ marginTop: 32 }}>
      <h2>
        {editingId !== null
          ? 'ویرایش تراکنش'
          : 'ثبت درآمد یا هزینه'}
      </h2>

      <form
        onSubmit={handleSubmit}
        style={{ display: 'grid', gap: 16, maxWidth: 480 }}
      >
        <fieldset
          disabled={busy}
          style={{ display: 'grid', gap: 16, minWidth: 0 }}
        >
          <legend>مشخصات تراکنش</legend>

          <label htmlFor="transaction-title">
            عنوان
            <input
              id="transaction-title"
              required
              maxLength={150}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="مثلاً خرید مواد غذایی"
              style={inputStyle}
            />
          </label>

          <label htmlFor="transaction-type">
            نوع تراکنش
            <select
              id="transaction-type"
              value={type}
              onChange={(event) =>
                setType(event.target.value === '1' ? 1 : 2)
              }
              style={inputStyle}
            >
              <option value={2}>هزینه</option>
              <option value={1}>درآمد</option>
            </select>
          </label>

          <label htmlFor="transaction-amount">
            مبلغ به تومان
            <input
              id="transaction-amount"
              type="number"
              required
              min={1}
              max={Number.MAX_SAFE_INTEGER}
              step={1}
              dir="ltr"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              style={inputStyle}
            />
          </label>

          <PersianDatePicker id="transaction-date" label="تاریخ" value={date} onChange={setDate} required disabled={busy} />

          <label htmlFor="transaction-description">
            توضیحات اختیاری
            <textarea
              id="transaction-description"
              maxLength={1000}
              rows={3}
              value={description}
              onChange={(event) =>
                setDescription(event.target.value)
              }
              style={inputStyle}
            />
          </label>

          <button type="submit">
            {saving
              ? 'در حال ذخیره…'
              : editingId !== null
                ? 'ذخیره تغییرات'
                : 'ثبت تراکنش'}
          </button>

          {editingId !== null && (
            <button type="button" onClick={cancelEditing}>
              انصراف از ویرایش
            </button>
          )}
        </fieldset>
      </form>

      {message && (
        <p role="status" style={{ whiteSpace: 'pre-line' }}>
          {message}
        </p>
      )}

      <h2 style={{ marginTop: 32 }}>آخرین تراکنش‌ها</h2>
      <p>جست‌وجو و فیلتر روی حداکثر ۱۰۰ تراکنش اخیر اعمال می‌شوند.</p>
      <p>تاریخ‌ها را از تقویم شمسی انتخاب کن.</p>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'end',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <label htmlFor="transaction-search">
          جست‌وجو در عنوان و توضیحات
          <input
            id="transaction-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="مثلاً حقوق یا خرید"
            style={{ display: 'block' }}
          />
        </label>

        <label htmlFor="transaction-type-filter">
          فیلتر نوع تراکنش
          <select
            id="transaction-type-filter"
            value={typeFilter}
            onChange={(event) => {
              const value = event.target.value

              setTypeFilter(
                value === '1' || value === '2' ? value : 'all',
              )
            }}
            style={{ display: 'block' }}
          >
            <option value="all">همه</option>
            <option value="1">درآمدها</option>
            <option value="2">هزینه‌ها</option>
          </select>
        </label>

        <PersianDatePicker id="filter-from-date" label="از تاریخ" value={fromDate} onChange={setFromDate} />

        <PersianDatePicker id="filter-to-date" label="تا تاریخ" value={toDate} onChange={setToDate} />

        <button type="button" onClick={clearFilters}>
          پاک کردن فیلترها
        </button>
      </div>

      {invalidDateRange && (
        <p role="alert">
          تاریخ شروع باید قبل از تاریخ پایان یا برابر با آن باشد.
        </p>
      )}

      {loading ? (
        <p role="status">در حال دریافت…</p>
      ) : loadError ? (
        <p role="alert">{loadError}</p>
      ) : invalidDateRange ? null : (
        <>
          <p role="status">
            نمایش {numberFormatter.format(filteredTransactions.length)}
            {' از '}
            {numberFormatter.format(transactions.length)}
            {' تراکنش'}
          </p>

          {filteredTransactions.length === 0 ? (
            <p>
              {transactions.length === 0
                ? 'هنوز تراکنشی ثبت نکرده‌ای.'
                : 'تراکنشی با این جست‌وجو و فیلتر پیدا نشد.'}
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  textAlign: 'right',
                  borderSpacing: '12px',
                }}
              >
                <thead>
                  <tr>
                    <th scope="col">عنوان</th>
                    <th scope="col">نوع</th>
                    <th scope="col">مبلغ ـ تومان</th>
                    <th scope="col">تاریخ</th>
                    <th scope="col">توضیحات</th>
                    <th scope="col">عملیات</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredTransactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>{transaction.title}</td>
                      <td>
                        {transaction.type === 1 ? 'درآمد' : 'هزینه'}
                      </td>
                      <td>
                        {numberFormatter.format(transaction.amount)}
                      </td>
                      <td>{formatDate(transaction.date)}</td>
                      <td>{transaction.description || '—'}</td>
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEditing(transaction)}
                          >
                            ویرایش
                          </button>

                          <button
                            type="button"
                            disabled={
                              busy || editingId === transaction.id
                            }
                            onClick={() => handleDelete(transaction)}
                            aria-label={`حذف تراکنش ${transaction.title}`}
                          >
                            {deletingId === transaction.id
                              ? 'در حال حذف…'
                              : 'حذف'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}