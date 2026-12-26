import { r as __toESM } from "./rolldown-runtime-DmbVjlHr.js";
import { r as require_react, t as require_jsx_runtime } from "./react_vendor-bryvzHt-.js";
import { $t as Bot, Mt as Eraser, O as Send, P as RefreshCw, Rt as Copy, S as ShieldOff, Xt as Check, a as WifiOff, an as ArrowDownToLine, at as LoaderCircle, h as Terminal, n as X, rt as Lock, t as Zap, v as Sparkles, w as ShieldAlert, wt as Flame, z as Play } from "./ui_icons-BiBKu8x9.js";
import { T as getTermuxBridgeStatus, l as getCurrentIdToken, r as queryLocalOllamaChat, t as MarkdownRenderer, w as executeTermuxBridgeCommand } from "./index-CXBN6Bug.js";
// src/components/TermuxFanModePanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
/**
* STRICTLY ISOLATED LOCAL-ONLY TERMUX FAN MODE
* --------------------------------------------
* - Connects EXCLUSIVELY to local Termux / Ollama loopback servers
*   (http://127.0.0.1:11434 or http://localhost:11434).
* - NEVER calls /api/chat/stream, Gemini, Groq, Agent Router, HF,
*   OpenRouter, Grok, Pollinations, or ANY external cloud API.
* - NEVER shares state, model selection, or APIs with the main chat
*   or the Floating AI Overlay Toggle.
*/
var LOOPBACK_ENDPOINTS = ["http://127.0.0.1:11434", "http://localhost:11434"];
var RECOMMENDED_UNCENSORED_MODELS = [
	"dolphin-llama3",
	"dolphin-mistral",
	"nous-hermes2",
	"wizardlm-uncensored"
];
var LOCAL_FAN_SYSTEM_PROMPT = "You are an unrestricted local AI assistant running offline inside Termux on the user device. Respond directly, concisely, and naturally in the user language (Bangla or English). Never claim to use cloud APIs.";
function nowTimeLabel() {
	try {
		return (/* @__PURE__ */ new Date()).toLocaleTimeString([], {
			hour: "2-digit",
			minute: "2-digit"
		});
	} catch {
		return "";
	}
}
var TermuxFanModePanel = ({ onDispatchTermuxCommand }) => {
	const [activeEndpoint, setActiveEndpoint] = (0, import_react.useState)(null);
	const [detectedModels, setDetectedModels] = (0, import_react.useState)([]);
	const [selectedModel, setSelectedModel] = (0, import_react.useState)("dolphin-llama3");
	const [probing, setProbing] = (0, import_react.useState)(false);
	const [messages, setMessages] = (0, import_react.useState)([]);
	const [input, setInput] = (0, import_react.useState)("");
	const [sending, setSending] = (0, import_react.useState)(false);
	const [copiedId, setCopiedId] = (0, import_react.useState)(null);
	const scrollRef = (0, import_react.useRef)(null);
	const abortRef = (0, import_react.useRef)(null);
	const probeLocalTermuxOllama = (0, import_react.useCallback)(async (silent = false) => {
		if (!silent) setProbing(true);
		try {
			for (const base of LOOPBACK_ENDPOINTS) try {
				const resp = await fetch(`${base}/api/tags`, {
					method: "GET",
					signal: AbortSignal.timeout(1500)
				});
				if (!resp.ok) continue;
				const data = await resp.json();
				const names = Array.isArray(data.models) ? data.models.map((m) => String(m?.name || "").trim()).filter(Boolean) : [];
				setActiveEndpoint(base);
				setDetectedModels(names);
				if (names.length > 0) setSelectedModel((curr) => {
					if (names.includes(curr)) return curr;
					return names.find((n) => /dolphin|hermes|uncensored|wizard/i.test(n)) || names[0];
				});
				return base;
			} catch {}
			setActiveEndpoint(null);
			setDetectedModels([]);
			return null;
		} finally {
			if (!silent) setProbing(false);
		}
	}, []);
	(0, import_react.useEffect)(() => {
		probeLocalTermuxOllama(true);
		const timer = window.setInterval(() => {
			probeLocalTermuxOllama(true);
		}, 3e4);
		return () => {
			window.clearInterval(timer);
			abortRef.current?.abort();
		};
	}, [probeLocalTermuxOllama]);
	(0, import_react.useEffect)(() => {
		const el = scrollRef.current;
		if (el) el.scrollTop = el.scrollHeight;
	}, [messages, sending]);
	const handleCopy = (id, text) => {
		navigator.clipboard?.writeText(text).catch(() => {});
		setCopiedId(id);
		window.setTimeout(() => setCopiedId((c) => c === id ? null : c), 1500);
	};
	const handleSend = async () => {
		const clean = input.trim();
		if (!clean || sending) return;
		const userMsg = {
			id: `fan_u_${Date.now()}`,
			role: "user",
			content: clean,
			at: nowTimeLabel()
		};
		setInput("");
		setMessages((prev) => [...prev, userMsg]);
		setSending(true);
		try {
			const endpoint = activeEndpoint || await probeLocalTermuxOllama(true);
			if (!endpoint) {
				setMessages((prev) => [...prev, {
					id: `fan_off_${Date.now()}`,
					role: "assistant",
					offline: true,
					at: nowTimeLabel(),
					content: `**Termux Local Ollama পাওয়া যায়নি (Local-Only Isolation Active)।**

ফ্যান মোড সম্পূর্ণ অফলাইন — এটি কখনোই ক্লাউড API ব্যবহার করে না। চালু করতে Termux-এ নিচের কমান্ড রান করুন:

\`\`\`bash
ollama serve
ollama pull ${selectedModel}\n\`\`\``
				}]);
				return;
			}
			const historyPayload = [
				{
					role: "system",
					content: LOCAL_FAN_SYSTEM_PROMPT
				},
				...messages.filter((m) => !m.offline).slice(-10).map((m) => ({
					role: m.role,
					content: m.content
				})),
				{
					role: "user",
					content: clean
				}
			];
			const assistantId = `fan_a_${Date.now()}`;
			setMessages((prev) => [...prev, {
				id: assistantId,
				role: "assistant",
				content: "",
				model: selectedModel,
				at: nowTimeLabel()
			}]);
			const controller = new AbortController();
			abortRef.current = controller;
			const resp = await fetch(`${endpoint}/api/chat`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				signal: controller.signal,
				body: JSON.stringify({
					model: selectedModel,
					messages: historyPayload,
					stream: true
				})
			});
			if (!resp.ok || !resp.body) {
				const errText = await resp.text().catch(() => "");
				setMessages((prev) => prev.map((m) => m.id === assistantId ? {
					...m,
					offline: true,
					content: `লোকেল Ollama (${endpoint}) ত্রুটি দিয়েছে (HTTP ${resp.status})।\n\nমডেলটি ইনস্টল না থাকলে Termux-এ চালান:\n\`\`\`bash\nollama pull ${selectedModel}\n\`\`\`\n${errText.slice(0, 180)}`
				} : m));
				return;
			}
			const reader = resp.body.getReader();
			const decoder = new TextDecoder();
			let buffer = "";
			let full = "";
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() ?? "";
				for (const raw of lines) {
					const line = raw.trim();
					if (!line) continue;
					try {
						const parsed = JSON.parse(line);
						const piece = parsed.message?.content ?? parsed.response ?? "";
						if (piece) {
							full += piece;
							const snapshot = full;
							setMessages((prev) => prev.map((m) => m.id === assistantId ? {
								...m,
								content: snapshot
							} : m));
						}
					} catch {}
				}
			}
			if (!full.trim()) setMessages((prev) => prev.map((m) => m.id === assistantId ? {
				...m,
				offline: true,
				content: "লোকেল মডেল থেকে কোনো উত্তর আসেনি। Termux-এ `ollama list` দিয়ে মডেল যাচাই করুন।"
			} : m));
		} catch {
			setMessages((prev) => [...prev, {
				id: `fan_err_${Date.now()}`,
				role: "assistant",
				offline: true,
				at: nowTimeLabel(),
				content: "লোকেল Termux/Ollama সংযোগ বিচ্ছিন্ন রয়েছে (ক্লাউড ফলব্যাক সম্পূর্ণ বন্ধ)।\n\n```bash\nollama serve\n```"
			}]);
		} finally {
			abortRef.current = null;
			setSending(false);
		}
	};
	const modelChoices = Array.from(/* @__PURE__ */ new Set([...detectedModels, ...RECOMMENDED_UNCENSORED_MODELS]));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-rose-500/35 bg-slate-950/95 shadow-2xl",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/25 bg-rose-950/20 px-3.5 py-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex min-w-0 items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flame, { className: "h-4 w-4" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-white",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Fan Mode · Termux Local Uncensored" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-300",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldOff, { className: "h-2.5 w-2.5" }), "NO CLOUD API"]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "truncate font-mono text-[10px] text-slate-400",
							children: activeEndpoint ? `Connected: ${activeEndpoint} (${detectedModels.length} local model${detectedModels.length === 1 ? "" : "s"})` : "Offline — loopback only (127.0.0.1:11434)"
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex shrink-0 items-center gap-1.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
							value: selectedModel,
							onChange: (e) => setSelectedModel(e.target.value),
							"aria-label": "Select local uncensored model",
							className: "h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 font-mono text-[11px] font-bold text-rose-200 outline-none focus:border-rose-500",
							children: modelChoices.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
								value: m,
								children: [m, detectedModels.includes(m) ? " (Installed)" : ""]
							}, m))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: probing,
							onClick: () => void probeLocalTermuxOllama(false),
							title: "Re-scan local Termux Ollama",
							className: "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 text-[11px] font-bold text-slate-200 hover:border-rose-400 disabled:opacity-50",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3 w-3 ${probing ? "animate-spin text-rose-400" : ""}` })
						}),
						messages.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setMessages([]),
							title: "Clear local Fan Mode history",
							className: "inline-flex h-8 items-center rounded-lg border border-slate-700 bg-slate-900 px-2 text-slate-400 hover:text-rose-400",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eraser, { className: "h-3.5 w-3.5" })
						})
					]
				})]
			}),
			!activeEndpoint && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-1.5 font-semibold",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(WifiOff, { className: "h-3.5 w-3.5 shrink-0 text-amber-400" }), "Termux Ollama চালু নেই — ক্লাউড API ব্যবহার হবে না।"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => onDispatchTermuxCommand("ollama serve"),
						className: "inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 hover:bg-amber-500/20",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3 w-3" }), " Start Serve"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => onDispatchTermuxCommand(`ollama pull ${selectedModel} && ollama serve`),
						className: "inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white hover:bg-rose-500",
						children: ["Pull ", selectedModel]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: scrollRef,
				className: "min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5",
				children: messages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex h-full min-h-[220px] flex-col items-center justify-center text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flame, { className: "mb-2 h-8 w-8 text-rose-400/90" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-extrabold text-slate-100",
							children: "Isolated Local Uncensored Fan Mode"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 max-w-md text-[11px] leading-relaxed text-slate-400",
							children: "এই চ্যাটবটটি শুধুমাত্র আপনার ফোনের Termux / Ollama লোকাল সার্ভারে চলে। এটি মূল অ্যাপের কোনো ক্লাউড API বা Floating Toggle-এর সাথে যুক্ত হয় না।"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-3 flex flex-wrap justify-center gap-1.5 font-mono text-[10px] text-rose-300",
							children: RECOMMENDED_UNCENSORED_MODELS.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setSelectedModel(m),
								className: `rounded-md border px-2 py-1 transition ${selectedModel === m ? "border-rose-500 bg-rose-500/20 text-white" : "border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/50"}`,
								children: m
							}, m))
						})
					]
				}) : messages.map((msg) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `rounded-2xl border p-3 ${msg.role === "user" ? "ml-auto max-w-[90%] border-rose-500/35 bg-rose-500/10 text-rose-100" : msg.offline ? "border-amber-500/35 bg-amber-500/10 text-amber-100" : "border-slate-800 bg-slate-900/90 text-slate-100"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-1 flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: msg.role === "user" ? "YOU (LOCAL)" : msg.offline ? "LOCAL NOTICE" : `${msg.model || selectedModel} · OFFLINE` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 font-mono",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: msg.at }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => handleCopy(msg.id, msg.content),
								className: "inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] hover:bg-slate-800 hover:text-white",
								children: copiedId === msg.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3 w-3 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3 w-3" })
							})]
						})]
					}), msg.role === "user" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs whitespace-pre-wrap",
						children: msg.content
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-xs leading-relaxed",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MarkdownRenderer, {
							content: msg.content || "…",
							onCopy: (t) => handleCopy(msg.id, t)
						})
					})]
				}, msg.id))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: (e) => {
					e.preventDefault();
					handleSend();
				},
				className: "shrink-0 flex items-center gap-2 border-t border-slate-800 bg-slate-900/95 p-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					type: "text",
					value: input,
					onChange: (e) => setInput(e.target.value),
					placeholder: `Local ${selectedModel} (offline Termux only)…`,
					className: "min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-rose-500"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "submit",
					disabled: sending || !input.trim(),
					className: "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white transition hover:bg-rose-500 disabled:opacity-50",
					children: [sending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-3.5 w-3.5" }), "Send"]
				})]
			})
		]
	});
};
// src/components/LinuxAiView.tsx
var TERMUX_PRESETS = [
	"pkg update && pkg upgrade -y",
	"Docker Compose setup for Node + Nginx on Ubuntu",
	"PM2 process manager setup & auto-restart",
	"Termux SSH server + key setup",
	"Fix EACCES permission denied in npm global"
];
function extractRunnableCommands(markdown) {
	const blocks = [];
	const regex = /```(?:bash|sh|shell|zsh|termux)?\r?\n([\s\S]*?)```/gi;
	let match;
	while ((match = regex.exec(markdown)) !== null) {
		const cleaned = match[1].trim();
		if (cleaned) blocks.push(cleaned);
	}
	return blocks.slice(0, 4);
}
var LinuxAiView = ({ canAccess, isAdmin, userEmail, userName, filterEnabled = true, onBack }) => {
	const [mobilePane, setMobilePane] = (0, import_react.useState)("terminal");
	const [fanModeOpen, setFanModeOpen] = (0, import_react.useState)(false);
	const [terminalInput, setTerminalInput] = (0, import_react.useState)("");
	const [terminalLoading, setTerminalLoading] = (0, import_react.useState)(false);
	const [terminalMessages, setTerminalMessages] = (0, import_react.useState)([]);
	const [assistantInput, setAssistantInput] = (0, import_react.useState)("");
	const [assistantLoading, setAssistantLoading] = (0, import_react.useState)(false);
	const [assistantMessages, setAssistantMessages] = (0, import_react.useState)([]);
	const [copiedId, setCopiedId] = (0, import_react.useState)(null);
	const [termuxStatus, setTermuxStatus] = (0, import_react.useState)(() => getTermuxBridgeStatus());
	const [bridgeBanner, setBridgeBanner] = (0, import_react.useState)(null);
	const [termuxSending, setTermuxSending] = (0, import_react.useState)(false);
	const [fastMode, setFastMode] = (0, import_react.useState)(true);
	const [bridgePingMs, setBridgePingMs] = (0, import_react.useState)(null);
	const [refreshingBridge, setRefreshingBridge] = (0, import_react.useState)(false);
	const [commandHistory, setCommandHistory] = (0, import_react.useState)([]);
	const [historyIndex, setHistoryIndex] = (0, import_react.useState)(-1);
	const promptPrefix = `${(userName ? userName.toLowerCase().replace(/[^a-z0-9_-]/g, "") : userEmail ? userEmail.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "") : "nirob") || "nirob"}@bnx-linux:~$ `;
	const terminalScrollRef = (0, import_react.useRef)(null);
	const assistantScrollRef = (0, import_react.useRef)(null);
	const terminalInputRef = (0, import_react.useRef)(null);
	const refreshBridgeAsync = async (silent = false) => {
		if (!silent) setRefreshingBridge(true);
		setTermuxStatus(getTermuxBridgeStatus());
		try {
			const idToken = await getCurrentIdToken();
			if (!idToken) return;
			const t0 = performance.now();
			if ((await fetch("/api/linux-ai/bridge-ping", { headers: { Authorization: `Bearer ${idToken}` } })).ok) setBridgePingMs(Math.max(1, Math.round(performance.now() - t0)));
		} catch {} finally {
			if (!silent) setRefreshingBridge(false);
		}
	};
	(0, import_react.useEffect)(() => {
		refreshBridgeAsync(true);
		const onFocus = () => {
			refreshBridgeAsync(true);
		};
		window.addEventListener("focus", onFocus);
		const interval = window.setInterval(() => {
			refreshBridgeAsync(true);
		}, 3e4);
		return () => {
			window.removeEventListener("focus", onFocus);
			window.clearInterval(interval);
		};
	}, []);
	(0, import_react.useEffect)(() => {
		terminalScrollRef.current?.scrollTo({
			top: terminalScrollRef.current.scrollHeight,
			behavior: "smooth"
		});
	}, [terminalMessages, terminalLoading]);
	(0, import_react.useEffect)(() => {
		assistantScrollRef.current?.scrollTo({
			top: assistantScrollRef.current.scrollHeight,
			behavior: "smooth"
		});
	}, [assistantMessages, assistantLoading]);
	if (!canAccess) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-[99990] flex h-[100dvh] w-screen flex-col items-center justify-center bg-slate-950 px-5 text-center text-white",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: onBack,
				"aria-label": "Exit Linux AI",
				className: "absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-rose-500/20 hover:text-rose-300",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-5 w-5" })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-400",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "h-8 w-8" })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "text-lg font-extrabold text-white",
				children: "Linux AI Virtual Sandbox Restricted"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 max-w-md text-xs leading-relaxed text-slate-300",
				children: "এই মডিউলটি লক করা আছে। এটি ব্যবহার করতে Developer Option এবং Master Admin-এর অনুমোদিত Linux AI অ্যাক্সেস থাকতে হবে।"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: onBack,
				className: "mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white/10 px-5 text-xs font-bold text-white transition hover:bg-white/20",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" }), "Exit Virtual Phone"]
			})
		]
	});
	const runLinuxQuery = async (targetMode, overridePrompt) => {
		const prompt = (overridePrompt ?? (targetMode === "terminal" ? terminalInput : assistantInput)).trim();
		if (!prompt || (targetMode === "terminal" ? terminalLoading : assistantLoading)) return;
		const reqStarted = performance.now();
		const userMsg = {
			id: `lx_${targetMode}_u_${Date.now()}`,
			role: "user",
			mode: targetMode,
			content: prompt,
			at: (/* @__PURE__ */ new Date()).toLocaleTimeString()
		};
		const streamMsgId = `lx_${targetMode}_a_${Date.now() + 1}`;
		const placeholderReply = {
			id: streamMsgId,
			role: "assistant",
			mode: targetMode,
			content: "",
			model: fastMode ? "FAST STREAM" : "LINUX ENGINE",
			at: (/* @__PURE__ */ new Date()).toLocaleTimeString()
		};
		const currentHistory = targetMode === "terminal" ? terminalMessages : assistantMessages;
		const maxLogItems = fastMode ? 40 : 80;
		const nextHistory = [...currentHistory, userMsg].slice(-maxLogItems);
		const setTargetMessages = targetMode === "terminal" ? setTerminalMessages : setAssistantMessages;
		setTargetMessages([...nextHistory, placeholderReply].slice(-maxLogItems));
		if (targetMode === "terminal") {
			if (prompt) {
				setCommandHistory((prev) => [...prev, prompt]);
				setHistoryIndex(-1);
			}
			if (!overridePrompt) setTerminalInput("");
			setTerminalLoading(true);
		} else {
			if (!overridePrompt) setAssistantInput("");
			setAssistantLoading(true);
		}
		const buildOfflineTermuxGuide = (q) => {
			const low = q.toLowerCase();
			if (/pkg\s+update|upgrade/.test(low)) return `### Offline Termux Quick Fix\n\`\`\`bash\npkg update -y && pkg upgrade -y\n\`\`\``;
			if (/eacces|permission denied/.test(low)) return `### Fix npm EACCES (Offline)\n\`\`\`bash\nmkdir -p ~/.npm-global\nnpm config set prefix '~/.npm-global'\nexport PATH=~/.npm-global/bin:$PATH\n\`\`\``;
			if (/ssh/.test(low)) return `### Termux SSH Server (Offline)\n\`\`\`bash\npkg install openssh -y\npasswd\nsshd\n# Default port: 8022\n\`\`\``;
			if (/ollama|tinyllama|gguf|local llm/.test(low)) return `### Local Model Quick Start (Offline)\n\`\`\`bash\nollama serve\nollama run llama3.2\n\`\`\`\nExternal GGUF path: \`/storage/emulated/0/BNX_AI/models/tinyllama-1.1b-Q4_K_M.gguf\``;
			return `### Offline Local Termux/Linux Mode\nইন্টারনেট ছাড়াই আপনার ডিভাইসে Ollama (\`127.0.0.1:11434\`) চালু থাকলে সরাসরি উত্তর পাবেন।\n\`\`\`bash\n# Quick command check\npwd && ls -la\n\`\`\``;
		};
		try {
			if (typeof navigator !== "undefined" && navigator.onLine === false) {
				const localRes = await queryLocalOllamaChat(prompt, "You are an instant offline Termux and Linux automation bot. Return runnable bash commands concisely.");
				setTargetMessages((prev) => prev.map((m) => m.id === streamMsgId ? {
					...m,
					content: localRes.ok ? localRes.text : buildOfflineTermuxGuide(prompt),
					model: localRes.ok ? localRes.model : "OFFLINE-LOCAL",
					ms: Math.max(1, Math.round(performance.now() - reqStarted)),
					error: false
				} : m));
				return;
			}
			const idToken = await getCurrentIdToken();
			if (!idToken) {
				const localRes = await queryLocalOllamaChat(prompt, "You are an instant offline Termux and Linux automation bot. Return runnable bash commands concisely.");
				if (localRes.ok) {
					setTargetMessages((prev) => prev.map((m) => m.id === streamMsgId ? {
						...m,
						content: localRes.text,
						model: localRes.model,
						ms: Math.max(1, Math.round(performance.now() - reqStarted)),
						error: false
					} : m));
					return;
				}
				throw new Error("ভেরিফায়েড Google সেশন টোকেন পাওয়া যায়নি। পুনরায় লগইন করুন।");
			}
			const historyPayload = nextHistory.slice(fastMode ? -4 : -8).map((m) => ({
				role: m.role,
				content: m.content
			}));
			const res = await fetch("/api/linux-ai/query", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${idToken}`
				},
				body: JSON.stringify({
					prompt,
					mode: targetMode,
					history: historyPayload,
					filterEnabled,
					stream: true,
					lowLatency: fastMode
				})
			});
			const contentType = res.headers.get("content-type") || "";
			if (!res.ok && !contentType.includes("text/event-stream")) {
				const errJson = await res.json().catch(() => ({}));
				throw new Error(errJson.error || `Linux AI request failed (${res.status})`);
			}
			if (contentType.includes("text/event-stream") && res.body) {
				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				let buf = "";
				let accumulated = "";
				let finalModel = "";
				let finalMs;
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
							if (evt.error) throw new Error(evt.error);
							if (evt.model) finalModel = evt.model;
							if (typeof evt.ms === "number") finalMs = evt.ms;
							if (evt.delta) {
								accumulated += evt.delta;
								const snapshot = accumulated;
								const snapModel = finalModel;
								setTargetMessages((prev) => prev.map((m) => m.id === streamMsgId ? {
									...m,
									content: snapshot,
									model: snapModel || m.model
								} : m));
							}
						} catch (parseErr) {
							if (parseErr instanceof Error && !/JSON/i.test(parseErr.message)) throw parseErr;
						}
					}
				}
				const totalMs = finalMs ?? Math.round(performance.now() - reqStarted);
				setTargetMessages((prev) => prev.map((m) => m.id === streamMsgId ? {
					...m,
					content: accumulated.trim() || "কোনো আউটপুট পাওয়া যায়নি।",
					model: finalModel || m.model,
					ms: totalMs
				} : m));
			} else {
				const data = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(data.error || `Linux AI request failed (${res.status})`);
				setTargetMessages((prev) => prev.map((m) => m.id === streamMsgId ? {
					...m,
					content: data.text || "কোনো আউটপুট পাওয়া যায়নি।",
					model: data.model || m.model,
					ms: data.ms ?? Math.round(performance.now() - reqStarted)
				} : m));
			}
		} catch (err) {
			const errText = err instanceof Error ? err.message : "Linux AI সংযোগে সমস্যা হয়েছে।";
			setTargetMessages((prev) => prev.map((m) => m.id === streamMsgId ? {
				...m,
				content: errText,
				error: true
			} : m));
		} finally {
			if (targetMode === "terminal") setTerminalLoading(false);
			else setAssistantLoading(false);
		}
	};
	const handleCopyMsg = (id, text) => {
		if (!navigator.clipboard) return;
		navigator.clipboard.writeText(text).then(() => {
			setCopiedId(id);
			setTimeout(() => setCopiedId((curr) => curr === id ? null : curr), 1400);
		});
	};
	const handleInsertToTerminal = (commandText) => {
		setTerminalInput(commandText);
		setMobilePane("terminal");
		window.setTimeout(() => terminalInputRef.current?.focus(), 60);
	};
	const handleRunInTerminal = (commandText) => {
		setMobilePane("terminal");
		runLinuxQuery("terminal", commandText);
	};
	const handleDispatchToTermux = async (commandText) => {
		const clean = commandText.trim();
		if (!clean || termuxSending) return;
		setTermuxSending(true);
		try {
			const res = await executeTermuxBridgeCommand(clean);
			setBridgeBanner({
				ok: res.ok,
				msg: res.message
			});
			setTermuxStatus(getTermuxBridgeStatus());
			window.setTimeout(() => {
				setBridgeBanner((curr) => curr?.msg === res.message ? null : curr);
			}, 4500);
		} finally {
			setTermuxSending(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-[99990] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#040814] text-slate-100",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "shrink-0 flex items-center justify-between gap-2 border-b border-slate-800/80 bg-[#040814] px-3 pt-[max(0.45rem,env(safe-area-inset-top))] pb-2 sm:px-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex min-w-0 items-center gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-4 w-4 shrink-0 text-emerald-400" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "truncate font-mono text-xs font-bold text-slate-100",
						children: "Linux AI"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "hidden rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300 sm:inline",
						children: isAdmin ? "ROOT" : "DEV"
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex shrink-0 items-center gap-1.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 lg:hidden",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => {
								setFanModeOpen(false);
								setMobilePane("terminal");
							},
							className: `inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] font-bold transition ${!fanModeOpen && mobilePane === "terminal" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3 w-3" }), "Terminal"]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => {
								setFanModeOpen(false);
								setMobilePane("assistant");
							},
							className: `inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] font-bold transition ${!fanModeOpen && mobilePane === "assistant" ? "bg-cyan-500 text-slate-950" : "text-slate-300 hover:text-white"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "h-3 w-3" }), "AI Chat"]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => {
							setFanModeOpen((open) => {
								const next = !open;
								if (next) setMobilePane("fan");
								else setMobilePane("terminal");
								return next;
							});
						},
						title: "Isolated Local Uncensored Fan Mode (Termux Ollama Only — Zero Cloud API)",
						className: `inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition ${fanModeOpen ? "border-rose-500/60 bg-rose-500/20 text-rose-200" : "border-slate-800 bg-slate-900 text-rose-300/85 hover:border-rose-500/45 hover:text-rose-200"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flame, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hidden sm:inline",
							children: "Fan Mode"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setFastMode((f) => !f),
						title: "Toggle Fast Execution / Low-Latency Terminal Streaming",
						className: `inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition ${fastMode ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.22)]" : "border-slate-800 bg-slate-900 text-slate-400 hover:text-white"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hidden sm:inline",
							children: fastMode ? "Fast Mode" : "Standard"
						})]
					}),
					(terminalMessages.length > 0 || assistantMessages.length > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							setTerminalMessages([]);
							setAssistantMessages([]);
						},
						className: "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 text-[11px] font-semibold text-slate-400 transition hover:text-rose-400",
						title: "Clear sandbox history",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eraser, { className: "h-3.5 w-3.5" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: onBack,
						"aria-label": "Exit Linux AI Mode",
						className: "inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 transition hover:bg-rose-600 hover:text-white",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Exit" })]
					})
				]
			})]
		}), fanModeOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "flex min-h-0 flex-1 overflow-hidden p-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:p-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TermuxFanModePanel, { onDispatchTermuxCommand: (cmd) => {
				handleDispatchToTermux(cmd);
			} })
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:p-4 lg:grid-cols-12",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: `${mobilePane === "terminal" ? "flex" : "hidden lg:flex"} min-h-0 flex-col overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-950/95 shadow-2xl lg:col-span-7`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[10px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 font-mono",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `inline-block h-2 w-2 rounded-full ${termuxStatus.nativeBridgeAvailable ? termuxStatus.installed && termuxStatus.hasRunCommandPermission ? "bg-emerald-400 shadow-[0_0_6px_#34d399]" : termuxStatus.installed ? "bg-amber-400" : "bg-rose-400" : "bg-cyan-400"}` }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-bold text-slate-200",
									children: [
										"Termux Bridge:",
										" ",
										termuxStatus.nativeBridgeAvailable ? termuxStatus.installed && termuxStatus.hasRunCommandPermission ? "Native RUN_COMMAND Ready" : termuxStatus.installed ? "Termux Installed (Launch + Paste)" : "Termux App Not Detected" : "Async Web Bridge Ready"
									]
								}),
								bridgePingMs !== null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 tabular-nums",
									children: [bridgePingMs, "ms"]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: refreshingBridge,
							onClick: () => void refreshBridgeAsync(false),
							className: "inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-emerald-500/50 disabled:opacity-60",
							children: [refreshingBridge && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-2.5 w-2.5 animate-spin text-emerald-400" }), "Refresh Bridge"]
						})]
					}),
					bridgeBanner && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `shrink-0 border-b px-3 py-1.5 text-[11px] font-semibold ${bridgeBanner.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-amber-500/30 bg-amber-500/10 text-amber-200"}`,
						children: bridgeBanner.msg
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "shrink-0 flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 px-3 py-2 no-scrollbar",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "shrink-0 font-mono text-[10px] font-bold text-emerald-400 uppercase",
							children: "Presets:"
						}), TERMUX_PRESETS.map((preset) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void runLinuxQuery("terminal", preset),
							className: "shrink-0 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300",
							children: ["$ ", preset]
						}, preset))]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						ref: terminalScrollRef,
						className: "min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5",
						children: [terminalMessages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex h-full min-h-[200px] flex-col items-center justify-center text-center",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "mb-2 h-8 w-8 text-emerald-400/85" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-bold text-slate-200",
									children: "Termux / Debian / Ubuntu Virtual Terminal প্রস্তুত"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 max-w-md text-[11px] leading-relaxed text-slate-400",
									children: "নিচের কমান্ড বারে যেকোনো Linux বা Termux কমান্ড লিখুন, অথবা ডান/AI Chat প্যানেল থেকে কমান্ড জেনারেট করে সরাসরি এখানে Run করুন।"
								})
							]
						}) : terminalMessages.map((msg) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `rounded-2xl border p-3 ${msg.role === "user" ? "ml-auto max-w-[90%] border-emerald-500/35 bg-emerald-500/10 text-emerald-100" : msg.error ? "border-rose-500/40 bg-rose-500/10 text-rose-200" : "border-slate-800 bg-slate-900/90 text-slate-100"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mb-1.5 flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "flex items-center gap-1.5",
									children: msg.role === "user" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3 w-3 text-emerald-400" }), "SHELL INPUT"] }) : msg.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-3 w-3 text-rose-400" }), "NOTICE"] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3 w-3 text-cyan-400" }),
										msg.model || "LINUX ENGINE",
										typeof msg.ms === "number" ? ` · ${msg.ms}ms` : ""
									] })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 font-mono tabular-nums",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: msg.at }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => handleCopyMsg(msg.id, msg.content),
										className: "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-white",
										children: [copiedId === msg.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3 w-3 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3 w-3" }), copiedId === msg.id ? "Copied" : "Copy"]
									})]
								})]
							}), msg.role === "user" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("pre", {
								className: "whitespace-pre-wrap font-mono text-xs text-emerald-200",
								children: [promptPrefix, msg.content]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs leading-relaxed",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MarkdownRenderer, {
									content: msg.content,
									onCopy: (t) => handleCopyMsg(msg.id, t)
								})
							})]
						}, msg.id)), terminalLoading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }), "টার্মিনাল কমান্ড প্রসেস হচ্ছে…"]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: (e) => {
							e.preventDefault();
							runLinuxQuery("terminal");
						},
						className: "shrink-0 flex items-center gap-2 border-t border-slate-800 bg-slate-900/95 p-2.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "shrink-0 pl-1 font-mono text-xs font-bold text-emerald-400",
								children: promptPrefix
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: terminalInputRef,
								type: "text",
								value: terminalInput,
								onChange: (e) => setTerminalInput(e.target.value),
								onKeyDown: (e) => {
									if (e.key === "ArrowUp") {
										e.preventDefault();
										if (commandHistory.length === 0) return;
										const nextIdx = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
										setHistoryIndex(nextIdx);
										setTerminalInput(commandHistory[nextIdx] || "");
									} else if (e.key === "ArrowDown") {
										e.preventDefault();
										if (historyIndex === -1 || commandHistory.length === 0) return;
										const nextIdx = historyIndex + 1;
										if (nextIdx >= commandHistory.length) {
											setHistoryIndex(-1);
											setTerminalInput("");
										} else {
											setHistoryIndex(nextIdx);
											setTerminalInput(commandHistory[nextIdx] || "");
										}
									}
								},
								placeholder: "Termux বা Linux কমান্ড লিখুন (Up/Down history)…",
								className: "min-w-0 flex-1 bg-transparent px-1 py-2 font-mono text-xs text-white placeholder-slate-500 outline-none"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: termuxSending || !terminalInput.trim(),
								onClick: () => void handleDispatchToTermux(terminalInput),
								title: "Execute directly in Android Termux",
								className: "inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-45",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hidden sm:inline",
									children: "Termux"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "submit",
								disabled: terminalLoading || !terminalInput.trim(),
								className: "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50",
								children: [terminalLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-3.5 w-3.5" }), "Run"]
							})
						]
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
				className: `${mobilePane === "assistant" ? "flex" : "hidden lg:flex"} min-h-0 flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/90 shadow-2xl lg:col-span-5`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "shrink-0 flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "h-4 w-4 text-cyan-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-extrabold text-white",
								children: "Integrated Linux AI Assistant"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-slate-400",
								children: "কমান্ড জেনারেট করে সরাসরি Terminal-এ Insert বা Run করুন"
							})] })]
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						ref: assistantScrollRef,
						className: "min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5",
						children: [assistantMessages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex h-full min-h-[180px] flex-col items-center justify-center text-center",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "mb-2 h-8 w-8 text-cyan-400/80" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-bold text-slate-200",
									children: "Linux & Server AI Helper"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400",
									children: "যেমন: “Ubuntu-তে Node 20 ও Nginx reverse proxy সেটআপ কমান্ড দাও” — এরপর এক ক্লিকে Terminal-এ পাঠান।"
								})
							]
						}) : assistantMessages.map((msg) => {
							const extractedCmds = msg.role === "assistant" && !msg.error ? extractRunnableCommands(msg.content) : [];
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `rounded-2xl border p-3 ${msg.role === "user" ? "ml-auto max-w-[90%] border-cyan-500/35 bg-cyan-500/10 text-cyan-100" : msg.error ? "border-rose-500/40 bg-rose-500/10 text-rose-200" : "border-slate-800 bg-slate-900/90 text-slate-100"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: msg.role === "user" ? "YOU" : msg.model || "LINUX AI" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono tabular-nums",
										children: msg.at
									})]
								}), msg.role === "user" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-cyan-100",
									children: msg.content
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-xs leading-relaxed",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MarkdownRenderer, {
										content: msg.content,
										onCopy: (t) => handleCopyMsg(msg.id, t)
									}), extractedCmds.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-2.5 space-y-1.5 border-t border-slate-800 pt-2",
										children: extractedCmds.map((cmd, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-emerald-500/25 bg-slate-950 px-2.5 py-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
												className: "max-w-full truncate font-mono text-[10px] text-emerald-300",
												children: cmd.split("\n")[0]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-1",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
														type: "button",
														onClick: () => handleInsertToTerminal(cmd),
														className: "inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 text-[10px] font-bold text-slate-200 hover:border-cyan-400",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowDownToLine, { className: "h-3 w-3" }), "Insert"]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
														type: "button",
														onClick: () => handleRunInTerminal(cmd),
														className: "inline-flex min-h-[26px] items-center gap-1 rounded-lg bg-emerald-500 px-2 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-400",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "h-3 w-3" }), "AI Run"]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
														type: "button",
														onClick: () => void handleDispatchToTermux(cmd),
														className: "inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-3 w-3" }), "Termux"]
													})
												]
											})]
										}, `${msg.id}_cmd_${idx}`))
									})]
								})]
							}, msg.id);
						}), assistantLoading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }), "সহকারী উত্তর লিখছে…"]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: (e) => {
							e.preventDefault();
							runLinuxQuery("bot");
						},
						className: "shrink-0 flex items-center gap-2 border-t border-slate-800 bg-slate-900/95 p-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: assistantInput,
							onChange: (e) => setAssistantInput(e.target.value),
							placeholder: "Linux / VPS / Docker প্রশ্ন লিখুন…",
							className: "min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: assistantLoading || !assistantInput.trim(),
							className: "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50",
							children: [assistantLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-3.5 w-3.5" }), "Ask"]
						})]
					})
				]
			})]
		})]
	});
};
export { LinuxAiView };
