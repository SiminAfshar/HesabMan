import { useEffect, useState } from 'react'
import { getMonthlySummary } from '../lib/transactions'
import type { MonthlySummary } from '../lib/transactions'

const formatter = new Intl.NumberFormat('fa-IR')

const months = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
]

type SummaryCardsProps = {
  refreshKey: number
}

export default function SummaryCards({
  refreshKey,
}: SummaryCardsProps) {
  const [summary, setSummary] = useState<MonthlySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    setLoading(true)
    setError('')

    getMonthlySummary()
      .then((data) => {
        if (active) setSummary(data)
      })
      .catch((error: unknown) => {
        if (active) {
          setError(
            error instanceof Error
              ? error.message
              : 'دریافت خلاصه انجام نشد.',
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

  if (loading) {
    return <p role="status">در حال محاسبهٔ خلاصهٔ ماه…</p>
  }

  if (error) {
    return <p role="alert">{error}</p>
  }

  if (!summary) {
    return null
  }

  const cards = [
    { title: 'درآمد ماه', amount: summary.income },
    { title: 'هزینه ماه', amount: summary.expense },
    { title: 'مانده ماه', amount: summary.balance },
  ]

  return (
    <section style={{ marginTop: 32 }}>
      <h2>
        خلاصهٔ {months[summary.month - 1]}{' '}
        {formatter.format(summary.year)}
      </h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 16,
        }}
      >
        {cards.map((card) => (
          <article
            key={card.title}
            style={{
              border: '1px solid #666',
              borderRadius: 16,
              padding: 24,
            }}
          >
            <h3>{card.title}</h3>
            <p>{formatter.format(card.amount)} تومان</p>
          </article>
        ))}
      </div>

      <p>ماندهٔ ماه برابر با درآمد منهای هزینهٔ همین ماه است.</p>
    </section>
  )
}