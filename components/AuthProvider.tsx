"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { login as apiLogin, logout as apiLogout, isAuthenticated, isAdminToken, decodeToken } from "@/lib/admin";
import { getToken, setToken, clearToken } from "@/lib/api";
import { TOKEN_KEY } from "@/lib/config";

const AUTH_CHANNEL_NAME = "sultan_admin_auth";

export interface SubAdminPermissions {
  can_add_result: boolean;
  can_update_result: boolean;
  can_delete_result: boolean;
  show_commission: boolean;
  show_overview: boolean;
  show_bid_data: boolean;
  show_result: boolean;
  show_agent_report: boolean;
  can_approve_deposit: boolean;
  can_approve_withdrawal: boolean;
  can_manage_users: boolean;
  show_markets: boolean;
  show_starline: boolean;
  show_jackpot: boolean;
  show_support: boolean;
  show_settings: boolean;
  show_deposits: boolean;
  show_withdrawals: boolean;
  show_bids: boolean;
  show_starline_bids: boolean;
  show_jackpot_bids: boolean;
  show_realspinpro: boolean;
  show_andar_bahar: boolean;
  show_funtarget: boolean;
  [key: string]: boolean;
}

const DEFAULT_PERMISSIONS: SubAdminPermissions = {
  show_bid_data: true,
  show_starline_bids: true,
  show_starline: true,
  show_jackpot_bids: true,
  show_jackpot: true,
  show_realspinpro: false,
  show_andar_bahar: false,
  show_funtarget: false,
  can_add_result: false,
  can_update_result: false,
  can_delete_result: false,
  show_result: false,
  show_commission: false,
  show_overview: false,
  show_agent_report: false,
  can_approve_deposit: false,
  can_approve_withdrawal: false,
  can_manage_users: false,
  show_markets: false,
  show_settings: false,
  show_deposits: false,
  show_withdrawals: false,
  show_bids: false,
  show_support: false,
};

