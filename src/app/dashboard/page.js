"use client";

import { useState, useEffect, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import axiosInstance, { getErrorMessage } from "../../lib/axiosInstance";
import {
  Shield,
  Key,
  LogOut,
  Mail,
  User,
  Copy,
  Check,
  Eye,
  EyeOff,
  Search,
  Plus,
  Loader2,
  ShieldAlert,
  CheckCircle,
  X,
  Lock,
  ExternalLink,
  Laptop,
  Globe,
  Link2,
  Server,
  Trash2,
  Edit2,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { z } from "zod";

const passwordSchema = z.string()
  .min(8, "Password must be at least 8 characters.")
  .refine((val) => /[a-z]/.test(val), "Password must contain at least one lowercase letter.")
  .refine((val) => /[A-Z]/.test(val), "Password must contain at least one uppercase letter.")
  .refine((val) => /[0-9]/.test(val), "Password must contain at least one number.")
  .refine((val) => /[^a-zA-Z0-9]/.test(val), "Password must contain at least one special character.");

const vaultRecordSchema = z.object({
  category: z.string().min(1, "Category is required."),
  credentialName: z.string()
    .trim()
    .min(3, "Credential Name must be at least 3 characters.")
    .max(100, "Credential Name must not exceed 100 characters."),
  username: z.string()
    .trim()
    .min(1, "Username/Email is required.")
    .min(3, "Username/Email must be at least 3 characters.")
    .refine((val) => !/^\d+$/.test(val), "Username/Email cannot be only numbers.")
    .refine((val) => !val.includes("@") || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), "Enter a valid email address."),
  password: passwordSchema,
  url: z.string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((val) => {
      if (!val) return true;
      try {
        const hasProtocol = /^https?:\/\//i.test(val);
        new URL(hasProtocol ? val : `https://${val}`);
        return true;
      } catch {
        return false;
      }
    }, "Enter a valid URL."),
  notes: z.string()
    .max(1000, "Notes cannot exceed 1000 characters.")
    .optional()
    .or(z.literal("")),
  expiryDate: z.string().optional()
}).refine((data) => {
  if (["domain", "hosting"].includes(data.category.toLowerCase())) {
    return !!data.expiryDate;
  }
  return true;
}, {
  message: "Expiration Date is required for Domain and Hosting categories",
  path: ["expiryDate"]
});

export default function DashboardPage() {
  const {
    user,
    token,
    logout,
    requestEmailChange,
    confirmEmailChange,
    loading: authLoading,
    error: authError,
    clearError
  } = useAuth();

  // Category Configuration
  const categories = [
    { name: "Software", value: "software", icon: Laptop },
    { name: "Website", value: "website", icon: Globe },
    { name: "Domain", value: "domain", icon: Link2 },
    { name: "Hosting", value: "hosting", icon: Server },
    { name: "Email", value: "email", icon: Mail }
  ];

  // Active States
  const [activeCategory, setActiveCategory] = useState("Software"); // Capitalized UI state
  const [credentials, setCredentials] = useState([]);
  
  // Search & Pagination States
  const [searchInputValue, setSearchInputValue] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(5);
  const [hasNextPage, setHasNextPage] = useState(false);

  // Category Counts State
  const [categoryCounts, setCategoryCounts] = useState({
    software: 0,
    website: 0,
    domain: 0,
    hosting: 0,
    email: 0
  });

  // Expired Credentials State
  const [expiredCredentialsList, setExpiredCredentialsList] = useState([]);
  const [isExpiredPopupOpen, setIsExpiredPopupOpen] = useState(false);

  // Form States
  const [formState, setFormState] = useState({
    category: "Software",
    credentialName: "",
    username: "",
    password: "",
    url: "",
    notes: "",
    expiryDate: ""
  });
  const [editMode, setEditMode] = useState(false);
  const [editCredentialId, setEditCredentialId] = useState(null);
  const [formErrors, setFormErrors] = useState({});

  // Toggles & Loading flags
  const [visibleSecrets, setVisibleSecrets] = useState({});
  const [copiedStates, setCopiedStates] = useState({});
  const [loadingCredentials, setLoadingCredentials] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [apiSuccess, setApiSuccess] = useState("");
  const [passwordFieldType, setPasswordFieldType] = useState("password");

  // Email change flow states
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailChangeStep, setEmailChangeStep] = useState(1); // 1 = input, 2 = verify, 3 = success
  const [newEmail, setNewEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState(Array(6).fill(""));
  const [modalError, setModalError] = useState("");
  const [modalSuccess, setModalSuccess] = useState("");
  const [modalLoading, setModalLoading] = useState(false);

  const otpRefs = useRef([]);

  const handleInputChange = (field, value) => {
    setFormState((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  const formatDateToInput = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().split("T")[0];
  };

  const checkExpiredCredentials = async () => {
    try {
      const [domainRes, hostingRes] = await Promise.all([
        axiosInstance.get("/get-all-credentials", {
          params: { category: "domain", limit: 100 }
        }),
        axiosInstance.get("/get-all-credentials", {
          params: { category: "hosting", limit: 100 }
        })
      ]);

      const domainList = domainRes.data?.data?.decryptedCredentials || [];
      const hostingList = hostingRes.data?.data?.decryptedCredentials || [];
      const combined = [...domainList, ...hostingList];

      const now = new Date();
      now.setHours(0, 0, 0, 0);

      const sevenDaysLater = new Date(now);
      sevenDaysLater.setDate(now.getDate() + 7);
      sevenDaysLater.setHours(23, 59, 59, 999);

      const expiredOrExpiringSoon = combined.filter((cred) => {
        if (!cred.expiryDate) return false;
        const expDate = new Date(cred.expiryDate);
        return expDate <= sevenDaysLater;
      });

      if (expiredOrExpiringSoon.length > 0) {
        setExpiredCredentialsList(expiredOrExpiringSoon);
        setIsExpiredPopupOpen(true);
      }
    } catch (err) {
      console.error("Error checking expired credentials:", err);
    }
  };

  const fetchCategoryCounts = async () => {
    try {
      const counts = {};
      await Promise.all(
        categories.map(async (cat) => {
          const res = await axiosInstance.get("/get-all-credentials", {
            params: {
              category: cat.value,
              limit: 1
            }
          });
          const total = res.data?.data?.pagination?.totalData || 0;
          counts[cat.value] = total;
        })
      );
      setCategoryCounts(counts);
    } catch (err) {
      console.error("Failed to fetch category counts:", err);
    }
  };

  useEffect(() => {
    otpRefs.current = otpRefs.current.slice(0, 6);
  }, []);

  useEffect(() => {
    if (token) {
      fetchCategoryCounts();
      checkExpiredCredentials();
    }
  }, [token]);

  // Update category field in form when activeCategory changes, unless in editMode
  useEffect(() => {
    if (!editMode) {
      setFormState((prev) => ({ ...prev, category: activeCategory, expiryDate: "" }));
    }
  }, [activeCategory, editMode]);

  // Debounce search input
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      setSearch(searchInputValue);
      setPage(1);
    }, 400);

    return () => clearTimeout(delayDebounceFn);
  }, [searchInputValue]);

  // Fetch credentials when active tab, search term, page, or token changes
  useEffect(() => {
    if (token) {
      fetchCredentials();
    }
  }, [activeCategory, search, page, token]);

  // 1. Fetch credentials API integration
  const fetchCredentials = async () => {
    setLoadingCredentials(true);
    setApiError("");
    try {
      const response = await axiosInstance.get("/get-all-credentials", {
        params: {
          category: activeCategory.toLowerCase(),
          search: search,
          page: page,
          limit: limit
        }
      });

      const responseData = response.data;
      let list = [];
      
      // Parse list depending on backend wrappers
      if (responseData.data) {
        if (Array.isArray(responseData.data)) {
          list = responseData.data;
        } else if (Array.isArray(responseData.data.credentials)) {
          list = responseData.data.credentials;
        } else if (Array.isArray(responseData.data.decryptedCredentials)) {
          list = responseData.data.decryptedCredentials;
        } else if (responseData.data.docs && Array.isArray(responseData.data.docs)) {
          list = responseData.data.docs;
        } else {
          list = responseData.data.list || [];
        }
      } else if (Array.isArray(responseData.credentials)) {
        list = responseData.credentials;
      } else if (Array.isArray(responseData)) {
        list = responseData;
      }

      setCredentials(list);
      // If the page list length matches limit, assume there is a next page
      setHasNextPage(list.length === limit);
    } catch (err) {
      setApiError(getErrorMessage(err));
    } finally {
      setLoadingCredentials(false);
    }
  };

  // 2. Add / Create credential API integration
  const handleAddCredential = async (e) => {
    e.preventDefault();
    setApiError("");
    setApiSuccess("");
    setFormErrors({});

    const validation = vaultRecordSchema.safeParse(formState);
    if (!validation.success) {
      const errors = {};
      validation.error.issues.forEach((issue) => {
        const path = issue.path[0];
        if (path && !errors[path]) {
          errors[path] = issue.message;
        }
      });
      setFormErrors(errors);
      setApiError("Please fix the validation errors below.");
      return;
    }
    
    setFormLoading(true);
    try {
      const payload = {
        category: formState.category.toLowerCase(),
        name: formState.credentialName,
        username: formState.username,
        password: formState.password,
        url: formState.url,
        notes: formState.notes,
        expiryDate: ["domain", "hosting"].includes(formState.category.toLowerCase()) ? formState.expiryDate || null : null
      };

      const response = await axiosInstance.post("/add-credential", payload);
      setApiSuccess(response.data?.message || "Credential saved successfully!");
      
      // Reset form
      setFormState({
        category: activeCategory,
        credentialName: "",
        username: "",
        password: "",
        url: "",
        notes: "",
        expiryDate: ""
      });
      setFormErrors({});

      // Refresh credentials and counts
      fetchCredentials();
      fetchCategoryCounts();
      checkExpiredCredentials();
    } catch (err) {
      setApiError(getErrorMessage(err));
    } finally {
      setFormLoading(false);
    }
  };

  // 3. Edit mode setup & fetch details by ID integration
  const handleEditClick = async (cred) => {
    const id = cred._id || cred.id || cred.CredentialId;
    if (!id) return;

    setApiError("");
    setApiSuccess("");
    
    // Set local state immediately for instant responsive behavior
    setFormState({
      category: cred.category ? (cred.category.charAt(0).toUpperCase() + cred.category.slice(1)) : activeCategory,
      credentialName: cred.name || cred.credentialName || cred.title || "",
      username: cred.username || cred.usernameEmail || "",
      password: cred.password || cred.secret || "",
      url: cred.url || "",
      notes: cred.notes || "",
      expiryDate: formatDateToInput(cred.expiryDate)
    });
    setEditMode(true);
    setEditCredentialId(id);

    // Fetch latest fresh state from DB (via GET /get-credential-by-id?CredentialId=...)
    try {
      const response = await axiosInstance.get("/get-credential-by-id", {
        params: { CredentialId: id }
      });
      const data = response.data.data || response.data.credential || response.data;
      const fetchedCred = Array.isArray(data) ? data[0] : data;
      
      if (fetchedCred) {
        setFormState({
          category: fetchedCred.category ? (fetchedCred.category.charAt(0).toUpperCase() + fetchedCred.category.slice(1)) : activeCategory,
          credentialName: fetchedCred.name || fetchedCred.credentialName || fetchedCred.title || "",
          username: fetchedCred.username || fetchedCred.usernameEmail || "",
          password: fetchedCred.password || fetchedCred.secret || "",
          url: fetchedCred.url || "",
          notes: fetchedCred.notes || "",
          expiryDate: formatDateToInput(fetchedCred.expiryDate)
        });
      }
    } catch (err) {
      console.warn("Failed fetching fresh details from DB, using locally available details:", err);
    }
  };

  // 4. Update credential API integration
  const handleUpdateCredential = async (e) => {
    e.preventDefault();
    setApiError("");
    setApiSuccess("");
    setFormErrors({});

    const validation = vaultRecordSchema.safeParse(formState);
    if (!validation.success) {
      const errors = {};
      validation.error.issues.forEach((issue) => {
        const path = issue.path[0];
        if (path && !errors[path]) {
          errors[path] = issue.message;
        }
      });
      setFormErrors(errors);
      setApiError("Please fix the validation errors below.");
      return;
    }

    setFormLoading(true);
    try {
      const payload = {
        category: formState.category.toLowerCase(),
        name: formState.credentialName,
        username: formState.username,
        password: formState.password,
        url: formState.url,
        notes: formState.notes,
        expiryDate: ["domain", "hosting"].includes(formState.category.toLowerCase()) ? formState.expiryDate || null : null
      };

      const response = await axiosInstance.put("/update-credential", payload, {
        params: { CredentialId: editCredentialId }
      });

      setApiSuccess(response.data?.message || "Credential updated successfully!");
      cancelEditMode();
      fetchCredentials();
      fetchCategoryCounts();
      checkExpiredCredentials();
    } catch (err) {
      setApiError(getErrorMessage(err));
    } finally {
      setFormLoading(false);
    }
  };

  // 5. Delete credential API integration
  const handleDeleteCredential = async (cred) => {
    const id = cred._id || cred.id || cred.CredentialId;
    if (!id) return;

    if (!window.confirm(`Are you sure you want to delete the credential "${cred.name || cred.credentialName || cred.title}"?`)) {
      return;
    }

    setLoadingCredentials(true);
    setApiError("");
    setApiSuccess("");
    try {
      const response = await axiosInstance.delete("/delete-credential", {
        params: { CredentialId: id }
      });
      setApiSuccess(response.data?.message || "Credential deleted successfully!");
      
      // If we are currently editing this credential, cancel edit mode
      if (editMode && editCredentialId === id) {
        cancelEditMode();
      }

      // Refresh list
      fetchCredentials();
      fetchCategoryCounts();
      checkExpiredCredentials();
    } catch (err) {
      setApiError(getErrorMessage(err));
    } finally {
      setLoadingCredentials(false);
    }
  };

  const cancelEditMode = () => {
    setFormState({
      category: activeCategory,
      credentialName: "",
      username: "",
      password: "",
      url: "",
      notes: "",
      expiryDate: ""
    });
    setFormErrors({});
    setEditMode(false);
    setEditCredentialId(null);
  };


  // Helper visibility functions
  const toggleSecretVisibility = (id) => {
    setVisibleSecrets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedStates((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setCopiedStates((prev) => ({ ...prev, [id]: false }));
    }, 2000);
  };

  // Email Change Flow - Step 1: Request OTP
  const handleEmailChangeSubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    clearError();

    const trimmedEmail = newEmail.trim();
    if (!trimmedEmail) {
      setModalError("New email address is required");
      return;
    }

    if (trimmedEmail.toLowerCase() === user?.email?.toLowerCase()) {
      setModalError("New email cannot be the same as your current email");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setModalError("Please enter a valid email address");
      return;
    }

    setModalLoading(true);
    const result = await requestEmailChange(trimmedEmail);
    setModalLoading(false);

    if (result.success) {
      setEmailChangeStep(2);
      setModalError("");
    } else {
      setModalError(result.error || "Failed to request email change. Please try again.");
    }
  };

  // Email Change Flow - Step 2: Verify OTP
  const handleOtpChange = (element, index) => {
    const value = element.value;
    if (isNaN(value)) return;

    const newOtp = [...emailOtp];
    newOtp[index] = value.substring(value.length - 1);
    setEmailOtp(newOtp);

    if (modalError) setModalError("");

    if (value && index < 5) {
      otpRefs.current[index + 1].focus();
    }
  };

  const handleOtpKeyDown = (e, index) => {
    if (e.key === "Backspace") {
      const newOtp = [...emailOtp];
      if (!emailOtp[index] && index > 0) {
        newOtp[index - 1] = "";
        setEmailOtp(newOtp);
        otpRefs.current[index - 1].focus();
      } else {
        newOtp[index] = "";
        setEmailOtp(newOtp);
      }
      if (modalError) setModalError("");
    }
  };

  const handleEmailVerifySubmit = async (e) => {
    e.preventDefault();
    setModalError("");
    const otpCode = emailOtp.join("");

    if (otpCode.length < 6) {
      setModalError("Please enter all 6 digits of the OTP code");
      return;
    }

    setModalLoading(true);
    const result = await confirmEmailChange(newEmail.trim(), otpCode);
    setModalLoading(false);

    if (result.success) {
      setEmailChangeStep(3);
      setModalSuccess("Your account email has been updated successfully!");
      setTimeout(() => {
        closeEmailModal();
      }, 2000);
    } else {
      setModalError(result.error || "Verification failed. Please check the code and try again.");
    }
  };

  const closeEmailModal = () => {
    setIsEmailModalOpen(false);
    setTimeout(() => {
      setEmailChangeStep(1);
      setNewEmail("");
      setEmailOtp(Array(6).fill(""));
      setModalError("");
      setModalSuccess("");
      clearError();
    }, 300);
  };

  const passwordVal = formState.password || "";
  const hasMinLength = passwordVal.length >= 8;
  const hasUppercase = /[A-Z]/.test(passwordVal);
  const hasLowercase = /[a-z]/.test(passwordVal);
  const hasNumber = /[0-9]/.test(passwordVal);
  const hasSpecialChar = /[^a-zA-Z0-9]/.test(passwordVal);

  return (
    <div className="flex-1 flex flex-col w-full min-h-screen bg-slate-50">
      {/* Top Header */}
      <header className="glass-panel border-b border-slate-200 sticky top-0 z-40 px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/20">
            <Shield className="h-5.5 w-5.5" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold text-slate-800 tracking-tight leading-none">CredentialsVault</span>
            <span className="text-[10px] text-indigo-600 font-bold tracking-wider uppercase mt-1">
              Admin Shield
            </span>
          </div>
        </div>

        {/* User profile dropdown & actions */}
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-sm font-semibold text-slate-800">{user?.name || "Super Admin"}</span>
            <span className="text-xs text-slate-500 font-mono">{user?.email || "superadmin@yopmail.com"}</span>
          </div>
          <div className="h-10 w-10 rounded-full bg-slate-100 border border-slate-250 flex items-center justify-center text-slate-600">
            <User className="h-5 w-5" />
          </div>

          <button
            onClick={() => setIsEmailModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-350 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-all duration-200 cursor-pointer"
          >
            <Mail className="h-4 w-4 text-indigo-600" />
            <span className="hidden md:inline">Change Email</span>
          </button>

          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 hover:border-red-300 text-xs font-semibold text-red-600 hover:text-red-700 transition-all duration-200 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Main Layout Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
        
        {/* Banner Section */}
        <div className="relative rounded-2xl glass-panel p-5 sm:p-6 md:p-8 overflow-hidden">
          <div className="absolute top-0 right-0 h-[200px] w-[200px] rounded-full bg-indigo-500/5 blur-[50px] pointer-events-none"></div>
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-slate-800">
                Welcome back, {user?.name || "Admin"}
              </h2>
              <p className="mt-2 text-sm text-slate-600 max-w-xl leading-relaxed">
                Securely retrieve, store, and manage cluster endpoints, access key credentials, and private environment secrets. Single session audit check active.
              </p>
            </div>
            <div className="flex items-center gap-4 bg-white/95 border border-slate-200 p-4 rounded-xl shrink-0 shadow-sm">
              <Shield className="h-8 w-8 text-indigo-650" />
              <div>
                <div className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Security Guard Status</div>
                <div className="text-sm font-bold text-emerald-600 flex items-center gap-1.5 mt-0.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-550 animate-pulse"></span>
                  Active Shield
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Global Notifications */}
        {apiError && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-700 text-sm animate-shake">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block mb-0.5">Operation Error</span>
              <p className="text-red-750/90 leading-relaxed font-mono text-xs">{apiError}</p>
            </div>
          </div>
        )}

        {apiSuccess && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-250 p-4 flex items-start gap-3 text-emerald-700 text-sm">
            <CheckCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block mb-0.5">Success</span>
              <p className="text-emerald-700/90 leading-relaxed text-xs">{apiSuccess}</p>
            </div>
          </div>
        )}

        {/* 5 Categories Selector - Aspect Square Clickable grid */}
        <div className="w-full">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 border-b border-slate-200 pb-6">
            {categories.map((cat) => {
              const IconComponent = cat.icon;
              const isActive = activeCategory === cat.name;
              const count = categoryCounts[cat.value] || 0;
              return (
                <button
                  key={cat.name}
                  onClick={() => {
                    setActiveCategory(cat.name);
                    setPage(1);
                    if (!editMode) {
                      setFormState(prev => ({ ...prev, category: cat.name, expiryDate: "" }));
                    }
                  }}
                  className={`flex flex-col items-center justify-center p-6 rounded-2xl border aspect-square relative transition-all duration-300 cursor-pointer shadow-xs hover:shadow-md ${
                    isActive
                      ? "bg-indigo-600/10 border-indigo-400 text-indigo-700 shadow-sm"
                      : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-350"
                  }`}
                >
                  {/* Top-left stored credentials count */}
                  <span className={`absolute top-3 left-3 text-xs font-extrabold px-2 py-0.5 rounded-lg border ${
                    isActive ? "bg-indigo-600 text-white border-indigo-600" : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}>
                    {count}
                  </span>
                  
                  <IconComponent className={`h-8 w-8 mb-2 ${isActive ? "text-indigo-600" : "text-slate-400"}`} />
                  <span className="text-xs sm:text-sm font-bold tracking-wide">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Column Workspace Layout */}
        <div className="grid grid-cols-12 gap-6 md:gap-8 items-start">
          
          {/* Left Column: Stored Credentials Details */}
          <div className="col-span-12 lg:col-span-7 space-y-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Key className="h-4.5 w-4.5 text-indigo-650" />
                  Stored {activeCategory} Credentials
                </h3>
                <p className="text-xs text-slate-500 mt-1">Showing variables stored in category {activeCategory}</p>
              </div>

              {/* Live Search Bar */}
              <div className="relative w-full sm:w-64">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-450">
                  <Search className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  placeholder={`Search ${activeCategory}...`}
                  value={searchInputValue}
                  onChange={(e) => setSearchInputValue(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:outline-none transition-all duration-200"
                />
              </div>
            </div>

            {/* List block */}
            <div className="space-y-4">
              {loadingCredentials ? (
                <div className="glass-panel p-16 rounded-2xl border border-slate-200 flex flex-col items-center justify-center bg-white/70">
                  <Loader2 className="h-10 w-10 text-indigo-600 animate-spin mb-3" />
                  <span className="text-xs text-slate-550 font-medium tracking-wide">Fetching Vault Records...</span>
                </div>
              ) : credentials.length > 0 ? (
                credentials.map((cred) => {
                  const credId = cred._id || cred.id || cred.CredentialId;
                  const nameVal = cred.name || cred.credentialName || cred.title || "Unnamed Credential";
                  const usernameVal = cred.username || cred.usernameEmail || "—";
                  const passwordVal = cred.password || cred.secret || "";
                  const urlVal = cred.url || "";
                  const notesVal = cred.notes || "";
                  const isExpired = cred.expiryDate && new Date(cred.expiryDate) < new Date(new Date().setHours(0,0,0,0));
                  
                  return (
                    <div
                      key={credId}
                      className="glass-panel p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between hover:border-indigo-150 hover:shadow-md transition-all duration-300"
                    >
                      <div className="space-y-4">
                        {/* Header Details */}
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 border border-indigo-100 text-indigo-600 uppercase">
                              {cred.category ? cred.category : activeCategory.toLowerCase()}
                            </span>
                            <h4 className="text-sm font-bold text-slate-800 mt-2 leading-snug">{nameVal}</h4>
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => handleEditClick(cred)}
                              title="Edit credential"
                              className="p-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 border border-slate-200 hover:border-indigo-200 transition-all duration-200 cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteCredential(cred)}
                              title="Delete credential"
                              className="p-1.5 rounded-lg bg-slate-50 hover:bg-red-50 text-slate-500 hover:text-red-600 border border-slate-200 hover:border-red-200 transition-all duration-200 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Username Block */}
                        <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="block text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Username / Email</span>
                            <span className="text-xs font-mono text-slate-800 truncate block mt-0.5">{usernameVal}</span>
                          </div>
                          {usernameVal !== "—" && (
                            <button
                              onClick={() => copyToClipboard(usernameVal, `${credId}-user`)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                            >
                              {copiedStates[`${credId}-user`] ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>

                        {/* Secret Block */}
                        <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 relative overflow-hidden flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="block text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Password / Secret Key</span>
                            <span className="text-xs font-mono text-indigo-600 font-semibold truncate block mt-0.5 tracking-wide">
                              {visibleSecrets[credId] ? passwordVal : "••••••••••••••••••••••••••••••••"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => toggleSecretVisibility(credId)}
                              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              {visibleSecrets[credId] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              onClick={() => copyToClipboard(passwordVal, `${credId}-pass`)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                            >
                              {copiedStates[`${credId}-pass`] ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>

                        {/* Expiration Details Badge (Domain/Hosting only) */}
                        {cred.expiryDate && (
                          <div className={`flex items-center gap-1.5 text-xs py-1.5 px-3 rounded-xl border ${
                            isExpired 
                              ? "bg-red-50 border-red-200 text-red-600 font-semibold"
                              : "bg-slate-50 border-slate-200 text-slate-600"
                          }`}>
                            <span className="font-semibold uppercase text-[9px] tracking-wider">Expires:</span>
                            <span>{new Date(cred.expiryDate).toLocaleDateString("en-US", { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                            {isExpired && <span className="ml-auto text-[9px] uppercase tracking-wider font-extrabold bg-red-100 px-1.5 py-0.5 rounded text-red-700">Expired</span>}
                          </div>
                        )}

                        {/* URL Details */}
                        {urlVal && (
                          <div className="flex items-center justify-between text-xs py-1 px-1 border-t border-slate-100">
                            <div className="flex items-center gap-1.5 text-slate-500 min-w-0">
                              <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span className="truncate text-slate-500 hover:text-slate-600 font-mono text-xs">{urlVal}</span>
                            </div>
                            <a
                              href={urlVal.startsWith("http") ? urlVal : `http://${urlVal}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-600 hover:text-indigo-700 font-semibold transition-colors flex items-center gap-0.5 text-[11px]"
                            >
                              Open
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </div>
                        )}

                        {/* Notes Section */}
                        {notesVal && (
                          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 mt-1">
                            <span className="block text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Notes / Description</span>
                            <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap leading-relaxed">{notesVal}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="glass-panel p-16 text-center rounded-2xl border border-slate-200 bg-white flex flex-col items-center justify-center">
                  <ShieldAlert className="h-10 w-10 text-slate-400 mb-3" />
                  <span className="text-sm font-semibold text-slate-500">No stored credentials found</span>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm">
                    No variables under "{activeCategory}" matching current filters are present. Create one using the form on the right!
                  </p>
                </div>
              )}
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <span className="text-xs text-slate-500 font-semibold">Page {page}</span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
                  className="flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-all duration-200 cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <button
                  disabled={!hasNextPage}
                  onClick={() => setPage((prev) => prev + 1)}
                  className="flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-all duration-200 cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Form Container */}
          <div className="col-span-12 lg:col-span-5 relative">
            {/* Top Accent Line */}
            <div className="glass-panel p-6 rounded-2xl border border-slate-200 bg-white space-y-6 relative overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500"></div>

              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Plus className="h-4.5 w-4.5 text-indigo-600" />
                  {editMode ? "Modify Vault Record" : "Add Vault Record"}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {editMode 
                    ? `Update fields below to modify the credential stored in ${formState.category}`
                    : `Define key values below to add a new credential in ${formState.category}`
                  }
                </p>
              </div>

              <form onSubmit={editMode ? handleUpdateCredential : handleAddCredential} className="space-y-4" noValidate>
                {/* 1st field: Category (Readonly, Pre-selected) */}
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    1. Selected Category
                  </label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={formState.category}
                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-3 px-4 text-xs font-bold text-indigo-600 cursor-not-allowed focus:outline-none"
                  />
                  {formErrors.category && (
                    <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.category}</p>
                  )}
                </div>

                {/* 2nd field: Credential Name */}
                <div>
                  <label htmlFor="credentialName" className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    2. Credential Name *
                  </label>
                  <input
                    id="credentialName"
                    type="text"
                    required
                    placeholder="e.g. AWS Production Admin"
                    value={formState.credentialName}
                    onChange={(e) => handleInputChange("credentialName", e.target.value)}
                    className={`block w-full rounded-xl border bg-white py-2.5 px-4 text-xs text-slate-800 placeholder-slate-450 focus:border-indigo-500 focus:outline-none transition-all duration-200 ${formErrors.credentialName ? 'border-red-500 focus:border-red-500' : 'border-slate-250'}`}
                  />
                  {formErrors.credentialName && (
                    <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.credentialName}</p>
                  )}
                </div>

                {/* 3rd field: Username / Email */}
                <div>
                  <label htmlFor="username" className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    3. Username / Email *
                  </label>
                  <input
                    id="username"
                    type="text"
                    required
                    placeholder="e.g. administrator@company.com"
                    value={formState.username}
                    onChange={(e) => handleInputChange("username", e.target.value)}
                    className={`block w-full rounded-xl border bg-white py-2.5 px-4 text-xs text-slate-800 placeholder-slate-450 focus:border-indigo-500 focus:outline-none transition-all duration-200 ${formErrors.username ? 'border-red-550 focus:border-red-500' : 'border-slate-250'}`}
                  />
                  {formErrors.username && (
                    <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.username}</p>
                  )}
                </div>

                {/* 4th field: Password */}
                <div>
                  <label htmlFor="pass" className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    4. Password / Secret *
                  </label>
                  <div className="relative">
                    <input
                      id="pass"
                      type={passwordFieldType}
                      required
                      placeholder="••••••••••••"
                      value={formState.password}
                      onChange={(e) => handleInputChange("password", e.target.value)}
                      className={`block w-full rounded-xl border bg-white py-2.5 pl-4 pr-10 text-xs text-slate-800 placeholder-slate-450 focus:border-indigo-500 focus:outline-none transition-all duration-200 ${formErrors.password ? 'border-red-500 focus:border-red-500' : 'border-slate-250'}`}
                    />
                    <button
                      type="button"
                      onClick={() => setPasswordFieldType(prev => prev === "password" ? "text" : "password")}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-650 transition-colors cursor-pointer"
                    >
                      {passwordFieldType === "password" ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                  </div>
                  {formErrors.password && (
                    <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.password}</p>
                  )}
                  {formState.password && (
                    <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <span className="block text-[9px] text-slate-500 font-bold uppercase tracking-wider">Password Requirements:</span>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div className={`flex items-center gap-1.5 font-semibold ${hasMinLength ? "text-emerald-600" : "text-slate-500"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${hasMinLength ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`}></span>
                          At least 8 characters
                        </div>
                        <div className={`flex items-center gap-1.5 font-semibold ${hasUppercase ? "text-emerald-600" : "text-slate-500"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${hasUppercase ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`}></span>
                          At least one uppercase
                        </div>
                        <div className={`flex items-center gap-1.5 font-semibold ${hasLowercase ? "text-emerald-600" : "text-slate-500"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${hasLowercase ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`}></span>
                          At least one lowercase
                        </div>
                        <div className={`flex items-center gap-1.5 font-semibold ${hasNumber ? "text-emerald-600" : "text-slate-500"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${hasNumber ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`}></span>
                          At least one number
                        </div>
                        <div className={`flex items-center gap-1.5 font-semibold ${hasSpecialChar ? "text-emerald-600" : "text-slate-500"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${hasSpecialChar ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`}></span>
                          At least one symbol
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 5th field: URL */}
                <div>
                  <label htmlFor="url" className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    5. URL Link (Optional)
                  </label>
                  <input
                    id="url"
                    type="text"
                    placeholder="e.g. https://console.aws.amazon.com"
                    value={formState.url}
                    onChange={(e) => handleInputChange("url", e.target.value)}
                    className={`block w-full rounded-xl border bg-white py-2.5 px-4 text-xs text-slate-800 placeholder-slate-450 focus:border-indigo-500 focus:outline-none transition-all duration-200 ${formErrors.url ? 'border-red-500 focus:border-red-500' : 'border-slate-250'}`}
                  />
                  {formErrors.url && (
                    <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.url}</p>
                  )}
                </div>

                {/* Conditional Expiration Date Field for Domain & Hosting */}
                {["domain", "hosting"].includes(formState.category.toLowerCase()) && (
                  <div>
                    <label htmlFor="expiryDate" className="block text-[10px] font-semibold text-slate-550 uppercase tracking-wider mb-2">
                      Expiration Date *
                    </label>
                    <input
                      id="expiryDate"
                      type="date"
                      required
                      value={formState.expiryDate || ""}
                      onChange={(e) => handleInputChange("expiryDate", e.target.value)}
                      className={`block w-full rounded-xl border bg-white py-2.5 px-4 text-xs text-slate-800 placeholder-slate-450 focus:border-indigo-500 focus:outline-none transition-all duration-200 ${formErrors.expiryDate ? 'border-red-500 focus:border-red-500' : 'border-slate-250'}`}
                    />
                    {formErrors.expiryDate && (
                      <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.expiryDate}</p>
                    )}
                  </div>
                )}

                {/* 6th field: Notes */}
                <div>
                  <label htmlFor="notes" className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    6. Notes / Config Details (Optional)
                  </label>
                  <textarea
                    id="notes"
                    rows="3"
                    placeholder="Describe configuration properties or special setup logs..."
                    value={formState.notes}
                    onChange={(e) => handleInputChange("notes", e.target.value)}
                    className={`block w-full rounded-xl border bg-white py-2.5 px-4 text-xs text-slate-800 placeholder-slate-450 focus:border-indigo-500 focus:outline-none transition-all duration-200 resize-none ${formErrors.notes ? 'border-red-500 focus:border-red-500' : 'border-slate-250'}`}
                  ></textarea>
                  {formErrors.notes && (
                    <p className="mt-1 text-[11px] text-red-600 font-semibold">{formErrors.notes}</p>
                  )}
                </div>

                {/* Add / Update Trigger Action Buttons */}
                <div className="flex gap-3 pt-2">
                  {editMode && (
                    <button
                      type="button"
                      onClick={cancelEditMode}
                      className="flex-1 py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-all duration-200 cursor-pointer text-center"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={formLoading}
                    className={`flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-750 hover:from-indigo-700 hover:to-indigo-800 py-3 px-4 text-xs font-semibold text-black shadow-lg shadow-indigo-600/15 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:pointer-events-none`}
                  >
                    {formLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : editMode ? (
                      "Update Credential"
                    ) : (
                      "Add Credential"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

        </div>
      </main>

      {/* Two-step Email Change Modal */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="glass-panel w-full max-w-md rounded-2xl relative overflow-hidden transition-all duration-300 bg-white">
            {/* Top Accent Line */}
            <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500"></div>

            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Mail className="h-5 w-5 text-indigo-650" />
                Change Admin Email
              </h3>
              <button
                onClick={closeEmailModal}
                className="text-slate-400 hover:text-slate-650 transition-colors p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body / Flows */}
            <div className="p-6">
              
              {/* Errors in Modal */}
              {modalError && (
                <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-red-600 text-sm animate-shake">
                  <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                  <span className="font-semibold">{modalError}</span>
                </div>
              )}

              {/* Success in Modal */}
              {modalSuccess && (
                <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5 text-emerald-700 text-sm">
                  <CheckCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <span className="font-semibold">{modalSuccess}</span>
                </div>
              )}

              {/* Step 1: Input New Email Form */}
              {emailChangeStep === 1 && (
                <form onSubmit={handleEmailChangeSubmit} className="space-y-5">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Changing the email requires verifications. We will send a 6-digit confirmation passcode to the new email address to verify ownership.
                  </p>
                  <div>
                    <span className="block text-[10px] font-semibold text-slate-500 uppercase mb-2">Current Email</span>
                    <div className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-150 rounded-lg p-2.5 select-all">
                      {user?.email || "superadmin@yopmail.com"}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="newEmail" className="block text-[10px] font-semibold text-slate-550 mb-2 uppercase">
                      New Email Address
                    </label>
                    <input
                      id="newEmail"
                      type="email"
                      required
                      placeholder="enter.new.email@yopmail.com"
                      value={newEmail}
                      onChange={(e) => {
                        setNewEmail(e.target.value);
                        if (modalError) setModalError("");
                      }}
                      className="block w-full rounded-xl border border-slate-250 bg-white py-3 px-4 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:outline-none transition-all duration-200"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={modalLoading}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-650 hover:bg-indigo-700 py-3 px-4 text-xs font-semibold text-blue transition-all duration-200 cursor-pointer disabled:opacity-60"
                  >
                    {modalLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generating Change OTP...
                      </>
                    ) : (
                      "Send Verification Code"
                    )}
                  </button>
                </form>
              )}

              {/* Step 2: Verify OTP Form */}
              {emailChangeStep === 2 && (
                <form onSubmit={handleEmailVerifySubmit} className="space-y-6">
                  <div className="text-center">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Enter the 6-digit verification code sent to your new email:<br />
                      <span className="font-bold text-indigo-600">{newEmail}</span>
                    </p>
                  </div>
                  
                  <div className="flex justify-center gap-2">
                    {emailOtp.map((digit, index) => (
                      <input
                        key={index}
                        type="text"
                        maxLength="1"
                        ref={(el) => (otpRefs.current[index] = el)}
                        value={digit}
                        onChange={(e) => handleOtpChange(e.target, index)}
                        onKeyDown={(e) => handleOtpKeyDown(e, index)}
                        className="w-10 h-12 text-center text-lg font-bold text-slate-800 bg-white border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none transition-all duration-200"
                      />
                    ))}
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setEmailChangeStep(1)}
                      disabled={modalLoading}
                      className="flex-1 py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-500 hover:text-slate-700 transition-all duration-200 cursor-pointer text-center"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={modalLoading}
                      className="flex-2 flex items-center justify-center gap-1.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 py-3 px-4 text-xs font-semibold text-black transition-all duration-200 cursor-pointer disabled:opacity-60"
                    >
                      {modalLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verifying...
                        </>
                      ) : (
                        "Confirm Change"
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* Step 3: Success Screen */}
              {emailChangeStep === 3 && (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <div className="h-14 w-14 rounded-full bg-emerald-50 border border-emerald-150 flex items-center justify-center text-emerald-600 mb-4 animate-bounce">
                    <CheckCircle className="h-8 w-8" />
                  </div>
                  <h4 className="text-base font-bold text-slate-800">Email Address Changed</h4>
                  <p className="mt-2 text-xs text-slate-500">
                    Your login credentials have been successfully updated to:<br />
                    <span className="font-semibold text-slate-700">{newEmail.toLowerCase()}</span>
                  </p>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* Expired/Expiring Credentials Alert Popup Modal */}
      {isExpiredPopupOpen && (() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const hasExpired = expiredCredentialsList.some(cred => cred.expiryDate && new Date(cred.expiryDate) < today);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-fade-in">
            <div className="glass-panel w-full max-w-lg rounded-2xl relative overflow-hidden transition-all duration-300 shadow-xl bg-white">
              {/* Top Alert Accent Line */}
              <div className={`absolute top-0 inset-x-0 h-[4px] ${hasExpired ? "bg-red-500" : "bg-amber-500"}`}></div>

              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-slate-100">
                <h3 className={`text-lg font-bold flex items-center gap-2 ${hasExpired ? "text-red-600" : "text-amber-700"}`}>
                  <ShieldAlert className={`h-5.5 w-5.5 ${hasExpired ? "text-red-500" : "text-amber-500"}`} />
                  {hasExpired ? "Security Alert: Expired / Expiring Credentials" : "Security Warning: Credentials Expiring Soon"}
                </h3>
                <button
                  onClick={() => setIsExpiredPopupOpen(false)}
                  className="text-slate-400 hover:text-slate-650 transition-colors p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                <p className="text-xs text-slate-650 leading-relaxed font-semibold">
                  The following domain and hosting vault records have expired or will expire within 7 days. Please renew or update them immediately.
                </p>
                <div className="space-y-3">
                  {expiredCredentialsList.map((cred) => {
                    const id = cred._id || cred.id || cred.CredentialId;
                    const expDate = new Date(cred.expiryDate);
                    const isExpiredItem = expDate < today;
                    const expiryDateString = expDate.toLocaleDateString("en-US", { year: 'numeric', month: 'short', day: 'numeric' });

                    return (
                      <div key={id} className={`border rounded-xl p-3.5 flex flex-col justify-between gap-3 ${
                        isExpiredItem 
                          ? "border-red-150 bg-red-50/30" 
                          : "border-amber-150 bg-amber-50/30"
                      }`}>
                        <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold border uppercase ${
                                isExpiredItem 
                                  ? "bg-red-50 border-red-100 text-red-600" 
                                  : "bg-amber-50 border-amber-100 text-amber-700"
                              }`}>
                                {cred.category || "credential"}
                              </span>
                              <h4 className="text-xs font-bold text-slate-800">{cred.name}</h4>
                            </div>
                            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed font-medium">
                              {isExpiredItem 
                                ? `This specific credential has expired on ${expiryDateString}.`
                                : `This specific credential will expire within 7 days on ${expiryDateString}.`
                              }
                            </p>
                          </div>
                          <div className="text-left sm:text-right text-xs shrink-0 bg-white/70 py-1.5 px-3 rounded-lg border border-slate-100">
                            <span className="block text-[9px] text-slate-500 font-semibold uppercase tracking-wider">
                              {isExpiredItem ? "Expired On" : "Expires On"}
                            </span>
                            <span className={`font-semibold ${isExpiredItem ? "text-red-600" : "text-amber-700"}`}>
                              {expiryDateString}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => setIsExpiredPopupOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white transition-all cursor-pointer"
                >
                  Dismiss Alert
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

