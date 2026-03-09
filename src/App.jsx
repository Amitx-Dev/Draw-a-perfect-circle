import { useState, useRef, useEffect, useCallback } from "react";

export default function App() {
  const canvasRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [points, setPoints] = useState([]);
  const [score, setScore] = useState(null);
  const [bestScore, setBestScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [idealCircle, setIdealCircle] = useState(null);

  // Resize canvas on mount and window resize
  useEffect(() => {
    const canvas = canvasRef.current;
    const resize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      drawGrid(canvas);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // Draw background grid
  const drawGrid = (canvas) => {
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  };

  // Get pointer position (mouse or touch)
  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return { x: src.clientX - rect.left, y: src.clientY - rect.top };
  };

  // Redraw user's stroke on canvas while drawing
  const draw = useCallback((pts) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid(canvas);
    if (pts.length < 2) return;

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.stroke();
  }, []);

  // Draw final result with ideal circle overlay
  const drawResult = useCallback((pts, sc, ideal) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid(canvas);

    // Dashed ideal circle
    ctx.strokeStyle = "rgba(99,102,241,0.3)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(ideal.cx, ideal.cy, ideal.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // User's stroke colored by score
    ctx.strokeStyle = sc >= 90 ? "#22c55e" : sc >= 70 ? "#f59e0b" : "#ef4444";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.stroke();
  }, []);

  // Evaluate how circular the drawn path is
  const evaluate = useCallback((pts) => {
    if (pts.length < 20) return null;

    // Centroid
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;

    // Radii
    const radii = pts.map((p) => Math.hypot(p.x - cx, p.y - cy));
    const avgR = radii.reduce((s, r) => s + r, 0) / radii.length;

    // Roundness: low std deviation of radius = more circular
    const variance =
      radii.reduce((s, r) => s + (r - avgR) ** 2, 0) / radii.length;
    const stdDev = Math.sqrt(variance);
    const roundness = Math.max(0, 1 - stdDev / avgR);

    // Closure: end point close to start point
    const closureDist = Math.hypot(
      pts[pts.length - 1].x - pts[0].x,
      pts[pts.length - 1].y - pts[0].y
    );
    const closure = Math.max(0, 1 - closureDist / (avgR * 2));

    // Coverage: angular spread should be ~360°
    const angles = pts.map((p) => Math.atan2(p.y - cy, p.x - cx));
    const sorted = [...angles].sort((a, b) => a - b);
    let maxGap = 0;
    for (let i = 1; i < sorted.length; i++)
      maxGap = Math.max(maxGap, sorted[i] - sorted[i - 1]);
    const wrapGap = sorted[0] + Math.PI * 2 - sorted[sorted.length - 1];
    maxGap = Math.max(maxGap, wrapGap);
    const coverage = Math.max(0, 1 - maxGap / (Math.PI * 0.5));

    const sc = Math.round(
      (roundness * 0.55 + closure * 0.25 + coverage * 0.2) * 100
    );
    return { score: Math.min(100, sc), cx, cy, r: avgR };
  }, []);

  // --- Event Handlers ---

  const startDraw = (e) => {
    e.preventDefault();
    setScore(null);
    setIdealCircle(null);
    const pos = getPos(e);
    setPoints([pos]);
    setDrawing(true);
    draw([pos]);
  };

  const moveDraw = (e) => {
    e.preventDefault();
    if (!drawing) return;
    setPoints((prev) => {
      const next = [...prev, getPos(e)];
      draw(next);
      return next;
    });
  };

  const endDraw = (e) => {
    e.preventDefault();
    if (!drawing) return;
    setDrawing(false);
    setAttempts((a) => a + 1);
    const result = evaluate(points);
    if (!result) return;
    setScore(result.score);
    setIdealCircle({ cx: result.cx, cy: result.cy, r: result.r });
    setBestScore((b) => Math.max(b, result.score));
    drawResult(points, result.score, {
      cx: result.cx,
      cy: result.cy,
      r: result.r,
    });
  };

  // Reset to blank state
  const reset = () => {
    setScore(null);
    setIdealCircle(null);
    setPoints([]);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid(canvas);
  };

  // Score → message mapping
  const getMessage = (s) => {
    if (s >= 97) return { text: "PERFECT! 🏆", color: "#22c55e" };
    if (s >= 90) return { text: "Excellent! ✨", color: "#22c55e" };
    if (s >= 80) return { text: "Great job! 🎯", color: "#3b82f6" };
    if (s >= 65) return { text: "Not bad! 👍", color: "#f59e0b" };
    if (s >= 45) return { text: "Keep trying! 💪", color: "#f97316" };
    return { text: "Needs work! 😅", color: "#ef4444" };
  };

  const getHint = (s) => {
    if (s >= 97) return "You might be a robot 🤖";
    if (s >= 90) return "Impressively round!";
    if (s >= 80) return "Very circular!";
    if (s >= 65) return "Somewhat circular";
    return "Try drawing slowly & smoothly";
  };

  const msg = score !== null ? getMessage(score) : null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: "100vw",
        height: "100vh",
        background: "#f9fafb",
        userSelect: "none",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          width: "100%",
          maxWidth: 640,
          padding: "0 16px",
          marginBottom: 12,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: 11, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 2 }}>Best</p>
          <p style={{ fontSize: 28, fontWeight: 700, color: "#374151" }}>{bestScore}%</p>
        </div>

        <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1f2937" }}>
          Draw a Perfect Circle
        </h1>

        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: 11, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 2 }}>Tries</p>
          <p style={{ fontSize: 28, fontWeight: 700, color: "#374151" }}>{attempts}</p>
        </div>
      </div>

      {/* Canvas Container */}
      <div style={{ position: "relative", width: "100%", maxWidth: 640, height: 420 }}>
        <canvas
          ref={canvasRef}
          style={{
            width: "100%",
            height: "100%",
            borderRadius: 16,
            border: "1px solid #e5e7eb",
            background: "#ffffff",
            boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
            cursor: "crosshair",
            touchAction: "none",
            display: "block",
          }}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
        />

        {/* Idle hint */}
        {score === null && points.length === 0 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <div style={{ fontSize: 56, opacity: 0.15, marginBottom: 8 }}>◯</div>
            <p style={{ color: "#9ca3af", fontSize: 14 }}>
              Draw a circle with your mouse or finger
            </p>
          </div>
        )}

        {/* Score overlay */}
        {score !== null && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                background: "rgba(255,255,255,0.85)",
                backdropFilter: "blur(6px)",
                borderRadius: 16,
                padding: "20px 40px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.1)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <p style={{ fontSize: 56, fontWeight: 900, color: msg.color, lineHeight: 1 }}>
                {score}%
              </p>
              <p style={{ fontSize: 20, fontWeight: 600, color: msg.color, marginTop: 6 }}>
                {msg.text}
              </p>
              <p style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>
                {getHint(score)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Try Again Button */}
      <button
        onClick={reset}
        style={{
          marginTop: 16,
          padding: "10px 28px",
          borderRadius: 999,
          background: "#4f46e5",
          color: "#fff",
          fontSize: 14,
          fontWeight: 600,
          border: "none",
          cursor: "pointer",
          boxShadow: "0 2px 8px rgba(79,70,229,0.4)",
          transition: "background 0.2s",
        }}
        onMouseOver={(e) => (e.target.style.background = "#4338ca")}
        onMouseOut={(e) => (e.target.style.background = "#4f46e5")}
      >
        Try Again
      </button>
    </div>
  );
}