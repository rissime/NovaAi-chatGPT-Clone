const { GoogleGenAI } = require("@google/genai");
const config = require("../config/config");

const ai = new GoogleGenAI({
    apiKey: config.GEMINI_API_KEY,
    apiVersion: "v1beta",
});

async function generateResponse(content) {

    const response = await ai.models.generateContent({
        model:"gemini-3.5-flash-lite",
        contents: content,
    });

    return response.text;
   
}

module.exports = { generateResponse }; 