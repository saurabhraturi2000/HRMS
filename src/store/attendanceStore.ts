import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type AttendanceStatus = 'present' | 'absent' | 'sick' | 'casual' | 'none'

type AttendanceState = {
  attendance: Record<string, AttendanceStatus>
  sickTotal: number
  casualTotal: number
  viewMonth: string
  lastAccrualMonth: string
  setStatus: (dateKey: string, status: AttendanceStatus) => void
  clearStatus: (dateKey: string) => void
  setTotals: (sickTotal: number, casualTotal: number) => void
  setViewMonth: (monthKey: string) => void
}

const defaultMonth = () => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

const applyMonthlyAccrual = (
  state: Pick<AttendanceState, 'sickTotal' | 'casualTotal' | 'lastAccrualMonth'>
) => {
  const currentMonth = defaultMonth()
  if (state.lastAccrualMonth === currentMonth) return state
  return {
    ...state,
    sickTotal: state.sickTotal + 1,
    casualTotal: state.casualTotal + 1,
    lastAccrualMonth: currentMonth,
  }
}

export const useAttendanceStore = create<AttendanceState>()(
  persist(
    (set) => ({
      attendance: {},
      sickTotal: 10,
      casualTotal: 12,
      viewMonth: defaultMonth(),
      lastAccrualMonth: defaultMonth(),
      setStatus: (dateKey, status) =>
        set((state) => ({
          attendance: { ...state.attendance, [dateKey]: status },
        })),
      clearStatus: (dateKey) =>
        set((state) => {
          const next = { ...state.attendance }
          delete next[dateKey]
          return { attendance: next }
        }),
      setTotals: (sickTotal, casualTotal) => set({ sickTotal, casualTotal }),
      setViewMonth: (viewMonth) => set({ viewMonth }),
    }),
    {
      name: 'hrms-attendance-store',
      onRehydrateStorage: () => (state) => {
        if (!state) return
        const next = applyMonthlyAccrual(state)
        if (next !== state) {
          state.sickTotal = next.sickTotal
          state.casualTotal = next.casualTotal
          state.lastAccrualMonth = next.lastAccrualMonth
        }
      },
    }
  )
)
