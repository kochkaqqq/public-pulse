import { api } from './client'

export interface ManagerTask {
  managerTaskId: number
  createdAt: string
  deadline: string
  creatorManagerId: number
  creatorManagerName: string
  assigneeManagerId: number
  assigneeManagerName: string
  desiredResult?: string | null
  text: string
  isCompleted: boolean
  completedAt?: string | null
}

export interface CreateManagerTaskPayload {
  assigneeManagerId: number
  deadline: string
  desiredResult?: string | null
  text: string
}

export interface UpdateManagerTaskPayload {
  managerTaskId: number
  assigneeManagerId: number
  deadline: string
  desiredResult?: string | null
  text: string
}

export interface GetSubordinateTasksParams {
  assigneeManagerId?: number
  isCompleted?: boolean
  fromDate?: string
  toDate?: string
}

export const managerTasksApi = {
  getMyTasks: (signal?: AbortSignal) =>
    api.get<ManagerTask[]>('/ManagerTasks/GetMyTasks', { signal }),

  getSubordinateTasks: (params?: GetSubordinateTasksParams, signal?: AbortSignal) => {
    const query = new URLSearchParams()
    if (params?.assigneeManagerId !== undefined) query.append('assigneeManagerId', String(params.assigneeManagerId))
    if (params?.isCompleted !== undefined) query.append('isCompleted', String(params.isCompleted))
    if (params?.fromDate) query.append('fromDate', params.fromDate)
    if (params?.toDate) query.append('toDate', params.toDate)
    const queryString = query.toString()
    return api.get<ManagerTask[]>(`/ManagerTasks/GetSubordinateTasks${queryString ? `?${queryString}` : ''}`, { signal })
  },

  createTask: (payload: CreateManagerTaskPayload) =>
    api.post<ManagerTask>('/ManagerTasks/CreateTask', payload),

  updateTask: (payload: UpdateManagerTaskPayload) =>
    api.put<ManagerTask>('/ManagerTasks/UpdateTask', payload),

  toggleComplete: (id: number, isCompleted?: boolean) =>
    api.post<ManagerTask>(`/ManagerTasks/ToggleComplete/${id}`, { isCompleted }),

  deleteTask: (id: number) =>
    api.delete<void>(`/ManagerTasks/DeleteTask/${id}`),
}
