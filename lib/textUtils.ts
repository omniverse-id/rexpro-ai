// A simple text chunking function
export const chunkText = (text: string, chunkSize: number = 1000, overlap: number = 200): string[] => {
    const chunks: string[] = [];
    if (!text) return chunks;

    let i = 0;
    while (i < text.length) {
        let end = i + chunkSize;
        // Try to end at a sentence boundary
        if (end < text.length) {
            const sentenceEnd = text.indexOf('.', end);
            if (sentenceEnd !== -1 && sentenceEnd < end + 200) {
                end = sentenceEnd + 1;
            }
        }
        chunks.push(text.slice(i, end));
        const nextStart = i + chunkSize - overlap;
        
        if(nextStart >= text.length) break;

        // Adjust next start to be at the beginning of a word
        i = text.indexOf(' ', nextStart);
        if(i === -1 || i > nextStart + 50) i = nextStart;

    }
    return chunks;
};
