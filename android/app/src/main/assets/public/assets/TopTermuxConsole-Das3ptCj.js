import { r as __toESM } from "./rolldown-runtime-DmbVjlHr.js";
import { r as require_react, t as require_jsx_runtime } from "./react_vendor-bryvzHt-.js";
import { Rt as Copy, Yt as ChevronDown, at as LoaderCircle, et as Maximize2, h as Terminal, m as Trash2, n as X, qt as ChevronUp, t as Zap, z as Play } from "./ui_icons-BiBKu8x9.js";
import { l as getCurrentIdToken, w as executeTermuxBridgeCommand } from "./index-C59_jt4s.js";
// src/components/TopTermuxConsole.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var QUICK_CMDS = [
	"pkg update && pkg upgrade -y",
	"ls -la",
	"uname -a",
	"node -v && npm -v"
];
var TopTermuxConsole = ({ open, isAdmin = false, adminEmail, adminUid, onClose, onOpenFullLinux, onToast }) => {
	const [collapsed, setCollapsed] = (0, import_react.useState)(false);
	const [cmdInput, setCmdInput] = (0, import_react.useState)("");
	const [running, setRunning] = (0, import_react.useState)(false);
	const [entries, setEntries] = (0, import_react.useState)([{
		id: "init",
		cmd: "termux-status",
		out: "BNX Termux Bridge Ready. Type a shell command or AI query below for live output.",
		source: "bridge",
		at: (/* @__PURE__ */ new Date()).toLocaleTimeString()
	}]);
	const outputRef = (0, import_react.useRef)(null);
	if (!open) return null;
	const runCommand = async (rawCmd) => {
		const clean = (rawCmd ?? cmdInput).trim();
		if (!clean || running) return;
		setRunning(true);
		if (!rawCmd) setCmdInput("");
		const entryId = `tx_${Date.now()}`;
		try {
			const bridgeRes = await executeTermuxBridgeCommand(clean);
			if (bridgeRes.ok && bridgeRes.method === "termux-launch") setEntries((prev) => [...prev, {
				id: entryId,
				cmd: clean,
				out: bridgeRes.message || "Executed via Termux Bridge.",
				source: "bridge",
				at: (/* @__PURE__ */ new Date()).toLocaleTimeString()
			}].slice(-25));
			else {
				const idToken = await getCurrentIdToken();
				setEntries((prev) => [...prev, {
					id: entryId,
					cmd: clean,
					out: "Streaming output…",
					source: "ai",
					at: (/* @__PURE__ */ new Date()).toLocaleTimeString()
				}].slice(-25));
				const res = await fetch("/api/linux-ai/query", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						...idToken ? { Authorization: `Bearer ${idToken}` } : {}
					},
					body: JSON.stringify({
						prompt: clean,
						mode: "terminal",
						stream: true,
						lowLatency: true,
						adminEmail: isAdmin ? adminEmail : void 0,
						adminUid: isAdmin ? adminUid : void 0
					})
				});
				if ((res.headers.get("content-type") || "").includes("text/event-stream") && res.body) {
					const reader = res.body.getReader();
					const decoder = new TextDecoder();
					let buf = "";
					let accumulated = "";
					while (true) {
						const { done, value } = await reader.read();
						if (done) break;
						buf += decoder.decode(value, { stream: true });
						const lines = buf.split("\n");
						buf = lines.pop() ?? "";
						for (const rawLine of lines) {
							const line = rawLine.trim();
							if (!line.startsWith("data:")) continue;
							const payload = line.slice(5).trim();
							if (!payload || payload === "[DONE]") continue;
							try {
								const evt = JSON.parse(payload);
								if (evt.error) accumulated = evt.error;
								else if (evt.delta) accumulated += evt.delta;
								const snap = accumulated.slice(0, 1800);
								if (snap) setEntries((prev) => prev.map((e) => e.id === entryId ? {
									...e,
									out: snap
								} : e));
							} catch {}
						}
					}
					if (!accumulated.trim()) setEntries((prev) => prev.map((e) => e.id === entryId ? {
						...e,
						out: bridgeRes.message || `Command queued: ${clean}`
					} : e));
				} else {
					const data = await res.json().catch(() => ({}));
					const output = data.text || data.reply || data.output || data.error || bridgeRes.message || `Command queued: ${clean}`;
					setEntries((prev) => prev.map((e) => e.id === entryId ? {
						...e,
						out: String(output).slice(0, 1800)
					} : e));
				}
			}
			window.setTimeout(() => {
				outputRef.current?.scrollTo({
					top: outputRef.current.scrollHeight,
					behavior: "smooth"
				});
			}, 40);
		} catch {
			setEntries((prev) => prev.map((e) => e.id === entryId ? {
				...e,
				out: "Bridge offline — command copied for manual Termux run.",
				source: "bridge"
			} : e));
			navigator.clipboard?.writeText(clean).catch(() => void 0);
		} finally {
			setRunning(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
		"aria-label": "Interactive Termux Display",
		className: "relative z-20 mx-auto w-full max-w-4xl px-3 pt-2 sm:px-4",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "overflow-hidden rounded-2xl border border-emerald-500/35 bg-[#040914]/95 text-slate-100 shadow-lg backdrop-blur-xl",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-2 border-b border-emerald-500/20 px-3 py-1.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => setCollapsed((v) => !v),
					className: "flex min-w-0 items-center gap-2 text-left",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3.5 w-3.5 shrink-0 text-emerald-400" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate font-mono text-[11px] font-bold text-emerald-300",
							children: "Termux Console"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "inline-flex shrink-0 items-center gap-0.5 font-mono text-[9px] font-semibold tracking-wider text-cyan-400 uppercase",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-2.5 w-2.5 text-emerald-400" }), "FAST STREAM"]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex shrink-0 items-center gap-1",
					children: [
						onOpenFullLinux && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onOpenFullLinux,
							title: "Open Full Linux AI Environment",
							className: "flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-cyan-300",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Maximize2, { className: "h-3.5 w-3.5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setEntries([]),
							title: "Clear console",
							className: "flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-rose-300",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setCollapsed((v) => !v),
							title: collapsed ? "Expand console" : "Collapse console",
							className: "flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white",
							children: collapsed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "h-3.5 w-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "h-3.5 w-3.5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onClose,
							title: "Hide Termux Console",
							className: "flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-rose-400",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" })
						})
					]
				})]
			}), !collapsed && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2 p-2.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: outputRef,
						className: "max-h-36 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-black/70 p-2.5 font-mono text-[11px] leading-relaxed",
						children: entries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-slate-500",
							children: "Terminal output cleared. Run a command below."
						}) : entries.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-0.5 border-b border-slate-800/70 pb-1.5 last:border-b-0 last:pb-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2 text-emerald-300",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "truncate",
									children: ["$ ", entry.cmd]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										navigator.clipboard?.writeText(entry.out).then(() => {
											onToast("Terminal output কপি হয়েছে");
										});
									},
									className: "shrink-0 text-slate-500 hover:text-cyan-300",
									title: "Copy output",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3 w-3" })
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
								className: "whitespace-pre-wrap break-words text-[10px] text-slate-200",
								children: entry.out
							})]
						}, entry.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap items-center gap-1.5",
						children: QUICK_CMDS.map((q) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void runCommand(q),
							className: "rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono text-[10px] text-slate-300 transition hover:border-emerald-400/60 hover:text-emerald-300",
							children: q
						}, q))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: (e) => {
							e.preventDefault();
							runCommand();
						},
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: cmdInput,
							onChange: (e) => setCmdInput(e.target.value),
							placeholder: "pkg install python, ls -la, or ask Linux command…",
							className: "min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 font-mono text-[11px] text-emerald-200 placeholder-slate-500 outline-none focus:border-emerald-400"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: running || !cmdInput.trim(),
							className: "inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-[11px] font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50",
							children: [running ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "h-3 w-3" }), "Run"]
						})]
					})
				]
			})]
		})
	});
};
export { TopTermuxConsole };
