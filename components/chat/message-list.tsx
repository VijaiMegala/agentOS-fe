"use client"

import * as React from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { User, Bot, Loader2, FileText, ExternalLink } from "lucide-react"
import { JobStatusResponse } from "@/lib/api"
import { cn } from "@/lib/utils"

/** Capitalize first letter of a string; leave rest unchanged. */
function capitalizeFirst(str: string): string {
  if (!str.length) return str
  return str.charAt(0).toUpperCase() + str.slice(1)
}

/** Renders inline text with **bold** as <strong> and capitalizes bold segments. */
function InlineBold({ content }: { content: string }) {
  const parts = content.split(/\*\*(.+?)\*\*/g)
  if (parts.length === 1) return <>{content}</>
  return (
    <>
      {parts.map((segment, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold">
            {capitalizeFirst(segment)}
          </strong>
        ) : (
          <React.Fragment key={i}>{segment}</React.Fragment>
        )
      )}
    </>
  )
}

const BULLET_LINE_REGEX = /^\*\s+/
const NUMBERED_LINE_REGEX = /^(\d+)\.\s+/

/**
 * Renders message content with **bold**, bullet lists (* ), and numbered lists (1. ).
 * Preserves newlines and list structure.
 */
function MessageContent({ content }: { content: string }) {
  const lines = content.split(/\n/)
  const nodes: React.ReactNode[] = []
  let key = 0

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const isBullet = BULLET_LINE_REGEX.test(line)
    const isNumbered = NUMBERED_LINE_REGEX.test(line)

    if (isBullet) {
      const items: React.ReactNode[] = []
      while (i < lines.length && BULLET_LINE_REGEX.test(lines[i])) {
        const text = lines[i].replace(BULLET_LINE_REGEX, "").trim()
        items.push(
          <li key={i}>
            <InlineBold content={text} />
          </li>
        )
        i++
      }
      nodes.push(
        <ul key={key++} className="list-disc pl-6 my-2 space-y-1 text-sm">
          {items}
        </ul>
      )
      continue
    }

    if (isNumbered) {
      const items: React.ReactNode[] = []
      while (i < lines.length && NUMBERED_LINE_REGEX.test(lines[i])) {
        const text = lines[i].replace(NUMBERED_LINE_REGEX, "").trim()
        items.push(
          <li key={i}>
            <InlineBold content={text} />
          </li>
        )
        i++
      }
      nodes.push(
        <ol key={key++} className="list-decimal pl-6 my-2 space-y-1 text-sm">
          {items}
        </ol>
      )
      continue
    }

    if (line.trim() === "") {
      nodes.push(<br key={key++} />)
    } else {
      nodes.push(
        <span key={key++} className="block">
          <InlineBold content={line} />
        </span>
      )
    }
    i++
  }

  return <div className="space-y-0.5">{nodes}</div>
}

export interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
  fileIds?: string[]
  jobStatus?: JobStatusResponse
}

interface MessageListProps {
  messages: Message[]
  isLoading?: boolean
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isLoading])

  return (
    <ScrollArea className="flex-1" ref={scrollRef}>
      <div className="space-y-4 p-4">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-center">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">Welcome to AgentOS</h3>
              <p className="text-sm text-muted-foreground">
                Start by typing a task. Use @ to mention documents from your
                knowledge base.
              </p>
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "flex gap-3",
              message.role === "user" ? "justify-end" : "justify-start"
            )}
          >
            {message.role === "assistant" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Bot className="h-4 w-4" />
              </div>
            )}

            <Card
              className={cn(
                "max-w-[80%] space-y-2 p-4",
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted"
              )}
            >
              {/* File mentions */}
              {message.fileIds && message.fileIds.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {message.fileIds.map((fileId) => (
                    <Badge
                      key={fileId}
                      variant="secondary"
                      className="text-xs"
                    >
                      <FileText className="mr-1 h-3 w-3" />
                      Document
                    </Badge>
                  ))}
                </div>
              )}

              {/* Message content: **bold** rendered as bold with capitalized text */}
              <div className="whitespace-pre-wrap break-words text-sm [&_strong]:font-semibold">
                <MessageContent content={message.content} />
              </div>

              {/* Job status and steps */}
              {message.jobStatus && (
                <div className="mt-3 space-y-2 border-t pt-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={cn(
                        "font-medium",
                        message.jobStatus.status === "completed"
                          ? "text-green-600"
                          : message.jobStatus.status === "failed"
                          ? "text-red-600"
                          : "text-blue-600"
                      )}
                    >
                      {message.jobStatus.status.toUpperCase()}
                    </span>
                    {message.jobStatus.current_step !== undefined &&
                      message.jobStatus.max_steps && (
                        <span className="text-muted-foreground">
                          {message.jobStatus.current_step_description
                            ? message.jobStatus.current_step_description
                            : `Step ${message.jobStatus.current_step} / ${message.jobStatus.max_steps}`}
                        </span>
                      )}
                  </div>

                  {/* Steps */}
                  {message.jobStatus.steps.length > 0 && (
                    <div className="space-y-1">
                      {message.jobStatus.steps.map((step) => (
                        <div
                          key={step.step_id}
                          className="rounded-md bg-background/50 p-2 text-xs"
                        >
                          <div className="font-medium">{step.description}</div>
                          {step.tool_used && (
                            <div className="text-muted-foreground">
                              Tool: {step.tool_used}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Citations: only show when sources are meaningful (e.g. URLs), not raw document UUIDs */}
                  {(() => {
                    const citations = message.jobStatus.citations ?? []
                    const isUrl = (s: string) =>
                      /^https?:\/\//i.test((s || "").trim())
                    const meaningful = citations.filter((c) => isUrl(c.source))
                    const uniqueBySource = meaningful.filter(
                      (c, i, arr) =>
                        arr.findIndex((x) => x.source === c.source) === i
                    )
                    if (uniqueBySource.length === 0) return null
                    return (
                      <div className="space-y-1">
                        <div className="text-xs font-medium">Sources:</div>
                        {uniqueBySource.map((citation, idx) => (
                          <a
                            key={idx}
                            href={citation.source}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-xs text-blue-600 hover:underline"
                          >
                            {citation.source}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )
                  })()}

                  {/* Error */}
                  {message.jobStatus.error && (
                    <div className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                      {message.jobStatus.error.includes("openrouter.ai") ? (
                        <>
                          <p className="font-medium">Rate limit or provider error</p>
                          <p className="mt-1">
                            The free AI model is temporarily limited. Retry shortly or add your own API key for higher limits.
                          </p>
                          <a
                            href="https://openrouter.ai/settings/integrations"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-block text-primary underline"
                          >
                            OpenRouter API keys →
                          </a>
                        </>
                      ) : (
                        message.jobStatus.error
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Timestamp */}
              <div className="text-xs opacity-70">
                {message.timestamp.toLocaleTimeString()}
              </div>
            </Card>

            {message.role === "user" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {/* Only show bottom loader when loading and last message is not already an assistant placeholder */}
        {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Bot className="h-4 w-4" />
            </div>
            <Card className="bg-muted p-4">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Processing...</span>
              </div>
            </Card>
          </div>
        )}
      </div>
    </ScrollArea>
  )
}
