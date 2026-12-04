import { generateNotificationId } from "../id-generator";
import type { DbNotification } from "./types";

const globalNotificationsCache: Map<string, DbNotification> = new Map();

export const notificationRepo = {
  async getAll(): Promise<DbNotification[]> {
    return Array.from(globalNotificationsCache.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async getByRecipient(email?: string, storeId?: string): Promise<DbNotification[]> {
    const all = await this.getAll();
    const cleanEmail = email?.trim().toLowerCase();
    const cleanStoreId = storeId?.trim();

    return all.filter((n) => {
      // Global broadcast
      if (n.recipientEmail === "all") return true;
      // Match by recipient email
      if (cleanEmail && n.recipientEmail.toLowerCase() === cleanEmail) return true;
      // Match by storeId
      if (cleanStoreId && n.storeId === cleanStoreId) return true;
      return false;
    });
  },

  async create(item: Omit<DbNotification, "id" | "createdAt">): Promise<DbNotification> {
    const now = new Date().toISOString();
    const id = generateNotificationId();
    const newNotification: DbNotification = {
      ...item,
      id,
      unread: item.unread !== undefined ? item.unread : true,
      createdAt: now,
    };
    globalNotificationsCache.set(id, newNotification);
    return newNotification;
  },

  async markAsRead(id: string): Promise<boolean> {
    const notif = globalNotificationsCache.get(id);
    if (!notif) return false;
    notif.unread = false;
    globalNotificationsCache.set(id, notif);
    return true;
  },

  async markAllAsRead(email?: string, storeId?: string): Promise<number> {
    const list = await this.getByRecipient(email, storeId);
    let count = 0;
    for (const notif of list) {
      if (notif.unread) {
        notif.unread = false;
        globalNotificationsCache.set(notif.id, notif);
        count++;
      }
    }
    return count;
  },

  async delete(id: string): Promise<boolean> {
    return globalNotificationsCache.delete(id);
  },

  async clearAll(email?: string, storeId?: string): Promise<number> {
    const list = await this.getByRecipient(email, storeId);
    for (const notif of list) {
      globalNotificationsCache.delete(notif.id);
    }
    return list.length;
  },
};
