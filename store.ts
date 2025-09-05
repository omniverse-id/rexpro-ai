import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
// FIX: Add FileSystemNode to the list of imported types to resolve 'Cannot find name' error.
import { Model, ChatMessage, Role, MediaResolution, Attachment, ChatSession, TunedModel, TuningStatus, Project, User, LiveConversationModel, initialFiles, FileSystemNode } from './types';
import { generateChatResponse, countTokens, generateImage, generateVideo } from './services/geminiService';
import * as authService from './services/authService';
import { GenerateContentResponse, Type, Tool } from '@google/genai';

const PRICING_MAP: Record<string, { input: number; output: number; image?: number; video_second?: number }> = {
    [Model.GEMINI_2_5_PRO]: { input: 1.75 / 1_000_000, output: 3.50 / 1_000_000 },
    [Model.GEMINI_2_5_FLASH]: { input: 0.13 / 1_000_000, output: 0.25 / 1_000_000 },
    [Model.GEMINI_2_5_FLASH_LITE]: { input: 0.07 / 1_000_000, output: 0.13 / 1_000_000 },
    [Model.GEMINI_2_0_FLASH]: { input: 0.09 / 1_000_000, output: 0.18 / 1_000_000 },
    [Model.GEMINI_2_0_FLASH_LITE]: { input: 0.05 / 1_000_000, output: 0.09 / 1_000_000 },
    [Model.GEMMA_3N_E2B]: { input: 0, output: 0 },
    [Model.GEMMA_3N_E4B]: { input: 0, output: 0 },
    [Model.GEMMA_3_1B]: { input: 0, output: 0 },
    [Model.GEMMA_3_4B]: { input: 0, output: 0 },
    [Model.GEMMA_3_12B]: { input: 0, output: 0 },
    [Model.GEMMA_3_27B]: { input: 0, output: 0 },
    [Model.IMAGEN_4_0_ULTRA_GENERATE_001]: { input: 0, output: 0, image: 0.0075 },
    [Model.IMAGEN_4_0_GENERATE_001]: { input: 0, output: 0, image: 0.0063 },
    [Model.IMAGEN_4_0_FAST_GENERATE_001]: { input: 0, output: 0, image: 0.0063 },
    [Model.IMAGEN_3_0_GENERATE_002]: { input: 0, output: 0, image: 0.0050 },
    [Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW]: { input: 0, output: 0 },
    [Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW_GENERATION]: { input: 0, output: 0 },
    [Model.VEO_3_0_GENERATE_PREVIEW]: { input: 0, output: 0, video_second: 0.00075 },
    [Model.VEO_3_0_FAST_GENERATE_PREVIEW]: { input: 0, output: 0, video_second: 0.00075 },
    [Model.VEO_2_0_GENERATE_001]: { input: 0, output: 0, video_second: 0.00050 },
};


const createNewProject = (name = 'New Project', description = 'A new coding project.'): Project => ({
    id: `proj_${Date.now()}`,
    name,
    description,
    files: JSON.parse(JSON.stringify(initialFiles)),
});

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

// --- STATE AND ACTIONS INTERFACES ---
interface UsageStats {
    totalCost: number;
    breakdown: Record<string, {
        inputTokens: number;
        outputTokens: number;
        images: number;
        videos: number;
        cost: number;
    }>;
}

interface AppState {
    currentUser: User | null;
    chatHistory: ChatSession[];
    activeChatId: string | null;
    isLoading: boolean;
    abortController: AbortController | null;

    // UI State
    isNavSidebarOpen: boolean;
    isRightSidebarOpen: boolean;
    isFilesSidebarOpen: boolean;
    theme: 'light' | 'dark' | 'system';
    isSettingsModalOpen: boolean;
    settingsInitialTab: string;
    isLoginModalOpen: boolean;
    chatToDelete: string | null;
    isClearHistoryModalOpen: boolean;
    isPreviewModalOpen: boolean;
    previewFile: Attachment | null;
    
    // Tools State
    selectedModel: Model | string;
    isCodeInterpreterToggled: boolean;
    isDeepResearchToggled: boolean;
    isImageToolActive: boolean;
    isVideoToolActive: boolean;
    isCodePanelVisible: boolean;
    activeInterpreterFile: string;
    pendingProjectUpdate: Project | null;
    isWidePreview: boolean;
    isLiveConversationOpen: boolean;
    liveConversationModel: LiveConversationModel;

