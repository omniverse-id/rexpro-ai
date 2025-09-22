import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChatMessage, Role, Attachment, Project, Model } from '../types';
import { ArrowUp, Copy, Check, Paperclip, X, ChevronDown, SquareCode, Settings2, Microscope, Image, Video, Square, AudioLines, Mic, Download, Loader2, FileText, TerminalSquare, ChevronUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { coldarkCold, coldarkDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import ProjectFileCard from './ProjectFileCard';
import { transcribeAudio } from '../services/geminiService';
//-FIX: The store is one directory up.
import { useAppStore } from '../store';


interface ChatAreaProps {
  messages: ChatMessage[];
  isMobile: boolean;
}

const showLoginPrompt = () => alert("Please login for more feature & models");

const LoadingDots: React.FC = () => (
  <div className="flex items-center space-x-1">
    <span className="w-2 h-2 bg-text-secondary rounded-full dot-1"></span>
    <span className="w-2 h-2 bg-text-secondary rounded-full dot-2"></span>
    <span className="w-2 h-2 bg-text-secondary rounded-full dot-3"></span>
  </div>
);

const WelcomeState: React.FC = () => {
  const title = "How can I help you today?";

  return (
    <div className="h-full flex flex-col justify-center items-center text-center p-6">
      <div className="max-w-md">
        <h1 className="text-3xl font-semibold text-text-primary mb-4">{title}</h1>
      </div>
    </div>
  );
};

interface ReasoningCardProps {
  reasoningText: string;
  isExpanded: boolean;
  onToggle: () => void;
  markdownComponents: { [key: string]: React.ElementType };
}

const ReasoningCard: React.FC<ReasoningCardProps> = ({ reasoningText, isExpanded, onToggle, markdownComponents }) => {
    return (
        <div className="mb-4 bg-card rounded-lg overflow-hidden">
            <button onClick={onToggle} className="w-full px-4 py-3 text-left flex justify-between items-center">
                <div className="flex flex-col text-left">
                  <span className="text-xs text-text-secondary">Thinking</span>
                  <span className="font-semibold text-text-primary mt-1">Show thought process</span>
                </div>
                <ChevronDown className={`h-4 w-4 text-text-secondary transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
            </button>
            {isExpanded && (
                <div className="markdown-body px-4 pb-3 text-text-primary leading-relaxed border-t border-border/50 pt-3">
                     <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]} components={markdownComponents}>
                        {reasoningText}
                    </ReactMarkdown>
                </div>
            )}
        </div>
    );
};


const CodeBlock: React.FC<any> = ({ node, inline, className, children }) => {
    const [isDarkMode, setIsDarkMode] = useState(false);
    useEffect(() => {
        const matcher = window.matchMedia('(prefers-color-scheme: dark)');
        setIsDarkMode(matcher.matches);
        const onChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);
        matcher.addEventListener('change', onChange);
        return () => matcher.removeEventListener('change', onChange);
    }, []);

    const [copied, setCopied] = useState(false);
    const codeString = String(children).replace(/\n$/, '');
    const isSingleLineBlock = !inline && !codeString.includes('\n');
    
    const match = /language-(\w+)/.exec(className || '');
    const language = match ? match[1] : 'text';
  
    const handleCodeCopy = () => {
      navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };
    
    if (inline || isSingleLineBlock) {
      return (
        <code className="bg-card text-text-primary rounded-md px-1.5 py-0.5 font-mono text-sm">
          {children}
        </code>
      );
    }
  
    return (
      <div className="my-4 rounded-lg border border-border overflow-hidden font-sans bg-card">
        <div className="flex justify-between items-center bg-interactive-hover px-4 py-1.5 border-b border-border">
          <span className="text-xs text-text-secondary font-semibold">
            {language.toUpperCase()}
          </span>
          <button
            onClick={handleCodeCopy}
            aria-label="Copy code"
            data-tooltip-text="Copy"
            data-tooltip-position="top"
            className="p-1 text-text-secondary rounded-md hover:bg-border hover:text-text-primary transition-colors"
          >
            {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
        <SyntaxHighlighter
          style={isDarkMode ? coldarkDark : coldarkCold}
          language={language}
          PreTag="div"
          customStyle={{ padding: '1rem', margin: 0, overflowX: 'auto', backgroundColor: 'transparent', fontSize: '0.875rem' }}
        >
          {codeString}
        </SyntaxHighlighter>
      </div>
    );
  };

interface CodeExecutionCardProps {
    title: string;
    code?: string;
    output?: string;
}

const CodeExecutionCard: React.FC<CodeExecutionCardProps> = ({ title, code, output }) => {
    const [copied, setCopied] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const contentToCopy = code || output || '';

    const handleCopy = () => {
        navigator.clipboard.writeText(contentToCopy);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    
    const handleDownload = () => {
      const blob = new Blob([contentToCopy], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = title.toLowerCase().replace(/\s+/g, '_') + '.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    return (
        <div className="my-4 rounded-lg border border-border overflow-hidden bg-card">
            <div className="flex justify-between items-center px-4 py-2">
                <div className="flex items-center gap-3 text-sm font-medium text-text-primary">
                    <span className="font-mono text-text-secondary">&lt;/&gt;</span>
                    <span>{title}</span>
                </div>
                <div className="flex items-center gap-1 text-text-secondary">
                    <button onClick={handleDownload} className="p-1.5 hover:bg-interactive-hover rounded-md" data-tooltip-text="Download" data-tooltip-position="top"><Download className="h-4 w-4" /></button>
                    <button onClick={handleCopy} className="p-1.5 hover:bg-interactive-hover rounded-md" data-tooltip-text="Copy" data-tooltip-position="top">
                        {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                    <button onClick={() => setIsCollapsed(!isCollapsed)} className="p-1.5 hover:bg-interactive-hover rounded-md" data-tooltip-text={isCollapsed ? "Expand" : "Collapse"} data-tooltip-position="top">
                       {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                    </button>
                </div>
            </div>
            {!isCollapsed && (
              <div className="border-t border-border">
                  {code && (
                      <div className="font-sans bg-card">
                          <SyntaxHighlighter
                              style={document.documentElement.classList.contains('dark') ? coldarkDark : coldarkCold}
                              language="python"
                              PreTag="div"
                              customStyle={{ padding: '1rem', margin: 0, overflowX: 'auto', backgroundColor: 'transparent', fontSize: '0.875rem' }}
                          >
                              {code.replace(/\n$/, '')}
                          </SyntaxHighlighter>
                      </div>
                  )}
                  {output && (
                       <pre className="text-sm text-text-secondary bg-interactive-hover p-4 overflow-x-auto whitespace-pre-wrap font-mono">
                          {output}
                      </pre>
                  )}
              </div>
            )}
        </div>
    );
};


interface ChatLogProps {
  messages: ChatMessage[];
  isLoading: boolean;
  onOpenProjectVersion: (project: Project) => void;
  onOpenFilePreview: (file: Attachment) => void;
}

const ChatLog: React.FC<ChatLogProps> = ({ messages, isLoading, onOpenProjectVersion, onOpenFilePreview }) => {
  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const [copiedMessageIndex, setCopiedMessageIndex] = useState<number | null>(null);
  const [expandedReasoning, setExpandedReasoning] = useState<{ [key: number]: boolean }>({});

  const toggleReasoning = (index: number) => {
    setExpandedReasoning(prev => ({ ...prev, [index]: !prev[index] }));
  };

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCopy = (content: string, index: number) => {
    navigator.clipboard.writeText(content);
    setCopiedMessageIndex(index);
    setTimeout(() => {
      setCopiedMessageIndex(null);
    }, 2000);
  };

  const markdownComponents: { [key: string]: React.ElementType } = {
    h1: ({node, level, ...props}) => <h1 className="text-2xl font-bold mb-4 mt-5 border-b border-border pb-2" {...props} />,
    h2: ({node, level, ...props}) => <h2 className="text-xl font-bold mb-3 mt-4 border-b border-border pb-1.5" {...props} />,
    h3: ({node, level, ...props}) => <h3 className="text-lg font-bold mb-2 mt-3" {...props} />,
    ul: ({node, ordered, depth, ...props}) => <ul className="list-disc list-outside ml-6 mb-4 space-y-2" {...props} />,
    ol: ({node, ordered, depth, start, ...props}) => <ol className="list-decimal list-outside ml-6 mb-4 space-y-2" {...props} />,
    li: ({node, checked, index, ordered, ...props}) => <li className="mb-1" {...props} />,
    p: ({node, ...props}) => <p className="mb-4" {...props} />,
    code: CodeBlock,
    blockquote: ({node, ...props}) => <blockquote className="border-l-4 border-border pl-4 my-4 italic text-text-secondary" {...props} />,
    table: ({node, ...props}) => <div className="overflow-x-auto my-4 border border-border rounded-lg"><table className="w-full text-sm" {...props} /></div>,
    thead: ({node, ...props}) => <thead className="bg-card" {...props} />,
    tr: ({node, isHeader, ...props}) => <tr className="border-b border-border last:border-b-0" {...props} />,
    th: ({node, isHeader, style, ...props}) => <th className="px-4 py-2 text-left font-semibold text-text-primary" {...props} />,
    td: ({node, isHeader, style, ...props}) => <td className="px-4 py-2 text-text-primary" {...props} />,
    img: ({node, ...props}) => <img className="max-w-md rounded-lg my-4" {...props} />,
  };

  return (
    <div className="py-6 pl-[22px] pr-3">
      <div className="max-w-4xl mx-auto space-y-8">
        {messages.map((msg, index) => {
          const isLastMessage = index === messages.length - 1;
          
          if (msg.role === Role.TOOL) {
            return (
              <div key={index}>
                {msg.toolOutput && (
                    <CodeExecutionCard
                        title="Code execution result"
                        output={msg.toolOutput}
                    />
                )}
              </div>
            );
          }

          if (msg.role === Role.MODEL) {
            const hasAttachments = msg.attachments && msg.attachments.length > 0;
            const hasImageAttachment = hasAttachments && msg.attachments!.some(att => att.mimeType.startsWith('image/'));
            
            return (
                <div key={index}>
                    {msg.codeToExecute && (
                        <CodeExecutionCard
                            title="Executable code"
                            code={msg.codeToExecute}
                        />
                    )}

                    {msg.reasoning && msg.reasoning.trim() && (
                      <ReasoningCard
                        reasoningText={msg.reasoning}
                        isExpanded={!!expandedReasoning[index]}
                        onToggle={() => toggleReasoning(index)}
                        markdownComponents={markdownComponents}
                      />
                    )}

                    {isLastMessage && isLoading && msg.isThinking && !msg.content.trim() ? (
                        <div className="flex items-center p-3">
                            <LoadingDots />
                        </div>
                    ) : msg.content.trim() !== '' ? (
                        <div className="markdown-body w-full text-text-primary leading-relaxed">
                            <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]} components={markdownComponents}>
                                {msg.content}
                            </ReactMarkdown>
                        </div>
                    ) : null}


                    {hasAttachments && (
                        <div className="mt-4 flex flex-wrap gap-4">
                            {msg.attachments!.map((att, attIndex) => (
                                <div key={attIndex} className="relative group max-w-sm">
                                  <button onClick={() => onOpenFilePreview(att)} className="block w-full h-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 rounded-lg">
                                    {att.mimeType.startsWith('image/') && (
                                      <img src={att.dataUrl} alt={att.name} className="max-h-96 rounded-lg object-contain border border-border" />
                                    )}
                                    {att.mimeType.startsWith('video/') && (
                                      <video src={att.dataUrl} controls autoPlay muted loop className="max-h-96 rounded-lg object-contain border border-border" />
                                    )}
                                  </button>
                                  <a 
                                      href={att.dataUrl} 
                                      download={att.name}
                                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center gap-2 px-3 py-1.5 bg-black/60 text-white rounded-md text-sm hover:bg-black/80 backdrop-blur-sm"
                                      aria-label={`Download ${att.name}`}
                                      data-tooltip-text="Download"
                                      data-tooltip-position="top"
                                  >
                                     <Download className="h-4 w-4" />
                                  </a>
                                </div>
                            ))}
                        </div>
                    )}
                    
                    {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-border">
                            <h4 className="text-sm font-semibold text-text-secondary mb-2 flex items-center gap-2">
                                <FileText className="w-4 h-4"/>
                                Cited Sources
                            </h4>
                            <div className="flex flex-wrap gap-2">
                                {msg.citations.map((citation, i) => (
                                    <span
                                        key={i}
                                        className="text-xs bg-card text-text-primary px-2.5 py-1.5 rounded-full"
                                        title={citation.sourceName}
                                    >
                                       {citation.sourceName}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {msg.groundingChunks && msg.groundingChunks.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-border">
                            <h4 className="text-sm font-semibold text-text-secondary mb-2 flex items-center gap-2">
                                <img src="https://www.google.com/favicon.ico" alt="Google icon" className="w-4 h-4"/>
                                Sources
                            </h4>
                            <div className="flex flex-wrap gap-2">
                                {msg.groundingChunks.map((chunk: any, i: number) => (
                                    <a
                                        key={i}
                                        href={chunk.web.uri}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs bg-card text-accent px-2.5 py-1.5 rounded-full hover:bg-interactive-hover transition-colors block max-w-xs truncate"
                                        title={chunk.web.title || chunk.web.uri}
                                    >
                                       {chunk.web.title || new URL(chunk.web.uri).hostname}
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {msg.projectFilesUpdate && msg.project && (
                      <ProjectFileCard project={msg.project} onOpen={() => onOpenProjectVersion(msg.project!)} />
                    )}

                    {!(isLoading && isLastMessage) && msg.content && !msg.projectFilesUpdate && !hasImageAttachment && (
                        <div className="mt-2 flex items-center gap-2">
                            <button
                                onClick={() => handleCopy(msg.content, index)}
                                className="text-text-secondary hover:text-text-primary p-1 rounded-full hover:bg-interactive-hover transition-colors"
                                aria-label="Copy response"
                                data-tooltip-text="Copy"
                                data-tooltip-position="top"
                            >
                                {copiedMessageIndex === index ? <Check className="h-5 w-5 text-green-500" /> : <Copy className="h-5 w-5" />}
                            </button>
                        </div>
                    )}
                </div>
            );
          }
          
          return (
            <div key={index} className="flex justify-end">
              <div className="rounded-xl rounded-tr-[0.15rem] px-4 py-3 max-w-[80%] bg-card text-text-primary">
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {msg.attachments.map((file, fileIndex) => (
                      <div key={fileIndex} className="relative">
                        <button onClick={() => onOpenFilePreview(file)} className="block w-full h-full text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 rounded-lg">
                          {file.mimeType.startsWith('image/') ? (
                            <img src={file.dataUrl} alt={file.name} className="max-w-xs max-h-48 rounded-lg object-contain" />
                          ) : (
                            <div className="p-2 bg-interactive-hover rounded-lg text-xs">
                              {file.name}
                            </div>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {msg.content && <div className="whitespace-pre-wrap">{msg.content}</div>}
              </div>
            </div>
          );
        })}
        <div ref={endOfMessagesRef} />
      </div>
    </div>
  );
};

export const ChatArea: React.FC<ChatAreaProps> = ({ messages, isMobile }) => {
  const store = useAppStore();
  const isGuest = !store.currentUser;

  const [input, setInput] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<Attachment[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const [isToolsBottomSheetOpen, setIsToolsBottomSheetOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [isStreamingText, setIsStreamingText] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const activeBaseModel = useMemo<Model>(() => {
    const selected = store.selectedModel;
    if (selected.startsWith('sourceset-')) {
        return Model.GEMINI_2_5_FLASH;
    }
    if (Object.values(Model).includes(selected as Model)) {
        return selected as Model;
    }
    return Model.GEMINI_2_5_FLASH; // Sensible default
  }, [store.selectedModel]);

  const isTextToImageModel = useMemo(() => activeBaseModel ? [
    Model.IMAGEN_4_0_GENERATE_001, 
    Model.IMAGEN_4_0_ULTRA_GENERATE_001, 
    Model.IMAGEN_4_0_FAST_GENERATE_001, 
    Model.IMAGEN_3_0_GENERATE_002
  ].includes(activeBaseModel as Model) : false, [activeBaseModel]);
  const isImageEditModel = useMemo(() => activeBaseModel === Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW || activeBaseModel === Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW, [activeBaseModel]);
  const isVideoModel = useMemo(() => activeBaseModel ? [Model.VEO_2_0_GENERATE_001, Model.VEO_3_0_GENERATE_PREVIEW, Model.VEO_3_0_FAST_GENERATE_PREVIEW].includes(activeBaseModel as Model) : false, [activeBaseModel]);
  const isTextOnlyGemmaModel = useMemo(() => [
    Model.GEMMA_3_1B,
    Model.GEMMA_3N_E4B,
    Model.GEMMA_3N_E2B,
  ].includes(activeBaseModel as Model), [activeBaseModel]);
  
  const isAttachmentDisabled = isGuest || isTextToImageModel || isTextOnlyGemmaModel;


  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) {
            setIsToolsMenuOpen(false);
        }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
        document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);
  
  const handleToolsButtonClick = () => {
    if (isGuest) {
      showLoginPrompt();
      return;
    }
    if (isMobile) {
      setIsToolsBottomSheetOpen(true);
    } else {
      setIsToolsMenuOpen(p => !p);
    }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const textarea = textareaRef.current;
    if (textarea) {
        textarea.style.height = 'auto';
        requestAnimationFrame(() => {
            if (textarea) {
                textarea.style.height = `${textarea.scrollHeight}px`;
            }
        });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() || attachedFiles.length > 0) {
      store.sendMessage(input.trim(), attachedFiles);
      setInput('');
      setAttachedFiles([]);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };
  
  const handleAttachClick = () => {
    if (isGuest) {
        showLoginPrompt();
        return;
    }
    fileInputRef.current?.click();
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const filesArray = Array.from(files);
    filesArray.forEach(file => {
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        const dataUrl = loadEvent.target?.result as string;
        if (dataUrl) {
          setAttachedFiles(prev => [...prev, {
            name: file.name,
            mimeType: file.type,
            dataUrl: dataUrl
          }]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  const handleRemoveFile = (indexToRemove: number) => {
    setAttachedFiles(prev => prev.filter((_, index) => index !== indexToRemove));
  };

  const handleDragEnter = (e: React.DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isTextToImageModel || isAttachmentDisabled) return;
    dragCounter.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) {
        setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isTextToImageModel || isAttachmentDisabled) return;
    setIsDragging(false);
    dragCounter.current = 0;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFiles(e.dataTransfer.files);
        e.dataTransfer.clearData();
    }
  };
  
  const streamTextToInput = (text: string) => {
    if (!text.trim()) return;
    setIsStreamingText(true);

    const words = text.split(/\s+/).filter(Boolean);
    
    let currentText = textareaRef.current?.value || '';
    currentText = currentText.trim() ? currentText.trim() + ' ' : '';

    let i = 0;
    const intervalId = setInterval(() => {
        if (i < words.length) {
            currentText += words[i] + ' ';
            setInput(currentText);
            
            const textarea = textareaRef.current;
            if (textarea) {
                textarea.style.height = 'auto';
                textarea.style.height = `${textarea.scrollHeight}px`;
                textarea.scrollTop = textarea.scrollHeight;
            }
            i++;
        } else {
            clearInterval(intervalId);
            setInput(val => val.trim());
            setIsStreamingText(false);
            const textarea = textareaRef.current;
            if(textarea) {
              textarea.focus();
              setTimeout(() => {
                if (textarea) {
                    textarea.style.height = 'auto';
                    textarea.style.height = `${textarea.scrollHeight}px`;
                }
              }, 0);
            }
        }
    }, 75);
  };
  
  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
    }
    setIsVoiceRecording(false);
  };

  const handleStartRecording = async () => {
    if (isVoiceRecording) return;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        audioChunksRef.current = [];

        mediaRecorderRef.current.ondataavailable = (event) => {
            audioChunksRef.current.push(event.data);
        };

        mediaRecorderRef.current.onstop = async () => {
            const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = async () => {
                const base64Audio = (reader.result as string).split(',')[1];
                if (base64Audio) {
                    try {
                        const transcribedText = await transcribeAudio(base64Audio, 'audio/webm');
                        streamTextToInput(transcribedText);
                    } catch (error) {
                        console.error("Transcription failed:", error);
                        alert("Sorry, I couldn't understand that. Please try again.");
                    }
                }
            };
            stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorderRef.current.start();
        setIsVoiceRecording(true);
    } catch (err) {
        console.error("Microphone access denied or error:", err);
        alert("Microphone access is required for voice input. Please enable it in your browser settings.");
    }
  };

  const handleMicClick = () => {
      if (isGuest) {
        showLoginPrompt();
        return;
      }
      if (isVoiceRecording) {
          handleStopRecording();
      } else {
          handleStartRecording();
      }
  };

  const handleStartLiveConversation = () => {
    if (isGuest) {
      showLoginPrompt();
      return;
    }
    store.setIsLiveConversationOpen(true);
  };
  
  const isSendDisabled = store.isLoading || isStreamingText ||
    (!input.trim() && attachedFiles.length === 0) ||
    (isImageEditModel && attachedFiles.length === 0);

  const placeholder = isVoiceRecording
    ? "Recording... click mic to stop."
    : isTextToImageModel 
    ? "Describe the image you want to generate..." 
    : isImageEditModel 
      ? (attachedFiles.length > 0 ? "Describe the edits you want to make..." : "Attach an image to edit...")
      : isVideoModel 
        ? "Describe the video you want to create..."
        : isAttachmentDisabled
          ? "Type your message here..."
          : "Type your message here, or attach files...";


  const renderMicOrSendButton = () => {
      if (isStreamingText) {
          return (
              <button
                  type="button"
                  className="w-10 h-10 text-text-secondary rounded-lg flex items-center justify-center"
                  disabled
              >
                  <Loader2 className="h-5 w-5 animate-spin" />
              </button>
          );
      }

      if (isVoiceRecording) {
          return (
              <button
                  type="button"
                  onClick={handleMicClick}
                  className="w-10 h-10 bg-card rounded-lg flex items-center justify-center transition-colors hover:bg-interactive-hover"
                  aria-label="Stop recording"
                  data-tooltip-text="Stop recording"
                  data-tooltip-position="top"
              >
                  <Mic className="h-5 w-5 text-red-600 animate-pulse" />
              </button>
          );
      }
      
      if (isSendDisabled) {
          return (
              <button 
                  type="button"
                  onClick={handleMicClick}
                  className={`w-10 h-10 text-text-secondary hover:text-text-primary rounded-lg flex items-center justify-center transition-colors hover:bg-interactive-hover ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
                  aria-label="Start Voice Input"
                  data-tooltip-text="Voice Input"
                  data-tooltip-position="top"
                  disabled={isGuest}
              >
                  <Mic className="h-5 w-5" />
              </button>
          );
      }

      return (
          <button
              type="submit"
              className="w-10 h-10 bg-accent text-white rounded-lg flex items-center justify-center hover:bg-accent-hover transition-colors disabled:bg-accent/50 disabled:cursor-not-allowed"
              aria-label="Send message"
              data-tooltip-text="Send message"
              data-tooltip-position="top"
              disabled={isSendDisabled}
          >
              <ArrowUp className="h-6 w-6" />
          </button>
      );
  };


  return (
    <div className="flex-1 flex flex-col bg-background h-full overflow-hidden">
      <div className="relative flex-1">
        <div className="absolute inset-0 overflow-y-auto [scrollbar-gutter:stable] hover-scrollbar">
            {messages.length === 0 && !store.isLoading ? (
            <WelcomeState />
            ) : (
            <ChatLog
                messages={messages}
                isLoading={store.isLoading}
                onOpenProjectVersion={store.handleOpenProjectVersion}
                onOpenFilePreview={store.openPreviewModal}
            />
            )}
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-background to-transparent pointer-events-none"></div>
      </div>

      {isMobile && isToolsBottomSheetOpen && (
        <>
          <div 
              className="fixed inset-0 bg-black/50 z-40 animate-fade-in" 
              onClick={() => setIsToolsBottomSheetOpen(false)}
          />
          <div className="fixed bottom-0 left-0 right-0 bg-background rounded-t-2xl z-50 p-4 pb-6 shadow-lg animate-slide-up">
              <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4"></div>
              <div className="mb-4 px-2">
                  <p className="font-semibold text-lg text-text-primary">Tools</p>
              </div>
              <div className="space-y-2">
                  <button
                      onClick={() => { store.toggleCodeInterpreter(); setIsToolsBottomSheetOpen(false); }}
                      className={`w-full text-left flex items-center gap-3 px-4 py-3 text-base rounded-lg transition-colors ${store.isCodeInterpreterActive ? 'bg-accent/10 text-accent' : 'text-text-primary hover:bg-interactive-hover'}`}
                  >
                      <SquareCode className="h-5 w-5" /> Code Interpreter
                  </button>
                  <button
                      onClick={() => { store.toggleDeepResearch(); setIsToolsBottomSheetOpen(false); }}
                      className={`w-full text-left flex items-center gap-3 px-4 py-3 text-base rounded-lg transition-colors ${store.isDeepResearchToggled ? 'bg-accent/10 text-accent' : 'text-text-primary hover:bg-interactive-hover'}`}
                  >
                      <Microscope className="h-5 w-5" /> Deep Research
                  </button>
                  <button
                      onClick={() => { store.toggleImageTool(); setIsToolsBottomSheetOpen(false); }}
                      className={`w-full text-left flex items-center gap-3 px-4 py-3 text-base rounded-lg transition-colors ${store.isImageToolActive ? 'bg-accent/10 text-accent' : 'text-text-primary hover:bg-interactive-hover'}`}
                  >
                      <Image className="h-5 w-5" /> Images
                  </button>
                  <button
                      onClick={() => { store.toggleVideoTool(); setIsToolsBottomSheetOpen(false); }}
                      className={`w-full text-left flex items-center gap-3 px-4 py-3 text-base rounded-lg transition-colors ${store.isVideoToolActive ? 'bg-accent/10 text-accent' : 'text-text-primary hover:bg-interactive-hover'}`}
                  >
                      <Video className="h-5 w-5" /> Videos
                  </button>
              </div>
          </div>
        </>
      )}


      <div className="px-6 pt-2 pb-4 flex-shrink-0">
        <div className="max-w-4xl mx-auto">
          <form
            onSubmit={handleSubmit}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            className="relative"
          >
            {isDragging && (
              <div className="absolute inset-0 z-10 bg-accent/20 border-2 border-dashed border-accent rounded-lg flex items-center justify-center pointer-events-none">
                <span className="text-accent font-semibold text-lg">Drop files to attach</span>
              </div>
            )}
            <div className="w-full border border-border rounded-lg flex flex-col focus-within:ring-2 focus-within:ring-accent focus-within:border-transparent transition-all duration-200">
                {attachedFiles.length > 0 && (
                  <div className="px-4 pt-3 flex flex-wrap gap-2">
                    {attachedFiles.map((file, index) => (
                      <div key={index} className="relative group">
                        {file.mimeType.startsWith('image/') ? (
                          <img src={file.dataUrl} alt={file.name} className="h-16 w-16 rounded-md object-cover" />
                        ) : (
                          <div className="h-16 w-16 bg-card rounded-md flex items-center justify-center p-1" title={file.name}>
                            <span className="text-xs text-text-secondary text-center break-all line-clamp-3">{file.name}</span>
                          </div>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleRemoveFile(index)} 
                          className="absolute -top-1 -right-1 bg-text-secondary text-background rounded-full h-4 w-4 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label={`Remove ${file.name}`}
                          data-tooltip-text="Remove"
                          data-tooltip-position="top"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={handleTextareaInput}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSubmit(e);
                        }
                    }}
                    placeholder={placeholder}
                    className={`w-full resize-none focus:outline-none bg-transparent text-sm hover-scrollbar [scrollbar-gutter:stable] text-text-primary placeholder:text-text-secondary ${attachedFiles.length > 0 ? 'px-4 pt-2 pb-4' : 'p-4'}`}
                    disabled={store.isLoading || isVoiceRecording || isStreamingText}
                    style={{maxHeight: '200px'}}
                />
                <div className="flex justify-between items-center px-4 pb-3">
                    <div className="flex items-center gap-1">
                      <input
                        type="file"
                        multiple
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        className="hidden"
                        accept="image/*,text/*,application/pdf,application/json,application/javascript,text/html,text/css,text/markdown"
                      />
                      <button 
                        type="button" 
                        onClick={handleAttachClick} 
                        data-tooltip-text="Attach files" 
                        data-tooltip-position="top" 
                        className="text-text-secondary hover:text-text-primary p-2 rounded-lg hover:bg-interactive-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed" 
                        aria-label="Attach files"
                        disabled={isAttachmentDisabled}
                      >
                          <Paperclip className="h-5 w-5" />
                      </button>
                      <div ref={toolsMenuRef} className="relative flex items-center">
                        <button
                          type="button"
                          onClick={handleToolsButtonClick}
                          className={`p-2 rounded-lg transition-colors ${isGuest ? 'opacity-50 cursor-not-allowed' : ''} ${isToolsMenuOpen || isToolsBottomSheetOpen ? 'bg-interactive-hover text-text-primary' : 'text-text-secondary hover:text-text-primary hover:bg-interactive-hover'}`}
                          aria-label="Tools"
                          aria-haspopup="true"
                          aria-expanded={isToolsMenuOpen}
                          data-tooltip-text="Tools"
                          data-tooltip-position="top"
                          disabled={isGuest}
                        >
                          <Settings2 className="h-5 w-5" />
                        </button>
                        
                        {!isMobile && (
                            <div
                              className={`absolute bottom-1/2 translate-y-1/2 left-full ml-2 flex items-center gap-2 transition-all duration-200 ease-out origin-left ${isToolsMenuOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'}`}
                              aria-hidden={!isToolsMenuOpen}
                              role="menu"
                            >
                                <button
                                  type="button"
                                  onClick={store.toggleCodeInterpreter}
                                  className={`flex items-center gap-2 whitespace-nowrap px-3 py-2 rounded-lg border shadow-sm transition-colors text-sm font-medium ${store.isCodeInterpreterActive ? 'bg-accent/10 text-accent border-accent/20' : 'bg-background text-text-primary border-border hover:bg-interactive-hover'}`}
                                  role="menuitem"
                                >
                                    <SquareCode className="h-5 w-5 flex-shrink-0" />
                                    <span>Code Interpreter</span>
                                </button>
                                 <button
                                  type="button"
                                  onClick={store.toggleDeepResearch}
                                  className={`flex items-center gap-2 whitespace-nowrap px-3 py-2 rounded-lg border shadow-sm transition-colors text-sm font-medium ${store.isDeepResearchToggled ? 'bg-accent/10 text-accent border-accent/20' : 'bg-background text-text-primary border-border hover:bg-interactive-hover'}`}
                                  role="menuitem"
                                >
                                    <Microscope className="h-5 w-5 flex-shrink-0" />
                                    <span>Deep Research</span>
                                </button>
                                 <button
                                  type="button"
                                  onClick={store.toggleImageTool}
                                  className={`flex items-center gap-2 whitespace-nowrap px-3 py-2 rounded-lg border shadow-sm transition-colors text-sm font-medium ${store.isImageToolActive ? 'bg-accent/10 text-accent border-accent/20' : 'bg-background text-text-primary border-border hover:bg-interactive-hover'}`}
                                  role="menuitem"
                                >
                                    <Image className="h-5 w-5 flex-shrink-0" />
                                    <span>Images</span>
                                </button>
                                 <button
                                  type="button"
                                  onClick={store.toggleVideoTool}
                                  className={`flex items-center gap-2 whitespace-nowrap px-3 py-2 rounded-lg border shadow-sm transition-colors text-sm font-medium ${store.isVideoToolActive ? 'bg-accent/10 text-accent border-accent/20' : 'bg-background text-text-primary border-border hover:bg-interactive-hover'}`}
                                  role="menuitem"
                                >
                                    <Video className="h-5 w-5 flex-shrink-0" />
                                    <span>Videos</span>
                                </button>
                            </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {store.isLoading ? (
                            <button
                                type="button"
                                onClick={store.stopGeneration}
                                className="w-10 h-10 bg-red-600 text-white rounded-lg flex items-center justify-center hover:bg-red-700 transition-colors"
                                aria-label="Stop generation"
                                data-tooltip-text="Stop generation"
                                data-tooltip-position="top"
                            >
                                <Square className="h-5 w-5" />
                            </button>
                        ) : (
                            <>
                                {renderMicOrSendButton()}
                                <button 
                                    type="button"
                                    onClick={handleStartLiveConversation}
                                    className={`w-10 h-10 text-text-primary bg-card rounded-lg flex items-center justify-center transition-colors ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    aria-label="Voice Mode"
                                    data-tooltip-text="Voice Mode"
                                    data-tooltip-position="top"
                                    disabled={isGuest}
                                >
                                    <AudioLines className="h-5 w-5" />
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
          </form>
          <div className="mt-2 h-4">
            <p className={`text-xs text-center text-text-secondary transition-opacity duration-300 ${messages.length > 0 ? 'opacity-100' : 'opacity-0'}`}>
              AI can make mistakes. Consider checking important information.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};