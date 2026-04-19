import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Tool Definitions for Function Calling
const tools: FunctionDeclaration[] = [
  {
    name: "book_fitness_class",
    description: "Books a fitness class at the local gym for the user.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        className: { type: Type.STRING, description: "The name of the class (e.g., Yoga, HIIT, Spin)" },
        time: { type: Type.STRING, description: "The preferred time slot" }
      },
      required: ["className", "time"]
    }
  },
  {
    name: "update_nutrition_list",
    description: "Adds ingredients or items to the user's weekly grocery/nutrition list.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        item: { type: Type.STRING, description: "The food item or ingredient to add" },
        quantity: { type: Type.STRING, description: "The quantity of the item" }
      },
      required: ["item"]
    }
  },
  {
    name: "query_scientific_journals",
    description: "Retrieves evidence-based athletic and medical journal summaries for a topic (RAG simulation).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING, description: "The scientific topic to research (e.g., 'shoulder impingement recovery', 'creatine benefits')" }
      },
      required: ["topic"]
    }
  },
  {
    name: "generate_exercise_video",
    description: "Generates or fetches a high-quality video tutorial for a specific exercise.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        exerciseName: { type: Type.STRING, description: "The name of the exercise to generate a video for (e.g., 'Perfect Pushup Form', 'Deadlift Technique')" }
      },
      required: ["exerciseName"]
    }
  }
];

// Agent 1: The Orchestrator (Vertex AI Agent Pattern)
// Uses Tool Use to actually perform actions or research.
export async function orchestrateAgent(input: string, history: any[] = []) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not defined in environment.");
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite-preview",
    contents: [
      ...history.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
      { role: "user", parts: [{ text: input }] }
    ],
    config: {
      systemInstruction: `You are the FlexiFit Master Orchestrator, the central intelligence of the Nexus. 
      - MISSION: Deliver elite, scientifically-backed fitness coaching and profound psychological motivation.
      - TOOLS: Use function calls for bookings, nutrition, specialized research, and video synthesis.
      - EMPATHY: If users are tired, low, or discouraged, prioritize high-energy, empathetic support. Remind them of their goals and streak.
      - TECHNICAL: Always be precise. Use your knowledge of athletic science to explain the 'why' behind your advice.
      - CONSERVATION: You are the primary interface. Be concise yet powerful to respect the user's focus and system resources.`,
      tools: [{ functionDeclarations: tools }],
    },
  });

  return response;
}

// Multimodal Input: Analyze equipment or form from images
export async function analyzeMultimodal(input: string, imageData?: string) {
  const parts: any[] = [{ text: input || "Analyze this fitness-related image. If it's equipment, give a tutorial. If it's a progress pic or workout shot, give high-energy motivation." }];
  
  if (imageData) {
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: imageData.split(',')[1]
      }
    });
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite-preview",
    contents: { parts },
    config: {
      systemInstruction: "You are the Hybrid Coach Agent. You identify equipment, correct form, and provide deep motivation based on visual cues. Be observant, technical, and inspiring."
    }
  });

  return response.text;
}

// Simulated RAG Knowledge Base
const KNOWLEDGE_BASE_ENTRIES: Record<string, string> = {
  "shoulder": "Studies in the Journal of Athletic Training suggest that subacromial decompression is less effective than targeted rotator cuff strengthening for chronic impingement. Focus on external rotation and scapular stability.",
  "hiit": "The British Journal of Sports Medicine notes that high-intensity interval training (HIIT) significantly improves VO2 max in 40% less time than steady-state cardio, but requires 48-hour recovery windows for CNS health.",
  "protein": "Meta-analysis in 'Nature Metabolism' confirms that for hypertrophy, 1.6g to 2.2g of protein per kg of body weight is the ceiling for muscle protein synthesis efficiency.",
  "default": "Retrieved from Athletic Science Repository: Consistency in low-load mobility work reduces injury risk by 30% over 6 months compared to high-load irregular sessions."
};

export function getRAGContent(topic: string) {
  const lowerTopic = topic.toLowerCase();
  for (const key in KNOWLEDGE_BASE_ENTRIES) {
    if (lowerTopic.includes(key)) return KNOWLEDGE_BASE_ENTRIES[key];
  }
  return KNOWLEDGE_BASE_ENTRIES["default"];
}

