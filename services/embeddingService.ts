import { GoogleGenAI } from "@google/genai";
import { useAppStore } from "../store";

// Helper to get the AI client
const getAiClient = (): GoogleGenAI => {
    const state = useAppStore.getState();
    const apiKey = state.userApiKey || process.env.API_KEY;
    if (!apiKey) throw new Error("API Key not found.");
    return new GoogleGenAI({ apiKey });
};

/**
 * Generates embeddings for a batch of text strings using a dedicated embedding model.
 * This is the correct and efficient way to handle embeddings for RAG.
 * @param texts An array of strings to embed.
 * @returns A promise that resolves to an array of number arrays (vectors).
 */
export const embedContent = async (texts: string[]): Promise<number[][]> => {
    // Using the 'gemini-embedding-001' model as requested.
    const modelName = 'gemini-embedding-001';
    const ai = getAiClient();

    if (!texts || texts.length === 0) {
        return [];
    }

    try {
        const response = await ai.models.embedContent({
            model: modelName,
            contents: texts,
            config: {
              // Specifies the task type to optimize the embeddings for document retrieval.
              taskType: 'RETRIEVAL_DOCUMENT',
            },
        });
        
        const embeddings = response.embeddings;

        if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
            throw new Error("Mismatch between number of texts and generated embeddings.");
        }

        return embeddings.map(e => e.values);

    } catch (error) {
        console.error("Error generating embeddings with embedContent API:", error);
        // Return an empty array of arrays to signify failure but prevent crashes downstream.
        return [];
    }
};