"use client";

import React, { useState, useEffect } from "react";
import { auth, googleProvider } from "@/lib/firebase";
import { signInWithPopup } from "firebase/auth";
import {
  X,
  Smartphone,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  User,
  Store,
  Briefcase,
  ChevronLeft,
  Loader2,
  LogIn,
  UserPlus,
  AlertTriangle,
  RefreshCw,
  KeyRound,
} from "lucide-react";

export type UserRole = "customer" | "vendor";
export type AuthTab = "login" | "register";

interface FirebaseAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (user: any, role: UserRole, isRegistration?: boolean) => void;
  defaultRole?: UserRole;
  defaultTab?: AuthTab;
}

const API_BASE = "http://localhost:4000/api/v1";

export function FirebaseAuthModal({
  isOpen,
  onClose,
  onSuccess,
  defaultRole = "customer",
  defaultTab = "login",
}: FirebaseAuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>(defaultTab);
  const [selectedRole, setSelectedRole] = useState<UserRole>(defaultRole);
  const [step, setStep] = useState<"AUTH_FORM" | "OTP" | "GOOGLE_ROLE_CHOICE">("AUTH_FORM");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [timer, setTimer] = useState(45);
  const [error, setError] = useState<string | null>(null);
  const [loggedInUser, setLoggedInUser] = useState<any>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<any>(null);
  const [googleRoleChoiceReason, setGoogleRoleChoiceReason] = useState<"NEW_USER" | "DUAL_ROLE">("NEW_USER");

  useEffect(() => {
    if (!isOpen) {
      setStep("AUTH_FORM");
      setOtp("");
      setError(null);
      setChallengeId(null);
      setDevOtpHint(null);
      setPendingGoogleUser(null);
    } else {
      setSelectedRole(defaultRole);
      setActiveTab(defaultTab);
    }
  }, [isOpen, defaultRole, defaultTab]);

  // Resend countdown timer
  useEffect(() => {
    if (step === "OTP" && timer > 0) {
      const interval = setInterval(() => setTimer((t) => t - 1), 1000);
      return () => clearInterval(interval);
    }
  }, [step, timer]);

  // 1. Send Dynamic OTP to Mobile via Backend NestJS API
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let cleaned = phoneNumber.replace(/\D/g, "");
      if (cleaned.length === 10) {
        cleaned = "+91" + cleaned;
      } else if (!cleaned.startsWith("+")) {
        cleaned = "+" + cleaned;
      }

      // Check registered role status if logging in or registering
      try {
        const checkRes = await fetch(`${API_BASE}/auth/check-user`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phoneNumber: cleaned }),
        });
        if (checkRes.ok) {
          const checkJson = await checkRes.json();
          const checkData = checkJson.data;
          if (activeTab === "register" && checkData?.exists) {
            const hasCust = !!checkData.hasCustomerRole;
            const hasPart = !!checkData.hasPartnerRole;
            if (selectedRole === "vendor" && hasPart) {
              throw new Error("Already this account was registered with Business Partner role. Please switch to Sign In.");
            } else if (selectedRole === "customer" && hasCust) {
              throw new Error("Already this account was registered with Customer role. Please switch to Sign In.");
            }
          } else if (activeTab === "login") {
            if (!checkData?.exists) {
              throw new Error("No registered account found for this mobile number. First you register the account before logging in.");
            }
            const hasCust = !!checkData.hasCustomerRole;
            const hasPart = !!checkData.hasPartnerRole;
            if (selectedRole === "vendor" && !hasPart) {
              throw new Error("This mobile number is registered as a Customer, not a Business Partner. First you register the Business Partner account.");
            } else if (selectedRole === "customer" && !hasCust) {
              throw new Error("This mobile number is not registered as a Customer. First you register the Customer account.");
            }
          }
        }
      } catch (err: any) {
        if (err.message && !err.message.includes("fetch")) {
          throw err;
        }
      }

      // Request dynamic 6-digit OTP from backend
      const backendRole = selectedRole === "vendor" ? "PARTNER" : "CUSTOMER";
      const backendPurpose = activeTab === "register" ? "REGISTRATION" : "LOGIN";

      const res = await fetch(`${API_BASE}/auth/otp/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneNumber: cleaned,
          purpose: backendPurpose,
          role: backendRole,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to dispatch verification OTP.");
      }

      const chl = json.data?.challengeId;
      if (!chl) throw new Error("Invalid challenge reference returned from auth server.");

      setChallengeId(chl);
      setDevOtpHint(json.data?.devOtp || null);
      setTimer(json.data?.resendCooldownSeconds || 45);
      setStep("OTP");
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to send SMS OTP. Please ensure phone number is correct.");
    } finally {
      setLoading(false);
    }
  };

  // Resend OTP handler
  const handleResendOtp = async () => {
    if (timer > 0 || isResending) return;
    setIsResending(true);
    setError(null);

    try {
      if (challengeId) {
        const res = await fetch(`${API_BASE}/auth/otp/resend`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeId }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          setTimer(json.data?.resendCooldownSeconds || 45);
          if (json.data?.devOtp) setDevOtpHint(json.data.devOtp);
          return;
        }
      }
      // Fallback: request new OTP
      await handleSendOtp();
    } catch (err: any) {
      setError(err.message || "Unable to resend OTP code.");
    } finally {
      setIsResending(false);
    }
  };

  // 2. Verify Dynamic OTP via Backend NestJS API
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) {
      setError("Session expired. Please request a new OTP.");
      return;
    }
    if (otp.length !== 6) {
      setError("Please enter the complete 6-digit OTP code.");
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const verifyRes = await fetch(`${API_BASE}/auth/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          otp,
          deviceInfo: "Website Web Client (Desktop/Mobile)",
        }),
      });

      const verifyData = await verifyRes.json();

      if (!verifyRes.ok || !verifyData.success) {
        throw new Error(verifyData.message || "Invalid OTP code. Please enter the valid 6-digit code.");
      }

      const { accessToken, user } = verifyData.data;

      // Save auth tokens & user profile to localStorage
      if (typeof window !== "undefined") {
        if (accessToken) localStorage.setItem("hello_access_token", accessToken);
        if (user) localStorage.setItem("hello_user", JSON.stringify(user));
        localStorage.setItem("hello_active_role", selectedRole === "vendor" ? "MERCHANT" : "CUSTOMER");
        window.dispatchEvent(new Event("hello_auth_changed"));
      }

      if (activeTab === "register") {
        // Registration success: redirect to login tab inside modal
        setLoggedInUser({ __isRegistration: true, ...user });
        if (onSuccess) onSuccess(user, selectedRole, true);
        setTimeout(() => {
          setLoggedInUser(null);
          setStep("AUTH_FORM");
          setActiveTab("login");
          setOtp("");
          setChallengeId(null);
          setDevOtpHint(null);
          setError(null);
        }, 1800);
      } else {
        // Login success: close modal and fire toast
        setLoggedInUser(user);
        if (onSuccess) onSuccess(user, selectedRole, false);
        setTimeout(() => {
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Invalid OTP code. Please check and try again.");
    } finally {
      setLoading(false);
    }
  };

  // 3. Dynamic Google Sign-In with Role Prompt Rules
  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const email = user.email || "";

      // Check registered role status dynamically from backend
      let checkData: any = null;
      try {
        const res = await fetch(`${API_BASE}/auth/check-user`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        if (res.ok) {
          const json = await res.json();
          checkData = json.data;
        }
      } catch (err) {
        console.warn("Backend user status check error:", err);
      }

      if (!checkData || !checkData.exists) {
        // User is registering / new user via Google -> Prompt to choose role
        setPendingGoogleUser(user);
        setGoogleRoleChoiceReason("NEW_USER");
        setStep("GOOGLE_ROLE_CHOICE");
      } else {
        // User exists:
        const hasCustomer = !!checkData.hasCustomerRole;
        const hasPartner = !!checkData.hasPartnerRole;

        if (hasCustomer && hasPartner) {
          // User has TWO roles -> Prompt to choose which role for this session
          setPendingGoogleUser(user);
          setGoogleRoleChoiceReason("DUAL_ROLE");
          setStep("GOOGLE_ROLE_CHOICE");
        } else if (hasPartner) {
          // User has only Business Partner role -> Do NOT ask, log in directly as vendor
          completeLoginWithRole(user, "vendor", false);
        } else {
          // User has only Customer role (or default) -> Do NOT ask, log in directly as customer
          completeLoginWithRole(user, "customer", false);
        }
      }
    } catch (err: any) {
      console.error(err);
      const code = err?.code || "";
      const friendlyError =
        code === "auth/popup-closed-by-user"
          ? "Sign-in cancelled. Please try again and complete the Google login."
          : code === "auth/popup-blocked"
            ? "Pop-up was blocked by your browser. Please allow pop-ups for this site and try again."
            : code === "auth/cancelled-popup-request"
              ? "Another sign-in is in progress. Please wait and try again."
              : code === "auth/network-request-failed"
                ? "Network error. Please check your connection and try again."
                : code === "auth/too-many-requests"
                  ? "Too many attempts. Please wait a moment and try again."
                  : code === "auth/user-disabled"
                    ? "This account has been disabled. Please contact support."
                    : code === "auth/account-exists-with-different-credential"
                      ? "An account already exists with this email using a different sign-in method."
                      : err.message || "Google Sign-in failed. Please try again.";
      setError(friendlyError);
    } finally {
      setLoading(false);
    }
  };

  const completeLoginWithRole = async (user: any, role: UserRole, isReg = false) => {
    setSelectedRole(role);
    setLoading(true);
    setError(null);
    try {
      // Sync Google user with backend NestJS database & issue genuine JWT tokens
      const backendRole = role === "vendor" ? "PARTNER" : "CUSTOMER";
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          fullName: user.displayName || user.fullName,
          avatarUrl: user.photoURL || user.avatarUrl,
          googleUid: user.uid,
          role: backendRole,
          deviceInfo: typeof navigator !== "undefined" ? navigator.userAgent : "Web Client"
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to authenticate with backend server.");
      }

      const authData = json.data;
      if (typeof window !== "undefined") {
        localStorage.setItem("hello_access_token", authData.accessToken);
        localStorage.setItem("hello_refresh_token", authData.refreshToken);
        localStorage.setItem("hello_user", JSON.stringify(authData.user));
        localStorage.setItem("hello_active_role", role === "vendor" ? "MERCHANT" : "CUSTOMER");
        window.dispatchEvent(new Event("hello_auth_changed"));
      }

      setLoggedInUser({ ...user, ...authData.user, __isRegistration: isReg });
      if (onSuccess) onSuccess(authData.user, role, isReg);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      console.error("Google backend auth error:", err);
      setError(err.message || "Authentication failed with server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectGoogleRoleAndProceed = (role: UserRole) => {
    if (!pendingGoogleUser) return;
    const isRegistration = googleRoleChoiceReason === "NEW_USER";
    completeLoginWithRole(pendingGoogleUser, role, isRegistration);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Bottom Sheet — slides up from bottom, 70% height */}
      <div
        className="relative w-full bg-white overflow-hidden animate-in slide-in-from-bottom duration-300"
        style={{ height: "70vh", borderRadius: "24px 24px 0 0" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle pill */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Scrollable inner */}
        <div className="overflow-y-auto h-[calc(70vh-32px)] px-6 pb-6">
          <div className="relative">
            {loggedInUser ? (
              loggedInUser.__isRegistration ? (
                <div className="py-8 text-center space-y-3 animate-in fade-in duration-150">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-sm border border-emerald-100">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h3 className="text-base font-black text-slate-900">Registration Successful! 🎉</h3>
                  <p className="text-xs text-slate-600 font-medium leading-relaxed px-4">
                    Your <span className="font-bold text-[#0076D7]">{selectedRole === "vendor" ? "Business Partner" : "Customer"}</span> account has been registered.
                  </p>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-[#0076D7] rounded-full text-xs font-bold border border-blue-100">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Redirecting to Sign In...
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center space-y-3">
                  <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-black text-slate-900">Signed In Successfully!</h3>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-bold capitalize">
                    Role: {selectedRole === "vendor" ? "🏢 Business / Vendor" : "👤 Customer / User"}
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Welcome {loggedInUser.displayName || loggedInUser.phoneNumber || loggedInUser.email || "User"}
                  </p>
                </div>
              )
            ) : step === "GOOGLE_ROLE_CHOICE" ? (
              /* Google Role Choice Prompt (For New Registration or Dual-Role Users) */
              <div className="space-y-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#0076D7]/10 text-[#0076D7] text-[10px] font-bold uppercase tracking-wider mb-2">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {googleRoleChoiceReason === "NEW_USER" ? "Google Registration" : "Select Active Role"}
                    </span>
                  </div>
                  <h2 className="text-xl font-black text-slate-900">
                    {googleRoleChoiceReason === "NEW_USER"
                      ? "Choose Your Account Type"
                      : "Which role do you want to use?"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {googleRoleChoiceReason === "NEW_USER"
                      ? `Signed in as ${pendingGoogleUser?.email || "Google Account"}. Select whether you want to register as a Customer or Business Partner.`
                      : "You have both Customer and Business Partner accounts. Select which one to log in to for this session."}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleSelectGoogleRoleAndProceed("customer")}
                    className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-slate-200 hover:border-[#0076D7] hover:bg-[#0076D7]/5 text-center transition group cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#0076D7]/10 group-hover:bg-[#0076D7] text-[#0076D7] group-hover:text-white flex items-center justify-center mb-2 transition">
                      <User className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-black text-slate-900 group-hover:text-[#0076D7]">
                      Customer / User
                    </span>
                    <span className="text-[10px] text-slate-500 mt-1">
                      Search & Book Services
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectGoogleRoleAndProceed("vendor")}
                    className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-slate-200 hover:border-[#FF6B35] hover:bg-[#FF6B35]/5 text-center transition group cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#FF6B35]/10 group-hover:bg-[#FF6B35] text-[#FF6B35] group-hover:text-white flex items-center justify-center mb-2 transition">
                      <Store className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-black text-slate-900 group-hover:text-[#FF6B35]">
                      Business Partner
                    </span>
                    <span className="text-[10px] text-slate-500 mt-1">
                      List Business & Get Leads
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStep("AUTH_FORM");
                    setPendingGoogleUser(null);
                  }}
                  className="w-full text-center text-xs font-bold text-slate-400 hover:text-slate-600 pt-1 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Header / Tabs */}
                <div className="text-center">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-[#0076D7] text-xs font-bold rounded-full mb-2">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verified OTP Authentication</span>
                  </div>
                  <h2 className="text-2xl font-black text-slate-900">
                    {activeTab === "register" ? "Create HELLO Account" : "Welcome Back"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeTab === "register"
                      ? "Register with your verified mobile number"
                      : "Sign in with SMS OTP verification"}
                  </p>
                </div>

                {/* Role Toggle Selector */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole("customer");
                      setError(null);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${selectedRole === "customer"
                      ? "bg-white text-[#0076D7] shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                      }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Customer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole("vendor");
                      setError(null);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${selectedRole === "vendor"
                      ? "bg-white text-[#FF6B35] shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                      }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Business Partner</span>
                  </button>
                </div>

                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                    <span className="flex-1">{error}</span>
                  </div>
                )}

                {/* Continue with Google */}
                <div>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 hover:border-slate-400 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-center gap-2.5 transition shadow-2xs group cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                </div>

                {/* Divider */}
                <div className="relative flex py-1 items-center">
                  <div className="flex-grow border-t border-slate-200"></div>
                  <span className="flex-shrink mx-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    OR MOBILE OTP
                  </span>
                  <div className="flex-grow border-t border-slate-200"></div>
                </div>

                {step !== "OTP" ? (
                  <form onSubmit={handleSendOtp} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mobile Number
                      </label>
                      <div className="flex">
                        <span className="inline-flex items-center px-3 bg-slate-100 border border-r-0 border-slate-300 rounded-l-xl text-xs font-bold text-slate-700">
                          🇮🇳 +91
                        </span>
                        <input
                          type="tel"
                          required
                          maxLength={10}
                          placeholder="98480 12345"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ""))}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-r-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-blue-500 transition"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        We will send an OTP via SMS to {activeTab === "register" ? "register" : "sign in"} as {selectedRole === "vendor" ? "Business Partner" : "Customer"}.
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || phoneNumber.length < 10}
                      className="w-full py-2.5 bg-[#0076D7] hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying & Sending OTP...</span>
                        </>
                      ) : (
                        <>
                          <span>Get OTP on Mobile</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    <div>
                      <div className="flex justify-between items-baseline mb-1">
                        <label className="block text-xs font-bold text-slate-700">
                          Enter 6-Digit OTP
                        </label>
                        <button
                          type="button"
                          onClick={() => setStep("AUTH_FORM")}
                          className="text-[11px] font-semibold text-[#0076D7] hover:underline cursor-pointer"
                        >
                          Change Number
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        autoFocus
                        placeholder="• • • • • •"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-center text-lg font-black tracking-[0.3em] text-slate-900 focus:bg-white focus:outline-blue-500 transition"
                      />

                      {/* Dev OTP Hint with 1-click Auto-Fill */}
                      {devOtpHint && (
                        <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 text-amber-800">
                            <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                            <span className="font-semibold">Test OTP:</span>
                            <span className="font-mono font-black text-amber-900">{devOtpHint}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setOtp(devOtpHint)}
                            className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold rounded-md transition cursor-pointer"
                          >
                            Auto-Fill
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-between mt-1 text-[11px] text-slate-400">
                        <span>Sent to +91 {phoneNumber}</span>
                        <button
                          type="button"
                          disabled={timer > 0 || isResending}
                          onClick={handleResendOtp}
                          className="font-bold text-[#0076D7] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                        >
                          {timer > 0 ? `Resend in ${timer}s` : isResending ? "Resending..." : "Resend OTP"}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otp.length < 6}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition shadow-xs cursor-pointer flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying Code...</span>
                        </>
                      ) : (
                        <span>Verify & Continue</span>
                      )}
                    </button>
                  </form>
                )}

                {/* Bottom Footer Switcher */}
                <div className="pt-1 text-center text-xs">
                  {activeTab === "login" ? (
                    <p className="text-slate-600 font-medium">
                      New here?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("register");
                          setError(null);
                        }}
                        className="text-[#FF6B35] font-black underline underline-offset-4 decoration-2 hover:opacity-80 transition cursor-pointer"
                      >
                        Register
                      </button>
                    </p>
                  ) : (
                    <p className="text-slate-600 font-medium">
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("login");
                          setError(null);
                        }}
                        className="text-[#0076D7] font-black underline underline-offset-4 decoration-2 hover:opacity-80 transition cursor-pointer"
                      >
                        Login
                      </button>
                    </p>
                  )}
                </div>

              </div>
            )}\n      </div>
        </div> {/* end scrollable */}
      </div>
    </div>
  );
}
