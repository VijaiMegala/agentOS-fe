"use client"

import * as React from "react"
import { toast } from "sonner"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Upload, Link as LinkIcon, FileText, Loader2, CheckCircle2, Trash2, Sparkles, X } from "lucide-react"
import { fetchDocuments, deleteDocument, startEmbeddingsJob, getEmbeddingsStatusWsUrl, getIngestionStatusWsUrl } from "@/lib/api"
import type { Document } from "@/lib/api"

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

interface DriveFile {
  id: string
  name: string
  mimeType: string
  modifiedTime?: string
  drive_url?: string
}

export default function KnowledgeBasePage() {
  const [userId, setUserId] = React.useState<number | null>(null)
  const [isDriveConnected, setIsDriveConnected] = React.useState(false)
  const [driveFiles, setDriveFiles] = React.useState<DriveFile[]>([])
  const [documents, setDocuments] = React.useState<Document[]>([])
  const [isLoading, setIsLoading] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [uploadTitle, setUploadTitle] = React.useState("")
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [embeddingDocId, setEmbeddingDocId] = React.useState<string | null>(null)
  const [embeddingStatus, setEmbeddingStatus] = React.useState<string>("")
  const [ingestModalOpen, setIngestModalOpen] = React.useState(false)
  const [modalFiles, setModalFiles] = React.useState<DriveFile[]>([])
  const [modalNextToken, setModalNextToken] = React.useState<string | null>(null)
  const [selectedFileIds, setSelectedFileIds] = React.useState<Set<string>>(new Set())
  const [loadingModalFiles, setLoadingModalFiles] = React.useState(false)
  const [ingesting, setIngesting] = React.useState(false)
  const [ingestionStatus, setIngestionStatus] = React.useState<string>("")
  const [docToDeleteId, setDocToDeleteId] = React.useState<string | null>(null)
  const userIdRef = React.useRef<number | null>(null)
  userIdRef.current = userId

  React.useEffect(() => {
    const storedUserId = localStorage.getItem("userId")
    if (storedUserId) {
      const id = parseInt(storedUserId, 10)
      setUserId(id)
      loadDocuments(id)
      checkDriveStatus()
    }
  }, [])

  const checkDriveStatus = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/drive/status`)
      if (response.ok) {
        const data = await response.json()
        setIsDriveConnected(data.connected || false)
        if (data.connected) {
          loadDriveFiles()
        }
      }
    } catch (error) {
      console.error("Failed to check drive status:", error)
    }
  }

  const loadDriveFiles = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/drive/files`)
      if (response.ok) {
        const data = await response.json()
        setDriveFiles(data.files || [])
      }
    } catch (error) {
      console.error("Failed to load drive files:", error)
    }
  }

  const loadDocuments = async (id: number) => {
    try {
      const response = await fetchDocuments(id)
      setDocuments(response.documents)
    } catch (error) {
      console.error("Failed to load documents:", error)
    }
  }

  const handleConnectDrive = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/drive/oauth/init`)
      if (response.ok) {
        const data = await response.json()
        // Redirect to Google OAuth
        window.location.href = data.auth_url
      }
    } catch (error) {
      console.error("Failed to initiate OAuth:", error)
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      if (!uploadTitle) {
        setUploadTitle(file.name)
      }
    }
  }

  const handleUpload = async () => {
    if (!selectedFile || !userId) return

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append("user_id", userId.toString())
      formData.append("title", uploadTitle || selectedFile.name)
      formData.append("file", selectedFile)

      const response = await fetch(`${API_BASE_URL}/knowledge/upload`, {
        method: "POST",
        body: formData,
      })

      if (response.ok) {
        // Reload documents
        await loadDocuments(userId)
        setSelectedFile(null)
        setUploadTitle("")
        toast.success("File uploaded successfully!")
      } else {
        const error = await response.json().catch(() => ({ detail: "Upload failed" }))
        toast.error(error.detail || "Upload failed")
      }
    } catch (error) {
      console.error("Upload error:", error)
      toast.error("Failed to upload file")
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteDoc = async (docId: string) => {
    if (!userId) return
    setDeletingId(docId)
    try {
      await deleteDocument(docId, userId)
      await loadDocuments(userId)
      toast.success("Document removed from knowledge base")
    } catch (e) {
      console.error("Delete error:", e)
      toast.error(e instanceof Error ? e.message : "Failed to delete document")
    } finally {
      setDeletingId(null)
      setDocToDeleteId(null)
    }
  }

  const confirmDeleteDoc = (docId: string) => setDocToDeleteId(docId)

  const handleCreateEmbeddings = async (docId: string) => {
    if (!userId) return
    setEmbeddingDocId(docId)
    setEmbeddingStatus("Starting…")
    try {
      const { job_id } = await startEmbeddingsJob([docId], userId)
      const wsUrl = getEmbeddingsStatusWsUrl(job_id)
      const ws = new WebSocket(wsUrl)
      await new Promise<void>((resolve, reject) => {
        ws.onopen = () => resolve()
        ws.onerror = () => reject(new Error("WebSocket connection failed"))
      })
      await new Promise<void>((resolve) => {
        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data as string) as {
              event: string
              document_id?: string
              chunks?: number
              current?: number
              total?: number
              documents_processed?: number
              chunks_created?: number
              message?: string
              phase?: string
            }
            switch (data.event) {
              case "connected":
              case "started":
                setEmbeddingStatus("Processing…")
                break
              case "fetching":
                setEmbeddingStatus("Fetching document…")
                break
              case "chunking":
                setEmbeddingStatus(`Chunking… ${data.chunks ?? 0} chunks`)
                break
              case "embedding":
                setEmbeddingStatus(
                  data.total != null && data.current != null
                    ? `Embedding… ${data.current}/${data.total} chunks`
                    : "Embedding…"
                )
                break
              case "storing":
                setEmbeddingStatus(
                  data.phase === "pinecone"
                    ? `Storing in Pinecone… (${data.total ?? 0} vectors)`
                    : "Saving to database…"
                )
                break
              case "document_done":
                setEmbeddingStatus(`Document done (${data.chunks ?? 0} chunks).`)
                break
              case "ping":
                // Keep-alive from server; no UI change
                break
              case "done":
                setEmbeddingStatus("")
                setEmbeddingDocId(null)
                ws.close()
                loadDocuments(userId).then(() => {
                  toast.success(
                    `${data.documents_processed ?? 0} document(s) processed, ${data.chunks_created ?? 0} chunks created.`
                  )
                })
                resolve()
                return
              case "error":
                setEmbeddingStatus("")
                setEmbeddingDocId(null)
                ws.close()
                toast.error(data.message ?? "Embedding failed")
                resolve()
                return
              default:
                break
            }
          } catch {
            // ignore parse errors
          }
        }
        ws.onclose = () => resolve()
      })
    } catch (e) {
      console.error("Create embeddings error:", e)
      setEmbeddingStatus("")
      setEmbeddingDocId(null)
      toast.error(e instanceof Error ? e.message : "Failed to create embeddings")
    }
  }

  const openIngestModal = async () => {
    setIngestModalOpen(true)
    setModalFiles([])
    setModalNextToken(null)
    setSelectedFileIds(new Set())
    setLoadingModalFiles(true)
    try {
      const response = await fetch(`${API_BASE_URL}/drive/files?page_size=100`)
      if (response.ok) {
        const data = await response.json()
        setModalFiles(data.files || [])
        setModalNextToken(data.next_page_token ?? null)
      } else {
        const err = await response.json().catch(() => ({}))
        const msg = err.detail || "Failed to load drive files. Enable the Google Drive API in your Cloud project (see GOOGLE_OAUTH_SETUP.md)."
        toast.error(msg)
      }
    } catch (e) {
      console.error("Failed to load drive files:", e)
      toast.error("Failed to load drive files")
    } finally {
      setLoadingModalFiles(false)
    }
  }

  const loadMoreModalFiles = async () => {
    if (!modalNextToken || loadingModalFiles) return
    setLoadingModalFiles(true)
    try {
      const response = await fetch(
        `${API_BASE_URL}/drive/files?page_size=100&page_token=${encodeURIComponent(modalNextToken)}`
      )
      if (response.ok) {
        const data = await response.json()
        setModalFiles((prev) => [...prev, ...(data.files || [])])
        setModalNextToken(data.next_page_token ?? null)
      }
    } catch (e) {
      console.error("Failed to load more files:", e)
    } finally {
      setLoadingModalFiles(false)
    }
  }

  const toggleFileSelection = (id: string) => {
    setSelectedFileIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAllFiles = () => {
    setSelectedFileIds(new Set(modalFiles.map((f) => f.id)))
  }

  const deselectAllFiles = () => {
    setSelectedFileIds(new Set())
  }

  const handleIngestSelected = async () => {
    if (!userId || selectedFileIds.size === 0) return
    setIngesting(true)
    setIngestionStatus("Starting…")
    try {
      const response = await fetch(`${API_BASE_URL}/ingestion/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          incremental: false,
          file_ids: Array.from(selectedFileIds),
        }),
      })
      if (response.ok) {
        const data = await response.json()
        const jobId = data.job_id
        setIngestModalOpen(false)
        const wsUrl = getIngestionStatusWsUrl(jobId)
        const ws = new WebSocket(wsUrl)
        ws.onopen = () => {
          setIngestionStatus("Processing…")
        }
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as {
              event: string
              status?: string
              files_processed?: number
              total_files?: number
              files_failed?: number
              error?: string | null
            }
            if (msg.event === "connected" || msg.event === "status") {
              const total = msg.total_files ?? 0
              const processed = msg.files_processed ?? 0
              if (msg.status === "completed") {
                setIngestionStatus(`Completed (${processed}/${total} files)`)
                const uid = userIdRef.current
                if (uid) loadDocuments(uid)
                ws.close()
              } else if (msg.status === "failed") {
                setIngestionStatus(`Failed: ${msg.error ?? "Unknown error"}`)
                const uid = userIdRef.current
                if (uid) loadDocuments(uid)
                ws.close()
              } else if (total > 0) {
                setIngestionStatus(`Processing… ${processed}/${total} files`)
              }
            }
            if (msg.event === "upload") {
              setIngestionStatus("")
              const uid = userIdRef.current
              if (uid) loadDocuments(uid)
              ws.close()
            }
          } catch {
            // ignore parse errors
          }
        }
        ws.onerror = () => {
          ws.close()
        }
        ws.onclose = () => {
          setIngesting(false)
          // Keep completion message visible briefly, then clear
          setTimeout(() => setIngestionStatus(""), 3000)
        }
        // Fallback: if WS closes without completed/upload, refresh list after a delay
        setTimeout(() => {
          if (ws.readyState !== WebSocket.CLOSED) return
          const uid = userIdRef.current
          if (uid) loadDocuments(uid)
          setIngesting(false)
          setIngestionStatus("")
        }, 5000)
      } else {
        const err = await response.json().catch(() => ({}))
        toast.error(err.detail || "Failed to start ingestion")
        setIngesting(false)
      }
    } catch (error) {
      console.error("Ingestion error:", error)
      toast.error("Failed to start ingestion")
      setIngesting(false)
    }
  }

  if (!userId) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Please login</CardTitle>
            <CardDescription>You need to be logged in to access the knowledge base.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-auto">
      <AlertDialog open={!!docToDeleteId} onOpenChange={(open) => !open && setDocToDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove document?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove this document from the knowledge base? Its embeddings will be deleted too.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => docToDeleteId && handleDeleteDoc(docToDeleteId)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Knowledge Base</h1>
        <p className="text-muted-foreground mt-2">
          Connect your Google Drive or upload files to build your knowledge base
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Google Drive Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LinkIcon className="h-5 w-5" />
              Google Drive
            </CardTitle>
            <CardDescription>
              Connect your Google Drive to import documents
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isDriveConnected ? (
              <Button onClick={handleConnectDrive} className="w-full">
                Connect Google Drive
              </Button>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-green-600">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Drive Connected</span>
                </div>
                <Button
                  onClick={openIngestModal}
                  className="w-full"
                  disabled={ingesting}
                >
                  {ingesting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Ingesting…
                    </>
                  ) : (
                    "Ingest Drive Files"
                  )}
                </Button>
                {ingesting && ingestionStatus && (
                  <p className="text-sm text-muted-foreground">
                    {ingestionStatus}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* File Upload Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Upload File
            </CardTitle>
            <CardDescription>
              Upload documents to your knowledge base
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Input
                type="file"
                onChange={handleFileSelect}
                accept=".pdf,.doc,.docx,.txt,.md"
              />
            </div>
            {selectedFile && (
              <div className="space-y-2">
                <Input
                  placeholder="Document title"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                />
                <Button
                  onClick={handleUpload}
                  disabled={uploading}
                  className="w-full"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    "Upload"
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>Your Documents</CardTitle>
          <CardDescription>
            {documents.length} document{documents.length !== 1 ? "s" : ""} in your knowledge base
          </CardDescription>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              No documents yet. Connect Drive or upload a file to get started.
            </p>
          ) : (
            <ScrollArea className="h-64">
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-3 rounded-lg border gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{doc.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(doc.created_at || "").toLocaleDateString()}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          <Badge variant="secondary" className="text-xs">
                            Upload done
                          </Badge>
                          {doc.has_embeddings ? (
                            <Badge variant="default" className="text-xs gap-0.5">
                              <Sparkles className="h-3 w-3" />
                              Embeddings created
                            </Badge>
                          ) : (
                            <>
                              <Badge variant="outline" className="text-xs text-muted-foreground">
                                No embeddings yet
                              </Badge>
                              <div className="flex flex-col gap-0.5">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-6 text-xs gap-1"
                                onClick={() => handleCreateEmbeddings(doc.id)}
                                disabled={embeddingDocId !== null}
                                title="Create embeddings for search and RAG"
                              >
                                {embeddingDocId === doc.id ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Creating…
                                  </>
                                ) : (
                                  <>
                                    <Sparkles className="h-3 w-3" />
                                    Create embeddings
                                  </>
                                )}
                              </Button>
                              {embeddingDocId === doc.id && embeddingStatus && (
                                <span className="text-xs text-muted-foreground">
                                  {embeddingStatus}
                                </span>
                              )}
                            </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={doc.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline text-sm"
                      >
                        View
                      </a>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => confirmDeleteDoc(doc.id)}
                        disabled={deletingId === doc.id}
                        title="Delete from knowledge base"
                      >
                        {deletingId === doc.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Ingest Drive modal */}
      {ingestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => !loadingModalFiles && !ingesting && setIngestModalOpen(false)}>
          <Card className="w-full max-w-lg max-h-[85vh] flex flex-col shadow-lg" onClick={(e) => e.stopPropagation()}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle>Select files to ingest</CardTitle>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => !loadingModalFiles && !ingesting && setIngestModalOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 flex-1 min-h-0">
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={selectAllFiles}>Select all</Button>
                <Button variant="outline" size="sm" onClick={deselectAllFiles}>Deselect all</Button>
              </div>
              {loadingModalFiles && modalFiles.length === 0 ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <ScrollArea className="flex-1 border rounded-md min-h-[200px]">
                  <div className="p-2 space-y-1">
                    {modalFiles.map((file) => (
                      <label
                        key={file.id}
                        className="flex items-center gap-3 p-2 rounded hover:bg-muted cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedFileIds.has(file.id)}
                          onChange={() => toggleFileSelection(file.id)}
                          className="rounded"
                        />
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="flex-1 truncate text-sm">{file.name}</span>
                        {file.modifiedTime && (
                          <span className="text-xs text-muted-foreground shrink-0">
                            {new Date(file.modifiedTime).toLocaleDateString()}
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                </ScrollArea>
              )}
              {modalNextToken && (
                <Button variant="outline" size="sm" onClick={loadMoreModalFiles} disabled={loadingModalFiles}>
                  {loadingModalFiles ? <Loader2 className="h-4 w-4 animate-spin" /> : "Load more"}
                </Button>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setIngestModalOpen(false)} disabled={ingesting}>
                  Cancel
                </Button>
                <Button
                  onClick={handleIngestSelected}
                  disabled={selectedFileIds.size === 0 || ingesting}
                >
                  {ingesting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Ingesting…
                    </>
                  ) : (
                    `Ingest selected (${selectedFileIds.size})`
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
      </div>
    </div>
  )
}
