/** Decorative, code-free illustrations of an AI agent run and a computer vision frame. */

const AGENT_STEPS = [
  { tag: "user", text: "Reply to today's refund requests and update the sheet." },
  { tag: "plan", text: "Read inbox → match orders → check policy → draft replies" },
  { tag: "tool", text: "crm.search(order_id) · 14 matches" },
  { tag: "tool", text: "policy.lookup('refund') · 30-day window" },
  { tag: "check", text: "2 replies need approval (over $200)" },
  { tag: "done", text: "12 sent · 2 waiting for you · sheet updated" }
];

const TAG_STYLES: Record<string, string> = {
  user: "text-ink/80",
  plan: "text-violet",
  tool: "text-cyan",
  check: "text-lime",
  done: "text-moss"
};

export function AgentConsole() {
  return (
    <div className="overflow-hidden rounded-xl border border-ink/10 bg-paper/80 font-mono text-[12px] leading-relaxed">
      <div className="flex items-center gap-1.5 border-b border-ink/10 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 text-[10px] uppercase tracking-[0.16em] text-ink/40">agent.run</span>
      </div>
      <ol className="space-y-1.5 p-3">
        {AGENT_STEPS.map((step, index) => (
          <li key={index} className="agent-line flex gap-2" style={{ animationDelay: `${index * 0.45}s` }}>
            <span className={`w-12 shrink-0 ${TAG_STYLES[step.tag]}`}>{step.tag}</span>
            <span className="text-ink/75">{step.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const BOXES = [
  { label: "person 0.97", x: 8, y: 22, w: 22, h: 62, tone: "border-lime text-lime" },
  { label: "box 0.94", x: 40, y: 52, w: 20, h: 26, tone: "border-cyan text-cyan" },
  { label: "box 0.91", x: 63, y: 56, w: 16, h: 22, tone: "border-cyan text-cyan" },
  { label: "forklift 0.89", x: 64, y: 16, w: 30, h: 34, tone: "border-violet text-violet" }
];

export function VisionFrame() {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-ink/10 bg-[linear-gradient(160deg,#0b1416,#05090b)]">
      <div
        aria-hidden
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage: "linear-gradient(rgba(56,226,214,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(56,226,214,0.12) 1px, transparent 1px)",
          backgroundSize: "24px 24px"
        }}
      />
      {/* Simple shapes standing in for a warehouse scene. */}
      <div aria-hidden className="absolute bottom-0 left-0 right-0 h-[22%] bg-ink/[0.06]" />
      <div aria-hidden className="absolute left-[12%] top-[26%] h-[56%] w-[14%] rounded-t-full bg-ink/15" />
      <div aria-hidden className="absolute left-[42%] top-[55%] h-[22%] w-[16%] rounded-sm bg-ink/[0.12]" />
      <div aria-hidden className="absolute left-[65%] top-[59%] h-[18%] w-[12%] rounded-sm bg-ink/[0.12]" />
      <div aria-hidden className="absolute left-[67%] top-[20%] h-[28%] w-[24%] rounded-md bg-ink/10" />
      {BOXES.map((box) => (
        <div key={box.label} className={`absolute border-2 ${box.tone}`} style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }}>
          <span className="absolute -top-5 left-[-2px] whitespace-nowrap bg-paper/90 px-1 font-mono text-[10px]">{box.label}</span>
        </div>
      ))}
      <div className="scanline" aria-hidden />
      <div className="absolute bottom-2 right-2 rounded bg-paper/85 px-2 py-1 font-mono text-[10px] text-ink/70">
        CAM-03 · 30 fps · 4 objects
      </div>
    </div>
  );
}
