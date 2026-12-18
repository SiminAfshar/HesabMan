import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { EMAIL_STATES, getNotificationSettings, getNotifications, readNotifications, retryEmail, saveNotificationSettings, sendEmailCode, testEmail, verifyEmailCode } from '../lib/planningApi'
import type { NotificationsPage, NotificationSettings } from '../lib/planningApi'
import './Planning.css'

const number = new Intl.NumberFormat('fa-IR')
function timestamp(value: string) {
  const utc = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + 'Z'
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date(utc))
}
function asciiDigits(value: string) { return value.replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))) }

export function NotificationBell({ onOpen, refreshKey }: { onOpen: () => void; refreshKey: number }) {
  const [unread, setUnread] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    const controller = new AbortController()
    async function load() {
      try { const result = await getNotifications(1, controller.signal); if (alive) { setUnread(result.unread); setFailed(false) } }
      catch { if (alive) setFailed(true) }
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => { alive = false; controller.abort(); window.clearInterval(timer) }
  }, [refreshKey])
  return <button className="hm-notification-bell" type="button" onClick={onOpen} aria-label={failed ? 'اعلان‌ها؛ دریافت وضعیت انجام نشد' : `اعلان‌ها؛ ${number.format(unread)} خوانده‌نشده`} title="اعلان‌ها">
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
    {unread > 0 && <span>{unread > 99 ? '۹۹+' : number.format(unread)}</span>}{failed && <small>!</small>}
  </button>
}

