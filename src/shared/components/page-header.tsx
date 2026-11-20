'use client'

import { type LucideIcon } from 'lucide-react'

interface PageHeaderProps {
  title: string
  description?: string
  icon?: LucideIcon
  actions?: React.ReactNode
  lastUpdated?: string
  badge?: string
}

export function PageHeader(_props: PageHeaderProps) {
  // All PageHeaders are hidden globally as requested
  return null
}
