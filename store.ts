import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import {
  Model,
  Role,
  ChatMessage,
  ChatSession,
  Attachment,
  Project,
  initialFiles,
  LiveConversationModel,
  MediaResolution,
  User,
  SourceSet,
  SourceFile,
  SourceType,
  SourceProcessingState,
  StreamingTarget,
  FileSystemNode,
  Chunk,
  UserSettings,
} from './types';
import { generateContent, generateResponseStream, generateImage, generateVideo, extractTextFromFile, extractTextFromUrl } from './services/geminiService';
import * as authService from './services/authService';
import { chunkText } from './lib/textUtils';
import * as embeddingService from './services/embeddingService';
import * as vectorStoreService from './services/vectorStoreService';
import { Part, Type } from '@google/genai';
import { calculateHash } from './lib/cryptoUtils';
import { db, storage } from './services/firebase';
import { collection, doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, query, orderBy } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';


// Helpers
const getActiveChat = (state: AppState) => state.chatHistory.find(c => c.id === state.activeChatId);

const updateActiveChat = (state: AppState, updater: (chat: ChatSession) => void): ChatSession[] => {
    return state.chatHistory.map(chat => {
        if (chat.id === state.activeChatId) {
            const newChat = { ...chat };
            updater(newChat);
            return newChat;
        }
        return chat;
    });
};

const findAndUpdateFile = (nodes: { [key: string]: FileSystemNode }, path: string, content: string): boolean => {
    const parts = path.split('/');
    let currentLevel = nodes;

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const isLastPart = i === parts.length - 1;

        if (!currentLevel[part]) {
            if (isLastPart) {
                currentLevel[part] = { name: part, content };
            } else {
                currentLevel[part] = { name: part, children: {} };
            }
        }
        
        if (isLastPart) {
            if(currentLevel[part].children) return false; 
            currentLevel[part].content = content;
        } else {
            if (!currentLevel[part].children) {
                 return false;
            }
            currentLevel = currentLevel[part].children!;
        }
    }
    return true;
};

const createNewProject = (): Project => ({
    id: `proj_${Date.now()}`,
    name: 'New AI Project',
    description: 'A new coding project.',
    files: JSON.parse(JSON.stringify(initialFiles)),
});


const getPricing = (model: Model | string) => {
    // Note: These prices are illustrative. Replace with up-to-date pricing.
    const prices: Record<string, { input: number; output: number; image?: number; video?: number }> = {
        [Model.GEMINI_2_5_PRO]: { input: 0.000125 / 1000, output: 0.000375 / 1000 },
        [Model.GEMINI_2_5_FLASH]: { input: 0.0000625 / 1000, output: 0.0001875 / 1000 },
        [Model.GEMINI_2_5_FLASH_LITE]: { input: 0.00003125 / 1000, output: 0.00009375 / 1000 },
        [Model.GEMINI_2_0_FLASH]: { input: 0.0000625 / 1000, output: 0.0001875 / 1000 },
        [Model.GEMINI_2_0_FLASH_LITE]: { input: 0.00003125 / 1000, output: 0.00009375 / 1000 },
        [Model.IMAGEN_4_0_GENERATE_001]: { input: 0, output: 0, image: 0.02 },
        [Model.IMAGEN_4_0_ULTRA_GENERATE_001]: { input: 0, output: 0, image: 0.04 },
        [Model.IMAGEN_4_0_FAST_GENERATE_001]: { input: 0, output: 0, image: 0.01 },
        [Model.IMAGEN_3_0_GENERATE_002]: { input: 0, output: 0, image: 0.005 },
        [Model.VEO_2_0_GENERATE_001]: { input: 0, output: 0, video: 0.02 },
        [Model.VEO_3_0_GENERATE_PREVIEW]: { input: 0, output: 0, video: 0.02 }, // $0.002/sec * 10s
        [Model.VEO_3_0_FAST_GENERATE_PREVIEW]: { input: 0, output: 0, video: 0.01 }, // $0.001/sec * 10s
        [Model.GEMMA_3N_E2B]: { input: 0, output: 0 },
        [Model.GEMMA_3N_E4B]: { input: 0, output: 0 },
        [Model.GEMMA_3_1B]: { input: 0, output: 0 },
        [Model.GEMMA_3_4B]: { input: 0, output: 0 },
        [Model.GEMMA_3_12B]: { input: 0, output: 0 },
        [Model.GEMMA_3_27B]: { input: 0, output: 0 },
    };
    return prices[model as string] || { input: 0, output: 0, image: 0, video: 0 };
};


// New local PDF text extractor
declare const pdfjsLib: any; // Global variable from script tag in index.html

const extractPdfTextLocally = async (dataUrl: string): Promise<string> => {
    if (typeof pdfjsLib === 'undefined') {
        throw new Error('PDF.js library is not loaded. Please check the script tag in your HTML.');
    }
    // The workerSrc property must be specified.
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

    // Decode base64
    const pdfData = atob(dataUrl.split(',')[1]);
    
    // Load the PDF
    const loadingTask = pdfjsLib.getDocument({ data: pdfData });
    const pdf = await loadingTask.promise;
    
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        // `textContent.items` is an array of text items. Join them.
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += pageText + '\n\n'; // Add space between pages
    }
    return fullText;
};


interface UsageStats {
    totalCost: number;
    breakdown: {
        [modelId: string]: {
            inputTokens: number;
            outputTokens: number;
            images: number;
            videos: number;
            cost: number;
        }
    }
}
interface AppState {
    // Core state
    isStoreInitialized: boolean;
    chatHistory: ChatSession[];
    activeChatId: string | null;
    currentUser: User | null;
    userApiKey: string | null;