export default function NotificationsPanel({ active, onChanged }: { active: boolean; onChanged: () => void }) {
  const [settings, setSettings] = useState<NotificationSettings | null>(null)
  const [data, setData] = useState<NotificationsPage | null>(null)
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  useEffect(() => {
    if (!active) return
    let alive = true
    const controller = new AbortController()
    getNotificationSettings(controller.signal).then(value => { if (alive) { setSettings(value); setError('') } }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : 'دریافت تنظیمات انجام نشد.') })
    return () => { alive = false; controller.abort() }
  }, [active, reload])
  useEffect(() => {
    if (!active) return
    let alive = true, running = false
    const controller = new AbortController()
    async function load() {
      if (running) return
      running = true
      try { const result = await getNotifications(page, controller.signal); if (alive) setData(result) }
      catch (reason) { if (alive) setError(reason instanceof Error ? reason.message : 'دریافت اعلان‌ها انجام نشد.') }
      finally { running = false }
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => { alive = false; controller.abort(); window.clearInterval(timer) }
  }, [page, active, reload])
  async function run(action: () => Promise<string>) {
    if (busyRef.current) return
    busyRef.current = true; setBusy(true); setMessage(''); setError('')
    try { setMessage(await action()); onChanged() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'درخواست انجام نشد.') }
    finally { busyRef.current = false; setBusy(false) }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings) return
    void run(async () => { setSettings(await saveNotificationSettings(settings)); return 'تنظیمات اعلان ذخیره شد.' })
  }
  return <section className="hm-notifications-panel">
    <div className="hm-planning-heading"><div><h2>اعلان‌ها و یادآوری ایمیلی</h2><p>یادآوری کارها، سررسید اقساط و نتیجه ثبت مالی خودکار</p></div><button type="button" onClick={() => setReload(x => x + 1)} disabled={busy}>تازه‌سازی</button></div>
    {error && <p role="alert" style={{ whiteSpace: 'pre-line' }}>{error}</p>}{message && <p role="status">{message}</p>}
    {!settings && !error && <p role="status">در حال دریافت تنظیمات…</p>}
    {settings && <div className="hm-email-settings">
      <h3>ارسال به ایمیل حساب</h3><p><span dir="ltr">{settings.email}</span> · {settings.verified ? 'تأییدشده' : 'تأیید نشده'}</p>
      {!settings.smtpConfigured && <p className="hm-note">سرویس ارسال ایمیل هنوز در بک‌اند تنظیم نشده است. تقویم و اعلان‌های داخل برنامه کار می‌کنند؛ ارسال واقعی ایمیل بعد از اتصال سرویس فعال می‌شود.</p>}
      {!settings.verified && <div className="hm-email-verify"><button type="button" disabled={busy || !settings.smtpConfigured} onClick={() => void run(async () => (await sendEmailCode()).message)}>ارسال کد تأیید</button>
        <form onSubmit={event => { event.preventDefault(); void run(async () => { setSettings(await verifyEmailCode(asciiDigits(code).trim())); setCode(''); return 'ایمیل تأیید شد؛ حالا ارسال ایمیل را فعال و تنظیمات را ذخیره کن.' }) }}>
          <label htmlFor="notification-email-code">کد ۶ رقمی ایمیل</label><div><input id="notification-email-code" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} minLength={6} required dir="ltr" onChange={e => setCode(asciiDigits(e.target.value))} disabled={busy} /><button type="submit" disabled={busy || !settings.smtpConfigured}>تأیید ایمیل</button></div>
        </form></div>}
      <form onSubmit={save}>
        <label className="hm-checkbox"><input type="checkbox" checked={settings.emailEnabled} disabled={busy || !settings.verified} onChange={e => setSettings({ ...settings, emailEnabled: e.target.checked })} />ارسال اعلان‌ها به ایمیل من فعال باشد.</label>
        <div className="hm-email-options">{[
          { key: 'calendarEmails' as const, title: 'یادآوری یادداشت‌ها و کارهای تقویم' },
          { key: 'installmentEmails' as const, title: 'سررسید اقساط پرداخت‌نشده' },
          { key: 'financialEmails' as const, title: 'نتیجه ثبت خودکار درآمد و هزینه' },
        ].map(x => <label key={x.key} className="hm-checkbox"><input type="checkbox" checked={settings[x.key]} disabled={busy} onChange={e => setSettings({ ...settings, [x.key]: e.target.checked })} />{x.title}</label>)}</div>
        <div className="hm-entry-actions"><button type="submit" disabled={busy}>ذخیره تنظیمات</button><button type="button" disabled={busy || !settings.smtpConfigured || !settings.emailEnabled || !settings.verified} onClick={() => void run(async () => { const result = await testEmail(); setReload(x => x + 1); return result.message })}>ارسال ایمیل آزمایشی</button></div>
      </form>
      <p className="hm-caption">یادآوری‌ها هنگام روشن بودن بک‌اند بررسی می‌شوند. اگر خاموش باشد، پس از اجرای دوباره، موارد عقب‌افتاده پردازش می‌شوند. ایمیل‌های قبلیِ غیرفعال، با فعال‌سازی دوباره ارسال نمی‌شوند.</p>
    </div>}
    <div className="hm-planning-heading"><h3>صندوق اعلان‌ها {data ? `(${number.format(data.unread)} خوانده‌نشده)` : ''}</h3><button type="button" disabled={busy || !data?.unread} onClick={() => void run(async () => { const result = await readNotifications(); setReload(x => x + 1); return result.message })}>همه خوانده شدند</button></div>
    {data && !data.items.length && <p>هنوز اعلانی نداری.</p>}
    <ul className="hm-notification-list">{data?.items.map(item => <li key={item.id} className={item.readAtUtc ? '' : 'is-unread'}><div className="hm-planning-heading"><strong>{item.title}</strong><small>{timestamp(item.createdAtUtc)}</small></div><p>{item.body}</p><div className="hm-entry-actions"><small>{EMAIL_STATES[item.emailState] ?? 'نامشخص'}{item.sentAtUtc ? ` · ${timestamp(item.sentAtUtc)}` : ''}</small>{item.emailState === 4 && <button type="button" disabled={busy} onClick={() => void run(async () => { const result = await retryEmail(item.id); setReload(x => x + 1); return result.message })}>تلاش دوباره</button>}</div></li>)}</ul>
    {data && data.count > 20 && <div className="hm-entry-actions"><button type="button" disabled={page <= 1} onClick={() => setPage(x => x - 1)}>صفحه قبل</button><span>{number.format(page)} از {number.format(Math.ceil(data.count / 20))}</span><button type="button" disabled={page * 20 >= data.count} onClick={() => setPage(x => x + 1)}>صفحه بعد</button></div>}
  </section>
}
