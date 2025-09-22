import { GoogleGenAI, GenerateContentResponse, Type, Modality, Content, Part, GenerateContentParameters, Tool } from "@google/genai";
import { Attachment, ChatMessage, Model, Role } from "../types";
//-FIX: The store is one directory up.
import { useAppStore } from "../store";

let aiClient: GoogleGenAI | null = null;
let lastApiKey: string | null = null;

const getAiClient = (): GoogleGenAI => {
    const state = useAppStore.getState();
    const currentApiKey = state.userApiKey || process.env.API_KEY;

    if (!currentApiKey) {
        throw new Error("API_KEY not set. Please configure it in settings.");
    }
    
    if (aiClient && lastApiKey === currentApiKey) {
        return aiClient;
    }

    aiClient = new GoogleGenAI({ apiKey: currentApiKey });
    lastApiKey = currentApiKey;
    return aiClient;
};


export const dataUrlToPart = (attachment: Attachment): Part => {
  const [mimeTypePrefix, base64] = attachment.dataUrl.split(',');
  const mimeType = mimeTypePrefix.split(':')[1].split(';')[0];
  return {
    inlineData: {
      mimeType,
      data: base64,
    },
  };
};

export const transcribeAudio = async (base64Audio: string, mimeType: string): Promise<string> => {
    const ai = getAiClient();
    const audioPart = { inlineData: { data: base64Audio, mimeType } };
    const textPart = { text: "Transcribe this audio. If there is no speech, return an empty string." };
    const response = await ai.models.generateContent({
        model: Model.GEMINI_2_5_FLASH,
        contents: { parts: [audioPart, textPart] },
    });
    return response.text;
};

export const extractTextFromFile = async (file: { dataUrl: string, mimeType: string }): Promise<string> => {
    const ai = getAiClient();
    const part = {
        inlineData: {
            data: file.dataUrl.split(',')[1],
            mimeType: file.mimeType
        }
    };
    const textPart = { text: "Extract the text content from this file. For audio, provide a transcription. Respond only with the extracted text." };
    const response = await ai.models.generateContent({
        model: Model.GEMINI_2_5_FLASH,
        contents: { parts: [part, textPart] },
    });
    return response.text;
};

export const extractTextFromUrl = async (url: string): Promise<string> => {
    const ai = getAiClient();
    const textPart = { text: `Please provide a detailed summary of the content at the following URL, extracting as much factual information as possible: ${url}.` };
    const response = await ai.models.generateContent({
        model: Model.GEMINI_2_5_FLASH,
        contents: { parts: [textPart] },
        config: {
            tools: [{ googleSearch: {} }],
        }
    });
    return response.text;
};


export interface GenerateOptions {
  prompt: string;
  attachments?: Attachment[];
  history?: ChatMessage[];
  manualContents?: Content[]; // Allow passing a pre-built contents array
  model: Model | string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
  useGoogleSearch?: boolean;
  isCodeInterpreterActive?: boolean; // New flag for code interpreter
  // FIX: Add useCodeExecution to GenerateOptions to support the code execution tool.
  useCodeExecution?: boolean;
  useThinking?: boolean;
  useThinkingBudget?: boolean;
  thinkingBudget?: number;
  isProModel?: boolean;
  responseSchema?: any;
  signal?: AbortSignal;
}

const buildApiHistory = (history: ChatMessage[]): Content[] => {
    return history
    .map(msg => {
        // Start with the authoritative parts if they exist and are not empty
        let parts: Part[] = msg.parts && msg.parts.length > 0 ? [...msg.parts] : [];

        // If no parts, try to build them from other properties
        if (parts.length === 0) {
            if (msg.content) {
                parts.push({ text: msg.content });
            }
            if (msg.attachments) {
                parts.push(...msg.attachments.map(dataUrlToPart));
            }
            // Reconstruct the tool call/response parts for the API history
            if (msg.codeToExecute) {
                // This represents a model's turn that decided to call a tool
                parts.push({ functionCall: { name: 'codeExecution', args: { code: msg.codeToExecute } } });
            }
            if (msg.toolOutput) {
                // This represents a tool's turn providing output
                // FIX: The Part type uses `functionResponse` for tool responses, not `toolResponse`.
                parts.push({ functionResponse: { name: 'codeExecution', response: { output: msg.toolOutput } } });
            }
        }
        
        const role = msg.role === Role.USER ? 'user' : msg.role === Role.TOOL ? 'tool' : 'model';
        
        return { role, parts };
    })
    .filter(content => content.parts.length > 0); // Critically, filter out any content objects with empty parts.
};


