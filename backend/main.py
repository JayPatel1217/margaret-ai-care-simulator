
import time
import os
import uuid
import json
import re

from pathlib import Path
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from google import genai

from margaret import build_prompt


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

load_dotenv(Path(__file__).with_name(".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = "gemini-3.8-flash"

DATA_DIR = Path(__file__).with_name("data")
PERFORMANCE_FILE = DATA_DIR / "performance.json"

app = FastAPI(
    title="Margaret AI Care Simulator",
    description="AI-powered care communication training",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Active conversations in memory
sessions = {}
session_start_times = {}

# Gemini client
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None


# --------------------------------------------------
# PERSISTENT PERFORMANCE STORAGE
# --------------------------------------------------

def load_performance():
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    if not PERFORMANCE_FILE.exists():
        return []

    try:
        with open(PERFORMANCE_FILE, "r", encoding="utf-8") as file:
            data = json.load(file)

        return data if isinstance(data, list) else []

    except (json.JSONDecodeError, OSError) as error:
        print("Performance storage read error:", error)
        return []


def save_performance(records):
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    temporary_file = PERFORMANCE_FILE.with_suffix(".tmp")

    with open(temporary_file, "w", encoding="utf-8") as file:
        json.dump(records, file, indent=2, ensure_ascii=False)

    temporary_file.replace(PERFORMANCE_FILE)


def extract_scores(feedback):
    skills = [
        "empathy",
        "consent",
        "dignity",
        "communication"
    ]

    scores = {}

    for skill in skills:
        pattern = rf"{skill}\s*:\s*(\d+(?:\.\d+)?)\s*/\s*5"
        match = re.search(pattern, feedback, re.IGNORECASE)

        if match:
            score = float(match.group(1))

            if 0 <= score <= 5:
                scores[skill] = score
            else:
                scores[skill] = None
        else:
            scores[skill] = None

    valid_scores = [
        score for score in scores.values()
        if score is not None
    ]

    overall = (
        round(sum(valid_scores) / len(valid_scores), 2)
        if valid_scores else None
    )

    return {
        "skills": scores,
        "overall": overall
    }


# --------------------------------------------------
# REQUEST MODEL
# --------------------------------------------------

class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=1000)


# --------------------------------------------------
# GEMINI RESPONSE
# --------------------------------------------------

def generate_ai_response(prompt):
    if not client:
        raise RuntimeError("Gemini API key not configured.")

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


# --------------------------------------------------
# BASIC ENDPOINTS
# --------------------------------------------------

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


# --------------------------------------------------
# CHAT ENDPOINT
# --------------------------------------------------

@app.post("/api/chat")
def chat(request: ChatRequest):
    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key not found."
        )

    session_id = request.session_id or str(uuid.uuid4())

    history = sessions.setdefault(session_id, [])

    if session_id not in session_start_times:
        session_start_times[session_id] = datetime.now(
            timezone.utc
        ).isoformat()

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

        history.pop()

        raise HTTPException(
            status_code=502,
            detail="Margaret could not respond. Please try again."
        )


# --------------------------------------------------
# SESSION FEEDBACK
# --------------------------------------------------

@app.get("/api/feedback/{session_id}")
def get_session_feedback(session_id: str):
    history = sessions.get(session_id)

    if not history:
        # Return previously saved feedback if already completed
        records = load_performance()

        existing = next(
            (
                item for item in records
                if item["session_id"] == session_id
            ),
            None
        )

        if existing:
            return {
                "session_id": session_id,
                "feedback": existing["feedback"],
                "scores": existing["scores"]
            }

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
- Evaluate only what actually happened.
- Do not give high scores just to be encouraging.
- Clearly identify forceful language.
- Recognise improvements if the student changed their approach.
- Never reward coercion.
- Give practical suggestions.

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
Give one example of a better sentence.

Keep the feedback concise, supportive, honest, and educational.
"""

    try:
        response = generate_ai_response(prompt)

        feedback = (
            response.text
            or "Feedback could not be generated. Please try again."
        )

        scores = extract_scores(feedback)

        started_at = session_start_times.get(session_id)

        record = {
            "session_id": session_id,
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "started_at": started_at,
            "duration_seconds": None,
            "message_count": len(history),
            "feedback": feedback,
            "scores": scores,
            "transcript": transcript
        }

        if started_at:
            start_time = datetime.fromisoformat(started_at)
            duration = (
                datetime.now(timezone.utc) - start_time
            ).total_seconds()

            record["duration_seconds"] = round(duration)

        records = load_performance()

        records.insert(0, record)

        save_performance(records)

        return {
            "session_id": session_id,
            "feedback": feedback,
            "scores": scores
        }

    except Exception as error:
        print("Feedback generation error:", str(error))

        raise HTTPException(
            status_code=502,
            detail="Could not generate feedback. Please try again."
        )


# --------------------------------------------------
# PERFORMANCE DASHBOARD API
# --------------------------------------------------

@app.get("/api/performance")
def get_performance():
    records = load_performance()

    skills = [
        "empathy",
        "consent",
        "dignity",
        "communication"
    ]

    skill_averages = {}

    for skill in skills:
        values = [
            record.get("scores", {}).get("skills", {}).get(skill)
            for record in records
        ]

        valid_values = [
            value for value in values
            if isinstance(value, (int, float))
            and 0 <= value <= 5
        ]

        skill_averages[skill] = (
            round(sum(valid_values) / len(valid_values), 2)
            if valid_values else None
        )

    overall_values = [
        record.get("scores", {}).get("overall")
        for record in records
    ]

    valid_overall = [
        value for value in overall_values
        if isinstance(value, (int, float))
        and 0 <= value <= 5
    ]

    average_score = (
        round(sum(valid_overall) / len(valid_overall), 2)
        if valid_overall else None
    )

    return {
        "total_sessions": len(records),
        "average_score": average_score,
        "skill_averages": skill_averages,
        "sessions": records
    }


# --------------------------------------------------
# END SESSION
# --------------------------------------------------

@app.delete("/api/session/{session_id}")
def end_session(session_id: str):
    sessions.pop(session_id, None)
    session_start_times.pop(session_id, None)

    return {
        "status": "session ended"
    }
