export type IncomeOption = {
  id: number
  title: string
  amount: number
  date: string
}

export type AllocationRule = { title: string; percent: number; color?: string | null }
export type AllocationPlan = {
  incomeId: number
  incomeTitle: string
  incomeAmount: number
  totalPercent: number
  allocatedAmount: number
  remainingAmount: number
  remainingColor?: string | null
  rules: (AllocationRule & { amount: number })[]
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    if (response.status === 401) throw new Error('نشست حساب تمام شده؛ دوباره وارد شو.')
    const data = await response.json().catch(() => null)
    const errors = data?.errors as Record<string, string[]> | undefined
    throw new Error(errors
      ? Object.values(errors).flat().join('\n')
      : data?.message ?? 'درخواست انجام نشد؛ دوباره تلاش کن.')
  }
  return response.json() as Promise<T>
}

export async function getAllocationIncomes(): Promise<IncomeOption[]> {
  return readResponse(await fetch('/api/income-allocations/incomes', {
    credentials: 'same-origin', cache: 'no-store',
  }))
}

export async function getAllocationPlan(id: number): Promise<AllocationPlan> {
  return readResponse(await fetch(`/api/income-allocations/${id}`, {
    credentials: 'same-origin', cache: 'no-store',
  }))
}

export async function saveAllocationPlan(id: number, rules: AllocationRule[], remainingColor?: string): Promise<AllocationPlan> {
  const csrf = await readResponse<{ token: string }>(await fetch('/api/auth/csrf', {
    credentials: 'same-origin', cache: 'no-store',
  }))
  return readResponse(await fetch(`/api/income-allocations/${id}`, {
    method: 'PUT', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf.token },
    body: JSON.stringify({ rules, remainingColor }),
  }))
}
