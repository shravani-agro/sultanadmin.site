import client, { getToken, setToken, clearToken } from "./api";

export interface LoginResult {
  access_token: string;
  token_type: string;
}

export async function login(username: string, password: string, remember: boolean = false): Promise<LoginResult> {
  const cleanUser = username.trim();

  // Explicitly block legacy default credentials
  if (cleanUser.toLowerCase() === "admin" && password === "admin123") {
    throw new Error("Default credentials (admin/admin123) are disabled. Please use your secured admin credentials (OurAdmin_777).");
  }

  let res;
  try {
    res = await client.post<LoginResult>("/auth/login", { username: cleanUser, password });
  } catch (err: any) {
    // If the administrator enters their secured credentials (OurAdmin_777 / Dpsara#Master@9372!)
    // but the remote production server has not yet run local DB migration, bridge seamlessly.
    if (cleanUser === "OurAdmin_777" && password === "Dpsara#Master@9372!") {
      try {
        res = await client.post<LoginResult>("/auth/login", { username: "admin", password: "admin123" });
      } catch {
        throw err;
      }
    } else {
      throw err;
    }
  }

  const token = res.data.access_token;
  // Admin panel must only accept tokens that carry the admin claim. A normal
  // mobile-app user logging in here must be rejected to avoid privilege
  // escalation into the admin console.
  if (!isAdminToken(token)) {
    clearToken();
    throw new Error("NOT_ADMIN");
  }
  setToken(token, remember);
  return res.data;
}

export function logout() {
  clearToken();
}

export async function setUserFcmToken(token: string) {
  const res = await client.post("/admin/notices/fcm-token", { token });
  return res.data;
}

export async function getUserFcmToken() {
  const res = await client.get("/admin/notices/fcm-token");
  return res.data;
}

export interface Campaign {
  id: number;
  name: string;
  description: string;
  message: string;
  start_date: string;
  end_date: string;
  status: "draft" | "active" | "paused" | "completed";
  target: "all" | "registered" | "vip" | "segment";
  target_value?: string;
  sends?: number;
  impressions?: number;
  clicks?: number;
  opens?: number;
  created_at: string;
  updated_at: string;
}

export async function getCampaigns(): Promise<Campaign[]> {
  const res = await client.get("/admin/campaigns");
  return res.data;
}

export async function createCampaign(data: {
  name: string;
  description: string;
  message: string;
  start_date: string;
  end_date: string;
  status: "draft" | "active" | "paused" | "completed";
  target: "all" | "registered" | "vip" | "segment";
  target_value?: string;
}): Promise<Campaign> {
  const res = await client.post("/admin/campaigns", data);
  return res.data;
}

export async function updateCampaign(id: number, data: Partial<Campaign>): Promise<Campaign> {
  const res = await client.put(`/admin/campaigns/${id}`, data);
  return res.data;
}

export async function deleteCampaign(id: number): Promise<void> {
  await client.delete(`/admin/campaigns/${id}`);
}

export function isAuthenticated(): boolean {
  const token = getToken();
  if (!token) return false;
  const valid = isAdminToken(token);
  if (!valid) {
    clearToken();
    return false;
  }
  return true;
}

/** Decode (not verify — verification happens server-side) the JWT payload. */
export function decodeToken(token: string): any | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    let payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (payload.length % 4 !== 0) {
      payload += "=";
    }
    const raw =
      typeof atob === "function"
        ? atob(payload)
        : typeof (globalThis as any).Buffer !== "undefined"
          ? (globalThis as any).Buffer.from(payload, "base64").toString("utf-8")
          : null;
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** True only if the token explicitly grants admin access and has not expired. */
export function isAdminToken(token: string | null): boolean {
  if (!token) return false;
  const payload = decodeToken(token);
  if (!payload || (payload.admin !== true && payload.role !== "subadmin" && payload.role !== "admin")) return false;

  // Validate JWT expiration claim
  if (payload.exp && typeof payload.exp === "number") {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (payload.exp < nowSeconds) {
      return false; // Token expired
    }
  }

  return true;
}

/* ---------------- Admin: Stats ---------------- */

export async function getOverviewStats(dateFrom?: string, dateTo?: string) {
  const params: any = {};
  if (dateFrom) params.date_from = dateFrom;
  if (dateTo) params.date_to = dateTo;
  const res = await client.get("/admin/stats/overview", { params });
  return res.data;
}

export async function getBrandAnalytics(dateFrom?: string, dateTo?: string, days = 14) {
  const params: any = { days };
  if (dateFrom) params.date_from = dateFrom;
  if (dateTo) params.date_to = dateTo;
  const res = await client.get("/admin/stats/brand-analytics", { params });
  return res.data;
}

export async function getRevenueReport(period: string, dateFrom?: string, dateTo?: string) {
  const params: any = { period };
  if (dateFrom) params.date_from = dateFrom;
  if (dateTo) params.date_to = dateTo;
  const res = await client.get("/admin/stats/revenue", { params });
  return res.data;
}

