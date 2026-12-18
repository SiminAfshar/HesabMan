export type Installment = {
  id: number; title: string; amount: number; dueDate: string;
  description: string | null; isPaid: boolean;
  paidAtUtc: string | null; paymentTransactionId: number | null;
}
export type NewInstallment = { title: string; amount: number; dueDate: string; description: string | null }

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    if (response.status === 401) throw new Error('نشست حساب تمام شده؛ دوباره وارد شو.')
    const data = await response.json().catch(() => null)
    const errors = data?.errors as Record<string, string[]> | undefined
    throw new Error(errors ? Object.values(errors).flat().join('\n') : data?.message ?? 'درخواست انجام نشد.')
  }
  return response.json() as Promise<T>
}
async function post<T>(path: string, body: unknown): Promise<T> {
  const csrf = await readResponse<{ token: string }>(await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' }))
  return readResponse(await fetch(path, { method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf.token }, body: JSON.stringify(body) }))
}
export async function getInstallments(): Promise<Installment[]> {
  return readResponse(await fetch('/api/installments', { credentials: 'same-origin', cache: 'no-store' }))
}
export function createInstallment(row: NewInstallment): Promise<Installment> { return post('/api/installments', row) }
export function payInstallment(id: number): Promise<Installment> { return post(`/api/installments/${id}/pay`, {}) }
