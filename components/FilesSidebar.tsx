

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { FileText, Download, Image, Code, MoreVertical, Eye, Trash2, ChevronDown, CheckCircle, Clock, XCircle, ArrowLeft, UploadCloud, X, Plus, Link, Loader2, Video, Youtube, FileAudio, FileType } from 'lucide-react';
import { ChatMessage, Role, ChatSession, SourceSet, Model, SourceFile, Attachment, SourceType, SourceProcessingState } from '../types';
import { ConfirmationModal } from './ConfirmationModal';
//-FIX: The store is one directory up.
import { useAppStore } from '../store';
import * as vectorStoreService from '../services/vectorStoreService';

interface FilesSidebarProps {
  isSidebarOpen: boolean;
  isMobile: boolean;
}

type ActiveTab = 'files' | 'sources';

export const FilesSidebar: React.FC<FilesSidebarProps> = ({ isSidebarOpen, isMobile }) => {
  const { sourceSets, createSourceSet, updateSourceSet, deleteSourceSet, deleteAttachment, openPreviewModal, chatHistory, activeChatId } = useAppStore();
  const messages = useMemo(() => chatHistory.find(c => c.id === activeChatId)?.messages || [], [chatHistory, activeChatId]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('sources');
  
  const TabButton = ({ tabId, children }: { tabId: ActiveTab; children: React.ReactNode }) => (
    <button
        onClick={() => setActiveTab(tabId)}
        className={`px-4 py-2 text-sm font-medium rounded-md transition-colors w-1/2 ${
            activeTab === tabId
                ? 'bg-background shadow-sm text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
        }`}
    >
        {children}
    </button>
  );

  const FilesTabContent: React.FC = () => {
    const [activeMenu, setActiveMenu] = useState<string | null>(null);
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [fileToDelete, setFileToDelete] = useState<{ messageIndex: number, attachmentIndex: number, name: string } | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
          if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
            setActiveMenu(null);
          }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);
      
    const userUploads: (Attachment & { messageIndex: number; attachmentIndex: number; })[] = [];
    const generatedFiles: (Attachment & { type: 'image' | 'video' | 'code'; language?: string })[] = [];


    messages.forEach((msg, messageIndex) => {
        if (msg.role === Role.USER && msg.attachments) {
            msg.attachments.forEach((att, attachmentIndex) => userUploads.push({ messageIndex, attachmentIndex, ...att }));
        }
        if (msg.role === Role.MODEL && msg.attachments) {
            msg.attachments.forEach(att => {
                let type: 'image' | 'video' | 'code' = 'image';
                if (att.mimeType.startsWith('video/')) type = 'video';
                generatedFiles.push({ ...att, type });
            });
        }
    });

    const openConfirmModal = (messageIndex: number, attachmentIndex: number, name: string) => {
        setFileToDelete({ messageIndex, attachmentIndex, name });
        setIsConfirmModalOpen(true);
        setActiveMenu(null);
    };

    const handleConfirmDelete = () => {
        if (fileToDelete) {
            deleteAttachment(fileToDelete.messageIndex, fileToDelete.attachmentIndex);
        }
        setIsConfirmModalOpen(false);
        setFileToDelete(null);
    };
    
    const handleDownload = (dataUrl: string, name: string) => {
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setActiveMenu(null);
    };
    
    const getFileIcon = (mimeType: string) => {
        if (mimeType.startsWith('image/')) return <Image className="h-5 w-5 text-text-secondary" />;
        if (mimeType.startsWith('video/')) return <Video className="h-5 w-5 text-text-secondary" />;
        if (mimeType.startsWith('text/')) return <FileText className="h-5 w-5 text-text-secondary" />;
        return <FileText className="h-5 w-5 text-text-secondary" />;
    };

    if (userUploads.length === 0 && generatedFiles.length === 0) {
      return (
        <div className="text-center py-10">
          <FileText className="mx-auto h-12 w-12 text-text-secondary/50" />
          <h3 className="mt-2 text-sm font-medium text-text-primary">No files found</h3>
          <p className="mt-1 text-sm text-text-secondary">Files from your chat will appear here.</p>
        </div>
      );
    }
    
    return (
        <div className="space-y-6">
            {userUploads.length > 0 && (
                <div>
                    <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 px-1">User Uploads</h3>
                    <ul className="space-y-1">
                        {userUploads.map((file, index) => (
                            <li key={`user-${index}`} className="flex items-center justify-between p-2 rounded-lg hover:bg-interactive-hover">
                                <button onClick={() => openPreviewModal(file)} className="flex items-center gap-3 min-w-0 text-left flex-1">
                                    {getFileIcon(file.mimeType)}
                                    <span className="text-sm text-text-primary truncate" title={file.name}>{file.name}</span>
                                </button>
                                <div className="relative">
                                    <button onClick={() => setActiveMenu(`user-${index}`)} data-tooltip-text="Options" data-tooltip-position="left" className="p-1 text-text-secondary hover:text-text-primary rounded-full">
                                        <MoreVertical className="h-4 w-4" />
                                    </button>
                                    {activeMenu === `user-${index}` && (
                                        <div ref={menuRef} className="absolute right-0 mt-1 w-32 bg-background border border-border rounded-lg shadow-lg z-10">
                                            <button onClick={() => handleDownload(file.dataUrl, file.name)} className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover">
                                                <Download className="h-4 w-4"/> Download
                                            </button>
                                            <button onClick={() => openConfirmModal(file.messageIndex, file.attachmentIndex, file.name)} className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
                                                <Trash2 className="h-4 w-4"/> Delete
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            
            {generatedFiles.length > 0 && (
                <div>
                    <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 px-1">Generated Files</h3>
                     <ul className="space-y-1">
                        {generatedFiles.map((file, index) => (
                            <li key={`gen-${index}`} className="flex items-center justify-between p-2 rounded-lg hover:bg-interactive-hover">
                                <button onClick={() => openPreviewModal(file)} className="flex items-center gap-3 min-w-0 text-left flex-1">
                                    {getFileIcon(file.mimeType)}
                                    <span className="text-sm text-text-primary truncate" title={file.name}>{file.name}</span>
                                </button>
                                <div className="flex items-center gap-1">
                                    <button onClick={() => handleDownload(file.dataUrl, file.name)} data-tooltip-text="Download" data-tooltip-position="left" className="p-1 text-text-secondary hover:text-text-primary rounded-full">
                                        <Download className="h-4 w-4" />
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <ConfirmationModal
                isOpen={isConfirmModalOpen}
                onClose={() => setIsConfirmModalOpen(false)}
                onConfirm={handleConfirmDelete}
                title="Delete Attachment"
            >
                Are you sure you want to delete the file "{fileToDelete?.name}"? This will remove it from the chat message. This action cannot be undone.
            </ConfirmationModal>
        </div>
    );
  };
  
  const SourcesTabContent: React.FC = () => {
    type View = 'list' | 'form';
    const [view, setView] = useState<View>('list');
    const [editingSet, setEditingSet] = useState<SourceSet | null>(null);
    const [deletingSet, setDeletingSet] = useState<SourceSet | null>(null);

    const handleNew = () => {
        setEditingSet(null);
        setView('form');
    };

    const handleEdit = (sourceSet: SourceSet) => {
        setEditingSet(sourceSet);
        setView('form');
    };

    const handleSave = (config: Omit<SourceSet, 'id'>) => {
        if (editingSet) {
            updateSourceSet({ ...config, id: editingSet.id });
        } else {
            createSourceSet(config);
        }
        setView('list');
    };
    
    const handleDeleteConfirm = () => {
        if (deletingSet) {
            deleteSourceSet(deletingSet.id);
            setDeletingSet(null);
        }
    };

    if (view === 'form') {
      return (
        <SourceSetForm
          setToEdit={editingSet}
          onSave={handleSave}
          onBack={() => setView('list')}
        />
      );
    }
    
    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">My Sources</h3>
                <button onClick={handleNew} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-white bg-accent rounded-md hover:bg-accent-hover">
                    <Plus className="h-3 w-3" /> Create
                </button>
            </div>
            {sourceSets.length === 0 ? (
                <div className="text-center py-10 border-2 border-dashed border-border rounded-lg">
                    <h3 className="mt-2 text-sm font-medium text-text-primary">No sources yet</h3>
                    <p className="mt-1 text-sm text-text-secondary">Create a source set to get started.</p>
                </div>
            ) : (
                <ul className="space-y-2">
                    {sourceSets.map(s => (
                        <li key={s.id} className="group flex items-center justify-between p-2 rounded-lg hover:bg-interactive-hover">
                            <button onClick={() => handleEdit(s)} className="flex items-center gap-3 text-left flex-1 min-w-0">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-text-primary truncate">{s.displayName}</p>
                                    <p className="text-xs text-text-secondary">
                                        {s.sources.length} {s.sources.length === 1 ? 'source' : 'sources'}
                                    </p>
                                </div>
                            </button>
                            <button
                                onClick={() => setDeletingSet(s)}
                                data-tooltip-text="Delete Source Set"
                                data-tooltip-position="left"
                                className="p-1 text-text-secondary hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <ConfirmationModal
                isOpen={!!deletingSet}
                onClose={() => setDeletingSet(null)}
                onConfirm={handleDeleteConfirm}
                title="Delete Source Set"
            >
                Are you sure you want to delete "{deletingSet?.displayName}"? This will also remove all associated vectorized data. This action cannot be undone.
            </ConfirmationModal>
        </div>
    );
  };

  interface SourceSetFormProps {
    setToEdit: SourceSet | null;
    onSave: (config: Omit<SourceSet, 'id'>) => void;
    onBack: () => void;
  }

  const SourceSetForm: React.FC<SourceSetFormProps> = ({ setToEdit, onSave, onBack }) => {
    const [displayName, setDisplayName] = useState('');
    const [sources, setSources] = useState<SourceFile[]>([]);
    const [isAddMenuOpen, setAddMenuOpen] = useState(false);
    const [inputMode, setInputMode] = useState<SourceType | null>(null);
    const [inputValue, setInputValue] = useState('');
    const addMenuRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const textInputRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (inputMode && (textInputRef.current || textareaRef.current)) {
            (textInputRef.current || textareaRef.current)?.focus();
        }
    }, [inputMode]);

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
          setAddMenuOpen(false);
        }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (setToEdit) {
            setDisplayName(setToEdit.displayName);
            setSources(setToEdit.sources);
        } else {
            setDisplayName('');
            setSources([]);
        }
    }, [setToEdit]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({ displayName, sources });
    };

    const addSource = (type: SourceType, name: string, content: string, mimeType?: string) => {
      setSources(prev => [...prev, { id: `source-${Date.now()}`, type, name, content, mimeType }]);
    };
    
    const handleAddFromInput = () => {
        if (!inputValue.trim() || !inputMode) return;
        
        let name = inputValue;
        if (inputMode === SourceType.TEXT) {
            name = `Text Snippet - ${inputValue.substring(0, 20)}...`;
        }
        addSource(inputMode, name, inputValue);
        
        setInputMode(null);
        setInputValue('');
    };

    const handleFileAdd = (type: SourceType, accept: string) => {
      if(fileInputRef.current) {
        fileInputRef.current.accept = accept;
        fileInputRef.current.onchange = (e) => {
          const files = (e.target as HTMLInputElement).files;
          if (files) {
            Array.from(files).forEach(file => {
              const reader = new FileReader();
              reader.onload = (loadEvent) => {
                const dataUrl = loadEvent.target?.result as string;
                addSource(type, file.name, dataUrl, file.type);
              };
              reader.readAsDataURL(file);
            });
          }
        };
        fileInputRef.current.click();
      }
      setAddMenuOpen(false);
    };

    const handleUrlOrTextAdd = (type: SourceType) => {
      setInputMode(type);
      setAddMenuOpen(false);
    };

    const removeSource = (id: string) => {
        setSources(prev => prev.filter(s => s.id !== id));
        vectorStoreService.deleteChunksBySourceFileId(id);
    };
    
    const getSourceIcon = (type: SourceType) => {
        switch(type) {
            case SourceType.PDF: return <FileType className="h-5 w-5 text-red-500" />;
            case SourceType.AUDIO: return <FileAudio className="h-5 w-5 text-purple-500" />;
            case SourceType.URL: return <Link className="h-5 w-5 text-blue-500" />;
            case SourceType.YOUTUBE: return <Youtube className="h-5 w-5 text-red-600" />;
            case SourceType.TEXT: return <FileText className="h-5 w-5 text-text-secondary" />;
        }
    };
    
    const getInputPlaceholder = () => {
        switch(inputMode) {
            case SourceType.URL: return "https://example.com";
            case SourceType.YOUTUBE: return "https://www.youtube.com/watch?v=...";
            case SourceType.TEXT: return "Paste your text here...";
            default: return "";
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 h-full flex flex-col">
            <input type="file" ref={fileInputRef} className="hidden" multiple />
            <div>
                <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary mb-2">
                    <ArrowLeft className="h-4 w-4" /> Back to list
                </button>
                <h3 className="text-lg font-semibold text-text-primary">{setToEdit ? 'Edit Source Set' : 'Create Source Set'}</h3>
            </div>
            
            <div>
                <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 block">Name</label>
                <input type="text" value={displayName} onChange={e => setDisplayName(e.target.value)} required className="w-full p-2.5 border border-border rounded-lg text-sm text-text-primary bg-background" />
            </div>

            <div className="flex-1 flex flex-col min-h-0">
                 <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 block">Sources</label>
                 <div className="flex-1 border-2 border-dashed border-border rounded-lg p-2 flex flex-col">
                    {sources.length === 0 && !inputMode ? (
                        <div className="m-auto text-center text-sm text-text-secondary">
                            <p>Add knowledge sources like files, websites, and more.</p>
                        </div>
                    ) : (
                        <ul className="space-y-1 overflow-y-auto hover-scrollbar pr-1">
                            {sources.map(s => (
                                <li key={s.id} className="flex items-center justify-between p-2 bg-card rounded-md">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                        {getSourceIcon(s.type)}
                                        <div className="flex-1 min-w-0">
                                            <span className="text-sm text-text-primary truncate" title={s.name}>{s.name}</span>
                                            {s.processingState && s.processingState !== SourceProcessingState.PENDING && (
                                                <div className="text-xs flex items-center gap-1.5 mt-0.5">
                                                    {s.processingState === SourceProcessingState.READY && <CheckCircle className="h-3 w-3 text-green-500 flex-shrink-0" />}
                                                    {[SourceProcessingState.EXTRACTING, SourceProcessingState.CHUNKING, SourceProcessingState.EMBEDDING].includes(s.processingState) && <Loader2 className="h-3 w-3 animate-spin text-accent flex-shrink-0" />}
                                                    {s.processingState === SourceProcessingState.ERROR && <XCircle className="h-3 w-3 text-red-500 flex-shrink-0" />}
                                                    <span className="capitalize text-text-secondary truncate" title={s.errorMessage || s.processingState}>{s.errorMessage || s.processingState}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => removeSource(s.id)} className="p-0.5 text-text-secondary hover:text-red-500 flex-shrink-0">
                                        <X className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                     {inputMode && (
                        <div className="mt-auto pt-2">
                            {inputMode === SourceType.TEXT ? (
                                <textarea
                                    ref={textareaRef}
                                    value={inputValue}
                                    onChange={e => setInputValue(e.target.value)}
                                    placeholder={getInputPlaceholder()}
                                    rows={3}
                                    className="w-full p-2 border border-border rounded-lg text-sm bg-background mb-2"
                                />
                            ) : (
                                <input
                                    ref={textInputRef}
                                    type="url"
                                    value={inputValue}
                                    onChange={e => setInputValue(e.target.value)}
                                    placeholder={getInputPlaceholder()}
                                    className="w-full p-2 border border-border rounded-lg text-sm bg-background mb-2"
                                />
                            )}
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setInputMode(null)} className="px-3 py-1 text-sm text-text-primary bg-interactive-hover rounded-md">Cancel</button>
                                <button type="button" onClick={handleAddFromInput} className="px-3 py-1 text-sm text-white bg-accent rounded-md">Add</button>
                            </div>
                        </div>
                    )}
                 </div>
            </div>
            
            <div className="relative" ref={addMenuRef}>
              <button type="button" onClick={() => setAddMenuOpen(p => !p)} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover">
                  <Plus className="h-4 w-4" /> Add Source
              </button>
              {isAddMenuOpen && (
                <div className="absolute bottom-full left-0 w-full mb-2 bg-background border border-border rounded-lg shadow-lg z-10 p-2 space-y-1">
                  <button type="button" onClick={() => handleFileAdd(SourceType.PDF, 'application/pdf')} className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover rounded-md">
                      <FileType className="h-5 w-5 text-red-500" /> PDF
                  </button>
                   <button type="button" onClick={() => handleFileAdd(SourceType.AUDIO, 'audio/*')} className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover rounded-md">
                      <FileAudio className="h-5 w-5 text-purple-500" /> Audio
                  </button>
                  <button type="button" onClick={() => handleUrlOrTextAdd(SourceType.URL)} className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover rounded-md">
                      <Link className="h-5 w-5 text-blue-500" /> Website / URL
                  </button>
                   <button type="button" onClick={() => handleUrlOrTextAdd(SourceType.YOUTUBE)} className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover rounded-md">
                      <Youtube className="h-5 w-5 text-red-600" /> YouTube
                  </button>
                   <button type="button" onClick={() => handleUrlOrTextAdd(SourceType.TEXT)} className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm text-text-primary hover:bg-interactive-hover rounded-md">
                      <FileText className="h-5 w-5 text-text-secondary" /> Text
                  </button>
                </div>
              )}
            </div>
            
            <div className="pt-2 border-t border-border flex justify-end">
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50" disabled={displayName.trim().length === 0 || sources.length === 0}>
                    {setToEdit ? 'Save Changes' : 'Create'}
                </button>
            </div>
        </form>
    );
  };


  return (
    <aside className={`
      bg-background flex-shrink-0 overflow-hidden
      ${ isMobile
        ? `fixed top-14 bottom-0 right-0 z-30 w-[320px] border-l border-border transition-transform duration-300 ease-in-out ${isSidebarOpen ? 'translate-x-0 shadow-lg' : 'translate-x-full'}`
        : `border-border rounded-lg transition-all duration-300 ease-in-out ${isSidebarOpen ? 'w-[320px] border ml-4' : 'w-0 border-none'}`
      }
    `}>
      <div className={`
        p-4 w-[320px] transition-opacity duration-150 ease-in-out h-full flex flex-col
        ${isSidebarOpen ? 'opacity-100' : 'opacity-0'}
      `}>
          <div className="p-1 bg-card rounded-lg flex mb-4 flex-shrink-0">
              <TabButton tabId="sources">Sources</TabButton>
              <TabButton tabId="files">Files</TabButton>
          </div>
          <div className="flex-1 overflow-y-auto hover-scrollbar [scrollbar-gutter:stable]">
            {activeTab === 'files' ? <FilesTabContent /> : <SourcesTabContent />}
          </div>
      </div>
    </aside>
  );
};