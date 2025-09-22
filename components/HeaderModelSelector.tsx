import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Model } from '../types';
import { ChevronDown, X } from 'lucide-react';
//-FIX: The store is one directory up.
import { useAppStore } from '../store';

interface HeaderModelSelectorProps {
  isMobile: boolean;
}

const showLoginPrompt = () => alert("Please login for more feature & models");

export const HeaderModelSelector: React.FC<HeaderModelSelectorProps> = ({ isMobile }) => {
  const { 
      currentUser,
      selectedModel,
      setSelectedModel,
      isDeepResearchToggled,
      isCodeInterpreterActive,
      isImageToolActive,
      isVideoToolActive,
      sourceSets,
   } = useAppStore();
  const isGuest = !currentUser;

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
  
    const chatModelNameMap: Partial<Record<Model, string>> = {
    [Model.GEMINI_2_5_PRO]: 'Gemini 2.5 Pro', [Model.GEMINI_2_5_FLASH]: 'Gemini 2.5 Flash', [Model.GEMINI_2_5_FLASH_LITE]: 'Gemini 2.5 Flash-Lite',
    [Model.GEMINI_2_0_FLASH]: 'Gemini 2.0 Flash', [Model.GEMINI_2_0_FLASH_LITE]: 'Gemini 2.0 Flash-Lite',
    [Model.GEMMA_3N_E2B]: 'Gemma 3n E2B', [Model.GEMMA_3N_E4B]: 'Gemma 3n E4B', [Model.GEMMA_3_1B]: 'Gemma 3 1B', [Model.GEMMA_3_4B]: 'Gemma 3 4B', [Model.GEMMA_3_12B]: 'Gemma 3 12B', [Model.GEMMA_3_27B]: 'Gemma 3 27B',
  };

  const imageGenerationModelNameMap: Partial<Record<Model, string>> = {
    [Model.IMAGEN_4_0_ULTRA_GENERATE_001]: 'Imagen 4 Ultra',
    [Model.IMAGEN_4_0_GENERATE_001]: 'Imagen 4',
    [Model.IMAGEN_4_0_FAST_GENERATE_001]: 'Imagen 4 Fast',
    [Model.IMAGEN_3_0_GENERATE_002]: 'Imagen 3',
  };

  const imageEditingModelNameMap: Partial<Record<Model, string>> = {
    [Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW]: 'Flash 2.5 Preview Image',
    [Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW]: 'Flash 2.0 Preview Image',
  };

  const videoGenerationModelNameMap: Partial<Record<Model, string>> = {
    [Model.VEO_3_0_GENERATE_PREVIEW]: 'Veo 3 Preview',
    [Model.VEO_3_0_FAST_GENERATE_PREVIEW]: 'Veo 3 Fast Preview',
    [Model.VEO_2_0_GENERATE_001]: 'Veo 2',
  };

  const modelOptions = useMemo(() => (Object.keys(chatModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: chatModelNameMap[modelKey]! })), [chatModelNameMap]);
  const deepResearchCompatibleModels: (Model | string)[] = [Model.GEMINI_2_5_PRO, Model.GEMINI_2_5_FLASH];
  const codeInterpreterCompatibleModels: (Model | string)[] = [
    Model.GEMINI_2_5_PRO,
    Model.GEMINI_2_5_FLASH,
    Model.GEMINI_2_5_FLASH_LITE,
    Model.GEMINI_2_0_FLASH,
    Model.GEMINI_2_0_FLASH_LITE,
  ];

  const combinedModelOptions = useMemo(() => {
    if (isGuest) {
      return [{ value: Model.GEMINI_2_0_FLASH, label: 'Gemini 2.0 Flash' }];
    }

    // Handle mutually exclusive tools first (image/video gen don't support custom sources)
    if (isVideoToolActive) {
      return (Object.keys(videoGenerationModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: videoGenerationModelNameMap[modelKey]! }));
    }

    if (isImageToolActive) {
      const genOptions = (Object.keys(imageGenerationModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: imageGenerationModelNameMap[modelKey]! }));
      const editOptions = (Object.keys(imageEditingModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: imageEditingModelNameMap[modelKey]! }));
      return [...genOptions, ...editOptions];
    }

    // For all text-based modes, start with custom sources
    const customSourceOptions = sourceSets.map(s => ({
        value: `sourceset-${s.id}`,
        label: `[Custom] ${s.displayName}`
    }));

    let filteredBaseOptions = modelOptions;

    // Filter base models if a compatible tool is active
    if (isDeepResearchToggled) {
        filteredBaseOptions = modelOptions.filter(opt => deepResearchCompatibleModels.includes(opt.value as Model));
    } else if (isCodeInterpreterActive) { // use else if as they are mutually exclusive in the store
        filteredBaseOptions = modelOptions.filter(opt => codeInterpreterCompatibleModels.includes(opt.value as Model));
    }
    
    // Combine custom sources with the (potentially filtered) base models
    return [...customSourceOptions, ...filteredBaseOptions];

  }, [isGuest, modelOptions, sourceSets, isDeepResearchToggled, isCodeInterpreterActive, isImageToolActive, isVideoToolActive]);


  const selectedLabel = combinedModelOptions.find(opt => opt.value === selectedModel)?.label || selectedModel;
  
  const renderOptions = () => {
    const customSources = combinedModelOptions.filter(opt => opt.value.startsWith('sourceset-'));
    const baseModels = combinedModelOptions.filter(opt => !opt.value.startsWith('sourceset-'));
    
    const renderOption = (option: { value: string; label: string }) => (
      <div
        key={option.value}
        onClick={() => {
          setSelectedModel(option.value);
          setIsOpen(false);
        }}
        className={`flex items-center justify-between px-3 py-2 text-sm text-text-primary cursor-pointer rounded-lg ${
          option.value === selectedModel
            ? 'bg-interactive-hover font-medium'
            : 'hover:bg-interactive-hover'
        }`}
        role="option"
        aria-selected={option.value === selectedModel}
      >
        <span className="truncate">{option.label}</span>
      </div>
    );
    
    return (
        <div className="p-1">
          {customSources.length > 0 && (
            <>
              <div className="px-3 py-1 text-xs font-semibold text-text-secondary uppercase tracking-wider">Custom Sources</div>
              {customSources.map(renderOption)}
              <div className="my-1 border-t border-border"></div>
            </>
          )}
          <div className="px-3 py-1 text-xs font-semibold text-text-secondary uppercase tracking-wider">Base Models</div>
          {baseModels.map(renderOption)}
        </div>
    );
  };

  if (isMobile && isOpen) {
    return (
      <>
        <div className="fixed inset-0 bg-black/50 z-40" onClick={() => setIsOpen(false)}></div>
        <div className="fixed bottom-0 left-0 right-0 bg-background rounded-t-lg z-50 p-4 max-h-[50vh] flex flex-col shadow-lg">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-semibold text-lg text-text-primary">Select a Model</h3>
            <button onClick={() => setIsOpen(false)} className="p-1 text-text-secondary hover:text-text-primary">
              <X className="h-5 w-5"/>
            </button>
          </div>
          <div className="overflow-y-auto hover-scrollbar space-y-1">
            {renderOptions()}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={isGuest ? showLoginPrompt : () => setIsOpen(!isOpen)}
        disabled={isGuest}
        className={`w-full md:w-[17.5rem] flex items-center justify-between px-4 py-2 bg-background border border-border rounded-lg text-sm font-medium text-text-primary hover:bg-interactive-hover transition-colors ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={`h-4 w-4 text-text-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {isOpen && !isMobile && (
        <div className="absolute z-10 top-full mt-1 w-full md:w-[19.5rem] bg-background border border-border rounded-lg shadow-lg max-h-80 overflow-y-auto hover-scrollbar [scrollbar-gutter:stable]" role="listbox">
          {renderOptions()}
        </div>
      )}
    </div>
  );
};