    // UI State
    theme: 'light' | 'dark' | 'system';
    isNavSidebarOpen: boolean;
    isRightSidebarOpen: boolean;
    isFilesSidebarOpen: boolean;
    isSchemaModalOpen: boolean;
    isSettingsPanelVisible: boolean;
    settingsInitialTab: string;
    isLoginModalOpen: boolean;
    isClearHistoryModalOpen: boolean;
    isResetUsageModalOpen: boolean;
    chatToDelete: string | null;
    isPreviewModalOpen: boolean;
    previewFile: Attachment | null;
    isSearchVisible: boolean;
    searchQuery: string;
    
    // Live Conversation State
    isLiveConversationOpen: boolean;
    liveConversationModel: LiveConversationModel;

    // Generation State
    isLoading: boolean;
    abortController: AbortController | null;

    // Model & Generation Config
    selectedModel: Model | string;
    systemInstruction: string;
    tokenCount: number;
    temperature: number;
    topP: number;
    topK: number;
    maxOutputTokens: number;
    stopSequence: string;
    mediaResolution: MediaResolution;
    
    // Tools State
    isCodeInterpreterActive: boolean;
    isDeepResearchToggled: boolean;
    isImageToolActive: boolean;
    isVideoToolActive: boolean;
    useGoogleSearch: boolean;
    useUrlContext: boolean;
    urlContext: string;
    useStructuredOutput: boolean;
    responseSchema: string;
    useCodeExecution: boolean;
    useFunctionCalling: boolean;
    
    // Thinking Config
    useThinking: boolean;
    useThinkingBudget: boolean;
    thinkingBudget: number;

    // Image Generation Config
    numberOfImages: number;
    aspectRatio: string;
    negativePrompt: string;
    seed?: number;
    personGeneration: string;

    // Code Interpreter State
    isCodePanelVisible: boolean;
    isWidePreview: boolean;
    activeInterpreterFile: string;
    streamingTarget: StreamingTarget | null;
    isGeneratingCode: boolean;
    codeGenerationSignal: 'start' | 'end' | null;

    // Sources (RAG) State
    sourceSets: SourceSet[];
    
    // Usage Tracking
    usageStats: UsageStats;
}

interface AppActions {
    // Auth Actions
    setUser: (user: User | null) => void;
    logout: () => void;
    setUserApiKey: (key: string | null) => void;

    // Session Initialization
    initializeUserSession: (userId: string) => Promise<void>;
    clearUserSession: () => void;

    // Chat Management
    newChat: () => void;
    selectChat: (chatId: string) => void;
    deleteChat: (chatId: string) => void;
    setChatToDelete: (chatId: string | null) => void;
    confirmDeleteChat: () => void;
    renameChat: (chatId: string, title: string) => void;
    confirmClearHistory: () => void;
    exportHistory: () => void;
    
    // Message Handling
    sendMessage: (prompt: string, attachments?: Attachment[]) => Promise<void>;
    stopGeneration: () => void;
    deleteAttachment: (messageIndex: number, attachmentIndex: number) => void;

    // UI Actions
    setTheme: (theme: AppState['theme']) => void;
    toggleNavSidebar: () => void;
    toggleRightPanel: (panel: 'files' | 'settings', isMobile: boolean) => void;
    closeAllSidebars: () => void;
    openSchemaModal: () => void;
    closeSchemaModal: () => void;
    openSettingsPanel: (tab: string) => void;
    closeSettingsPanel: () => void;
    setIsLoginModalOpen: (isOpen: boolean) => void;
    setIsClearHistoryModalOpen: (isOpen: boolean) => void;
    setIsResetUsageModalOpen: (isOpen: boolean) => void;
    openPreviewModal: (file: Attachment) => void;
    closePreviewModal: () => void;
    toggleSearchVisibility: () => void;
    setSearchQuery: (query: string) => void;
    
    // Live Conversation Actions
    setIsLiveConversationOpen: (isOpen: boolean) => void;
    setLiveConversationModel: (model: LiveConversationModel) => void;

    // Model & Config Setters
    setSelectedModel: (modelId: Model | string) => void;
    setSystemInstruction: (instruction: string) => void;
    setTokenCount: (count: number) => void;
    setTemperature: (temp: number) => void;
    setTopP: (val: number) => void;
    setTopK: (val: number) => void;
    setMaxOutputTokens: (val: number) => void;
    setStopSequence: (val: string) => void;
    setMediaResolution: (res: MediaResolution) => void;
    
    // Tools Setters
    toggleCodeInterpreter: () => void;
    toggleDeepResearch: () => void;
    toggleImageTool: () => void;
    toggleVideoTool: () => void;
    setUseGoogleSearch: (val: boolean) => void;
    setUseUrlContext: (val: boolean) => void;
    setUrlContext: (val: string) => void;
    setUseStructuredOutput: (val: boolean) => void;
    setResponseSchema: (val: string) => void;
    setUseCodeExecution: (val: boolean) => void;
    setUseFunctionCalling: (val: boolean) => void;

    // Thinking Setters
    setUseThinking: (val: boolean) => void;
    setUseThinkingBudget: (val: boolean) => void;
    setThinkingBudget: (val: number) => void;
    
    // Image Gen Setters
    setNumberOfImages: (val: number) => void;
    setAspectRatio: (val: string) => void;
    setNegativePrompt: (val: string) => void;
    setSeed: (val: number | undefined) => void;
    setPersonGeneration: (val: string) => void;
    