export const generateContent = async (options: GenerateOptions): Promise<GenerateContentResponse> => {
  const {
    prompt, attachments = [], history = [], manualContents, model, systemInstruction,
    temperature, maxOutputTokens, topP, topK,
    useGoogleSearch, isCodeInterpreterActive, useThinking, useThinkingBudget, thinkingBudget, isProModel,
    responseSchema, signal, useCodeExecution
  } = options;

  const ai = getAiClient();
  const modelName = model.startsWith('sourceset-') ? Model.GEMINI_2_5_FLASH : model;
  
  const contents: Content[] = buildApiHistory(history);

  if (!manualContents) {
    const userParts: Part[] = [{ text: prompt }];
    if (attachments.length > 0) {
        userParts.push(...attachments.map(dataUrlToPart));
    }
    contents.push({ role: Role.USER, parts: userParts });
  }


  const config: GenerateContentParameters['config'] = {};
  if (temperature !== undefined) config.temperature = temperature;
  if (maxOutputTokens) config.maxOutputTokens = maxOutputTokens;
  if (topP) config.topP = topP;
  if (topK) config.topK = topK;
  if (responseSchema) {
    config.responseMimeType = "application/json";
    config.responseSchema = responseSchema;
  }


  if (systemInstruction && !modelName.startsWith('gemma')) {
    config.systemInstruction = systemInstruction;
  }

  const isThinkingModel = [Model.GEMINI_2_5_PRO, Model.GEMINI_2_5_FLASH, Model.GEMINI_2_5_FLASH_LITE].includes(modelName as Model);
  if (isThinkingModel) {
      const thinkingEnabled = isProModel || useThinking;
      if (!thinkingEnabled) {
          config.thinkingConfig = { thinkingBudget: 0 };
      } else {
          config.thinkingConfig = { includeThoughts: true };
          if (useThinkingBudget && typeof thinkingBudget === 'number') {
              config.thinkingConfig.thinkingBudget = thinkingBudget;
          }
          
          if (config.maxOutputTokens && !config.thinkingConfig.thinkingBudget) {
              const minBudget = 512;
              if (config.maxOutputTokens > minBudget) {
                  config.thinkingConfig.thinkingBudget = minBudget;
              }
          }
      }
  }

  const tools: Tool[] = [];
  if (useGoogleSearch) {
      tools.push({ googleSearch: {} });
  }
  // FIX: Add code execution tool to the request if enabled.
  if (useCodeExecution) {
    tools.push({ codeExecution: {} } as Tool);
  }
  
  if (tools.length > 0) {
      config.tools = tools;
  }

  const isImageEditModel = [Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW, Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW].includes(modelName as Model);
  if (isImageEditModel) {
      config.responseModalities = [Modality.IMAGE, Modality.TEXT];
  }

  const request: GenerateContentParameters = {
      model: modelName as string,
      contents: manualContents || contents,
      config,
  };
  
  return ai.models.generateContent(request);
}


