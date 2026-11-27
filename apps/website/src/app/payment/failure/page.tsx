"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { XCircle, ArrowLeft, RefreshCw, AlertTriangle, HelpCircle, ShieldAlert } from "lucide-react";

function PaymentFailureContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get("orderId") || searchParams.get("txnid") || "";
  const rawReason = searchParams.get("reason") || searchParams.get("error_Message") || "";

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(Boolean(orderId));

  useEffect(() => {
    if (!orderId) {
      setLoading(false);
      return;
    }

    const fetchDetails = async () => {
      try {
        const cleanId = orderId.startsWith("EB_") ? orderId.substring(3) : orderId;
        const res = await fetch(`http://localhost:4000/api/v1/payments/status/${cleanId}`);
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json?.data) {
            setOrder(json.data);
          }
        }
      } catch (err: any) {
        console.warn("[PaymentFailure] fetch failed:", err?.message);
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [orderId]);

  const failureReason =
    rawReason ||
    order?.failureReason ||
    "The transaction was declined by your bank or cancelled at the Easebuzz payment gateway.";

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-50/60 via-white to-slate-50 flex items-center justify-center p-4 font-['Poppins']">
      <div className="w-full max-w-md bg-white rounded-3xl border border-rose-100 shadow-xl p-6 sm:p-8 text-center space-y-6 relative overflow-hidden">
        {/* Top glow accent */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 bg-rose-400/20 rounded-full blur-3xl pointer-events-none" />

        {loading ? (
          <div className="py-12 space-y-3">
            <RefreshCw className="w-10 h-10 text-rose-500 animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Retrieving transaction details...</p>
          </div>
        ) : (
          <>
            <div className="relative inline-flex items-center justify-center">
              <div className="w-20 h-20 rounded-full bg-rose-100 flex items-center justify-center animate-in zoom-in-75 duration-300">
                <XCircle className="w-12 h-12 text-rose-600" />
              </div>
              <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-rose-500 border-2 border-white flex items-center justify-center text-white text-[10px] font-bold">
                ✕
              </span>
            </div>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-rose-100 text-rose-800 rounded-full text-[11px] font-bold uppercase tracking-wider">
                <ShieldAlert className="w-3.5 h-3.5" /> Transaction Not Completed
              </span>
              <h1 className="text-2xl font-black text-slate-900 pt-2 tracking-tight">
                Payment Failed
              </h1>
              <p className="text-xs text-slate-500">
                No money was deducted from your account. If debited, your bank will auto-refund within 2-3 business days.
              </p>
            </div>

            {/* Error Message Box */}
            <div className="bg-rose-50/70 rounded-2xl p-4 border border-rose-200/80 text-left space-y-2 text-xs">
              <div className="flex items-start gap-2 text-rose-800">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <span className="font-bold block text-slate-900">Reason</span>
                  <p className="text-rose-700 leading-relaxed text-[11px] mt-0.5">
                    {failureReason}
                  </p>
                </div>
              </div>

              {orderId && (
                <div className="pt-2 border-t border-rose-200/60 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Reference Order</span>
                  <span className="font-mono font-bold text-slate-800 select-all">{orderId}</span>
                </div>
              )}
              {order?.amount && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Attempted Amount</span>
                  <span className="font-bold text-slate-800">₹{Number(order.amount).toFixed(2)}</span>
                </div>
              )}
            </div>

            {/* CTAs */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => router.back()}
                className="w-full py-3 bg-gradient-to-r from-rose-600 to-rose-700 hover:opacity-95 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition active:scale-98"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry Payment</span>
              </button>
              <Link
                href="/wallet"
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Wallet</span>
              </Link>
            </div>

            <p className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
              <HelpCircle className="w-3 h-3" />
              <span>Need help? Contact support@hello-hi.in</span>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentFailurePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <RefreshCw className="w-8 h-8 text-rose-500 animate-spin" />
        </div>
      }
    >
      <PaymentFailureContent />
    </Suspense>
  );
}