    // Model Settings
    systemInstruction: string;
    temperature: number;
    topP: number;
    maxOutputTokens: number;
    stopSequence: string;
    mediaResolution: MediaResolution;
    tokenCount: number;
    useThinking: boolean;
    useThinkingBudget: boolean;
    thinkingBudget: number;

    // Imagen Settings
    numberOfImages: number;
    negativePrompt: string;
    seed?: number;
    aspectRatio: string;
    personGeneration: string;

    // Advanced Tools
    useStructuredOutput: boolean;
    structuredOutputSchema: string;
    useCodeExecution: boolean;
    useFunctionCalling: boolean;
    functionDeclarations: string;
    useGoogleSearch: boolean;
    useUrlContext: boolean;
    urlContext: string;

    // Tuning
    tunedModels: TunedModel[];

    // Usage
    usageStats: UsageStats;
    isResetUsageModalOpen: boolean;
}

interface AppActions {
    // Auth Actions
    login: (user: User) => void;
    logout: () => void;
    syncUserOnLoad: () => void;

    // Chat Actions
    newChat: () => void;
    selectChat: (id: string) => void;
    deleteChat: (id: string) => void;
    confirmDeleteChat: () => void;
    renameChat: (id: string, newTitle: string) => void;
    sendMessage: (prompt: string, attachments: Attachment[]) => Promise<void>;
    stopGeneration: () => void;
    deleteAttachment: (messageIndex: number, attachmentIndex: number) => void;

    // UI Actions
    setTheme: (theme: 'light' | 'dark' | 'system') => void;
    toggleNavSidebar: () => void;
    toggleRightPanel: (panel: 'settings' | 'files') => void;
    closeAllSidebars: () => void;
    openSettingsModal: (tab?: string) => void;
    closeSettingsModal: () => void;
    setIsLoginModalOpen: (isOpen: boolean) => void;
    setChatToDelete: (id: string | null) => void;
    setIsClearHistoryModalOpen: (isOpen: boolean) => void;
    openPreviewModal: (file: Attachment) => void;
    closePreviewModal: () => void;
    
    // Tool Actions
    setSelectedModel: (model: Model | string) => void;
    toggleCodeInterpreter: () => void;
    toggleDeepResearch: () => void;
    toggleImageTool: () => void;
    toggleVideoTool: () => void;
    handleOpenProjectVersion: (project: Project) => void;
    handleProjectChange: (project: Project) => void;
    setIsCodePanelVisible: (isVisible: boolean) => void;
    setActiveInterpreterFile: (path: string) => void;
    onStreamComplete: () => void;
    setIsWidePreview: (isWide: boolean) => void;
    setIsLiveConversationOpen: (isOpen: boolean) => void;
    // FIX: Add setLiveConversationModel to allow changing the voice model.
    setLiveConversationModel: (model: LiveConversationModel) => void;
    
    // Model Settings Actions
    setSystemInstruction: (instruction: string) => void;
    setTemperature: (temp: number) => void;
    setTopP: (topP: number) => void;
    setMaxOutputTokens: (tokens: number) => void;
    setStopSequence: (seq: string) => void;
    setMediaResolution: (res: MediaResolution) => void;
    setUseThinking: (use: boolean) => void;
    setUseThinkingBudget: (use: boolean) => void;
    setThinkingBudget: (budget: number) => void;
    setNumberOfImages: (num: number) => void;
    setNegativePrompt: (prompt: string) => void;
    setSeed: (seed?: number) => void;
    setAspectRatio: (ratio: string) => void;
    setPersonGeneration: (gen: string) => void;
    setUseStructuredOutput: (use: boolean) => void;
    setStructuredOutputSchema: (schema: string) => void;
    setUseCodeExecution: (use: boolean) => void;
    setUseFunctionCalling: (use: boolean) => void;
    setFunctionDeclarations: (declarations: string) => void;
    setUseGoogleSearch: (use: boolean) => void;
    setUseUrlContext: (use: boolean) => void;
    setUrlContext: (url: string) => void;
    
    // Tuning Actions
    startTuning: (config: Omit<TunedModel, 'id' | 'status'>) => void;
    updateTuning: (model: TunedModel) => void;
    deleteTunedModel: (modelId: string) => void;

    // Usage Actions
    setIsResetUsageModalOpen: (isOpen: boolean) => void;
    confirmResetUsage: () => void;
}

// --- INITIAL STATE ---

