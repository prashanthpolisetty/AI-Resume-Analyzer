import { useState } from "react";
import { X, Sparkles } from "lucide-react";
export default function ToolModal({
  tool,
  input,
  setInput,
  result,
  close,
  run,
}) {
  const config = {
    ats: [
      "Text preview",
      "Choose a PDF, DOCX or TXT to view its extracted text.",
      "/debug-text",
    ],
    project: [
      "Project booster",
      "What did you build? Include tools, users, or an outcome if you have them.",
      "/boost-project",
    ],
    skills: [
      "Skill proof checker",
      "Paste your resume text. Add claimed skills separated by commas above.",
      "/validate-skills",
    ],
    buzzwords: [
      "Buzzword detector",
      "Paste the resume text you want to improve.",
      "/check-buzzwords",
    ],
  }[tool];
  const [skills, setSkills] = useState("");
  const [upload, setUpload] = useState(null);
  const submit = () => {
    if (tool === "project") run("/boost-project", { notes: input });
    if (tool === "skills")
      run("/validate-skills", {
        skills: skills.split(","),
        resume_text: input,
      });
    if (tool === "buzzwords") run("/check-buzzwords", { resume_text: input });
    if (tool === "ats" && upload) {
      const form = new FormData();
      form.append("resume_file", upload);
      run("/debug-text", form);
    }
  };
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button aria-label="Close tool" className="modal-close" onClick={close}>
          <X />
        </button>
        <span className="eyebrow">Helpful tool</span>
        <h2>{config[0]}</h2>
        <p>{config[1]}</p>
        {tool === "skills" && (
          <input
            className="modal-input"
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder="Python, React, SQL"
          />
        )}
        {tool === "ats" ? (
          <input
            type="file"
            aria-label="Resume preview"
            accept=".pdf,.docx,.txt"
            onChange={(e) => setUpload(e.target.files[0])}
          />
        ) : (
          <textarea
            className="modal-textarea"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              tool === "project"
                ? "Built a campus events app..."
                : "Paste text here..."
            }
            rows="8"
          />
        )}
        <button
          disabled={tool === "ats" && !upload}
          className="primary-button"
          onClick={submit}
        >
          {tool === "ats" ? "Preview text" : "Get suggestions"}{" "}
          <Sparkles size={16} />
        </button>
        {result && (
          <div className="tool-result">
            <strong>Result</strong>
            <pre>
              {result.text || result.error || JSON.stringify(result, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