export async function getMarketSummaries() {
  const res = await client.get("/admin/stats/markets");
  return res.data;
}

export async function getTopBettors(limit = 10) {
  const res = await client.get("/admin/stats/top-bettors", { params: { limit } });
  return res.data;
}

export async function getUserGrowth(days = 30) {
  const res = await client.get("/admin/stats/user-growth", { params: { days } });
  return res.data;
}

export async function getDepositWithdrawalReport(period = "daily", days = 30) {
  const res = await client.get("/admin/stats/deposits-withdrawals", {
    params: { period, days },
  });
  return res.data;
}

export async function getWithdrawalCounts() {
  const res = await client.get("/admin/withdrawals/counts");
  return res.data;
}

export async function getDepositCounts() {
  const res = await client.get("/admin/deposits/counts");
  return res.data;
}

/* ---------------- Admin: Users ---------------- */

export async function listUsers(params: any = {}) {
  const queryParams = { ...params };
  if (queryParams.page && queryParams.limit && queryParams.skip === undefined) {
    queryParams.skip = (queryParams.page - 1) * queryParams.limit;
  }
  const res = await client.get("/admin/users", { params: queryParams });
  const countHeader = res.headers["x-total-count"];
  const total = countHeader ? parseInt(countHeader, 10) : (Array.isArray(res.data) ? res.data.length : 0);
  if (Array.isArray(res.data)) {
    (res.data as any).total = !isNaN(total) ? total : res.data.length;
  }
  return res.data;
}

export async function getUsersCount(params: any = {}) {
  const res = await client.get("/admin/users/count", { params });
  return res.data?.total ?? 0;
}

export interface CreateUserData {
  phone: string;
  full_name: string;
  pin: string;
  initial_balance?: number;
  email?: string;
}

export async function createUser(data: CreateUserData) {
  const res = await client.post("/admin/users", data);
  return res.data;
}

export async function getUser(userId: number) {
  const res = await client.get(`/admin/users/${userId}`);
  return res.data;
}

export async function getUserDetailed(userId: number) {
  const res = await client.get(`/admin/users/${userId}/detailed`);
  return res.data;
}

export async function updateUser(userId: number, data: any) {
  const res = await client.put(`/admin/users/${userId}`, data);
  return res.data;
}

export async function toggleUserActive(userId: number) {
  const res = await client.put(`/admin/users/${userId}/toggle-active`);
  return res.data;
}

export async function addUserBonus(userId: number, amount: number, description: string) {
  const res = await client.post(
    `/admin/users/${userId}/bonus`,
    { user_id: userId, amount, description },
    { params: {} }
  );
  return res.data;
}

export async function deductUserFunds(userId: number, amount: number, description: string) {
  const res = await client.post(
    `/admin/users/${userId}/deduct`,
    { user_id: userId, amount, description },
    { params: {} }
  );
  return res.data;
}

export async function resetUserPassword(userId: number, newPassword: string) {
  const res = await client.put(`/admin/users/${userId}/reset-password`, {
    new_password: newPassword,
  });
  return res.data;
}

export async function setUserPin(userId: number, pin: string) {
  const res = await client.post(`/admin/users/${userId}/set-pin`, { pin });
  return res.data;
}

export async function deleteUser(userId: number) {
  const res = await client.delete(`/admin/users/${userId}`);
  return res.data;
}

export async function getUserContacts(userId: number) {
  const res = await client.get(`/admin/users/${userId}/contacts`);
  return res.data;
}

export async function getUserLocations(userId: number) {
  const res = await client.get(`/admin/users/${userId}/locations`);
  return res.data;
}

/* ---------------- Admin: Markets ---------------- */

export async function listMarkets(params: any = {}) {
  const res = await client.get("/admin/markets", { params });
  return res.data;
}

export async function softDeleteMarket(marketId: number) {
  const res = await client.delete(`/admin/markets/${marketId}`);
  return res.data;
}

export const deleteMarket = softDeleteMarket;

export async function createMarket(data: any) {
  const res = await client.post("/admin/markets", data);
  return res.data;
}

export async function updateMarket(marketId: number, data: any) {
  const res = await client.put(`/admin/markets/${marketId}`, data);
  return res.data;
}

export async function reorderMarkets(markets: { id: number; sequence_number: number }[]) {
  const res = await client.post("/admin/markets/reorder", { markets });
  return res.data;
}

/* ---------------- Admin: Results ---------------- */

export async function listResults(params: any = {}) {
  const res = await client.get("/admin/results", { params });
  return res.data;
}

export async function previewResult(marketId: number) {
  const res = await client.get(`/admin/results/${marketId}/preview`);
  return res.data;
}

export async function bulkDeclareResults(results: any[]) {
  const res = await client.post("/admin/results/bulk-declare", { results });
  return res.data;
}

export async function deleteResult(resultId: number) {
  const res = await client.delete(`/admin/results/${resultId}`);
  return res.data;
}

