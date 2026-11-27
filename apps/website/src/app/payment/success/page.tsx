"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ArrowRight, ShieldCheck, RefreshCw, AlertCircle, Wallet } from "lucide-react";

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get("orderId") || searchParams.get("txnid") || "";

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (!orderId) {
      setLoading(false);
      setError("No transaction reference found in URL.");
      return;
    }

    let attempts = 0;
    const maxAttempts = 15;
    let timer: any = null;

    const checkStatus = async () => {
      try {
        const cleanId = orderId.startsWith("EB_") ? orderId.substring(3) : orderId;
        const res = await fetch(`http://localhost:4000/api/v1/payments/status/${cleanId}`);
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json?.data) {
            setOrder(json.data);
            if (json.data.status === "COMPLETED") {
              setLoading(false);
              return;
            }
            if (json.data.status === "FAILED") {
              router.push(`/payment/failure?orderId=${cleanId}&reason=${encodeURIComponent(json.data.failureReason || "Payment marked as failed by gateway")}`);
              return;
            }
          }
        }
      } catch (err: any) {
        console.warn("[PaymentSuccess] Status check failed:", err?.message);
      }

      attempts++;
      if (attempts < maxAttempts) {
        timer = setTimeout(checkStatus, 2000);
      } else {
        setLoading(false);
      }
    };

    checkStatus();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [orderId, router]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/50 via-white to-slate-50 flex items-center justify-center p-4 font-['Poppins']">
      <div className="w-full max-w-md bg-white rounded-3xl border border-emerald-100 shadow-xl p-6 sm:p-8 text-center space-y-6 relative overflow-hidden">
        {/* Top glow accent */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none" />

        {loading ? (
          <div className="py-12 space-y-4">
            <RefreshCw className="w-12 h-12 text-emerald-600 animate-spin mx-auto" />
            <h2 className="text-xl font-black text-slate-900">Confirming Payment...</h2>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Please wait while we verify transaction settlement with Easebuzz and update your account.
            </p>
          </div>
        ) : error ? (
          <div className="py-8 space-y-4">
            <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
            <h2 className="text-xl font-black text-slate-900">Verification Issue</h2>
            <p className="text-xs text-slate-500">{error}</p>
            <Link
              href="/"
              className="inline-block px-6 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition"
            >
              Return to Home
            </Link>
          </div>
        ) : (
          <>
            <div className="relative inline-flex items-center justify-center">
              <div className="w-20 h-20 rounded-full bg-emerald-100/80 flex items-center justify-center animate-in zoom-in-75 duration-300">
                <CheckCircle2 className="w-12 h-12 text-emerald-600" />
              </div>
              <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-white text-[10px] font-bold">
                ✓
              </span>
            </div>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[11px] font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" /> 100% Verified Payment
              </span>
              <h1 className="text-2xl font-black text-slate-900 pt-2 tracking-tight">
                Payment Successful!
              </h1>
              <p className="text-xs text-slate-500">
                Your transaction has been securely processed by Easebuzz.
              </p>
            </div>

            {/* Receipt Card */}
            <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-100 text-left space-y-2.5 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <span className="text-slate-500">Amount Paid</span>
                <span className="text-base font-black text-slate-900">
                  ₹{Number(order?.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Purpose</span>
                <span className="font-bold text-slate-800 uppercase tracking-wide">
                  {order?.purpose ? String(order.purpose).replace(/_/g, " ") : "Wallet / Plan"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Order ID</span>
                <span className="font-mono text-[11px] font-semibold text-slate-700 select-all">
                  {order?.orderId || orderId}
                </span>
              </div>
              {order?.gatewayRef && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Gateway Ref</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    {order.gatewayRef}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Payment Gateway</span>
                <span className="font-bold text-indigo-700">Easebuzz Secure</span>
              </div>
            </div>

            {/* CTAs */}
            <div className="pt-2 space-y-2">
              <Link
                href="/wallet"
                className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition"
              >
                <Wallet className="w-4 h-4" />
                <span>Go to My Wallet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/"
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center transition"
              >
                Back to Home
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
        </div>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}

