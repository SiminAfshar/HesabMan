export type User = {
    id: string
    email: string
  }
  
  type Credentials = {
    email: string
    password: string
  }
  
  async function readResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const data = await response.json().catch(() => null)
  
      const errors = data?.errors as
        | Record<string, string[]>
        | undefined
  
      const message = errors
        ? Object.values(errors).flat().join('\n')
        : data?.message ?? 'درخواست انجام نشد؛ دوباره تلاش کن.'
  
      throw new Error(message)
    }
  
    if (response.status === 204) {
      return undefined as T
    }
  
    return response.json() as Promise<T>
  }
  
  async function post<T>(
    action: string,
    body: unknown,
  ): Promise<T> {
    const csrfResponse = await fetch('/api/auth/csrf', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  
    const csrf = await readResponse<{ token: string }>(
      csrfResponse,
    )
  
    const response = await fetch(`/api/auth/${action}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': csrf.token,
      },
      body: JSON.stringify(body),
    })
  
    return readResponse<T>(response)
  }
  
  export const auth = {
    register: (credentials: Credentials) =>
      post<{ message: string }>('register', credentials),
  
    login: (credentials: Credentials) =>
      post<User>('login', credentials),
  
    logout: () => post<void>('logout', {}),
  
    me: async (): Promise<User | null> => {
      const response = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
  
      if (response.status === 401) {
        return null
      }
  
      return readResponse<User>(response)
    },
  }