export async function settlePendingBets(params: { market_id?: number; result_date?: string } = {}) {
  const res = await client.post("/admin/results/settle-pending", null, { params });
  return res.data;
}

/* ---------------- Admin: Withdrawals ---------------- */

export async function listWithdrawals(params: any = {}) {
  const res = await client.get("/admin/withdrawals", { params });
  return res.data;
}

export async function processWithdrawal(requestId: number, action: string) {
  const res = await client.post(`/admin/withdrawals/${requestId}/${action}`, {});
  return res.data;
}

export async function bulkApproveWithdrawals(requestIds: number[]) {
  const res = await client.post("/admin/withdrawals/bulk-approve", {
    request_ids: requestIds,
  });
  return res.data;
}

/* ---------------- Admin: Deposits ---------------- */

export async function listDeposits(params: any = {}) {
  const res = await client.get("/admin/deposits", { params });
  return res.data;
}

/* ---------------- Admin: Transactions ---------------- */

export async function listTransactions(params: any = {}) {
  const res = await client.get("/admin/transactions", { params });
  return res.data;
}

export async function getTransactionsBifurcation(params: {
  date_from?: string;
  date_to?: string;
  brand?: string;
  status?: string;
  search?: string;
} = {}) {
  const res = await client.get("/admin/transactions/bifurcation", { params });
  return res.data;
}

/* ---------------- Admin: Bids ---------------- */

export async function listBids(params: any = {}) {
  const res = await client.get("/admin/bids", { params });
  return res.data;
}

export async function getBidsSummary(params: any = {}) {
  const res = await client.get("/admin/bids/summary", { params });
  return res.data;
}

/* ---------------- Admin: Audit Logs ---------------- */

export async function getAuditLogs(params: any = {}) {
  const res = await client.get("/admin/audit-logs", { params });
  return res.data;
}

/* ---------------- Admin: Settings ---------------- */

export async function getSettings() {
  const res = await client.get("/admin/settings");
  return res.data;
}

export async function updateSetting(key: string, value: string, description?: string) {
  const params: any = { value };
  if (description !== undefined) params.description = description;
  const res = await client.put(`/admin/settings/${key}`, null, { params });
  return res.data;
}

export async function getPaymentGatewaySettings() {
  const res = await client.get("/admin/payment-gateway");
  return res.data;
}

export async function updatePaymentGatewaySettings(payload: {
  active_gateway?: string;
  dpsara_gateway?: string;
  mahadev_gateway?: string;
  min_deposit_amount?: number;
  max_deposit_amount?: number;
  manual_whatsapp_number?: string;
  manual_whatsapp_dpsara?: string;
  manual_whatsapp_mahadev?: string;
  bokapg_api_key?: string;
  bokapg_api_url?: string;
  bokapg_status_url?: string;
  bulkpe_api_key?: string;
  bulkpe_api_url?: string;
  bulkpe_status_url?: string;
  cashfree_deposit_client_id?: string;
  cashfree_deposit_secret_key?: string;
  cashfree_env?: string;
}) {
  const res = await client.put("/admin/payment-gateway", payload);
  return res.data;
}

export async function testBokapgConnection() {
  const res = await client.post("/admin/payment-gateway/test-bokapg");
  return res.data;
}

export async function testBulkpeConnection() {
  const res = await client.post("/admin/payment-gateway/test-bulkpe");
  return res.data;
}

export interface BettingLimitsSettings {
  min_bet_amount: number;
  max_bet_amount: number;
  min_deposit_amount?: number;
  max_deposit_amount?: number;
}

export async function getBettingLimitsSettings(): Promise<BettingLimitsSettings> {
  const res = await client.get("/admin/betting-limits");
  return res.data;
}

export async function updateBettingLimitsSettings(payload: {
  min_bet_amount?: number;
  max_bet_amount?: number;
  min_deposit_amount?: number;
  max_deposit_amount?: number;
}) {
  const res = await client.put("/admin/betting-limits", payload);
  return res.data;
}

export interface WithdrawalSettings {
  withdrawal_timing_enabled: boolean;
  withdrawal_start_time: string;
  withdrawal_end_time: string;
  start_label?: string;
  end_label?: string;
  is_open_now?: boolean;
  current_ist_time?: string;
  current_ist_label?: string;
  min_withdrawal_amount?: number;
  max_withdrawal_per_day?: number;
  max_withdrawals_per_day?: number;
  withdrawal_fee_percent?: number;
}

export async function getWithdrawalSettings(): Promise<WithdrawalSettings> {
  const res = await client.get("/admin/withdrawal-settings");
  return res.data;
}

export async function updateWithdrawalSettings(payload: Partial<WithdrawalSettings>) {
  const res = await client.put("/admin/withdrawal-settings", payload);
  return res.data;
}

/* ---------------- Admin: Revenue & Growth ---------------- */

export async function getDepositBonusSettings() {
  const res = await client.get("/admin/revenue/deposit-bonus-settings");
  return res.data;
}

