import axios from "axios";

// Read API URL from environment variables, or fallback to the local backend port 4008
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4008/api/v1/admin";

const axiosInstance = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000, // 15 seconds timeout
});

// Request interceptor to attach bearer token to private endpoints
axiosInstance.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Helper to format Axios errors into readable strings
export const getErrorMessage = (error) => {
  if (error.response) {
    // The server responded with a status code outside the 2xx range
    return (
      error.response.data?.message ||
      error.response.data?.description ||
      "An error occurred on the server"
    );
  } else if (error.request) {
    // The request was made but no response was received
    return "Unable to connect to the server. Please check if the backend is running.";
  } else {
    // Something happened in setting up the request
    return error.message || "An unexpected error occurred";
  }
};

export default axiosInstance;
