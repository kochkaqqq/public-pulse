import { api } from './client'

export const notificationsApi = {
  sendToWorkers: (workerIds: number[], title: string, body: string, data?: Record<string, string>) =>
    api.postAction<void>('/Notification/send-to-workers', { workerIds, title, body, data }),
}
