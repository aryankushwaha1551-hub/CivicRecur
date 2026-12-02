export const complaintStatuses = ['submitted', 'under_review', 'in_progress', 'resolved'] as const;
export type ComplaintStatus = typeof complaintStatuses[number];
export const complaintStatusLabel: Record<ComplaintStatus, string> = {
  submitted: 'Submitted', under_review: 'Under Review', in_progress: 'In Progress', resolved: 'Resolved'
};

export interface ComplaintRow {
  reference: string;
  district: 'Bhopal' | 'Indore' | 'Sehore';
  category: 'water' | 'electricity' | 'roads' | 'sanitation';
  area: string;
  description: string;
  status: ComplaintStatus;
  created_at: string;
}

export class ComplaintRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function complaintRequest<T>(token: string, query = '', init: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/complaints' + query, {
    ...init,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  });
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'Check the complaint fields and try again.',
      401: 'Your session expired. Sign in again.',
      403: 'Access requires approval from a CivicRecur administrator.',
      409: 'The status changed or the transition is unavailable. Refresh the queue.',
      429: 'Submission limit reached. Try again later.'
    };
    throw new ComplaintRequestError(response.status, messages[response.status] ?? 'Complaint service is unavailable. Try again.');
  }
  return response.json() as Promise<T>;
}
