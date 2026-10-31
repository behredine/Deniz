export type DocFormat = 'pdf' | 'epub' | 'docx' | 'pptx' | 'txt'

export type DocStatus = 'indexed' | 'processing' | 'failed'

export interface Document {
  id: string
  title: string
  author?: string
  format: DocFormat
  file_path: string
  file_size: number
  pages: number
  word_count: number
  status: DocStatus
  processing_error?: string
  created_at: string
  updated_at: string
  last_opened_at?: string
  last_page: number
  completion: number
  chapters_done: number
  metadata_json?: string
}

export interface DocumentSection {
  id: string
  document_id: string
  parent_id?: string
  title: string
  level: number
  start_page?: number
  end_page?: number
  start_offset: number
  end_offset: number
  depth: number
  order_index: number
  word_count: number
}

export interface DocumentPage {
  id: string
  document_id: string
  page_number: number
  text: string
  word_count: number
  section_id?: string
}

export interface DocumentChunk {
  id: string
  document_id: string
  section_id?: string
  page_number?: number
  chunk_index: number
  text: string
}

export interface Concept {
  id: string
  document_id: string
  section_id?: string
  parent_id?: string
  name: string
  definition?: string
  level: number
  importance: number
  page_number?: number
  order_index: number
  depth: number
  cache_state: 'generated' | 'lazy' | 'pending'
}

export interface ConceptRelation {
  id: string
  source_id: string
  target_id: string
  relation: string
  strength: number
}

export interface Question {
  id: string
  document_id?: string
  section_id?: string
  page_number?: number
  user_text: string
  created_at: string
  has_answer: number
}

export interface Message {
  id: string
  conversation_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  context_json?: string
  tokens_in?: number
  tokens_out?: number
  model?: string
  provider?: string
  created_at: string
}

export interface Conversation {
  id: string
  document_id?: string
  title: string
  created_at: string
  updated_at: string
}

export interface QuizQuestion {
  id: string
  quiz_id: string
  concept_id?: string
  question: string
  options: string[]
  correct_idx: number
  explanation?: string
  order_index: number
}

export interface Quiz {
  id: string
  document_id: string
  section_id?: string
  title: string
  kind: 'comprehension' | 'chapter' | 'quick' | 'custom'
  difficulty: string
  created_at: string
  questions: QuizQuestion[]
  funny_remark?: string
}

export interface QuizAttempt {
  id: string
  quiz_id: string
  score: number
  total: number
  correct: number
  answers_json?: string
  completed_at: string
}

export interface ConceptState {
  concept_id: string
  confidence: number
  times_asked: number
  quiz_correct: number
  quiz_total: number
  explanations: number
  times_missed: number
  last_reviewed_at?: string
  next_review_at?: string
}

export interface AudioTrack {
  id: string
  title: string
  artist?: string
  source: 'local' | 'url'
  path_or_url: string
  duration_s: number
  format?: string
  added_at: string
}

export interface Playlist {
  id: string
  name: string
  created_at: string
  tracks: AudioTrack[]
}

export type AIProviderKind = 'openai' | 'anthropic' | 'google' | 'openrouter' | 'groq' | 'custom' | 'local'

export interface AIProvider {
  id: string
  name: string
  kind: AIProviderKind
  api_key: string
  base_url?: string
  /**
   * Explicit model id sent to the provider. Required in practice for local
   * OpenAI-compatible servers (Ollama, llama.cpp): without it the router has
   * no registry entry for `custom` providers and falls back to a cloud model
   * name the local server has never heard of.
   */
  model?: string
  enabled: boolean
}

export interface ModelCapability {
  id: string
  model: string
  provider: AIProviderKind
  context_window: number
  max_output: number
  cost_per_mtok_in: number
  cost_per_mtok_out: number
  quality: number
  speed: number
  capabilities: ('chat' | 'reasoning' | 'structured')[]
}

