"use client"

import * as React from "react"
import { Card } from "@/components/ui/card"
import { MessageList, Message } from "./message-list"
import { MessageInput } from "./message-input"
import { ConversationSidebar } from "./conversation-sidebar"
import {
  fetchDocuments,
  submitAgentTask,
  getAgentJobStatusWsUrl,
  createConversation,
  listMessages,
  createMessage,
  updateMessage,
  Document,
} from "@/lib/api"

interface ChatInterfaceProps {
  userId: number
}

export function ChatInterface({ userId }: ChatInterfaceProps) {
  const [currentConversationId, setCurrentConversationId] = React.useState<string | null>(null)
  const [messages, setMessages] = React.useState<Message[]>([])
  const [isLoading, setIsLoading] = React.useState(false)
  const [currentJobId, setCurrentJobId] = React.useState<string | null>(null)
  const wsRef = React.useRef<WebSocket | null>(null)
  const assistantMessageIdRef = React.useRef<string | null>(null)
  const conversationIdRef = React.useRef<string | null>(null)
  const skipNextLoadRef = React.useRef(false)

  conversationIdRef.current = currentConversationId

  // Load messages when conversation changes (skip when we just created the conv in handleSend)
  React.useEffect(() => {
    if (!currentConversationId) {
      setMessages([])
      return
    }
    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false
      return
    }
    loadMessages(currentConversationId)
  }, [currentConversationId])

  const loadMessages = async (conversationId: string) => {
    try {
      const response = await listMessages(conversationId)
      // Convert API messages to UI messages
      const uiMessages: Message[] = response.messages.map((msg) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        timestamp: new Date(msg.created_at),
        fileIds: msg.file_ids,
      }))
      setMessages(uiMessages)
    } catch (error) {
      console.error("Failed to load messages:", error)
      setMessages([])
    }
  }

  // Fetch documents for mentions
  const handleFetchDocuments = React.useCallback(async (): Promise<Document[]> => {
    try {
      const response = await fetchDocuments(userId)
      return response.documents
    } catch (error) {
      console.error("Failed to fetch documents:", error)
      return []
    }
  }, [userId])

  // Update message from job status (from WebSocket or single payload)
  const applyJobStatus = React.useCallback(
    (messageId: string, status: {
      status: string
      result?: string
      error?: string
      citations?: Array<{ source: string; snippet?: string }>
      steps?: Array<{ step_id: number; description: string; tool_used?: string; response?: string }>
    }) => {
      const finalContent =
        status.result ??
        (status.status === "running" ? "Processing your task..." : undefined)
      const displayContent =
        finalContent ??
        (status.status === "running" ? "Processing your task..." : status.error ?? "Task failed. Please try again.")

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== messageId) return msg
          return {
            ...msg,
            jobStatus: status as import("@/lib/api").JobStatusResponse,
            content: displayContent,
          }
        })
      )
      if (status.status === "completed" || status.status === "failed") {
        setIsLoading(false)
        setCurrentJobId(null)
        // Persist final content so chat history shows actual output
        const convId = conversationIdRef.current
        const contentToSave = status.status === "completed"
          ? (status.result ?? displayContent)
          : (status.error ?? "Task failed. Please try again.")
        if (convId && messageId) {
          updateMessage(convId, messageId, contentToSave).catch((err) =>
            console.error("Failed to persist message:", err)
          )
        }
      }
    },
    []
  )

  // Handle new conversation
  const handleNewConversation = async () => {
    try {
      const newConv = await createConversation(userId)
      setCurrentConversationId(newConv.id)
      setMessages([])
    } catch (error) {
      console.error("Failed to create conversation:", error)
    }
  }

  // Handle conversation select
  const handleConversationSelect = (conversationId: string) => {
    setCurrentConversationId(conversationId)
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    setIsLoading(false)
    setCurrentJobId(null)
  }

  // Handle message send
  const handleSend = React.useCallback(
    async (messageText: string, fileIds: string[]) => {
      // Ensure we have a conversation
      let conversationId = currentConversationId
      if (!conversationId) {
        try {
          const newConv = await createConversation(userId)
          conversationId = newConv.id
          setCurrentConversationId(conversationId)
          skipNextLoadRef.current = true
        } catch (error) {
          console.error("Failed to create conversation:", error)
          return
        }
      }

      // Create user message
      const userMessageId = `user-${Date.now()}`
      const userMessage: Message = {
        id: userMessageId,
        role: "user",
        content: messageText,
        timestamp: new Date(),
        fileIds: fileIds.length > 0 ? fileIds : undefined,
      }

      setMessages((prev) => [...prev, userMessage])
      setIsLoading(true)

      // Save user message to backend
      try {
        await createMessage(
          conversationId!,
          userId,
          "user",
          messageText,
          fileIds
        )
      } catch (error) {
        console.error("Failed to save user message:", error)
      }

      // Create assistant message placeholder
      const assistantMessageId = `assistant-${Date.now()}`
      const assistantMessage: Message = {
        id: assistantMessageId,
        role: "assistant",
        content: "Processing your task...",
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, assistantMessage])
      assistantMessageIdRef.current = assistantMessageId

      try {
        // Submit agent task with user and file IDs (for knowledge_search over uploaded docs)
        const response = await submitAgentTask({
          task: messageText,
          user_id: userId,
          file_ids: fileIds.length > 0 ? fileIds : undefined,
        })

        setCurrentJobId(response.job_id)

        // Save assistant message with job_id
        try {
          const savedMessage = await createMessage(
            conversationId!,
            userId,
            "assistant",
            "Processing your task...",
            [],
            response.job_id
          )
          // Update message ID
          assistantMessageIdRef.current = savedMessage.id
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId
                ? { ...msg, id: savedMessage.id }
                : msg
            )
          )
        } catch (error) {
          console.error("Failed to save assistant message:", error)
        }

        // Connect WebSocket for job status
        if (wsRef.current) {
          wsRef.current.close()
          wsRef.current = null
        }
        const wsUrl = getAgentJobStatusWsUrl(response.job_id)
        const ws = new WebSocket(wsUrl)
        wsRef.current = ws
        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data)
            if (data.event === "status" && data.status) {
              const msgId = assistantMessageIdRef.current
              if (msgId) applyJobStatus(msgId, data)
            }
          } catch {
            // ignore parse errors
          }
        }
        ws.onerror = () => {
          setIsLoading(false)
          setCurrentJobId(null)
        }
        ws.onclose = () => {
          wsRef.current = null
        }
      } catch (error) {
        console.error("Failed to submit task:", error)
        setIsLoading(false)
        setMessages((prev) => {
          const newMessages = [...prev]
          const lastIndex = newMessages.length - 1
          if (lastIndex >= 0 && newMessages[lastIndex].role === "assistant") {
            newMessages[lastIndex] = {
              ...newMessages[lastIndex],
              content: "Failed to process your task. Please try again.",
            }
          }
          return newMessages
        })
      }
    },
    [currentConversationId, userId, applyJobStatus]
  )

  // Cleanup WebSocket on unmount
  React.useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
        wsRef.current = null
      }
    }
  }, [])

  return (
    <div className="flex h-full">
      <ConversationSidebar
        userId={userId}
        currentConversationId={currentConversationId}
        onConversationSelect={handleConversationSelect}
        onNewConversation={handleNewConversation}
      />

      <Card className="flex flex-1 flex-col">
        <div className="border-b p-4">
          <h2 className="text-lg font-semibold">AgentOS Chat</h2>
          <p className="text-sm text-muted-foreground">
            {currentConversationId
              ? "Ask questions or give tasks. The agent will plan and execute autonomously."
              : "Start a new conversation to begin"}
          </p>
        </div>

        <MessageList messages={messages} isLoading={isLoading} />

        <div className="border-t p-4">
          <MessageInput
            onSend={handleSend}
            onFetchDocuments={handleFetchDocuments}
            userId={userId}
            disabled={isLoading}
          />
        </div>
      </Card>
    </div>
  )
}
