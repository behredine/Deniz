// Global Toast Notification Store for Deniz
import { create } from 'zustand'

export type ToastType = 'success' | 'info' | 'warning' | 'danger'

export interface ToastItem {
  id: string
  title: string
  message?: string
  type: ToastType
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
}

interface ToastState {
  toasts: ToastItem[]
  addToast: (toast: Omit<ToastItem, 'id'>) => string
  removeToast: (id: string) => void
  clearToasts: () => void
}

let counter = 0

export const useToast = create<ToastState>((set) => ({
  toasts: [],

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${++counter}`
    const duration = toast.duration ?? 4500

    set((state) => ({
      toasts: [...state.toasts, { ...toast, id }],
    }))

    if (duration > 0) {
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }))
      }, duration)
    }

    return id
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  clearToasts: () => set({ toasts: [] }),
}))

// Convenient helper functions
export const toast = {
  success: (title: string, message?: string, options?: Partial<Omit<ToastItem, 'id' | 'title' | 'message' | 'type'>>) =>
    useToast.getState().addToast({ title, message, type: 'success', ...options }),
  info: (title: string, message?: string, options?: Partial<Omit<ToastItem, 'id' | 'title' | 'message' | 'type'>>) =>
    useToast.getState().addToast({ title, message, type: 'info', ...options }),
  warning: (title: string, message?: string, options?: Partial<Omit<ToastItem, 'id' | 'title' | 'message' | 'type'>>) =>
    useToast.getState().addToast({ title, message, type: 'warning', ...options }),
  danger: (title: string, message?: string, options?: Partial<Omit<ToastItem, 'id' | 'title' | 'message' | 'type'>>) =>
    useToast.getState().addToast({ title, message, type: 'danger', ...options }),
}
