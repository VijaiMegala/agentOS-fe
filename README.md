# AgentOS Frontend

A modern, polished UI for the AgentOS autonomous AI agent built with Next.js, TypeScript, and shadcn/ui.

## Features

- **Clean Chat Interface**: Beautiful, responsive chat UI for interacting with the AI agent
- **Document Mentions**: Type `@` to mention documents from your knowledge base
- **Real-time Status Updates**: See agent progress, steps, and citations in real-time
- **File Attachments**: Automatically attach file information when mentioning documents
- **Modern UI**: Built with shadcn/ui components for a polished experience

## Getting Started

### Prerequisites

- Node.js 18+ 
- Backend service running on `http://localhost:8000` (or configure `NEXT_PUBLIC_API_URL`)

### Installation

```bash
# Install dependencies
npm install

# Copy environment variables
cp .env.example .env.local

# Edit .env.local and set your API URL if different
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

### Document Mentions

1. Type `@` in the message input
2. A dropdown will appear showing available documents
3. Type to filter documents by name
4. Use arrow keys to navigate, Enter to select
5. Selected documents will appear as badges above the input
6. The document IDs are automatically attached to the message payload

### Sending Tasks

1. Type your natural language task in the input
2. Optionally mention documents using `@`
3. Click Send or press Enter
4. The agent will process your task and show progress updates
5. View steps, citations, and final results in the chat

## Project Structure

```
agent-fe/
├── app/
│   ├── page.tsx              # Main page with ChatInterface
│   ├── layout.tsx            # Root layout
│   └── globals.css           # Global styles
├── components/
│   ├── ui/                   # shadcn/ui components
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   ├── card.tsx
│   │   ├── badge.tsx
│   │   ├── scroll-area.tsx
│   │   └── popover.tsx
│   └── chat/
│       ├── chat-interface.tsx    # Main chat container
│       ├── message-input.tsx     # Input with @ mentions
│       └── message-list.tsx      # Message display
├── lib/
│   ├── api.ts                # API client functions
│   └── utils.ts              # Utility functions
└── components.json           # shadcn configuration
```

## API Integration

The frontend communicates with the backend API:

- `GET /api/v1/documents` - Fetch documents for mentions
- `POST /api/v1/agent/run` - Submit agent tasks
- `GET /api/v1/agent/jobs/{job_id}` - Poll job status

See `lib/api.ts` for the complete API client implementation.

## Customization

### User ID

Currently, the app uses a hardcoded `userId = 1`. To implement proper authentication:

1. Add authentication logic
2. Store user ID in context or state
3. Pass it to `ChatInterface`

### Styling

The app uses Tailwind CSS with shadcn/ui. Customize colors and styles in:
- `app/globals.css` - CSS variables for theming
- `components.json` - shadcn configuration

## Build

```bash
npm run build
npm start
```

## License

MIT
