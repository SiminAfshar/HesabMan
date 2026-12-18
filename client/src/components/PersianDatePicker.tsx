import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { addIsoDays, formatPersianDate, fullPersianDate, MAX_PERSIAN_YEAR, MIN_PERSIAN_YEAR, PERSIAN_MONTHS, persianMonthInfo, persianToIso, shiftPersianMonth, todayInIran, toPersianParts } from '../lib/persianDates'
import './PersianDatePicker.css'

type Props = {
  id: string
  label: string
  value: string
  onChange: (iso: string) => void
  required?: boolean
  disabled?: boolean
}
const numbers = new Intl.NumberFormat('fa-IR', { useGrouping: false })
const weekdays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']

export default function PersianDatePicker({ id, label, value, onChange, required = false, disabled = false }: Props) {
  const today = todayInIran()
  const initial = toPersianParts(value) ?? toPersianParts(today)!
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState({ year: initial.year, month: initial.month })
  const [activeIso, setActiveIso] = useState(value || today)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const dayButtons = useRef(new Map<string, HTMLButtonElement>())
  const requestDayFocus = useRef(false)
  const dialogId = useId()
  const headingId = useId()
  const info = useMemo(() => persianMonthInfo(shown.year, shown.month), [shown.year, shown.month])
  const years = Array.from({ length: 201 }, (_, i) => shown.year - 100 + i)
    .filter(year => year >= MIN_PERSIAN_YEAR && year <= MAX_PERSIAN_YEAR)
  const days = Array.from({ length: info.days }, (_, i) => ({ day: i + 1, iso: persianToIso(shown.year, shown.month, i + 1) }))

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    if (!open || !requestDayFocus.current) return
    const frame = requestAnimationFrame(() => {
      dayButtons.current.get(activeIso)?.focus()
      requestDayFocus.current = false
    })
    return () => cancelAnimationFrame(frame)
  }, [open, activeIso, shown.year, shown.month])

  function close() { setOpen(false); input.current?.focus() }
  function show() {
    if (disabled) return
    const anchorIso = toPersianParts(value) ? value : today
    const anchor = toPersianParts(anchorIso)!
    setShown({ year: anchor.year, month: anchor.month })
    setActiveIso(anchorIso)
    requestDayFocus.current = true
    setOpen(true)
  }
  function choose(iso: string) { onChange(iso); close() }
  function showMonth(year: number, month: number, focus = false) {
    const currentDay = toPersianParts(activeIso)?.day ?? 1
    const day = Math.min(currentDay, persianMonthInfo(year, month).days)
    setShown({ year, month })
    setActiveIso(persianToIso(year, month, day))
    requestDayFocus.current = focus
  }
  function moveMonth(delta: number, focus = false) {
    const next = shiftPersianMonth(shown.year, shown.month, delta)
    if (next) showMonth(next.year, next.month, focus)
  }
  function dayKey(event: KeyboardEvent<HTMLButtonElement>, iso: string) {
    const deltas: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault(); moveMonth(event.key === 'PageUp' ? -1 : 1, true); return
    }
    let delta = deltas[event.key]
    if (event.key === 'Home' || event.key === 'End') {
      const weekday = (info.firstWeekday + (toPersianParts(iso)!.day - 1)) % 7
      delta = event.key === 'Home' ? -weekday : 6 - weekday
    }
    if (delta === undefined) return
    event.preventDefault()
    const nextIso = addIsoDays(iso, delta)
    const next = toPersianParts(nextIso)
    if (!next) return
    requestDayFocus.current = true
    setShown({ year: next.year, month: next.month })
    setActiveIso(nextIso)
  }

  return <div ref={root} className={`hm-persian-datepicker${open && !disabled ? ' is-open' : ''}`} dir="rtl"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false) }}
    onKeyDown={event => { if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close() } }}>
    <label htmlFor={id}>{label}</label>
    <div className="hm-persian-date-control">
      <input ref={input} id={id} type="text" role="combobox" readOnly disabled={disabled} dir="ltr" value={formatPersianDate(value)} placeholder="انتخاب تاریخ شمسی"
        aria-required={required} aria-haspopup="dialog" aria-expanded={open && !disabled} aria-controls={dialogId}
        onClick={show} onKeyDown={event => { if (['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); show() } }} />
      <button type="button" className="hm-date-trigger" disabled={disabled} aria-label={`باز کردن تقویم ${label}`} aria-haspopup="dialog" aria-expanded={open && !disabled} aria-controls={dialogId} onClick={() => open ? close() : show()}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 5h16v16H4zM8 2v6m8-6v6M4 11h16m-12 4h2m4 0h2" /></svg>
      </button>
    </div>
    {open && !disabled && <div className="hm-persian-calendar" id={dialogId} role="dialog" aria-modal="false" aria-labelledby={headingId}>
      <div className="hm-calendar-top">
        <button type="button" aria-label="ماه قبل" disabled={!shiftPersianMonth(shown.year, shown.month, -1)} onClick={() => moveMonth(-1)}>‹</button>
        <strong id={headingId}>{PERSIAN_MONTHS[shown.month - 1]} {numbers.format(shown.year)}</strong>
        <button type="button" aria-label="ماه بعد" disabled={!shiftPersianMonth(shown.year, shown.month, 1)} onClick={() => moveMonth(1)}>›</button>
      </div>
      <div className="hm-calendar-selects">
        <label htmlFor={`${dialogId}-month`}>ماه<select id={`${dialogId}-month`} value={shown.month} onChange={event => showMonth(shown.year, Number(event.target.value))}>{PERSIAN_MONTHS.map((month, i) => <option key={month} value={i + 1}>{month}</option>)}</select></label>
        <label htmlFor={`${dialogId}-year`}>سال<select id={`${dialogId}-year`} value={shown.year} onChange={event => showMonth(Number(event.target.value), shown.month)}>{years.map(year => <option key={year} value={year}>{numbers.format(year)}</option>)}</select></label>
      </div>
      <div role="grid" aria-labelledby={headingId} className="hm-calendar-grid">
        <div role="row" className="hm-calendar-week">{weekdays.map((day, i) => <span role="columnheader" key={day} aria-label={day} className={i === 6 ? 'is-friday' : ''}>{['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'][i]}</span>)}</div>
        {Array.from({ length: 6 }, (_, row) => <div role="row" className="hm-calendar-week" key={row}>
          {Array.from({ length: 7 }, (_, column) => {
            const day = days[row * 7 + column - info.firstWeekday]
            if (!day) return <span role="gridcell" key={column} />
            const selected = day.iso === value
            const isToday = day.iso === today
            return <div role="gridcell" key={column} aria-selected={selected}>
              <button type="button" ref={element => { if (element) dayButtons.current.set(day.iso, element); else dayButtons.current.delete(day.iso) }}
                className={`hm-calendar-day${selected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}${column === 6 ? ' is-friday' : ''}`}
                tabIndex={day.iso === activeIso ? 0 : -1} aria-label={fullPersianDate(day.iso)} aria-current={isToday ? 'date' : undefined}
                onFocus={() => setActiveIso(day.iso)} onKeyDown={event => dayKey(event, day.iso)} onClick={() => choose(day.iso)}>{numbers.format(day.day)}</button>
            </div>
          })}
        </div>)}
      </div>
      <div className="hm-calendar-footer"><button type="button" onClick={() => choose(today)}>امروز</button><button type="button" onClick={() => choose('')}>پاک کردن</button><button type="button" onClick={close}>بستن</button></div>
    </div>}
  </div>
}
