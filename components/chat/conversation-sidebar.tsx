"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Plus, MessageSquare, Trash2 } from "lucide-react"
import { Conversation, createConversation, listConversations, deleteConversation } from "@/lib/api"
import { cn } from "@/lib/utils"

interface ConversationSidebarProps {
  userId: number
  currentConversationId: string | null
  onConversationSelect: (conversationId: string) => void
  onNewConversation: () => void
}

export function ConversationSidebar({
  userId,
  currentConversationId,
  onConversationSelect,
  onNewConversation,
}: ConversationSidebarProps) {
  const [conversations, setConversations] = React.useState<Conversation[]>([])
  const [isLoading, setIsLoading] = React.useState(false)

  const loadConversations = React.useCallback(async () => {
    try {
      const response = await listConversations(userId)
      setConversations(response.conversations)
    } catch (error) {
      console.error("Failed to load conversations:", error)
    }
  }, [userId])

  React.useEffect(() => {
    loadConversations()
  }, [loadConversations])

  const handleNewConversationClick = async () => {
    setIsLoading(true)
    try {
      const newConv = await createConversation(userId)
      setConversations((prev) => [newConv, ...prev])
      onConversationSelect(newConv.id)
      onNewConversation()
    } catch (error) {
      console.error("Failed to create conversation:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteConversation = async (
    e: React.MouseEvent,
    conversationId: string
  ) => {
    e.stopPropagation()
    try {
      await deleteConversation(conversationId)
      setConversations((prev) => prev.filter((c) => c.id !== conversationId))
      if (currentConversationId === conversationId) {
        onNewConversation()
      }
    } catch (error) {
      console.error("Failed to delete conversation:", error)
    }
  }

  return (
    <div className="flex h-full w-64 flex-col border-r bg-muted/30">
      <div className="border-b p-4">
        <Button
          onClick={handleNewConversationClick}
          disabled={isLoading}
          className="w-full"
          size="sm"
        >
          <Plus className="mr-2 h-4 w-4" />
          New Conversation
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {conversations.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              No conversations yet. Start a new one!
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={cn(
                  "group relative flex items-center gap-2 rounded-lg p-3 text-sm transition-colors cursor-pointer",
                  currentConversationId === conv.id
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent"
                )}
                onClick={() => onConversationSelect(conv.id)}
              >
                <MessageSquare className="h-4 w-4 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="truncate font-medium">
                    {conv.title || "New Conversation"}
                  </div>
                  <div className="text-xs opacity-70">
                    {new Date(conv.updated_at).toLocaleDateString()}
                  </div>
                </div>
                <button
                  onClick={(e) => handleDeleteConversation(e, conv.id)}
                  className={cn(
                    "opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/20",
                    currentConversationId === conv.id && "opacity-100"
                  )}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