export interface AIUsageRecord {
  id: string
  provider: string
  model: string
  operation: string
  tokens_in: number
  tokens_out: number
  cached: boolean
  latency_ms: number
  cost_usd: number
  created_at: string
}

export interface StudySession {
  id: string
  document_id?: string
  started_at: string
  ended_at?: string
  duration_s: number
  pages_visited: number
  questions_asked: number
  quizzes_done: number
  comprehension_checks: number
  quiz_avg?: number
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system'
  ui_density: 'comfortable' | 'compact'
  reduced_motion: boolean
  reader_font_size: number
  reader_font_family: string
  reader_width: number
  reader_theme: string
  comprehension_check: 'off' | '3min' | '5min' | '10min' | 'custom'
  comprehension_custom_minutes: number
  quiz_frequency: 'never' | 'chapter' | 'section'
  quiz_difficulty: 'easy' | 'auto' | 'hard'
  ai_provider: string
  ai_model: string
  ai_default_strategy: string
  audio_volume: number
  audio_autoplay: boolean
  audio_shuffle: boolean
  audio_repeat: 'off' | 'all' | 'one'
  keymap: Record<string, string>
  telemetry_enabled: boolean
  engineer_mode?: boolean
  engineer_default_stack?: string
  engineer_level?: 'beginner' | 'intermediate' | 'advanced'
}

export type AIOperation =
  | 'chat'
  | 'explain'
  | 'summarize'
  | 'quiz_gen'
  | 'quiz_eval'
  | 'concept_extract'
  | 'concept_expand'
  | 'knowledge_map'
  | 'comprehension'
  | 'notebook'
  | 'note_gen'
  | 'notebook_compile'
  | 'slide_edit'
  | 'classify'
  | 'engineer_project'

export interface AIContext {
  document_id?: string
  page_number?: number
  selected_text?: string
  section_title?: string
  chunks?: string[]
}

export interface LearningEvidence {
  id: string
  document_id?: string
  concept_id?: string
  kind: string
  value?: number
  detail?: string
  created_at: string
}

export interface Note {
  id: string
  document_id: string
  title: string
  content: string
  user_instruction?: string
  selected_text?: string
  page_number?: number
  chapter_title?: string
  tags?: string[]
  order_index: number
  created_at: string
  updated_at: string
}

export interface CompiledSection {
  title: string
  content: string
  source_notes?: string[]
  source_pages?: number[]
  takeaway?: string
  diagram?: string
  layout?: '2-column' | 'single' | 'split-card' | 'hero-math'
  objectives?: string[]
  self_assessment?: string[]
}

export interface CompiledChapter {
  title: string
  summary?: string
  sections: CompiledSection[]
}

export interface CompiledNotebook {
  title: string
  subtitle?: string
  document_id: string
  document_title: string
  author?: string
  generated_at: string
  total_notes_compiled: number
  chapters: CompiledChapter[]
  key_themes?: string[]
}

export interface ProjectMilestone {
  id: string
  title: string
  concept_connection: string
  overview: string
  step_by_step: string[]
  starter_code?: string
  starter_code_filename?: string
  starter_code_lang?: string
  verification_steps: string[]
  test_command?: string
  completed: boolean
}

export interface EngineerProject {
  id: string
  document_id: string
  title: string
  tagline: string
  tech_stack: string[]
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  user_level: string
  weak_concepts_targeted: string[]
  questions_addressed: string[]
  overview: string
  why_this_project: string
  architecture_diagram?: string
  milestones: ProjectMilestone[]
  status: 'in_progress' | 'completed'
  created_at: string
  updated_at: string
}

export interface EngineerProjectScoping {
  tech_stack: string
  custom_stack?: string
  experience_level: 'beginner' | 'intermediate' | 'advanced'
  scope: 'weekend' | 'portfolio' | 'production'
  domain_interest: string
  custom_idea?: string
}