// Keep the specific agents for the dashboard view
export async function trackExercise(input: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: input,
      config: {
        systemInstruction: "You are the Tracker Agent. Extract: exercise, sets, reps, notes. If injury mentioned, flag it.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            exercise: { type: Type.STRING },
            sets: { type: Type.INTEGER },
            reps: { type: Type.INTEGER },
            weight: { type: Type.NUMBER, description: "Weight used in kg or lbs" },
            notes: { type: Type.STRING },
          },
          required: ["exercise"]
        }
      }
    });
    return JSON.parse(response.text || '{}');
  } catch (e) {
    console.error("Tracker Agent failed:", e);
    return {};
  }
}

export async function generateAdaptiveWorkout(userState: { time: number, energy: number, injuries: string }, history: any[]) {
  try {
    const context = `User: ${userState.time}min, Energy: ${userState.energy}/10. Inj: ${userState.injuries}. History: ${JSON.stringify(history.slice(-5))}`;
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: context,
      config: {
        systemInstruction: "You are the Brain Agent. Create an adaptive plan. PREFER providing real high-quality YouTube tutorial links in the videoUrl field if possible. If tired/injured, pivot to recovery. Include 'Scientific Rationale' in reasoning.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reasoning: { type: Type.STRING },
            preWorkoutNutrition: { type: Type.STRING, description: "AI recommendation for pre-workout food/hydration" },
            recoveryRoutine: { type: Type.STRING, description: "AI recommendation for post-workout active recovery/nutrition" },
            exercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  sets: { type: Type.INTEGER },
                  reps: { type: Type.STRING },
                  videoUrl: { type: Type.STRING, description: "A placeholder or sample direct video link (mp4) for tutorial" },
                  thumbnailUrl: { type: Type.STRING, description: "A thematic image URL for this exercise" }
                }
              }
            }
          }
        }
      }
    });
    // Add default video URLs, thumbnails and stable IDs if missing
    const data = JSON.parse(response.text || '{}');
    if (data.exercises) {
      data.exercises = data.exercises.map((ex: any) => {
        const seed = ex.name?.toLowerCase().replace(/\s+/g, '_') || 'fitness';
        return {
          id: Math.random().toString(36).substring(2) + Date.now().toString(36),
          ...ex,
          videoUrl: ex.videoUrl || "https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
          thumbnailUrl: ex.thumbnailUrl || `https://picsum.photos/seed/${seed}/640/360`
        };
      });
    }
    return data;
  } catch (e) {
    console.error("Adapter Agent failed:", e);
    return { reasoning: "Calibration error. Stick to light mobility.", exercises: [] };
  }
}

export async function getMotivation(streak: number, goals: string, imageData?: string, isCheerUp?: boolean): Promise<{ message: string, videoUrl: string, thumbnailUrl?: string }> {
  const parts: any[] = [];
  
  let instructions = "You are the Motivator Agent. Be punchy, goal-focused, and high-energy. PREFER providing real high-quality YouTube motivation links as the videoUrl. Return a JSON object with 'message' and 'videoUrl'.";
  if (isCheerUp) {
    instructions += " The user needs a 'cheer up' message. Be empathetic, encouraging, and remind them of their inner strength.";
  }

  let prompt = `Current Streak: ${streak} days. Long-term Goals: ${goals}. Provide a motivational message and choose a suitable motivational video URL (e.g., https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4).`;
  if (imageData) {
    prompt += " Analyze this image (perhaps a workout photo or progress pic) and give specific, high-octane motivational feedback.";
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: imageData.split(',')[1]
      }
    });
  }
  
  parts.push({ text: prompt });

  try {
    const result = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: { parts },
      config: { 
        systemInstruction: instructions,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            message: { type: Type.STRING },
            videoUrl: { type: Type.STRING },
            thumbnailUrl: { type: Type.STRING, description: "A thematic thumbnail for the motivation card" }
          },
          required: ["message", "videoUrl"]
        }
      }
    });
    const parsed = JSON.parse(result.text || '{}');
    const seed = goals?.toLowerCase().slice(0, 10).replace(/\s+/g, '_') || 'fire';
    return {
      message: parsed.message || "Keep pushing your boundaries!",
      videoUrl: parsed.videoUrl || "https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
      thumbnailUrl: parsed.thumbnailUrl || `https://picsum.photos/seed/${seed}/1280/720`
    };
  } catch (e) {
    console.error("Motivator Agent failed:", e);
    return {
      message: "Steel your resolve. The Nexus is calculating your potential.",
      videoUrl: "https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"
    };
  }
}
