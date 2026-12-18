import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { changePassword, deleteAvatar, getProfile, updateProfile, uploadAvatar } from '../lib/profile'
import type { AccountProfile } from '../lib/profile'
import { prepareAvatar } from '../lib/avatarImage'
import './ProfilePanel.css'

type ProfilePanelProps = { onUpdated: (profile: AccountProfile) => void }
type Action = 'name' | 'password' | 'avatar' | null

export default function ProfilePanel({ onUpdated }: ProfilePanelProps) {
  const [profile, setProfile] = useState<AccountProfile | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [action, setAction] = useState<Action>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    getProfile().then(data => {
      if (!active) return
      setProfile(data)
      setDisplayName(data.displayName)
      onUpdated(data)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'دریافت پروفایل انجام نشد.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [onUpdated])

  function apply(data: AccountProfile) {
    setProfile(data)
    onUpdated(data)
  }
  function start(next: Action) { setAction(next); setError(''); setMessage('') }
  function fail(reason: unknown) { setError(reason instanceof Error ? reason.message : 'درخواست انجام نشد.') }

  async function handleName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action || !profile) return
    if (!displayName.trim()) { setError('نام نمایشی را وارد کن.'); return }
    start('name')
    try {
      const data = await updateProfile(displayName.trim())
      apply(data)
      setDisplayName(data.displayName)
      setMessage('نام نمایشی ذخیره شد.')
    } catch (reason: unknown) { fail(reason) }
    finally { setAction(null) }
  }

  async function handlePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action || !profile) return
    if (newPassword !== confirmPassword) { setError('تکرار رمز با رمز جدید یکسان نیست.'); return }
    start('password')
    try {
      const data = await changePassword({ currentPassword, newPassword, confirmPassword })
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
      setMessage(data.message)
    } catch (reason: unknown) { fail(reason) }
    finally { setAction(null) }
  }

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || action || !profile) return
    start('avatar')
    try {
      apply(await uploadAvatar(await prepareAvatar(file)))
      setMessage('عکس پروفایل ذخیره شد.')
    } catch (reason: unknown) { fail(reason) }
    finally { setAction(null) }
  }

  async function handleRemovePhoto() {
    if (action || !profile?.avatarUrl) return
    start('avatar')
    try { apply(await deleteAvatar()); setMessage('عکس پروفایل حذف شد.') }
    catch (reason: unknown) { fail(reason) }
    finally { setAction(null) }
  }

  if (loading) return <section><p role="status">در حال دریافت پروفایل…</p></section>
  if (!profile) return <section><p role="alert">{error || 'پروفایل دریافت نشد؛ صفحه را تازه کن.'}</p></section>
  const busy = action !== null
  const initial = Array.from(profile.displayName || profile.email || 'ح')[0]

  return <section className="hm-account">
    <div className="hm-section-heading"><div><h2>پروفایل من</h2><p>اطلاعات حساب، عکس و رمز عبورت را مدیریت کن.</p></div></div>
    {error && <p role="alert" style={{ whiteSpace: 'pre-line' }}>{error}</p>}
    {message && <p role="status">{message}</p>}

    <div className="hm-account-avatar-row">
      <div className="hm-account-avatar">{profile.avatarUrl ? <img src={profile.avatarUrl} alt="عکس پروفایل من" /> : <span aria-hidden="true">{initial}</span>}</div>
      <div><h3>{profile.displayName || 'حساب شخصی من'}</h3><p dir="ltr">{profile.email}</p>
        <div className="hm-account-actions">
          <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>{action === 'avatar' ? 'در حال ذخیره…' : 'انتخاب و ذخیره عکس'}</button>
          {profile.avatarUrl && <button type="button" disabled={busy} onClick={handleRemovePhoto}>حذف عکس</button>}
        </div>
        <small>JPG، PNG یا WebP؛ حداکثر ۵ مگابایت</small>
        <input ref={fileInput} className="hm-account-file" type="file" accept="image/jpeg,image/png,image/webp" aria-label="انتخاب عکس پروفایل" disabled={busy} onChange={handlePhoto} />
      </div>
    </div>

    <div className="hm-account-grid">
      <form onSubmit={handleName} className="hm-account-form">
        <fieldset disabled={busy}><legend>اطلاعات حساب</legend>
          <label htmlFor="profile-name">نام نمایشی<input id="profile-name" autoComplete="name" required maxLength={100} value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="نام خودت را وارد کن" /></label>
          <label htmlFor="profile-email">ایمیل ورود<input id="profile-email" type="email" dir="ltr" value={profile.email} readOnly /></label>
          <button type="submit">{action === 'name' ? 'در حال ذخیره…' : 'ذخیرهٔ نام'}</button>
        </fieldset>
      </form>

      <form onSubmit={handlePassword} className="hm-account-form">
        <fieldset disabled={busy}><legend>تغییر رمز عبور</legend>
          <label htmlFor="profile-current-password">رمز فعلی<input id="profile-current-password" type="password" dir="ltr" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></label>
          <label htmlFor="profile-new-password">رمز جدید<input id="profile-new-password" type="password" dir="ltr" autoComplete="new-password" required minLength={10} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label>
          <label htmlFor="profile-confirm-password">تکرار رمز جدید<input id="profile-confirm-password" type="password" dir="ltr" autoComplete="new-password" required minLength={10} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label>
          <small>حداقل ۱۰ کاراکتر، شامل حرف بزرگ و کوچک انگلیسی، عدد و علامت.</small>
          <button type="submit">{action === 'password' ? 'در حال تغییر…' : 'تغییر رمز عبور'}</button>
        </fieldset>
      </form>
    </div>
  </section>
}
