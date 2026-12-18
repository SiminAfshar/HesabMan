import { useEffect, useRef, useState } from 'react'
import AuthPanel from './components/AuthPanel'
import DashboardPanel from './components/DashboardPanel'
import CalendarPanel from './components/CalendarPanel'
import NotificationsPanel, { NotificationBell } from './components/NotificationsPanel'
import TransactionsPanel from './components/TransactionsPanel'
import InstallmentsPanel from './components/InstallmentsPanel'
import AllocationPanel from './components/AllocationPanel'
import ProfilePanel from './components/ProfilePanel'
import { auth } from './lib/auth'
import type { User } from './lib/auth'
import type { AccountProfile } from './lib/profile'
import './App.css'
import './Sidebar.css'

type View = 'dashboard' | 'transactions' | 'budget' | 'installments' | 'profile' | 'calendar' | 'notifications'
const pages: { id: View; title: string; subtitle: string; icon: string }[] = [
  { id: 'dashboard', title: 'داشبورد', subtitle: 'نگاهی به وضعیت مالی این ماه', icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' },
  { id: 'transactions', title: 'درآمد و هزینه', subtitle: 'ثبت، جست‌وجو و مدیریت تراکنش‌ها', icon: 'M7 3v18m-4-4 4 4 4-4M17 21V3m-4 4 4-4 4 4' },
  { id: 'budget', title: 'بودجه‌بندی درصدی', subtitle: 'برای هر بخش از درآمدت سهم مشخص کن', icon: 'M12 3v9h9M20.5 16a9 9 0 1 1-12.5-12.5M16 3.9a9 9 0 0 1 4.1 4.1' },
  { id: 'installments', title: 'اقساط', subtitle: 'سررسیدها و پرداخت اقساط', icon: 'M4 5h16v16H4zM8 3v4m8-4v4M4 11h16m-12 4h2m4 0h2' },
  { id: 'calendar', title: 'تقویم و کارها', subtitle: 'یادداشت، یادآوری و برنامه مالی شمسی', icon: 'M4 5h16v16H4zM8 3v4m8-4v4M4 11h16m-11 4h6m-6 3h3' },
  { id: 'notifications', title: 'اعلان‌ها', subtitle: 'یادآوری‌ها و تنظیمات ارسال ایمیل', icon: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4' },
  { id: 'profile', title: 'پروفایل من', subtitle: 'اطلاعات حساب، عکس و رمز عبور', icon: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2' },
]

function NavIcon({ path }: { path: string }) {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [accountProfile, setAccountProfile] = useState<AccountProfile | null>(null)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [view, setView] = useState<View>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dataVersion, setDataVersion] = useState(0)
  const [notificationVersion, setNotificationVersion] = useState(0)
  const menuButton = useRef<HTMLButtonElement>(null)
  const firstNavButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let active = true
    auth.me().then(current => { if (active) setUser(current) })
      .catch(() => { if (active) setError('ارتباط با سرور برقرار نشد؛ اجرای بک‌اند را بررسی کن.') })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!sidebarOpen) return
    firstNavButton.current?.focus()
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setSidebarOpen(false); menuButton.current?.focus() }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [sidebarOpen])

  function navigate(next: View) {
    setView(next)
    if (sidebarOpen) { setSidebarOpen(false); menuButton.current?.focus() }
  }

  async function handleLogout() {
    setLoggingOut(true)
    setError('')
    try {
      await auth.logout()
      setUser(null)
      setAccountProfile(null)
      setView('dashboard')
      setSidebarOpen(false)
    } catch { setError('خروج انجام نشد؛ دوباره تلاش کن.') }
    finally { setLoggingOut(false) }
  }

  if (checking) return <main dir="rtl"><p role="status">در حال بررسی حساب…</p></main>
  if (!user) return <main dir="rtl">{error && <p role="alert">{error}</p>}<AuthPanel onLogin={current => { setUser(current); setAccountProfile(null); setError(''); setView('dashboard') }} /></main>

  const currentPage = pages.find(page => page.id === view)!
  const refreshData = () => setDataVersion(previous => previous + 1)
  const today = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full', timeZone: 'Asia/Tehran' }).format(new Date())
  const accountName = accountProfile?.displayName || 'حساب شخصی'
  const accountInitial = Array.from(accountProfile?.displayName || user.email || 'ح')[0].toUpperCase()

  return (
    <div className={`hm-app${sidebarOpen ? ' hm-sidebar-open' : ''}`} dir="rtl">
      <aside className="hm-sidebar" id="finance-sidebar" aria-label="منوی حساب‌من">
        <div className="hm-brand"><span className="hm-brand-mark">ح</span><div><strong>حساب‌من</strong><small>مدیریت مالی شخصی</small></div></div>
        <p className="hm-nav-label">فضای مالی من</p>
        <nav aria-label="بخش‌های برنامه">
          {pages.map((page, index) => <button key={page.id} ref={index === 0 ? firstNavButton : undefined} type="button" className={`hm-nav-item${view === page.id ? ' is-active' : ''}`} aria-current={view === page.id ? 'page' : undefined} onClick={() => navigate(page.id)}><NavIcon path={page.icon} /><span>{page.title}</span></button>)}
        </nav>
        <div className="hm-sidebar-tip"><span>قدم‌های کوچک، حساب روشن‌تر</span><p>درآمدهایت را ثبت کن و برای هر هدف سهمی کنار بگذار.</p></div>
        <div className="hm-profile"><span className="hm-avatar">{accountProfile?.avatarUrl ? <img src={accountProfile.avatarUrl} alt="عکس پروفایل من" /> : accountInitial}</span><div><strong className="hm-profile-name" title={accountName}>{accountName}</strong><span dir="ltr" title={user.email}>{user.email}</span></div></div>
        <button className="hm-logout" type="button" onClick={handleLogout} disabled={loggingOut}>{loggingOut ? 'در حال خروج…' : 'خروج از حساب'}</button>
      </aside>
      {sidebarOpen && <button className="hm-sidebar-overlay" aria-label="بستن منو" onClick={() => { setSidebarOpen(false); menuButton.current?.focus() }} />}
      <main className="hm-main">
        <header className="hm-topbar">
          <div className="hm-page-title"><button ref={menuButton} className="hm-menu-toggle" type="button" aria-label="باز کردن منوی بخش‌ها" aria-expanded={sidebarOpen} aria-controls="finance-sidebar" onClick={() => setSidebarOpen(previous => !previous)}>☰</button><div><h1>{currentPage.title}</h1><p>{currentPage.subtitle}</p></div></div>
          <div className="hm-topbar-actions"><NotificationBell refreshKey={notificationVersion} onOpen={() => navigate('notifications')} /><span className="hm-today">{today}</span></div>
        </header>
        <div className="hm-content">
          {error && <p role="alert">{error}</p>}
          <div className="hm-view" hidden={view !== 'dashboard'}>
            <div className="hm-welcome"><div><span className="hm-eyebrow">همه‌چیز از یک برنامه شروع می‌شود</span><h2>برای پولت مسیر مشخص کن.</h2><p>وضعیت ماه را ببین، تراکنش ثبت کن و سهم هدف‌هایت را کنار بگذار.</p><button type="button" onClick={() => navigate('budget')}>بودجه‌بندی درآمد ←</button></div><span className="hm-welcome-symbol" aria-hidden="true">٪</span></div>
            <DashboardPanel key={user.id} refreshKey={dataVersion} active={view === 'dashboard'} />
            <div className="hm-quick-actions"><button type="button" onClick={() => navigate('transactions')}>＋ ثبت درآمد یا هزینه</button><button type="button" onClick={() => navigate('installments')}>مشاهده و ثبت اقساط</button></div>
          </div>
          <div className="hm-view" hidden={view !== 'dashboard' && view !== 'calendar'}><CalendarPanel key={user.id} refreshKey={dataVersion} active={view === 'dashboard' || view === 'calendar'} onChanged={refreshData} /></div>
          <div className="hm-view" hidden={view !== 'notifications'}><NotificationsPanel key={user.id} active={view === 'notifications'} onChanged={() => setNotificationVersion(x => x + 1)} /></div>
          <div className="hm-view" hidden={view !== 'transactions'}><TransactionsPanel key={user.id} refreshKey={dataVersion + (view === 'transactions' ? 1 : 0)} onChanged={refreshData} /></div>
          <div className="hm-view" hidden={view !== 'budget'}><AllocationPanel key={user.id} refreshKey={dataVersion} /></div>
          <div className="hm-view" hidden={view !== 'installments'}><InstallmentsPanel key={user.id} onPaid={refreshData} /></div>
          <div className="hm-view" hidden={view !== 'profile'}><ProfilePanel key={user.id} onUpdated={setAccountProfile} /></div>
        </div>
      </main>
    </div>
  )
}