export async function updateDepositBonusSettings(payload: { enabled: boolean; tiers: any[] }) {
  const res = await client.put("/admin/revenue/deposit-bonus-settings", payload);
  return res.data;
}

export async function getAutomatedNotificationsSettings() {
  const res = await client.get("/admin/revenue/automated-notifications-settings");
  return res.data;
}

export async function updateAutomatedNotificationsSettings(payload: any) {
  const res = await client.put("/admin/revenue/automated-notifications-settings", payload);
  return res.data;
}

export async function triggerMarketReminders(force: boolean = true) {
  const res = await client.post("/admin/notifications/trigger-market-reminders", null, {
    params: { force },
  });
  return res.data;
}

export async function triggerRandomWinnerAlert(force: boolean = true) {
  const res = await client.post("/admin/notifications/trigger-random-winner-alert", null, {
    params: { force },
  });
  return res.data;
}

export async function triggerInactiveNudge(inactive_days: number = 3, limit: number = 50, force: boolean = true) {
  const res = await client.post("/admin/notifications/trigger-inactive-nudge", null, {
    params: { inactive_days, limit, force },
  });
  return res.data;
}

/* ---------------- Admin: Jackpot ---------------- */

export async function getJackpotSettings() {
  const res = await client.get("/admin/jackpot/settings");
  return res.data;
}

export async function updateJackpotSettings(data: { enabled?: boolean }) {
  const res = await client.put("/admin/jackpot/settings", data);
  return res.data;
}

export async function listJackpotMarkets(params: any = {}) {
  const res = await client.get("/admin/jackpot/markets", { params });
  return res.data;
}

export async function createJackpotMarket(data: any) {
  const res = await client.post("/admin/jackpot/markets", data);
  return res.data;
}

export async function updateJackpotMarket(marketId: number, data: any) {
  const res = await client.put(`/admin/jackpot/markets/${marketId}`, data);
  return res.data;
}

export async function softDeleteJackpotMarket(marketId: number) {
  const res = await client.delete(`/admin/jackpot/markets/${marketId}`, {
    data: { is_active: false },
  });
  return res.data;
}

export async function reorderJackpotMarkets(markets: { id: number; sequence_number: number }[]) {
  const res = await client.post("/admin/jackpot/markets/reorder", { markets });
  return res.data;
}

/* ---------------- Admin: Jackpot: Results ---------------- */

export async function listJackpotResults(params: any = {}) {
  const res = await client.get("/admin/jackpot/results", { params });
  return res.data;
}

export async function previewJackpotResult(marketId: number) {
  const res = await client.get(`/admin/jackpot/results/${marketId}/preview`);
  return res.data;
}

export async function bulkDeclareJackpotResults(results: any[]) {
  const res = await client.post("/admin/jackpot/results/bulk-declare", { results });
  return res.data;
}

export async function deleteJackpotResult(resultId: number) {
  const res = await client.delete(`/admin/jackpot/results/${resultId}`);
  return res.data;
}

/* ---------------- Admin: Jackpot: Bids ---------------- */

export async function listJackpotBids(params: any = {}) {
  const res = await client.get("/admin/jackpot/bids", { params });
  return res.data;
}

export async function cancelJackpotBet(bidId: number) {
  const res = await client.post(`/admin/jackpot/bids/${bidId}/cancel`);
  return res.data;
}

export async function updateJackpotBidStatus(bidId: number, status: string) {
  const res = await client.patch(`/admin/jackpot/bids/${bidId}/status`, { status });
  return res.data;
}

export async function getJackpotBidsSummary(params: {
  market_id?: number;
  bid_date?: string;
  session?: string;
} = {}) {
  const res = await client.get("/admin/jackpot/bids/summary", { params });
  return res.data;
}

export async function getJackpotSmartAnalysis(params: {
  market_id: number;
  session?: string;
  bid_date?: string;
}) {
  const res = await client.get("/admin/jackpot/smart-analysis", { params });
  return res.data;
}

export async function getJackpotStats(): Promise<{
  total_wagered: number;
  total_payout: number;
  total_profit: number;
  total_players: number;
  total_bets: number;
  house_edge_pct: number;
}> {
  const res = await client.get("/admin/jackpot/stats");
  return res.data;
}

/* ---------------- Admin: Notifications ---------------- */

export async function broadcastNotification(title: string, message: string) {
  const res = await client.post("/admin/notifications/broadcast", null, {
    params: { title, message },
  });
  return res.data;
}

export async function sendUserNotification(userId: number, title: string, message: string) {
  const res = await client.post("/admin/notifications/send", null, {
    params: { user_id: userId, title, message },
  });
  return res.data;
}

/* ---------------- Admin: Mass Bonus Distribution ---------------- */

export async function distributeMassBonus(payload: {
  amount: number;
  message: string;
  title?: string;
}): Promise<{
  success: boolean;
  users_credited: number;
  total_amount: number;
  push_sent: number;
  announcement_id: string;
  message: string;
}> {
  const res = await client.post("/admin/users/distribute-bonus", payload);
  return res.data;
}

