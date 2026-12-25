# Margaret – AI Care Communication Training Simulator

An AI-powered healthcare communication training simulator that helps students practise compassionate, respectful, and person-centred communication with elderly residents.

## Overview

Margaret is a fictional 82-year-old resident with mild memory difficulties who is reluctant to take a shower.

Students interact with Margaret through text or voice and learn how to handle sensitive care conversations while respecting her independence, dignity, and consent.

## Key Features

- **AI-powered conversations:** Natural conversations with Margaret using Google Gemini.
- **Conversation memory:** Margaret uses previous conversation messages to maintain context.
- **Voice interaction:** Speech-to-text input and text-to-speech responses.
- **Emotional responses:** Margaret reacts differently to patient and forceful communication.
- **Distress detection:** Pauses the simulation when predefined distress phrases are detected.
- **AI-generated feedback:** Evaluates empathy, consent, dignity, and communication.
- **Interactive dashboard:** Provides a dedicated space for training and reviewing performance.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Styling | CSS |
| Backend | Python, FastAPI |
| AI Model | Google Gemini 3.8 Flash |
| AI Integration | Google GenAI SDK |
| Voice Input | Web Speech API |
| Voice Output | SpeechSynthesis API |

## Project Structure

```text
margaret-ai-simulator/
│
├── backend/
│   ├── main.py
│   ├── margaret.py
│   ├── .env
│   └── venv/
│
├── frontend/
│   ├── public/
│   │   └── margaret.png
│   └── src/
│       ├── App.jsx
│       ├── App.css
│       ├── index.css
│       └── main.jsx
│
└── README.md
```

## Installation and Setup

### Prerequisites

- Python 3.12
- Node.js and npm
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/JayPatel1217/margaret-ai-care-simulator
cd margaret-ai-simulator
```

### 2. Backend Setup

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn python-dotenv google-genai
```

Create a `.env` file inside the backend folder:

```env
GEMINI_API_KEY=your_api_key_here
```

Start the backend:

```powershell
uvicorn main:app --reload
```

Backend runs at:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 3. Frontend Setup

Open another terminal:

```powershell
cd frontend
npm install
npm install lucide-react
npm run dev
```

Frontend runs at:

`http://localhost:5173`

## How It Works

1. The student starts a simulation.
2. The student communicates with Margaret using text or voice.
3. The backend maintains the conversation history.
4. Gemini generates Margaret's responses based on her personality and previous messages.
5. The application detects predefined distress phrases and pauses the simulation when necessary.
6. At the end of the conversation, an AI-generated communication feedback report is produced.

## Limitations

- AI responses depend on external API availability and usage quotas.
- Speech recognition depends on browser support and microphone permissions.
- Distress detection currently uses predefined phrase matching and may miss certain expressions.
- AI-generated feedback is educational and is not a validated clinical competency assessment.
- Conversation history is stored in server memory and is not persistent across backend restarts.

## Privacy and Safety

- Margaret is a fictional character.
- No real resident or patient information is required.
- API credentials must be kept private and excluded from version control.
- The application is intended for educational practice, not real clinical decision-making.

## Future Improvements

- More advanced distress detection.
- Persistent session management.
- Improved voice interaction.
- Additional healthcare communication scenarios.
- More detailed performance analytics.

## Project Purpose

To help healthcare students develop empathy, patience, respectful communication, and an understanding of consent and dignity when interacting with elderly residents.

---

**Margaret – Care with compassion.**
