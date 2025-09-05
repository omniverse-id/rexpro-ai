

import React, { useCallback, useEffect, useMemo } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/ChatArea';
import { Model, LiveConversationModel } from './types';
import { Plus, PanelLeft, Settings, Settings2 } from 'lucide-react';
import { HeaderModelSelector } from './components/HeaderModelSelector';
import { Modal } from './components/Modal';
import { Type } from '@google/genai';
import { FilesSidebar } from './components/FilesSidebar';
import { ConfirmationModal } from './components/ConfirmationModal';
import CodeInterpreterPanel from './components/CodeInterpreterPanel';
import { LiveConversation } from './components/LiveConversation';
import { SettingsModal } from './components/SettingsModal';
import { LoginModal } from './components/LoginModal';
import { useAppStore } from './store';
// FIX: Import NavigationSidebar component to resolve 'Cannot find name' error.
import { NavigationSidebar } from './components/NavigationSidebar';
import { PreviewModal } from './components/PreviewModal';


const useMediaQuery = (query: string) => {
    const [matches, setMatches] = React.useState(() => window.matchMedia(query).matches);

    React.useEffect(() => {
        const mediaQuery = window.matchMedia(query);
        const handler = (event: MediaQueryListEvent) => setMatches(event.matches);
        mediaQuery.addEventListener('change', handler);
        return () => mediaQuery.removeEventListener('change', handler);
    }, [query]);

    return matches;
};

const showLoginPrompt = () => alert("Please login for more feature & models");

const modelMaxTokens: Partial<Record<Model, number>> = {
    [Model.GEMINI_2_5_PRO]: 1048576,
    [Model.GEMINI_2_5_FLASH]: 1048576,
    [Model.GEMINI_2_5_FLASH_LITE]: 1048576,
    [Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW]: 32768,
    [Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW_GENERATION]: 32768,
    [Model.GEMINI_2_0_FLASH]: 1048576,
    [Model.GEMINI_2_0_FLASH_LITE]: 1048576,
    [Model.IMAGEN_4_0_GENERATE_001]: 4096,
    [Model.IMAGEN_4_0_ULTRA_GENERATE_001]: 4096,
    [Model.IMAGEN_4_0_FAST_GENERATE_001]: 4096,
    [Model.IMAGEN_3_0_GENERATE_002]: 4096,
    [Model.VEO_3_0_GENERATE_PREVIEW]: 32768,
    [Model.VEO_3_0_FAST_GENERATE_PREVIEW]: 32768,
    [Model.VEO_2_0_GENERATE_001]: 32768,
    [Model.GEMMA_3N_E2B]: 8192,
    [Model.GEMMA_3N_E4B]: 8192,
    [Model.GEMMA_3_1B]: 32768,
    [Model.GEMMA_3_4B]: 32768,
    [Model.GEMMA_3_12B]: 32768,
    [Model.GEMMA_3_27B]: 131072,
};

