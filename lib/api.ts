const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

export interface Document {
  id: string;
  user_id: number;
  title: string;
  file_url: string;
  created_at?: string;
  has_embeddings?: boolean;
}

export interface DocumentListResponse {
  documents: Document[];
  total: number;
}

export interface AgentTaskRequest {
  task: string;
  max_steps?: number;
  stream?: boolean;
  user_id?: number;
  file_ids?: string[];
}

export interface AgentTaskResponse {
  job_id: string;
  message: string;
}

export interface JobStatusResponse {
  job_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  task?: string;
  result?: string;
  citations: Array<{
    source: string;
    snippet?: string;
    relevance?: string;
  }>;
  steps: Array<{
    step_id: number;
    description: string;
    tool_used?: string;
    tool_output?: string;
    response?: string;
    status: string;
    error?: string;
  }>;
  current_step?: number;
  current_step_description?: string;
  max_steps?: number;
  error?: string;
  created_at?: string;
  updated_at?: string;
  finished_at?: string;
}

export interface MessageWithFilesRequest {
  user_id: number;
  message: string;
  file_ids: string[];
}

export interface MessageWithFilesResponse {
  response: string;
  citations: Array<{
    source: string;
    snippet?: string;
    relevance?: string;
  }>;
}

export interface Conversation {
  id: string;
  user_id: number;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  user_id: number;
  role: 'user' | 'assistant';
  content: string;
  file_ids?: string[];
  job_id?: string;
  created_at: string;
}

export interface ConversationResponse {
  conversations: Conversation[];
  total: number;
}

export interface MessagesResponse {
  messages: Message[];
  total: number;
}

// Documents API
export async function fetchDocuments(
  userId: number,
  limit: number = 100,
  offset: number = 0
): Promise<DocumentListResponse> {
  const response = await fetch(
    `${API_BASE_URL}/documents?user_id=${userId}&limit=${limit}&offset=${offset}`
  );
  if (!response.ok) {
    throw new Error('Failed to fetch documents');
  }
  return response.json();
}

export async function deleteDocument(documentId: string, userId: number): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/documents/${documentId}?user_id=${userId}`,
    { method: 'DELETE' }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Failed to delete document' }));
    throw new Error(err.detail || 'Failed to delete document');
  }
}

export interface CreateEmbeddingsResponse {
  message: string;
  documents_processed: number;
  chunks_created: number;
}

export interface CreateEmbeddingsJobResponse {
  job_id: string;
  message: string;
}

/** Start embedding job in background; use WebSocket for progress. */
export async function startEmbeddingsJob(
  documentIds: string[],
  userId: number
): Promise<CreateEmbeddingsJobResponse> {
  const response = await fetch(`${API_BASE_URL}/embeddings/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document_ids: documentIds, user_id: userId }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Failed to start embeddings' }));
    throw new Error(err.detail || 'Failed to start embeddings');
  }
  return response.json();
}

/** WebSocket URL for embedding job status (progress events). */
export function getEmbeddingsStatusWsUrl(jobId: string): string {
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
  const wsBase = base.replace(/^https/, 'wss').replace(/^http/, 'ws');
  return `${wsBase}/embeddings/status/${jobId}`;
}

// Agent API
export async function submitAgentTask(
  request: AgentTaskRequest
): Promise<AgentTaskResponse> {
  const response = await fetch(`${API_BASE_URL}/agent/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error('Failed to submit agent task');
  }
  return response.json();
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/agent/jobs/${jobId}`);
  if (!response.ok) {
    throw new Error('Failed to fetch job status');
  }
  return response.json();
}

/** WebSocket URL for agent job status (live updates). */
export function getAgentJobStatusWsUrl(jobId: string): string {
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
  const wsBase = base.replace(/^https/, 'wss').replace(/^http/, 'ws');
  return `${wsBase}/agent/jobs/status/${jobId}`;
}

/** WebSocket URL for ingestion job status. Emits "upload" when ingestion completes so UI can refresh document list. */
export function getIngestionStatusWsUrl(jobId: string): string {
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
  const wsBase = base.replace(/^https/, 'wss').replace(/^http/, 'ws');
  return `${wsBase}/ingestion/status/${jobId}`;
}

// Chat API
export async function sendMessageWithFiles(
  request: MessageWithFilesRequest
): Promise<MessageWithFilesResponse> {
  const response = await fetch(`${API_BASE_URL}/chat/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error('Failed to send message');
  }
  return response.json();
}

// Conversations API
export async function createConversation(
  userId: number,
  title?: string
): Promise<Conversation> {
  const response = await fetch(`${API_BASE_URL}/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      user_id: userId,
      title: title || null,
    }),
  });
  if (!response.ok) {
    throw new Error('Failed to create conversation');
  }
  return response.json();
}

export async function listConversations(
  userId: number,
  limit: number = 50,
  offset: number = 0
): Promise<ConversationResponse> {
  const response = await fetch(
    `${API_BASE_URL}/conversations?user_id=${userId}&limit=${limit}&offset=${offset}`
  );
  if (!response.ok) {
    throw new Error('Failed to fetch conversations');
  }
  return response.json();
}

export async function getConversation(conversationId: string): Promise<Conversation> {
  const response = await fetch(`${API_BASE_URL}/conversations/${conversationId}`);
  if (!response.ok) {
    throw new Error('Failed to fetch conversation');
  }
  return response.json();
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/conversations/${conversationId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error('Failed to delete conversation');
  }
}

// Messages API
export async function createMessage(
  conversationId: string,
  userId: number,
  role: 'user' | 'assistant',
  content: string,
  fileIds?: string[],
  jobId?: string
): Promise<Message> {
  const response = await fetch(`${API_BASE_URL}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      user_id: userId,
      role,
      content,
      file_ids: fileIds || [],
      job_id: jobId || null,
    }),
  });
  if (!response.ok) {
    throw new Error('Failed to create message');
  }
  return response.json();
}

export async function updateMessage(
  conversationId: string,
  messageId: string,
  content: string
): Promise<Message> {
  const response = await fetch(
    `${API_BASE_URL}/conversations/${conversationId}/messages/${messageId}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content }),
    }
  );
  if (!response.ok) {
    throw new Error('Failed to update message');
  }
  return response.json();
}

export async function listMessages(
  conversationId: string,
  limit: number = 100,
  offset: number = 0
): Promise<MessagesResponse> {
  const response = await fetch(
    `${API_BASE_URL}/conversations/${conversationId}/messages?limit=${limit}&offset=${offset}`
  );
  if (!response.ok) {
    throw new Error('Failed to fetch messages');
  }
  return response.json();
}
