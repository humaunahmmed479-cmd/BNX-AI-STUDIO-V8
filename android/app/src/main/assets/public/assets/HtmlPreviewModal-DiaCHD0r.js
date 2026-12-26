import { r as __toESM } from "./rolldown-runtime-DmbVjlHr.js";
import { r as require_react, t as require_jsx_runtime } from "./react_vendor-bryvzHt-.js";
import { C as ShieldCheck, J as Monitor, N as Rocket, P as RefreshCw, Pt as Download, Wt as Circle, X as Minimize2, _ as Square, at as LoaderCircle, en as Bookmark, et as Maximize2, g as TabletSmartphone, ht as Globe, i as Wifi, jt as ExternalLink, n as X, nn as BatteryCharging, p as TriangleAlert, rn as ArrowLeft, y as Smartphone, zt as Columns2 } from "./ui_icons-BiBKu8x9.js";
import { C as embedWatermarkInHtml } from "./index-CXBN6Bug.js";
// src/components/HtmlPreviewModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var HtmlPreviewModal = ({ html, initialFullscreen = true, initialRenderMode = "blob", initialDeviceView = "emulator", onClose, onSendToApk, onSaveProject, onDeployNetlify, onRequestDeploy, onToast }) => {
	const [viewMode, setViewMode] = (0, import_react.useState)("preview");
	const [deviceView, setDeviceView] = (0, import_react.useState)(initialDeviceView);
	const [phoneScreen, setPhoneScreen] = (0, import_react.useState)("app");
	const [renderMode, setRenderMode] = (0, import_react.useState)(initialRenderMode);
	const [fullscreen, setFullscreen] = (0, import_react.useState)(initialFullscreen);
	const [liveCode, setLiveCode] = (0, import_react.useState)(html);
	const [frameKey, setFrameKey] = (0, import_react.useState)(0);
	const [protecting, setProtecting] = (0, import_react.useState)(false);
	const [highSecurityNotice, setHighSecurityNotice] = (0, import_react.useState)("");
	const [externalPreviewUrl, setExternalPreviewUrl] = (0, import_react.useState)("");
	const [emulatorTime, setEmulatorTime] = (0, import_react.useState)(() => (/* @__PURE__ */ new Date()).toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit"
	}));
	(0, import_react.useEffect)(() => {
		const id = window.setInterval(() => {
			setEmulatorTime((/* @__PURE__ */ new Date()).toLocaleTimeString([], {
				hour: "2-digit",
				minute: "2-digit"
			}));
		}, 3e4);
		return () => window.clearInterval(id);
	}, []);
	const isAlreadyShielded = (0, import_react.useMemo)(() => /data-bnx-shield="v2"/i.test(liveCode) || Boolean(highSecurityNotice), [liveCode, highSecurityNotice]);
	const safeSrcDoc = (0, import_react.useMemo)(() => {
		const trimmed = liveCode.trim();
		if (!trimmed) return "<!doctype html><html><body style=\"font-family:sans-serif;padding:24px;color:#334155\"><h3>Empty HTML Snippet</h3><p>Switch to Split Code to write or paste HTML.</p></body></html>";
		if (/data-bnx-shield="v2"/i.test(trimmed)) return trimmed;
		const baseDoc = /<html[\s>]/i.test(trimmed) || /<!doctype\s+html/i.test(trimmed) ? trimmed : `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"></head><body style="margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;">${trimmed}</body></html>`;
		return embedWatermarkInHtml(baseDoc, {
			enabled: true,
			text: "BNX AI STUDIO",
			opacity: .24,
			lockTamper: true
		});
	}, [liveCode]);
	const blobUrl = (0, import_react.useMemo)(() => {
		const blob = new Blob([safeSrcDoc], { type: "text/html;charset=utf-8" });
		return URL.createObjectURL(blob);
	}, [safeSrcDoc]);
	(0, import_react.useEffect)(() => {
		return () => {
			if (blobUrl) URL.revokeObjectURL(blobUrl);
		};
	}, [blobUrl]);
	(0, import_react.useEffect)(() => {
		let active = true;
		const timer = window.setTimeout(async () => {
			try {
				const res = await fetch("/api/preview/host", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ html: safeSrcDoc })
				});
				const json = await res.json().catch(() => ({}));
				if (active && res.ok && json.previewUrl) setExternalPreviewUrl(json.previewUrl);
			} catch {}
		}, 120);
		return () => {
			active = false;
			window.clearTimeout(timer);
		};
	}, [safeSrcDoc]);
	const handleDownload = () => {
		const output = /data-bnx-shield="v2"/i.test(liveCode) ? liveCode : safeSrcDoc;
		const blob = new Blob([output], { type: "text/html;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = /data-bnx-shield="v2"/i.test(liveCode) ? "bnx_studio_protected.html" : "bnx_studio_app.html";
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1200);
	};
	const handleApplyHighSecurity = async () => {
		if (protecting || !liveCode.trim()) return;
		setProtecting(true);
		try {
			const res = await fetch("/api/security/protect-html", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					html: safeSrcDoc,
					watermarkText: "BNX AI STUDIO"
				})
			});
			const data = await res.json();
			if (!res.ok || !data.protectedHtml) throw new Error(data.error || "High-level protection failed");
			setLiveCode(data.protectedHtml);
			setHighSecurityNotice(data.notice || "High-Level HTML Security সক্রিয় হয়েছে: ওয়াটারমার্ক ও কোড এনক্রিপশন স্থায়ীভাবে লক করা হয়েছে। সাধারণ HTML ভিউয়ার অ্যাপে এটি নাও চলতে পারে — পূর্ণাঙ্গ ব্রাউজার বা APK কন্টেইনারে রান করুন।");
			setFrameKey((k) => k + 1);
			onToast?.("হাই-লেভেল HTML সিকিউরিটি এনক্রিপশন সফলভাবে যুক্ত হয়েছে");
		} catch (err) {
			onToast?.(err instanceof Error ? err.message : "HTML প্রটেকশন ব্যর্থ হয়েছে");
		} finally {
			setProtecting(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		onClick: onClose,
		className: `fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm ${fullscreen ? "p-0" : "p-2 sm:p-4"}`,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			onClick: (e) => e.stopPropagation(),
			className: `flex flex-col bg-white shadow-2xl transition-all will-change-transform transform-gpu dark:bg-slate-900 ${fullscreen ? "h-[100dvh] w-screen rounded-none border-0 p-2 bnx-safe-top bnx-safe-bottom sm:p-3" : viewMode === "split" ? "w-full max-w-6xl rounded-3xl border border-slate-200 p-3 dark:border-slate-800 sm:p-4" : "w-full max-w-5xl rounded-3xl border border-slate-200 p-3 dark:border-slate-800 sm:p-4"}`,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 flex flex-wrap items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-sm font-bold text-slate-900 dark:text-white sm:text-base",
							children: "PBV Live Preview"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "font-mono text-[11px] text-slate-400 tabular-nums",
							children: [liveCode.split(/\r?\n/).length, " lines"]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-1.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setViewMode((m) => m === "preview" ? "split" : "preview"),
								className: `inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition ${viewMode === "split" ? "border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300" : "border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Columns2, { className: "h-3.5 w-3.5" }), viewMode === "split" ? "Preview Only" : "Split Code"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDeviceView((d) => d === "desktop" ? "mobile" : d === "mobile" ? "emulator" : "desktop"),
								className: `inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition ${deviceView === "emulator" ? "border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300" : deviceView === "mobile" ? "border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300" : "border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"}`,
								title: "Cycle Desktop / Mobile / Virtual Android Emulator",
								children: deviceView === "emulator" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TabletSmartphone, { className: "h-3.5 w-3.5" }), "Android Emulator"] }) : deviceView === "mobile" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-3.5 w-3.5" }), "Mobile View"] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Monitor, { className: "h-3.5 w-3.5" }), "Desktop View"] })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setRenderMode((r) => r === "srcdoc" ? "blob" : "srcdoc"),
								className: `inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition ${renderMode === "blob" ? "border-teal-500 bg-teal-500/15 text-teal-600 dark:text-teal-300" : "border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"}`,
								title: "Toggle srcDoc / Blob URL engine",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-3.5 w-3.5" }), renderMode === "blob" ? "Blob URL" : "srcDoc"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setFrameKey((k) => k + 1),
								className: "inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-200",
								title: "Reload sandbox",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3.5 w-3.5" }), "Reload"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: protecting,
								onClick: () => void handleApplyHighSecurity(),
								className: `inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition ${isAlreadyShielded ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300" : "border-rose-500/45 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"}`,
								title: "Encrypt & Obfuscate HTML with anti-tamper watermark",
								children: [protecting ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5" }), isAlreadyShielded ? "High Security Active" : "High Security Lock"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
								href: externalPreviewUrl || blobUrl,
								target: "_blank",
								rel: "noopener noreferrer",
								onClick: () => onToast?.("External Full-Screen Browser / Emulator-এ প্রিভিউ খোলা হচ্ছে (60 FPS)"),
								className: "inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-cyan-500/45 bg-cyan-500/12 px-2.5 text-xs font-bold text-cyan-700 transition hover:bg-cyan-500/20 dark:text-cyan-300",
								title: "Open live hardware-accelerated preview directly in your phone/desktop browser",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "h-3.5 w-3.5" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hidden sm:inline",
										children: "Open in External Browser"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "sm:hidden",
										children: "External"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setFullscreen((f) => !f),
								className: "flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-300",
								title: fullscreen ? "Exit fullscreen" : "Fullscreen",
								children: fullscreen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minimize2, { className: "h-3.5 w-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Maximize2, { className: "h-3.5 w-3.5" })
							}),
							onSaveProject && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => onSaveProject(safeSrcDoc),
								className: "inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bookmark, { className: "h-3.5 w-3.5" }), "Save"]
							}),
							(onRequestDeploy || onDeployNetlify) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									if (onRequestDeploy) onRequestDeploy({
										title: "HTML Sandbox App",
										html: safeSrcDoc,
										files: { "index.html": safeSrcDoc }
									});
									else onDeployNetlify?.(safeSrcDoc);
								},
								className: "inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-teal-500/40 bg-teal-500/10 px-3 text-xs font-bold text-teal-700 dark:text-teal-300",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rocket, { className: "h-3.5 w-3.5" }), "Deploy Live"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: handleDownload,
								className: "inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "h-3.5 w-3.5" }), "HTML"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => onSendToApk(safeSrcDoc),
								className: "inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-3 text-xs font-bold text-white hover:brightness-110",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-3.5 w-3.5" }), "Build APK"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: onClose,
								className: "flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800",
								"aria-label": "Close",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
							})
						]
					})]
				}),
				isAlreadyShielded && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/45 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "mt-0.5 h-4 w-4 shrink-0 text-amber-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-0.5 leading-relaxed",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "font-bold",
							children: "High-Level HTML Code Protection Active (BNX AI STUDIO Shield v2)"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: highSecurityNotice || "১. ওয়াটারমার্ক ও সুরক্ষা কোড স্থায়ীভাবে এনক্রিপ্টেড ও সেল্ফ-হিলিং করা হয়েছে — সাধারণ ক্র্যাকার সহজে রিমুভ বা কপি করতে পারবে না। ২. যেহেতু HTML/JS এনক্রিপ্টেড ও অবফাস্কেটেড, তাই সাধারণ বা বেসিক HTML Viewer অ্যাপে এটি প্রিভিউ/রান নাও হতে পারে; সর্বদা পূর্ণাঙ্গ আধুনিক ব্রাউজার (Chrome/WebView) অথবা APK বিল্ডে টেস্ট করুন।" })]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `grid flex-1 gap-3 ${viewMode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`,
					children: [viewMode === "split" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
						value: liveCode,
						onChange: (e) => setLiveCode(e.target.value),
						spellCheck: false,
						className: `w-full resize-none rounded-2xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-cyan-500 dark:border-slate-800 ${fullscreen ? "h-[74vh]" : "h-[58vh]"}`
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `flex min-h-0 w-full flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950/60 ${fullscreen ? "p-1" : "p-2"}`,
						children: deviceView === "emulator" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `mx-auto flex w-full flex-col overflow-hidden bg-slate-950 will-change-transform transform-gpu ${fullscreen ? "h-[calc(100dvh-76px)] max-w-none rounded-2xl border border-cyan-500/35 shadow-[0_0_40px_rgba(0,245,255,0.14)]" : "max-w-[440px] rounded-[36px] border-[5px] border-slate-900 shadow-[0_24px_64px_rgba(0,245,255,0.22)] ring-2 ring-cyan-400/35"}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/95 px-3 py-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setDeviceView("desktop"),
											"aria-label": "Exit Virtual Phone Preview",
											className: "inline-flex min-h-[32px] items-center gap-1.5 rounded-xl bg-cyan-500/20 px-2.5 text-xs font-bold text-cyan-200 ring-1 ring-cyan-400/40 transition hover:bg-cyan-500/30 active:scale-95",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Exit VMOS" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 font-mono text-[10px] font-semibold text-slate-300",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: emulatorTime }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "hidden text-slate-600 sm:inline",
													children: "·"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "hidden truncate sm:inline",
													children: "Android Native Full-Screen"
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-1.5",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "hidden items-center gap-1 font-mono text-[9px] text-cyan-300 sm:inline-flex",
													children: [
														"5G ",
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wifi, { className: "h-3 w-3" }),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BatteryCharging, { className: "h-3.5 w-3.5 text-emerald-400" })
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setFullscreen((f) => !f),
													title: fullscreen ? "Compact Phone Frame" : "Expand Full-Screen Android",
													className: "flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200 transition hover:bg-white/20",
													children: fullscreen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minimize2, { className: "h-3.5 w-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Maximize2, { className: "h-3.5 w-3.5" })
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: onClose,
													"aria-label": "Close Preview",
													title: "Close Preview",
													className: "flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25 active:scale-95",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
												})
											]
										})
									]
								}),
								phoneScreen === "lock" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "relative flex flex-1 flex-col items-center justify-between bg-gradient-to-b from-[#0a0f24] via-[#131032] to-[#050811] px-6 py-12 text-white bnx-media-reveal",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-center",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "font-mono text-[11px] tracking-widest text-cyan-300/85 uppercase",
													children: "BNX Virtual Phone"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "font-display mt-2 text-5xl font-black tracking-tight tabular-nums",
													children: emulatorTime
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "mt-1 text-xs text-slate-400",
													children: (/* @__PURE__ */ new Date()).toLocaleDateString([], {
														weekday: "long",
														month: "short",
														day: "numeric"
													})
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "w-full max-w-[260px] rounded-2xl border border-white/15 bg-white/10 p-3 text-left backdrop-blur-md",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] font-bold text-cyan-300",
												children: "BNX AI STUDIO"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-0.5 text-[11px] text-slate-200",
												children: "Your generated app is compiled & ready to launch."
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setPhoneScreen("home"),
											className: "rounded-full border border-cyan-400/50 bg-gradient-to-r from-cyan-500/25 to-purple-500/25 px-6 py-2.5 text-xs font-bold tracking-wider text-cyan-100 uppercase backdrop-blur-md transition hover:brightness-125 active:scale-95",
											children: "Tap to Unlock →"
										})
									]
								}) : phoneScreen === "home" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "relative flex flex-1 flex-col justify-between bg-gradient-to-br from-[#070b18] via-[#121634] to-[#1a0f2e] p-6 text-white bnx-media-reveal",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-3 gap-4 pt-6 text-center",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => setPhoneScreen("app"),
												className: "flex flex-col items-center gap-1.5 transition hover:scale-105 active:scale-95",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/60 bg-gradient-to-br from-cyan-500 to-purple-600 shadow-[0_0_24px_rgba(34,211,238,0.45)]",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-7 w-7 text-white" })
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[11px] font-bold text-cyan-100",
													children: "Your App"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => setPhoneScreen("lock"),
												className: "flex flex-col items-center gap-1.5 opacity-85 transition hover:opacity-100",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-6 w-6 text-purple-300" })
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[11px] text-slate-300",
													children: "Lock Screen"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => {
													setFrameKey((k) => k + 1);
													setPhoneScreen("app");
												},
												className: "flex flex-col items-center gap-1.5 opacity-85 transition hover:opacity-100",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-6 w-6 text-emerald-300" })
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[11px] text-slate-300",
													children: "Reload App"
												})]
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-center text-[11px] text-slate-400",
										children: [
											"Tap ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
												className: "text-cyan-300",
												children: "Your App"
											}),
											" to launch inside the Virtual Phone Frame"
										]
									})]
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
									title: "Android Native Full-Screen Preview",
									src: renderMode === "blob" && blobUrl ? blobUrl : void 0,
									srcDoc: renderMode === "srcdoc" ? safeSrcDoc : void 0,
									sandbox: "allow-scripts allow-forms allow-modals allow-pointer-lock allow-same-origin",
									allow: "accelerometer; gyroscope; fullscreen; autoplay; gamepad",
									className: `w-full flex-1 bg-white will-change-transform transform-gpu ${fullscreen ? "min-h-0" : "h-[58vh]"}`
								}, `${frameKey}-${renderMode}-emu`),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-around border-t border-slate-800 bg-slate-950 px-6 py-2 text-slate-300",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setPhoneScreen((s) => s === "app" ? "home" : "app"),
											title: "Back / Toggle Home",
											className: "flex h-7 w-12 items-center justify-center rounded-lg hover:bg-white/10 active:scale-90",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "h-4 w-4" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setPhoneScreen("home"),
											title: "Virtual Phone Home Screen",
											className: "flex h-7 w-12 items-center justify-center rounded-lg hover:bg-white/10 active:scale-90",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Circle, { className: "h-3.5 w-3.5 text-cyan-300" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setPhoneScreen((s) => s === "lock" ? "app" : "lock"),
											title: "Simulate Lock Screen",
											className: "flex h-7 w-12 items-center justify-center rounded-lg hover:bg-white/10 active:scale-90",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "h-3.5 w-3.5 text-purple-300" })
										})
									]
								})
							]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
							title: "Live HTML Preview",
							src: renderMode === "blob" && blobUrl ? blobUrl : void 0,
							srcDoc: renderMode === "srcdoc" ? safeSrcDoc : void 0,
							sandbox: "allow-scripts allow-forms allow-modals allow-pointer-lock allow-same-origin",
							allow: "accelerometer; gyroscope; fullscreen; autoplay; gamepad",
							className: `rounded-xl border border-slate-200 bg-white transition-all will-change-transform transform-gpu dark:border-slate-800 ${deviceView === "mobile" ? "mx-auto w-full max-w-[390px] shadow-2xl ring-4 ring-slate-900/20 dark:ring-white/10" : "w-full"} ${fullscreen ? "h-full min-h-[82dvh]" : "h-[56vh]"}`
						}, `${frameKey}-${renderMode}`)
					})]
				})
			]
		})
	});
};
export { HtmlPreviewModal };
