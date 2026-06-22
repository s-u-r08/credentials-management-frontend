"use client";

import { useState, useRef, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldAlert, ArrowLeft, Loader2, RefreshCw } from "lucide-react";

export default function VerifyOtpPage() {
  const {
    emailForVerification,
    verifyLoginOtp,
    sendLoginOtp,
    loading,
    error,
    clearError,
  } = useAuth();

  const router = useRouter();
  const [otp, setOtp] = useState(Array(6).fill(""));
  const [localError, setLocalError] = useState("");
  const [shake, setShake] = useState(false);
  const [countdown, setCountdown] = useState(300); // 5 minutes
  const [resendActive, setResendActive] = useState(false);
  const [localEmail, setLocalEmail] = useState("");

  // References for the 6 input elements to manage focus
  const inputRefs = useRef([]);

  // Initialize inputRefs array length
  useEffect(() => {
    inputRefs.current = inputRefs.current.slice(0, 6);
  }, []);

  // Fetch email from localStorage safely on client mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const email = localStorage.getItem("emailForVerification") || "";
      setLocalEmail(email);
    }
  }, []);

  // Timer logic for OTP expiry
  useEffect(() => {
    if (countdown <= 0) {
      setResendActive(true);
      return;
    }
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown]);

  // Redirect if no email for verification is stored
  useEffect(() => {
    if (!emailForVerification && !localEmail) {
      setLocalError("No active login session found. Please enter your email first.");
    } else {
      setLocalError("");
    }
  }, [emailForVerification, localEmail]);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleChange = (element, index) => {
    const value = element.value;
    if (isNaN(value)) return; // Allow numbers only

    const newOtp = [...otp];
    // Take only the last character (in case user types over a filled box)
    newOtp[index] = value.substring(value.length - 1);
    setOtp(newOtp);

    if (localError) setLocalError("");
    clearError();

    // Auto-focus next box if filled
    if (value && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace") {
      const newOtp = [...otp];
      
      // If current box is empty, clear the previous box and focus it
      if (!otp[index] && index > 0) {
        newOtp[index - 1] = "";
        setOtp(newOtp);
        inputRefs.current[index - 1].focus();
      } else {
        // Clear current box
        newOtp[index] = "";
        setOtp(newOtp);
      }
      
      if (localError) setLocalError("");
      clearError();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1].focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData("text").trim();
    
    // Check if pasted value is a 6-digit number
    if (/^\d{6}$/.test(pasteData)) {
      const newOtp = pasteData.split("");
      setOtp(newOtp);
      inputRefs.current[5].focus();
      
      // Attempt auto-submit
      submitOtp(newOtp.join(""));
    }
  };

  const submitOtp = async (otpCode) => {
    setLocalError("");
    clearError();

    if (otpCode.length < 6) {
      setLocalError("Please enter all 6 digits of the OTP code");
      triggerShake();
      return;
    }

    const result = await verifyLoginOtp(otpCode);
    if (!result.success) {
      triggerShake();
    }
  };

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitOtp(otp.join(""));
  };

  const handleResend = async () => {
    if (!resendActive || loading) return;
    
    const emailToUse = emailForVerification || localEmail;
    if (!emailToUse) {
      setLocalError("Unable to resend: No session email found");
      return;
    }

    setLoading(true);
    const result = await sendLoginOtp(emailToUse);
    if (result.success) {
      setOtp(Array(6).fill(""));
      setCountdown(300);
      setResendActive(false);
      setLocalError("");
      clearError();
      if (inputRefs.current[0]) inputRefs.current[0].focus();
    }
    setLoading(false);
  };

  const handleBackToLogin = () => {
    clearError();
    router.push("/login");
  };

  const isEmailMissing = !emailForVerification && !localEmail;

  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4">
      {/* Glow Effects */}
      <div className="absolute top-1/4 left-1/4 h-[300px] w-[300px] rounded-full bg-indigo-600/5 blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 h-[300px] w-[300px] rounded-full bg-purple-600/5 blur-[100px] pointer-events-none"></div>

      <div className={`glass-panel glass-panel-glow w-full max-w-md rounded-2xl p-8 relative overflow-hidden transition-all duration-300 ${shake ? "animate-shake" : ""}`}>
        {/* Top Accent Line */}
        <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500"></div>

        {/* Back Link */}
        <button
          onClick={handleBackToLogin}
          className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-6 transition-colors duration-200 cursor-pointer"
        >
          <ArrowLeft className="h-4.5 w-4.5" />
          Back to Login
        </button>

        {/* Logo/Icon Header */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="h-12 w-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-4 text-indigo-600">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-800">
            Identity Verification
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            We sent a 6-digit passcode to{" "}
            <span className="font-bold text-indigo-600">
              {emailForVerification || localEmail || "your email"}
            </span>
          </p>
        </div>

        {/* Form Error Display */}
        {(localError || error) && (
          <div className="mb-6 rounded-lg bg-red-50/50 border border-red-200 p-4 flex items-start gap-3 text-red-600">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm font-semibold">
              {localError || error}
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="flex justify-center gap-3">
            {otp.map((digit, index) => (
              <input
                key={index}
                type="text"
                maxLength="1"
                ref={(el) => (inputRefs.current[index] = el)}
                value={digit}
                disabled={loading || isEmailMissing}
                onChange={(e) => handleChange(e.target, index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                onPaste={handlePaste}
                className="w-12 h-14 text-center text-xl font-bold text-slate-800 bg-white border border-slate-200 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none transition-all duration-200 disabled:opacity-50"
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || isEmailMissing}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-3.5 px-4 font-semibold text-white transition-all duration-200 cursor-pointer shadow-[0_4px_12px_rgba(79,70,229,0.2)] hover:shadow-[0_4px_16px_rgba(79,70,229,0.3)] disabled:opacity-60 disabled:hover:shadow-none"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Verifying Passcode...
              </>
            ) : (
              "Verify Code"
            )}
          </button>
        </form>

        {/* Countdown & Resend Option */}
        <div className="mt-8 text-center text-sm border-t border-slate-100 pt-6">
          {resendActive ? (
            <div className="flex flex-col items-center gap-2">
              <span className="text-slate-500">Didn't receive the passcode?</span>
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="flex items-center gap-1.5 text-indigo-600 hover:text-indigo-700 font-semibold transition-colors duration-200 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Resend Code
              </button>
            </div>
          ) : (
            <p className="text-slate-450">
              Code expires in:{" "}
              <span className="font-mono font-bold text-indigo-600">
                {formatTime(countdown)}
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
