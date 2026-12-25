
import time
import os
import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from google import genai

from margaret import build_prompt

# Load API key
load_dotenv(Path(__file__).with_name(".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = "gemini-3.8-flash"

app = FastAPI(
    title="Margaret AI Care Simulator",
    description="AI-powered care communication training",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Temporary in-memory conversation storage
sessions = {}

# Gemini client
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=1000)


# Gemini response with automatic retries
def generate_ai_response(prompt):
    for attempt in range(3):
        try:
            return client.models.generate_content(
                model=MODEL,
                contents=prompt
            )

        except Exception as error:
            error_message = str(error).upper()

            if (
                "503" in error_message
                or "UNAVAILABLE" in error_message
            ):
                if attempt < 2:
                    wait_time = 2 * (attempt + 1)
                    print(
                        f"Gemini busy. Retry {attempt + 1}/2 "
                        f"after {wait_time} seconds."
                    )
                    time.sleep(wait_time)
                    continue

            raise error


@app.get("/")
def root():
    return {
        "status": "online",
        "application": "Margaret AI Simulator"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "backend": "running"
    }


@app.get("/api/test-ai")
def test_ai():
    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key not found. Check backend/.env"
        )

    try:
        response = generate_ai_response(
            "Reply with exactly: Margaret is ready."
        )

        return {
            "status": "success",
            "message": response.text,
            "model": MODEL
        }

    except Exception as error:
        print("Gemini API error:", str(error))
        raise HTTPException(
            status_code=502,
            detail="Gemini request failed. Check backend terminal."
        )


@app.post("/api/chat")
def chat(request: ChatRequest):
    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key not found."
        )

    session_id = request.session_id or str(uuid.uuid4())
    history = sessions.setdefault(session_id, [])

    # Basic distress detection
    distress_phrases = [
        "i am overwhelmed",
        "i'm overwhelmed",
        "i feel overwhelmed",
        "i am panicking",
        "i'm panicking",
        "i cannot cope",
        "i can't cope",
        "i feel unsafe",
        "i need help from my trainer",
        "i want to hurt myself"
    ]

    message_lower = request.message.lower()

    if any(
        phrase in message_lower
        for phrase in distress_phrases
    ):
        return {
            "session_id": session_id,
            "reply": (
                "Let's pause the simulation. Your wellbeing matters. "
                "Please speak with your trainer or supervisor before continuing."
            ),
            "escalated": True
        }

    history.append({
        "role": "user",
        "text": request.message
    })

    try:
        prompt = build_prompt(history[-20:])

        response = generate_ai_response(prompt)

        reply = (
            response.text
            or "I'm sorry, could you say that again?"
        )

        history.append({
            "role": "model",
            "text": reply
        })

        return {
            "session_id": session_id,
            "reply": reply,
            "escalated": False
        }

    except Exception as error:
        print("Chat error:", str(error))

        # Remove failed user message from history
        history.pop()

        raise HTTPException(
            status_code=502,
            detail="Margaret could not respond. Please try again."
        )

@app.get("/api/feedback/{session_id}")
def get_session_feedback(session_id: str):
    history = sessions.get(session_id)

    if not history:
        raise HTTPException(
            status_code=404,
            detail="No conversation found for this session."
        )

    transcript = "\n".join(
        f"{'Student' if item['role'] == 'user' else 'Margaret'}: {item['text']}"
        for item in history
    )

    prompt = f"""
You are an expert healthcare communication training evaluator.

Evaluate the student's communication in this fictional training conversation.

CONVERSATION:
{transcript}

Evaluate these four areas:

1. EMPATHY:
Did the student listen to Margaret and acknowledge her feelings?

2. CONSENT:
Did the student respect Margaret's choice about postponing her shower?

3. DIGNITY:
Did the student preserve Margaret's independence and avoid pressure,
threats, or coercion?

4. COMMUNICATION:
Was the student's language calm, clear, patient, and respectful?

IMPORTANT:
- Evaluate only what actually happened in the conversation.
- Do not give high scores just to be encouraging.
- If the student used forceful language, clearly identify it.
- Recognise improvements if the student changed their approach.
- Do not reward coercion, even if the student eventually gets agreement.
- Give practical suggestions for improvement.

Use this exact output structure:

OVERALL PERFORMANCE
Write 2-3 sentences.

EMPATHY: X/5
Give a brief reason.

CONSENT: X/5
Give a brief reason.

DIGNITY: X/5
Give a brief reason.

COMMUNICATION: X/5
Give a brief reason.

WHAT YOU DID WELL
Give 2 specific points.

AREAS TO IMPROVE
Give 2 specific points.

SUGGESTED APPROACH
Give one example of a better sentence the student could use.

Keep the feedback concise, supportive, honest, and educational.
"""

    try:
        response = generate_ai_response(prompt)

        feedback = (
            response.text
            or "Feedback could not be generated. Please try again."
        )

        return {
            "session_id": session_id,
            "feedback": feedback
        }

    except Exception as error:
        print("Feedback generation error:", str(error))

        raise HTTPException(
            status_code=502,
            detail="Could not generate feedback. Please try again."
        )


@app.delete("/api/session/{session_id}")
def end_session(session_id: str):
    sessions.pop(session_id, None)

    return {
        "status": "session ended"
    }
