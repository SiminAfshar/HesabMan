export type Transaction = {
    id: number
    title: string
    amount: number
    type: 1 | 2
    date: string
    description: string | null
  }
  
  export type NewTransaction = Omit<Transaction, 'id'>
  
  async function readResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('نشست حساب تمام شده؛ صفحه را تازه کن و وارد شو.')
      }
  
      const data = await response.json().catch(() => null)
  
      const errors = data?.errors as
        | Record<string, string[]>
        | undefined
  
      throw new Error(
        errors
          ? Object.values(errors).flat().join('\n')
          : data?.message ?? 'درخواست انجام نشد.',
      )
    }
  
    return response.json() as Promise<T>
  }
  
  export async function getTransactions(): Promise<Transaction[]> {
    const response = await fetch('/api/transactions', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  
    return readResponse<Transaction[]>(response)
  }
  
  export async function createTransaction(
    transaction: NewTransaction,
  ): Promise<Transaction> {
    const csrfResponse = await fetch('/api/auth/csrf', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  
    const csrf = await readResponse<{ token: string }>(csrfResponse)
  
    const response = await fetch('/api/transactions', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': csrf.token,
      },
      body: JSON.stringify(transaction),
    })
  
    return readResponse<Transaction>(response)
  }

  export type MonthlySummary = {
    year: number
    month: number
    income: number
    expense: number
    balance: number
  }
  
  export async function getMonthlySummary(): Promise<MonthlySummary> {
    const response = await fetch('/api/transactions/summary', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  
    return readResponse<MonthlySummary>(response)
  }

  export async function deleteTransaction(id: number): Promise<void> {
    const csrfResponse = await fetch('/api/auth/csrf', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  
    const csrf = await readResponse<{ token: string }>(csrfResponse)
  
    const response = await fetch(`/api/transactions/${id}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'X-CSRF-TOKEN': csrf.token,
      },
    })
  
    if (!response.ok) {
      await readResponse<unknown>(response)
    }
  }

  export async function updateTransaction(
    id: number,
    transaction: NewTransaction,
  ): Promise<Transaction> {
    const csrfResponse = await fetch('/api/auth/csrf', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  
    const csrf = await readResponse<{ token: string }>(csrfResponse)
  
    const response = await fetch(`/api/transactions/${id}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': csrf.token,
      },
      body: JSON.stringify(transaction),
    })
  
    return readResponse<Transaction>(response)
  }