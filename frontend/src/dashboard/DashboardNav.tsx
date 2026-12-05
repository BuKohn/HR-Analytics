import { BookOpen, Building2, ClipboardList } from 'lucide-react'

export type DashboardSection = 'structure' | 'courses' | 'surveys'

interface DashboardNavProps {
  active: DashboardSection
}

export function DashboardNav({ active }: DashboardNavProps) {
  return (
    <nav className="dashboard-nav" aria-label="Разделы панели">
      <a
        href="/dashboard"
        className={active === 'structure' ? 'is-active' : undefined}
      >
        <Building2 size={17} />
        Структура
      </a>
      <a
        href="/dashboard?tab=courses"
        className={active === 'courses' ? 'is-active' : undefined}
      >
        <BookOpen size={17} />
        Обучение
      </a>
      <a
        href="/surveys"
        className={active === 'surveys' ? 'is-active' : undefined}
      >
        <ClipboardList size={17} />
        Опросники
      </a>
    </nav>
  )
}