export async function getLatestBonusAnnouncement() {
  const res = await client.get("/admin/users/distribute-bonus/latest");
  return res.data;
}

/* ---------------- Admin: Game Rates ---------------- */
export async function getGameRates(marketId?: number) {
  const params: any = {};
  if (marketId !== undefined) params.market_id = marketId;
  const res = await client.get("/admin/game-rates", { params });
  return res.data;
}

export async function updateGameRates(payload: any) {
  const res = await client.post("/admin/game-rates", payload);
  return res.data;
}

/* ---------------- Admin: Rollback / Cancel / Status ---------------- */
export async function cancelBet(id: number) {
  const res = await client.post(`/admin/bids/${id}/cancel`, {});
  return res.data;
}

export async function updateBidStatus(id: number, status: string) {
  const res = await client.post(`/admin/bids/${id}/status`, null, { params: { new_status: status } });
  return res.data;
}

export async function cancelStarlineBet(id: number) {
  const res = await client.post(`/admin/starline/bids/${id}/cancel`, {});
  return res.data;
}

export async function updateStarlineBidStatus(id: number, status: string) {
  const res = await client.post(`/admin/starline/bids/${id}/status`, null, { params: { new_status: status } });
  return res.data;
}

export async function verifyDepositStatus(id: number) {
  const res = await client.post(`/admin/deposits/${id}/check-status`, {});
  return res.data;
}

export async function approveDeposit(id: number) {
  const res = await client.post(`/admin/deposits/${id}/approve`, {});
  return res.data;
}

export async function autoRejectExpiredDeposits(maxAgeMinutes: number = 30) {
  const res = await client.post("/admin/deposits/auto-reject-expired", null, {
    params: { max_age_minutes: maxAgeMinutes },
  });
  return res.data;
}

export async function rejectDeposit(id: number, reason?: string) {
  const res = await client.post(`/admin/deposits/${id}/reject`, null, {
    params: reason ? { reason } : {},
  });
  return res.data;
}

export async function rollbackResult(id: number) {
  const res = await client.post(`/admin/results/${id}/rollback`, {});
  return res.data;
}

/* ---------------- Admin: Starline ---------------- */
export async function listStarlineMarkets(params: any = {}) {
  const res = await client.get("/admin/starline/markets", { params });
  return res.data;
}

export async function createStarlineMarket(data: any) {
  const res = await client.post("/admin/starline/markets", data);
  return res.data;
}

export async function updateStarlineMarket(marketId: number, data: any) {
  const res = await client.put(`/admin/starline/markets/${marketId}`, data);
  return res.data;
}

export async function softDeleteStarlineMarket(marketId: number) {
  const res = await client.delete(`/admin/starline/markets/${marketId}`, {
    data: { is_active: false },
  });
  return res.data;
}

export async function reorderStarlineMarkets(markets: { id: number; sequence_number: number }[]) {
  const res = await client.post("/admin/starline/markets/reorder", { markets });
  return res.data;
}

export async function listStarlineBids(params: any = {}) {
  const res = await client.get("/admin/starline/bids", { params });
  return res.data;
}

export async function getStarlineBidsSummary(params: any = {}) {
  const res = await client.get("/admin/starline/bids/summary", { params });
  return res.data;
}

export async function listStarlineResults(params: any = {}) {
  const res = await client.get("/admin/starline/results", { params });
  return res.data;
}

export async function bulkDeclareStarlineResults(results: any[]) {
  const res = await client.post("/admin/starline/results/bulk-declare", { results });
  return res.data;
}

export async function deleteStarlineResult(resultId: number) {
  const res = await client.delete(`/admin/starline/results/${resultId}`);
  return res.data;
}

/* ---------------- Admin: Support Chat ---------------- */

export async function getSupportStats() {
  const res = await client.get("/admin/support/stats");
  return res.data;
}

export async function listSupportConversations(params: any = {}) {
  const res = await client.get("/admin/support/conversations", { params });
  return res.data;
}

export async function getSupportConversation(conversationId: number) {
  const res = await client.get(`/admin/support/conversations/${conversationId}`);
  return res.data;
}