    // Code Interpreter Actions
    setIsCodePanelVisible: (visible: boolean) => void;
    setIsWidePreview: (isWide: boolean) => void;
    handleProjectChange: (project: Project) => void;
    handleOpenProjectVersion: (project: Project) => void;
    onStreamComplete: () => void;
    resetCodeGenerationSignal: () => void;

    // Sources (RAG) Actions
    createSourceSet: (config: Omit<SourceSet, 'id'>) => void;
    updateSourceSet: (sourceSet: SourceSet) => void;
    deleteSourceSet: (id: string) => void;
    processSourceSet: (sourceSetId: string) => Promise<void>;

    // Usage Tracking Actions
    _addUsage: (model: string, inputTokens: number, outputTokens: number, images?: number, videos?: number) => void;
    confirmResetUsage: () => void;
}

const initialState: AppState = {
    isStoreInitialized: false,
    chatHistory: [],
    activeChatId: null,
    currentUser: null,
    userApiKey: null,
    theme: 'system',
    isNavSidebarOpen: false,
    isRightSidebarOpen: false,
    isFilesSidebarOpen: false,
    isSchemaModalOpen: false,
    isSettingsPanelVisible: false,
    settingsInitialTab: 'general',
    isLoginModalOpen: false,
    isClearHistoryModalOpen: false,
    isResetUsageModalOpen: false,
    chatToDelete: null,
    isPreviewModalOpen: false,
    previewFile: null,
    isSearchVisible: false,
    searchQuery: '',
    isLiveConversationOpen: false,
    liveConversationModel: LiveConversationModel.GEMINI_LIVE_2_5_FLASH_PREVIEW,
    isLoading: false,
    abortController: null,
    selectedModel: Model.GEMINI_2_0_FLASH, // Guest default
    systemInstruction: '',
    tokenCount: 0,
    temperature: 0.7,
    topP: 0.95,
    topK: 40,
    maxOutputTokens: 2048,
    stopSequence: '',
    mediaResolution: MediaResolution.DEFAULT,
    isCodeInterpreterActive: false,
    isDeepResearchToggled: false,
    isImageToolActive: false,
    isVideoToolActive: false,
    useGoogleSearch: false,
    useUrlContext: false,
    urlContext: '',
    useStructuredOutput: false,
    responseSchema: '{}',
    useCodeExecution: false,
    useFunctionCalling: false,
    useThinking: true,
    useThinkingBudget: false,
    thinkingBudget: 1024,
    numberOfImages: 1,
    aspectRatio: '1:1',
    negativePrompt: '',
    seed: undefined,
    personGeneration: 'allow_all',
    isCodePanelVisible: false,
    isWidePreview: false,
    activeInterpreterFile: 'index.html',
    streamingTarget: null,
    isGeneratingCode: false,
    codeGenerationSignal: null,
    sourceSets: [],
    usageStats: { totalCost: 0, breakdown: {} },
};

