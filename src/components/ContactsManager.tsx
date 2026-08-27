"use client";

import { useState } from "react";
import { Frame, Doc, Dash, Caption } from "./doc/Document";
import { IconPerson, IconWarn } from "./doc/icons";
import { shortAddr } from "@/lib/format";

export interface Contact {
  label: string;
  address: string;
}

interface ContactsManagerProps {
  contacts: Contact[];
  onSave?: (contacts: Contact[]) => void;
  onBack?: () => void;
  prefillLabel?: string;
}

export function ContactsManager({
  contacts: initialContacts,
  onSave,
  onBack,
  prefillLabel,
}: ContactsManagerProps) {
  const [contacts, setContacts] = useState<Contact[]>(initialContacts);
  const [label, setLabel] = useState(prefillLabel || "");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  /** Files the pending entry. Returns the new list, or null if it can't. */
  const fileEntry = (): Contact[] | null => {
    setError(null);

    if (!label.trim()) {
      setError("A name is required. Recur will not file an address alone.");
      return null;
    }

    if (!address.trim() || !address.match(/^0x[a-fA-F0-9]{40}$/)) {
      setError("That is not a valid address — 0x followed by 40 hex characters.");
      return null;
    }

    if (contacts.some((c) => c.address.toLowerCase() === address.toLowerCase())) {
      setError("That address is already on file under another name.");
      return null;
    }

    const next = [
      ...contacts,
      { label: label.trim(), address: address.toLowerCase() },
    ];
    setContacts(next);
    setLabel("");
    setAddress("");
    return next;
  };

  const handleAdd = () => {
    fileEntry();
  };

  /**
   * Saving with a half-typed entry on screen used to discard it silently.
   * File it first, and refuse to leave if it cannot be filed.
   */
  const handleSave = () => {
    const pending = label.trim() || address.trim();
    if (pending) {
      const filed = fileEntry();
      if (!filed) return;
      onSave?.(filed);
      return;
    }
    onSave?.(contacts);
  };

  const handleRemove = (addr: string) => {
    setContacts(contacts.filter((c) => c.address !== addr));
  };

  return (
    <Frame words={["Recur", "NAMES", "On file"]}>
      <div className="max-w-2xl mx-auto space-y-8">
        <header className="space-y-3">
          <h1 className="font-display text-[44px] leading-none tracking-tight text-[var(--accent)]">
            Contact book
          </h1>
          <Caption>
            A name stands for one address · An unknown name is refused, never
            guessed
          </Caption>
        </header>

        <Doc title="NEW ENTRY" subtitle="FILED AGAINST A SINGLE ADDRESS">
          <div className="grid sm:grid-cols-2 gap-5">
            <label className="block">
              <span className="label">Name</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ada"
                className="input"
              />
            </label>

            <label className="block">
              <span className="label">Address</span>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="0x…"
                className="input"
              />
            </label>
          </div>

          {error && (
            <div className="permanent mt-5">
              <IconWarn />
              <span>{error}</span>
            </div>
          )}

          <Dash className="my-6" />

          <button onClick={handleAdd} className="btn">
            File this contact
          </button>
        </Doc>

        <Doc
          title="THE REGISTER"
          subtitle={`${contacts.length} NAME${contacts.length === 1 ? "" : "S"} ON FILE`}
          serial={String(contacts.length).padStart(3, "0")}
        >
          {contacts.length === 0 ? (
            <p className="caption py-6 text-center">
              The register is empty
            </p>
          ) : (
            <div>
              <div className="flex gap-4 pb-2 border-b border-[var(--rule)]">
                <div className="w-32 caption">Name</div>
                <div className="flex-1 caption">Address</div>
                <div className="w-20 caption text-right">Entry</div>
              </div>

              {contacts.map((contact) => (
                <div
                  key={contact.address}
                  className="flex gap-4 items-baseline py-3 border-b border-dashed border-[var(--rule)]"
                >
                  <div className="w-32 font-bold text-[14px] text-[var(--ink)] truncate">
                    {contact.label}
                  </div>
                  <div className="flex-1 text-[13px] text-[var(--ink-soft)]">
                    <span className="hidden sm:inline">{contact.address}</span>
                    <span className="sm:hidden">
                      {shortAddr(contact.address)}
                    </span>
                  </div>
                  <button
                    onClick={() => handleRemove(contact.address)}
                    className="w-20 text-right caption hover:text-[var(--warn)] transition-colors"
                  >
                    Strike
                  </button>
                </div>
              ))}
            </div>
          )}
        </Doc>

        <div className="flex flex-col sm:flex-row gap-4">
          {onBack && (
            <button onClick={onBack} className="btn btn-quiet">
              Back
            </button>
          )}
          {onSave && (
            <button onClick={handleSave} className="btn">
              Save &amp; continue
            </button>
          )}
        </div>

        <p className="caption text-center flex items-center justify-center gap-2">
          <IconPerson className="w-3 h-3" />
          Contacts are held in this browser only
        </p>
      </div>
    </Frame>
  );
}