interface AuthContextValue {
  authenticated: boolean;
  loading: boolean;
  username: string | null;
  role: "admin" | "subadmin";
  isSubAdmin: boolean;
  assignedUserIds: string[];
  permissions: SubAdminPermissions;
  hasPermission: (key: string) => boolean;
  login: (credential: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState<string | null>(null);
  const [role, setRole] = useState<"admin" | "subadmin">("admin");
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<SubAdminPermissions>(DEFAULT_PERMISSIONS);

  const applyTokenPayload = useCallback((payload: any) => {
    if (!payload) return;
    const isSub = payload.role === "subadmin" || (typeof payload.sub === "string" && payload.sub.startsWith("subadmin:"));
    setRole(isSub ? "subadmin" : "admin");

    if (payload.assigned_user_ids) {
      const ids = String(payload.assigned_user_ids).split(",").map((s) => s.trim()).filter(Boolean);
      setAssignedUserIds(ids);
    } else {
      setAssignedUserIds([]);
    }

    if (isSub) {
      const parsedPerms: SubAdminPermissions = {
        show_bid_data: payload.show_bid_data ?? true,
        show_starline_bids: payload.show_starline_bids ?? true,
        show_starline: payload.show_starline ?? true,
        show_jackpot_bids: payload.show_jackpot_bids ?? true,
        show_jackpot: payload.show_jackpot ?? true,
        can_add_result: payload.can_add_result ?? false,
        can_update_result: payload.can_update_result ?? false,
        can_delete_result: payload.can_delete_result ?? false,
        show_commission: payload.show_commission ?? false,
        show_overview: payload.show_overview ?? false,
        show_result: payload.show_result ?? false,
        show_agent_report: payload.show_agent_report ?? false,
        can_approve_deposit: payload.can_approve_deposit ?? false,
        can_approve_withdrawal: payload.can_approve_withdrawal ?? false,
        can_manage_users: payload.can_manage_users ?? false,
        show_markets: payload.show_markets ?? false,
        show_support: payload.show_support ?? false,
        show_settings: payload.show_settings ?? false,
        show_deposits: payload.show_deposits ?? false,
        show_withdrawals: payload.show_withdrawals ?? false,
        show_bids: payload.show_bids ?? false,
        show_realspinpro: payload.show_realspinpro ?? false,
        show_andar_bahar: payload.show_andar_bahar ?? false,
        show_funtarget: payload.show_funtarget ?? false,
      };
      setPermissions(parsedPerms);
    } else {
      // Super admin has all permissions
      setPermissions({
        can_add_result: true,
        can_update_result: true,
        can_delete_result: true,
        show_commission: true,
        show_overview: true,
        show_bid_data: true,
        show_result: true,
        show_agent_report: true,
        can_approve_deposit: true,
        can_approve_withdrawal: true,
        can_manage_users: true,
        show_markets: true,
        show_starline: true,
        show_jackpot: true,
        show_support: true,
        show_settings: true,
        show_deposits: true,
        show_withdrawals: true,
        show_bids: true,
        show_starline_bids: true,
        show_jackpot_bids: true,
        show_realspinpro: true,
        show_andar_bahar: true,
        show_funtarget: true,
      });
    }
  }, []);

  const hydrateFromToken = useCallback(
    (explicitToken?: string, explicitUser?: string | null) => {
      try {
        const token = explicitToken || getToken() || "";
        const payload = decodeToken(token);
        applyTokenPayload(payload);

        const storedUser =
          explicitUser ??
          (typeof window !== "undefined"
            ? window.localStorage.getItem("admin_display_user") ||
              window.sessionStorage.getItem("admin_display_user")
            : null);
        if (storedUser) {
          setUsername(storedUser);
        } else if (payload) {
          setUsername(
            payload.username === "admin"
              ? "OurAdmin_777"
              : payload.username || payload.full_name || "OurAdmin_777"
          );
        } else {
          setUsername("OurAdmin_777");
        }
      } catch {
        setUsername("OurAdmin_777");
      }
      setAuthenticated(true);
    },
    [applyTokenPayload]
  );

  useEffect(() => {
    let active = true;
    const channel =
      typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(AUTH_CHANNEL_NAME)
        : null;

    const resetUnauthenticated = () => {
      setAuthenticated(false);
      setUsername(null);
      setRole("admin");
      setAssignedUserIds([]);
    };

    const syncTimerRef: { id: ReturnType<typeof setTimeout> | null } = { id: null };

    const handleChannelMessage = (event: MessageEvent) => {
      if (!active) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === "REQUEST_SESSION") {
        if (isAuthenticated()) {
          const currentToken = getToken();
          if (currentToken) {
            const displayUser =
              window.localStorage.getItem("admin_display_user") ||
              window.sessionStorage.getItem("admin_display_user");
            const remembered = Boolean(window.localStorage.getItem(TOKEN_KEY));
            channel?.postMessage({
              type: "SESSION_SYNC",
              token: currentToken,
              displayUser,
              remember: remembered,
            });
          }
        }
        return;
      }

      if (data.type === "SESSION_SYNC" && data.token && isAdminToken(data.token)) {
        if (syncTimerRef.id) {
          clearTimeout(syncTimerRef.id);
          syncTimerRef.id = null;
        }
        const remembered = Boolean(data.remember);
        setToken(data.token, remembered);
        if (data.displayUser) {
          if (remembered) {
            window.localStorage.setItem("admin_display_user", data.displayUser);
          } else {
            window.sessionStorage.setItem("admin_display_user", data.displayUser);
          }
        }
        hydrateFromToken(data.token, data.displayUser || null);
        setLoading(false);
        return;
      }

      if (data.type === "LOGOUT") {
        clearToken();
        window.localStorage.removeItem("admin_display_user");
        window.sessionStorage.removeItem("admin_display_user");
        resetUnauthenticated();
        setLoading(false);
      }
    };

    if (channel) {
      channel.onmessage = handleChannelMessage;
    }

    const handleStorage = (e: StorageEvent) => {
      if (!active || e.key !== TOKEN_KEY) return;
      if (isAuthenticated()) {
        hydrateFromToken();
      } else if (!getToken()) {
        resetUnauthenticated();
      }
    };
    window.addEventListener("storage", handleStorage);

    if (isAuthenticated()) {
      hydrateFromToken();
      setLoading(false);
    } else if (channel) {
      // New tab (e.g. Support Chat) may lack sessionStorage — ask open tabs before redirecting
      channel.postMessage({ type: "REQUEST_SESSION" });
      syncTimerRef.id = setTimeout(() => {
        if (!active) return;
        if (!isAuthenticated()) {
          resetUnauthenticated();
        } else {
          hydrateFromToken();
        }
        setLoading(false);
      }, 250);
    } else {
      resetUnauthenticated();
      setLoading(false);
    }

    return () => {
      active = false;
      if (syncTimerRef.id) clearTimeout(syncTimerRef.id);
      window.removeEventListener("storage", handleStorage);
      channel?.close();
    };
  }, [hydrateFromToken]);

  async function login(credential: string, password: string, remember: boolean = true) {
    await apiLogin(credential, password, remember);
    if (typeof window !== "undefined") {
      if (remember) {
        window.localStorage.setItem("admin_display_user", credential);
      } else {
        window.sessionStorage.setItem("admin_display_user", credential);
      }
    }
    const token = getToken() || "";
    hydrateFromToken(token, credential);
    if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
      try {
        const ch = new BroadcastChannel(AUTH_CHANNEL_NAME);
        ch.postMessage({ type: "SESSION_SYNC", token, displayUser: credential, remember });
        ch.close();
      } catch {
        /* ignore */
      }
    }
  }

  function logout() {
    apiLogout();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("admin_display_user");
      window.sessionStorage.removeItem("admin_display_user");
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const ch = new BroadcastChannel(AUTH_CHANNEL_NAME);
          ch.postMessage({ type: "LOGOUT" });
          ch.close();
        } catch {
          /* ignore */
        }
      }
    }
    setAuthenticated(false);
    setUsername(null);
    setRole("admin");
    setAssignedUserIds([]);
    window.location.href = "/login";
  }

  const isSubAdmin = role === "subadmin";

  const hasPermission = (key: string): boolean => {
    if (!isSubAdmin) return true; // Super admin has full access
    return permissions[key] ?? false;
  };

  return (
    <AuthContext.Provider
      value={{
        authenticated,
        loading,
        username,
        role,
        isSubAdmin,
        assignedUserIds,
        permissions,
        hasPermission,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
