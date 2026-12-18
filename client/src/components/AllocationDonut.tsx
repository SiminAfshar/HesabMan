import { useId } from 'react'
import { shareAmount } from '../lib/allocationMath'
import { ALLOCATION_COLORS, defaultAllocationColor, DEFAULT_REMAINING_COLOR, normalizeAllocationColor } from '../lib/allocationColors'
import './AllocationDonut.css'

type DonutRule = {
  title: string
  points: number | null
  color?: string | null
}

type AllocationDonutProps = {
  incomeAmount: number
  rules: DonutRule[]
  remainingColor?: string | null
}

const numberFormatter = new Intl.NumberFormat('fa-IR', {
  maximumFractionDigits: 2,
})

export default function AllocationDonut({
  incomeAmount,
  rules,
  remainingColor,
}: AllocationDonutProps) {
  const chartId = useId()
  const totalPoints = rules.reduce((sum, row) => sum + (row.points ?? 0), 0)

  const valid =
    Number.isSafeInteger(incomeAmount) &&
    incomeAmount > 0 &&
    totalPoints <= 10000 &&
    rules.length <= ALLOCATION_COLORS.length &&
    rules.every(row =>
      row.title.trim() !== '' &&
      row.points !== null &&
      Number.isSafeInteger(row.points) &&
      row.points > 0 &&
      row.points <= 10000,
    )

  if (!valid) {
    return (
      <div className="hm-donut-card">
        <h3>نمودار سهم‌بندی درآمد</h3>
        <p className="hm-donut-empty">
          عنوان و درصد سهم‌ها را کامل کن. مجموع درصدها باید حداکثر ۱۰۰٪ باشد.
        </p>
      </div>
    )
  }

  const parts = rules.map((row, index) => ({
    title: row.title.trim(),
    points: row.points!,
    amount: shareAmount(incomeAmount, row.points!),
    color: normalizeAllocationColor(row.color, defaultAllocationColor(index)),
  }))

  const allocatedAmount = parts.reduce((sum, row) => sum + row.amount, 0)
  const allParts = [
    ...parts,
    {
      title: 'باقی‌مانده',
      points: 10000 - totalPoints,
      amount: incomeAmount - allocatedAmount,
      color: normalizeAllocationColor(remainingColor, DEFAULT_REMAINING_COLOR),
    },
  ]

  let offset = 0
  const segments = allParts.map(part => {
    const start = offset
    offset += part.points
    return { ...part, start }
  })

  const description = allParts.map(part =>
    `${part.title}: ${numberFormatter.format(part.points / 100)} درصد، ` +
    `${numberFormatter.format(part.amount)} تومان`,
  ).join('؛ ')

  return (
    <div className="hm-donut-card">
      <div className="hm-donut-heading">
        <div>
          <h3>نمودار سهم‌بندی درآمد</h3>
          <p>سهم هر هدف از درآمد انتخاب‌شده</p>
        </div>
        <span className="hm-donut-total">
          {numberFormatter.format(totalPoints / 100)}٪ اختصاص‌یافته
        </span>
      </div>

      <div className="hm-donut-layout">
        <div className="hm-donut-graphic">
          <svg
            viewBox="0 0 240 240"
            role="img"
            aria-labelledby={`${chartId}-title`}
            aria-describedby={`${chartId}-description`}
          >
            <title id={`${chartId}-title`}>سهم‌بندی درصدی درآمد</title>
            <desc id={`${chartId}-description`}>{description}</desc>
            <circle cx="120" cy="120" r="96" fill="none" stroke="#26344c" strokeWidth="26" />
            <g transform="rotate(-90 120 120)">
              {segments.filter(part => part.points > 0).map((part, index) => (
                <circle
                  key={index}
                  className="hm-donut-segment"
                  cx="120"
                  cy="120"
                  r="96"
                  fill="none"
                  stroke={part.color}
                  strokeWidth="26"
                  strokeLinecap="butt"
                  pathLength={10000}
                  strokeDasharray={`${part.points} ${10000 - part.points}`}
                  strokeDashoffset={-part.start}
                >
                  <title>{`${part.title}: ${numberFormatter.format(part.points / 100)}٪ — ${numberFormatter.format(part.amount)} تومان`}</title>
                </circle>
              ))}
            </g>
          </svg>

          <div className="hm-donut-center" aria-hidden="true">
            <span>کل درآمد</span>
            <strong>{numberFormatter.format(incomeAmount)}</strong>
            <small>تومان</small>
          </div>
        </div>

        <ul className="hm-donut-legend" aria-label="راهنمای رنگ سهم‌ها">
          {allParts.map((part, index) => (
            <li key={index}>
              <span className="hm-donut-dot" style={{ backgroundColor: part.color }} aria-hidden="true" />
              <div className="hm-donut-label">
                <span>{part.title}</span>
                <small>{numberFormatter.format(part.amount)} تومان</small>
              </div>
              <strong>{numberFormatter.format(part.points / 100)}٪</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
