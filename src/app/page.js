"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";

export default function RootPage() {
  const { token, isInitialized } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isInitialized) {
      if (token) {
        router.replace("/dashboard");
      } else {
        router.replace("/login");
      }
    }
  }, [token, isInitialized, router]);

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-50">
      {/* Premium Loader */}
      <div className="relative flex items-center justify-center">
        <div className="h-16 w-16 animate-spin rounded-full border-t-2 border-b-2 border-indigo-600"></div>
        <div className="absolute h-10 w-10 animate-ping rounded-full bg-indigo-600/10"></div>
      </div>
      <p className="mt-6 text-sm font-semibold tracking-wider text-indigo-600/80 uppercase">
        Initializing Secure Session...
      </p>
    </div>
  );
}

