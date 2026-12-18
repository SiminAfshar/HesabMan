import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { auth } from '../lib/auth'
import type { User } from '../lib/auth'

type AuthPanelProps = {
    onLogin: (user: User) => void
  }
  
  export default function AuthPanel({ onLogin }: AuthPanelProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [user, setUser] = useState<User | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let active = true

    auth.me()
      .then((currentUser) => {
        if (active) setUser(currentUser)
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error
              ? error.message
              : 'بررسی حساب انجام نشد.',
          )
        }
      })
      .finally(() => {
        if (active) setChecking(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    try {
      const credentials = {
        email: email.trim(),
        password,
      }

      if (mode === 'register') {
        const result = await auth.register(credentials)
        setMode('login')
        setMessage(result.message)
      } else {
        const currentUser = await auth.login(credentials)
        setUser(currentUser)
        onLogin(currentUser)
      }

      setPassword('')
    } catch (error: unknown) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'درخواست انجام نشد.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    setMessage('')

    try {
      await auth.logout()
      setUser(null)
      setPassword('')
      setMessage('از حساب خارج شدی.')
    } catch (error: unknown) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'خروج انجام نشد.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (checking) {
    return <p dir="rtl">در حال بررسی حساب…</p>
  }

  return (
    <section dir="rtl">
      {user ? (
        <>
          <h1>به حساب‌من خوش آمدی</h1>
          <p>
            حساب فعلی: <span dir="ltr">{user.email}</span>
          </p>

          <button
            type="button"
            onClick={handleLogout}
            disabled={busy}
          >
            {busy ? 'در حال خروج…' : 'خروج از حساب'}
          </button>
        </>
      ) : (
        <>
          <h1>
            {mode === 'login' ? 'ورود به حساب‌من' : 'ساخت حساب'}
          </h1>

          <form onSubmit={handleSubmit}>
            <p>
              <label htmlFor="auth-email">ایمیل</label>
              <br />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                dir="ltr"
                required
                maxLength={256}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={busy}
              />
            </p>

            <p>
              <label htmlFor="auth-password">رمز عبور</label>
              <br />
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === 'register'
                    ? 'new-password'
                    : 'current-password'
                }
                dir="ltr"
                required
                minLength={mode === 'register' ? 10 : undefined}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={busy}
              />
            </p>

            {mode === 'register' && (
              <p>
                حداقل ۱۰ کاراکتر، شامل حرف بزرگ و کوچک انگلیسی،
                عدد و علامت.
              </p>
            )}

            <button type="submit" disabled={busy}>
              {busy
                ? 'در حال انجام…'
                : mode === 'login'
                  ? 'ورود'
                  : 'ثبت‌نام'}
            </button>
          </form>

          <p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setPassword('')
                setMessage('')
              }}
            >
              {mode === 'login'
                ? 'حساب نداری؟ ثبت‌نام کن'
                : 'حساب داری؟ وارد شو'}
            </button>
          </p>
        </>
      )}

      {message && (
        <p role="status" style={{ whiteSpace: 'pre-line' }}>
          {message}
        </p>
      )}
    </section>
  )

}