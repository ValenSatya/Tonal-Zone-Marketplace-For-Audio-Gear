import { supabase } from "../supabase";
import { generateAddressId, generateUserId } from "../id-generator";
import type { DbUser, DbUserAddress } from "./types";
import { globalUserAddressCache, parseStoreMetadata, parseUserAddresses } from "./helpers";

export const userRepo = {
  async findByEmail(email: string): Promise<DbUser | null> {
    const { data: users, error } = await supabase
      .from("User")
      .select("*, store:Store(*)")
      .eq("email", email.trim().toLowerCase())
      .limit(1);

    if (error || !users || users.length === 0) return null;
    const user = users[0];
    const rawStore = Array.isArray(user.store) ? user.store[0] : user.store;
    return {
      ...user,
      store: rawStore ? parseStoreMetadata(rawStore) : null,
    };
  },

  async findById(id: string): Promise<DbUser | null> {
    const { data: users, error } = await supabase
      .from("User")
      .select("*, store:Store(*)")
      .eq("id", id)
      .limit(1);

    if (error || !users || users.length === 0) return null;
    const user = users[0];
    const rawStore = Array.isArray(user.store) ? user.store[0] : user.store;
    return {
      ...user,
      store: rawStore ? parseStoreMetadata(rawStore) : null,
    };
  },

  async upsert(user: {
    id?: string;
    email: string;
    name?: string;
    avatar?: string;
    role?: "BUYER" | "SELLER" | "ADMIN";
    location?: string;
    language?: string;
    tuningPreference?: string;
    passwordHash?: string;
  }): Promise<DbUser> {
    const email = user.email.trim().toLowerCase();
    const existing = await this.findByEmail(email);

    const payload = {
      id: user.id || existing?.id || generateUserId(user.name || email),
      email,
      name: user.name ?? existing?.name ?? email.split("@")[0],
      avatar: user.avatar ?? existing?.avatar ?? "/placeholder.svg",
      role: user.role ?? existing?.role ?? "BUYER",
      location: user.location ?? existing?.location ?? "Indonesia",
      language: user.language ?? existing?.language ?? "id",
      tuningPreference: user.tuningPreference ?? existing?.tuningPreference ?? "Reference / Neutral",
      passwordHash: user.passwordHash ?? existing?.passwordHash ?? null,
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("User")
      .upsert(payload, { onConflict: "email" })
      .select("*, store:Store(*)")
      .single();

    if (error) {
      console.error("[Supabase DB] upsert user error:", error.message);
      return { ...payload, store: existing?.store || null };
    }

    const rawStore = Array.isArray(data.store) ? data.store[0] : data.store;
    return {
      ...data,
      store: rawStore ? parseStoreMetadata(rawStore) : null,
    };
  },

  async updatePassword(email: string, passwordHash: string): Promise<boolean> {
    const { error } = await supabase
      .from("User")
      .update({ passwordHash, updatedAt: new Date().toISOString() })
      .eq("email", email.trim().toLowerCase());

    if (error) {
      console.error("[Supabase DB] update password error:", error.message);
      return false;
    }
    return true;
  },

  async update(
    email: string,
    updates: Partial<{
      name: string;
      avatar: string;
      role: "BUYER" | "SELLER" | "ADMIN";
      location: string;
      language: string;
      tuningPreference: string;
    }>
  ): Promise<DbUser | null> {
    const { data, error } = await supabase
      .from("User")
      .update({ ...updates, updatedAt: new Date().toISOString() })
      .eq("email", email.trim().toLowerCase())
      .select("*, store:Store(*)")
      .single();

    if (error) {
      console.error("[Supabase DB] update user error:", error.message);
      return null;
    }

    const rawStore = Array.isArray(data.store) ? data.store[0] : data.store;
    return {
      ...data,
      store: rawStore ? parseStoreMetadata(rawStore) : null,
    };
  },

  async getAddresses(userIdOrEmail: string): Promise<DbUserAddress[]> {
    const key = userIdOrEmail.trim().toLowerCase();
    if (globalUserAddressCache.has(key)) {
      return globalUserAddressCache.get(key)!;
    }

    const user = key.includes("@") ? await this.findByEmail(key) : await this.findById(key);
    if (!user) return [];

    const addresses = parseUserAddresses(user.location);
    globalUserAddressCache.set(key, addresses);
    if (user.email && user.email.toLowerCase() !== key) {
      globalUserAddressCache.set(user.email.toLowerCase(), addresses);
    }
    if (user.id && user.id !== key) {
      globalUserAddressCache.set(user.id, addresses);
    }
    return addresses;
  },

  async getDefaultAddress(userIdOrEmail: string): Promise<DbUserAddress | null> {
    const addresses = await this.getAddresses(userIdOrEmail);
    if (addresses.length === 0) return null;
    return addresses.find((a) => a.isDefault) || addresses[0];
  },

  async saveAddress(
    userIdOrEmail: string,
    address: Omit<DbUserAddress, "id" | "isDefault"> & { id?: string; isDefault?: boolean }
  ): Promise<DbUserAddress> {
    const key = userIdOrEmail.trim().toLowerCase();
    let user = key.includes("@") ? await this.findByEmail(key) : await this.findById(key);
    let currentAddresses = await this.getAddresses(key);

    const addressId = address.id || generateAddressId();
    const isFirst = currentAddresses.length === 0;
    const shouldBeDefault = address.isDefault !== undefined ? address.isDefault : isFirst;

    const newAddressItem: DbUserAddress = {
      id: addressId,
      label: address.label || "Alamat Utama",
      recipientName: address.recipientName,
      phone: address.phone,
      street: address.street,
      city: address.city,
      province: address.province || "DKI Jakarta",
      postalCode: address.postalCode,
      country: address.country || "Indonesia",
      isDefault: shouldBeDefault,
    };

    if (shouldBeDefault) {
      currentAddresses = currentAddresses.map((a) => ({ ...a, isDefault: false }));
    }

    const existingIndex = currentAddresses.findIndex((a) => a.id === addressId);
    let updatedAddresses: DbUserAddress[];
    if (existingIndex >= 0) {
      currentAddresses[existingIndex] = newAddressItem;
      updatedAddresses = [...currentAddresses];
    } else {
      updatedAddresses = [newAddressItem, ...currentAddresses];
    }

    if (!updatedAddresses.some((a) => a.isDefault) && updatedAddresses.length > 0) {
      updatedAddresses[0].isDefault = true;
    }

    // Update Cache
    globalUserAddressCache.set(key, updatedAddresses);
    if (user?.email) globalUserAddressCache.set(user.email.toLowerCase(), updatedAddresses);
    if (user?.id) globalUserAddressCache.set(user.id, updatedAddresses);

    // Persist to Supabase User
    if (user?.email) {
      await this.update(user.email, {
        location: JSON.stringify(updatedAddresses),
      });
    } else if (key.includes("@")) {
      user = await this.upsert({
        email: key,
        name: address.recipientName || key.split("@")[0],
        location: JSON.stringify(updatedAddresses),
      });
      if (user?.id) globalUserAddressCache.set(user.id, updatedAddresses);
    }

    return newAddressItem;
  },

  async deleteAddress(userIdOrEmail: string, addressId: string): Promise<boolean> {
    const key = userIdOrEmail.trim().toLowerCase();
    const user = key.includes("@") ? await this.findByEmail(key) : await this.findById(key);
    let currentAddresses = await this.getAddresses(key);

    const filtered = currentAddresses.filter((a) => a.id !== addressId);
    if (filtered.length === currentAddresses.length) return false;

    if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
      filtered[0].isDefault = true;
    }

    globalUserAddressCache.set(key, filtered);
    if (user?.email) globalUserAddressCache.set(user.email.toLowerCase(), filtered);
    if (user?.id) globalUserAddressCache.set(user.id, filtered);

    if (user?.email) {
      await this.update(user.email, {
        location: JSON.stringify(filtered),
      });
    }

    return true;
  },

  async setDefaultAddress(userIdOrEmail: string, addressId: string): Promise<boolean> {
    const key = userIdOrEmail.trim().toLowerCase();
    const user = key.includes("@") ? await this.findByEmail(key) : await this.findById(key);
    let currentAddresses = await this.getAddresses(key);

    const exists = currentAddresses.some((a) => a.id === addressId);
    if (!exists) return false;

    const updated = currentAddresses.map((a) => ({
      ...a,
      isDefault: a.id === addressId,
    }));

    globalUserAddressCache.set(key, updated);
    if (user?.email) globalUserAddressCache.set(user.email.toLowerCase(), updated);
    if (user?.id) globalUserAddressCache.set(user.id, updated);

    if (user?.email) {
      await this.update(user.email, {
        location: JSON.stringify(updated),
      });
    }

    return true;
  },
};