const guestInitialState: AppState = {
    currentUser: null,
    chatHistory: [],
    activeChatId: null,
    isLoading: false,
    abortController: null,
    isNavSidebarOpen: !window.matchMedia('(max-width: 767px)').matches,
    isRightSidebarOpen: false,
    isFilesSidebarOpen: false,
    theme: 'system',
    isSettingsModalOpen: false,
    settingsInitialTab: 'general',
    isLoginModalOpen: false,
    chatToDelete: null,
    isClearHistoryModalOpen: false,
    isPreviewModalOpen: false,
    previewFile: null,
    selectedModel: Model.GEMMA_3_27B,
    isCodeInterpreterToggled: false,
    isDeepResearchToggled: false,
    isImageToolActive: false,
    isVideoToolActive: false,
    isCodePanelVisible: false,
    activeInterpreterFile: 'index.html',
    pendingProjectUpdate: null,
    isWidePreview: false,
    isLiveConversationOpen: false,
    liveConversationModel: LiveConversationModel.GEMINI_2_5_FLASH_NATIVE_AUDIO,
    systemInstruction: '',
    temperature: 1,
    topP: 0.95,
    maxOutputTokens: 8192,
    stopSequence: '',
    mediaResolution: MediaResolution.DEFAULT,
    tokenCount: 0,
    useThinking: false,
    useThinkingBudget: false,
    thinkingBudget: 8000,
    numberOfImages: 1,
    negativePrompt: '',
    seed: undefined,
    aspectRatio: '1:1',
    personGeneration: 'allow_all',
    useStructuredOutput: false,
    structuredOutputSchema: '',
    useCodeExecution: false,
    useFunctionCalling: false,
    functionDeclarations: '',
    useGoogleSearch: false,
    useUrlContext: false,
    urlContext: '',
    tunedModels: [],
    usageStats: { totalCost: 0, breakdown: {} },
    isResetUsageModalOpen: false,
};

const loggedInInitialState: Partial<AppState> = {
    selectedModel: Model.GEMINI_2_5_FLASH,
};

// --- ZUSTAND STORE ---

const handleToolToggle = (state: AppState, tool: 'image' | 'video' | 'code' | 'research') => {
    const wasActive = {
        image: state.isImageToolActive,
        video: state.isVideoToolActive,
        code: state.isCodeInterpreterToggled,
        research: state.isDeepResearchToggled
    };

    const isNow = {
        image: tool === 'image' ? !wasActive.image : false,
        video: tool === 'video' ? !wasActive.video : false,
        code: tool === 'code' ? !wasActive.code : false,
        research: tool === 'research' ? !wasActive.research : false
    };
    
    let newModel = state.selectedModel;
    const defaultChatModel = state.currentUser ? Model.GEMINI_2_5_FLASH : Model.GEMMA_3_27B;

    if (isNow.image) {
        newModel = Model.IMAGEN_4_0_GENERATE_001;
    } else if (isNow.video) {
        newModel = Model.VEO_3_0_GENERATE_PREVIEW;
    } else if (isNow.code) {
        newModel = Model.GEMINI_2_5_FLASH; // Default compatible model
    } else if (isNow.research) {
        newModel = Model.GEMINI_2_5_PRO; // Default compatible model
    } else {
        // Toggling OFF any tool
        newModel = defaultChatModel;
    }

    return {
        isImageToolActive: isNow.image,
        isVideoToolActive: isNow.video,
        isCodeInterpreterToggled: isNow.code,
        isDeepResearchToggled: isNow.research,
        selectedModel: newModel,
    };
};


