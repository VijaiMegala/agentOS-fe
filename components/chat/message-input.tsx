"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Send, FileText, X } from "lucide-react"
import { Document } from "@/lib/api"
import { cn } from "@/lib/utils"

interface MentionedDocument {
  id: string
  title: string
  file_url: string
}

interface MessageInputProps {
  onSend: (message: string, fileIds: string[]) => void
  onFetchDocuments: () => Promise<Document[]>
  userId: number
  disabled?: boolean
}

export function MessageInput({
  onSend,
  onFetchDocuments,
  userId,
  disabled = false,
}: MessageInputProps) {
  const [input, setInput] = React.useState("")
  const [showMentions, setShowMentions] = React.useState(false)
  const [mentionQuery, setMentionQuery] = React.useState("")
  const [documents, setDocuments] = React.useState<Document[]>([])
  const [mentionedDocs, setMentionedDocs] = React.useState<MentionedDocument[]>([])
  const [mentionIndex, setMentionIndex] = React.useState(-1)
  const [dropdownPosition, setDropdownPosition] = React.useState({
    top: 0,
    left: 0,
    width: 0,
    placeAbove: false,
    bottom: undefined as number | undefined,
  })
  const inputRef = React.useRef<HTMLInputElement>(null)
  const inputWrapperRef = React.useRef<HTMLDivElement>(null)
  const mentionStartPos = React.useRef<number>(-1)

  const DROPDOWN_MAX_HEIGHT = 300
  const DROPDOWN_GAP = 4

  // Position dropdown in viewport (for portal); flip above input if not enough space below
  const updateDropdownPosition = React.useCallback(() => {
    const wrapper = inputWrapperRef.current
    if (!wrapper || typeof window === "undefined") return
    const rect = wrapper.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - DROPDOWN_GAP
    const placeAbove =
      spaceBelow < DROPDOWN_MAX_HEIGHT && rect.top > DROPDOWN_MAX_HEIGHT + DROPDOWN_GAP
    setDropdownPosition({
      top: placeAbove ? 0 : rect.bottom + DROPDOWN_GAP,
      left: rect.left,
      width: Math.max(rect.width, 260),
      placeAbove,
      bottom: placeAbove ? window.innerHeight - rect.top + DROPDOWN_GAP : undefined,
    })
  }, [])

  React.useLayoutEffect(() => {
    if (!showMentions) return
    updateDropdownPosition()
    const onScrollOrResize = () => updateDropdownPosition()
    window.addEventListener("scroll", onScrollOrResize, true)
    window.addEventListener("resize", onScrollOrResize)
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true)
      window.removeEventListener("resize", onScrollOrResize)
    }
  }, [showMentions, updateDropdownPosition])

  // Debounced document fetch with unique documents
  const fetchDocumentsDebounced = React.useCallback(
    async (query: string) => {
      try {
        const docs = await onFetchDocuments()
        // Get unique documents by title (in case of duplicates)
        const uniqueDocs = Array.from(
          new Map(docs.map((doc) => [doc.title.toLowerCase(), doc])).values()
        )
        // Filter documents by query (case-insensitive)
        const filtered = uniqueDocs.filter((doc) =>
          doc.title.toLowerCase().includes(query.toLowerCase())
        )
        setDocuments(filtered)
      } catch (error) {
        console.error("Failed to fetch documents:", error)
        setDocuments([])
      }
    },
    [onFetchDocuments]
  )

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setInput(value)

    // Check for '@' mention
    const cursorPos = e.target.selectionStart || 0
    const textBeforeCursor = value.substring(0, cursorPos)
    const lastAtIndex = textBeforeCursor.lastIndexOf("@")

    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.substring(lastAtIndex + 1)
      // Check if there's a space after @ (mention ended)
      if (textAfterAt.includes(" ") || textAfterAt.includes("\n")) {
        setShowMentions(false)
        mentionStartPos.current = -1
      } else {
        // Show mentions popover
        mentionStartPos.current = lastAtIndex
        setMentionQuery(textAfterAt)
        setShowMentions(true)
        setMentionIndex(-1)
        fetchDocumentsDebounced(textAfterAt)
      }
    } else {
      setShowMentions(false)
      mentionStartPos.current = -1
    }
  }

  // Handle document selection from mentions
  const handleSelectDocument = (doc: Document) => {
    if (mentionStartPos.current === -1) return

    const beforeMention = input.substring(0, mentionStartPos.current)
    const afterMention = input.substring(
      mentionStartPos.current + 1 + mentionQuery.length
    )

    // Add document name to message with a space after
    const newInput = `${beforeMention}@${doc.title} ${afterMention}`
    setInput(newInput)

    // Add to mentioned documents if not already added
    if (!mentionedDocs.find((d) => d.id === doc.id)) {
      setMentionedDocs([
        ...mentionedDocs,
        {
          id: doc.id,
          title: doc.title,
          file_url: doc.file_url,
        },
      ])
    }

    setShowMentions(false)
    mentionStartPos.current = -1
    setMentionQuery("")
    
    // Focus input and set cursor position after the mention
    setTimeout(() => {
      if (inputRef.current) {
        const newCursorPos = mentionStartPos.current + 1 + doc.title.length + 1
        inputRef.current.focus()
        inputRef.current.setSelectionRange(newCursorPos, newCursorPos)
      }
    }, 0)
  }

  // Handle keyboard navigation in mentions
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showMentions && documents.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setMentionIndex((prev) =>
          prev < documents.length - 1 ? prev + 1 : prev
        )
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setMentionIndex((prev) => (prev > 0 ? prev - 1 : -1))
      } else if (e.key === "Enter" && mentionIndex >= 0) {
        e.preventDefault()
        handleSelectDocument(documents[mentionIndex])
      } else if (e.key === "Escape") {
        setShowMentions(false)
        mentionStartPos.current = -1
      }
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Remove mentioned document
  const handleRemoveMention = (docId: string) => {
    setMentionedDocs(mentionedDocs.filter((d) => d.id !== docId))
    // Also remove from input text
    const newInput = input.replace(
      new RegExp(`@[^@\\s]*${mentionedDocs.find((d) => d.id === docId)?.title}[^@\\s]*`, "g"),
      ""
    )
    setInput(newInput.trim())
  }

  // Extract document mentions from text and match to documents
  const extractMentionedFileIds = React.useCallback(
    async (text: string): Promise<string[]> => {
      const mentionRegex = /@([^\s@]+)/g
      const matches = Array.from(text.matchAll(mentionRegex))
      const mentionedTitles = matches.map((m) => m[1])

      if (mentionedTitles.length === 0) return []

      try {
        const allDocs = await onFetchDocuments()
        const matchedIds: string[] = []

        for (const title of mentionedTitles) {
          const doc = allDocs.find(
            (d) => d.title.toLowerCase() === title.toLowerCase()
          )
          if (doc && !matchedIds.includes(doc.id)) {
            matchedIds.push(doc.id)
          }
        }

        return matchedIds
      } catch (error) {
        console.error("Failed to extract mentions:", error)
        return mentionedDocs.map((d) => d.id)
      }
    },
    [onFetchDocuments, mentionedDocs]
  )

  // Send message
  const handleSend = async () => {
    if (!input.trim() || disabled) return

    // Get file IDs from both tracked mentions and parsed text
    const trackedFileIds = mentionedDocs.map((d) => d.id)
    const parsedFileIds = await extractMentionedFileIds(input)
    
    // Combine and deduplicate
    const allFileIds = Array.from(new Set([...trackedFileIds, ...parsedFileIds]))

    onSend(input, allFileIds)
    setInput("")
    setMentionedDocs([])
    setShowMentions(false)
    mentionStartPos.current = -1
  }

  return (
    <div className="relative w-full">
      {/* Mentioned documents badges */}
      {mentionedDocs.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {mentionedDocs.map((doc) => (
            <Badge
              key={doc.id}
              variant="secondary"
              className="flex items-center gap-1 pr-1"
            >
              <FileText className="h-3 w-3" />
              <span className="max-w-[200px] truncate">{doc.title}</span>
              <button
                type="button"
                onClick={() => handleRemoveMention(doc.id)}
                className="ml-1 rounded-full hover:bg-muted"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {/* Input with mentions popover */}
      <div className="relative">
        <div className="flex gap-2">
          <div ref={inputWrapperRef} className="relative flex-1">
            <Input
              ref={inputRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder="Type your task... Use @ to mention documents"
              disabled={disabled}
              className="pr-12"
            />
          </div>
          <Button
            onClick={handleSend}
            disabled={disabled || !input.trim()}
            size="icon"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Mentions dropdown rendered in portal so it's not clipped by overflow-hidden ancestors */}
      {showMentions &&
        typeof document !== "undefined" &&
        dropdownPosition.width > 0 &&
        createPortal(
          <div
            className="fixed z-[100] min-h-[44px] rounded-md border border-border bg-popover text-popover-foreground shadow-lg"
            style={{
              ...(dropdownPosition.placeAbove && dropdownPosition.bottom != null
                ? { bottom: dropdownPosition.bottom, left: dropdownPosition.left, width: dropdownPosition.width }
                : { top: dropdownPosition.top, left: dropdownPosition.left, width: dropdownPosition.width }),
            }}
          >
            <ScrollArea className="max-h-[300px]">
              <div className="p-1">
                {documents.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-muted-foreground">
                    No documents found
                  </div>
                ) : (
                  documents.map((doc, index) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectDocument(doc)}
                      className={cn(
                        "w-full rounded-md px-3 py-2 text-left text-sm transition-colors",
                        index === mentionIndex
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-accent hover:text-accent-foreground"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{doc.title}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>,
          document.body
        )}
    </div>
  )
}
