import { GenerateContentResponse, Part } from '@google/genai';

export enum Model {
  GEMINI_2_5_PRO = 'gemini-2.5-pro',
  GEMINI_2_5_FLASH = 'gemini-2.5-flash',
  GEMINI_2_5_FLASH_LITE = 'gemini-2.5-flash-lite',
  GEMINI_2_5_FLASH_IMAGE_PREVIEW = 'gemini-2.5-flash-image-preview',
  GEMINI_2_0_FLASH_IMAGE_PREVIEW = 'gemini-2.0-flash-image-preview',
  GEMINI_2_0_FLASH = 'gemini-2.0-flash',
  GEMINI_2_0_FLASH_LITE = 'gemini-2.0-flash-lite',
  IMAGEN_4_0_GENERATE_001 = 'imagen-4.0-generate-001',
  IMAGEN_4_0_ULTRA_GENERATE_001 = 'imagen-4.0-ultra-generate-001',
  IMAGEN_4_0_FAST_GENERATE_001 = 'imagen-4.0-fast-generate-001',
  IMAGEN_3_0_GENERATE_002 = 'imagen-3.0-generate-002',
  VEO_3_0_GENERATE_PREVIEW = 'veo-3.0-generate-preview',
  VEO_3_0_FAST_GENERATE_PREVIEW = 'veo-3.0-fast-generate-preview',
  VEO_2_0_GENERATE_001 = 'veo-2.0-generate-001',
  GEMMA_3N_E2B = 'gemma-3n-e2b-it',
  GEMMA_3N_E4B = 'gemma-3n-e4b-it',
  GEMMA_3_1B = 'gemma-3-1b-it',
  GEMMA_3_4B = 'gemma-3-4b-it',
  GEMMA_3_12B = 'gemma-3-12b-it',
  GEMMA_3_27B = 'gemma-3-27b-it',
}

export enum Role {
  USER = 'user',
  MODEL = 'model',
  TOOL = 'tool',
}

export interface Attachment {
  name: string;
  mimeType: string;
  dataUrl: string; // For local preview and immediate API use. For Firestore, this will be the downloadURL.
  storagePath?: string; // Path in Firebase Storage
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string; // For simple text display, derived from the text part(s)
  parts: Part[]; // The authoritative source of message content for API calls. Can be excluded from Firestore.
  attachments?: Attachment[];
  reasoning?: string;
  isThinking?: boolean;
  isParsingReasoning?: boolean;
  projectFilesUpdate?: boolean;
  project?: Project;
  groundingChunks?: any[];
  citations?: { sourceName: string; content: string }[];
  codeToExecute?: string;
  toolOutput?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  project?: Project;
  lastModified: number;
}

export enum MediaResolution {
    DEFAULT = 'default',
    LOW = 'low',
    MEDIUM = 'medium',
    HIGH = 'high',
}

export enum LiveConversationModel {
  GEMINI_LIVE_2_5_FLASH_PREVIEW = 'gemini-live-2.5-flash-preview',
  GEMINI_2_5_FLASH_NATIVE_AUDIO = 'gemini-2.5-flash-preview-native-audio-dialog',
  GEMINI_2_5_FLASH_EXP_NATIVE_AUDIO_THINKING = 'gemini-2.5-flash-exp-native-audio-thinking-dialog',
  GEMINI_2_0_FLASH_LIVE_001 = 'gemini-2.0-flash-live-001',
}

// Reworked types for NotebookLM-style "Sources" feature
export enum SourceType {
    PDF = 'pdf',
    AUDIO = 'audio',
    URL = 'url',
    YOUTUBE = 'youtube',
    TEXT = 'text',
}

export enum SourceProcessingState {
    PENDING = 'pending',
    EXTRACTING = 'extracting',
    CHUNKING = 'chunking',
    EMBEDDING = 'embedding',
    READY = 'ready',
    ERROR = 'error',
}


export interface SourceFile {
  id: string;
  name: string;
  type: SourceType;
  content: string; // Could be URL, text content, or dataUrl for files
  mimeType?: string;
  processingState?: SourceProcessingState;
  errorMessage?: string;
}

export interface Chunk {
    id: string;
    sourceFileId: string;
    sourceSetId: string;
    content: string;
    sourceFileName: string;
}

export interface SourceSet {
  id: string;
  displayName: string;
  sources: SourceFile[];
}


// Types for Code Interpreter
export type FileSystemNode = {
  name: string;
  content?: string;
  children?: { [key: string]: FileSystemNode };
};

export interface Project {
  id: string;
  name: string;
  description: string;
  files: { [key: string]: FileSystemNode };
}

export interface StreamingTarget {
    filePath: string;
    code: string;
}

export const initialFiles: { [key:string]: FileSystemNode } = {};

// Types for Authentication
export interface User {
    id: string; // This will be the Firebase uid
    username: string;
    email: string;
    provider?: 'google' | 'email';
}

// User-specific settings to be stored in Firestore
export interface UserSettings {
    theme: 'light' | 'dark' | 'system';
    userApiKey: string | null;
    liveConversationModel: LiveConversationModel;
}

export interface AppState {
    isStoreInitialized: boolean;
    // ... other properties
}