export const generateResponseStream = async function* (options: GenerateOptions) {
  const {
    prompt, attachments = [], history = [], model, systemInstruction,
    temperature, maxOutputTokens, topP, topK,
    useGoogleSearch, isCodeInterpreterActive, useThinking, useThinkingBudget, thinkingBudget, isProModel,
    responseSchema,
    signal, useCodeExecution
  } = options;

  const ai = getAiClient();
  const modelName = model.startsWith('sourceset-') ? Model.GEMINI_2_0_FLASH : model;
  
  const contents: Content[] = buildApiHistory(history);

  const userParts: Part[] = [{ text: prompt }];
  if (attachments.length > 0) {
    userParts.push(...attachments.map(dataUrlToPart));
  }
  contents.push({ role: Role.USER, parts: userParts });

  const config: GenerateContentParameters['config'] = {};
  if (temperature !== undefined) config.temperature = temperature;
  if (maxOutputTokens) config.maxOutputTokens = maxOutputTokens;
  if (topP) config.topP = topP;
  if (topK) config.topK = topK;
  if (responseSchema) {
    config.responseMimeType = "application/json";
    config.responseSchema = responseSchema;
  }

  if (systemInstruction && !modelName.startsWith('gemma')) {
    config.systemInstruction = systemInstruction;
  }

  const isThinkingModel = [Model.GEMINI_2_5_PRO, Model.GEMINI_2_5_FLASH, Model.GEMINI_2_5_FLASH_LITE].includes(modelName as Model);
  if (isThinkingModel) {
      const thinkingEnabled = isProModel || useThinking;
      if (!thinkingEnabled) {
          config.thinkingConfig = { thinkingBudget: 0 };
      } else {
          config.thinkingConfig = { includeThoughts: true };
          if (useThinkingBudget && typeof thinkingBudget === 'number') {
              config.thinkingConfig.thinkingBudget = thinkingBudget;
          }
          
          if (config.maxOutputTokens && !config.thinkingConfig.thinkingBudget) {
              const minBudget = 512;
              if (config.maxOutputTokens > minBudget) {
                  config.thinkingConfig.thinkingBudget = minBudget;
              }
          }
      }
  }

  const tools: Tool[] = [];
  if (useGoogleSearch) {
      tools.push({ googleSearch: {} });
  }
  // FIX: Add code execution tool to the request if enabled.
  if (useCodeExecution) {
    tools.push({ codeExecution: {} } as Tool);
  }

  if (tools.length > 0) {
      config.tools = tools;
  }
  
  const isImageEditModel = [Model.GEMINI_2_5_FLASH_IMAGE_PREVIEW, Model.GEMINI_2_0_FLASH_IMAGE_PREVIEW].includes(modelName as Model);
  if (isImageEditModel) {
      config.responseModalities = [Modality.IMAGE, Modality.TEXT];
  }

  const request: GenerateContentParameters = {
      model: modelName as string,
      contents,
      config,
  };
  
  const stream = await ai.models.generateContentStream(request);
  
  for await (const chunk of stream) {
      if (signal?.aborted) {
          return;
      }
      yield chunk;
  }
}

export interface GenerateImagesResponse {
    generatedImages?: {
        image?: { imageBytes?: string };
        uri?: string;
        seed?: number;
    }[];
}

export const generateImage = async (options: {
  prompt: string;
  model: Model;
  numberOfImages: number;
  aspectRatio: string;
  negativePrompt?: string;
  seed?: number;
  signal?: AbortSignal;
}): Promise<GenerateImagesResponse> => {
  const { prompt, model, numberOfImages, aspectRatio, negativePrompt, seed } = options;
  const ai = getAiClient();
  const config: any = { numberOfImages, aspectRatio };
  if (negativePrompt) config.negativePrompt = negativePrompt;
  if (seed) config.seed = seed;
  
  const response = await ai.models.generateImages({
    model: model,
    prompt: prompt,
    config: config,
  });
  
  return response;
}

export const generateVideo = async (options: {
  prompt: string;
  model: Model;
  imageAttachment?: Attachment;
  signal?: AbortSignal;
}): Promise<Attachment> => {
  const { prompt, model, imageAttachment, signal } = options;
  const ai = getAiClient();

  const request: any = {
      model,
      prompt,
      config: { numberOfVideos: 1 }
  };

  if (imageAttachment) {
    const part = dataUrlToPart(imageAttachment);
    request.image = {
        imageBytes: part.inlineData.data,
        mimeType: part.inlineData.mimeType,
    };
  }

  let operation = await ai.models.generateVideos(request);

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    if (signal?.aborted) {
        throw new Error('Video generation cancelled by user.');
    }
    operation = await ai.operations.getVideosOperation({ operation: operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) {
      throw new Error("Video generation failed or returned no URI.");
  }
  
  const apiKey = lastApiKey;
  if (!apiKey) {
    throw new Error("API key not found for downloading video.");
  }
  
  const fetchResponse = await fetch(`${downloadLink}&key=${apiKey}`);
  if (!fetchResponse.ok) {
    throw new Error(`Failed to download video: ${fetchResponse.statusText}`);
  }
  
  const videoBlob = await fetchResponse.blob();
  const reader = new FileReader();
  return new Promise<Attachment>((resolve, reject) => {
    reader.onloadend = () => {
      resolve({
        name: `generated_video_${Date.now()}.mp4`,
        mimeType: 'video/mp4',
        dataUrl: reader.result as string,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(videoBlob);
  });
}