export const useAppStore = create<AppState & AppActions>()(
    (set, get) => ({
      ...initialState,

      // --- AUTH & SESSION ---
      setUser: (user) => set({ currentUser: user }),
      logout: async () => {
        await authService.logout();
        get().clearUserSession();
      },
      setUserApiKey: (key) => {
        set({ userApiKey: key });
        const user = get().currentUser;
        if (user) {
            const settingsDocRef = doc(db, "users", user.id, "settings", "main");
            updateDoc(settingsDocRef, { userApiKey: key }).catch(e => console.error("Failed to save API key:", e));
        }
      },
      initializeUserSession: async (userId: string) => {
        set({ isStoreInitialized: false, isLoading: true });
        try {
            // Fetch settings
            const settingsDocRef = doc(db, "users", userId, "settings", "main");
            const settingsDoc = await getDoc(settingsDocRef);
            if (settingsDoc.exists()) {
                const settings = settingsDoc.data() as UserSettings;
                set({ 
                    theme: settings.theme || 'system',
                    userApiKey: settings.userApiKey || null,
                    liveConversationModel: settings.liveConversationModel || LiveConversationModel.GEMINI_LIVE_2_5_FLASH_PREVIEW
                });
            } else {
                 set({ selectedModel: Model.GEMINI_2_5_FLASH }); // Default for new logged in users
            }

            // Fetch chat history
            const chatsQuery = query(collection(db, "users", userId, "chats"), orderBy("lastModified", "desc"));
            const chatSnapshot = await getDocs(chatsQuery);
            const chatHistory = chatSnapshot.docs.map(d => d.data() as ChatSession);

            // Fetch source sets
            const sourcesSnapshot = await getDocs(collection(db, "users", userId, "sourceSets"));
            const sourceSets = sourcesSnapshot.docs.map(d => d.data() as SourceSet);

            set({
                chatHistory,
                sourceSets,
                activeChatId: chatHistory.length > 0 ? chatHistory[0].id : null,
            });

            if (chatHistory.length === 0) {
                get().newChat();
            }

        } catch (error) {
            console.error("Error initializing user session:", error);
            // Reset to a clean state on error
            set({ chatHistory: [], activeChatId: null, sourceSets: [] });
            get().newChat();
        } finally {
            set({ isStoreInitialized: true, isLoading: false });
        }
      },
      clearUserSession: () => {
        set({ ...initialState, isLoginModalOpen: true });
      },

      // --- CHAT MANAGEMENT ---
      newChat: async () => {
        const activeChat = getActiveChat(get());
        if (activeChat && activeChat.messages.length === 0) {
            return;
        }
        const newChat: ChatSession = { id: uuidv4(), title: 'New Chat', messages: [], project: createNewProject(), lastModified: Date.now() };
        set(state => ({
            chatHistory: [newChat, ...state.chatHistory],
            activeChatId: newChat.id,
            isCodePanelVisible: false,
            isSearchVisible: false, 
            isSettingsPanelVisible: false,
        }));
        const user = get().currentUser;
        if (user) {
            const chatDocRef = doc(db, "users", user.id, "chats", newChat.id);
            await setDoc(chatDocRef, newChat);
        }
      },
      selectChat: (chatId) => {
        const chat = get().chatHistory.find(c => c.id === chatId);
        if (chat) {
            set({ 
                activeChatId: chatId, 
                isCodePanelVisible: !!chat.project && chat.messages.some(m => m.projectFilesUpdate),
                isSearchVisible: false, 
                isSettingsPanelVisible: false,
            });
        }
      },
      deleteChat: async (chatId) => {
        const user = get().currentUser;
        if (user) {
            const chatDocRef = doc(db, "users", user.id, "chats", chatId);
            await deleteDoc(chatDocRef);
        }
        set(state => {
            const newHistory = state.chatHistory.filter(c => c.id !== chatId);
            let newActiveId = state.activeChatId;
            if (state.activeChatId === chatId) {
                newActiveId = newHistory.length > 0 ? newHistory[0].id : null;
            }
            if (newHistory.length === 0) {
                get().newChat();
                return { chatHistory: [], activeChatId: null };
            }
            return { chatHistory: newHistory, activeChatId: newActiveId };
        });
      },
      setChatToDelete: (chatId) => set({ chatToDelete: chatId }),
      confirmDeleteChat: () => {
        const chatId = get().chatToDelete;
        if (chatId) get().deleteChat(chatId);
        set({ chatToDelete: null });
      },
      renameChat: async (chatId, title) => {
        set(state => ({
            chatHistory: state.chatHistory.map(c => c.id === chatId ? { ...c, title, lastModified: Date.now() } : c),
        }));
        const user = get().currentUser;
        if (user) {
            const chatDocRef = doc(db, "users", user.id, "chats", chatId);
            await updateDoc(chatDocRef, { title, lastModified: Date.now() });
        }
      },
      confirmClearHistory: async () => {
        const user = get().currentUser;
        if (user) {
            const chatsRef = collection(db, "users", user.id, "chats");
            const snapshot = await getDocs(chatsRef);
            const deletePromises = snapshot.docs.map(d => deleteDoc(d.ref));
            await Promise.all(deletePromises);
        }
        set({ chatHistory: [], activeChatId: null, isCodePanelVisible: false });
        get().newChat();
      },
      exportHistory: () => {
        const dataStr = JSON.stringify(get().chatHistory, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'chat_history.json';
        a.click();
        URL.revokeObjectURL(url);
      },

      // --- MESSAGE HANDLING ---
      sendMessage: async (prompt, attachments = []) => {
        if (get().isLoading) return;
        const user = get().currentUser;
        if (!user) {
            set({ isLoginModalOpen: true });
            return;
        }

        let activeChat = getActiveChat(get());
        if (!activeChat) {
            await get().newChat();
            activeChat = getActiveChat(get());
        }
        if (!activeChat) return; 

        set({ isLoading: true, abortController: new AbortController() });
        const state = get();

        // --- Attachment Uploading ---
        const localAttachments = [...attachments]; // Keep a copy with base64 for the API call
        const uploadPromises = attachments.map(async (file) => {
            const blob = await (await fetch(file.dataUrl)).blob();
            const filePath = `users/${user.id}/attachments/${uuidv4()}-${file.name}`;
            const storageRef = ref(storage, filePath);
            await uploadBytes(storageRef, blob);
            const downloadURL = await getDownloadURL(storageRef);
            return { ...file, dataUrl: downloadURL, storagePath: filePath };
        });
        const uploadedAttachments = await Promise.all(uploadPromises);
        
        const userMessage: ChatMessage = {
            id: uuidv4(),
            role: Role.USER,
            content: prompt,
            parts: [{ text: prompt }, ...localAttachments.map(a => ({ inlineData: { mimeType: a.mimeType, data: a.dataUrl.split(',')[1] } }))],
            attachments: uploadedAttachments,
        };
        
        const isFirstMessage = activeChat.messages.length === 0;
        const newTitle = isFirstMessage ? prompt.substring(0, 50) + (prompt.length > 50 ? '...' : '') : activeChat.title;

        const chatHistoryForApi = activeChat.messages;

        // Update local state immediately for responsiveness
        const newChatHistory = updateActiveChat(get(), chat => {
            chat.messages.push(userMessage); 
            chat.title = newTitle; 
            chat.lastModified = Date.now();
        });
        set({ chatHistory: newChatHistory });
        
        const chatToSave = newChatHistory.find(c => c.id === state.activeChatId)!;
        const chatDocRef = doc(db, "users", user.id, "chats", chatToSave.id);
        const chatForFirestore = { ...chatToSave, messages: chatToSave.messages.map(m => ({...m, parts: []})) };
        await setDoc(chatDocRef, chatForFirestore, { merge: true });
        
        const isProModel = state.selectedModel === Model.GEMINI_2_5_PRO;
        const activeBaseModel = state.selectedModel.startsWith('sourceset-') ? Model.GEMINI_2_5_FLASH : state.selectedModel as Model;
        const isTextToImageModel = [Model.IMAGEN_4_0_GENERATE_001, Model.IMAGEN_4_0_ULTRA_GENERATE_001, Model.IMAGEN_4_0_FAST_GENERATE_001, Model.IMAGEN_3_0_GENERATE_002].includes(activeBaseModel);
        const isVideoModel = [Model.VEO_2_0_GENERATE_001, Model.VEO_3_0_GENERATE_PREVIEW, Model.VEO_3_0_FAST_GENERATE_PREVIEW].includes(activeBaseModel);

        try {
             if (state.isImageToolActive && isTextToImageModel) {
                const modelMessage: ChatMessage = { id: uuidv4(), role: Role.MODEL, content: 'Generating images...', parts: [], attachments: [], isThinking: true };
                set(s => ({ chatHistory: updateActiveChat(s, c => { c.messages.push(modelMessage); }) }));
                
                const response = await generateImage({
                    prompt: prompt,
                    model: activeBaseModel,
                    numberOfImages: state.numberOfImages,
                    aspectRatio: state.aspectRatio,
                    negativePrompt: state.negativePrompt,
                    seed: state.seed,
                    signal: get().abortController!.signal,
                });

                const generatedAttachments: Attachment[] = [];
                if (response.generatedImages) {
                    for (const img of response.generatedImages) {
                         if (img.image?.imageBytes) {
                            const dataUrl = `data:image/png;base64,${img.image.imageBytes}`;
                            const blob = await (await fetch(dataUrl)).blob();
                            const filePath = `users/${user.id}/attachments/${uuidv4()}.png`;
                            const storageRef = ref(storage, filePath);
                            await uploadBytes(storageRef, blob);
                            const downloadURL = await getDownloadURL(storageRef);
                            generatedAttachments.push({ name: `generated_image_${Date.now()}.png`, mimeType: 'image/png', dataUrl: downloadURL, storagePath: filePath });
                        }
                    }
                }

                set(s => ({ chatHistory: updateActiveChat(s, c => {
                    const lastMsg = c.messages[c.messages.length - 1];
                    lastMsg.content = `Generated ${generatedAttachments.length} image(s).`;
                    lastMsg.attachments = generatedAttachments;
                    lastMsg.isThinking = false;
                })}));
                get()._addUsage(activeBaseModel, 0, 0, generatedAttachments.length, 0);

            } else if (state.isVideoToolActive && isVideoModel) {
                const modelMessage: ChatMessage = { id: uuidv4(), role: Role.MODEL, content: 'Generating video... this may take a few minutes.', parts: [], isThinking: true };
                set(s => ({ chatHistory: updateActiveChat(s, c => { c.messages.push(modelMessage); }) }));

                const videoAttachment = await generateVideo({
                    prompt,
                    model: activeBaseModel,
                    imageAttachment: localAttachments.find(a => a.mimeType.startsWith('image/')),
                    signal: get().abortController?.signal,
                });
                
                const blob = await (await fetch(videoAttachment.dataUrl)).blob();
                const filePath = `users/${user.id}/attachments/${uuidv4()}-${videoAttachment.name}`;
                const storageRef = ref(storage, filePath);
                await uploadBytes(storageRef, blob);
                const downloadURL = await getDownloadURL(storageRef);
                const uploadedVideoAttachment = { ...videoAttachment, dataUrl: downloadURL, storagePath: filePath };


                set(s => ({ chatHistory: updateActiveChat(s, c => {
                    const lastMsg = c.messages[c.messages.length - 1];
                    lastMsg.content = 'Video generated successfully.';
                    lastMsg.attachments = [uploadedVideoAttachment];
                    lastMsg.isThinking = false;
                })}));
                get()._addUsage(activeBaseModel, 0, 0, 0, 1);
            } else {
                let finalPrompt = prompt;
                let finalSystemInstruction = state.systemInstruction;
                let citations: ChatMessage['citations'] = [];

                if (state.selectedModel.startsWith('sourceset-')) {
                    const sourceSetId = state.selectedModel;
                    const [queryVector] = await embeddingService.embedContent([prompt]);
                    const contextChunks = await vectorStoreService.findSimilarChunks(sourceSetId, queryVector, 5);

                    if (contextChunks.length > 0) {
                        const contextText = contextChunks.map((c, i) => `[Reference ${i+1} from ${c.sourceFileName}] ${c.content}`).join('\n\n');
                        finalPrompt = `Based ONLY on the following context, answer the user's question.\n\nContext:\n${contextText}\n\nUser Question: ${prompt}`;
                        finalSystemInstruction = "You are an expert Q&A assistant. Answer the user's question based *only* on the provided text context. Cite the reference number(s) (e.g., [Reference 1]) for every piece of information you use in your answer. If the answer is not in the context, say 'I cannot answer this based on the provided sources.'";
                        citations = contextChunks.map(c => ({ sourceName: c.sourceFileName, content: c.content }));
                    }
                }

                const modelMessage: ChatMessage = { id: uuidv4(), role: Role.MODEL, content: '', parts: [], isThinking: true, isParsingReasoning: true, citations };
                set(s => ({ chatHistory: updateActiveChat(s, c => { c.messages.push(modelMessage); }) }));
                
                const stream = generateResponseStream({
                    prompt: finalPrompt,
                    attachments: localAttachments,
                    history: chatHistoryForApi,
                    model: state.selectedModel,
                    systemInstruction: finalSystemInstruction,
                    temperature: state.temperature,
                    maxOutputTokens: state.maxOutputTokens || undefined,
                    topP: state.topP,
                    topK: state.topK,
                    useGoogleSearch: state.isDeepResearchToggled,
                    isCodeInterpreterActive: state.isCodeInterpreterActive,
                    useCodeExecution: state.useCodeExecution,
                    useThinking: state.useThinking,
                    useThinkingBudget: state.useThinkingBudget,
                    thinkingBudget: state.thinkingBudget,
                    isProModel: isProModel,
                    responseSchema: state.useStructuredOutput ? JSON.parse(state.responseSchema) : undefined,
                    signal: get().abortController!.signal,
                });
                
                for await (const chunk of stream) {
                    set(s => ({
                        chatHistory: updateActiveChat(s, c => {
                            const lastMsg = c.messages[c.messages.length - 1];
                            if (chunk.text) lastMsg.content += chunk.text;
                            
                            // FIX: The 'thoughts' property is nested inside the 'reasoning' object on a Candidate.
                            const thoughts = (chunk.candidates?.[0] as any)?.reasoning?.thoughts;
                            if (thoughts) {
                                lastMsg.reasoning = thoughts;
                                if(lastMsg.isParsingReasoning && lastMsg.content) {
                                  lastMsg.isParsingReasoning = false;
                                }
                            } else {
                                lastMsg.isThinking = false;
                                lastMsg.isParsingReasoning = false;
                            }

                            const functionCall = chunk.candidates?.[0]?.content?.parts.find(p => p.functionCall)?.functionCall;
                            if (functionCall?.name === 'codeExecution' && functionCall.args?.code) {
                                lastMsg.codeToExecute = (lastMsg.codeToExecute || '') + functionCall.args.code;
                            }
                            
                            const groundingMeta = chunk.candidates?.[0]?.groundingMetadata;
                            if (groundingMeta?.groundingChunks) {
                                lastMsg.groundingChunks = groundingMeta.groundingChunks;
                            }

                            const imagePart = chunk.candidates?.[0]?.content?.parts.find(p => p.inlineData && p.inlineData.mimeType.startsWith('image/'));
                            if (imagePart && imagePart.inlineData) {
                                lastMsg.attachments = lastMsg.attachments || [];
                                const dataUrl = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
                                const attachment: Attachment = { name: `edited_image_${Date.now()}.png`, mimeType: imagePart.inlineData.mimeType, dataUrl: dataUrl };
                                lastMsg.attachments.push(attachment);
                            }
                        })
                    }));
                }
            }
        } catch (error: any) {
            if (error.name !== 'AbortError') {
              console.error('Error during sendMessage:', error);
              const errorMessage = `An error occurred: ${error.message || 'Please check the console for details.'}`;
              set(s => ({ chatHistory: updateActiveChat(s, c => {
                let lastMsg = c.messages[c.messages.length - 1];
                if (lastMsg.role !== Role.MODEL) {
                    const errorMsg: ChatMessage = { id: uuidv4(), role: Role.MODEL, content: errorMessage, parts: [] };
                    c.messages.push(errorMsg);
                } else {
                    lastMsg.content = errorMessage;
                    lastMsg.isThinking = false;
                }
              })}));
            }
        } finally {
            set({ isLoading: false, abortController: null });
            const finalChatState = getActiveChat(get());
            if (finalChatState) {
                // Upload any newly generated attachments from the model to Firebase
                const lastMessage = finalChatState.messages[finalChatState.messages.length - 1];
                if (lastMessage.role === Role.MODEL && lastMessage.attachments) {
                    const uploadPromises = lastMessage.attachments.map(async (att) => {
                        if (att.storagePath) return att; // Already uploaded
                        const blob = await (await fetch(att.dataUrl)).blob();
                        const filePath = `users/${user.id}/attachments/${uuidv4()}-${att.name}`;
                        const storageRef = ref(storage, filePath);
                        await uploadBytes(storageRef, blob);
                        const downloadURL = await getDownloadURL(storageRef);
                        return { ...att, dataUrl: downloadURL, storagePath: filePath };
                    });
                    lastMessage.attachments = await Promise.all(uploadPromises);
                }

                const finalChatForFirestore = { ...finalChatState, messages: finalChatState.messages.map(m => ({...m, parts: []})) };
                await setDoc(chatDocRef, finalChatForFirestore, { merge: true });
            }
        }
      },
      stopGeneration: () => {
        get().abortController?.abort();
        set({ isLoading: false, abortController: null, isGeneratingCode: false });
      },
      deleteAttachment: async (messageIndex, attachmentIndex) => {
        const user = get().currentUser;
        if (!user) return;

        const activeChat = getActiveChat(get());
        if (!activeChat) return;

        const msg = activeChat.messages[messageIndex];
        const attachment = msg?.attachments?.[attachmentIndex];

        if (attachment?.storagePath) {
            const storageRef = ref(storage, attachment.storagePath);
            await deleteObject(storageRef).catch(e => console.error("Failed to delete from storage:", e));
        }
        
        const newHistory = updateActiveChat(get(), chat => {
            const msgToUpdate = chat.messages[messageIndex];
            if (msgToUpdate && msgToUpdate.attachments) {
                msgToUpdate.attachments.splice(attachmentIndex, 1);
            }
        });
        set({ chatHistory: newHistory });

        const chatDocRef = doc(db, "users", user.id, "chats", activeChat.id);
        await updateDoc(chatDocRef, { messages: newHistory.find(c=>c.id === activeChat.id)!.messages.map(m => ({...m, parts: []})) });
      },

      // --- UI ACTIONS ---
      setTheme: (theme) => {
        set({ theme });
        const user = get().currentUser;
        if (user) {
            const settingsDocRef = doc(db, "users", user.id, "settings", "main");
            setDoc(settingsDocRef, { theme }, { merge: true }).catch(e => console.error("Failed to save theme:", e));
        }
      },
      toggleNavSidebar: () => set(state => ({ isNavSidebarOpen: !state.isNavSidebarOpen, isRightSidebarOpen: false, isFilesSidebarOpen: false })),
      toggleRightPanel: (panel, isMobile) => {
          if (panel === 'files') {
              set(state => ({ isFilesSidebarOpen: !state.isFilesSidebarOpen, isRightSidebarOpen: false, ...(isMobile && { isNavSidebarOpen: false })}));
          } else {
              set(state => ({ isRightSidebarOpen: !state.isRightSidebarOpen, isFilesSidebarOpen: false, ...(isMobile && { isNavSidebarOpen: false })}));
          }
      },
      closeAllSidebars: () => set({ isNavSidebarOpen: false, isRightSidebarOpen: false, isFilesSidebarOpen: false }),
      openSchemaModal: () => set({ isSchemaModalOpen: true }),
      closeSchemaModal: () => set({ isSchemaModalOpen: false }),
      openSettingsPanel: (tab) => set({ isSettingsPanelVisible: true, settingsInitialTab: tab, isSearchVisible: false }),
      closeSettingsPanel: () => set({ isSettingsPanelVisible: false }),
      setIsLoginModalOpen: (isOpen) => set({ isLoginModalOpen: isOpen }),
      setIsClearHistoryModalOpen: (isOpen) => set({ isClearHistoryModalOpen: isOpen }),
      setIsResetUsageModalOpen: (isOpen) => set({ isResetUsageModalOpen: isOpen }),
      openPreviewModal: (file) => set({ isPreviewModalOpen: true, previewFile: file }),
      closePreviewModal: () => set({ isPreviewModalOpen: false, previewFile: null }),
      toggleSearchVisibility: () => set(state => ({ isSearchVisible: !state.isSearchVisible, searchQuery: '', isSettingsPanelVisible: false })),
      setSearchQuery: (query) => set({ searchQuery: query }),
      
      // --- LIVE CONVERSATION ---
      setIsLiveConversationOpen: (isOpen) => set({ isLiveConversationOpen: isOpen }),
      setLiveConversationModel: (model) => set({ liveConversationModel: model }),
      
      // --- MODEL & CONFIG ---
      setSelectedModel: (modelId) => set({ selectedModel: modelId }),
      setSystemInstruction: (instruction) => set({ systemInstruction: instruction }),
      setTokenCount: (count) => set({ tokenCount: count }),
      setTemperature: (temp) => set({ temperature: temp }),
      setTopP: (val) => set({ topP: val }),
      setTopK: (val) => set({ topK: val }),
      setMaxOutputTokens: (val) => set({ maxOutputTokens: val }),
      setStopSequence: (val) => set({ stopSequence: val }),
      setMediaResolution: (res) => set({ mediaResolution: res }),

      // --- TOOLS ---
      toggleCodeInterpreter: () => set(state => ({ isCodeInterpreterActive: !state.isCodeInterpreterActive, isDeepResearchToggled: false, isImageToolActive: false, isVideoToolActive: false, useCodeExecution: false, useStructuredOutput: false })),
      toggleDeepResearch: () => set(state => ({ isDeepResearchToggled: !state.isDeepResearchToggled, isCodeInterpreterActive: false, isImageToolActive: false, isVideoToolActive: false })),
      toggleImageTool: () => set(state => ({ isImageToolActive: !state.isImageToolActive, isCodeInterpreterActive: false, isDeepResearchToggled: false, isVideoToolActive: false })),
      toggleVideoTool: () => set(state => ({ isVideoToolActive: !state.isVideoToolActive, isCodeInterpreterActive: false, isDeepResearchToggled: false, isImageToolActive: false })),
      setUseGoogleSearch: (val) => set(state => ({ useGoogleSearch: val, ...(val && { useStructuredOutput: false }) })),
      setUseUrlContext: (val) => set({ useUrlContext: val }),
      setUrlContext: (val) => set({ urlContext: val }),
      setUseStructuredOutput: (val) => set(state => ({ useStructuredOutput: val, ...(val && { useGoogleSearch: false, isCodeInterpreterActive: false }) })),
      setResponseSchema: (val) => set({ responseSchema: val }),
      setUseCodeExecution: (val) => set(state => ({ useCodeExecution: val, isCodeInterpreterActive: false })),
      setUseFunctionCalling: (val) => set({ useFunctionCalling: val }),
      
      // --- THINKING ---
      setUseThinking: (val) => set({ useThinking: val }),
      setUseThinkingBudget: (val) => set({ useThinkingBudget: val }),
      setThinkingBudget: (val) => set({ thinkingBudget: val }),
      
      // --- IMAGE GEN ---
      setNumberOfImages: (val) => set({ numberOfImages: val }),
      setAspectRatio: (val) => set({ aspectRatio: val }),
      setNegativePrompt: (val) => set({ negativePrompt: val }),
      setSeed: (val) => set({ seed: val }),
      setPersonGeneration: (val) => set({ personGeneration: val }),
      
      // --- CODE INTERPRETER ---
      setIsCodePanelVisible: (visible) => set({ isCodePanelVisible: visible }),
      setIsWidePreview: (isWide) => set({ isWidePreview: isWide }),
      handleProjectChange: (project) => set(state => ({
        chatHistory: updateActiveChat(state, chat => { chat.project = project })
      })),
      handleOpenProjectVersion: (project) => {
        set({
            isCodePanelVisible: true,
            isCodeInterpreterActive: true,
            isWidePreview: false,
        });
        get().handleProjectChange(project);
      },
      onStreamComplete: () => set({ streamingTarget: null, isGeneratingCode: false, codeGenerationSignal: 'end' }),
      resetCodeGenerationSignal: () => set({ codeGenerationSignal: null }),
      
      // --- SOURCES (RAG) ---
      processSourceSet: async (sourceSetId: string) => {
          const updateSourceFileState = (sourceFileId: string, state: SourceProcessingState, errorMessage?: string) => {
              set(s => ({
                  sourceSets: s.sourceSets.map(ss => 
                      ss.id === sourceSetId ? {
                          ...ss,
                          sources: ss.sources.map(sf => 
                              sf.id === sourceFileId ? { ...sf, processingState: state, errorMessage } : sf
                          )
                      } : ss
                  )
              }));
          };

          const sourceSet = get().sourceSets.find(s => s.id === sourceSetId);
          if (!sourceSet) return;

          for (const source of sourceSet.sources) {
              if (source.processingState === SourceProcessingState.READY) continue;

              try {
                  const fileHash = await calculateHash(source.content);
                  const cachedData = await vectorStoreService.getEmbeddingCache(fileHash);

                  if (cachedData) {
                      updateSourceFileState(source.id, SourceProcessingState.EMBEDDING, 'Using cached data...');
                      const chunksWithVectors = cachedData.chunks.map((textContent, i) => ({
                          id: `${source.id}-chunk-${i}`,
                          sourceFileId: source.id,
                          sourceSetId: sourceSet.id,
                          content: textContent,
                          sourceFileName: source.name,
                          vector: cachedData.vectors[i],
                      }));
                      await vectorStoreService.addChunksWithVectors(chunksWithVectors);
                      updateSourceFileState(source.id, SourceProcessingState.READY);
                      continue;
                  }

                  updateSourceFileState(source.id, SourceProcessingState.EXTRACTING);
                  let text = '';
                  if (source.type === SourceType.TEXT) {
                      text = source.content;
                  } else if (source.type === SourceType.PDF) {
                      text = await extractPdfTextLocally(source.content);
                  } else if (source.type === SourceType.URL || source.type === SourceType.YOUTUBE) {
                      text = await extractTextFromUrl(source.content);
                  } else {
                      text = await extractTextFromFile({ dataUrl: source.content, mimeType: source.mimeType! });
                  }

                  updateSourceFileState(source.id, SourceProcessingState.CHUNKING);
                  const textChunks = chunkText(text, 1000, 200);

                  updateSourceFileState(source.id, SourceProcessingState.EMBEDDING);
                  
                  const chunkContents = textChunks.map(chunk => chunk);
                  const vectors = await embeddingService.embedContent(chunkContents);
                  
                  if (vectors.length !== chunkContents.length) {
                    throw new Error("Embedding service returned a mismatched number of vectors.");
                  }

                  await vectorStoreService.setEmbeddingCache(fileHash, { chunks: textChunks, vectors });

                  const chunksWithVectors = textChunks.map((textContent, i) => ({
                      id: `${source.id}-chunk-${i}`,
                      sourceFileId: source.id,
                      sourceSetId: sourceSet.id,
                      content: textContent,
                      sourceFileName: source.name,
                      vector: vectors[i],
                  }));
                  
                  await vectorStoreService.addChunksWithVectors(chunksWithVectors);
                  updateSourceFileState(source.id, SourceProcessingState.READY);

              } catch (e: any) {
                  console.error(`Failed to process source ${source.name}:`, e);
                  updateSourceFileState(source.id, SourceProcessingState.ERROR, e.message);
              }
          }
      },
      createSourceSet: (config) => {
        const newSet: SourceSet = { 
            ...config, 
            id: `sourceset-${uuidv4()}`,
            sources: config.sources.map(s => ({ ...s, processingState: SourceProcessingState.PENDING }))
        };
        set(state => ({ sourceSets: [...state.sourceSets, newSet] }));
        get().processSourceSet(newSet.id);
      },
      updateSourceSet: (sourceSet) => {
        const newSources = sourceSet.sources.map(s => ({ ...s, processingState: s.processingState || SourceProcessingState.PENDING }));
        const updatedSet = { ...sourceSet, sources: newSources };

        set(state => ({
            sourceSets: state.sourceSets.map(s => s.id === updatedSet.id ? updatedSet : s)
        }));
        get().processSourceSet(updatedSet.id);
      },
      deleteSourceSet: (id) => {
        set(state => ({ sourceSets: state.sourceSets.filter(s => s.id !== id) }));
        vectorStoreService.deleteChunksBySourceSetId(id);
      },

      // --- USAGE ---
      _addUsage: (model, inputTokens, outputTokens, images = 0, videos = 0) => {
          const pricing = getPricing(model);
          const cost = (inputTokens * pricing.input) + (outputTokens * pricing.output) + (images * (pricing.image || 0)) + (videos * (pricing.video || 0));
          
          set(state => {
              const newStats = JSON.parse(JSON.stringify(state.usageStats));
              newStats.totalCost += cost;
              if (!newStats.breakdown[model]) {
                  newStats.breakdown[model] = { inputTokens: 0, outputTokens: 0, images: 0, videos: 0, cost: 0 };
              }
              const modelStats = newStats.breakdown[model];
              modelStats.inputTokens += inputTokens;
              modelStats.outputTokens += outputTokens;
              modelStats.images += images;
              modelStats.videos += videos;
              modelStats.cost += cost;
              return { usageStats: newStats };
          });
      },
      confirmResetUsage: () => set({ usageStats: { totalCost: 0, breakdown: {} } }),

    })
);