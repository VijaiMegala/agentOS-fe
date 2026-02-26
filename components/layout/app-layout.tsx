"use client"

import * as React from "react"
import { useRouter, usePathname } from "next/navigation"
import { Sidebar } from "./sidebar"

interface AppLayoutProps {
  children: React.ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [userId, setUserId] = React.useState<number | null>(null)

  React.useEffect(() => {
    const storedUserId = localStorage.getItem("userId")
    if (storedUserId) {
      setUserId(parseInt(storedUserId, 10))
    } else {
      // Redirect to login if not authenticated (except auth pages)
      if (!pathname.startsWith("/login") && !pathname.startsWith("/signup")) {
        router.push("/login")
      }
    }
  }, [pathname, router])

  const handleLogout = () => {
    localStorage.removeItem("userId")
    localStorage.removeItem("userName")
    localStorage.removeItem("userEmail")
    router.push("/login")
  }

  // Don't show sidebar on auth pages
  if (pathname.startsWith("/login") || pathname.startsWith("/signup")) {
    return <>{children}</>
  }

  return (
    <div className="flex h-screen">
      <Sidebar userId={userId || undefined} onLogout={handleLogout} />
      <main className="flex-1 overflow-hidden">{children}</main>
    </div>
  )
}
