
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Model } from '../types';
import { ChevronDown, X } from 'lucide-react';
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
      tunedModels,
      isDeepResearchToggled,
      isCodeInterpreterToggled,
      isImageToolActive,
      isVideoToolActive,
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
    [Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW_GENERATION]: 'Flash 2.0 Preview Image',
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
        return [{ value: Model.GEMMA_3_27B, label: 'Gemma 3 27B' }];
    }
    if (isVideoToolActive) {
      return (Object.keys(videoGenerationModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: videoGenerationModelNameMap[modelKey]! }));
    }

    if (isImageToolActive) {
      const genOptions = (Object.keys(imageGenerationModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: imageGenerationModelNameMap[modelKey]! }));
      const editOptions = (Object.keys(imageEditingModelNameMap) as Model[]).map(modelKey => ({ value: modelKey, label: imageEditingModelNameMap[modelKey]! }));
      return [...genOptions, ...editOptions];
    }

    const customModels = tunedModels.filter(m => m.status === 'COMPLETED').map(m => ({ value: m.id, label: `[Custom] ${m.displayName}` }));
    const baseOptions = customModels.length > 0 ? [...modelOptions, ...customModels] : modelOptions;
    
    if (isDeepResearchToggled) {
        return baseOptions.filter(opt => deepResearchCompatibleModels.includes(opt.value as Model));
    }

    if (isCodeInterpreterToggled) {
        return modelOptions.filter(opt => codeInterpreterCompatibleModels.includes(opt.value as Model));
    }
    
    return baseOptions;
  }, [isGuest, tunedModels, modelOptions, isDeepResearchToggled, isCodeInterpreterToggled, isImageToolActive, isVideoToolActive]);


  const selectedLabel = combinedModelOptions.find(opt => opt.value === selectedModel)?.label || selectedModel;
  
  const renderOptions = () => combinedModelOptions.map(option => (
    <div
      key={option.value}
      onClick={() => {
        setSelectedModel(option.value);
        setIsOpen(false);
      }}
      className={`flex items-center justify-between px-3 py-2 text-sm text-gray-800 dark:text-gray-300 cursor-pointer rounded-lg ${
        option.value === selectedModel
          ? 'bg-gray-100 dark:bg-gray-800 font-medium'
          : 'hover:bg-gray-100 dark:hover:bg-gray-800'
      }`}
      role="option"
      aria-selected={option.value === selectedModel}
    >
      <span className="truncate">{option.label}</span>
    </div>
  ));

  if (isMobile && isOpen) {
    return (
      <>
        <div className="fixed inset-0 bg-black/50 z-40" onClick={() => setIsOpen(false)}></div>
        <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-950 rounded-t-lg z-50 p-4 max-h-[50vh] flex flex-col shadow-lg">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-semibold text-lg text-gray-800 dark:text-gray-200">Select a Model</h3>
            <button onClick={() => setIsOpen(false)} className="p-1 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">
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
        className={`w-full md:w-[17.5rem] flex items-center justify-between px-4 py-2 bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-medium text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={`h-4 w-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {isOpen && !isMobile && (
        <div className="absolute z-10 top-full mt-1 w-full md:w-[19.5rem] bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-h-80 overflow-y-auto hover-scrollbar [scrollbar-gutter:stable]" role="listbox">
          {renderOptions()}
        </div>
      )}
    </div>
  );
};