"use client";

import { useState } from "react";
import { useApp } from "@/lib/app-context";
import { InstructionInput, parseInstruction } from "@/components/InstructionInput";
import { RuleReviewComplete } from "@/components/RuleReviewComplete";
import { RuleDashboard } from "@/components/RuleDashboard";
import { ContactsManager } from "@/components/ContactsManager";
import { RefusalScreen } from "@/components/RefusalScreen";
import { ErrorScreen } from "@/components/ErrorScreen";
import type { Contact } from "@/components/ContactsManager";
import type { ParseResult } from "@/lib/parse-result";

export default function Home() {
  const { screen, setScreen, contacts, setContacts } = useApp();
  const [result, setResult] = useState<ParseResult | null>(null);
  const [instruction, setInstruction] = useState("");
  const [contactPrefill, setContactPrefill] = useState<string | undefined>();

  // One place decides which screen a parse leads to, so a refusal and an
  // error can never be routed to the same component by accident.
  const route = (r: ParseResult) => {
    setResult(r);
    setScreen(
      r.status === "rule"
        ? "review"
        : r.status === "refused"
          ? "refused"
          : "error"
    );
  };

  const handleParsed = (r: ParseResult, instr: string) => {
    setInstruction(instr);
    route(r);
  };

  const backToInstruction = () => {
    // The instruction text is kept — InstructionInput restores and focuses it.
    setScreen("instruction");
    setResult(null);
  };

  /**
   * A settled one-off leaves nothing behind: no rule, no register entry, and
   * no instruction text lingering in the box. The receipt was the record.
   */
  const discardPayment = () => {
    setInstruction("");
    setResult(null);
    setScreen("instruction");
  };

  /** Re-submits the instruction unchanged, without returning to the form. */
  const retryParse = async () => {
    const r = await parseInstruction(instruction, contacts);
    route(r);
  };

  const addMissingContact = (name: string) => {
    setContactPrefill(name);
    setScreen("contacts");
  };

  const handleContactsSave = (updated: Contact[]) => {
    setContacts(updated);
    setContactPrefill(undefined);
    // Straight back to the instruction, which is still intact.
    setScreen("instruction");
    setResult(null);
  };

  return (
    <main className="min-h-screen">
      {screen === "instruction" && (
        <InstructionInput
          onParsed={handleParsed}
          contacts={contacts}
          onManageContacts={() => setScreen("contacts")}
          initialInstruction={instruction}
        />
      )}

      {screen === "review" && result?.status === "rule" && (
        <RuleReviewComplete
          result={result}
          instruction={instruction}
          onBack={backToInstruction}
          onDiscard={discardPayment}
        />
      )}

      {screen === "refused" && result?.status === "refused" && (
        <RefusalScreen
          reason={result.reason}
          missing={result.missing}
          subject={result.subject}
          onRewrite={backToInstruction}
          onAddContact={addMissingContact}
        />
      )}

      {screen === "error" && result?.status === "error" && (
        <ErrorScreen
          message={result.message}
          onRetry={retryParse}
          onBack={backToInstruction}
        />
      )}

      {screen === "contacts" && (
        <ContactsManager
          contacts={contacts}
          onSave={handleContactsSave}
          onBack={() => {
            setContactPrefill(undefined);
            setScreen("instruction");
          }}
          prefillLabel={contactPrefill}
        />
      )}

      {screen === "dashboard" && (
        <RuleDashboard
          onCreateNew={() => {
            setInstruction("");
            setResult(null);
            setScreen("instruction");
          }}
        />
      )}
    </main>
  );
}
