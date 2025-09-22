import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Sun, Moon, Monitor, User, Key, Database, Info, Trash2, Download, ChevronDown, LogOut, DollarSign, Eye, EyeOff } from 'lucide-react';
import { LiveConversationModel, User as CurrentUser, Model } from '../types';
//-FIX: The store is one directory up.
import { useAppStore } from '../store';

type Theme = 'light' | 'dark' | 'system';

interface SettingsPanelProps {
  onClose: () => void;
  initialTab?: string;
}

const CustomDropdown: React.FC<{
  label: string;
  options: { value: string; label: string }[];
  selectedValue: string;
  onSelect: (value: string) => void;
}> = ({ label, options, selectedValue, onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const selectedLabel = options.find(opt => opt.value === selectedValue)?.label || selectedValue;

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="text-sm font-medium text-text-primary mb-2 block">{label}</label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-2.5 border border-border rounded-lg text-sm text-left text-text-primary bg-background focus:outline-none focus:ring-2 focus:ring-accent"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown className={`h-4 w-4 text-text-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && (
        <div className="absolute z-10 top-full mt-1 w-full bg-card border border-border rounded-lg shadow-lg max-h-60 overflow-y-auto hover-scrollbar" role="listbox">
          {options.map(option => (
            <div
              key={option.value}
              onClick={() => { onSelect(option.value); setIsOpen(false); }}
              className="px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover cursor-pointer truncate"
              role="option"
              aria-selected={option.value === selectedValue}
            >
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ onClose, initialTab = 'general' }) => {
  const {
      theme,
      setTheme,
      setIsClearHistoryModalOpen,
      liveConversationModel,
      setLiveConversationModel,
      currentUser,
      logout,
      usageStats,
      setIsResetUsageModalOpen,
      sourceSets,
      exportHistory,
      userApiKey,
      setUserApiKey,
  } = useAppStore();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [apiKeyInput, setApiKeyInput] = useState(userApiKey || '');
  const [isKeyVisible, setIsKeyVisible] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  
  const modelNameMap = useMemo(() => {
    const map: Record<string, string> = {
      [Model.GEMINI_2_5_PRO]: 'Gemini 2.5 Pro',
      [Model.GEMINI_2_5_FLASH]: 'Gemini 2.5 Flash',
      [Model.GEMINI_2_5_FLASH_LITE]: 'Gemini 2.5 Flash-Lite',
      [Model.GEMINI_2_0_FLASH]: 'Gemini 2.0 Flash',
      [Model.GEMINI_2_0_FLASH_LITE]: 'Gemini 2.0 Flash-Lite',
      [Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW]: 'Flash 2.5 Image Preview',
      [Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW]: 'Flash 2.0 Image Preview',
      [Model.IMAGEN_4_0_GENERATE_001]: 'Imagen 4',
      [Model.IMAGEN_4_0_ULTRA_GENERATE_001]: 'Imagen 4 Ultra',
      [Model.IMAGEN_4_0_FAST_GENERATE_001]: 'Imagen 4 Fast',
      [Model.IMAGEN_3_0_GENERATE_002]: 'Imagen 3',
      [Model.VEO_3_0_GENERATE_PREVIEW]: 'Veo 3 Preview',
      [Model.VEO_3_0_FAST_GENERATE_PREVIEW]: 'Veo 3 Fast Preview',
      [Model.VEO_2_0_GENERATE_001]: 'Veo 2',
      [Model.GEMMA_3N_E2B]: 'Gemma 3n E2B',
      [Model.GEMMA_3N_E4B]: 'Gemma 3n E4B',
      [Model.GEMMA_3_1B]: 'Gemma 3 1B',
      [Model.GEMMA_3_4B]: 'Gemma 3 4B',
      [Model.GEMMA_3_12B]: 'Gemma 3 12B',
      [Model.GEMMA_3_27B]: 'Gemma 3 27B',
    };
    sourceSets.forEach(s => {
        map[`sourceset-${s.id}`] = `[Custom] ${s.displayName}`;
    });
    return map;
  }, [sourceSets]);

  useEffect(() => {
    setActiveTab(initialTab);
    setApiKeyInput(userApiKey || '');
    setSaveMessage('');
  }, [initialTab, userApiKey]);
  
  const handleSaveKey = () => {
    setUserApiKey(apiKeyInput.trim() || null);
    setSaveMessage('API Key saved!');
    setTimeout(() => setSaveMessage(''), 2000);
  };

  const handleClearKey = () => {
      setApiKeyInput('');
      setUserApiKey(null);
      setSaveMessage('API Key cleared!');
      setTimeout(() => setSaveMessage(''), 2000);
  };


  const NavItem = ({ id, label, Icon }: { id: string; label: string; Icon: React.ElementType }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex items-center w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
        activeTab === id
          ? 'bg-card text-text-primary'
          : 'text-text-secondary hover:bg-interactive-hover hover:text-text-primary'
      }`}
    >
      <Icon className="h-4 w-4 mr-3" />
      <span>{label}</span>
    </button>
  );

  const ThemeButton = ({ value, label, Icon }: { value: Theme; label: string; Icon: React.ElementType }) => (
    <button
      onClick={() => setTheme(value)}
      className={`flex-1 p-2 rounded-lg border-2 transition-colors ${
        theme === value
          ? 'border-accent bg-accent/10'
          : 'border-border hover:bg-interactive-hover'
      }`}
    >
      <div className="flex flex-col items-center">
        <Icon className="h-6 w-6 mb-1 text-text-primary" />
        <span className="text-sm font-medium text-text-primary">{label}</span>
      </div>
    </button>
  );
  
  const liveConversationModelOptions = [
    { value: LiveConversationModel.GEMINI_LIVE_2_5_FLASH_PREVIEW, label: 'Gemini Live 2.5 Flash Preview' },
    { value: LiveConversationModel.GEMINI_2_5_FLASH_NATIVE_AUDIO, label: 'Gemini 2.5 Flash (Native Audio)' },
    { value: LiveConversationModel.GEMINI_2_5_FLASH_EXP_NATIVE_AUDIO_THINKING, label: 'Gemini 2.5 Flash Exp (Native Audio, Thinking)' },
    { value: LiveConversationModel.GEMINI_2_0_FLASH_LIVE_001, label: 'Gemini 2.0 Flash Live' },
  ];

  return (
    <div className="h-full w-full flex flex-col">
        <header className="flex items-center justify-between p-4 border-b border-border flex-shrink-0">
            <h1 id="settings-panel-title" className="text-xl font-semibold text-text-primary">Settings</h1>
            <button onClick={onClose} className="text-text-secondary hover:text-text-primary p-1 rounded-full hover:bg-interactive-hover" aria-label="Close settings">
                <X className="h-5 w-5" />
            </button>
        </header>
        <div className="flex-1 flex overflow-hidden">
            {/* Left Navigation */}
            <div className="w-1/3 max-w-xs bg-card/50 p-4 border-r border-border overflow-y-auto hover-scrollbar">
                <nav className="space-y-2">
                    <NavItem id="general" label="General" Icon={Sun} />
                    <NavItem id="account" label="Account & API" Icon={User} />
                    <NavItem id="data" label="Data & Privacy" Icon={Database} />
                    <NavItem id="usage" label="Usage" Icon={DollarSign} />
                    <NavItem id="about" label="About" Icon={Info} />
                </nav>
            </div>

            {/* Right Content */}
            <div className="flex-1 overflow-y-auto hover-scrollbar">
                <div className="p-8 max-w-3xl mx-auto">
                    {activeTab === 'general' && (
                    <div>
                        <h3 className="text-xl font-bold text-text-primary mb-6">General</h3>
                        <div className="space-y-6">
                        <div>
                            <label className="text-sm font-medium text-text-primary mb-2 block">Theme</label>
                            <div className="flex gap-4">
                            <ThemeButton value="light" label="Light" Icon={Sun} />
                            <ThemeButton value="dark" label="Dark" Icon={Moon} />
                            <ThemeButton value="system" label="System" Icon={Monitor} />
                            </div>
                        </div>
                        <CustomDropdown
                            label="Voice Model"
                            options={liveConversationModelOptions}
                            selectedValue={liveConversationModel}
                            onSelect={(val) => setLiveConversationModel(val as LiveConversationModel)}
                            />
                        </div>
                    </div>
                    )}
                    {activeTab === 'account' && (
                    <div>
                        <h3 className="text-xl font-bold text-text-primary mb-6">Account & API</h3>
                        <div className="space-y-4 text-sm">
                            {currentUser ? (
                                <>
                                    <div className="flex justify-between items-center p-3 bg-card rounded-lg">
                                        <span className="font-medium text-text-secondary">Signed in as</span>
                                        <span className="font-semibold text-text-primary">{currentUser.username}</span>
                                    </div>
                                    <div className="flex justify-between items-center p-3 bg-card rounded-lg">
                                        <span className="font-medium text-text-secondary">Email</span>
                                        <span className="text-text-primary">{currentUser.email}</span>
                                    </div>
                                </>
                            ) : (
                                <div className="p-3 bg-card rounded-lg text-center">
                                    <span className="text-text-secondary">You are not signed in.</span>
                                </div>
                            )}
                            
                            <div className="mt-6 pt-6 border-t border-border">
                                <h4 className="font-semibold text-text-primary mb-2 text-base">API Key Management</h4>
                                <p className="text-sm text-text-secondary mt-1 mb-3">
                                    Provide your own Gemini API Key to use the application. 
                                    <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline ml-1">Get your key here.</a>
                                </p>
                                <div className="relative">
                                    <input
                                        type={isKeyVisible ? 'text' : 'password'}
                                        value={apiKeyInput}
                                        onChange={(e) => setApiKeyInput(e.target.value)}
                                        placeholder="Enter your Gemini API Key"
                                        className="w-full p-2.5 pr-10 border border-border rounded-lg text-sm text-text-primary bg-background focus:outline-none focus:ring-2 focus:ring-accent font-mono"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setIsKeyVisible(!isKeyVisible)}
                                        className="absolute inset-y-0 right-0 px-3 flex items-center text-text-secondary"
                                    >
                                        {isKeyVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                                <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-2 px-1">
                                    <b>Warning:</b> Your API key is stored locally in your browser. Do not use this on a shared computer.
                                </p>
                                <div className="flex items-center justify-between mt-3">
                                    <div>
                                        <button onClick={handleSaveKey} className="px-3 py-1.5 text-sm font-medium text-white bg-accent rounded-md hover:bg-accent-hover">Save Key</button>
                                        <button onClick={handleClearKey} className="px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-interactive-hover rounded-md ml-2">Clear</button>
                                    </div>
                                    <span className="text-sm text-green-600 dark:text-green-400 transition-opacity duration-300">{saveMessage}</span>
                                </div>
                            </div>

                            {currentUser && (
                                <div className="mt-6 pt-6 border-t border-border">
                                    <button onClick={logout} className="w-full px-3 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 flex items-center justify-center gap-2">
                                        <LogOut className="h-4 w-4" />
                                        Logout
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                    )}
                    {activeTab === 'data' && (
                    <div>
                        <h3 className="text-xl font-bold text-text-primary mb-6">Data & Privacy</h3>
                        <div className="space-y-4">
                        <div className="p-4 border border-border rounded-lg">
                            <h4 className="font-semibold text-text-primary">Export Chat History</h4>
                            <p className="text-sm text-text-secondary mt-1 mb-3">Download all your conversations as a JSON file.</p>
                            <button onClick={exportHistory} className="px-3 py-1.5 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover flex items-center gap-2">
                                <Download className="h-4 w-4" />
                                Export
                            </button>
                        </div>
                        <div className="p-4 border border-red-300 dark:border-red-700/60 rounded-lg bg-red-50/50 dark:bg-red-900/20">
                            <h4 className="font-semibold text-red-800 dark:text-red-200">Clear Chat History</h4>
                            <p className="text-sm text-red-600 dark:text-red-300/80 mt-1 mb-3">Permanently delete all of your chat history. This action cannot be undone.</p>
                            <button onClick={() => setIsClearHistoryModalOpen(true)} className="px-3 py-1.5 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 flex items-center gap-2">
                                <Trash2 className="h-4 w-4" />
                                Clear All Data
                            </button>
                        </div>
                        </div>
                    </div>
                    )}
                    {activeTab === 'usage' && (
                    <div>
                        <h3 className="text-xl font-bold text-text-primary mb-2">Usage</h3>
                        <p className="text-sm text-text-secondary mb-6">
                        Estimated costs based on your usage. Prices may not be final. Video costs are estimated assuming a 10-second duration.
                        </p>
                        
                        <div className="mb-6 p-4 bg-card rounded-lg">
                        <p className="text-sm text-text-secondary">Total Estimated Cost</p>
                        <p className="text-3xl font-bold text-text-primary">${usageStats.totalCost.toFixed(6)}</p>
                        </div>

                        <div className="space-y-4">
                            <h4 className="font-semibold text-text-primary">Cost Breakdown by Model</h4>
                            <div className="border border-border rounded-lg overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-card/50">
                                            <tr>
                                                <th className="px-4 py-2 font-medium text-text-secondary">Model</th>
                                                <th className="px-4 py-2 font-medium text-text-secondary text-right">Input Tokens</th>
                                                <th className="px-4 py-2 font-medium text-text-secondary text-right">Output Tokens</th>
                                                <th className="px-4 py-2 font-medium text-text-secondary text-right">Images/Videos</th>
                                                <th className="px-4 py-2 font-medium text-text-secondary text-right">Est. Cost</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {Object.entries(usageStats.breakdown).length > 0 ? Object.entries(usageStats.breakdown).map(([modelId, data]: [string, any]) => (
                                                <tr key={modelId}>
                                                    <td className="px-4 py-2 font-medium text-text-primary">{modelNameMap[modelId] || modelId}</td>
                                                    <td className="px-4 py-2 text-text-secondary text-right">{data.inputTokens.toLocaleString()}</td>
                                                    <td className="px-4 py-2 text-text-secondary text-right">{data.outputTokens.toLocaleString()}</td>
                                                    <td className="px-4 py-2 text-text-secondary text-right">{(data.images + data.videos).toLocaleString()}</td>
                                                    <td className="px-4 py-2 text-text-secondary text-right">${data.cost.toFixed(6)}</td>
                                                </tr>
                                            )) : (
                                                <tr>
                                                    <td colSpan={5} className="px-4 py-4 text-center text-text-secondary">No usage data recorded yet.</td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                            <div className="mt-6 pt-4 border-t border-border">
                                <button onClick={() => setIsResetUsageModalOpen(true)} className="w-full sm:w-auto px-3 py-1.5 text-sm font-medium text-red-600 dark:text-red-500 bg-red-50 dark:bg-red-900/20 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 flex items-center justify-center gap-2">
                                    <Trash2 className="h-4 w-4" />
                                    Reset Usage Data
                                </button>
                            </div>
                        </div>
                    </div>
                    )}
                    {activeTab === 'about' && (
                    <div>
                        <h3 className="text-xl font-bold text-text-primary mb-6">About</h3>
                        <div className="space-y-4 text-sm">
                            <div className="flex justify-between items-center p-3 bg-card rounded-lg">
                                <span className="font-medium text-text-secondary">App Version</span>
                                <span className="text-text-primary">1.0.0</span>
                            </div>
                            <div className="p-3 bg-card rounded-lg">
                                <span className="font-medium text-text-secondary block mb-2">Helpful Links</span>
                                <ul className="space-y-1">
                                    <li><a href="https://ai.google.dev/docs" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Gemini API Documentation</a></li>
                                    <li><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Privacy Policy</a></li>
                                    <li><a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Terms of Service</a></li>
                                </ul>
                            </div>
                        </div>
                    </div>
                    )}
                </div>
            </div>
        </div>
    </div>
  );
};