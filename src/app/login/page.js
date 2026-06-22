"use client";

import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";
import { Mail, Shield, ShieldAlert, ArrowRight, Loader2 } from "lucide-react";

export default function LoginPage() {
  const { sendLoginOtp, loading, error, clearError } = useAuth();
  const [email, setEmail] = useState("");
  const [localError, setLocalError] = useState("");
  const router = useRouter();

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (localError) setLocalError("");
    clearError();
  };

  const validateEmail = (email) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(String(email).toLowerCase());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError("");
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLocalError("Email address is required");
      return;
    }

    if (!validateEmail(trimmedEmail)) {
      setLocalError("Please enter a valid email address");
      return;
    }

    const result = await sendLoginOtp(trimmedEmail);
    if (result.success) {
      // Success, route to verify-otp
      router.push("/verify-otp");
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4">
      {/* Glow Effects */}
      <div className="absolute top-1/4 left-1/4 h-[300px] w-[300px] rounded-full bg-indigo-600/5 blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 h-[300px] w-[300px] rounded-full bg-purple-600/5 blur-[100px] pointer-events-none"></div>

      <div className="glass-panel glass-panel-glow w-full max-w-md rounded-2xl p-8 relative overflow-hidden">
        {/* Top Accent Line */}
        <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500"></div>

        {/* Logo/Icon Header */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="h-12 w-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-4 text-indigo-600">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-800">
            Access Credentials Portal
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Enter your admin email to receive a secure login OTP
          </p>
        </div>

        {/* Form Error Display */}
        {(localError || error) && (
          <div className="mb-6 rounded-lg bg-red-50/50 border border-red-200 p-4 flex items-start gap-3 text-red-600 animate-shake">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm font-semibold">
              {localError || error}
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2"
            >
              Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="h-5 w-5" />
              </div>
              <input
                id="email"
                type="email"
                disabled={loading}
                value={email}
                onChange={handleEmailChange}
                placeholder="superadmin@yopmail.com"
                className="block w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-all duration-200 disabled:opacity-50"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-3.5 px-4 font-semibold text-white transition-all duration-200 cursor-pointer shadow-[0_4px_12px_rgba(79,70,229,0.2)] hover:shadow-[0_4px_16px_rgba(79,70,229,0.3)] disabled:opacity-60 disabled:hover:shadow-none"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Sending Security OTP...
              </>
            ) : (
              <>
                Send OTP
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 text-center border-t border-slate-100 pt-6">
          <p className="text-xs text-slate-400">
            Secure, encrypted session. Single-session enforcement active.
          </p>
        </div>
      </div>
    </div>
  );
}