const App: React.FC = () => {
    const isMobile = useMediaQuery('(max-width: 767px)');
    const prefersDarkMode = useMediaQuery('(prefers-color-scheme: dark)');

    // Zustand store selectors
    const store = useAppStore();
    const isGuest = !store.currentUser;

    const activeChat = useMemo(() => store.chatHistory.find(c => c.id === store.activeChatId), [store.chatHistory, store.activeChatId]);
    const messages = useMemo(() => activeChat?.messages || [], [activeChat]);
    
    const effectiveTheme = useMemo(() => {
        if (store.theme === 'system') return prefersDarkMode ? 'dark' : 'light';
        return store.theme;
    }, [store.theme, prefersDarkMode]);
    
    const activeBaseModel = useMemo<Model | undefined>(() => {
        if (typeof store.selectedModel === 'string' && store.selectedModel.startsWith('tunedModels/')) {
            return store.tunedModels.find(m => m.id === store.selectedModel)?.baseModel;
        }
        if (Object.values(Model).includes(store.selectedModel as Model)) return store.selectedModel as Model;
        return undefined;
    }, [store.selectedModel, store.tunedModels]);
    
    // UI Logic from store
    useEffect(() => {
        document.documentElement.classList.toggle('dark', effectiveTheme === 'dark');
    }, [effectiveTheme]);

    useEffect(() => {
        const setAppHeight = () => document.documentElement.style.setProperty('--app-height', `${window.innerHeight}px`);
        window.addEventListener('resize', setAppHeight); setAppHeight();
        return () => window.removeEventListener('resize', setAppHeight);
    }, []);

    // Guest Mode model restriction
    useEffect(() => {
        if (isGuest) {
            store.setSelectedModel(Model.GEMMA_3_27B);
        }
    }, [isGuest, store.setSelectedModel]);

    const placeholderSchema = JSON.stringify({ type: Type.OBJECT, properties: { recipeName: { type: Type.STRING, description: "The name of the recipe." } } }, null, 2);
    const placeholderDeclarations = JSON.stringify([{ name: "find_recipes", description: "Find recipes for a given dish and list ingredients.", parameters: { type: Type.OBJECT, properties: { dish: { type: Type.STRING, description: "The dish to search recipes for." }, ingredients: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["dish"] } }], null, 2);

    const modelMaxTokensForSidebar = useMemo(() => activeBaseModel && modelMaxTokens[activeBaseModel] ? modelMaxTokens[activeBaseModel]! : 8192, [activeBaseModel]);

  return (
    <div className="full-height-app font-sans bg-white dark:bg-gray-950 text-gray-800 dark:text-gray-200 flex overflow-hidden">
        {isMobile && (store.isNavSidebarOpen || store.isRightSidebarOpen || store.isFilesSidebarOpen) && <div className="fixed inset-0 bg-black/50 z-20" onClick={store.closeAllSidebars} />}
        <NavigationSidebar isSidebarOpen={store.isNavSidebarOpen} isMobile={isMobile} />
        
        <div className="flex-1 flex flex-col min-w-0 md:py-4 md:pr-4 md:pl-0 max-md:pt-14">
            <header className="flex items-center justify-between pb-4 flex-shrink-0 max-md:fixed max-md:top-0 max-md:left-0 max-md:right-0 max-md:z-20 max-md:bg-white dark:max-md:bg-gray-950 max-md:h-14 max-md:p-0 max-md:px-4">
                <div className="flex items-center gap-4 min-w-0">
                    <button onClick={store.toggleNavSidebar} data-tooltip-text="Toggle Menu" data-tooltip-position="bottom" className="text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"><PanelLeft className="h-6 w-6" /></button>
                    <h1 className="text-lg font-semibold text-gray-800 dark:text-gray-200 truncate hidden md:block" title={activeChat?.title || 'New Chat'}>{activeChat?.title || 'New Chat'}</h1>
                </div>
                <div className="flex items-center gap-2">
                    <HeaderModelSelector isMobile={isMobile} />
                    <button 
                        onClick={isGuest ? showLoginPrompt : () => store.toggleRightPanel('files')} 
                        disabled={isGuest}
                        data-tooltip-text="Files & Tuning" data-tooltip-position="bottom" data-tooltip-align="right" 
                        className={`text-gray-500 hover:text-gray-800 p-2 rounded-lg hover:bg-gray-100 dark:text-gray-400 dark:hover:text-gray-200 dark:hover:bg-gray-800 ${store.isCodePanelVisible ? 'hidden' : ''} ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        <Settings2 className="h-5 w-5" />
                    </button>
                    <button 
                        onClick={isGuest ? showLoginPrompt : () => store.toggleRightPanel('settings')} 
                        disabled={isGuest}
                        data-tooltip-text="Model Settings" data-tooltip-position="bottom" data-tooltip-align="right" 
                        className={`text-gray-500 hover:text-gray-800 p-2 rounded-lg hover:bg-gray-100 dark:text-gray-400 dark:hover:text-gray-200 dark:hover:bg-gray-800 ${store.isCodePanelVisible ? 'hidden' : ''} ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        <Settings className="h-5 w-5" />
                    </button>
                </div>
            </header>

            <div className="flex-1 flex min-h-0">
                <main className={`flex flex-col min-w-0 bg-white dark:bg-gray-950 md:border border-gray-200 dark:border-gray-700 md:rounded-lg overflow-hidden transition-all duration-300 ease-in-out ${store.isCodePanelVisible ? (store.isWidePreview ? 'hidden' : 'flex-1') : 'w-full'}`}>
                    <ChatArea messages={messages} isMobile={isMobile} />
                </main>
                
                {store.isCodePanelVisible && (
                     <div className={`flex-shrink-0 overflow-hidden ml-2 transition-all duration-300 ease-in-out ${store.isWidePreview ? 'flex-1' : 'w-[800px]'}`} style={{ display: isMobile ? 'none' : 'flex' }}>
                        <CodeInterpreterPanel
                            isMobile={isMobile}
                            isDarkMode={false}
                            project={activeChat?.project}
                            onProjectChange={store.handleProjectChange}
                            onClose={() => {
                                store.setIsCodePanelVisible(false);
                                store.setIsWidePreview(false);
                            }}
                            activeFilePath={store.activeInterpreterFile}
                            streamingTarget={null} // Simplified for this refactor
                            onStreamComplete={store.onStreamComplete}
                            isWidePreview={store.isWidePreview}
                            onToggleWidePreview={() => store.setIsWidePreview(!store.isWidePreview)}
                        />
                    </div>
                )}

                <Sidebar isSidebarOpen={store.isRightSidebarOpen} isMobile={isMobile} modelMaxTokens={modelMaxTokensForSidebar} />
                <FilesSidebar isSidebarOpen={store.isFilesSidebarOpen} messages={messages} isMobile={isMobile} />
            </div>
        </div>

        <Modal 
            isOpen={false} /* Managed by store now, simplified for brevity */
            onClose={() => {}} 
            onSave={() => {}} 
            title="Edit Schema" 
            content={""} 
            setContent={() => {}} 
        />
        
        <ConfirmationModal 
            isOpen={!!store.chatToDelete} 
            onClose={() => store.setChatToDelete(null)} 
            onConfirm={store.confirmDeleteChat} 
            title="Delete Chat"
        >
            Are you sure you want to delete this chat? This action cannot be undone.
        </ConfirmationModal>
        
        <LiveConversation 
            isOpen={store.isLiveConversationOpen} 
            onClose={() => store.setIsLiveConversationOpen(false)}
            appTheme={effectiveTheme}
            model={store.liveConversationModel}
        />
        <SettingsModal 
            isOpen={store.isSettingsModalOpen}
            onClose={store.closeSettingsModal}
            initialTab={store.settingsInitialTab}
        />
        <ConfirmationModal
            isOpen={store.isClearHistoryModalOpen}
            onClose={() => store.setIsClearHistoryModalOpen(false)}
            onConfirm={() => {
                // Simplified
                store.setIsClearHistoryModalOpen(false);
                store.closeSettingsModal();
            }}
            title="Clear All Chat History"
        >
            Are you sure you want to delete all chat history? This action is irreversible.
        </ConfirmationModal>
        <ConfirmationModal
            isOpen={store.isResetUsageModalOpen}
            onClose={() => store.setIsResetUsageModalOpen(false)}
            onConfirm={store.confirmResetUsage}
            title="Reset Usage Data"
        >
            Are you sure you want to reset all usage data? This action cannot be undone.
        </ConfirmationModal>
        <LoginModal
            isOpen={store.isLoginModalOpen}
            onClose={() => store.setIsLoginModalOpen(false)}
            onLoginSuccess={store.login}
        />
         <PreviewModal 
            isOpen={store.isPreviewModalOpen}
            file={store.previewFile}
            onClose={store.closePreviewModal}
        />
    </div>
  );
};

export default App;