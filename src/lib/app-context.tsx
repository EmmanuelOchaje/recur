"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import type { Contact } from "@/components/ContactsManager";

export type AppScreen =
  | "instruction"
  | "review"
  // A declined instruction and a broken request are separate destinations.
  | "refused"
  | "error"
  | "contacts"
  | "dashboard";

interface AppContextType {
  screen: AppScreen;
  setScreen: (screen: AppScreen) => void;
  contacts: Contact[];
  setContacts: (contacts: Contact[]) => void;
  instruction: string;
  setInstruction: (instruction: string) => void;
  addContact: (contact: Contact) => void;
  removeContact: (address: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEY = "recur.contacts";

/** Contacts are held in this browser. Reading is defensive: a corrupt or
 *  unavailable store must not take the whole app down with it. */
function loadContacts(): Contact[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Contact =>
        c &&
        typeof c.label === "string" &&
        typeof c.address === "string" &&
        /^0x[a-fA-F0-9]{40}$/.test(c.address)
    );
  } catch {
    return [];
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<AppScreen>("instruction");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [instruction, setInstruction] = useState("");
  const [hydrated, setHydrated] = useState(false);

  // Read the stored book after mount, so the server and the first client
  // render agree and React doesn't discard the markup.
  useEffect(() => {
    setContacts(loadContacts());
    setHydrated(true);
  }, []);

  // Write it back on every change — but not before the read above, or the
  // initial empty state would erase what is already on file.
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
    } catch {
      // A browser refusing storage is not worth interrupting the flow for.
    }
  }, [contacts, hydrated]);

  const addContact = (contact: Contact) => {
    setContacts((prev) => [...prev, contact]);
  };

  const removeContact = (address: string) => {
    setContacts((prev) =>
      prev.filter((c) => c.address.toLowerCase() !== address.toLowerCase())
    );
  };

  return (
    <AppContext.Provider
      value={{
        screen,
        setScreen,
        contacts,
        setContacts,
        instruction,
        setInstruction,
        addContact,
        removeContact,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within AppProvider");
  }
  return context;
}
