import { r as __toESM } from "./rolldown-runtime-DmbVjlHr.js";
import { r as require_react, t as require_jsx_runtime } from "./react_vendor-bryvzHt-.js";
import { F as Receipt, Ft as Database, Gt as CircleCheck, It as Crown, L as Power, O as Send, Qt as Calendar, R as Plus, Rt as Copy, _ as Square, at as LoaderCircle, ct as Laptop, f as Upload, gt as Github, j as RotateCw, jt as ExternalLink, k as Search, kt as Eye, l as Volume2, lt as KeyRound, m as Trash2, n as X, rn as ArrowLeft, rt as Lock, tt as Mail, v as Sparkles, w as ShieldAlert, x as Shield, xt as FolderGit2 } from "./ui_icons-BiBKu8x9.js";
import { A as DEFAULT_PACKAGE_PRICES, D as BUILTIN_PROFILES, F as TASK_MODEL_GUIDE, I as autoCorrectModelId, M as DEFAULT_SOCIAL_LINKS, N as DEFAULT_VISIBILITY_CONFIG, O as DEFAULT_FEATURE_ACCESS, P as MODEL_CATALOG, R as todayStr, _ as sendFirebasePasswordReset, a as createSmsTransactionInFirestore, b as updatePaymentRequestStatusInFirestore, c as deleteVipTransactionInFirestore, d as listPaymentRequestsFromFirestore, f as listSmsTransactionsFromFirestore, g as saveAdminTokensVault, h as purgeExpiredSmsTransactionsInFirestore, i as adminListAllConnectedRepos, j as DEFAULT_PAYMENT_GATEWAY, k as DEFAULT_OTA_UPDATE, l as getCurrentIdToken, m as loadAdminTokensVault, o as createVipTransactionInFirestore, p as listVipTransactionsFromFirestore, s as deleteSmsTransactionInFirestore, u as getFirebaseProjectInfo, v as subscribeMailReplies, y as syncSecurityVaultMetadataToFirestore } from "./index-C59_jt4s.js";
// src/components/AdminConsoleSheet.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var AdminMailThreadCard = ({ rep, speakingTurnId, onSpeakText, onStopSpeak, onReplyMail, onResolveMail, onPrefillDirect }) => {
	const [cloudReplies, setCloudReplies] = (0, import_react.useState)([]);
	const [replyInput, setReplyInput] = (0, import_react.useState)("");
	const [replyBusy, setReplyBusy] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		return subscribeMailReplies(rep.id, (rows) => setCloudReplies(rows));
	}, [rep.id]);
	const replies = import_react.useMemo(() => {
		const map = /* @__PURE__ */ new Map();
		for (const r of rep.replies || []) map.set(r.id, r);
		for (const r of cloudReplies) map.set(r.id, r);
		return Array.from(map.values());
	}, [cloudReplies, rep.replies]);
	const speakKey = `adm_mail_${rep.id}`;
	const isSpeaking = speakingTurnId === speakKey;
	const submitThreadReply = async (e) => {
		e.preventDefault();
		if (!onReplyMail || !replyInput.trim() || replyBusy) return;
		setReplyBusy(true);
		try {
			await onReplyMail(rep.id, replyInput.trim());
			setReplyInput("");
		} finally {
			setReplyBusy(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "text-xs font-bold text-slate-900 dark:text-white",
					children: rep.subject
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "font-mono text-[11px] text-slate-500",
					children: [
						rep.authorName,
						" · ",
						rep.authorEmail,
						" · UID: ",
						rep.authorUid
					]
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-1.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => isSpeaking ? onStopSpeak() : onSpeakText(speakKey, `${rep.subject}. ${rep.body}`),
							title: isSpeaking ? "Stop Voice" : "Listen Voice (TTS)",
							className: `inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ${isSpeaking ? "border-pink-500 bg-pink-500/15 text-pink-500" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"}`,
							children: [isSpeaking ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "h-3 w-3" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "h-3 w-3" }), isSpeaking ? "Stop" : "TTS"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onPrefillDirect(rep),
							className: "min-h-[30px] rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300",
							children: "Direct Mail"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void onResolveMail?.(rep.id, !rep.resolved),
							className: "inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold dark:border-slate-700",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3 w-3 text-emerald-500" }), rep.resolved ? "Resolved" : "Mark Resolved"]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1.5 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300",
				children: rep.body
			}),
			replies.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-2.5 space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800",
				children: replies.map((r) => {
					const rKey = `adm_rep_${r.id}`;
					const rSpk = speakingTurnId === rKey;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `rounded-lg border px-2.5 py-1.5 text-xs ${r.authorRole === "ADMIN" ? "border-cyan-500/35 bg-cyan-500/10" : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "font-bold",
								children: [
									r.authorName,
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-mono text-[10px] text-cyan-500",
										children: [
											"[",
											r.authorRole,
											"]"
										]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => rSpk ? onStopSpeak() : onSpeakText(rKey, r.text),
								className: "flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 dark:border-slate-700",
								children: rSpk ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "h-2.5 w-2.5 text-pink-500" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "h-3 w-3" })
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-0.5 text-slate-700 dark:text-slate-200",
							children: r.text
						})]
					}, r.id);
				})
			}),
			onReplyMail && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: submitThreadReply,
				className: "mt-2 flex gap-1.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					value: replyInput,
					onChange: (e) => setReplyInput(e.target.value),
					placeholder: "এই থ্রেডে সরাসরি ২-ওয়ে রিপ্লাই লিখুন…",
					className: "flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "submit",
					disabled: replyBusy || !replyInput.trim(),
					className: "inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-cyan-600 px-3 text-[11px] font-bold text-white disabled:opacity-50",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-3 w-3" }), " Reply"]
				})]
			})
		]
	});
};
var AdminConsoleSheet = ({ state, firebaseUserActive, deviceId, securityStatus, speakingTurnId, onRefreshSecurityStatus, onLockApp, onBanDevice, onUnbanDevice, onAddUserTransaction, onSyncGlobalConfig, onSyncUsersFromFirebase, onAdminUpdateUser, onSendAdminMail, onReplyMail, onResolveMail, activeModels = [], activeProviders, onRefreshActiveModels, onSpeakText, onStopSpeak, onUpdateState, onClose, onToast }) => {
	const fbInfo = getFirebaseProjectInfo();
	const [freeLim, setFreeLim] = (0, import_react.useState)(String(state.freeDailyLimit));
	const [ann, setAnn] = (0, import_react.useState)(state.announcement);
	(0, import_react.useEffect)(() => {
		setFreeLim(String(state.freeDailyLimit));
	}, [state.freeDailyLimit]);
	(0, import_react.useEffect)(() => {
		setAnn(state.announcement);
	}, [state.announcement]);
	const [newProfName, setNewProfName] = (0, import_react.useState)("");
	const [newProfModel, setNewProfModel] = (0, import_react.useState)("gemini-4-hydrogen");
	const [newProfThinking, setNewProfThinking] = (0, import_react.useState)("HIGH");
	const [newProfSys, setNewProfSys] = (0, import_react.useState)("");
	const [newUserModal, setNewUserModal] = (0, import_react.useState)(false);
	const [nuName, setNuName] = (0, import_react.useState)("");
	const [nuEmail, setNuEmail] = (0, import_react.useState)("");
	const [nuRole, setNuRole] = (0, import_react.useState)("USER");
	const [pcCode, setPcCode] = (0, import_react.useState)("");
	const [pcMax, setPcMax] = (0, import_react.useState)("25");
	const [centralRepo, setCentralRepo] = (0, import_react.useState)(state.githubRepo || "");
	(0, import_react.useEffect)(() => {
		if (state.githubRepo) setCentralRepo(state.githubRepo);
	}, [state.githubRepo]);
	const [serverHasGhToken, setServerHasGhToken] = (0, import_react.useState)(null);
	const [serverHasGeminiKey, setServerHasGeminiKey] = (0, import_react.useState)(null);
	const [savingRepo, setSavingRepo] = (0, import_react.useState)(false);
	const [modelCheckInput, setModelCheckInput] = (0, import_react.useState)(state.selectedModel || "gemini-4-hydrogen");
	(0, import_react.useEffect)(() => {
		if (state.selectedModel) setModelCheckInput(state.selectedModel);
	}, [state.selectedModel]);
	const [userSearch, setUserSearch] = (0, import_react.useState)("");
	const [editingBalance, setEditingBalance] = (0, import_react.useState)({});
	const [editingLimit, setEditingLimit] = (0, import_react.useState)({});
	const [editingExpiry, setEditingExpiry] = (0, import_react.useState)({});
	const [txOpenUid, setTxOpenUid] = (0, import_react.useState)(null);
	const [txType, setTxType] = (0, import_react.useState)("credit");
	const [txAmount, setTxAmount] = (0, import_react.useState)("100");
	const [txNote, setTxNote] = (0, import_react.useState)("");
	const [txExpiry, setTxExpiry] = (0, import_react.useState)("");
	const [txBusy, setTxBusy] = (0, import_react.useState)(false);
	const [newPinInput, setNewPinInput] = (0, import_react.useState)("");
	const [encryptPinToggle, setEncryptPinToggle] = (0, import_react.useState)(true);
	const [lockOnStartToggle, setLockOnStartToggle] = (0, import_react.useState)(securityStatus.lockOnStart !== false);
	(0, import_react.useEffect)(() => {
		setLockOnStartToggle(securityStatus.lockOnStart !== false);
	}, [securityStatus.lockOnStart]);
	const [verifyPinInput, setVerifyPinInput] = (0, import_react.useState)("");
	const [verifyCodeInput, setVerifyCodeInput] = (0, import_react.useState)("");
	const [pinCheckStatus, setPinCheckStatus] = (0, import_react.useState)(null);
	const [visSaving, setVisSaving] = (0, import_react.useState)(false);
	const [banDeviceIdInput, setBanDeviceIdInput] = (0, import_react.useState)("");
	const [banDeviceReasonInput, setBanDeviceReasonInput] = (0, import_react.useState)("");
	const [secBusy, setSecBusy] = (0, import_react.useState)(false);
	const [wmText, setWmText] = (0, import_react.useState)(state.watermark?.text || "BNX AI STUDIO");
	(0, import_react.useEffect)(() => {
		if (state.watermark?.text) setWmText(state.watermark.text);
	}, [state.watermark?.text]);
	const [mailMode, setMailMode] = (0, import_react.useState)("broadcast");
	const [mailTarget, setMailTarget] = (0, import_react.useState)("");
	const [mailSubject, setMailSubject] = (0, import_react.useState)("");
	const [mailBody, setMailBody] = (0, import_react.useState)("");
	const [sendingMail, setSendingMail] = (0, import_react.useState)(false);
	const [tokensModalOpen, setTokensModalOpen] = (0, import_react.useState)(false);
	const [tokensVault, setTokensVault] = (0, import_react.useState)({
		githubPat: "",
		renderApiKey: "",
		netlifyToken: "",
		linuxAiApiKey: "",
		linuxAiBaseUrl: "https://api.openai.com/v1",
		linuxAiModel: "gpt-4o-mini",
		geminiApiKey: "",
		agentRouterToken: "",
		agentRouterBaseUrl: "https://agentrouter.org/v1",
		groqApiKey: "",
		grokApiKey: "",
		openRouterApiKey: "",
		replicateToken: "",
		hfToken: "",
		ollamaBaseUrl: "",
		ollamaModel: "llama3.2",
		disabledProviders: []
	});
	const [serverTokensStatus, setServerTokensStatus] = (0, import_react.useState)(null);
	const [loadingTokens, setLoadingTokens] = (0, import_react.useState)(false);
	const [savingTokens, setSavingTokens] = (0, import_react.useState)(false);
	const [detectingModels, setDetectingModels] = (0, import_react.useState)(false);
	const [detectingOllama, setDetectingOllama] = (0, import_react.useState)(false);
	const [detectedOllamaModels, setDetectedOllamaModels] = (0, import_react.useState)([]);
	const [vaultSaveFeedback, setVaultSaveFeedback] = (0, import_react.useState)(null);
	const [deskTxUid, setDeskTxUid] = (0, import_react.useState)("");
	const [deskTxType, setDeskTxType] = (0, import_react.useState)("credit");
	const [deskTxAmount, setDeskTxAmount] = (0, import_react.useState)("150");
	const [deskTxNote, setDeskTxNote] = (0, import_react.useState)("");
	const [deskTxExpiry, setDeskTxExpiry] = (0, import_react.useState)("");
	const [deskTxBusy, setDeskTxBusy] = (0, import_react.useState)(false);
	const [priceDraft, setPriceDraft] = (0, import_react.useState)(() => ({
		...DEFAULT_PACKAGE_PRICES,
		...state.packagePrices || {}
	}));
	(0, import_react.useEffect)(() => {
		if (state.packagePrices) setPriceDraft({
			...DEFAULT_PACKAGE_PRICES,
			...state.packagePrices
		});
	}, [state.packagePrices]);
	const [gatewayDraft, setGatewayDraft] = (0, import_react.useState)(() => ({
		...DEFAULT_PAYMENT_GATEWAY,
		...state.paymentGateway || {}
	}));
	(0, import_react.useEffect)(() => {
		if (state.paymentGateway) setGatewayDraft({
			...DEFAULT_PAYMENT_GATEWAY,
			...state.paymentGateway
		});
	}, [state.paymentGateway]);
	const [socialDraft, setSocialDraft] = (0, import_react.useState)(() => ({
		...DEFAULT_SOCIAL_LINKS,
		...state.socialLinks || {}
	}));
	(0, import_react.useEffect)(() => {
		if (state.socialLinks) setSocialDraft({
			...DEFAULT_SOCIAL_LINKS,
			...state.socialLinks
		});
	}, [state.socialLinks]);
	const [otaDraft, setOtaDraft] = (0, import_react.useState)(() => ({
		...DEFAULT_OTA_UPDATE,
		...state.otaUpdate || {}
	}));
	(0, import_react.useEffect)(() => {
		if (state.otaUpdate) setOtaDraft({
			...DEFAULT_OTA_UPDATE,
			...state.otaUpdate
		});
	}, [state.otaUpdate]);
	const [paymentRequests, setPaymentRequests] = (0, import_react.useState)([]);
	const [loadingPayReqs, setLoadingPayReqs] = (0, import_react.useState)(false);
	const [payActionId, setPayActionId] = (0, import_react.useState)(null);
	const [smsTransactions, setSmsTransactions] = (0, import_react.useState)([]);
	const [smsTrxInput, setSmsTrxInput] = (0, import_react.useState)("");
	const [smsAmountInput, setSmsAmountInput] = (0, import_react.useState)("399");
	const [smsGatewayInput, setSmsGatewayInput] = (0, import_react.useState)("bKash");
	const [smsPhoneInput, setSmsPhoneInput] = (0, import_react.useState)("");
	const [smsBusy, setSmsBusy] = (0, import_react.useState)(false);
	const [vipModalOpen, setVipModalOpen] = (0, import_react.useState)(false);
	const [vipEmailInput, setVipEmailInput] = (0, import_react.useState)("");
	const [vipTrxInput, setVipTrxInput] = (0, import_react.useState)("");
	const [vipPlanInput, setVipPlanInput] = (0, import_react.useState)("pro_30d");
	const [vipTransactions, setVipTransactions] = (0, import_react.useState)([]);
	const [loadingVipTx, setLoadingVipTx] = (0, import_react.useState)(false);
	const [savingVipTx, setSavingVipTx] = (0, import_react.useState)(false);
	const [connectedReposList, setConnectedReposList] = (0, import_react.useState)([]);
	const [loadingConnectedRepos, setLoadingConnectedRepos] = (0, import_react.useState)(false);
	const fetchServerVaultStatus = async (forceRefresh = false) => {
		try {
			const idToken = await getCurrentIdToken(forceRefresh);
			if (!idToken) return null;
			const r = await fetch("/api/admin/tokens-vault/status", { headers: { Authorization: `Bearer ${idToken}` } });
			if (!r.ok) return null;
			const j = await r.json();
			if (j.status) {
				setServerTokensStatus(j.status);
				return j.status;
			}
		} catch {}
		return null;
	};
	const refreshAdminVaultAndRepos = async () => {
		if (!firebaseUserActive) return;
		setLoadingTokens(true);
		setLoadingVipTx(true);
		setLoadingConnectedRepos(true);
		setLoadingPayReqs(true);
		try {
			const [vault, txList, smsList, reposList, payList, srvStatus] = await Promise.all([
				loadAdminTokensVault(),
				listVipTransactionsFromFirestore(),
				listSmsTransactionsFromFirestore().catch(() => []),
				adminListAllConnectedRepos(),
				listPaymentRequestsFromFirestore(true).catch(() => []),
				fetchServerVaultStatus()
			]);
			setSmsTransactions(smsList);
			if (vault) {
				setTokensVault((prev) => ({
					...prev,
					linuxAiBaseUrl: vault.linuxAiBaseUrl || srvStatus?.linuxAiBaseUrl || prev.linuxAiBaseUrl,
					linuxAiModel: vault.linuxAiModel || srvStatus?.linuxAiModel || prev.linuxAiModel,
					agentRouterBaseUrl: vault.agentRouterBaseUrl || srvStatus?.agentRouterBaseUrl || prev.agentRouterBaseUrl || "https://agentrouter.org/v1",
					ollamaBaseUrl: vault.ollamaBaseUrl || srvStatus?.ollamaBaseUrl || prev.ollamaBaseUrl || "",
					ollamaModel: vault.ollamaModel || srvStatus?.ollamaModel || prev.ollamaModel || "llama3.2",
					disabledProviders: Array.isArray(vault.disabledProviders) ? vault.disabledProviders : srvStatus?.disabledProviders || [],
					updatedAt: vault.updatedAt || srvStatus?.updatedAt
				}));
				if (!srvStatus) setServerTokensStatus({
					hasGithubToken: Boolean(vault.githubPat),
					githubMasked: vault.githubPat ? "Cloud Saved" : "",
					hasRenderApiKey: Boolean(vault.renderApiKey),
					renderMasked: vault.renderApiKey ? "Cloud Saved" : "",
					hasNetlifyToken: Boolean(vault.netlifyToken),
					netlifyMasked: vault.netlifyToken ? "Cloud Saved" : "",
					hasLinuxAiApiKey: Boolean(vault.linuxAiApiKey),
					linuxAiKeyMasked: vault.linuxAiApiKey ? "Cloud Saved" : "",
					linuxAiBaseUrl: vault.linuxAiBaseUrl || "https://api.openai.com/v1",
					linuxAiModel: vault.linuxAiModel || "gpt-4o-mini",
					hasGeminiApiKey: Boolean(vault.geminiApiKey),
					geminiMasked: vault.geminiApiKey ? "Cloud Saved" : "",
					hasAgentRouterToken: Boolean(vault.agentRouterToken),
					agentRouterMasked: vault.agentRouterToken ? "Cloud Saved" : "",
					agentRouterBaseUrl: vault.agentRouterBaseUrl || "https://agentrouter.org/v1",
					hasGroqApiKey: Boolean(vault.groqApiKey),
					groqMasked: vault.groqApiKey ? "Cloud Saved" : "",
					hasGrokApiKey: Boolean(vault.grokApiKey),
					grokMasked: vault.grokApiKey ? "Cloud Saved" : "",
					hasReplicateToken: Boolean(vault.replicateToken),
					hasHfToken: Boolean(vault.hfToken),
					hfMasked: vault.hfToken ? "Cloud Saved" : "",
					hasOllama: Boolean(vault.ollamaBaseUrl),
					ollamaBaseUrl: vault.ollamaBaseUrl || "",
					ollamaModel: vault.ollamaModel || "llama3.2",
					disabledProviders: vault.disabledProviders || [],
					updatedAt: vault.updatedAt
				});
				const idToken = await getCurrentIdToken();
				if (idToken && srvStatus && (vault.githubPat && !srvStatus.hasGithubToken || vault.renderApiKey && !srvStatus.hasRenderApiKey || vault.netlifyToken && !srvStatus.hasNetlifyToken || vault.linuxAiApiKey && !srvStatus.hasLinuxAiApiKey || vault.geminiApiKey && !srvStatus.hasGeminiApiKey || vault.agentRouterToken && !srvStatus.hasAgentRouterToken || vault.groqApiKey && !srvStatus.hasGroqApiKey || vault.grokApiKey && !srvStatus.hasGrokApiKey || vault.replicateToken && !srvStatus.hasReplicateToken || vault.hfToken && !srvStatus.hasHfToken)) {
					const syncResp = await fetch("/api/admin/tokens-vault", {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
							Authorization: `Bearer ${idToken}`
						},
						body: JSON.stringify({
							githubToken: vault.githubPat || "",
							renderApiKey: vault.renderApiKey || "",
							netlifyToken: vault.netlifyToken || "",
							linuxAiApiKey: vault.linuxAiApiKey || "",
							linuxAiBaseUrl: vault.linuxAiBaseUrl || "https://api.openai.com/v1",
							linuxAiModel: vault.linuxAiModel || "gpt-4o-mini",
							geminiApiKey: vault.geminiApiKey || "",
							agentRouterToken: vault.agentRouterToken || "",
							agentRouterBaseUrl: vault.agentRouterBaseUrl || "https://agentrouter.org/v1",
							groqApiKey: vault.groqApiKey || "",
							grokApiKey: vault.grokApiKey || "",
							replicateToken: vault.replicateToken || "",
							hfToken: vault.hfToken || "",
							disabledProviders: vault.disabledProviders || []
						})
					});
					if (syncResp.ok) {
						const syncJson = await syncResp.json();
						if (syncJson.status) setServerTokensStatus(syncJson.status);
					}
				}
			}
			await onRefreshActiveModels?.();
			setVipTransactions(txList);
			setConnectedReposList(reposList);
			setPaymentRequests(payList);
		} finally {
			setLoadingTokens(false);
			setLoadingVipTx(false);
			setLoadingConnectedRepos(false);
			setLoadingPayReqs(false);
		}
	};
	(0, import_react.useEffect)(() => {
		fetch("/api/github/config").then((r) => r.ok ? r.json() : null).then((data) => {
			if (!data) return;
			setServerHasGhToken(Boolean(data.hasToken));
			if (data.centralRepo && !centralRepo) setCentralRepo(data.centralRepo);
			else if (data.suggestedRepo && !centralRepo) setCentralRepo(data.suggestedRepo);
		}).catch(() => {});
		fetch("/api/health").then((r) => r.ok ? r.json() : null).then((d) => {
			if (d) setServerHasGeminiKey(Boolean(d.hasApiKey));
		}).catch(() => {});
	}, []);
	(0, import_react.useEffect)(() => {
		if (firebaseUserActive) refreshAdminVaultAndRepos();
	}, [firebaseUserActive]);
	const handleSaveTokensVault = async (e) => {
		e.preventDefault();
		if (!firebaseUserActive) {
			onToast("সার্ভার প্রক্সি ভল্টে সেভ করতে Google দিয়ে লগইন করুন।");
			return;
		}
		setSavingTokens(true);
		setVaultSaveFeedback(null);
		try {
			const idToken = await getCurrentIdToken(true);
			if (!idToken) throw new Error("Firebase সাইন-ইন টোকেন পাওয়া যায়নি। পুনরায় Google লগইন করুন।");
			const nextDisabled = new Set(Array.isArray(tokensVault.disabledProviders) ? tokensVault.disabledProviders : Array.isArray(serverTokensStatus?.disabledProviders) ? serverTokensStatus.disabledProviders : []);
			if (tokensVault.geminiApiKey?.trim()) nextDisabled.delete("gemini");
			if (tokensVault.agentRouterToken?.trim()) nextDisabled.delete("agentrouter");
			if (tokensVault.groqApiKey?.trim()) nextDisabled.delete("groq");
			if (tokensVault.grokApiKey?.trim()) nextDisabled.delete("grok");
			if (tokensVault.openRouterApiKey?.trim()) nextDisabled.delete("openrouter");
			if (tokensVault.hfToken?.trim()) nextDisabled.delete("hf");
			if (tokensVault.ollamaBaseUrl?.trim()) nextDisabled.delete("ollama");
			const srvResp = await fetch("/api/admin/tokens-vault", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${idToken}`
				},
				body: JSON.stringify({
					githubToken: tokensVault.githubPat.trim(),
					renderApiKey: tokensVault.renderApiKey.trim(),
					netlifyToken: tokensVault.netlifyToken.trim(),
					linuxAiApiKey: tokensVault.linuxAiApiKey?.trim() || "",
					linuxAiBaseUrl: tokensVault.linuxAiBaseUrl?.trim() || "https://api.openai.com/v1",
					linuxAiModel: tokensVault.linuxAiModel?.trim() || "gpt-4o-mini",
					geminiApiKey: tokensVault.geminiApiKey?.trim() || "",
					agentRouterToken: tokensVault.agentRouterToken?.trim() || "",
					agentRouterBaseUrl: tokensVault.agentRouterBaseUrl?.trim() || "https://agentrouter.org/v1",
					groqApiKey: tokensVault.groqApiKey?.trim() || "",
					grokApiKey: tokensVault.grokApiKey?.trim() || "",
					openRouterApiKey: tokensVault.openRouterApiKey?.trim() || "",
					replicateToken: tokensVault.replicateToken?.trim() || "",
					hfToken: tokensVault.hfToken?.trim() || "",
					ollamaBaseUrl: tokensVault.ollamaBaseUrl?.trim() || "",
					ollamaModel: tokensVault.ollamaModel?.trim() || "llama3.2",
					disabledProviders: Array.from(nextDisabled)
				})
			});
			const srvJson = await srvResp.json();
			if (!srvResp.ok) throw new Error(srvJson.error || `Server proxy vault HTTP ${srvResp.status}`);
			saveAdminTokensVault({
				githubPat: "",
				renderApiKey: "",
				netlifyToken: "",
				linuxAiBaseUrl: tokensVault.linuxAiBaseUrl?.trim() || "https://api.openai.com/v1",
				linuxAiModel: tokensVault.linuxAiModel?.trim() || "gpt-4o-mini",
				agentRouterBaseUrl: tokensVault.agentRouterBaseUrl?.trim() || "https://agentrouter.org/v1",
				ollamaBaseUrl: tokensVault.ollamaBaseUrl?.trim() || "",
				ollamaModel: tokensVault.ollamaModel?.trim() || "llama3.2",
				disabledProviders: Array.from(nextDisabled)
			}).catch(() => {});
			if (srvJson.status) {
				setServerTokensStatus(srvJson.status);
				setServerHasGhToken(Boolean(srvJson.status.hasGithubToken));
				setServerHasGeminiKey(Boolean(srvJson.status.hasGeminiApiKey));
			}
			setTokensVault((prev) => ({
				...prev,
				githubPat: "",
				renderApiKey: "",
				netlifyToken: "",
				linuxAiApiKey: "",
				geminiApiKey: "",
				agentRouterToken: "",
				groqApiKey: "",
				grokApiKey: "",
				openRouterApiKey: "",
				replicateToken: "",
				hfToken: "",
				disabledProviders: Array.from(nextDisabled),
				updatedAt: srvJson.status?.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
			}));
			await onRefreshActiveModels?.();
			const okMsg = "সব API কী নিরাপদে সার্ভার প্রক্সি ভল্টে (এনক্রিপ্টেড) সংরক্ষিত হয়েছে — ক্লায়েন্ট স্টোরেজে কোনো raw কী সেভ হয়নি!";
			setVaultSaveFeedback({
				ok: true,
				msg: okMsg
			});
			onToast(okMsg);
		} catch (err) {
			const errMsg = err instanceof Error ? err.message : "Tokens Vault সেভ করা যায়নি।";
			setVaultSaveFeedback({
				ok: false,
				msg: errMsg
			});
			onToast(errMsg);
		} finally {
			setSavingTokens(false);
		}
	};
	const normalizeClientOllamaUrl = (raw) => {
		const clean = raw.trim() || "http://localhost:11434";
		if (/^(?:AIza|sk-|hf_|xai-|ar_|ghp_|github_pat_)/i.test(clean) || !/[.:/]/.test(clean) && clean.length > 16) return {
			ok: false,
			error: "Ollama-তে API Token নয়, বরং Local Host URL (যেমন http://localhost:11434 বা http://127.0.0.1:11434) দিতে হয় — কোনো টোকেন লাগে না!"
		};
		const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(clean) ? clean : `http://${clean}`;
		try {
			const parsed = new URL(candidate);
			if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return {
				ok: false,
				error: "Invalid Ollama Base URL (http/https required)."
			};
			return {
				ok: true,
				url: candidate.replace(/\/+$/, "")
			};
		} catch {
			return {
				ok: false,
				error: "Invalid Ollama Base URL — উদাহরণ: http://localhost:11434"
			};
		}
	};
	const handleSaveProviderToken = async (provider, tokenValue, extraBaseUrl) => {
		let cleanToken = tokenValue.trim();
		if (provider === "ollama") {
			const norm = normalizeClientOllamaUrl(cleanToken);
			if (!norm.ok) {
				onToast(norm.error);
				return;
			}
			cleanToken = norm.url;
		} else if (!cleanToken) {
			onToast("অনুগ্রহ করে বৈধ API Token লিখুন।");
			return;
		}
		if (!firebaseUserActive) {
			onToast("টোকেন সংরক্ষণ করতে Google দিয়ে লগইন করুন।");
			return;
		}
		setSavingTokens(true);
		try {
			const idToken = await getCurrentIdToken(true);
			if (!idToken) throw new Error("Firebase সাইন-ইন টোকেন পাওয়া যায়নি।");
			const nextDisabled = new Set(Array.isArray(serverTokensStatus?.disabledProviders) ? serverTokensStatus.disabledProviders : []);
			nextDisabled.delete(provider);
			const response = await fetch("/api/admin/tokens-vault", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${idToken}`
				},
				body: JSON.stringify({
					...provider === "gemini" ? { geminiApiKey: cleanToken } : {},
					...provider === "agentrouter" ? {
						agentRouterToken: cleanToken,
						agentRouterBaseUrl: extraBaseUrl?.trim() || tokensVault.agentRouterBaseUrl || "https://agentrouter.org/v1"
					} : {},
					...provider === "groq" ? { groqApiKey: cleanToken } : {},
					...provider === "grok" ? { grokApiKey: cleanToken } : {},
					...provider === "openrouter" ? { openRouterApiKey: cleanToken } : {},
					...provider === "hf" ? { hfToken: cleanToken } : {},
					...provider === "ollama" ? {
						ollamaBaseUrl: cleanToken,
						ollamaModel: tokensVault.ollamaModel?.trim() || "llama3.2"
					} : {},
					disabledProviders: Array.from(nextDisabled)
				})
			});
			const srvResp = await response.json();
			if (!response.ok) throw new Error(srvResp.error || `Proxy vault HTTP ${response.status}`);
			if (srvResp.status) {
				setServerTokensStatus(srvResp.status);
				setServerHasGeminiKey(Boolean(srvResp.status.hasGeminiApiKey));
			}
			setTokensVault((prev) => ({
				...prev,
				...provider === "gemini" ? { geminiApiKey: "" } : {},
				...provider === "agentrouter" ? {
					agentRouterToken: "",
					agentRouterBaseUrl: extraBaseUrl?.trim() || prev.agentRouterBaseUrl || "https://agentrouter.org/v1"
				} : {},
				...provider === "groq" ? { groqApiKey: "" } : {},
				...provider === "grok" ? { grokApiKey: "" } : {},
				...provider === "openrouter" ? { openRouterApiKey: "" } : {},
				...provider === "hf" ? { hfToken: "" } : {},
				...provider === "ollama" ? { ollamaBaseUrl: cleanToken } : {},
				disabledProviders: Array.from(nextDisabled)
			}));
			await onRefreshActiveModels?.();
			onToast(provider === "ollama" ? `Ollama Local Server (${cleanToken}) সক্রিয় হয়েছে — কোনো API Token ছাড়াই সংযুক্ত!` : `${provider.toUpperCase()} কী সার্ভার প্রক্সিতে যুক্ত হয়েছে এবং লাইভ মডেল ডিটেক্ট সম্পন্ন!`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "টোকেন অ্যাক্টিভ করা যায়নি।");
		} finally {
			setSavingTokens(false);
		}
	};
	const handleAutoDetectOllama = async () => {
		if (detectingOllama || savingTokens) return;
		if (!firebaseUserActive) {
			onToast("Ollama অটো-ডিটেক্ট সেভ করতে Google দিয়ে লগইন করুন।");
			return;
		}
		setDetectingOllama(true);
		try {
			let found = (await Promise.all([
				"http://localhost:11434",
				"http://127.0.0.1:11434",
				"http://localhost:11435",
				"http://127.0.0.1:11435"
			].map(async (url) => {
				const ctl = new AbortController();
				const timer = window.setTimeout(() => ctl.abort(), 1200);
				try {
					const resp = await fetch(`${url}/api/tags`, { signal: ctl.signal });
					if (!resp.ok) return null;
					const json = await resp.json();
					return {
						baseUrl: url,
						models: Array.isArray(json.models) ? json.models.map((m) => String(m.name || "").trim()).filter(Boolean) : []
					};
				} catch {
					return null;
				} finally {
					window.clearTimeout(timer);
				}
			}))).find((p) => Boolean(p)) || null;
			const idToken = await getCurrentIdToken(true);
			if (!idToken) throw new Error("Firebase সাইন-ইন টোকেন পাওয়া যায়নি।");
			if (!found) {
				const srvResp = await fetch("/api/ai/ollama/auto-detect", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Authorization: `Bearer ${idToken}`
					},
					body: JSON.stringify({ autoSave: true })
				});
				const srvData = await srvResp.json().catch(() => ({}));
				if (!srvResp.ok) throw new Error(srvData.error || `Auto-detect HTTP ${srvResp.status}`);
				if (srvData.detected && srvData.baseUrl) {
					const srvModels = Array.isArray(srvData.models) ? srvData.models : [];
					setDetectedOllamaModels(srvModels);
					setTokensVault((prev) => ({
						...prev,
						ollamaBaseUrl: srvData.baseUrl || prev.ollamaBaseUrl,
						ollamaModel: srvData.defaultModel || srvModels[0] || prev.ollamaModel || "llama3.2"
					}));
					if (srvData.status) setServerTokensStatus(srvData.status);
					await onRefreshActiveModels?.();
					onToast(`Ollama অটো-ডিটেক্ট সফল (${srvData.baseUrl}) • ${srvModels.length || 1}টি মডেল ACTIVE হয়েছে!`);
					return;
				}
				setTokensVault((prev) => ({
					...prev,
					ollamaBaseUrl: prev.ollamaBaseUrl?.trim() || "http://localhost:11434"
				}));
				onToast(srvData.message || "চলমান Ollama সার্ভার পাওয়া যায়নি — ডিফল্ট http://localhost:11434 বসিয়ে দেওয়া হয়েছে। Termux/PC-তে \"ollama serve\" চালিয়ে পুনরায় ক্লিক করুন।");
				return;
			}
			const preferredModel = found.models.find((m) => /llama3\.2|qwen2\.5-coder|deepseek-coder/i.test(m)) || found.models[0] || tokensVault.ollamaModel || "llama3.2";
			setDetectedOllamaModels(found.models);
			setTokensVault((prev) => ({
				...prev,
				ollamaBaseUrl: found.baseUrl,
				ollamaModel: preferredModel
			}));
			const nextDisabled = new Set(Array.isArray(serverTokensStatus?.disabledProviders) ? serverTokensStatus.disabledProviders : []);
			nextDisabled.delete("ollama");
			const saveResp = await fetch("/api/admin/tokens-vault", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${idToken}`
				},
				body: JSON.stringify({
					ollamaBaseUrl: found.baseUrl,
					ollamaModel: preferredModel,
					disabledProviders: Array.from(nextDisabled)
				})
			});
			const saveJson = await saveResp.json();
			if (!saveResp.ok) throw new Error(saveJson.error || `Vault HTTP ${saveResp.status}`);
			if (saveJson.status) setServerTokensStatus(saveJson.status);
			await onRefreshActiveModels?.();
			onToast(`Local Ollama অটো-কানেক্ট সম্পন্ন (${found.baseUrl}) • ${found.models.length || 1}টি মডেল ACTIVE হয়েছে!`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "Ollama অটো-ডিটেক্ট ব্যর্থ হয়েছে।");
		} finally {
			setDetectingOllama(false);
		}
	};
	const handleRemoveProviderToken = async (provider) => {
		if (!firebaseUserActive) {
			onToast("টোকেন রিমুভ করতে Google দিয়ে লগইন করুন।");
			return;
		}
		setSavingTokens(true);
		try {
			const idToken = await getCurrentIdToken(true);
			if (!idToken) throw new Error("Firebase সাইন-ইন টোকেন পাওয়া যায়নি।");
			const nextDisabled = new Set(Array.isArray(serverTokensStatus?.disabledProviders) ? serverTokensStatus.disabledProviders : []);
			nextDisabled.add(provider);
			const response = await fetch("/api/admin/tokens-vault", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${idToken}`
				},
				body: JSON.stringify({
					clearFields: [{
						gemini: "geminiApiKey",
						agentrouter: "agentRouterToken",
						groq: "groqApiKey",
						grok: "grokApiKey",
						openrouter: "openRouterApiKey",
						hf: "hfToken",
						ollama: "ollamaBaseUrl"
					}[provider]],
					disabledProviders: Array.from(nextDisabled)
				})
			});
			const srvResp = await response.json();
			if (!response.ok) throw new Error(srvResp.error || `Proxy vault HTTP ${response.status}`);
			if (srvResp.status) {
				setServerTokensStatus(srvResp.status);
				setServerHasGeminiKey(Boolean(srvResp.status.hasGeminiApiKey));
			}
			setTokensVault((prev) => ({
				...prev,
				...provider === "gemini" ? { geminiApiKey: "" } : {},
				...provider === "agentrouter" ? { agentRouterToken: "" } : {},
				...provider === "groq" ? { groqApiKey: "" } : {},
				...provider === "grok" ? { grokApiKey: "" } : {},
				...provider === "openrouter" ? { openRouterApiKey: "" } : {},
				...provider === "hf" ? { hfToken: "" } : {},
				...provider === "ollama" ? { ollamaBaseUrl: "" } : {},
				disabledProviders: Array.from(nextDisabled)
			}));
			await onRefreshActiveModels?.();
			onToast(`${provider.toUpperCase()} সার্ভার প্রক্সি থেকে রিমুভ করা হয়েছে — মডেল লিস্ট থেকে সরানো হয়েছে।`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "টোকেন রিমুভ করা যায়নি।");
		} finally {
			setSavingTokens(false);
		}
	};
	const handleImportKeysJson = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		if (!firebaseUserActive) {
			onToast("কী ইমপোর্ট করতে Google দিয়ে লগইন করুন।");
			return;
		}
		setSavingTokens(true);
		try {
			const rawText = await file.text();
			const parsed = JSON.parse(rawText);
			const idToken = await getCurrentIdToken(true);
			if (!idToken) throw new Error("Firebase সাইন-ইন টোকেন পাওয়া যায়নি।");
			const allowedPayload = {};
			for (const k of [
				"geminiApiKey",
				"groqApiKey",
				"grokApiKey",
				"openRouterApiKey",
				"agentRouterToken",
				"agentRouterBaseUrl",
				"hfToken",
				"githubToken",
				"githubPat",
				"renderApiKey",
				"netlifyToken",
				"replicateToken",
				"linuxAiApiKey",
				"linuxAiBaseUrl",
				"linuxAiModel",
				"ollamaBaseUrl",
				"ollamaModel"
			]) if (typeof parsed[k] === "string" && String(parsed[k]).trim()) allowedPayload[k] = String(parsed[k]).trim().slice(0, 512);
			if (Object.keys(allowedPayload).length === 0) throw new Error("JSON ফাইলে কোনো বৈধ API কী ফিল্ড পাওয়া যায়নি।");
			const resp = await fetch("/api/admin/tokens-vault", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${idToken}`
				},
				body: JSON.stringify(allowedPayload)
			});
			const json = await resp.json();
			if (!resp.ok) throw new Error(json.error || `Proxy import HTTP ${resp.status}`);
			if (json.status) {
				setServerTokensStatus(json.status);
				setServerHasGeminiKey(Boolean(json.status.hasGeminiApiKey));
			}
			await onRefreshActiveModels?.();
			onToast(`${Object.keys(allowedPayload).length}টি ফিল্ড সরাসরি সার্ভার প্রক্সিতে ইমপোর্ট হয়েছে (localStorage মুক্ত)!`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "JSON কী ইমপোর্ট ব্যর্থ হয়েছে।");
		} finally {
			setSavingTokens(false);
		}
	};
	const handleDetectModels = async () => {
		setDetectingModels(true);
		try {
			await fetch("/api/ai/detect-models", { method: "POST" });
			await onRefreshActiveModels?.();
			onToast("সব অ্যাক্টিভ API প্রোভাইডারের লাইভ মডেল রিফ্রেশ হয়েছে!");
		} catch {
			onToast("মডেল ডিটেকশন ব্যর্থ হয়েছে।");
		} finally {
			setDetectingModels(false);
		}
	};
	const handleAddSmsRecord = async (e) => {
		e.preventDefault();
		if (!firebaseUserActive) {
			onToast("Firebase-এ সেভ করতে Google দিয়ে লগইন করুন।");
			return;
		}
		const cleanTrx = smsTrxInput.trim().toUpperCase();
		const amountNum = Number(smsAmountInput);
		if (cleanTrx.length < 4 || !Number.isFinite(amountNum) || amountNum <= 0) {
			onToast("সঠিক TrxID এবং BDT টাকার পরিমাণ লিখুন।");
			return;
		}
		setSmsBusy(true);
		try {
			const rec = await createSmsTransactionInFirestore({
				trxId: cleanTrx,
				amount: amountNum,
				method: smsGatewayInput,
				sender: smsPhoneInput.trim() || void 0
			});
			setSmsTransactions((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
			setSmsTrxInput("");
			setSmsPhoneInput("");
			onToast(`SMS রেকর্ড যুক্ত হয়েছে: ${rec.trxId} · ৳${rec.amount}`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "SMS রেকর্ড তৈরি করা যায়নি।");
		} finally {
			setSmsBusy(false);
		}
	};
	const handlePurgeExpiredSms = async () => {
		setSmsBusy(true);
		try {
			const purged = await purgeExpiredSmsTransactionsInFirestore();
			const fresh = await listSmsTransactionsFromFirestore();
			setSmsTransactions(fresh);
			onToast(purged > 0 ? `${purged}টি মেয়াদোত্তীর্ণ (>24h) SMS মুছে ফেলা হয়েছে।` : "কোনো মেয়াদোত্তীর্ণ SMS নেই।");
		} catch (err) {
			onToast(err instanceof Error ? err.message : "Purge ব্যর্থ হয়েছে।");
		} finally {
			setSmsBusy(false);
		}
	};
	const handleSaveVipTransaction = async (e) => {
		e.preventDefault();
		if (!firebaseUserActive) {
			onToast("Firebase-এ সেভ করতে Google দিয়ে লগইন করুন।");
			return;
		}
		const cleanEmail = vipEmailInput.trim().toLowerCase();
		const cleanTrx = vipTrxInput.trim();
		if (!cleanEmail || !cleanEmail.includes("@")) {
			onToast("সঠিক Gmail ঠিকানা লিখুন।");
			return;
		}
		if (cleanTrx.length < 4) {
			onToast("কমপক্ষে ৪ অক্ষরের Unique Payment TrxID লিখুন।");
			return;
		}
		setSavingVipTx(true);
		try {
			const created = await createVipTransactionInFirestore({
				userEmail: cleanEmail,
				trxId: cleanTrx,
				planId: vipPlanInput
			});
			setVipTransactions((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
			setVipEmailInput("");
			setVipTrxInput("");
			onToast(`${cleanEmail}-এর জন্য TrxID (${cleanTrx}) Firebase-এ সেভ হয়েছে!`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "VIP TrxID সেভ করা যায়নি।");
		} finally {
			setSavingVipTx(false);
		}
	};
	const handleDeleteVipTransaction = async (txDocId) => {
		try {
			await deleteVipTransactionInFirestore(txDocId);
			setVipTransactions((prev) => prev.filter((x) => x.id !== txDocId));
			onToast("VIP TrxID রেকর্ড মুছে ফেলা হয়েছে।");
		} catch (err) {
			onToast(err instanceof Error ? err.message : "ডিলিট ব্যর্থ হয়েছে।");
		}
	};
	const handleReviewPaymentRequest = async (req, decision) => {
		if (!firebaseUserActive) {
			onToast("Firebase-এ আপডেট করতে Google দিয়ে লগইন করুন।");
			return;
		}
		setPayActionId(req.id);
		try {
			const reviewer = state.sessionUser?.email || "Admin";
			const note = decision === "approved" ? `Approved by ${reviewer}` : `Rejected by ${reviewer}`;
			await updatePaymentRequestStatusInFirestore({
				reqId: req.id,
				status: decision,
				adminNote: note
			});
			if (decision === "approved") {
				const planId = req.planId === "starter_7d" || req.planId === "lifetime_elite" ? req.planId : "pro_30d";
				const days = planId === "starter_7d" ? 7 : planId === "pro_30d" ? 30 : 3650;
				const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1e3).toISOString().slice(0, 10);
				const targetQuota = planId === "lifetime_elite" ? 1e3 : planId === "pro_30d" ? 500 : 250;
				try {
					const created = await createVipTransactionInFirestore({
						userEmail: req.userEmail,
						trxId: req.trxId,
						planId
					});
					setVipTransactions((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
				} catch {}
				const matchedUser = state.users.find((u) => u.uid === req.uid || u.email.toLowerCase() === req.userEmail.toLowerCase());
				if (matchedUser) {
					onUpdateState((prev) => ({
						...prev,
						users: prev.users.map((x) => x.uid === matchedUser.uid ? {
							...x,
							role: x.role === "ADMIN" ? "ADMIN" : "PRO",
							isPro: true,
							dailyLimit: Math.max(x.dailyLimit || 100, targetQuota),
							proExpiresAt: expiryDate,
							proExpiryDate: expiryDate
						} : x)
					}));
					await onAdminUpdateUser?.(matchedUser.uid, {
						role: "PRO",
						isPro: true,
						dailyLimit: Math.max(matchedUser.dailyLimit || 100, targetQuota),
						proExpiresAt: expiryDate,
						proExpiryDate: expiryDate
					});
				}
				onToast(`${req.userEmail}-এর পেমেন্ট (${req.trxId}) অনুমোদিত ও PRO সক্রিয় হয়েছে!`);
			} else onToast(`পেমেন্ট (${req.trxId}) বাতিল করা হয়েছে।`);
			setPaymentRequests((prev) => prev.map((item) => item.id === req.id ? {
				...item,
				status: decision,
				adminNote: note,
				reviewedBy: reviewer,
				reviewedAt: (/* @__PURE__ */ new Date()).toISOString()
			} : item));
		} catch (err) {
			onToast(err instanceof Error ? err.message : "পেমেন্ট রিভিউ আপডেট ব্যর্থ হয়েছে।");
		} finally {
			setPayActionId(null);
		}
	};
	const handleSaveCentralRepo = async () => {
		const clean = centralRepo.trim();
		if (!clean) return onToast("Enter GitHub repo (e.g. username/apk-factory)");
		setSavingRepo(true);
		try {
			const res = await fetch("/api/admin/github-repo", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					adminEmail: state.sessionUser?.email,
					adminUid: state.sessionUser?.uid,
					repo: clean
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
			setCentralRepo(data.centralRepo);
			onUpdateState((prev) => ({
				...prev,
				githubRepo: data.centralRepo
			}));
			if (firebaseUserActive && onSyncGlobalConfig) await onSyncGlobalConfig({ githubRepo: data.centralRepo });
			onToast(`Central GitHub repo saved (${data.centralRepo})`);
		} catch (err) {
			onToast(err instanceof Error ? err.message : "Failed saving central repo");
		} finally {
			setSavingRepo(false);
		}
	};
	const proCount = state.users.filter((u) => u.role === "PRO" || u.role === "ADMIN").length;
	const bannedCount = state.users.filter((u) => u.banned).length;
	const userReports = state.mails.filter((m) => m.type === "report");
	const openReports = userReports.filter((r) => !r.resolved).length;
	const openAlerts = state.alerts.filter((a) => !a.resolved).length + openReports;
	const allProfiles = [...BUILTIN_PROFILES.map((p) => ({
		...p,
		enabled: !state.disabledBuiltinIds.includes(p.id)
	})), ...state.customProfiles];
	const tabs = [
		{
			id: "overview",
			label: "Overview & Security"
		},
		{
			id: "models",
			label: "API Models"
		},
		{
			id: "users",
			label: "Users & Access"
		},
		{
			id: "pro",
			label: "PRO Codes"
		},
		{
			id: "mail",
			label: `Mailbox (${openAlerts})`
		}
	];
	const searchLower = userSearch.trim().toLowerCase();
	const filteredUsers = state.users.filter((u) => {
		if (state.userFilter === "BANNED" && !u.banned) return false;
		if (state.userFilter === "PRO" && u.role !== "PRO" && u.role !== "ADMIN") return false;
		if (state.userFilter === "FREE" && (u.role !== "USER" || u.banned)) return false;
		if (searchLower) return u.uid.toLowerCase().includes(searchLower) || u.email.toLowerCase().includes(searchLower) || u.displayName.toLowerCase().includes(searchLower);
		return true;
	});
	const handleTaskModelChange = (key, modelId) => {
		const nextTaskModels = {
			...state.taskModels,
			[key]: modelId
		};
		onUpdateState((prev) => ({
			...prev,
			taskModels: nextTaskModels
		}));
		onSyncGlobalConfig?.({ taskModels: nextTaskModels });
		onToast(`${key} model updated: ${modelId}`);
	};
	const handleAddProfile = () => {
		const name = newProfName.trim();
		if (!name) return onToast("Enter a profile name.");
		const profile = {
			id: `cp_${Date.now()}`,
			name,
			modelId: newProfModel,
			thinkingLevel: newProfThinking,
			enabled: true,
			desc: `Custom Studio (${newProfThinking} Thinking)`,
			sys: newProfSys.trim() || `You are ${name}, an expert high-thinking BNX AI Studio assistant.`
		};
		onUpdateState((prev) => ({
			...prev,
			customProfiles: [...prev.customProfiles, profile]
		}));
		setNewProfName("");
		setNewProfSys("");
		onToast(`Added "${name}"`);
	};
	const handleToggleProfile = (p) => {
		onUpdateState((prev) => {
			if (p.builtin) {
				const exists = prev.disabledBuiltinIds.includes(p.id);
				return {
					...prev,
					disabledBuiltinIds: exists ? prev.disabledBuiltinIds.filter((x) => x !== p.id) : [...prev.disabledBuiltinIds, p.id]
				};
			}
			return {
				...prev,
				customProfiles: prev.customProfiles.map((cp) => cp.id === p.id ? {
					...cp,
					enabled: !cp.enabled
				} : cp)
			};
		});
	};
	const handleAddUser = () => {
		const displayName = nuName.trim();
		const email = nuEmail.trim().toLowerCase();
		if (!displayName || !email) return onToast("Enter name and email.");
		const rec = {
			uid: `u_${Date.now()}`,
			displayName,
			email,
			role: nuRole,
			banned: false,
			dailyLimit: nuRole === "PRO" ? 500 : state.freeDailyLimit,
			dailyCount: 0,
			lastDate: todayStr(),
			balance: nuRole === "PRO" ? 2e3 : 500,
			features: { ...DEFAULT_FEATURE_ACCESS }
		};
		onUpdateState((prev) => ({
			...prev,
			users: [...prev.users, rec]
		}));
		setNewUserModal(false);
		setNuName("");
		setNuEmail("");
		onToast("User added");
	};
	const handleSendMailSubmit = async (e) => {
		e.preventDefault();
		if (!onSendAdminMail || !mailSubject.trim() || !mailBody.trim() || sendingMail) return;
		if (mailMode === "direct" && !mailTarget.trim()) {
			onToast("একক ইউজারের UID অথবা Gmail লিখুন।");
			return;
		}
		setSendingMail(true);
		try {
			await onSendAdminMail({
				mode: mailMode,
				recipientUidOrEmail: mailTarget.trim(),
				subject: mailSubject.trim(),
				body: mailBody.trim()
			});
			setMailSubject("");
			setMailBody("");
		} finally {
			setSendingMail(false);
		}
	};
	const modelCheckResult = autoCorrectModelId(modelCheckInput);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-40 flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						className: "flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800",
						"aria-label": "Back",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "h-4 w-4" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 font-display text-base font-bold",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "h-4 w-4 text-cyan-500" }), "Master Admin Console"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void onSyncGlobalConfig?.(),
						title: "Sync All Config",
						className: "flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: "h-4 w-4" })
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex-1 overflow-y-auto px-4 py-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto flex w-full max-w-4xl flex-col gap-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7",
							children: [
								[
									{
										label: "Users",
										val: state.users.length
									},
									{
										label: "PRO / Admin",
										val: proCount
									},
									{
										label: "Banned",
										val: bannedCount
									},
									{
										label: "Projects",
										val: state.history.length
									},
									{
										label: "Inbox / Alerts",
										val: openAlerts
									}
								].map((stat) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-display text-xl font-extrabold text-cyan-500 tabular-nums",
										children: stat.val
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400",
										children: stat.label
									})]
								}, stat.label)),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => {
										setTokensModalOpen(true);
										if (firebaseUserActive) refreshAdminVaultAndRepos();
									},
									className: "group rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-500/12 to-cyan-500/10 p-3 text-center transition hover:border-indigo-400 hover:shadow-[0_0_20px_rgba(99,102,241,0.2)]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-center gap-1.5 font-display text-lg font-extrabold text-indigo-500 dark:text-indigo-300",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "tabular-nums",
											children: [serverTokensStatus ? [
												serverTokensStatus.hasGithubToken,
												serverTokensStatus.hasRenderApiKey,
												serverTokensStatus.hasNetlifyToken,
												serverTokensStatus.hasLinuxAiApiKey
											].filter(Boolean).length : [
												tokensVault.githubPat,
												tokensVault.renderApiKey,
												tokensVault.netlifyToken,
												tokensVault.linuxAiApiKey
											].filter((x) => Boolean(x && x.trim())).length, "/4"]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-200",
										children: "Tokens Vault"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => {
										setVipModalOpen(true);
										if (firebaseUserActive) refreshAdminVaultAndRepos();
									},
									className: "group rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/12 to-pink-500/10 p-3 text-center transition hover:border-amber-400 hover:shadow-[0_0_20px_rgba(245,158,11,0.2)]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-center gap-1.5 font-display text-lg font-extrabold text-amber-500 dark:text-amber-300",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "tabular-nums",
											children: vipTransactions.length
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-200",
										children: "VIP Users"
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex gap-1.5 overflow-x-auto pb-1 no-scrollbar",
							children: tabs.map((tab) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onUpdateState((prev) => ({
									...prev,
									adminTab: tab.id
								})),
								className: `min-h-[36px] rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition ${state.adminTab === tab.id ? "bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"}`,
								children: tab.label
							}, tab.id))
						}),
						state.adminTab === "overview" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
											className: "font-display text-base font-bold",
											children: "Global App Controls"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-start gap-2.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: `mt-0.5 h-5 w-5 ${state.maintenanceMode ? "text-rose-500" : "text-emerald-500"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-sm font-bold",
													children: [
														"App ON / OFF Kill-Switch",
														" ",
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: `ml-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${state.maintenanceMode ? "bg-rose-500/15 text-rose-500" : "bg-emerald-500/15 text-emerald-500"}`,
															children: state.maintenanceMode ? "APP LOCKED (OFF)" : "SYSTEM ONLINE (ON)"
														})
													]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs text-slate-500 dark:text-slate-400",
													children: "অ্যাপ চালু/বন্ধ (Maintenance Lock) এখান থেকে রিমোটলি নিয়ন্ত্রণ করুন"
												})] })]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: async () => {
													const nextVal = !state.maintenanceMode;
													onUpdateState((prev) => ({
														...prev,
														maintenanceMode: nextVal
													}));
													if (await onSyncGlobalConfig?.({ maintenanceMode: nextVal }) !== false) onToast(nextVal ? "App Locked (Maintenance OFF)" : "App Online (ON)");
												},
												className: `min-h-[38px] rounded-xl px-4 text-xs font-bold text-white shadow ${state.maintenanceMode ? "bg-rose-600 hover:bg-rose-500" : "bg-emerald-600 hover:bg-emerald-500"}`,
												children: state.maintenanceMode ? "Turn App ON" : "Turn App OFF"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "mb-1 block text-xs font-semibold text-slate-500",
												children: "Default Free Daily Quota"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													min: 1,
													value: freeLim,
													onChange: (e) => setFreeLim(e.target.value),
													className: "flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														const nextLim = Math.max(1, Number(freeLim) || 100);
														onUpdateState((prev) => ({
															...prev,
															freeDailyLimit: nextLim
														}));
														if (await onSyncGlobalConfig?.({ freeDailyLimit: nextLim }) !== false) onToast("Free daily limit updated & saved");
													},
													className: "min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white",
													children: "Save"
												})]
											})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "mb-1 block text-xs font-semibold text-slate-500",
												children: "Global Announcement Banner"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: ann,
													onChange: (e) => setAnn(e.target.value),
													placeholder: "Broadcast banner…",
													className: "flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														const nextAnn = ann.trim();
														onUpdateState((prev) => ({
															...prev,
															announcement: nextAnn
														}));
														if (await onSyncGlobalConfig?.({ announcement: nextAnn }) !== false) onToast("Announcement updated & saved");
													},
													className: "min-h-[38px] rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white",
													children: "Set"
												})]
											})] })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center justify-between gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-xs font-bold text-slate-800 dark:text-slate-100",
													children: [
														"Firebase Global Sync (",
														fbInfo.projectId,
														")"
													]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "font-mono text-[10px] text-slate-500 dark:text-slate-400",
													children: ["DB: ", fbInfo.databaseId]
												})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: !firebaseUserActive,
													onClick: () => void onSyncGlobalConfig?.(),
													className: "min-h-[34px] rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white disabled:opacity-50",
													children: firebaseUserActive ? "Sync to Firebase" : "Google Sign-In Required"
												})]
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "mb-1.5 flex flex-wrap items-center justify-between gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "text-xs font-bold text-slate-700 dark:text-slate-200",
													children: "Central GitHub APK Repo (All Users)"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `rounded-lg px-2 py-0.5 text-[10px] font-bold ${serverHasGhToken ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-600 dark:text-amber-300"}`,
													children: serverHasGhToken === null ? "Checking…" : serverHasGhToken ? "GITHUB_TOKEN_APK Connected" : "Set GITHUB_TOKEN_APK in Secrets"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: centralRepo,
													onChange: (e) => setCentralRepo(e.target.value),
													placeholder: "username/apk-factory",
													className: "flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: savingRepo,
													onClick: handleSaveCentralRepo,
													className: "min-h-[38px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-55",
													children: savingRepo ? "Saving…" : "Save"
												})]
											})]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-cyan-500/30 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderGit2, { className: "h-4 w-4 text-cyan-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
													className: "font-display text-sm font-bold",
													children: [
														"All Users Connected GitHub Repositories (",
														connectedReposList.length,
														")"
													]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: loadingConnectedRepos || !firebaseUserActive,
												onClick: () => void refreshAdminVaultAndRepos(),
												className: "inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:border-cyan-500 disabled:opacity-50 dark:border-slate-700",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: `h-3.5 w-3.5 ${loadingConnectedRepos ? "animate-spin" : ""}` }), "Refresh"]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-xs text-slate-500 dark:text-slate-400",
											children: "সব ইউজার তাদের নিজ নিজ GitHub অ্যাকাউন্ট থেকে যে রিপোজিটরিগুলো যুক্ত বা পাবলিশ করেছেন তার পূর্ণ তালিকা (সাধারণ ইউজাররা শুধু নিজেদের রিপো দেখতে পান)।"
										}),
										connectedReposList.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500 dark:border-slate-800",
											children: "এখনো কোনো ইউজার GitHub রিপোজিটরি যুক্ত করেননি।"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "max-h-64 overflow-x-auto overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
												className: "w-full text-left text-xs",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
													className: "bg-slate-50 text-[11px] font-bold text-slate-600 dark:bg-slate-950/70 dark:text-slate-300",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
															className: "px-3 py-2",
															children: "User Name"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
															className: "px-3 py-2",
															children: "Gmail Address"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
															className: "px-3 py-2",
															children: "Repository Name"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
															className: "px-3 py-2 text-right",
															children: "Branch"
														})
													] })
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
													className: "divide-y divide-slate-200 dark:divide-slate-800",
													children: connectedReposList.map((cr) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
														className: "hover:bg-slate-50/70 dark:hover:bg-slate-800/40",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
																className: "px-3 py-2 font-semibold text-slate-800 dark:text-slate-100",
																children: cr.ownerName
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
																className: "px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400",
																children: cr.ownerEmail
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
																className: "px-3 py-2",
																children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
																	href: `https://github.com/${cr.repoFullName}`,
																	target: "_blank",
																	rel: "noopener noreferrer",
																	className: "inline-flex items-center gap-1 font-mono font-bold text-cyan-600 hover:underline dark:text-cyan-400",
																	children: [
																		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Github, { className: "h-3.5 w-3.5" }),
																		cr.repoFullName,
																		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "h-3 w-3" })
																	]
																})
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
																className: "px-3 py-2 text-right font-mono text-[11px] text-slate-500",
																children: cr.defaultBranch
															})
														]
													}, cr.id))
												})]
											})
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-emerald-500/30 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "h-4 w-4 text-emerald-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
													className: "font-display text-sm font-bold",
													children: "Anti-Tamper Multi-Layer Watermark"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													const nextWm = {
														...state.watermark,
														enabled: !state.watermark.enabled
													};
													onUpdateState((prev) => ({
														...prev,
														watermark: nextWm
													}));
													onSyncGlobalConfig?.({ watermark: nextWm });
												},
												className: `min-h-[32px] rounded-xl px-3 text-xs font-bold ${state.watermark.enabled ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "border border-slate-300 text-slate-500 dark:border-slate-700"}`,
												children: state.watermark.enabled ? "Watermark Active" : "Disabled"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-xs text-slate-500 dark:text-slate-400",
											children: "জেনারেটেড ইমেজের নিচের ডান কোণায় সূক্ষ্ম ও পরিষ্কার “By BNX” সিগনেচার এবং HTML/কোড এক্সপোর্টে প্রোটেক্টেড ওয়াটারমার্ক যুক্ত থাকে।"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "mb-1 block text-xs font-semibold",
												children: "Watermark Label"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: wmText,
													onChange: (e) => setWmText(e.target.value),
													className: "flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														const nextWm = {
															...state.watermark,
															text: wmText.trim() || "BNX AI STUDIO"
														};
														onUpdateState((prev) => ({
															...prev,
															watermark: nextWm
														}));
														if (await onSyncGlobalConfig?.({ watermark: nextWm }) !== false) onToast("Watermark label saved");
													},
													className: "min-h-[36px] rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white",
													children: "Apply"
												})]
											})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "mb-1 flex justify-between text-xs font-semibold",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Corner Signature Opacity" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "font-mono tabular-nums",
													children: [Math.round((state.watermark.opacity || .24) * 100), "%"]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-3",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "range",
													min: .12,
													max: .65,
													step: .02,
													value: state.watermark.opacity,
													onChange: (e) => {
														const nextWm = {
															...state.watermark,
															opacity: Number(e.target.value)
														};
														onUpdateState((prev) => ({
															...prev,
															watermark: nextWm
														}));
													},
													onMouseUp: () => {
														onSyncGlobalConfig?.({ watermark: state.watermark });
													},
													onTouchEnd: () => {
														onSyncGlobalConfig?.({ watermark: state.watermark });
													},
													className: "flex-1 accent-emerald-500"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														const nextWm = {
															...state.watermark,
															lockTamper: !state.watermark.lockTamper
														};
														onUpdateState((prev) => ({
															...prev,
															watermark: nextWm
														}));
														await onSyncGlobalConfig?.({ watermark: nextWm });
													},
													className: `min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold ${state.watermark.lockTamper ? "bg-emerald-600 text-white" : "border border-slate-300 dark:border-slate-700"}`,
													children: state.watermark.lockTamper ? "HTML Guard On" : "Corner Only"
												})]
											})] })]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "h-4 w-4 text-cyan-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "font-display text-sm font-bold",
												children: "UI Visibility Manager (Hide / Unhide — Server & Firestore)"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "text-[11px] text-slate-500 dark:text-slate-400",
												children: "ইউজারদের জন্য যেকোনো ট্যাব বা অপশন রিয়েল-টাইমে হাইড বা আনহাইড করুন। সেভ করলে সার্ভার ও ফায়ারবেসে সিঙ্ক হবে।"
											})] })]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													onUpdateState((prev) => ({
														...prev,
														uiVisibility: { ...DEFAULT_VISIBILITY_CONFIG }
													}));
													onToast("সব অপশন Visible করা হয়েছে — Save চাপুন");
												},
												className: "rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold dark:border-slate-700",
												children: "Show All"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: visSaving,
												onClick: async () => {
													setVisSaving(true);
													const nextVis = {
														...DEFAULT_VISIBILITY_CONFIG,
														...state.uiVisibility || {}
													};
													try {
														const r = await fetch("/api/app-config/visibility", {
															method: "POST",
															headers: { "Content-Type": "application/json" },
															body: JSON.stringify({
																adminEmail: state.sessionUser?.email,
																adminUid: state.sessionUser?.uid,
																visibility: nextVis
															})
														});
														const d = await r.json();
														if (!r.ok) throw new Error(d.error || "Server visibility save failed");
														if (onSyncGlobalConfig) await onSyncGlobalConfig({ uiVisibility: nextVis });
														onToast("Hide / Unhide কনফিগারেশন সার্ভার ও ডাটাবেসে সেভ হয়েছে!");
													} catch (err) {
														onToast(err instanceof Error ? err.message : "Visibility সেভ করতে সমস্যা হয়েছে");
													} finally {
														setVisSaving(false);
													}
												},
												className: "rounded-lg bg-cyan-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-cyan-500 disabled:opacity-50",
												children: visSaving ? "Saving…" : "Save & Sync"
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3",
										children: [
											{
												key: "showSocialLinks",
												label: "Social Links (YT/TT/TG)"
											},
											{
												key: "showSupportHub",
												label: "Support Hub & Portal"
											},
											{
												key: "showDeveloperOption",
												label: "Developer Option"
											},
											{
												key: "showMailbox",
												label: "Mailbox Button"
											},
											{
												key: "showMusicHistory",
												label: "Music History"
											},
											{
												key: "showVoiceCallControls",
												label: "Voice, Call & Speaker"
											},
											{
												key: "showScreenShare",
												label: "Screen Share"
											},
											{
												key: "showProjectsTab",
												label: "Projects Tab"
											},
											{
												key: "showMediaTab",
												label: "Media Studio Tab"
											},
											{
												key: "showCodeTab",
												label: "Code Tab"
											},
											{
												key: "showProUpgrade",
												label: "PRO / VIP Upgrades"
											},
											{
												key: "showOverlayOrb",
												label: "Floating AI Orb"
											}
										].map((item) => {
											const enabled = {
												...DEFAULT_VISIBILITY_CONFIG,
												...state.uiVisibility || {}
											}[item.key];
											return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => onUpdateState((prev) => ({
													...prev,
													uiVisibility: {
														...DEFAULT_VISIBILITY_CONFIG,
														...prev.uiVisibility || {},
														[item.key]: !enabled
													}
												})),
												className: `flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition ${enabled ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300"}`,
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "rounded-md bg-black/15 px-2 py-0.5 font-mono text-[10px] uppercase",
													children: enabled ? "Visible" : "Hidden"
												})]
											}, item.key);
										})
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-sky-500/30 bg-white p-4 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
											className: "font-display text-sm font-bold",
											children: "Dynamic Official Social Links (YouTube, TikTok, Telegram)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-[11px] text-slate-500 dark:text-slate-400",
											children: "এখান থেকে লিংক আপডেট করলে Settings, Support Hub এবং PRO মোডালে সাথে সাথে সিঙ্ক হবে।"
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: async () => {
												onUpdateState((prev) => ({
													...prev,
													socialLinks: socialDraft
												}));
												if (await onSyncGlobalConfig?.({ socialLinks: socialDraft }) !== false) onToast("সোশ্যাল মিডিয়া লিংক সেভ ও সিঙ্ক হয়েছে!");
											},
											className: "min-h-[34px] rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-500",
											children: "Save & Sync Links"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 gap-2.5 sm:grid-cols-3",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "mb-1 block text-[11px] font-semibold text-slate-500",
												children: "YouTube URL"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												value: socialDraft.youtube,
												onChange: (e) => setSocialDraft((p) => ({
													...p,
													youtube: e.target.value
												})),
												placeholder: "https://youtube.com/@...",
												className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
											})] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "mb-1 block text-[11px] font-semibold text-slate-500",
												children: "TikTok URL"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												value: socialDraft.tiktok,
												onChange: (e) => setSocialDraft((p) => ({
													...p,
													tiktok: e.target.value
												})),
												placeholder: "https://tiktok.com/@...",
												className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
											})] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "mb-1 block text-[11px] font-semibold text-slate-500",
												children: "Telegram URL"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												value: socialDraft.telegram,
												onChange: (e) => setSocialDraft((p) => ({
													...p,
													telegram: e.target.value
												})),
												placeholder: "https://t.me/...",
												className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
											})] })
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-violet-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
												className: "font-display text-sm font-bold",
												children: [
													"App OTA Update Manager (Current Build: ",
													"v2.4.0",
													" · Code ",
													240,
													")"
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
												className: "text-[11px] text-slate-500 dark:text-slate-400",
												children: [
													"নতুন ভার্সন কোড (",
													">",
													" ",
													240,
													") ও ডাউনলোড APK লিংক সেভ করলে ইউজারদের স্ক্রিনে আপডেট পপআপ দেখাবে।"
												]
											})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setOtaDraft((p) => ({
														...p,
														enabled: !p.enabled
													})),
													className: `min-h-[32px] rounded-xl px-3 text-xs font-bold ${otaDraft.enabled ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "border border-slate-300 text-slate-500 dark:border-slate-700"}`,
													children: otaDraft.enabled ? "OTA Active" : "OTA Off"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: async () => {
														onUpdateState((prev) => ({
															...prev,
															otaUpdate: otaDraft
														}));
														if (await onSyncGlobalConfig?.({ otaUpdate: otaDraft }) !== false) onToast("OTA Update কনফিগারেশন প্রকাশিত হয়েছে!");
													},
													className: "min-h-[34px] rounded-xl bg-violet-600 px-3.5 text-xs font-bold text-white hover:bg-violet-500",
													children: "Publish OTA"
												})]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 gap-2.5 sm:grid-cols-3",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "New Version Code"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													min: 1,
													value: otaDraft.versionCode,
													onChange: (e) => setOtaDraft((p) => ({
														...p,
														versionCode: Math.max(1, Number(e.target.value) || 240)
													})),
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "Version Name (e.g. v2.5.0)"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: otaDraft.versionName,
													onChange: (e) => setOtaDraft((p) => ({
														...p,
														versionName: e.target.value
													})),
													placeholder: "v2.5.0",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "APK Download URL"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: otaDraft.apkUrl,
													onChange: (e) => setOtaDraft((p) => ({
														...p,
														apkUrl: e.target.value
													})),
													placeholder: "https://github.com/.../BNX.apk",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												})] })
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												value: otaDraft.releaseNotes,
												onChange: (e) => setOtaDraft((p) => ({
													...p,
													releaseNotes: e.target.value
												})),
												placeholder: "Release notes (কী কী নতুন ফিচার যুক্ত হয়েছে)…",
												className: "min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked: otaDraft.forceUpdate,
													onChange: (e) => setOtaDraft((p) => ({
														...p,
														forceUpdate: e.target.checked
													})),
													className: "rounded accent-violet-500"
												}), "Force Mandatory Update"]
											})]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-4 w-4 text-indigo-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "font-display text-sm font-bold",
												children: "Secure PIN, Encrypt PIN & Security Code Manager"
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-1.5",
											children: [securityStatus.hasPin && onLockApp && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: onLockApp,
												className: "inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-amber-500",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "h-3 w-3" }), " Lock App Now"]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${securityStatus.hasPin ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`,
												children: securityStatus.hasPin ? securityStatus.pinEncrypted ? "PIN Active · AES-256 Encrypted" : "PIN Active · Scrypt Hashed" : "PIN Not Set"
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs font-bold",
													children: "Set / Update Server Security PIN"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "password",
													value: newPinInput,
													onChange: (e) => setNewPinInput(e.target.value),
													placeholder: "নতুন ৪-১৬ অক্ষরের পিন লিখুন (a-z, 0-9)…",
													className: "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
													className: "flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														type: "checkbox",
														checked: encryptPinToggle,
														onChange: (e) => setEncryptPinToggle(e.target.checked),
														className: "rounded accent-indigo-500"
													}), "Encrypt PIN with AES-256-GCM Vault"]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
													className: "flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														type: "checkbox",
														checked: lockOnStartToggle,
														onChange: (e) => {
															const nextVal = e.target.checked;
															setLockOnStartToggle(nextVal);
															if (securityStatus.hasPin) fetch("/api/security/pin-reset", {
																method: "POST",
																headers: { "Content-Type": "application/json" },
																body: JSON.stringify({
																	adminEmail: state.sessionUser?.email,
																	adminUid: state.sessionUser?.uid,
																	action: "toggle-lock",
																	lockOnStart: nextVal
																})
															}).then(() => onRefreshSecurityStatus()).then(() => onToast(nextVal ? "Startup PIN Lock চালু হয়েছে" : "Startup PIN Lock বন্ধ হয়েছে")).catch(() => {});
														},
														className: "rounded accent-indigo-500"
													}), "Require PIN on App Startup (Lock-on-Start)"]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex gap-1.5",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														disabled: secBusy || !newPinInput.trim(),
														onClick: () => {
															const clean = newPinInput.trim();
															if (!/^[a-zA-Z0-9]{4,16}$/.test(clean)) {
																onToast("পিন অবশ্যই ৪ থেকে ১৬ অক্ষরের (শুধু অক্ষর/সংখ্যা) হতে হবে।");
																return;
															}
															setSecBusy(true);
															fetch("/api/security/pin-set", {
																method: "POST",
																headers: { "Content-Type": "application/json" },
																body: JSON.stringify({
																	adminEmail: state.sessionUser?.email,
																	adminUid: state.sessionUser?.uid,
																	pin: clean,
																	encryptPin: encryptPinToggle,
																	lockOnStart: lockOnStartToggle
																})
															}).then((r) => r.json().then((d) => ({
																ok: r.ok,
																d
															}))).then(async ({ ok, d }) => {
																if (!ok) throw new Error(d.error || "PIN save failed");
																setNewPinInput("");
																if (firebaseUserActive) syncSecurityVaultMetadataToFirestore({
																	hasPin: true,
																	pinEncrypted: Boolean(d.pinEncrypted),
																	securityCode: String(d.securityCode || securityStatus.securityCode)
																}).catch(() => {});
																await onRefreshSecurityStatus();
																onToast("Security PIN সার্ভারে এনক্রিপ্ট করে সেভ হয়েছে!");
															}).catch((e) => onToast(e instanceof Error ? e.message : "PIN সেভ ব্যর্থ")).finally(() => setSecBusy(false));
														},
														className: "min-h-[34px] flex-1 rounded-xl bg-indigo-600 text-xs font-bold text-white disabled:opacity-50",
														children: "Save & Encrypt PIN"
													}), securityStatus.hasPin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														disabled: secBusy,
														onClick: () => {
															setSecBusy(true);
															fetch("/api/security/pin-reset", {
																method: "POST",
																headers: { "Content-Type": "application/json" },
																body: JSON.stringify({
																	adminEmail: state.sessionUser?.email,
																	adminUid: state.sessionUser?.uid,
																	action: "clear"
																})
															}).then((r) => r.json().then((d) => ({
																ok: r.ok,
																d
															}))).then(async ({ ok, d }) => {
																if (!ok) throw new Error(d.error || "Disable failed");
																if (firebaseUserActive) syncSecurityVaultMetadataToFirestore({
																	hasPin: false,
																	pinEncrypted: Boolean(d.pinEncrypted),
																	securityCode: String(d.securityCode || securityStatus.securityCode)
																}).catch(() => {});
																try {
																	sessionStorage.removeItem("bnx_pin_unlocked");
																} catch {}
																await onRefreshSecurityStatus();
																onToast(d.message || "সিকিউরিটি পিন ডিজেবল হয়েছে!");
															}).catch((e) => onToast(e instanceof Error ? e.message : "PIN ডিজেবল ব্যর্থ")).finally(() => setSecBusy(false));
														},
														className: "min-h-[34px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400",
														children: "Disable PIN"
													})]
												})
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center justify-between",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "text-xs font-bold",
														children: "Active Security Code"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex gap-1",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																if (navigator.clipboard && securityStatus.securityCode) {
																	navigator.clipboard.writeText(securityStatus.securityCode);
																	onToast("Security Code কপি হয়েছে");
																}
															},
															className: "rounded-lg border border-slate-300 px-2 py-0.5 text-[10px] font-bold dark:border-slate-700",
															children: "Copy"
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															disabled: secBusy,
															onClick: () => {
																setSecBusy(true);
																fetch("/api/security/code-rotate", {
																	method: "POST",
																	headers: { "Content-Type": "application/json" },
																	body: JSON.stringify({
																		adminEmail: state.sessionUser?.email,
																		adminUid: state.sessionUser?.uid
																	})
																}).then((r) => r.json()).then(async (d) => {
																	if (d.error) throw new Error(d.error);
																	if (firebaseUserActive) syncSecurityVaultMetadataToFirestore({
																		hasPin: securityStatus.hasPin,
																		pinEncrypted: securityStatus.pinEncrypted,
																		securityCode: String(d.securityCode || "")
																	}).catch(() => {});
																	await onRefreshSecurityStatus();
																	onToast(`নতুন Security Code: ${d.securityCode}`);
																}).catch((e) => onToast(e instanceof Error ? e.message : "Rotate ব্যর্থ")).finally(() => setSecBusy(false));
															},
															className: "rounded-lg bg-cyan-600 px-2 py-0.5 text-[10px] font-bold text-white",
															children: "Rotate"
														})]
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-xs font-extrabold text-cyan-600 dark:text-cyan-300",
													children: securityStatus.securityCode || "BNX-SEC-XXXX"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex gap-1.5",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
															type: "password",
															value: verifyPinInput,
															onChange: (e) => {
																setVerifyPinInput(e.target.value);
																setPinCheckStatus(null);
															},
															placeholder: "Verify PIN…",
															className: "w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																fetch("/api/security/pin-verify", {
																	method: "POST",
																	headers: { "Content-Type": "application/json" },
																	body: JSON.stringify({ pin: verifyPinInput.trim() })
																}).then((r) => r.json()).then((d) => {
																	const ok = Boolean(d.valid);
																	const msg = d.message || (ok ? "Verified" : "Invalid PIN");
																	setPinCheckStatus({
																		ok,
																		msg
																	});
																	onToast(msg);
																}).catch(() => setPinCheckStatus({
																	ok: false,
																	msg: "Verify error"
																}));
															},
															className: "rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold dark:border-slate-700",
															children: "Check PIN"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
															value: verifyCodeInput,
															onChange: (e) => {
																setVerifyCodeInput(e.target.value);
																setPinCheckStatus(null);
															},
															placeholder: "Code…",
															className: "w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																fetch("/api/security/code-verify", {
																	method: "POST",
																	headers: { "Content-Type": "application/json" },
																	body: JSON.stringify({ code: verifyCodeInput.trim() })
																}).then((r) => r.json()).then((d) => {
																	const ok = Boolean(d.valid);
																	const msg = d.message || (ok ? "Code Valid" : "Invalid Code");
																	setPinCheckStatus({
																		ok,
																		msg
																	});
																	onToast(msg);
																}).catch(() => setPinCheckStatus({
																	ok: false,
																	msg: "Verify error"
																}));
															},
															className: "rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold dark:border-slate-700",
															children: "Check"
														})
													]
												}),
												pinCheckStatus && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `rounded-lg px-2.5 py-1 text-[11px] font-semibold ${pinCheckStatus.ok ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "bg-rose-500/15 text-rose-600 dark:text-rose-300"}`,
													children: pinCheckStatus.msg
												})
											]
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3 rounded-2xl border border-rose-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 text-rose-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
													className: "font-display text-sm font-bold",
													children: [
														"Banned Devices Registry (",
														state.bannedDevices.length,
														")"
													]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "inline-flex items-center gap-1 font-mono text-[10px] text-slate-500",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Laptop, { className: "h-3 w-3" }),
													" Your Device: ",
													deviceId
												]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap gap-2",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: banDeviceIdInput,
													onChange: (e) => setBanDeviceIdInput(e.target.value),
													placeholder: "Device ID (e.g. bnx_dev_...)",
													className: "min-w-[170px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: banDeviceReasonInput,
													onChange: (e) => setBanDeviceReasonInput(e.target.value),
													placeholder: "ব্যান করার কারণ…",
													className: "min-w-[170px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: !banDeviceIdInput.trim(),
													onClick: () => {
														onBanDevice(banDeviceIdInput.trim(), banDeviceReasonInput.trim() || "Banned by Master Admin").then(() => {
															setBanDeviceIdInput("");
															setBanDeviceReasonInput("");
														});
													},
													className: "min-h-[36px] rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white disabled:opacity-50",
													children: "Ban Device"
												})
											]
										}),
										state.bannedDevices.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "py-2 text-center text-xs text-slate-500",
											children: "বর্তমানে কোনো ডিভাইস ব্যান করা নেই।"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "space-y-1.5",
											children: state.bannedDevices.map((bd) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-xs",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "font-mono font-bold text-rose-600 dark:text-rose-400",
													children: bd.deviceId
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-[11px] text-slate-500 dark:text-slate-400",
													children: [
														bd.reason,
														" ",
														bd.targetUid ? `· UID: ${bd.targetUid}` : ""
													]
												})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => void onUnbanDevice(bd.deviceId),
													className: "min-h-[30px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400",
													children: "Unban Device"
												})]
											}, bd.deviceId))
										})
									]
								})
							]
						}),
						state.adminTab === "models" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-cyan-500/40 bg-white p-4 dark:bg-slate-900/90",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
											className: "font-display text-base font-bold text-slate-900 dark:text-white",
											children: "Dynamic API Vault & Multi-Model Providers"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-0.5 text-xs text-slate-500 dark:text-slate-400",
											children: "শুধু Add করা টোকেনগুলোর প্রোভাইডার ও লাইভ মডেল সক্রিয় থাকবে। Remove করলে সম্পূর্ণভাবে মডেল লিস্ট থেকে সরে যাবে।"
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-2",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: detectingModels,
													onClick: () => void handleDetectModels(),
													className: "inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-500/45 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 hover:bg-cyan-500/20 disabled:opacity-50 dark:text-cyan-300",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: `h-3.5 w-3.5 ${detectingModels ? "animate-spin" : ""}` }), detectingModels ? "Detecting…" : "Detect Live Models"]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
													className: "inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "h-3.5 w-3.5" }),
														"Import Keys JSON",
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
															type: "file",
															accept: "application/json,.json",
															onChange: (e) => void handleImportKeysJson(e),
															className: "hidden"
														})
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: () => setTokensModalOpen(true),
													className: "inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-3.5 w-3.5" }), "Full Vault Modal"]
												})
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2",
										children: [
											{
												id: "gemini",
												title: "Google Gemini API",
												subtitle: "Multimodal Reasoning, Search & Native Image",
												active: !serverTokensStatus?.disabledProviders?.includes("gemini") && (Boolean(activeProviders?.activeProviders?.includes("gemini")) || Boolean(serverTokensStatus?.hasGeminiApiKey)),
												masked: serverTokensStatus?.geminiMasked || (serverHasGeminiKey ? "Env Key" : ""),
												value: tokensVault.geminiApiKey || "",
												placeholder: "AIzaSy...",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													geminiApiKey: val
												}))
											},
											{
												id: "agentrouter",
												title: "Agent Router API (agentrouter)",
												subtitle: "Multi-Agent Compatible Autonomous Routing",
												active: !serverTokensStatus?.disabledProviders?.includes("agentrouter") && (Boolean(activeProviders?.activeProviders?.includes("agentrouter")) || Boolean(serverTokensStatus?.hasAgentRouterToken)),
												masked: serverTokensStatus?.agentRouterMasked || "",
												value: tokensVault.agentRouterToken || "",
												placeholder: "ar_... / Bearer token",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													agentRouterToken: val
												})),
												hasBaseUrl: true
											},
											{
												id: "groq",
												title: "Groq LPU API (Paid & Super Fast)",
												subtitle: "Llama 3.3 70B Versatile, GPT-OSS 120B, Llama 3.1 8B & 3.2 11B",
												active: !serverTokensStatus?.disabledProviders?.includes("groq") && (Boolean(activeProviders?.activeProviders?.includes("groq")) || Boolean(serverTokensStatus?.hasGroqApiKey)),
												masked: serverTokensStatus?.groqMasked || "",
												value: tokensVault.groqApiKey || "",
												placeholder: "gsk_...",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													groqApiKey: val
												}))
											},
											{
												id: "grok",
												title: "Grok API (xAI)",
												subtitle: "Grok-3 Reasoning, Vision & Aurora Image Generation",
												active: !serverTokensStatus?.disabledProviders?.includes("grok") && (Boolean(activeProviders?.activeProviders?.includes("grok")) || Boolean(serverTokensStatus?.hasGrokApiKey)),
												masked: serverTokensStatus?.grokMasked || "",
												value: tokensVault.grokApiKey || "",
												placeholder: "xai-...",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													grokApiKey: val
												}))
											},
											{
												id: "openrouter",
												title: "OpenRouter API (Proxy)",
												subtitle: "Unified Proxy Routing: GPT-4o, Claude, DeepSeek & Free Models",
												active: !serverTokensStatus?.disabledProviders?.includes("openrouter") && (Boolean(activeProviders?.activeProviders?.includes("openrouter")) || Boolean(serverTokensStatus?.hasOpenRouterApiKey)),
												masked: serverTokensStatus?.openRouterMasked || "",
												value: tokensVault.openRouterApiKey || "",
												placeholder: "sk-or-v1-...",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													openRouterApiKey: val
												}))
											},
											{
												id: "hf",
												title: "Hugging Face API (All Feedback)",
												subtitle: "Full Multimodal: Text, Image, Audio & Code Inference",
												active: !serverTokensStatus?.disabledProviders?.includes("hf") && (Boolean(activeProviders?.activeProviders?.includes("hf")) || Boolean(serverTokensStatus?.hasHfToken)),
												masked: serverTokensStatus?.hfMasked || "",
												value: tokensVault.hfToken || "",
												placeholder: "hf_...",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													hfToken: val
												}))
											},
											{
												id: "ollama",
												title: "Ollama LLM (Local / Reverse-Proxy)",
												subtitle: "Llama 3.2, Qwen 2.5 Coder & DeepSeek Coder v2 via Ollama API",
												active: !serverTokensStatus?.disabledProviders?.includes("ollama") && (Boolean(activeProviders?.activeProviders?.includes("ollama")) || Boolean(serverTokensStatus?.hasOllama)),
												masked: serverTokensStatus?.ollamaModel || "",
												value: tokensVault.ollamaBaseUrl || "",
												placeholder: "https://ollama-host.example বা http://127.0.0.1:11434",
												onChange: (val) => setTokensVault((p) => ({
													...p,
													ollamaBaseUrl: val
												}))
											}
										].map((prov) => {
											const provModels = activeModels.filter((m) => m.provider === prov.id);
											return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `space-y-2.5 rounded-2xl border p-3.5 transition ${prov.active ? "border-emerald-500/40 bg-emerald-500/5" : "border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-950/60"}`,
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex items-start justify-between gap-2",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-xs font-extrabold text-slate-900 dark:text-white",
															children: prov.title
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-[11px] text-slate-500 dark:text-slate-400",
															children: prov.subtitle
														})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: `shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${prov.active ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}`,
															children: prov.active ? `ACTIVE${prov.masked ? ` · ${prov.masked}` : ""}` : "INACTIVE"
														})]
													}),
													"hasBaseUrl" in prov && prov.hasBaseUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														type: "text",
														value: tokensVault.agentRouterBaseUrl || "",
														onChange: (e) => setTokensVault((p) => ({
															...p,
															agentRouterBaseUrl: e.target.value
														})),
														placeholder: "https://agentrouter.org/v1",
														className: "w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px] outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
													}),
													prov.id === "ollama" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
														value: tokensVault.ollamaModel || "llama3.2",
														onChange: (e) => setTokensVault((p) => ({
															...p,
															ollamaModel: e.target.value
														})),
														className: "w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-[11px] outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900",
														children: Array.from(/* @__PURE__ */ new Set([
															...detectedOllamaModels,
															"llama3.2",
															"qwen2.5-coder",
															"deepseek-coder-v2",
															"mistral",
															"gemma2"
														])).map((mName) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
															value: mName,
															children: [mName, detectedOllamaModels.includes(mName) ? " (Local Installed)" : ""]
														}, mName))
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex flex-wrap gap-1.5",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																type: prov.id === "ollama" ? "text" : "password",
																value: prov.value,
																onChange: (e) => prov.onChange(e.target.value),
																placeholder: prov.active ? prov.id === "ollama" ? "Configured — http://localhost:11434 বা নতুন URL দিন (টোকেন লাগে না)" : "Configured — নতুন টোকেন দিলে আপডেট হবে" : prov.placeholder,
																className: "min-w-[160px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																type: "button",
																disabled: savingTokens || prov.id !== "ollama" && !prov.value.trim(),
																onClick: () => void handleSaveProviderToken(prov.id, prov.value, "hasBaseUrl" in prov && prov.hasBaseUrl ? tokensVault.agentRouterBaseUrl : void 0),
																className: "inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-3 text-xs font-bold text-white disabled:opacity-45",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), "Add / Save"]
															}),
															prov.id === "ollama" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																type: "button",
																disabled: detectingOllama || savingTokens,
																onClick: () => void handleAutoDetectOllama(),
																className: "inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-500/45 bg-emerald-500/12 px-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300",
																title: "Probe localhost:11434 & 127.0.0.1:11434 automatically with no API key",
																children: [detectingOllama ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: "h-3.5 w-3.5" }), "Auto-Detect Local Ollama"]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																type: "button",
																disabled: savingTokens || !prov.active,
																onClick: () => void handleRemoveProviderToken(prov.id),
																className: "inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-40 dark:text-rose-300",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), "Remove"]
															})
														]
													}),
													prov.active && provModels.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "flex flex-wrap gap-1 pt-0.5",
														children: provModels.slice(0, 6).map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																onUpdateState((prev) => ({
																	...prev,
																	selectedModel: m.id
																}));
																onSyncGlobalConfig?.({ selectedModel: m.id });
																onToast(`Active Model: ${m.id}`);
															},
															className: `rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${state.selectedModel === m.id ? "border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300" : "border-slate-200 bg-white text-slate-600 hover:border-cyan-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`,
															children: m.id
														}, m.id))
													})
												]
											}, prov.id);
										})
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "font-display text-base font-bold",
												children: "Admin Task-Based API Model Router"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `rounded-lg px-2 py-0.5 text-[10px] font-bold ${serverHasGeminiKey ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-600 dark:text-amber-300"}`,
												children: serverHasGeminiKey === null ? "Checking API…" : serverHasGeminiKey ? "API Key Active (Secrets)" : "Set GEMINI_API_KEY in Vault / Secrets"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400",
											children: "সক্রিয় প্রোভাইডারগুলোর মধ্য থেকে প্রতিটি কাজের জন্য সেরা মডেল নির্ধারণ করুন (অটো-ফেলওভার সক্রিয়):"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "mt-3 space-y-2.5",
											children: TASK_MODEL_GUIDE.map((item) => {
												const combinedOptions = Array.from(/* @__PURE__ */ new Set([...MODEL_CATALOG.map((m) => m.id), ...activeModels.map((m) => m.id)]));
												return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-950/60",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "min-w-0 flex-1",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-xs font-bold text-slate-900 dark:text-white",
															children: item.title
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: "text-[11px] text-slate-500 dark:text-slate-400",
															children: [
																item.desc,
																" · Recommended:",
																" ",
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "font-mono text-cyan-600 dark:text-cyan-400",
																	children: item.recommended
																})
															]
														})]
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
														value: state.taskModels[item.key],
														onChange: (e) => handleTaskModelChange(item.key, e.target.value),
														className: "rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white",
														children: combinedOptions.map((id) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: id,
															children: id
														}, id))
													})]
												}, item.key);
											})
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 text-sm font-bold",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-4 w-4 text-indigo-500" }), "Smart Model Name Auto-Corrector & Tester"]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-1 text-xs text-slate-500 dark:text-slate-400",
											children: "মডেলের নামে বানান ভুল বা পুরনো মডেল লিখলে এটি স্বয়ংক্রিয়ভাবে সঠিক ও কার্যকর মডেল সাজেস্ট ও কপি করার সুবিধা দেবে।"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-3 flex flex-wrap gap-2",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: modelCheckInput,
													onChange: (e) => setModelCheckInput(e.target.value),
													placeholder: "যেমন: gemini-1.5-pro বা gemini-4-hydrgen",
													className: "min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: () => {
														if (navigator.clipboard) navigator.clipboard.writeText(modelCheckResult.corrected);
														onToast(`কপি হয়েছে: ${modelCheckResult.corrected}`);
													},
													className: "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold dark:border-slate-700",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3.5 w-3.5" }), "Copy Fixed"]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => {
														setModelCheckInput(modelCheckResult.corrected);
														onUpdateState((prev) => ({
															...prev,
															selectedModel: modelCheckResult.corrected
														}));
														onSyncGlobalConfig?.({ selectedModel: modelCheckResult.corrected });
														onToast(`সক্রিয় মডেল সেট হয়েছে: ${modelCheckResult.corrected}`);
													},
													className: "min-h-[38px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white",
													children: "Apply as Default"
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: modelCheckResult.corrected }),
												" — ",
												modelCheckResult.reason
											]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
										className: "mb-2.5 font-display text-sm font-bold",
										children: [
											"Primary Global API Model (",
											state.selectedModel,
											")"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "grid grid-cols-1 gap-2 sm:grid-cols-2",
										children: MODEL_CATALOG.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												onUpdateState((prev) => ({
													...prev,
													selectedModel: m.id
												}));
												onSyncGlobalConfig?.({ selectedModel: m.id });
												onToast(`Default API Model: ${m.id}`);
											},
											className: `rounded-xl border p-3 text-left transition ${state.selectedModel === m.id ? "border-cyan-500 bg-cyan-500/10" : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50"}`,
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center justify-between text-xs font-bold",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: m.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "font-mono text-[10px] text-cyan-500",
														children: m.era
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "mt-0.5 text-[11px] text-slate-500 dark:text-slate-400",
													children: m.bestFor
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "mt-0.5 font-mono text-[10px] text-slate-400",
													children: m.id
												})
											]
										}, m.id))
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
											className: "mb-3 font-display text-sm font-bold",
											children: [
												"Studio Profiles (",
												allProfiles.length,
												")"
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "space-y-2",
											children: allProfiles.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-sm font-bold",
													children: p.name
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "font-mono text-[11px] text-slate-500 dark:text-slate-400",
													children: [
														p.modelId,
														" · Thinking ",
														p.thinkingLevel
													]
												})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center gap-2",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => handleToggleProfile(p),
														className: "min-h-[32px] rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700",
														children: p.enabled ? "Disable" : "Enable"
													}), !p.builtin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => onUpdateState((prev) => ({
															...prev,
															customProfiles: prev.customProfiles.filter((cp) => cp.id !== p.id)
														})),
														className: "min-h-[32px] rounded-lg border border-rose-500/30 px-2.5 text-xs font-semibold text-rose-500",
														children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
													})]
												})]
											}, p.id))
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-4 border-t border-slate-200 pt-3 dark:border-slate-800",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
													className: "mb-2 font-display text-xs font-bold",
													children: "Add Custom Studio Profile"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "grid grid-cols-1 gap-2 sm:grid-cols-3",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
															value: newProfName,
															onChange: (e) => setNewProfName(e.target.value),
															placeholder: "Profile name",
															className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
															value: newProfModel,
															onChange: (e) => setNewProfModel(e.target.value),
															className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800",
															children: MODEL_CATALOG.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																value: m.id,
																children: m.id
															}, m.id))
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
															value: newProfThinking,
															onChange: (e) => setNewProfThinking(e.target.value),
															className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800",
															children: [
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																	value: "HIGH",
																	children: "Thinking HIGH"
																}),
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																	value: "XHIGH",
																	children: "Thinking XHIGH"
																}),
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																	value: "MEDIUM",
																	children: "Thinking MEDIUM"
																})
															]
														})
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: newProfSys,
													onChange: (e) => setNewProfSys(e.target.value),
													placeholder: "System instruction…",
													className: "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: handleAddProfile,
													className: "mt-2 min-h-[38px] w-full rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500",
													children: "Add Studio Profile"
												})
											]
										})
									]
								})
							]
						}),
						state.adminTab === "users" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-3 flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
										className: "font-display text-base font-bold",
										children: [
											"Users, Credits & Feature Controls (",
											filteredUsers.length,
											"/",
											state.users.length,
											")"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [firebaseUserActive && onSyncUsersFromFirebase && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => void onSyncUsersFromFirebase(),
											className: "inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 dark:text-indigo-300",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: "h-3.5 w-3.5" }), " Sync Firebase"]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setNewUserModal(true),
											className: "inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-bold text-cyan-600 dark:text-cyan-300",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), " Add User"]
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-3 flex flex-wrap items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "relative min-w-[200px] flex-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: userSearch,
											onChange: (e) => setUserSearch(e.target.value),
											placeholder: "Search by UID, Gmail, or Name…",
											className: "w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "flex gap-1.5",
										children: [
											"ALL",
											"PRO",
											"FREE",
											"BANNED"
										].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => onUpdateState((prev) => ({
												...prev,
												userFilter: f
											})),
											className: `min-h-[34px] rounded-xl px-3 text-xs font-bold ${state.userFilter === f ? "bg-cyan-600 text-white" : "border border-slate-200 dark:border-slate-700"}`,
											children: f
										}, f))
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "space-y-3",
									children: filteredUsers.map((u) => {
										const feats = {
											...DEFAULT_FEATURE_ACCESS,
											...u.features || {}
										};
										const balVal = editingBalance[u.uid] ?? String(u.balance ?? 500);
										const limVal = editingLimit[u.uid] ?? String(u.dailyLimit ?? 100);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/50",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-start justify-between gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-sm font-bold",
													children: [
														u.displayName,
														" ",
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "font-mono text-xs text-cyan-500",
															children: [
																"· ",
																u.role,
																" ",
																u.banned ? "· BANNED" : ""
															]
														})
													]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400",
													children: [
														u.email,
														" · UID: ",
														u.uid,
														u.deviceId ? ` · Device: ${u.deviceId}` : "",
														u.boundDeviceId ? ` · Bound: ${u.boundDeviceId}${u.deviceLockEnabled ? " (LOCKED)" : ""}` : "",
														u.recoveryEmail ? ` · Recovery Gmail: ${u.recoveryEmail}` : "",
														u.recoveryPhone ? ` · Recovery Phone: ${u.recoveryPhone}` : "",
														u.proExpiresAt ? ` · PRO Expiry: ${u.proExpiresAt}` : ""
													]
												})] }), u.role !== "ADMIN" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex flex-wrap gap-1.5",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																const nextRole = u.role === "PRO" ? "USER" : "PRO";
																const nextPro = nextRole === "PRO";
																const nextLim = nextRole === "USER" ? state.freeDailyLimit : 500;
																onUpdateState((prev) => ({
																	...prev,
																	users: prev.users.map((x) => x.uid === u.uid ? {
																		...x,
																		role: nextRole,
																		isPro: nextPro,
																		dailyLimit: nextLim
																	} : x)
																}));
																onAdminUpdateUser?.(u.uid, {
																	role: nextRole,
																	isPro: nextPro,
																	dailyLimit: nextLim
																});
															},
															className: "min-h-[32px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700",
															children: u.role === "PRO" ? "Make Free" : "Make PRO"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																const nextBanned = !u.banned;
																onUpdateState((prev) => ({
																	...prev,
																	users: prev.users.map((x) => x.uid === u.uid ? {
																		...x,
																		banned: nextBanned,
																		isBanned: nextBanned
																	} : x)
																}));
																onAdminUpdateUser?.(u.uid, {
																	banned: nextBanned,
																	isBanned: nextBanned
																});
															},
															className: "min-h-[32px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500",
															children: u.banned ? "Unban" : "Ban"
														}),
														(u.deviceLockEnabled || u.boundDeviceId) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																onUpdateState((prev) => ({
																	...prev,
																	users: prev.users.map((x) => x.uid === u.uid ? {
																		...x,
																		boundDeviceId: "",
																		deviceLockEnabled: false
																	} : x)
																}));
																onAdminUpdateUser?.(u.uid, {
																	boundDeviceId: "",
																	deviceLockEnabled: false
																});
																onToast(`${u.displayName}-এর ডিভাইস লক রিসেট হয়েছে`);
															},
															className: "min-h-[32px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-600 dark:text-amber-300",
															children: "Unbind Device"
														}),
														(u.recoveryEmail || u.recoveryPhone) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																onUpdateState((prev) => ({
																	...prev,
																	users: prev.users.map((x) => x.uid === u.uid ? {
																		...x,
																		recoveryEmail: "",
																		recoveryPhone: "",
																		recoveryEmailVerified: false,
																		recoveryPhoneVerified: false
																	} : x)
																}));
																onAdminUpdateUser?.(u.uid, {
																	recoveryEmail: "",
																	recoveryPhone: "",
																	recoveryEmailVerified: false,
																	recoveryPhoneVerified: false
																});
																onToast(`${u.displayName}-এর রিকভারি তথ্য মুছে ফেলা হয়েছে`);
															},
															className: "min-h-[32px] rounded-lg border border-slate-400/40 px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300",
															children: "Clear Recovery"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => {
																sendFirebasePasswordReset(u.email).then((msg) => onToast(msg)).catch((err) => onToast(err instanceof Error ? err.message : "রিসেট ইমেইল পাঠানো যায়নি।"));
															},
															className: "min-h-[32px] rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 text-[11px] font-bold text-cyan-600 dark:text-cyan-300",
															children: "Reset Password Link"
														}),
														u.deviceId && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => void onBanDevice(u.deviceId, `Banned via user ${u.email}`, u.uid),
															className: "min-h-[32px] rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500",
															children: "Ban Device"
														})
													]
												})]
											}), u.role !== "ADMIN" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "mt-3 space-y-2.5 border-t border-slate-200 pt-2.5 dark:border-slate-800",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex flex-wrap items-center gap-2 text-xs",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
																className: "flex items-center gap-1.5",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "text-[11px] font-semibold text-slate-500",
																	children: "Balance:"
																}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																	type: "number",
																	min: 0,
																	value: balVal,
																	onChange: (e) => setEditingBalance((p) => ({
																		...p,
																		[u.uid]: e.target.value
																	})),
																	className: "w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
																})]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
																className: "flex items-center gap-1.5",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "text-[11px] font-semibold text-slate-500",
																	children: "Daily Quota:"
																}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																	type: "number",
																	min: 1,
																	value: limVal,
																	onChange: (e) => setEditingLimit((p) => ({
																		...p,
																		[u.uid]: e.target.value
																	})),
																	className: "w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
																})]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => {
																	const nextBal = Math.max(0, Number(balVal) || 0);
																	const nextLim = Math.max(1, Number(limVal) || 100);
																	onUpdateState((prev) => ({
																		...prev,
																		users: prev.users.map((x) => x.uid === u.uid ? {
																			...x,
																			balance: nextBal,
																			dailyLimit: nextLim
																		} : x)
																	}));
																	onAdminUpdateUser?.(u.uid, {
																		balance: nextBal,
																		dailyLimit: nextLim
																	});
																	onToast(`${u.displayName} ব্যালেন্স ও লিমিট আপডেট হয়েছে`);
																},
																className: "min-h-[28px] rounded-lg bg-cyan-600 px-2.5 text-[11px] font-bold text-white",
																children: "Save Credits"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
																className: "flex items-center gap-1.5",
																children: [
																	/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Calendar, { className: "h-3.5 w-3.5 text-amber-500" }),
																	/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																		className: "text-[11px] font-semibold text-slate-500",
																		children: "PRO Expiry:"
																	}),
																	/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																		type: "date",
																		value: editingExpiry[u.uid] ?? u.proExpiresAt ?? "",
																		onChange: (e) => setEditingExpiry((p) => ({
																			...p,
																			[u.uid]: e.target.value
																		})),
																		className: "rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
																	})
																]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => {
																	const nextExp = (editingExpiry[u.uid] ?? u.proExpiresAt ?? "").trim();
																	const grantsPro = Boolean(nextExp && nextExp >= todayStr());
																	const nextRole = grantsPro ? "PRO" : u.role === "PRO" ? "PRO" : "USER";
																	const nextLim = grantsPro ? Math.max(u.dailyLimit || 100, 500) : u.dailyLimit;
																	onUpdateState((prev) => ({
																		...prev,
																		users: prev.users.map((x) => x.uid === u.uid ? {
																			...x,
																			proExpiresAt: nextExp,
																			proExpiryDate: nextExp,
																			isPro: grantsPro ? true : nextRole === "PRO",
																			role: x.role === "ADMIN" ? "ADMIN" : nextRole,
																			dailyLimit: nextLim
																		} : x)
																	}));
																	onAdminUpdateUser?.(u.uid, {
																		proExpiresAt: nextExp,
																		proExpiryDate: nextExp,
																		...grantsPro ? {
																			role: "PRO",
																			isPro: true,
																			dailyLimit: nextLim
																		} : {}
																	});
																	onToast(nextExp ? `${u.displayName} PRO মেয়াদ ও স্ট্যাটাস আপডেট: ${nextExp}` : `${u.displayName} PRO মেয়াদ রিসেট হয়েছে`);
																},
																className: "min-h-[28px] rounded-lg bg-amber-600 px-2.5 text-[11px] font-bold text-white",
																children: "Save Expiry"
															})
														]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex flex-wrap items-center justify-between gap-2",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "flex flex-wrap items-center gap-1.5",
															children: [
																{
																	key: "photo",
																	label: "Photo"
																},
																{
																	key: "video",
																	label: "Video"
																},
																{
																	key: "coding",
																	label: "Coding"
																},
																{
																	key: "apkBuild",
																	label: "APK Build"
																},
																{
																	key: "developer",
																	label: "Developer"
																},
																{
																	key: "linuxAi",
																	label: "Linux AI"
																},
																{
																	key: "aiCommand",
																	label: "AI Command"
																},
																{
																	key: "aiApp",
																	label: "AI App"
																},
																{
																	key: "displayOver",
																	label: "Display Over"
																}
															].map((fk) => {
																const enabled = feats[fk.key];
																return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																	type: "button",
																	onClick: () => {
																		const nextFeatures = {
																			...feats,
																			[fk.key]: !enabled
																		};
																		onUpdateState((prev) => ({
																			...prev,
																			users: prev.users.map((x) => x.uid === u.uid ? {
																				...x,
																				features: nextFeatures
																			} : x)
																		}));
																		onAdminUpdateUser?.(u.uid, { features: nextFeatures });
																		onToast(`${u.displayName} ${fk.label}: ${!enabled ? "ON" : "OFF"}`);
																	},
																	className: `min-h-[28px] rounded-lg px-2.5 text-[11px] font-bold transition ${enabled ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-600 line-through dark:text-rose-400"}`,
																	children: [
																		fk.label,
																		": ",
																		enabled ? "ON" : "OFF"
																	]
																}, fk.key);
															})
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
															type: "button",
															onClick: () => setTxOpenUid(txOpenUid === u.uid ? null : u.uid),
															className: "inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300",
															children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Receipt, { className: "h-3 w-3" }), "Add Transaction"]
														})]
													}),
													txOpenUid === u.uid && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "space-y-2 rounded-xl border border-indigo-500/30 bg-white p-3 dark:bg-slate-900",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																className: "text-xs font-bold text-indigo-600 dark:text-indigo-300",
																children: [
																	"New Server-Verified Transaction (",
																	u.displayName,
																	")"
																]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																className: "grid grid-cols-1 gap-2 sm:grid-cols-4",
																children: [
																	/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
																		value: txType,
																		onChange: (e) => setTxType(e.target.value),
																		className: "rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800",
																		children: [
																			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																				value: "credit",
																				children: "Credit (+)"
																			}),
																			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																				value: "debit",
																				children: "Debit (-)"
																			}),
																			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																				value: "pro_grant",
																				children: "PRO Grant (+)"
																			}),
																			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																				value: "refund",
																				children: "Refund (+)"
																			})
																		]
																	}),
																	/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																		type: "number",
																		min: 0,
																		value: txAmount,
																		onChange: (e) => setTxAmount(e.target.value),
																		placeholder: "Amount",
																		className: "rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
																	}),
																	/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																		value: txNote,
																		onChange: (e) => setTxNote(e.target.value),
																		placeholder: "Transaction note…",
																		className: "rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
																	}),
																	/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																		type: "date",
																		value: txExpiry,
																		onChange: (e) => setTxExpiry(e.target.value),
																		title: "Optional PRO Expiry Date",
																		className: "rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
																	})
																]
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																className: "flex justify-end gap-2",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																	type: "button",
																	onClick: () => setTxOpenUid(null),
																	className: "rounded-lg border border-slate-300 px-3 py-1 text-xs dark:border-slate-700",
																	children: "Close"
																}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																	type: "button",
																	disabled: txBusy,
																	onClick: () => {
																		setTxBusy(true);
																		onAddUserTransaction({
																			uid: u.uid,
																			type: txType,
																			amount: Math.max(0, Number(txAmount) || 0),
																			note: txNote.trim() || `${txType.toUpperCase()} by Admin`,
																			proExpiresAt: txExpiry.trim() || void 0
																		}).then(() => {
																			setTxNote("");
																			setTxExpiry("");
																		}).finally(() => setTxBusy(false));
																	},
																	className: "rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white disabled:opacity-50",
																	children: txBusy ? "Saving…" : "Record Transaction"
																})]
															}),
															state.transactions.filter((t) => t.uid === u.uid).length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
																className: "max-h-32 space-y-1 overflow-y-auto border-t border-slate-200 pt-2 dark:border-slate-800",
																children: state.transactions.filter((t) => t.uid === u.uid).slice(0, 8).map((tx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																	className: "flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300",
																	children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
																		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
																			className: "uppercase",
																			children: tx.type
																		}),
																		" · ",
																		tx.note
																	] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																		className: "font-mono font-bold tabular-nums",
																		children: [
																			tx.type === "debit" ? "-" : "+",
																			tx.amount,
																			" (Bal: ",
																			tx.balanceAfter,
																			")"
																		]
																	})]
																}, tx.id))
															})
														]
													})
												]
											})]
										}, u.uid);
									})
								})
							]
						}),
						state.adminTab === "pro" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-emerald-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "font-display text-base font-bold",
												children: "Payment Gateway Settings (bKash / Nagad / Rocket / Binance Pay)"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "mt-0.5 text-xs text-slate-500 dark:text-slate-400",
												children: "এখানে যে পেমেন্ট নম্বরগুলো সেট করবেন, তা PRO Upgrade মোডালে সব ইউজারের সামনে স্বয়ংক্রিয়ভাবে দেখাবে।"
											})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: async () => {
													onUpdateState((prev) => ({
														...prev,
														paymentGateway: gatewayDraft
													}));
													if (await onSyncGlobalConfig?.({ paymentGateway: gatewayDraft }) !== false) onToast("পেমেন্ট গেটওয়ে নম্বর Firebase-এ সেভ হয়েছে!");
												},
												className: "min-h-[36px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500",
												children: "Save Gateway Numbers"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "bKash Personal"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: gatewayDraft.bkash,
													onChange: (e) => setGatewayDraft((p) => ({
														...p,
														bkash: e.target.value
													})),
													placeholder: "017XXXXXXXX",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "Nagad Personal"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: gatewayDraft.nagad,
													onChange: (e) => setGatewayDraft((p) => ({
														...p,
														nagad: e.target.value
													})),
													placeholder: "018XXXXXXXX",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "Rocket Personal"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: gatewayDraft.rocket,
													onChange: (e) => setGatewayDraft((p) => ({
														...p,
														rocket: e.target.value
													})),
													placeholder: "019XXXXXXXX",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "mb-1 block text-[11px] font-semibold text-slate-500",
													children: "Binance Pay ID / Email"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: gatewayDraft.binancePay,
													onChange: (e) => setGatewayDraft((p) => ({
														...p,
														binancePay: e.target.value
													})),
													placeholder: "Binance Pay ID",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												})] })
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: gatewayDraft.instructions,
											onChange: (e) => setGatewayDraft((p) => ({
												...p,
												instructions: e.target.value
											})),
											placeholder: "পেমেন্ট নির্দেশনা (ইউজারের জন্য)…",
											className: "mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-emerald-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mb-3 flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
												className: "font-display text-base font-bold",
												children: [
													"Automated SMS Reader Transactions (",
													smsTransactions.length,
													")"
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "text-xs text-slate-500 dark:text-slate-400",
												children: "companion SMS App অথবা নিচের ফর্ম থেকে আসা bKash/Nagad SMS রেকর্ড (২৪ ঘণ্টা মেয়াদ, হুবহু টাকার সাথে ম্যাচ করে অটো-ভেরিফাই হয়)।"
											})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "flex flex-wrap items-center gap-2",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: smsBusy || !firebaseUserActive,
													onClick: () => void handlePurgeExpiredSms(),
													className: "inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), "Purge >24h Expired"]
												})
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
											onSubmit: handleAddSmsRecord,
											className: "mb-3 grid grid-cols-1 gap-2 sm:grid-cols-5",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: smsTrxInput,
													onChange: (e) => setSmsTrxInput(e.target.value),
													placeholder: "TrxID (e.g. BKH82M9K2P)",
													className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													min: 1,
													value: smsAmountInput,
													onChange: (e) => setSmsAmountInput(e.target.value),
													placeholder: "BDT (e.g. 399)",
													className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
													value: smsGatewayInput,
													onChange: (e) => setSmsGatewayInput(e.target.value),
													className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "bKash",
														children: "bKash"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "Nagad",
														children: "Nagad"
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "submit",
													disabled: smsBusy || !firebaseUserActive,
													className: "inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), "Add SMS Tx"]
												})
											]
										}),
										smsTransactions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500 dark:border-slate-800",
											children: "এখনো কোনো bKash/Nagad SMS লেনদেন পাওয়া যায়নি।"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "max-h-64 space-y-2 overflow-y-auto",
											children: smsTransactions.map((sms) => {
												const expired = !sms.used && Date.now() - sms.receivedAtMs > 864e5;
												return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "min-w-0 flex-1 space-y-0.5",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: "flex flex-wrap items-center gap-2 text-xs font-bold",
															children: [
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "font-mono text-slate-900 dark:text-white",
																	children: sms.trxId
																}),
																/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																	className: "font-mono text-cyan-600 dark:text-cyan-400",
																	children: [
																		"৳",
																		sms.amount,
																		" · ",
																		sms.method
																	]
																}),
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: `rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${sms.used || sms.verified ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : expired ? "bg-rose-500/15 text-rose-600 dark:text-rose-300" : "bg-amber-500/15 text-amber-600 dark:text-amber-300"}`,
																	children: sms.used || sms.verified ? "Verified" : expired ? "Expired >24h" : "Ready (<24h)"
																})
															]
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "truncate font-mono text-[10px] text-slate-500",
															children: sms.verifiedByUid ? `Claimed by ${sms.verifiedByUid} · ${sms.packageId || ""}` : new Date(sms.receivedAtMs || Date.now()).toLocaleString()
														})]
													}), !sms.used && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => void deleteSmsTransactionInFirestore(sms.id).then(() => {
															setSmsTransactions((p) => p.filter((x) => x.id !== sms.id));
															onToast("SMS রেকর্ড ডিলিট হয়েছে।");
														}).catch(() => onToast("ডিলিট করা যায়নি।")),
														className: "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 text-rose-500 hover:bg-rose-500/10",
														title: "Delete SMS Record",
														children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
													})]
												}, sms.id);
											})
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "mb-3 flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
											className: "font-display text-base font-bold",
											children: [
												"User Payment Requests & TrxID Queue (",
												paymentRequests.length,
												")"
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-xs text-slate-500 dark:text-slate-400",
											children: "ইউজারের পাঠানো TrxID এক ক্লিকে Approve করলে স্বয়ংক্রিয়ভাবে PRO ও TrxID আনলক হবে।"
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: loadingPayReqs || !firebaseUserActive,
											onClick: () => void refreshAdminVaultAndRepos(),
											className: "inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold hover:border-cyan-500 disabled:opacity-50 dark:border-slate-700",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: `h-3.5 w-3.5 ${loadingPayReqs ? "animate-spin" : ""}` }), "Refresh Queue"]
										})]
									}), paymentRequests.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500 dark:border-slate-800",
										children: "এখনো কোনো ইউজার পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "max-h-80 space-y-2 overflow-y-auto",
										children: paymentRequests.map((req) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0 flex-1 space-y-0.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex flex-wrap items-center gap-2 text-xs font-bold",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "font-mono text-slate-900 dark:text-white",
															children: req.trxId
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: `rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${req.status === "approved" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : req.status === "rejected" ? "bg-rose-500/15 text-rose-600 dark:text-rose-300" : "bg-amber-500/15 text-amber-600 dark:text-amber-300"}`,
															children: req.status
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "text-[11px] font-semibold text-cyan-600 dark:text-cyan-400",
															children: [
																req.planLabel,
																" · ",
																req.amountLabel
															]
														})
													]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "truncate font-mono text-[11px] text-slate-500 dark:text-slate-400",
													children: [
														req.userEmail,
														" · ",
														req.method,
														": ",
														req.senderAccount,
														" · ",
														req.createdAt
													]
												})]
											}), req.status === "pending" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: payActionId === req.id,
													onClick: () => void handleReviewPaymentRequest(req, "approved"),
													className: "inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }), "Approve"]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: payActionId === req.id,
													onClick: () => void handleReviewPaymentRequest(req, "rejected"),
													className: "inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300",
													children: "Reject"
												})]
											})]
										}, req.id))
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-amber-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
											className: "font-display text-base font-bold",
											children: "PRO Package Price Editor (BDT & USD)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-0.5 text-xs text-slate-500 dark:text-slate-400",
											children: "প্যাকেজ কার্ডের দাম এখান থেকে বাড়ালে বা কমালে সব ইউজারের মেম্বারশিপ কার্ডে সাথে সাথে আপডেট হবে।"
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: async () => {
												onUpdateState((prev) => ({
													...prev,
													packagePrices: priceDraft
												}));
												if (await onSyncGlobalConfig?.({ packagePrices: priceDraft }) !== false) onToast("প্যাকেজের মূল্য আপডেট ও সিঙ্ক হয়েছে!");
											},
											className: "min-h-[36px] rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 px-4 text-xs font-bold text-white shadow",
											children: "Save & Publish Prices"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3",
										children: [
											{
												label: "7 Days Starter",
												bdtKey: "starter7dBdt",
												usdKey: "starter7dUsd",
												stepBdt: 10,
												stepUsd: .5
											},
											{
												label: "30 Days Pro",
												bdtKey: "pro30dBdt",
												usdKey: "pro30dUsd",
												stepBdt: 50,
												stepUsd: .5
											},
											{
												label: "Lifetime Elite",
												bdtKey: "lifetimeBdt",
												usdKey: "lifetimeUsd",
												stepBdt: 100,
												stepUsd: 1
											}
										].map((pkg) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-xs font-extrabold text-slate-900 dark:text-white",
												children: pkg.label
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "space-y-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center justify-between text-[11px] font-semibold text-slate-500",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "BDT (৳)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex items-center gap-1",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => setPriceDraft((p) => ({
																	...p,
																	[pkg.bdtKey]: Math.max(0, Number(p[pkg.bdtKey]) - pkg.stepBdt)
																})),
																className: "h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900",
																children: "-"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																type: "number",
																min: 0,
																value: priceDraft[pkg.bdtKey],
																onChange: (e) => setPriceDraft((p) => ({
																	...p,
																	[pkg.bdtKey]: Math.max(0, Number(e.target.value) || 0)
																})),
																className: "w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-center font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => setPriceDraft((p) => ({
																	...p,
																	[pkg.bdtKey]: Number(p[pkg.bdtKey]) + pkg.stepBdt
																})),
																className: "h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900",
																children: "+"
															})
														]
													})]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center justify-between text-[11px] font-semibold text-slate-500",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "USD ($)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex items-center gap-1",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => setPriceDraft((p) => ({
																	...p,
																	[pkg.usdKey]: Math.max(0, Number((Number(p[pkg.usdKey]) - pkg.stepUsd).toFixed(2)))
																})),
																className: "h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900",
																children: "-"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																type: "number",
																min: 0,
																step: .5,
																value: priceDraft[pkg.usdKey],
																onChange: (e) => setPriceDraft((p) => ({
																	...p,
																	[pkg.usdKey]: Math.max(0, Number(e.target.value) || 0)
																})),
																className: "w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-center font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																type: "button",
																onClick: () => setPriceDraft((p) => ({
																	...p,
																	[pkg.usdKey]: Number((Number(p[pkg.usdKey]) + pkg.stepUsd).toFixed(2))
																})),
																className: "h-6 w-6 rounded border border-slate-300 bg-white font-bold dark:border-slate-700 dark:bg-slate-900",
																children: "+"
															})
														]
													})]
												})]
											})]
										}, pkg.bdtKey))
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4 dark:bg-emerald-950/25",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
											className: "font-display text-sm font-bold text-slate-900 dark:text-white",
											children: "Automated Payment Verification Active"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "mt-1 text-xs text-slate-600 dark:text-slate-300",
											children: [
												"Legacy local passcodes have been retired from the checkout UI. All upgrades are strictly verified via exact-price & <24h ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
													className: "font-mono text-emerald-600 dark:text-emerald-400",
													children: "sms_transactions"
												}),
												" matching above, with automatic expiry purge."
											]
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-700 uppercase dark:text-emerald-300",
											children: "SMS Auto-Verify Only"
										})]
									})
								})
							]
						}),
						state.adminTab === "mail" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 gap-4 lg:grid-cols-12",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-4 lg:col-span-7",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-2xl border border-cyan-500/35 bg-white p-4 dark:bg-slate-900/85",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mb-3 flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mail, { className: "h-4 w-4 text-cyan-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
													className: "font-display text-sm font-bold",
													children: "Send Message / Alert to Users (মেইলবক্স)"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex gap-1.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setMailMode("broadcast"),
													className: `min-h-[32px] rounded-xl px-3 text-xs font-bold ${mailMode === "broadcast" ? "bg-cyan-600 text-white" : "border border-slate-300 dark:border-slate-700"}`,
													children: "All Users"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setMailMode("direct"),
													className: `min-h-[32px] rounded-xl px-3 text-xs font-bold ${mailMode === "direct" ? "bg-indigo-600 text-white" : "border border-slate-300 dark:border-slate-700"}`,
													children: "Single User (UID / Gmail)"
												})]
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
											onSubmit: handleSendMailSubmit,
											className: "space-y-2.5",
											children: [
												mailMode === "direct" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: mailTarget,
													onChange: (e) => setMailTarget(e.target.value),
													placeholder: "ইউজারের UID অথবা Gmail লিখুন…",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: mailSubject,
													onChange: (e) => setMailSubject(e.target.value),
													placeholder: "Subject / শিরোনাম…",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
													rows: 3,
													value: mailBody,
													onChange: (e) => setMailBody(e.target.value),
													placeholder: "ইউজারদের ইনবক্সে পাঠানোর জন্য বার্তা লিখুন (সবার স্ক্রিনে লাল ডট সূচক দেখাবে)…",
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "submit",
													disabled: sendingMail || !mailSubject.trim() || !mailBody.trim(),
													className: "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-50",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-3.5 w-3.5" }), sendingMail ? "Sending…" : mailMode === "broadcast" ? "Broadcast to All Users" : "Send Direct Message"]
												})
											]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
											className: "mb-3 font-display text-sm font-bold",
											children: [
												"User Reports & Requests (",
												userReports.length,
												")"
											]
										}), userReports.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "py-4 text-center text-xs text-slate-500",
											children: "এখনো কোনো ইউজার রিপোর্ট আসেনি।"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "space-y-2.5",
											children: userReports.map((rep) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminMailThreadCard, {
												rep,
												speakingTurnId,
												onSpeakText,
												onStopSpeak,
												onReplyMail,
												onResolveMail,
												onPrefillDirect: (r) => {
													setMailMode("direct");
													setMailTarget(r.authorUid || r.authorEmail);
													setMailSubject(`Re: ${r.subject}`);
												}
											}, rep.id))
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/85",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mb-3 flex items-center justify-between",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "font-display text-sm font-bold",
												children: "Security & VIP Alerts"
											}), state.alerts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => onUpdateState((prev) => ({
													...prev,
													alerts: []
												})),
												className: "min-h-[32px] rounded-xl border border-rose-500/35 px-3 text-xs font-semibold text-rose-500",
												children: "Clear All"
											})]
										}), state.alerts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "py-4 text-center text-xs text-slate-500",
											children: "No alerts or VIP requests."
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "space-y-2",
											children: state.alerts.map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-xs font-bold ${a.resolved ? "text-emerald-500" : "text-amber-500"}`,
													children: a.action
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-[11px] text-slate-500 dark:text-slate-400",
													children: [
														a.details,
														" · ",
														a.time
													]
												})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex gap-1.5",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => onUpdateState((prev) => ({
															...prev,
															alerts: prev.alerts.map((x) => x.id === a.id ? {
																...x,
																resolved: !x.resolved
															} : x)
														})),
														className: "min-h-[30px] rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700",
														children: a.resolved ? "Reopen" : "Resolve"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => onUpdateState((prev) => ({
															...prev,
															alerts: prev.alerts.filter((x) => x.id !== a.id)
														})),
														className: "min-h-[30px] rounded-lg border border-rose-500/35 px-2.5 text-xs font-semibold text-rose-500",
														children: "Delete"
													})]
												})]
											}, a.id))
										})]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-4 lg:col-span-5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-indigo-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mb-3 flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Receipt, { className: "h-4 w-4 text-indigo-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
													className: "font-display text-sm font-bold",
													children: "Transactions & Credits Desk"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "font-mono text-[10px] font-bold text-indigo-500",
												children: [state.transactions.length, " LOGS"]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2.5",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
													value: deskTxUid,
													onChange: (e) => setDeskTxUid(e.target.value),
													className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "",
														children: "ইউজারের নাম / Gmail নির্বাচন করুন…"
													}), state.users.filter((u) => u.role !== "ADMIN").map((u) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
														value: u.uid,
														children: [
															u.displayName,
															" (",
															u.email,
															") · Bal: ",
															u.balance ?? 0
														]
													}, u.uid))]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "grid grid-cols-2 gap-2",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
														value: deskTxType,
														onChange: (e) => setDeskTxType(e.target.value),
														className: "rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																value: "credit",
																children: "Credit (+)"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																value: "debit",
																children: "Debit (-)"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																value: "pro_grant",
																children: "PRO Grant"
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
																value: "refund",
																children: "Refund (+)"
															})
														]
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														type: "number",
														min: 0,
														value: deskTxAmount,
														onChange: (e) => setDeskTxAmount(e.target.value),
														placeholder: "Amount",
														className: "rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "grid grid-cols-1 gap-2 sm:grid-cols-2",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														value: deskTxNote,
														onChange: (e) => setDeskTxNote(e.target.value),
														placeholder: "Note / Payment Ref…",
														className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
														type: "date",
														value: deskTxExpiry,
														onChange: (e) => setDeskTxExpiry(e.target.value),
														title: "Optional PRO Expiry",
														className: "rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: deskTxBusy || !deskTxUid,
													onClick: () => {
														if (!deskTxUid) return;
														setDeskTxBusy(true);
														onAddUserTransaction({
															uid: deskTxUid,
															type: deskTxType,
															amount: Math.max(0, Number(deskTxAmount) || 0),
															note: deskTxNote.trim() || `${deskTxType.toUpperCase()} via Mailbox Desk`,
															proExpiresAt: deskTxExpiry.trim() || void 0
														}).then(() => {
															setDeskTxNote("");
															setDeskTxExpiry("");
														}).finally(() => setDeskTxBusy(false));
													},
													className: "flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Receipt, { className: "h-3.5 w-3.5" }), deskTxBusy ? "Recording…" : "Record Transaction"]
												})
											]
										}),
										state.transactions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "mt-3 max-h-44 space-y-1.5 overflow-y-auto border-t border-slate-200 pt-2.5 dark:border-slate-800",
											children: state.transactions.slice(0, 12).map((tx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-slate-950/60",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "min-w-0",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "truncate font-bold text-slate-800 dark:text-slate-100",
														children: [
															tx.type.toUpperCase(),
															" · ",
															tx.note
														]
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "truncate font-mono text-[10px] text-slate-500",
														children: ["UID: ", tx.uid]
													})]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "shrink-0 font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-300",
													children: [
														tx.type === "debit" ? "-" : "+",
														tx.amount,
														" (",
														tx.balanceAfter,
														")"
													]
												})]
											}, tx.id))
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-amber-500/35 bg-white p-4 dark:bg-slate-900/85",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "mb-2.5 flex items-center justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, { className: "h-4 w-4 text-amber-500" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "font-display text-sm font-bold",
												children: "Quick VIP TrxID Approval"
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setVipModalOpen(true),
											className: "text-[11px] font-bold text-amber-600 hover:underline dark:text-amber-300",
											children: [
												"Full Manager (",
												vipTransactions.length,
												")"
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
										onSubmit: handleSaveVipTransaction,
										className: "space-y-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "email",
												value: vipEmailInput,
												onChange: (e) => setVipEmailInput(e.target.value),
												placeholder: "User Gmail (user@gmail.com)",
												className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "grid grid-cols-2 gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: vipTrxInput,
													onChange: (e) => setVipTrxInput(e.target.value),
													placeholder: "Payment TrxID",
													className: "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
													value: vipPlanInput,
													onChange: (e) => setVipPlanInput(e.target.value),
													className: "rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "starter_7d",
															children: "7 Days"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "pro_30d",
															children: "30 Days"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "lifetime_elite",
															children: "Lifetime"
														})
													]
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "submit",
												disabled: savingVipTx || !firebaseUserActive,
												className: "flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 text-xs font-bold text-white disabled:opacity-50",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }), savingVipTx ? "Saving…" : "Approve VIP TrxID"]
											})
										]
									})]
								})]
							})]
						})
					]
				})
			}),
			tokensModalOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				onClick: () => setTokensModalOpen(false),
				className: "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					onClick: (e) => e.stopPropagation(),
					className: "flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-indigo-500/40 bg-white shadow-2xl dark:border-indigo-500/40 dark:bg-slate-900",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "h-4 w-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display text-base font-bold",
								children: "Server Secrets & Linux AI Vault (Admin Only)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-slate-500 dark:text-slate-400",
								children: "সার্ভারে AES-256-GCM এনক্রিপ্টেড থাকে — ব্রাউজার বা সাধারণ কোডে কখনো প্রকাশ পায় না"
							})] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setTokensModalOpen(false),
							className: "flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: handleSaveTokensVault,
						className: "flex-1 space-y-3 overflow-y-auto p-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/5 p-3.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-xs font-extrabold text-emerald-700 dark:text-emerald-300",
											children: "Linux AI Dedicated API (Isolated from Main Chat)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `rounded px-2 py-0.5 font-mono text-[10px] font-bold ${serverTokensStatus?.hasLinuxAiApiKey ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "bg-amber-500/15 text-amber-600 dark:text-amber-300"}`,
											children: serverTokensStatus?.hasLinuxAiApiKey ? `Server Active (${serverTokensStatus.linuxAiKeyMasked})` : "Not Set"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "password",
										value: tokensVault.linuxAiApiKey || "",
										onChange: (e) => setTokensVault((prev) => ({
											...prev,
											linuxAiApiKey: e.target.value
										})),
										placeholder: serverTokensStatus?.hasLinuxAiApiKey ? `Configured (${serverTokensStatus.linuxAiKeyMasked}) — নতুন কী দিলে রিপ্লেস হবে` : "sk-... / OpenRouter / Groq / Dedicated Linux AI Key",
										className: "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 gap-2 sm:grid-cols-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: tokensVault.linuxAiBaseUrl || "",
											onChange: (e) => setTokensVault((prev) => ({
												...prev,
												linuxAiBaseUrl: e.target.value
											})),
											placeholder: "Agent Router Base URL (https://agentrouter.org/v1)",
											className: "rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: tokensVault.linuxAiModel || "",
											onChange: (e) => setTokensVault((prev) => ({
												...prev,
												linuxAiModel: e.target.value
											})),
											placeholder: "Model (e.g. gpt-4o-mini, llama-3.3-70b)",
											className: "rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
										})]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mb-1 flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs font-bold text-slate-700 dark:text-slate-200",
									children: "GitHub Personal Access Token (PAT)"
								}), serverTokensStatus?.hasGithubToken && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono text-[10px] font-bold text-emerald-500",
									children: [
										"Active (",
										serverTokensStatus.githubMasked,
										")"
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "password",
								value: tokensVault.githubPat,
								onChange: (e) => setTokensVault((prev) => ({
									...prev,
									githubPat: e.target.value
								})),
								placeholder: serverTokensStatus?.hasGithubToken ? `Configured (${serverTokensStatus.githubMasked})` : "ghp_xxxxxxxxxxxxxxxxxxxx",
								className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "Render API Key"
									}), serverTokensStatus?.hasRenderApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.renderMasked
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.renderApiKey,
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										renderApiKey: e.target.value
									})),
									placeholder: serverTokensStatus?.hasRenderApiKey ? `Active (${serverTokensStatus.renderMasked})` : "rnd_xxxxxxxxxxxx",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "Netlify API Token"
									}), serverTokensStatus?.hasNetlifyToken && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.netlifyMasked
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.netlifyToken,
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										netlifyToken: e.target.value
									})),
									placeholder: serverTokensStatus?.hasNetlifyToken ? `Active (${serverTokensStatus.netlifyMasked})` : "nfp_xxxxxxxxxxxx",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "Gemini API Key"
									}), serverTokensStatus?.hasGeminiApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.geminiMasked
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.geminiApiKey || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										geminiApiKey: e.target.value
									})),
									placeholder: serverTokensStatus?.hasGeminiApiKey ? `Active (${serverTokensStatus.geminiMasked})` : "AIza...",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "Hugging Face API (All Feedback)"
									}), serverTokensStatus?.hasHfToken && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.hfMasked || "Active"
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.hfToken || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										hfToken: e.target.value
									})),
									placeholder: serverTokensStatus?.hasHfToken ? "Active on Server" : "hf_...",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "Agent Router Token"
									}), serverTokensStatus?.hasAgentRouterToken && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.agentRouterMasked
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.agentRouterToken || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										agentRouterToken: e.target.value
									})),
									placeholder: serverTokensStatus?.hasAgentRouterToken ? `Active (${serverTokensStatus.agentRouterMasked})` : "ar_... / Agent Router API key",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "Grok API Key (xAI)"
									}), serverTokensStatus?.hasGrokApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.grokMasked
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.grokApiKey || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										grokApiKey: e.target.value
									})),
									placeholder: serverTokensStatus?.hasGrokApiKey ? `Active (${serverTokensStatus.grokMasked})` : "xai-...",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "text-xs font-bold text-slate-700 dark:text-slate-200",
										children: "OpenRouter API Key (Proxy)"
									}), serverTokensStatus?.hasOpenRouterApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-[10px] font-bold text-emerald-500",
										children: serverTokensStatus.openRouterMasked
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: tokensVault.openRouterApiKey || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										openRouterApiKey: e.target.value
									})),
									placeholder: serverTokensStatus?.hasOpenRouterApiKey ? `Active (${serverTokensStatus.openRouterMasked})` : "sk-or-v1-...",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200",
									children: "Agent Router Base URL (Optional)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: tokensVault.agentRouterBaseUrl || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										agentRouterBaseUrl: e.target.value
									})),
									placeholder: "https://agentrouter.org/v1",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200",
									children: "Ollama Reverse-Proxy Base URL"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: tokensVault.ollamaBaseUrl || "",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										ollamaBaseUrl: e.target.value
									})),
									placeholder: "https://ollama-node.example বা http://127.0.0.1:11434",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200",
									children: "Ollama Default Model"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: tokensVault.ollamaModel || "llama3.2",
									onChange: (e) => setTokensVault((prev) => ({
										...prev,
										ollamaModel: e.target.value
									})),
									placeholder: "llama3.2 / qwen2.5-coder / deepseek-coder-v2",
									className: "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
								})] })]
							}),
							(serverTokensStatus?.updatedAt || tokensVault.updatedAt) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[11px] text-slate-500 dark:text-slate-400",
								children: ["Last encrypted sync: ", serverTokensStatus?.updatedAt || tokensVault.updatedAt]
							}),
							vaultSaveFeedback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: `rounded-xl border px-3 py-2 text-xs font-semibold ${vaultSaveFeedback.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"}`,
								children: vaultSaveFeedback.msg
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-end gap-2 pt-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setTokensModalOpen(false),
									className: "min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold dark:border-slate-700",
									children: "Close"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: savingTokens || loadingTokens || !firebaseUserActive,
									className: "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-600 px-4 text-xs font-bold text-white disabled:opacity-50",
									children: [savingTokens ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-3.5 w-3.5" }), savingTokens ? "Encrypting & Saving…" : "Save to Server Vault"]
								})]
							})
						]
					})]
				})
			}),
			vipModalOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				onClick: () => setVipModalOpen(false),
				className: "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					onClick: (e) => e.stopPropagation(),
					className: "flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-500/40 bg-white shadow-2xl dark:bg-slate-900",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, { className: "h-4 w-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display text-base font-bold",
								children: "VIP Users & Approved TrxID Manager"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-slate-500 dark:text-slate-400",
								children: "Gmail + Unique Payment TrxID সেভ করলে ইউজার সাথে সাথে TrxID দিয়ে PRO আনলক করতে পারবেন"
							})] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setVipModalOpen(false),
							className: "flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex-1 space-y-4 overflow-y-auto p-5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							onSubmit: handleSaveVipTransaction,
							className: "space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-2.5 sm:grid-cols-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200",
									children: "User's Gmail Address"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "email",
									value: vipEmailInput,
									onChange: (e) => setVipEmailInput(e.target.value),
									placeholder: "user@gmail.com",
									className: "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200",
									children: "Unique Payment Transaction ID (TrxID)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: vipTrxInput,
									onChange: (e) => setVipTrxInput(e.target.value),
									placeholder: "e.g. BNX9A8B7C6",
									className: "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800"
								})] })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: vipPlanInput,
									onChange: (e) => setVipPlanInput(e.target.value),
									className: "rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "starter_7d",
											children: "7 Days Starter (7 Days)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "pro_30d",
											children: "30 Days Pro (30 Days)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "lifetime_elite",
											children: "Lifetime Elite (Zero Expiry)"
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: savingVipTx || !firebaseUserActive,
									className: "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 px-4 text-xs font-bold text-white shadow disabled:opacity-50",
									children: [savingVipTx ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }), savingVipTx ? "Saving…" : "Save to Firebase"]
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-2 flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "text-xs font-bold text-slate-700 dark:text-slate-200",
								children: [
									"Saved VIP TrxID Records (",
									vipTransactions.length,
									")"
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: loadingVipTx,
								onClick: () => void refreshAdminVaultAndRepos(),
								className: "inline-flex items-center gap-1 text-[11px] font-bold text-cyan-500",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: `h-3 w-3 ${loadingVipTx ? "animate-spin" : ""}` }), "Refresh"]
							})]
						}), vipTransactions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800",
							children: "এখনো কোনো VIP TrxID সেভ করা হয়নি।"
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2",
							children: vipTransactions.map((tx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-mono font-extrabold text-slate-900 dark:text-white",
												children: tx.trxId
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `rounded-md px-2 py-0.5 text-[10px] font-bold ${tx.redeemed ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-600 dark:text-amber-300"}`,
												children: tx.redeemed ? "Redeemed" : "Ready to Redeem"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "rounded-md bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-600 dark:text-cyan-300",
												children: tx.planId === "lifetime_elite" ? "Lifetime" : tx.planId === "pro_30d" ? "30 Days" : "7 Days"
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400",
										children: [
											tx.userEmail,
											" · ",
											tx.createdAt
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => void handleDeleteVipTransaction(tx.id),
									className: "inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" }), " Delete"]
								})]
							}, tx.id))
						})] })]
					})]
				})
			}),
			newUserModal && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				onClick: () => setNewUserModal(false),
				className: "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					onClick: (e) => e.stopPropagation(),
					className: "w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-base font-bold",
							children: "Add Studio User"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: nuName,
							onChange: (e) => setNuName(e.target.value),
							placeholder: "Display Name",
							className: "mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: nuEmail,
							onChange: (e) => setNuEmail(e.target.value),
							placeholder: "Email Address",
							className: "mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: nuRole,
							onChange: (e) => setNuRole(e.target.value),
							className: "mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "USER",
								children: "FREE USER"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "PRO",
								children: "PRO VIP"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setNewUserModal(false),
								className: "min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold dark:border-slate-700",
								children: "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: handleAddUser,
								className: "min-h-[40px] rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white",
								children: "Add User"
							})]
						})
					]
				})
			})
		]
	});
};
export { AdminConsoleSheet };
