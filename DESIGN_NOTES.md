# Margaret – AI Care Communication Training Simulator

## 1. Design Choices
Margaret is an AI-powered healthcare communication training simulator featuring an fictional 82-year-old resident with mild memory difficulties. The application uses Google's Gemini API to generate natural, context-aware responses.

The system uses prompt engineering and conversation history to maintain Margaret's personality, preferences, and responses throughout a session. The React frontend provides text and voice interaction, while the FastAPI backend handles AI requests, session management, and performance tracking.

## 2. Session Flow
1. The student starts a simulation.
2. The student communicates with Margaret using text or voice.
3. Margaret responds according to the student's communication style.
4. The application monitors for signs of genuine student distress and can pause the roleplay.
5. At the end, the system generates feedback on empathy, consent, dignity, and communication.
6. Feedback and performance scores are saved locally for future review.

## 3. Limitations
- Margaret is a simulated character, not a real patient.
- Responses depend on the availability and reliability of the Gemini API.
- The application does not provide medical advice.
- Conversation history is maintained during an active session but is not restored after a backend restart.
- Performance records are stored locally and are not shared across devices.

## 4. Cost Considerations
The prototype uses the Gemini API's free usage tier, subject to model-specific rate limits and quotas. No paid API billing is required for the current development setup. Hosting and deployment costs have not been included because the prototype currently runs locally.

## 5. Privacy and Safety
The simulator uses fictional patient information and should not receive real patient or student personal data. Local session records are excluded from Git version control. The system emphasizes consent, dignity, respectful communication, and escalation to a human trainer when a student appears genuinely distressed.

## 6. Future Improvements
- Add more realistic voice interaction.
- Improve distress detection and escalation.
- Introduce additional healthcare communication scenarios.
- Add downloadable performance reports.
- Deploy the application for trainer and student access.

## 7. Technology Stack
- Frontend: React, Vite, CSS
- Backend: Python, FastAPI
- AI: Google Gemini API
- Voice: Browser Speech Recognition and Speech Synthesis
- Storage: Local JSON-based performance records