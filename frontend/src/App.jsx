
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  AudioLines,
  CheckCircle2,
  Clock3,
  Heart,
  Headphones,
  MessageCircle,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Volume2,
  Waves,
  Send,
  Square,
  TrendingUp,
} from "lucide-react";
import "./App.css";

const API_URL = "http://127.0.0.1:8000";

const SKILLS = [
  { key: "empathy", label: "Empathy", icon: Heart },
  { key: "consent", label: "Consent", icon: ShieldCheck },
  { key: "dignity", label: "Dignity", icon: Waves },
  { key: "communication", label: "Communication", icon: Headphones },
];

function formatDate(date) {
  if (!date) return "Date unavailable";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function App() {
  const [sessionStarted, setSessionStarted] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [escalated, setEscalated] = useState(false);
  const [error, setError] = useState("");

  const [feedback, setFeedback] = useState("");
  const [feedbackScores, setFeedbackScores] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");

  const [performance, setPerformance] = useState(null);
  const [performanceLoading, setPerformanceLoading] = useState(true);
  const [performanceError, setPerformanceError] = useState("");

  const recognitionRef = useRef(null);
  const messagesEndRef = useRef(null);

  async function loadPerformance() {
    try {
      setPerformanceError("");

      const response = await fetch(`${API_URL}/api/performance`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load performance.");
      }

      setPerformance(data);
    } catch (err) {
      console.error("Performance loading error:", err);
      setPerformanceError("Unable to load performance data.");
    } finally {
      setPerformanceLoading(false);
    }
  }

  useEffect(() => {
    loadPerformance();
  }, []);

  function scrollToBottom() {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
      });
    }, 100);
  }

  function speak(text) {
    if (!voiceEnabled || !("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.lang = "en-US";

    window.speechSynthesis.speak(utterance);
  }

  function startSession() {
    const newSessionId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `session-${Date.now()}`;

    setSessionId(newSessionId);
    setMessages([]);
    setInput("");
    setError("");
    setEscalated(false);

    setFeedback("");
    setFeedbackScores(null);
    setFeedbackError("");
    setFeedbackLoading(false);

    setSessionStarted(true);

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  async function endSession() {
    if (loading || feedbackLoading) return;

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (!sessionId) return;

    if (messages.length === 0) {
      setError("Have a conversation with Margaret before ending the session.");
      return;
    }

    setFeedback("");
    setFeedbackScores(null);
    setFeedbackError("");
    setFeedbackLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/api/feedback/${sessionId}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not generate feedback."
        );
      }

      setFeedback(data.feedback);
      setFeedbackScores(data.scores || null);

      // Delete the active session only after feedback succeeds.
      try {
        await fetch(`${API_URL}/api/session/${sessionId}`, {
          method: "DELETE",
        });
      } catch (deleteError) {
        console.error("Session cleanup error:", deleteError);
      }

      setSessionStarted(false);
      setSessionId(null);
      setInput("");
      setIsListening(false);
      setEscalated(false);

      await loadPerformance();

    } catch (err) {
      console.error("Feedback error:", err);
      setFeedbackError(err.message);
    } finally {
      setFeedbackLoading(false);
    }
  }

  async function sendMessage(event) {
    event?.preventDefault();

    const message = input.trim();

    if (
      !message ||
      !sessionStarted ||
      loading ||
      escalated ||
      feedbackLoading
    ) {
      return;
    }

    setInput("");
    setError("");

    const studentMessage = {
      role: "user",
      text: message,
    };

    setMessages((previous) => [...previous, studentMessage]);
    setLoading(true);
    scrollToBottom();

    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session_id: sessionId,
          message,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Margaret could not respond."
        );
      }

      setSessionId(data.session_id);

      if (data.escalated) {
        setEscalated(true);
      } else {
        const margaretMessage = {
          role: "model",
          text: data.reply,
        };

        setMessages((previous) => [
          ...previous,
          margaretMessage,
        ]);

        speak(data.reply);
      }

      scrollToBottom();
    } catch (err) {
      console.error("Conversation error:", err);

      setError(
        err.message || "Connection problem. Please try again."
      );

      setInput(message);
      setMessages((previous) => previous.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }

  function toggleMicrophone() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(
        "Voice recognition is not supported in this browser. Try Chrome."
      );
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsListening(true);
      setError("");
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };

    recognition.onerror = (event) => {
      setError(`Microphone error: ${event.error}`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  const totalSessions = performance?.total_sessions ?? 0;
  const averageScore = performance?.average_score;
  const skillAverages = performance?.skill_averages ?? {};
  const sessionHistory = performance?.sessions ?? [];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Heart size={21} />
          </div>
          <div>
            <h2>margaret<span>.</span></h2>
            <p>CARE SIMULATION</p>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="nav-menu">
          <a className="nav-link active" href="#overview">
            <Activity size={18} /> Overview
          </a>

          <a className="nav-link" href="#session">
            <MessageCircle size={18} /> Simulation
          </a>

          <a className="nav-link" href="#feedback">
            <Heart size={18} /> My performance
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="support-card">
            <div className="support-icon">
              <ShieldCheck size={19} />
            </div>
            <h3>Practice with purpose.</h3>
            <p>
              Every interaction is an opportunity to provide more
              dignified care.
            </p>
          </div>

          <div className="profile">
            <div className="profile-avatar">ST</div>
            <div>
              <strong>Student workspace</strong>
              <span>Care trainee</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div>
            <span className="breadcrumb">
              Workspace / <strong>Overview</strong>
            </span>
          </div>

          <div className="topbar-right">
            <span className="secure-label">
              <ShieldCheck size={15} /> Private practice session
            </span>
            <div className="user-avatar">S</div>
          </div>
        </header>

        <section className="welcome-section">
          <div>
            <div className="eyebrow">
              <Sparkles size={14} /> YOUR CARE TRAINING SPACE
            </div>
            <h1>
              Care begins with <em>understanding.</em>
            </h1>
            <p className="welcome-description">
              Build confidence in compassionate communication through
              realistic care conversations.
            </p>
          </div>

          <div className="date-card">
            <span>YOUR NEXT STEP</span>
            <strong>One conversation.</strong>
            <small>A more thoughtful approach to care.</small>
          </div>
        </section>

        {/* LIVE PERFORMANCE STATISTICS */}
        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <span>Completed sessions</span>
              <MessageCircle size={18} />
            </div>
            <strong>
              {performanceLoading ? "..." : totalSessions}
            </strong>
            <small>Your completed conversations</small>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Average performance</span>
              <TrendingUp size={18} />
            </div>
            <strong>
              {averageScore !== null && averageScore !== undefined
                ? `${averageScore}/5`
                : "—"}
            </strong>
            <small>Across your completed sessions</small>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Core skills</span>
              <Heart size={18} />
            </div>
            <strong>04</strong>
            <small>Empathy, consent, dignity, communication</small>
          </div>
        </section>

        <section className="simulation-layout" id="session">
          <div className="simulation-main">
            <div className="section-heading">
              <div>
                <span className="section-kicker">
                  TODAY'S SCENARIO
                </span>
                <h2>Meet Margaret</h2>
              </div>
              <span className="scenario-tag">
                <span /> SCENARIO 01
              </span>
            </div>

            <div className="character-card">
              <div className="character-image">
                <img
                  src="/margaret.png"
                  alt="Margaret Wilson, an elderly resident"
                />
                <div className="character-status">
                  <span /> READY TO MEET YOU
                </div>
              </div>

              <div className="character-info">
                <div className="character-age">
                  82 YEARS OLD · RESIDENT
                </div>
                <h3>Margaret Wilson</h3>
                <p className="character-description">
                  Margaret has mild memory difficulties and is feeling
                  reluctant about taking a shower today. She values her
                  independence and wants to feel respected.
                </p>

                <div className="character-traits">
                  <span><Heart size={14} /> Values independence</span>
                  <span><MessageCircle size={14} /> Needs patience</span>
                  <span><ShieldCheck size={14} /> Consent matters</span>
                </div>

                <button
                  className="start-button"
                  onClick={sessionStarted ? endSession : startSession}
                  disabled={loading || feedbackLoading}
                >
                  {sessionStarted ? (
                    <Square size={17} />
                  ) : (
                    <Play size={17} />
                  )}

                  {feedbackLoading
                    ? "Generating feedback..."
                    : sessionStarted
                    ? "End conversation"
                    : "Begin simulation"}

                  <ArrowUpRight size={17} />
                </button>
              </div>
            </div>

            <div className="conversation-card">
              <div className="conversation-header">
                <div>
                  <h3>Conversation space</h3>
                  <p>
                    Your interaction with Margaret will appear here.
                  </p>
                </div>

                <span className="live-indicator">
                  <span />
                  {escalated
                    ? "PAUSED"
                    : sessionStarted
                    ? "SESSION ACTIVE"
                    : "WAITING"}
                </span>
              </div>

              <div className="conversation-messages">
                {!sessionStarted && messages.length === 0 && (
                  <div className="conversation-empty">
                    <div className="sound-circle">
                      <AudioLines size={27} />
                    </div>
                    <h3>A little patience goes a long way.</h3>
                    <p>
                      Start your simulation when you're ready to meet
                      Margaret.
                    </p>
                  </div>
                )}

                {sessionStarted && messages.length === 0 && (
                  <div className="conversation-empty">
                    <div className="sound-circle">
                      <AudioLines size={27} />
                    </div>
                    <h3>Margaret is ready to meet you.</h3>
                    <p>
                      Introduce yourself. Listen carefully and let the
                      conversation unfold.
                    </p>
                  </div>
                )}

                {messages.map((message, index) => (
                  <div
                    key={index}
                    className={`message-row ${
                      message.role === "user"
                        ? "student-row"
                        : "margaret-row"
                    }`}
                  >
                    <div className="message-avatar">
                      {message.role === "user" ? "S" : "M"}
                    </div>

                    <div className="message-content">
                      <span>
                        {message.role === "user" ? "You" : "Margaret"}
                      </span>
                      <div className="message-bubble">
                        {message.text}
                      </div>
                    </div>
                  </div>
                ))}

                {loading && (
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                    Margaret is thinking...
                  </div>
                )}

                {escalated && (
                  <div className="escalation-notice">
                    <ShieldCheck size={20} />
                    <div>
                      <strong>Simulation paused</strong>
                      <p>
                        Please speak with your trainer or supervisor
                        before continuing.
                      </p>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {error && (
                <div className="chat-error">{error}</div>
              )}

              <form
                className="chat-input-area"
                onSubmit={sendMessage}
              >
                <input
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={
                    sessionStarted
                      ? "Type your message to Margaret..."
                      : "Begin the simulation to start chatting"
                  }
                  disabled={
                    !sessionStarted ||
                    loading ||
                    escalated ||
                    feedbackLoading
                  }
                />

                <button
                  type="button"
                  className={`mic-button ${
                    isListening ? "listening" : ""
                  }`}
                  onClick={toggleMicrophone}
                  disabled={
                    !sessionStarted ||
                    loading ||
                    escalated ||
                    feedbackLoading
                  }
                  title="Speak your message"
                >
                  <Mic size={19} />
                </button>

                <button
                  type="submit"
                  className="send-button"
                  disabled={
                    !sessionStarted ||
                    loading ||
                    escalated ||
                    feedbackLoading ||
                    !input.trim()
                  }
                  aria-label="Send message"
                >
                  <Send size={18} />
                </button>
              </form>

              <div className="voice-controls">
                <div className="voice-hint">
                  <strong>
                    {isListening ? "Listening..." : "Voice interaction"}
                  </strong>
                  <span>
                    {sessionStarted
                      ? "Speak using your microphone or type a message"
                      : "Begin the simulation to enable voice"}
                  </span>
                </div>

                <button
                  className={`audio-button ${
                    voiceEnabled ? "audio-enabled" : ""
                  }`}
                  onClick={() => {
                    setVoiceEnabled(!voiceEnabled);

                    if (
                      voiceEnabled &&
                      "speechSynthesis" in window
                    ) {
                      window.speechSynthesis.cancel();
                    }
                  }}
                  title={
                    voiceEnabled
                      ? "Mute Margaret's voice"
                      : "Enable Margaret's voice"
                  }
                >
                  <Volume2 size={19} />
                </button>
              </div>
            </div>

            {/* PERFORMANCE DASHBOARD */}
            <div className="feedback-card" id="feedback">
              <div className="feedback-heading">
                <div>
                  <span className="section-kicker">
                    YOUR LEARNING ANALYTICS
                  </span>
                  <h2>My performance</h2>
                </div>

                <span className="feedback-icon">
                  <TrendingUp size={22} />
                </span>
              </div>

              {performanceError && (
                <p className="chat-error">{performanceError}</p>
              )}

              <div className="performance-overview">
                <div className="performance-total">
                  <span>COMPLETED SESSIONS</span>
                  <strong>{performanceLoading ? "..." : totalSessions}</strong>
                </div>

                <div className="performance-total">
                  <span>AVERAGE SCORE</span>
                  <strong>
                    {averageScore !== null && averageScore !== undefined
                      ? `${averageScore}/5`
                      : "—"}
                  </strong>
                </div>
              </div>

              <h3 className="performance-subheading">
                Your communication skills
              </h3>

              <div className="performance-skills">
                {SKILLS.map((skill) => {
                  const Icon = skill.icon;
                  const score = skillAverages[skill.key];

                  return (
                    <div className="performance-skill" key={skill.key}>
                      <div className="performance-skill-top">
                        <span>
                          <Icon size={16} />
                          {skill.label}
                        </span>
                        <strong>
                          {score !== null && score !== undefined
                            ? `${score}/5`
                            : "Not assessed"}
                        </strong>
                      </div>

                      <div className="score-track">
                        <div
                          className="score-fill"
                          style={{
                            width:
                              typeof score === "number"
                                ? `${(score / 5) * 100}%`
                                : "0%",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="performance-divider" />

              <div className="history-heading">
                <div>
                  <h3>Session history</h3>
                  <p>Your previous learning sessions</p>
                </div>
                <span>{totalSessions} TOTAL</span>
              </div>

              {performanceLoading ? (
                <div className="performance-empty">
                  Loading your learning history...
                </div>
              ) : sessionHistory.length === 0 ? (
                <div className="performance-empty">
                  <div className="sound-circle">
                    <Heart size={24} />
                  </div>

                  <h3>Your learning journey starts here.</h3>

                  <p>
                    Complete a conversation with Margaret to receive
                    feedback and start tracking your progress.
                  </p>
                </div>
              ) : (
                <div className="session-history">
                  {sessionHistory.map((session, index) => (
                    <div
                      className="history-item"
                      key={session.session_id}
                    >
                      <div className="history-item-top">
                        <div className="history-session-number">
                          <span>{index + 1}</span>
                          <div>
                            <strong>Practice session {totalSessions - index}</strong>
                            <small>
                              {formatDate(session.completed_at)}
                            </small>
                          </div>
                        </div>

                        <div className="history-score">
                          <strong>
                            {session.scores?.overall !== null &&
                            session.scores?.overall !== undefined
                              ? `${session.scores.overall}/5`
                              : "—"}
                          </strong>
                          <small>Overall</small>
                        </div>
                      </div>

                      <div className="history-mini-scores">
                        {SKILLS.map((skill) => {
                          const score =
                            session.scores?.skills?.[skill.key];

                          return (
                            <span key={skill.key}>
                              {skill.label}:{" "}
                              {score !== null && score !== undefined
                                ? `${score}/5`
                                : "N/A"}
                            </span>
                          );
                        })}
                      </div>

                      <details className="history-feedback">
                        <summary>View session feedback</summary>
                        <div className="feedback-content">
                          {session.feedback}
                        </div>
                      </details>
                    </div>
                  ))}
                </div>
              )}

              {feedback && (
                <div className="latest-feedback">
                  <h3>Latest session feedback</h3>
                  {feedbackScores?.overall !== null &&
                    feedbackScores?.overall !== undefined && (
                      <p className="latest-score">
                        Overall score: {feedbackScores.overall}/5
                      </p>
                    )}
                  <div className="feedback-content">{feedback}</div>
                </div>
              )}

              {feedbackLoading && (
                <p>Evaluating your conversation. Please wait...</p>
              )}

              {feedbackError && (
                <p className="chat-error">{feedbackError}</p>
              )}

              <p className="feedback-disclaimer">
                AI-generated educational feedback. This is not a
                validated clinical competency assessment.
              </p>
            </div>
          </div>

          <aside className="right-column">
            <div className="guidance-card">
              <div className="guidance-icon">
                <Sparkles size={19} />
              </div>
              <span className="section-kicker">
                A GENTLE REMINDER
              </span>
              <h3>It's about how you make her feel.</h3>
              <p>
                There isn't a perfect script. Focus on understanding
                Margaret, not just completing the task.
              </p>
              <div className="guidance-divider" />
              <div className="guidance-tip">
                <Heart size={17} />
                <span>Listen before you respond.</span>
              </div>
            </div>

            <div className="skills-card">
              <div className="skills-heading">
                <h3>What you'll practise</h3>
                <span>04 SKILLS</span>
              </div>

              <div className="skill-row">
                <div className="skill-icon empathy">
                  <Heart size={17} />
                </div>
                <div>
                  <strong>Empathy</strong>
                  <span>Recognise her feelings</span>
                </div>
              </div>

              <div className="skill-row">
                <div className="skill-icon consent">
                  <ShieldCheck size={17} />
                </div>
                <div>
                  <strong>Consent</strong>
                  <span>Respect her choices</span>
                </div>
              </div>

              <div className="skill-row">
                <div className="skill-icon dignity">
                  <Waves size={17} />
                </div>
                <div>
                  <strong>Dignity</strong>
                  <span>Preserve independence</span>
                </div>
              </div>

              <div className="skill-row">
                <div className="skill-icon communication">
                  <Headphones size={17} />
                </div>
                <div>
                  <strong>Communication</strong>
                  <span>Speak calmly and clearly</span>
                </div>
              </div>
            </div>

            <div className="privacy-note">
              <CheckCircle2 size={17} />
              <span>
                Fictional training scenario. No real resident data is used.
              </span>
            </div>
          </aside>
        </section>

        <footer className="footer">
          <span>
            margaret. <span>·</span> Care with compassion.
          </span>
          <span>AI-powered communication training</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
