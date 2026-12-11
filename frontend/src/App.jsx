import ToolModal from "./ToolModal";
import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileText,
  History,
  Lightbulb,
  RefreshCw,
  Sparkles,
  Target,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import "./styles.css";

const demo = import.meta.env.VITE_DEMO === "true";
const API_URL = demo
  ? ""
  : import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function historyHeaders(create = false) {
  let key = localStorage.getItem("resumate-history");
  if (!key && create) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem("resumate-history", key);
  }
  if (!key) throw new Error("Save a report on this browser first.");
  return { "X-History-Key": key };
}

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      (Array.isArray(data.detail)
        ? data.detail.map((e) => e.msg).join(" ")
        : data.detail) || "Something went wrong. Please try again.",
    );
  return data;
}

function ScoreRing({ score }) {
  return (
    <div className="score-ring" style={{ "--score": `${score * 3.6}deg` }}>
      <div>
        <strong>{score}</strong>
        <span>/100</span>
      </div>
    </div>
  );
}

function App() {
  const [mode, setMode] = useState("targeted");
  const [save, setSave] = useState(false);
  const [useAI, setUseAI] = useState(false);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [file, setFile] = useState(null);
  const [report, setReport] = useState(null);
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTool, setActiveTool] = useState(null);
  const [toolInput, setToolInput] = useState("");
  const [toolResult, setToolResult] = useState(null);

  const headline =
    mode === "targeted"
      ? "Make your resume match the role."
      : "Build a resume that gets noticed.";
  const subhead =
    mode === "targeted"
      ? "Paste a job description to find missing keywords, skill gaps, and practical next steps."
      : "Get a clear health check for grammar, formatting, impact, and ATS readability.";

  const canAnalyze = file && (mode === "general" || jobDescription.trim());
  const scoreColor = useMemo(
    () =>
      report?.score >= 75
        ? "good"
        : report?.score >= 50
          ? "okay"
          : "needs-work",
    [report],
  );

  async function analyze(e) {
    e.preventDefault();
    setError("");
    setReport(null);
    setLoading(true);
    try {
      const body = new FormData();
      body.append("resume_file", file);
      body.append("use_ai", String(useAI));
      body.append("jd", mode === "targeted" ? jobDescription : "");
      body.append("job_title", mode === "targeted" ? jobTitle : "");
      setReport(
        await api("/analyze", {
          method: "POST",
          body,
          headers: save ? historyHeaders(true) : {},
        }),
      );
      if (save) loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadHistory() {
    setError("");
    try {
      setHistory(await api("/history", { headers: historyHeaders() }));
    } catch (err) {
      setHistory({ error: err.message });
    }
  }

  async function runTool(path, body) {
    setToolResult(null);
    try {
      const params =
        body instanceof FormData
          ? { body }
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            };
      setToolResult(await api(path, { method: "POST", ...params }));
    } catch (err) {
      setToolResult({ error: err.message });
    }
  }

  function openTool(tool) {
    setActiveTool(tool);
    setToolInput("");
    setToolResult(null);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top">
          <span className="brand-mark">
            <Sparkles size={18} />
          </span>{" "}
          resumate
        </a>
        <nav>
          <a href="#tools">Tools</a>
          {!demo && <a href="#history">History</a>}
        </nav>
        <button
          className="ghost-button"
          onClick={() => document.querySelector("#analyzer").scrollIntoView()}
        >
          Analyze resume <ArrowRight size={16} />
        </button>
      </header>

      <main id="top">
        <section className="hero">
          <div className="eyebrow">
            <span className="pulse" /> Built for students and early-career
            talent
          </div>
          <h1>
            {headline}
            <br />
            <em>Know exactly what to fix.</em>
          </h1>
          <p>{subhead}</p>
          <div className="hero-stats">
            <span>
              <CheckCircle2 size={17} /> Practical feedback
            </span>
            <span>
              <CheckCircle2 size={17} />{" "}
              {demo ? "Rule-based scoring" : "Local scoring"}
            </span>
            <span>
              <CheckCircle2 size={17} />{" "}
              {demo ? "No saved reports" : "Track progress"}
            </span>
          </div>
        </section>

        <section id="analyzer" className="workspace">
          <div className="panel form-panel">
            <div className="panel-heading">
              <div>
                <span className="step-label">01 / Upload</span>
                <h2>Start with your resume</h2>
              </div>
              <FileText className="heading-icon" />
            </div>
            <div className="mode-switch">
              <button
                className={mode === "targeted" ? "active" : ""}
                onClick={() => setMode("targeted")}
              >
                <Target size={17} /> Match a job
              </button>
              <button
                className={mode === "general" ? "active" : ""}
                onClick={() => setMode("general")}
              >
                <BarChart3 size={17} /> General check
              </button>
            </div>
            <form onSubmit={analyze}>
              <label className="dropzone">
                {file ? (
                  <>
                    <CheckCircle2 className="upload-success" size={27} />
                    <strong>{file.name}</strong>
                    <small>Click to replace</small>
                  </>
                ) : (
                  <>
                    <Upload size={27} />
                    <strong>Choose a resume</strong>
                    <small>PDF, DOCX, or TXT · Max 10 MB</small>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={(e) => setFile(e.target.files?.[0])}
                />
              </label>
              {demo ? (
                <p>
                  Free demo. Files are processed on the server. Use a sample or
                  remove private details before uploading.
                </p>
              ) : (
                <>
                  <label className="preferences">
                    <input
                      type="checkbox"
                      checked={save}
                      onChange={(e) => setSave(e.target.checked)}
                    />{" "}
                    Save report on the server for this browser
                  </label>
                  <label className="preferences">
                    <input
                      type="checkbox"
                      checked={useAI}
                      onChange={(e) => setUseAI(e.target.checked)}
                    />{" "}
                    Ask Gemini for edits. Sends resume text, job details and
                    report to Google.
                  </label>
                </>
              )}
              {mode === "targeted" && (
                <>
                  <label>
                    Target role <span className="optional">Optional</span>
                    <input
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="e.g. Frontend Developer Intern"
                    />
                  </label>
                  <label>
                    Job description <span className="required">Required</span>
                    <textarea
                      required
                      value={jobDescription}
                      onChange={(e) => setJobDescription(e.target.value)}
                      placeholder="Paste the job description here..."
                      rows="6"
                    />
                  </label>
                </>
              )}
              <button
                className="primary-button"
                disabled={!canAnalyze || loading}
              >
                {loading ? (
                  <>
                    <RefreshCw className="spin" size={17} /> Analyzing your
                    resume...
                  </>
                ) : (
                  <>
                    Get my feedback <ArrowRight size={17} />
                  </>
                )}
              </button>
            </form>
            {error && (
              <div className="error">
                <X size={17} /> {error}
              </div>
            )}
          </div>
          <div className="panel result-panel">
            {report ? (
              <>
                <div className="result-top">
                  <div>
                    <span className="step-label">Your report is ready</span>
                    <h2>
                      {report.mode === "targeted"
                        ? "Role match"
                        : "Resume health"}
                    </h2>
                  </div>
                  <span className={`score-badge ${scoreColor}`}>
                    {report.score >= 75
                      ? "Strong start"
                      : report.score >= 50
                        ? "On the way"
                        : "Room to grow"}
                  </span>
                </div>
                <div className="score-summary">
                  <ScoreRing score={report.score} />
                  <div>
                    <h3>{report.score}/100</h3>
                    <p>
                      {report.mode === "targeted"
                        ? "match score for this role"
                        : "overall resume score"}
                    </p>
                  </div>
                </div>
                <Feedback report={report} />
              </>
            ) : (
              <div className="empty-result">
                <div className="empty-icon">
                  <WandSparkles size={28} />
                </div>
                <h2>Your feedback will appear here</h2>
                <p>
                  Upload a resume and complete the form to get clear, actionable
                  recommendations.
                </p>
                <div className="mini-checks">
                  <span>
                    <CheckCircle2 size={16} /> What’s working
                  </span>
                  <span>
                    <CheckCircle2 size={16} /> What to improve
                  </span>
                  <span>
                    <CheckCircle2 size={16} /> Your next steps
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        <section id="tools" className="tools-section">
          <div className="section-intro">
            <span className="eyebrow">Go beyond a score</span>
            <h2>Small tools. Big improvements.</h2>
            <p>Turn vague feedback into something you can act on today.</p>
          </div>
          <div className="tool-grid">
            <Tool
              icon={<FileText />}
              title="ATS text check"
              text="Inspect text extracted from your file."
              action={() => openTool("ats")}
            />
            <Tool
              icon={<Lightbulb />}
              title="Project booster"
              text="Turn rough notes into stronger bullets."
              action={() => openTool("project")}
            />
            <Tool
              icon={<Target />}
              title="Skill proof checker"
              text="Find claims that need evidence."
              action={() => openTool("skills")}
            />
            <Tool
              icon={<WandSparkles />}
              title="Buzzword detector"
              text="Replace clichés with proof."
              action={() => openTool("buzzwords")}
            />
          </div>
        </section>

        {!demo && (
          <section id="history" className="history-section">
            <div className="section-intro">
              <span className="eyebrow">Your progress</span>
              <h2>Keep getting better.</h2>
              <p>See reports saved with this browser’s history key.</p>
            </div>
            <div className="history-card">
              <div className="history-search">
                <button
                  className="secondary-button"
                  onClick={() => loadHistory()}
                >
                  View history <History size={16} />
                </button>
              </div>
              {history?.analyses?.length ? (
                <div className="history-list">
                  {history.analyses.map((item) => (
                    <div className="history-row" key={item.id}>
                      <div>
                        <strong>
                          {item.job_title ||
                            (item.mode === "targeted"
                              ? "Targeted analysis"
                              : "General health check")}
                        </strong>
                        <small>
                          {new Date(item.created_at).toLocaleDateString()} ·{" "}
                          {item.filename}
                        </small>
                      </div>
                      <b className={item.score >= 75 ? "green" : ""}>
                        {item.score}/100
                      </b>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="history-empty">
                  <History size={22} />
                  <span>
                    {history?.error || "Your saved reports will show up here."}
                  </span>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer>
        <span className="brand">
          <span className="brand-mark">
            <Sparkles size={15} />
          </span>{" "}
          resumate
        </span>
        <span>Build a resume you’re proud to send.</span>
      </footer>
      {activeTool && (
        <ToolModal
          tool={activeTool}
          input={toolInput}
          setInput={setToolInput}
          result={toolResult}
          close={() => setActiveTool(null)}
          run={runTool}
        />
      )}
    </div>
  );
}

function Feedback({ report }) {
  const items =
    report.mode === "targeted"
      ? [
          ["Missing keywords", report.missing_keywords],
          ["Skill gaps", report.skill_gaps],
        ]
      : [
          ["Grammar notes", report.grammar_issues],
          ["Sections found", report.sections_found],
        ];
  return (
    <div className="feedback">
      {report.coaching && (
        <>
          <h3>Gemini edits</h3>
          <p>{report.coaching}</p>
        </>
      )}
      <h3>Start here</h3>
      {report.feedback?.map((item, i) => (
        <div className="feedback-line" key={i}>
          <CheckCircle2 size={17} />
          {item}
        </div>
      ))}
      {items.map(([title, list]) => (
        <div className="feedback-group" key={title}>
          <div>
            <strong>{title}</strong>
            <span>{list?.length || 0}</span>
          </div>
          {list?.length ? (
            <p>{list.slice(0, 7).join(" · ")}</p>
          ) : (
            <p className="positive">Nothing flagged here.</p>
          )}
        </div>
      ))}
      <h3 className="next-title">Your next steps</h3>
      {report.next_steps?.map((item, i) => (
        <div className="next-step" key={i}>
          <b>{i + 1}</b>
          {item}
        </div>
      ))}
    </div>
  );
}
function Tool({ icon, title, text, action }) {
  return (
    <button className="tool-card" onClick={action}>
      <div className="tool-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      <span>
        Try it <ArrowRight size={15} />
      </span>
    </button>
  );
}
export default App;
