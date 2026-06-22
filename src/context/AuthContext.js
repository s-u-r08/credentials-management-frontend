"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import axiosInstance, { getErrorMessage } from "../lib/axiosInstance";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [emailForVerification, setEmailForVerification] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize auth state from localStorage on client mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedToken = localStorage.getItem("token");
      const storedUser = localStorage.getItem("user");
      const storedEmail = localStorage.getItem("emailForVerification");

      if (storedToken) setToken(storedToken);
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch (e) {
          localStorage.removeItem("user");
        }
      }
      if (storedEmail) setEmailForVerification(storedEmail);
      setIsInitialized(true);
    }
  }, []);

  // Protect routes and redirect
  useEffect(() => {
    if (!isInitialized) return;

    const publicPaths = ["/login", "/verify-otp"];
    const isPublicPath = publicPaths.includes(pathname);

    if (token && isPublicPath) {
      router.push("/dashboard");
    } else if (!token && !isPublicPath) {
      router.push("/login");
    }
  }, [token, pathname, isInitialized, router]);

  const sendLoginOtp = async (email) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axiosInstance.post("/send-otp", { email });
      
      // Save email for the verification page state
      setEmailForVerification(email);
      if (typeof window !== "undefined") {
        localStorage.setItem("emailForVerification", email);
      }
      
      setLoading(false);
      return { success: true, message: response.data.message };
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setError(errMsg);
      setLoading(false);
      return { success: false, error: errMsg };
    }
  };

  const verifyLoginOtp = async (otp) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axiosInstance.post("/verify-otp", {
        email: emailForVerification,
        otp,
      });

      // Based on controller, returns token and user under successResponse structure
      const responseData = response.data.data;
      const { token: jwtToken, user: userProfile } = responseData || {};

      if (!jwtToken) {
        throw new Error("No token returned from server");
      }

      setToken(jwtToken);
      setUser(userProfile);

      if (typeof window !== "undefined") {
        localStorage.setItem("token", jwtToken);
        localStorage.setItem("user", JSON.stringify(userProfile));
        localStorage.removeItem("emailForVerification"); // Clean up
      }

      setEmailForVerification("");
      setLoading(false);
      
      router.push("/dashboard");
      return { success: true };
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setError(errMsg);
      setLoading(false);
      return { success: false, error: errMsg };
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setEmailForVerification("");
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("emailForVerification");
    }
    router.push("/login");
  };

  const requestEmailChange = async (newEmail) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axiosInstance.post("/request-email-change", {
        newEmail,
      });
      setLoading(false);
      return { success: true, message: response.data.message };
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setError(errMsg);
      setLoading(false);
      return { success: false, error: errMsg };
    }
  };

  const confirmEmailChange = async (newEmail, otp) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axiosInstance.post("/verify-email-change", {
        newEmail,
        otp,
      });

      // API verify-email-change returns updated user object in response.data.data
      const updatedUser = response.data.data;
      
      if (updatedUser) {
        setUser(updatedUser);
        if (typeof window !== "undefined") {
          localStorage.setItem("user", JSON.stringify(updatedUser));
        }
      } else {
        // Fallback: manually update the email in our state if user object wasn't fully returned
        const newUser = { ...user, email: newEmail.toLowerCase() };
        setUser(newUser);
        if (typeof window !== "undefined") {
          localStorage.setItem("user", JSON.stringify(newUser));
        }
      }

      setLoading(false);
      return { success: true };
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setError(errMsg);
      setLoading(false);
      return { success: false, error: errMsg };
    }
  };

  const clearError = () => setError(null);

  const isAuthenticated = !!token;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        emailForVerification,
        loading,
        error,
        isInitialized,
        sendLoginOtp,
        verifyLoginOtp,
        logout,
        requestEmailChange,
        confirmEmailChange,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
