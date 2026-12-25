import { r as __toESM } from "./rolldown-runtime-DmbVjlHr.js";
import { r as require_react, t as require_jsx_runtime } from "./react_vendor-bryvzHt-.js";
import { C as ShieldCheck, Gt as CircleCheck, P as RefreshCw, Pt as Download, at as LoaderCircle, gt as Github, jt as ExternalLink, n as X } from "./ui_icons-BiBKu8x9.js";
import { L as sanitizeExternalHttpUrl } from "./index-d7DRuO5j.js";
// src/components/ApkVaultModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function formatSize(bytes) {
	if (!bytes || bytes <= 0) return "Cloud stream";
	const mb = bytes / 1048576;
	if (mb >= 1) return `${mb.toFixed(1)} MB`;
	return `${Math.round(bytes / 1024)} KB`;
}
var ApkVaultModal = ({ open, configuredRepo, fallbackOtaUrl, fallbackOtaVersion, onClose, onToast }) => {
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [repoSlug, setRepoSlug] = (0, import_react.useState)("");
	const [assets, setAssets] = (0, import_react.useState)([]);
	const [errorMsg, setErrorMsg] = (0, import_react.useState)("");
	const [downloadingId, setDownloadingId] = (0, import_react.useState)(null);
	const [progressPct, setProgressPct] = (0, import_react.useState)(0);
	const loadVault = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setErrorMsg("");
		try {
			const qs = configuredRepo ? `?repo=${encodeURIComponent(configuredRepo)}` : "";
			const res = await fetch(`/api/github/releases-vault${qs}`);
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				setErrorMsg(data.error || "GitHub Release Vault থেকে বিল্ড তালিকা পাওয়া যায়নি।");
				setAssets([]);
				return;
			}
			setRepoSlug(String(data.repo || configuredRepo || ""));
			const list = Array.isArray(data.assets) ? data.assets : [];
			setAssets(list);
		} catch {
			setErrorMsg("GitHub API সংযোগে সাময়িক সমস্যা হয়েছে।");
		} finally {
			setLoading(false);
		}
	}, [configuredRepo]);
	(0, import_react.useEffect)(() => {
		if (open) loadVault();
	}, [open, loadVault]);
	if (!open) return null;
	const safeFallbackUrl = sanitizeExternalHttpUrl(fallbackOtaUrl || "", "");
	const handleDownloadWithProgress = async (asset) => {
		const safeUrl = sanitizeExternalHttpUrl(asset.downloadUrl, "");
		if (!safeUrl || downloadingId) return;
		setDownloadingId(asset.id);
		setProgressPct(4);
		try {
			const res = await fetch(safeUrl);
			if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
			const total = Number(res.headers.get("content-length")) || asset.sizeBytes || 0;
			const reader = res.body.getReader();
			const chunks = [];
			let received = 0;
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				if (value) {
					chunks.push(value);
					received += value.byteLength;
					if (total > 0) setProgressPct(Math.min(99, Math.round(received / total * 100)));
					else setProgressPct((p) => Math.min(92, p + 8));
				}
			}
			setProgressPct(100);
			const blob = new Blob(chunks, { type: asset.name.endsWith(".apk") ? "application/vnd.android.package-archive" : "application/octet-stream" });
			const blobUrl = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = blobUrl;
			a.download = asset.name || "BNX-AI-STUDIO.apk";
			a.click();
			window.setTimeout(() => URL.revokeObjectURL(blobUrl), 8e3);
			onToast(`APK Vault ডাউনলোড সম্পন্ন: ${asset.name}`);
		} catch {
			const a = document.createElement("a");
			a.href = safeUrl;
			a.download = asset.name || "BNX-AI-STUDIO.apk";
			a.rel = "noopener noreferrer";
			a.click();
			onToast("GitHub থেকে সরাসরি ডাউনলোড শুরু হয়েছে");
		} finally {
			window.setTimeout(() => {
				setDownloadingId(null);
				setProgressPct(0);
			}, 600);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[99990] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-cyan-500/35 bg-[#070d1c] text-slate-100 shadow-2xl",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex min-w-0 items-center gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-white shadow-lg",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Github, { className: "h-5 w-5" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "font-display truncate text-base font-extrabold text-white",
								children: "GitHub APK Vault"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "shrink-0 font-mono text-[9px] font-bold tracking-wider text-cyan-400 uppercase",
								children: "[NEW PUBLISHED]"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "truncate font-mono text-[10px] text-slate-400",
							children: repoSlug || "Zero-Bloat Cloud Release Hosting"
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex shrink-0 items-center gap-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void loadVault(),
						disabled: loading,
						className: "flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 text-slate-300 transition hover:border-cyan-400",
						title: "Refresh Releases",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						className: "flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 text-slate-300 transition hover:border-rose-400 hover:text-rose-300",
						title: "Close Vault",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
					})]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex-1 space-y-3 overflow-y-auto p-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-2 rounded-2xl border border-cyan-500/25 bg-cyan-500/10 p-3 text-xs text-cyan-100",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "mt-0.5 h-4 w-4 shrink-0 text-cyan-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "কোনো ভারী APK এই অ্যাপ প্যাকেজের ভিতরে রাখা হয় না। সব বিল্ড সরাসরি GitHub Releases থেকে লাইভ ডাউনলোড প্রগ্রেসসহ স্ট্রিম হয়।" })]
					}),
					loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col items-center justify-center gap-2 py-10 text-xs text-slate-400",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-6 w-6 animate-spin text-cyan-400" }), "GitHub Release Vault স্ক্যান হচ্ছে…"]
					}) : assets.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "space-y-2.5",
						children: assets.map((asset) => {
							const isBusy = downloadingId === asset.id;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-2 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "truncate font-mono text-xs font-bold text-white",
											children: asset.name
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-cyan-300",
													children: asset.tagName
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													"aria-hidden": "true",
													children: "·"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-mono tabular-nums",
													children: formatSize(asset.sizeBytes)
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													"aria-hidden": "true",
													children: "·"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: asset.source === "release" ? "Release" : "Workflow" })
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: Boolean(downloadingId),
										onClick: () => void handleDownloadWithProgress(asset),
										className: "inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-3.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50",
										children: [isBusy ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "h-3.5 w-3.5" }), isBusy ? `${progressPct}%` : "Download"]
									})]
								}), isBusy && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "h-1.5 w-full overflow-hidden rounded-full bg-slate-800",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-pink-400 transition-all duration-150",
										style: { width: `${Math.max(4, progressPct)}%` }
									})
								})]
							}, asset.id);
						})
					}) : safeFallbackUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 text-xs font-bold text-emerald-300",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4" }),
								"Configured Cloud OTA Build (",
								fallbackOtaVersion || "Latest",
								")"
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
							href: safeFallbackUrl,
							download: true,
							rel: "noopener noreferrer",
							className: "flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "h-4 w-4" }), " Download Latest APK"]
						})]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-6 text-center text-xs text-slate-400",
						children: errorMsg || "GitHub রিপোজিটরিতে এখনো কোনো Release APK পাওয়া যায়নি। Master Admin Console থেকে Central GitHub Repo যুক্ত করে প্রথম APK বিল্ড করুন।"
					}),
					repoSlug && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
						href: `https://github.com/${repoSlug}/releases`,
						target: "_blank",
						rel: "noopener noreferrer",
						className: "flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/50 hover:text-white",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "h-3.5 w-3.5" }), "Open GitHub Releases"]
					})
				]
			})]
		})
	});
};
export { ApkVaultModal };
