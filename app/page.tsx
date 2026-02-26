"use client"

import * as React from "react"
import { ChatInterface } from "@/components/chat/chat-interface"

export default function Home() {
  const [userId, setUserId] = React.useState<number | null>(null)

  React.useEffect(() => {
    const storedUserId = localStorage.getItem("userId")
    if (storedUserId) {
      setUserId(parseInt(storedUserId, 10))
    }
  }, [])

  if (!userId) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold">Please login</h2>
          <p className="text-muted-foreground mt-2">
            You need to be logged in to access the chat.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <main className="flex h-full flex-col">
        <ChatInterface userId={userId} />
      </main>
    </div>
  )
}