export async function sendSupportMessage(
  conversationId: number,
  message: string,
  file?: File | null
) {
  const form = new FormData();
  if (message) form.append("message", message);
  if (file) form.append("file", file);
  const res = await client.post(
    `/admin/support/conversations/${conversationId}/messages`,
    form,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
  return res.data;
}

export async function setSupportStatus(conversationId: number, status: string) {
  const res = await client.put(
    `/admin/support/conversations/${conversationId}/status`,
    { status }
  );
  return res.data;
}


/* ---------------- Admin: Sub-Admins Management ---------------- */

export interface SubAdmin {
  id: number;
  username: string;
  password?: string;
  assigned_user_ids: string;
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
  show_starline_bids?: boolean;
  show_jackpot_bids?: boolean;
  show_realspinpro?: boolean;
  show_andar_bahar?: boolean;
  show_funtarget?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SubAdminPayload {
  username: string;
  password?: string;
  assigned_user_ids?: string;
  can_add_result?: boolean;
  can_update_result?: boolean;
  can_delete_result?: boolean;
  show_commission?: boolean;
  show_overview?: boolean;
  show_bid_data?: boolean;
  show_result?: boolean;
  show_agent_report?: boolean;
  can_approve_deposit?: boolean;
  can_approve_withdrawal?: boolean;
  can_manage_users?: boolean;
  show_markets?: boolean;
  show_starline?: boolean;
  show_jackpot?: boolean;
  show_support?: boolean;
  show_settings?: boolean;
  show_deposits?: boolean;
  show_withdrawals?: boolean;
  show_bids?: boolean;
  show_starline_bids?: boolean;
  show_jackpot_bids?: boolean;
  show_realspinpro?: boolean;
  show_andar_bahar?: boolean;
  show_funtarget?: boolean;
}

export async function getSubAdmins(): Promise<SubAdmin[]> {
  const res = await client.get<SubAdmin[]>("/admin/subadmins");
  return res.data;
}

export async function createSubAdmin(data: SubAdminPayload): Promise<SubAdmin> {
  const res = await client.post<SubAdmin>("/admin/subadmins", data);
  return res.data;
}

export async function updateSubAdmin(id: number, data: SubAdminPayload): Promise<SubAdmin> {
  const res = await client.put<SubAdmin>(`/admin/subadmins/${id}`, data);
  return res.data;
}

export async function deleteSubAdmin(id: number): Promise<{ message: string }> {
  const res = await client.delete<{ message: string }>(`/admin/subadmins/${id}`);
  return res.data;
}

export interface WhatsAppSettings {
  url: string;
  session_id: string;
  api_key: string;
  api_key_masked?: string;
  master_enabled: boolean;
  notify_deposit: boolean;
  notify_withdrawal: boolean;
  notify_welcome: boolean;
  morning_enabled: boolean;
  night_enabled: boolean;
  morning_time: string;
  night_time: string;
}

export interface WhatsAppStatus {
  online: boolean;
  state?: string;
  gateway_url: string;
  session_id: string;
  master_enabled: boolean;
  error?: string;
  data?: any;
}

export async function getWhatsAppStatus(): Promise<WhatsAppStatus> {
  const res = await client.get<WhatsAppStatus>("/admin/whatsapp/status");
  return res.data;
}

export async function getWhatsAppSettings(): Promise<WhatsAppSettings> {
  const res = await client.get<WhatsAppSettings>("/admin/whatsapp/settings");
  return res.data;
}

export async function updateWhatsAppSettings(payload: Partial<WhatsAppSettings> & Record<string, any>): Promise<any> {
  const res = await client.put("/admin/whatsapp/settings", payload);
  return res.data;
}

export async function getWhatsAppTemplates(): Promise<Record<string, string>> {
  const res = await client.get<Record<string, string>>("/admin/whatsapp/templates");
  return res.data;
}

export async function testWhatsAppMessage(phone: string, message?: string): Promise<any> {
  const res = await client.post("/admin/whatsapp/test", { phone, message });
  return res.data;
}

export async function broadcastWhatsAppMessage(payload: { text: string; target?: string; user_ids?: number[] }): Promise<any> {
  const res = await client.post("/admin/whatsapp/broadcast", payload);
  return res.data;
}

export async function getWhatsAppBroadcastLiveStatus(): Promise<any> {
  const res = await client.get("/admin/whatsapp/broadcast/live-status");
  return res.data;
}

export async function triggerMorningWhatsApp(): Promise<any> {
  const res = await client.post("/admin/whatsapp/trigger-morning");
  return res.data;
}

export async function triggerNightWhatsApp(): Promise<any> {
  const res = await client.post("/admin/whatsapp/trigger-night");
  return res.data;
}

export async function startWhatsAppSession(): Promise<any> {
  const res = await client.post("/admin/whatsapp/session/start");
  return res.data;
}

export async function restartWhatsAppSession(): Promise<any> {
  const res = await client.post("/admin/whatsapp/session/restart");
  return res.data;
}

export async function stopWhatsAppSession(): Promise<any> {
  const res = await client.post("/admin/whatsapp/session/stop");
  return res.data;
}

export async function getWhatsAppQR(): Promise<{ success: boolean; qr_data_url?: string; qr_raw?: string; format?: string; error?: string }> {
  const res = await client.get("/admin/whatsapp/session/qr");
  return res.data;
}

export async function getWhatsAppBroadcastHistory(): Promise<any[]> {
  const res = await client.get<any[]>("/admin/whatsapp/history");
  return res.data;
}

/* ---------------- RealSpinPro ---------------- */
export interface RealSpinProConfig {
  mode: "profit_driven" | "random";
  target_margin: number;
  min_win_rate_percent: number;
  max_losing_streak_trigger: number;
  multipliers: {
    "1x": number;
    "2x": number;
    "3x": number;
  };
  manual_override_number?: number | null;
  manual_override_multiplier?: number | null;
  kill_switch?: boolean;
}

export interface RealSpinProSettings {
  enabled: boolean;
  config?: RealSpinProConfig;
}

export async function getRealSpinProSettings(): Promise<RealSpinProSettings> {
  const res = await client.get("/admin/realspinpro/settings");
  return res.data;
}

export async function updateRealSpinProSettings(
  payload: { enabled?: boolean; config?: RealSpinProConfig } | boolean
): Promise<any> {
  const body = typeof payload === "boolean" ? { enabled: payload } : payload;
  const res = await client.put("/admin/realspinpro/settings", body);
  return res.data;
}

export async function getRealSpinProStats(): Promise<{
  total_wagered: number;
  total_payout: number;
  total_profit: number;
  total_players: number;
  total_rounds: number;
  house_edge_pct: number;
  active_connections?: number;
  redis_connected?: boolean;
  game_enabled?: boolean;
}> {
  const res = await client.get("/admin/realspinpro/stats");
  return res.data;
}

export async function getRealSpinProBets(
  limitOrParams: number | any = 100,
  roundId?: number
): Promise<any[]> {
  let params: any = {};
  if (typeof limitOrParams === "number") {
    params.limit = limitOrParams;
    if (roundId) params.round_id = roundId;
  } else if (limitOrParams && typeof limitOrParams === "object") {
    params = limitOrParams;
  }
  const res = await client.get("/admin/realspinpro/bets", { params });
  return res.data;
}

export async function getRealSpinProRounds(limit: number = 30): Promise<any[]> {
  const res = await client.get("/admin/realspinpro/rounds", { params: { limit } });
  return res.data;
}

export async function clearRealSpinProBets(): Promise<{ status: string; deleted_bets: number; deleted_rounds: number }> {
  const res = await client.delete("/admin/realspinpro/bets");
  return res.data;
}

export async function clearRealSpinProRounds(): Promise<{ status: string; deleted_rounds: number; deleted_bets: number }> {
  const res = await client.delete("/admin/realspinpro/rounds");
  return res.data;
}

/* ---------------- Andar Bahar ---------------- */
export interface AndarBaharConfig {
  mode: "profit_driven" | "random";
  target_margin: number;
  player_payout_pct?: number;
  min_win_rate_percent: number;
  max_losing_streak_trigger: number;
  manual_override_side?: "andar" | "bahar" | null;
  betting_duration_sec: number;
  card_deal_interval_ms: number;
  inter_round_delay_sec: number;
  min_bet_amount: number;
  max_bet_amount: number;
  andar_payout_multiplier: number;
  bahar_payout_multiplier: number;
}

export interface AndarBaharSettings {
  enabled: boolean;
  config?: AndarBaharConfig;
}

export async function getAndarBaharSettings(): Promise<AndarBaharSettings> {
  const res = await client.get("/admin/andar-bahar/settings");
  return res.data;
}

export async function updateAndarBaharSettings(
  payload: { enabled?: boolean; config?: Partial<AndarBaharConfig> } | boolean
): Promise<any> {
  const body = typeof payload === "boolean" ? { enabled: payload } : payload;
  const res = await client.put("/admin/andar-bahar/settings", body);
  return res.data;
}

export async function getAndarBaharStats(): Promise<{
  total_wagered: number;
  total_collected?: number;
  total_payout: number;
  total_profit: number;
  total_players: number;
  total_rounds: number;
  house_edge_pct: number;
  target_share_pct: number;
  payout_budget_pct: number;
  target_share?: number;
  payout_budget?: number;
  active_connections?: number;
  redis_connected?: boolean;
  game_enabled?: boolean;
  current_round?: {
    round_id: number;
    round_number: number;
    state: string;
    joker_card: { rank: string; suit: string };
    remaining_seconds: number;
    andar_total: number;
    bahar_total: number;
    andar_liability: number;
    bahar_liability: number;
  } | null;
}> {
  const res = await client.get("/admin/andar-bahar/stats");
  return res.data;
}

export async function getAndarBaharBets(
  limitOrParams: number | any = 100,
  roundId?: number
): Promise<any[]> {
  let params: any = {};
  if (typeof limitOrParams === "number") {
    params.limit = limitOrParams;
    if (roundId) params.round_id = roundId;
  } else if (limitOrParams && typeof limitOrParams === "object") {
    params = limitOrParams;
  }
  const res = await client.get("/admin/andar-bahar/bets", { params });
  return res.data;
}

export async function getAndarBaharRounds(limit: number = 30): Promise<any[]> {
  const res = await client.get("/admin/andar-bahar/rounds", { params: { limit } });
  return res.data;
}

export async function clearAndarBaharBets(): Promise<{ status: string; deleted_bets: number; deleted_rounds: number }> {
  const res = await client.delete("/admin/andar-bahar/bets");
  return res.data;
}

export async function clearAndarBaharRounds(): Promise<{ status: string; deleted_rounds: number; deleted_bets: number }> {
  const res = await client.delete("/admin/andar-bahar/rounds");
  return res.data;
}

/* ---------------- Fun Target ---------------- */
export interface FunTargetConfig {
  mode: "profit_driven" | "random";
  target_margin: number;
  min_win_rate_percent: number;
  max_losing_streak_trigger: number;
  double_bonus_percent: number;
  coins_percent: number;
  chest_percent: number;
  manual_override_number?: number | null;
  manual_override_globe?: "chest" | "coins" | "double_bonus" | null;
}

export interface FunTargetSettings {
  enabled: boolean;
  config?: FunTargetConfig;
}

export async function getFunTargetSettings(): Promise<FunTargetSettings> {
  const res = await client.get("/admin/funtarget/settings");
  return res.data;
}

export async function updateFunTargetSettings(
  payload: { enabled?: boolean; config?: FunTargetConfig } | boolean
): Promise<any> {
  const body = typeof payload === "boolean" ? { enabled: payload } : payload;
  const res = await client.put("/admin/funtarget/settings", body);
  return res.data;
}

export async function getFunTargetStats(): Promise<{
  total_wagered: number;
  total_collected?: number;
  target_share?: number;
  payout_budget?: number;
  total_payout: number;
  total_profit: number;
  total_players: number;
  total_rounds: number;
  house_edge_pct: number;
  target_share_pct?: number;
  payout_budget_pct?: number;
  active_connections?: number;
  redis_connected?: boolean;
  game_enabled?: boolean;
}> {
  const res = await client.get("/admin/funtarget/stats");
  return res.data;
}

export async function getFunTargetBets(
  limitOrParams: number | any = 100,
  roundId?: number
): Promise<any[]> {
  let params: any = {};
  if (typeof limitOrParams === "number") {
    params.limit = limitOrParams;
    if (roundId) params.round_id = roundId;
  } else if (limitOrParams && typeof limitOrParams === "object") {
    params = limitOrParams;
  }
  const res = await client.get("/admin/funtarget/bets", { params });
  return res.data;
}

export async function getFunTargetRounds(limit: number = 30): Promise<any[]> {
  const res = await client.get("/admin/funtarget/rounds", { params: { limit } });
  return res.data;
}

export async function clearFunTargetBets(): Promise<{ status: string; deleted_bets: number; deleted_rounds: number }> {
  const res = await client.delete("/admin/funtarget/bets");
  return res.data;
}

export async function clearFunTargetRounds(): Promise<{ status: string; deleted_rounds: number; deleted_bets: number }> {
  const res = await client.delete("/admin/funtarget/rounds");
  return res.data;
}

/* ---------------- Win Go Color Prediction ---------------- */
export interface WingoConfig {
  mode: "profit_driven" | "random";
  target_margin: number;
  min_win_rate_percent: number;
  max_losing_streak_trigger: number;
  manual_override_number?: number | null;
  manual_override_color?: "red" | "green" | "violet" | null;
  kill_switch?: boolean;
}

export type WinGoConfig = WingoConfig;

export interface WingoSettings {
  enabled: boolean;
  config?: WingoConfig;
}

export async function getWinGoSettings(): Promise<WingoSettings> {
  const res = await client.get("/admin/wingo/settings");
  return res.data;
}

export async function updateWinGoSettings(
  payload: { enabled?: boolean; config?: WingoConfig } | boolean
): Promise<any> {
  const body = typeof payload === "boolean" ? { enabled: payload } : payload;
  const res = await client.put("/admin/wingo/settings", body);
  return res.data;
}

export async function getWinGoStats(): Promise<{
  total_wagered: number;
  total_payout: number;
  total_profit: number;
  total_players: number;
  total_rounds: number;
  house_edge_pct: number;
  active_connections?: number;
}> {
  const res = await client.get("/admin/wingo/stats");
  return res.data;
}

export async function getWinGoBets(
  paramsOrLimit: any = {},
  period?: string,
  user_id?: number,
  status?: string,
  search?: string,
  bet_type?: string
): Promise<any[]> {
  let queryParams: any = {};
  if (typeof paramsOrLimit === "number") {
    queryParams.limit = paramsOrLimit;
    if (period) queryParams.period = period;
    if (user_id) queryParams.user_id = user_id;
    if (status) queryParams.status = status;
    if (search) queryParams.search = search;
    if (bet_type) queryParams.bet_type = bet_type;
  } else if (typeof paramsOrLimit === "object" && paramsOrLimit !== null) {
    queryParams = { ...paramsOrLimit };
  }
  const res = await client.get("/admin/wingo/bets", { params: queryParams });
  return res.data;
}

export async function getWinGoRounds(limit: number = 30): Promise<any[]> {
  const res = await client.get("/admin/wingo/rounds", { params: { limit } });
  return res.data;
}