export const useAppStore = create<AppState & AppActions>()(
    persist(
        (set, get) => ({
            ...guestInitialState,

            // --- ACTIONS IMPLEMENTATION ---

            // Auth
            syncUserOnLoad: () => {
                const user = authService.getCurrentUser();
                if (user) {
                    get().login(user);
                } else {
                     set({ ...guestInitialState }); // Ensure guest state is clean
                    if (get().chatHistory.length === 0) {
                        get().newChat();
                    }
                }
            },
            login: (user) => {
                set({ currentUser: user, ...loggedInInitialState, isLoginModalOpen: false });
                const { chatHistory } = get();
                if (chatHistory.length === 0) {
                    get().newChat();
                }
            },
            logout: () => {
                authService.logout();
                set({ ...guestInitialState }); // Reset to guest state
                get().newChat();
            },

            // Chat
            newChat: () => {
                const currentChat = get().chatHistory.find(c => c.id === get().activeChatId);
                if (currentChat && currentChat.messages.length === 0 && get().currentUser) return;

                const newChat: ChatSession = { id: Date.now().toString(), title: 'New Chat', messages: [] };
                
                if(get().currentUser) {
                    set(state => ({
                        chatHistory: [newChat, ...state.chatHistory],
                        activeChatId: newChat.id,
                    }));
                } else {
                    set({
                        chatHistory: [newChat],
                        activeChatId: newChat.id,
                    });
                }
                set({
                    isCodePanelVisible: false,
                    isCodeInterpreterToggled: false,
                    isDeepResearchToggled: false,
                    isImageToolActive: false,
                    isVideoToolActive: false,
                    selectedModel: get().currentUser ? Model.GEMINI_2_5_FLASH : Model.GEMMA_3_27B,
                })

            },
            selectChat: (id) => {
                if (get().activeChatId === id) return;
                const currentChat = get().chatHistory.find(c => c.id === get().activeChatId);
                 if (currentChat && currentChat.messages.length === 0 && get().currentUser) {
                    set(state => ({ chatHistory: state.chatHistory.filter(c => c.id !== state.activeChatId) }));
                }
                set({ activeChatId: id, isCodePanelVisible: false });
            },
            deleteChat: (id) => set({ chatToDelete: id }),
            confirmDeleteChat: () => {
                const idToDelete = get().chatToDelete;
                if (!idToDelete) return;
                const newHistory = get().chatHistory.filter(c => c.id !== idToDelete);
                let newActiveId = get().activeChatId;
                if (newActiveId === idToDelete) {
                    newActiveId = newHistory.length > 0 ? newHistory[0].id : null;
                }
                set({ chatHistory: newHistory, activeChatId: newActiveId, chatToDelete: null });
                if (newHistory.length === 0) get().newChat();
            },
            renameChat: (id, newTitle) => {
                set(state => ({
                    chatHistory: state.chatHistory.map(c => c.id === id ? { ...c, title: newTitle.trim() || 'Untitled Chat' } : c)
                }));
            },
            deleteAttachment: (messageIndex, attachmentIndex) => {
                set(state => ({
                    chatHistory: state.chatHistory.map(chat => {
                        if (chat.id === state.activeChatId) {
                            const updatedMessages = [...chat.messages];
                            const targetMessage = updatedMessages[messageIndex];
                            if (targetMessage?.attachments) {
                                updatedMessages[messageIndex] = { ...targetMessage, attachments: targetMessage.attachments.filter((_, idx) => idx !== attachmentIndex) };
                                return { ...chat, messages: updatedMessages };
                            }
                        }
                        return chat;
                    })
                }));
            },
            
            // --- UI ---
            setTheme: (theme) => set({ theme }),
            toggleNavSidebar: () => set(state => ({ isNavSidebarOpen: !state.isNavSidebarOpen })),
            toggleRightPanel: (panel) => set(state => {
                const isSettingsCurrentlyOpen = state.isRightSidebarOpen && panel === 'settings';
                const isFilesCurrentlyOpen = state.isFilesSidebarOpen && panel === 'files';
            
                return {
                    isRightSidebarOpen: panel === 'settings' ? !isSettingsCurrentlyOpen : false,
                    isFilesSidebarOpen: panel === 'files' ? !isFilesCurrentlyOpen : false,
                };
            }),
            closeAllSidebars: () => set({ isNavSidebarOpen: false, isRightSidebarOpen: false, isFilesSidebarOpen: false }),
            openSettingsModal: (tab = 'general') => set({ isSettingsModalOpen: true, settingsInitialTab: tab }),
            closeSettingsModal: () => set({ isSettingsModalOpen: false }),
            setIsLoginModalOpen: (isOpen) => set({ isLoginModalOpen: isOpen }),
            setChatToDelete: (id) => set({ chatToDelete: id }),
            setIsClearHistoryModalOpen: (isOpen) => set({ isClearHistoryModalOpen: isOpen }),
            openPreviewModal: (file) => set({ isPreviewModalOpen: true, previewFile: file }),
            closePreviewModal: () => set({ isPreviewModalOpen: false, previewFile: null }),
            
            // --- Tools ---
            setSelectedModel: (model) => set({ selectedModel: model }),
            toggleCodeInterpreter: () => set(state => handleToolToggle(state, 'code')),
            toggleDeepResearch: () => set(state => handleToolToggle(state, 'research')),
            toggleImageTool: () => set(state => handleToolToggle(state, 'image')),
            toggleVideoTool: () => set(state => handleToolToggle(state, 'video')),
            handleOpenProjectVersion: (project) => {
                set(state => ({
                    chatHistory: state.chatHistory.map(c => c.id === state.activeChatId ? { ...c, project } : c),
                    isCodePanelVisible: true,
                    isRightSidebarOpen: false,
                    isFilesSidebarOpen: false,
                    isNavSidebarOpen: !window.matchMedia('(max-width: 767px)').matches ? false : state.isNavSidebarOpen,
                }));
            },
            handleProjectChange: (project) => set(state => ({ chatHistory: state.chatHistory.map(c => c.id === state.activeChatId ? { ...c, project } : c) })),
            setIsCodePanelVisible: (isVisible) => set({ isCodePanelVisible: isVisible }),
            setActiveInterpreterFile: (path) => set({ activeInterpreterFile: path }),
            onStreamComplete: () => {
                const projectUpdate = get().pendingProjectUpdate;
                if (projectUpdate) {
                    set(state => ({
                        chatHistory: state.chatHistory.map(c => c.id === state.activeChatId ? { ...c, project: projectUpdate } : c),
                        pendingProjectUpdate: null
                    }));
                }
            },
            setIsWidePreview: (isWide) => set({ isWidePreview: isWide }),
            setIsLiveConversationOpen: (isOpen) => set({ isLiveConversationOpen: isOpen }),
            setLiveConversationModel: (model) => set({ liveConversationModel: model }),
            
            // --- Model Settings ---
            setSystemInstruction: (instruction) => set({ systemInstruction: instruction }),
            setTemperature: (temp) => set({ temperature: temp }),
            setTopP: (topP) => set({ topP: topP }),
            setMaxOutputTokens: (tokens) => set({ maxOutputTokens: tokens }),
            setStopSequence: (seq) => set({ stopSequence: seq }),
            setMediaResolution: (res) => set({ mediaResolution: res }),
            setUseThinking: (use) => set({ useThinking: use }),
            setUseThinkingBudget: (use) => set({ useThinkingBudget: use }),
            setThinkingBudget: (budget) => set({ thinkingBudget: budget }),
            setNumberOfImages: (num) => set({ numberOfImages: Math.min(num, 4) }),
            setNegativePrompt: (prompt) => set({ negativePrompt: prompt }),
            setSeed: (seed) => set({ seed: seed }),
            setAspectRatio: (ratio) => set({ aspectRatio: ratio }),
            setPersonGeneration: (gen) => set({ personGeneration: gen }),
            setUseStructuredOutput: (use) => set({ useStructuredOutput: use }),
            setStructuredOutputSchema: (schema) => set({ structuredOutputSchema: schema }),
            setUseCodeExecution: (use) => set({ useCodeExecution: use }),
            setUseFunctionCalling: (use) => set({ useFunctionCalling: use }),
            setFunctionDeclarations: (declarations) => set({ functionDeclarations: declarations }),
            setUseGoogleSearch: (use) => set({ useGoogleSearch: use, useStructuredOutput: use ? false : get().useStructuredOutput }),
            setUseUrlContext: (use) => set({ useUrlContext: use }),
            setUrlContext: (url) => set({ urlContext: url }),
            
            // --- Tuning ---
            startTuning: (config) => {
                const newModel: TunedModel = { ...config, id: `tunedModels/custom-${config.displayName.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}`, status: TuningStatus.TRAINING };
                set(state => ({ tunedModels: [...state.tunedModels, newModel] }));
                setTimeout(() => set(state => ({ tunedModels: state.tunedModels.map(m => m.id === newModel.id ? { ...m, status: TuningStatus.COMPLETED } : m) })), 15000);
            },
            updateTuning: (updatedModel) => {
                set(state => ({ tunedModels: state.tunedModels.map(m => m.id === updatedModel.id ? { ...updatedModel, status: TuningStatus.TRAINING } : m) }));
                setTimeout(() => set(state => ({ tunedModels: state.tunedModels.map(m => m.id === updatedModel.id ? { ...m, status: TuningStatus.COMPLETED } : m) })), 15000);
            },
            deleteTunedModel: (modelId) => {
                set(state => ({
                    tunedModels: state.tunedModels.filter(m => m.id !== modelId),
                    selectedModel: state.selectedModel === modelId ? Model.GEMINI_2_5_FLASH : state.selectedModel,
                }));
            },

            // --- Usage ---
            setIsResetUsageModalOpen: (isOpen) => set({ isResetUsageModalOpen: isOpen }),
            confirmResetUsage: () => set({
                usageStats: { totalCost: 0, breakdown: {} },
                isResetUsageModalOpen: false,
            }),

            // --- Generation ---
            stopGeneration: () => {
                get().abortController?.abort();
                set({ isLoading: false, abortController: null });
            },
            sendMessage: async (prompt, attachments) => {
                if ((!prompt.trim() && attachments.length === 0) || get().isLoading) return;

                const { activeChatId, currentUser, selectedModel: currentModelId, isImageToolActive, isVideoToolActive } = get();
                if (!activeChatId) return;

                const activeChat = get().chatHistory.find(c => c.id === activeChatId);
                if (!activeChat) return;
                
                const isGuest = !currentUser;

                const newAbortController = new AbortController();
                set({ isLoading: true, abortController: newAbortController });

                const finalAttachments = isGuest ? [] : attachments;
                const uiUserMessage: ChatMessage = { id: `msg-user-${Date.now()}`, role: Role.USER, content: prompt, attachments: finalAttachments };
                const placeholderModelMessage: ChatMessage = { id: `msg-model-${Date.now()}`, role: Role.MODEL, content: '', isThinking: true };

                const tempHistory = [...activeChat.messages, uiUserMessage];

                set(state => ({
                    chatHistory: state.chatHistory.map(chat =>
                        chat.id === activeChatId ? { ...chat, messages: [...chat.messages, uiUserMessage, placeholderModelMessage] } : chat
                    )
                }));
                
                const modelToUse = (isGuest ? Model.GEMMA_3_27B : currentModelId) as Model;
                const isGemmaModel = modelToUse.startsWith('gemma');
                const isImageGenerationModel = modelToUse.startsWith('imagen-');
                const isImageEditModel = modelToUse === Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW || modelToUse === Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW_GENERATION;


                try {
                    if(isImageToolActive && isImageGenerationModel) {
                       const { numberOfImages, negativePrompt, seed, aspectRatio, personGeneration } = get();
                       const imageConfig = { numberOfImages, negativePrompt, seed, aspectRatio, personGeneration };
                       const imageModel = modelToUse as Model.IMAGEN_4_0_GENERATE_001 | Model.IMAGEN_4_0_ULTRA_GENERATE_001 | Model.IMAGEN_4_0_FAST_GENERATE_001 | Model.IMAGEN_3_0_GENERATE_002;
                       
                       const response = await generateImage(prompt, imageModel, imageConfig, newAbortController.signal);
                       
                       const imageAttachments: Attachment[] = response.candidates?.[0]?.content.parts.map((part: any) => ({
                           name: `generated-image-${Date.now()}.png`,
                           mimeType: part.inlineData.mimeType,
                           dataUrl: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`,
                       })) || [];
                       
                       set(state => ({
                           chatHistory: state.chatHistory.map(chat => {
                               if (chat.id === activeChatId) {
                                   const updatedMessages = [...chat.messages];
                                   updatedMessages[updatedMessages.length - 1] = {
                                       ...placeholderModelMessage,
                                       content: imageAttachments.length > 0 ? "Here are the images you requested:" : "Sorry, I couldn't generate any images.",
                                       attachments: imageAttachments,
                                       isThinking: false,
                                   };
                                   return { ...chat, messages: updatedMessages };
                               }
                               return chat;
                           })
                       }));
                    } else if (isVideoToolActive) {
                       const videoModel = modelToUse as Model.VEO_2_0_GENERATE_001 | Model.VEO_3_0_GENERATE_PREVIEW | Model.VEO_3_0_FAST_GENERATE_PREVIEW;
                       
                       set(state => ({
                           chatHistory: state.chatHistory.map(chat => {
                               if (chat.id === activeChatId) {
                                   const updatedMessages = [...chat.messages];
                                   updatedMessages[updatedMessages.length - 1] = {
                                       ...placeholderModelMessage,
                                       content: 'Generating your video... This can take a few minutes. 🎬',
                                   };
                                   return { ...chat, messages: updatedMessages };
                               }
                               return chat;
                           })
                       }));
                   
                       const response = await generateVideo(prompt, finalAttachments, videoModel, newAbortController.signal);
                   
                       const videoAttachments: Attachment[] = response.candidates?.[0]?.content.parts.map((part: any) => ({
                           name: `generated-video-${Date.now()}.mp4`,
                           mimeType: part.inlineData.mimeType,
                           dataUrl: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`,
                       })) || [];
                   
                       set(state => ({
                           chatHistory: state.chatHistory.map(chat => {
                               if (chat.id === activeChatId) {
                                   const updatedMessages = [...chat.messages];
                                   updatedMessages[updatedMessages.length - 1] = {
                                       ...placeholderModelMessage,
                                       content: response.text || (videoAttachments.length > 0 ? "Here's your video:" : "Sorry, I couldn't generate a video."),
                                       attachments: videoAttachments,
                                       isThinking: false,
                                   };
                                   return { ...chat, messages: updatedMessages };
                               }
                               return chat;
                           })
                       }));
                    } else {
                        // Standard chat & image editing
                        const { systemInstruction, temperature, topP, maxOutputTokens, stopSequence } = get();
                        const { useGoogleSearch, useStructuredOutput, structuredOutputSchema, useFunctionCalling, functionDeclarations, useCodeExecution } = get();

                        const tools: Tool[] = [];
                        if (!isGemmaModel) {
                            if(useGoogleSearch) tools.push({ googleSearch: {} });
                            // ... other tools
                        }

                        const options = {
                            systemInstruction: systemInstruction,
                            config: {
                                temperature: temperature, topP: topP, maxOutputTokens: maxOutputTokens,
                                stopSequences: stopSequence ? [stopSequence] : [],
                                ...(tools.length > 0 && { tools }),
                            }
                        };
                        
                        let accumulatedText = '';
                        let accumulatedReasoning = '';
                        let groundingChunks: any[] = [];
                        let accumulatedAttachments: Attachment[] = [];
                        let firstChunkProcessed = false;

                        
                        await generateChatResponse(
                            tempHistory, modelToUse, options, 
                            (chunk) => {
                                let newTextChunk = '';
                                
                                const parts = chunk.candidates?.[0]?.content?.parts || [];
                                if (parts.length > 0) {
                                    for (const part of parts) {
                                        if (part.text) {
                                            newTextChunk += part.text;
                                        } else if (part.inlineData) {
                                            accumulatedAttachments.push({
                                                name: `generated-image-${Date.now()}.png`,
                                                mimeType: part.inlineData.mimeType,
                                                dataUrl: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`,
                                            });
                                        }
                                    }
                                } else {
                                    newTextChunk = chunk.text ?? '';
                                }

                                if (newTextChunk) {
                                  accumulatedText += newTextChunk;
                                }

                                if(chunk.candidates?.[0]?.groundingMetadata?.groundingChunks) {
                                    groundingChunks = chunk.candidates[0].groundingMetadata.groundingChunks;
                                }

                                set(state => ({
                                    chatHistory: state.chatHistory.map(chat => {
                                        if (chat.id === activeChatId) {
                                            const updatedMessages = [...chat.messages];
                                            const lastMessage = updatedMessages[updatedMessages.length - 1];
                                            if (lastMessage && lastMessage.role === Role.MODEL) {
                                                if (!firstChunkProcessed && accumulatedText.trim().length > 0) {
                                                    firstChunkProcessed = true;
                                                }
                                                updatedMessages[updatedMessages.length - 1] = {
                                                    ...lastMessage,
                                                    content: accumulatedText,
                                                    attachments: accumulatedAttachments,
                                                    groundingChunks,
                                                    isThinking: !firstChunkProcessed,
                                                };
                                            }
                                            return { ...chat, messages: updatedMessages };
                                        }
                                        return chat;
                                    })
                                }));
                            }, 
                            newAbortController.signal
                        );
                    }
                } catch(error: any) {
                     if (error.name !== 'AbortError') {
                        console.error(error);
                        const errorMessage = `An error occurred: ${error.message || 'Please try again.'}`;
                         set(state => ({
                            chatHistory: state.chatHistory.map(chat => {
                                if (chat.id === activeChatId) {
                                    const updatedMessages = [...chat.messages];
                                     const lastMessage = updatedMessages[updatedMessages.length - 1];
                                     if (lastMessage && lastMessage.role === Role.MODEL) {
                                          updatedMessages[updatedMessages.length - 1] = { ...lastMessage, content: errorMessage, isThinking: false };
                                     }
                                     return { ...chat, messages: updatedMessages };
                                }
                                return chat;
                            })
                        }));
                     }
                } finally {
                     set(state => ({
                        isLoading: false,
                        abortController: null,
                        chatHistory: state.chatHistory.map(chat => {
                            if (chat.id === activeChatId) {
                                const updatedMessages = [...chat.messages];
                                const lastMessage = updatedMessages[updatedMessages.length - 1];
                                 if (lastMessage && lastMessage.role === Role.MODEL) {
                                      updatedMessages[updatedMessages.length - 1].isThinking = false;
                                 }
                                 return { ...chat, messages: updatedMessages };
                            }
                            return chat;
                        })
                    }));

                    // Usage calculation
                    if (currentUser) {
                        const modelUsed = modelToUse;
                        const pricing = PRICING_MAP[modelUsed] || (get().tunedModels.find(m => m.id === modelUsed) ? PRICING_MAP[(get().tunedModels.find(m => m.id === modelUsed)!.baseModel)] : null);

                        if (pricing) {
                            let cost = 0;
                            let inputTokens = 0;
                            let outputTokens = 0;
                            let imagesGenerated = 0;
                            let videosGenerated = 0;

                            const finalModelMessage = get().chatHistory.find(c => c.id === activeChatId)?.messages.slice(-1)[0];

                            if (isImageToolActive && isImageGenerationModel) {
                                imagesGenerated = get().numberOfImages;
                                cost = (pricing.image || 0) * imagesGenerated;
                            } else if (isVideoToolActive) {
                                if (finalModelMessage?.attachments?.some(a => a.mimeType.startsWith('video/'))) {
                                    videosGenerated = 1;
                                    const assumedDurationInSeconds = 10;
                                    cost = (pricing.video_second || 0) * assumedDurationInSeconds * videosGenerated;
                                }
                            } else if (finalModelMessage && finalModelMessage.role === Role.MODEL) {
                                try {
                                    inputTokens = await countTokens(tempHistory, modelUsed);
                                    outputTokens = await countTokens([finalModelMessage], modelUsed);
                                    cost = (inputTokens * pricing.input) + (outputTokens * pricing.output);
                                } catch (e) {
                                    console.error("Could not calculate token usage:", e);
                                }
                            }
                            
                            if (cost > 0) {
                                set(state => {
                                    const newStats = JSON.parse(JSON.stringify(state.usageStats));
                                    const modelId = state.selectedModel;
                                    
                                    if (!newStats.breakdown[modelId]) {
                                        newStats.breakdown[modelId] = { inputTokens: 0, outputTokens: 0, images: 0, videos: 0, cost: 0 };
                                    }

                                    newStats.breakdown[modelId].inputTokens += inputTokens;
                                    newStats.breakdown[modelId].outputTokens += outputTokens;
                                    newStats.breakdown[modelId].images += imagesGenerated;
                                    newStats.breakdown[modelId].videos += videosGenerated;
                                    newStats.breakdown[modelId].cost += cost;
                                    newStats.totalCost += cost;

                                    return { usageStats: newStats };
                                });
                            }
                        }
                    }

                    // Auto-rename chat title
                    const finalActiveChat = get().chatHistory.find(c => c.id === activeChatId);
                    if (finalActiveChat && finalActiveChat.messages.length === 2 && finalActiveChat.title === 'New Chat') {
                        const firstUserPrompt = finalActiveChat.messages[0].content;
                        const newTitle = firstUserPrompt.split('\n')[0].substring(0, 40) + (firstUserPrompt.length > 40 ? '...' : '');
                        get().renameChat(activeChatId, newTitle);
                    }
                    
                    // Update token count
                    const messagesForTokenCount = get().chatHistory.find(c => c.id === activeChatId)?.messages || [];
                    if (!isImageToolActive && !isVideoToolActive && !isImageEditModel) {
                        countTokens(messagesForTokenCount, modelToUse).then(count => set({tokenCount: count})).catch(console.error);
                    } else {
                        set({tokenCount: 0});
                    }
                }
            },
        }),
        {
            name: 'gemini-playground-storage',
            storage: createJSONStorage(() => localStorage),
            partialize: (state) => {
                // Only persist data if a user is logged in
                if (!state.currentUser) return {};
                return {
                    currentUser: state.currentUser,
                    chatHistory: state.chatHistory,
                    activeChatId: state.activeChatId,
                    theme: state.theme,
                    tunedModels: state.tunedModels,
                    systemInstruction: state.systemInstruction,
                    temperature: state.temperature,
                    topP: state.topP,
                    usageStats: state.usageStats,
                };
            },
             onRehydrateStorage: () => (state) => {
                if (!state?.currentUser) {
                    state?.newChat();
                }
            }
        }
    )
);

// Initialize user state on app load
useAppStore.getState().syncUserOnLoad();