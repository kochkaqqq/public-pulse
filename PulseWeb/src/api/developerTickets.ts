import { api } from './client'

export type DeveloperTicketStatus = 'open' | 'waitingApprove' | 'Archive'
export type DeveloperTicketPriority = 'urgent' | 'moderate' | 'planned'

export const ticketPriorities: Record<DeveloperTicketPriority, string> = {
  urgent: 'Срочно',
  moderate: 'Умеренно',
  planned: 'Планы',
}

export interface DeveloperTicketInput {
  title: string
  description: string
  priority: DeveloperTicketPriority
}

export interface DeveloperTicket extends DeveloperTicketInput {
  id: number
  createdAt: string
  developerComment: string
  status: DeveloperTicketStatus
}

const root = '/DeveloperTickets'

export const developerTicketsApi = {
  list: (signal?: AbortSignal) => api.get<DeveloperTicket[]>(root, { signal }),
  get: (id: number, signal?: AbortSignal) => api.get<DeveloperTicket>(`${root}/${id}`, { signal }),
  create: (input: DeveloperTicketInput) => api.postAction<DeveloperTicket>(root, input),
  update: (id: number, input: DeveloperTicketInput) => api.putAction<void>(`${root}/${id}`, input),
  archive: (id: number) => api.postAction<void>(`${root}/${id}/archive`, null),
}
