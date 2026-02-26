"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { MessageSquare, Database, LogOut, Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface SidebarProps {
  userId?: number
  onLogout?: () => void
}

export function Sidebar({ userId, onLogout }: SidebarProps) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = React.useState(true)

  const navItems = [
    {
      title: "Chat",
      href: "/",
      icon: MessageSquare,
    },
    {
      title: "Knowledge Base",
      href: "/knowledge",
      icon: Database,
    },
  ]

  return (
    <aside
      className={cn(
        "flex h-screen flex-col border-r bg-card transition-all duration-300",
        isOpen ? "w-64" : "w-16"
      )}
    >
      <div className="flex h-16 items-center border-b px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsOpen(!isOpen)}
          className="h-8 w-8"
        >
          <Menu className="h-4 w-4" />
        </Button>
        {isOpen && (
          <h2 className="ml-2 text-lg font-semibold">AgentOS</h2>
        )}
      </div>

      <nav className="flex-1 space-y-1 p-4">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center rounded-lg text-sm font-medium transition-colors",
                isOpen ? "gap-3 px-3 py-2" : "justify-center p-2",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {isOpen && <span>{item.title}</span>}
            </Link>
          )
        })}
      </nav>

      {userId && onLogout && isOpen && (
        <div className="border-t p-4">
          <Button
            variant="ghost"
            className="w-full justify-start"
            onClick={onLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      )}
    </aside>
  )
}
