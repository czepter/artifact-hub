import type { Approval } from '#shared/approval'
export interface Anchor {
  selector: string
  tag: string
  text: string
  rel: { x: number, y: number }
  click: { x: number, y: number }
}

export interface Attachment { id: string, name: string, mime: string, size: number }

export interface Comment {
  id: string
  artifact_id: string
  version: number
  /** Screen-size preset the comment was written at; null on comments from before sizes were stored. */
  size?: 'desktop' | 'laptop' | 'tablet' | 'mobile' | null
  board: string | null
  anchor: Anchor | null
  author_email: string
  author_kind: 'person' | 'model'
  body: string
  parent_id: string | null
  resolved: number
  attachments: Attachment[]
  created_at: string
  /** Replies by Claude: the live version when it answered ("Changed in vN" card). */
  at_version?: number | null
}

export interface ViewData {
  artifact: { id: string, title: string, version: number, live: number, updatedAt: string, workspaceId: string, kind?: 'artifact' | 'shared', archived?: boolean }
  versions: { version: number, label: string | null, created_at: string, restored_from?: number | null }[]
  role: 'owner' | 'comment' | 'view'
  email: string | null
  canvas: { boards?: Record<string, unknown>, order?: string[], notes?: Record<string, unknown>, title?: string } | null
  files: { path: string, rev: number }[]
  /** Links between boards read from the boards' click-dummy attributes. */
  flow?: { from: string, to: string, kind: 'go' | 'open' | 'link', trigger: 'click' | 'hover' | 'press' | 'focus' | 'change' | 'input' | 'blur' | 'after' | 'link' }[]
  /** Changes when the workspace's shared files change: boards reload. */
  sharedRev: number
  frameBase: string
  /** Append a URL-encoded board path for its picture. */
  thumbBase: string
  comments: Comment[]
  /** The answer given for the version on screen (waiting until someone answers), and who shared the link. */
  approval?: Approval
  sharedBy?: string | null
}

/** What the in-frame editor reports about the selected element. */
export interface EditSel {
  board: string
  id: string
  tag: string
  declared: Record<string, string>
  c: Record<string, string>
  free: boolean
  position: string
  parentFlex: boolean
  parentRow: boolean
  attrs: { src: string | null, href: string | null, alt: string | null, placeholder: string | null, title: string | null, id: string | null, cls: string | null, ariaLabel: string | null }
  /** Click-dummy attributes (data-hub-*), null when not set. */
  proto?: Record<'click' | 'hover' | 'press' | 'focus' | 'blur' | 'change' | 'input' | 'after' | 'component' | 'state' | 'show' | 'hide' | 'modal' | 'dismiss', string | null>
  contrast: { ratio: number, level: string, large: boolean } | null
  textEditable: boolean
  bound: boolean
  parentId: string | null
  canUp: boolean
  canDown: boolean
  /** How many elements are rendered from this one template node (a loop); 1 otherwise. */
  repeats: number
  /** Extra elements shift-selected together with this one. */
  multi: number
  canGroup: boolean
  groupable: boolean
}

/** A right-click inside a board's page. `x`/`y` are screen coordinates; `edit` means the visual editor's element menu. */
/** A marker the reviewer has set and not sent yet, with the text written for it. */
export interface DraftItem {
  id: string
  board: string
  anchor: Anchor
  body: string
  files: Attachment[]
  /** The size and version the comment will be saved with. */
  size: 'desktop' | 'laptop' | 'tablet' | 'mobile'
  version: number
  status: 'editing' | 'saved' | 'sending' | 'failed'
  error: string
}

export interface PageMenu { board: string, x: number, y: number, edit: boolean, anchor: Anchor | null, text: string }
